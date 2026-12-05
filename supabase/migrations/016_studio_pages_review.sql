-- 016: Studio accounts create their own studio page; an admin reviews it.
--
-- Flow:
--   1. A studio account fills in "Studio page" on its profile -> a studios row
--      with owner_id = the account and status = 'pending'.
--   2. Admin > Studios shows it under "Waiting for review" -> Approve or Reject
--      (with a note the studio can read).
--   3. Only approved rows are visible to the public, so the Developers page
--      shows a studio only after approval.
--   4. The owner can keep editing about/links/logo. Changing the name, or
--      editing a rejected page, sends it back to 'pending'.
--
-- Rows created by admins (the existing ones) stay approved with no owner.
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

BEGIN;

-- 1) Columns
ALTER TABLE public.studios ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.studios ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved';
ALTER TABLE public.studios ADD COLUMN IF NOT EXISTS review_note text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'studios_status_check') THEN
    ALTER TABLE public.studios ADD CONSTRAINT studios_status_check CHECK (status IN ('pending','approved','rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'studios_review_note_length') THEN
    ALTER TABLE public.studios ADD CONSTRAINT studios_review_note_length CHECK (review_note IS NULL OR char_length(review_note) <= 1000);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS studios_owner_id_key ON public.studios(owner_id) WHERE owner_id IS NOT NULL;
-- Two studios cannot share a name: games are linked to studios by name.
CREATE UNIQUE INDEX IF NOT EXISTS studios_name_lower_key ON public.studios(lower(name));
CREATE INDEX IF NOT EXISTS studios_status_idx ON public.studios(status);

-- 2) Who may see and change rows
DROP POLICY IF EXISTS studios_public_read ON public.studios;
CREATE POLICY studios_public_read ON public.studios FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR owner_id = auth.uid() OR public.is_admin_or_above(auth.uid()));

DROP POLICY IF EXISTS studios_owner_insert ON public.studios;
CREATE POLICY studios_owner_insert ON public.studios FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid() AND status = 'pending' AND review_note IS NULL AND
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'studio')
  );

DROP POLICY IF EXISTS studios_owner_update ON public.studios;
CREATE POLICY studios_owner_update ON public.studios FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS studios_owner_delete ON public.studios;
CREATE POLICY studios_owner_delete ON public.studios FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- 3) Owners can never approve themselves or move the page to another account.
CREATE OR REPLACE FUNCTION public.protect_studio_fields() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF public.security_is_service_role() OR public.is_admin_or_above(auth.uid()) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.review_note := NULL;
    IF NEW.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'invalid studio owner'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.slug IS DISTINCT FROM OLD.slug
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'protected studio fields cannot be changed';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status OR NEW.review_note IS DISTINCT FROM OLD.review_note THEN
    RAISE EXCEPTION 'only an admin can review a studio';
  END IF;
  -- A new name, or a fix after rejection, goes back to the review queue.
  IF OLD.status = 'rejected' OR NEW.name IS DISTINCT FROM OLD.name OR NEW.name_ar IS DISTINCT FROM OLD.name_ar THEN
    NEW.status := 'pending';
    NEW.review_note := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.protect_studio_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS studios_protect_fields ON public.studios;
CREATE TRIGGER studios_protect_fields BEFORE INSERT OR UPDATE ON public.studios
  FOR EACH ROW EXECUTE FUNCTION public.protect_studio_fields();

-- 4) Owners may upload their own logo into studio-logos/<their user id>/...
DROP POLICY IF EXISTS studio_logos_owner_insert ON storage.objects;
CREATE POLICY studio_logos_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'studio-logos' AND (storage.foldername(name))[1] = auth.uid()::text AND
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.account_type = 'studio')
  );
DROP POLICY IF EXISTS studio_logos_owner_delete ON storage.objects;
CREATE POLICY studio_logos_owner_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'studio-logos' AND owner_id = auth.uid()::text);

COMMIT;

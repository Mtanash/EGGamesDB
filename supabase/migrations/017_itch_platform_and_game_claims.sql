-- 017: itch.io platform, games without an owner, and game claims.
--
-- 1) games.platform ('steam' | 'itch') keeps the two catalogs apart. Every
--    existing game stays 'steam'. itch.io games need games.itch_url and show
--    only on /itch.
-- 2) A game no longer has to belong to an account. Games added by the site
--    (migration 018) belong to their developer by name only, and an admin's
--    account is never shown or used as the developer. A developer gets a game
--    into their account by claiming it (3).
-- 3) game_claims: a studio account asks for a listed game; an admin approves
--    or rejects it in the admin panel (Claims tab). Approval moves the game to
--    the developer's account.
-- 4) Database checks from the security review: profile and game links must
--    be web links (no javascript:), and profile text has length limits.
-- 5) Repairs the Arabic name and about text of Rumbling Games Studio, which
--    were stored garbled (UTF-8 read as Mac Roman).
--
-- Run this whole file in the SQL Editor (nothing selected), then 018.
-- Non-ASCII text is written as U&'' escapes so the file is plain ASCII.
-- Idempotent: safe to run more than once.

BEGIN;

-- Run with service-role rights so the field-protection triggers (007
-- protect_game_fields, 016 protect_studio_fields) allow the updates below.
SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- ============================================================
-- 1) Platform columns
-- ============================================================
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'steam';
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS itch_url text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'games_platform_check') THEN
    ALTER TABLE public.games ADD CONSTRAINT games_platform_check CHECK (platform IN ('steam', 'itch'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'games_itch_url_check') THEN
    ALTER TABLE public.games ADD CONSTRAINT games_itch_url_check CHECK (
      itch_url IS NULL OR (char_length(itch_url) <= 300 AND itch_url ~ '^https://[a-z0-9-]+\.itch\.io/[A-Za-z0-9_-]+$')
    );
  END IF;
  -- An itch.io game needs its itch.io page; a Steam game has no itch.io page.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'games_platform_link_check') THEN
    ALTER TABLE public.games ADD CONSTRAINT games_platform_link_check CHECK (
      (platform = 'itch' AND itch_url IS NOT NULL) OR (platform = 'steam' AND itch_url IS NULL)
    );
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS games_itch_url_key ON public.games (lower(itch_url)) WHERE itch_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS games_platform_status_idx ON public.games (platform, status);

-- ============================================================
-- 2) Games without an owner
-- ============================================================
ALTER TABLE public.games ALTER COLUMN developer_id DROP NOT NULL;

-- Approved games that an admin added for another developer no longer belong to
-- the admin. They stay listed under developer_name and can be claimed.
UPDATE public.games g
SET developer_id = NULL
FROM public.profiles p
WHERE g.developer_id = p.id
  AND p.role IN ('admin', 'super_admin')
  AND g.status = 'approved'
  AND lower(g.developer_name) NOT IN (lower(coalesce(p.display_name, '')), lower(p.username));

-- ============================================================
-- 3) Game claims
-- ============================================================
CREATE TABLE IF NOT EXISTS public.game_claims (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  claimant_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_at_studio text NOT NULL CHECK (char_length(btrim(role_at_studio)) BETWEEN 2 AND 120),
  proof         text NOT NULL CHECK (char_length(btrim(proof)) BETWEEN 20 AND 2000),
  -- Filled from the account by the trigger below, never by the client.
  contact_email text CHECK (contact_email IS NULL OR char_length(contact_email) <= 320),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note   text CHECK (review_note IS NULL OR char_length(review_note) <= 1000),
  reviewed_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS game_claims_one_pending_key ON public.game_claims (game_id, claimant_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS game_claims_status_idx ON public.game_claims (status, created_at DESC);
CREATE INDEX IF NOT EXISTS game_claims_claimant_idx ON public.game_claims (claimant_id);

ALTER TABLE public.game_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_claims FROM anon;
GRANT SELECT, INSERT, DELETE ON public.game_claims TO authenticated;

DROP POLICY IF EXISTS game_claims_read ON public.game_claims;
CREATE POLICY game_claims_read ON public.game_claims FOR SELECT TO authenticated
  USING (claimant_id = auth.uid() OR public.is_admin_or_above(auth.uid()));

-- Studio accounts (role 'contributor') may ask for an approved game they do
-- not already own, with at most 5 open claims at a time.
DROP POLICY IF EXISTS game_claims_insert ON public.game_claims;
CREATE POLICY game_claims_insert ON public.game_claims FOR INSERT TO authenticated
  WITH CHECK (
    claimant_id = auth.uid()
    AND status = 'pending' AND review_note IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL
    AND public.get_user_role(auth.uid()) IN ('contributor', 'admin', 'super_admin')
    AND EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_id AND g.status = 'approved' AND g.developer_id IS DISTINCT FROM auth.uid()
    )
    AND (SELECT count(*) FROM public.game_claims c WHERE c.claimant_id = auth.uid() AND c.status = 'pending') < 5
  );

-- A claimant may withdraw an open claim. Approving and rejecting happen only
-- through the server (service role) so the game moves in the same step.
DROP POLICY IF EXISTS game_claims_withdraw ON public.game_claims;
CREATE POLICY game_claims_withdraw ON public.game_claims FOR DELETE TO authenticated
  USING (claimant_id = auth.uid() AND status = 'pending');

CREATE OR REPLACE FUNCTION public.game_claims_fill_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF public.security_is_service_role() THEN RETURN NEW; END IF;
  NEW.contact_email := (SELECT u.email FROM auth.users u WHERE u.id = NEW.claimant_id);
  NEW.created_at := now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.game_claims_fill_contact() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS game_claims_fill_contact ON public.game_claims;
CREATE TRIGGER game_claims_fill_contact BEFORE INSERT ON public.game_claims
FOR EACH ROW EXECUTE FUNCTION public.game_claims_fill_contact();

-- ============================================================
-- 4) Link and length checks (security review)
-- ============================================================
-- Profiles and games can be written straight from the browser, so the
-- database, not only the forms, must refuse javascript: and other non-web
-- links. NOT VALID: existing rows are left alone, every new write is checked.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_website_http') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_website_http CHECK (
      website IS NULL OR website = '' OR (char_length(website) <= 2048 AND website ~* '^https?://[^\s]+$')
    ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_text_lengths') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_text_lengths CHECK (
      char_length(coalesce(display_name, '')) <= 60 AND char_length(coalesce(bio, '')) <= 500
      AND char_length(coalesce(twitter, '')) <= 50 AND char_length(coalesce(github, '')) <= 50
    ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'games_links_https') THEN
    ALTER TABLE public.games ADD CONSTRAINT games_links_https CHECK (
      (steam_url IS NULL OR steam_url = '' OR steam_url ~ '^https://store\.steampowered\.com/')
      AND (header_image IS NULL OR header_image = '' OR header_image ~ '^https://')
      AND (capsule_image IS NULL OR capsule_image = '' OR capsule_image ~ '^https://')
    ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_messages_lengths') THEN
    ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_lengths CHECK (
      char_length(name) <= 100 AND char_length(email) <= 320 AND char_length(subject) <= 200
    ) NOT VALID;
  END IF;
END $$;

-- Contact messages always arrive as 'new'; only admins change the status.
DROP POLICY IF EXISTS contact_auth_insert ON public.contact_messages;
CREATE POLICY contact_auth_insert ON public.contact_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid() AND status = 'new');

-- Ratings only for games that are public.
DROP POLICY IF EXISTS reviews_auth_insert ON public.game_reviews;
CREATE POLICY reviews_auth_insert ON public.game_reviews FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL AND auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND g.status = 'approved')
  );

-- ============================================================
-- 5) Rumbling Games Studio: repair garbled Arabic
-- ============================================================

UPDATE public.studios
SET name_ar = U&'\0627\0633\062A\0648\062F\064A\0648 \0631\0627\0645\0628\0644\0646\062C \0644\0644\0623\0644\0639\0627\0628',
    about_ar = U&'\0627\0633\062A\0648\062F\064A\0648 \0631\0627\0645\0628\0644\0646\062C \0644\0644\0623\0644\0639\0627\0628 \0627\0633\062A\0648\062F\064A\0648 \0645\0635\0631\064A \064A\0637\0648\0651\0631 \0644\0639\0628\0629 Knights of Light: The Prologue\060C \0648\0647\064A \0644\0639\0628\0629 \0623\0643\0634\0646 \0648\0645\063A\0627\0645\0631\0627\062A \0648\0644\0639\0628 \0623\062F\0648\0627\0631 \062A\062F\0648\0631 \0623\062D\062F\0627\062B\0647\0627 \0641\064A \0627\0644\0634\0631\0642 \0627\0644\0623\0648\0633\0637 \062E\0644\0627\0644 \0645\0639\0631\0643\0629 \062A\0627\0631\064A\062E\064A\0629 \0641\064A \0627\0644\0642\0631\0646 \0627\0644\0633\0627\0628\0639. \0627\0644\0644\0639\0628\0629 \0645\062A\0648\0641\0631\0629 \0639\0644\0649 \0645\062A\062C\0631 Steam\060C \0648\0647\064A \0627\0644\0645\0634\0631\0648\0639 \0627\0644\0631\0626\064A\0633\064A \0644\0644\0627\0633\062A\0648\062F\064A\0648.'
WHERE slug = 'rumbling-games-studio'
  AND (position(U&'\00FF' IN coalesce(name_ar, '')) > 0 OR position(U&'\00FF' IN coalesce(about_ar, '')) > 0);

COMMIT;

-- 015: Studio accounts no longer need admin approval.
--
-- Anyone can be a studio. A studio account gets the 'contributor' role (the
-- role that is allowed to submit games) the moment it is created, or the
-- moment a player switches to studio. Admins only review GAMES before they
-- are published, never the studio account itself.
--
-- Note: the 'contributor' role is the internal name for "studio". It has
-- nothing to do with open-source code contributors (the Hall of Fame).

BEGIN;

-- 1) New sign-ups: a studio sign-up is a contributor straight away.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE base_username text; final_username text; safe_name text; safe_avatar text; counter integer := 0;
        safe_account_type text; safe_role user_role; safe_developer_status text;
BEGIN
  base_username := lower(regexp_replace(split_part(NEW.email,'@',1),'[^a-zA-Z0-9_-]','','g'));
  IF length(base_username) < 3 THEN base_username := 'user'; END IF;
  base_username := left(base_username, 25);
  safe_name := left(coalesce(nullif(btrim(NEW.raw_user_meta_data->>'display_name'),''), base_username),60);
  safe_avatar := NEW.raw_user_meta_data->>'avatar_url';
  IF safe_avatar IS NULL OR length(safe_avatar) > 2048 OR safe_avatar !~ '^https://' THEN safe_avatar := NULL; END IF;
  safe_account_type := CASE WHEN NEW.raw_user_meta_data->>'account_type' = 'studio' THEN 'studio' ELSE 'player' END;
  safe_role := CASE WHEN safe_account_type = 'studio' THEN 'contributor'::user_role ELSE 'user'::user_role END;
  safe_developer_status := CASE WHEN safe_account_type = 'studio' THEN 'approved' ELSE 'none' END;
  final_username := base_username;
  LOOP
    BEGIN
      INSERT INTO public.profiles(id,username,display_name,avatar_url,account_type,role,developer_status)
      VALUES(NEW.id,final_username,safe_name,safe_avatar,safe_account_type,safe_role,safe_developer_status);
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      counter := counter + 1;
      final_username := left(base_username,25-length(counter::text)) || counter::text;
    END;
  END LOOP;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 2) Profile guard: a player who switches their OWN account to studio becomes
--    a contributor at once. Every other role change stays admin-only.
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE actor_role user_role; is_service boolean;
BEGIN
  is_service := public.security_is_service_role();
  IF is_service THEN RETURN NEW; END IF;
  actor_role := public.get_user_role(auth.uid());
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'immutable profile field';
  END IF;
  IF actor_role IS NULL OR actor_role NOT IN ('admin','super_admin') THEN
    -- Self-service studio switch (player -> studio). The trigger, not the
    -- client, decides the resulting role and status.
    IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN
      IF OLD.id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'account type changes are restricted'; END IF;
      IF NEW.account_type <> 'studio' THEN RAISE EXCEPTION 'account type changes are restricted'; END IF;
      NEW.role := CASE WHEN OLD.role = 'user' THEN 'contributor'::user_role ELSE OLD.role END;
      NEW.developer_status := 'approved';
      RETURN NEW;
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN RAISE EXCEPTION 'role changes are restricted'; END IF;
    IF NEW.developer_status IS DISTINCT FROM OLD.developer_status THEN
      RAISE EXCEPTION 'developer status changes are restricted';
    END IF;
  ELSE
    IF OLD.role = 'super_admin' AND auth.uid() <> OLD.id AND actor_role <> 'super_admin' THEN
      RAISE EXCEPTION 'only a super admin may modify a super admin';
    END IF;
    IF actor_role <> 'super_admin' AND NEW.role IS DISTINCT FROM OLD.role AND
      (OLD.role IN ('admin','super_admin') OR NEW.role IN ('admin','super_admin')) THEN
      RAISE EXCEPTION 'only a super admin may grant or revoke privileged roles';
    END IF;
    IF actor_role <> 'super_admin' AND OLD.role = 'super_admin' THEN RAISE EXCEPTION 'only a super admin may modify a super admin'; END IF;
  END IF;
  IF OLD.role='super_admin' AND NEW.role <> 'super_admin'
    AND (SELECT count(*) FROM public.profiles WHERE role='super_admin') <= 1 THEN
    RAISE EXCEPTION 'cannot remove the last super admin';
  END IF;
  RETURN NEW;
END $$;

-- 3) Existing studio accounts that were waiting for approval can submit now.
--    The SQL Editor has no signed-in user, so the profile guard would treat
--    this as an unauthorised role change. Pause the guard for this one
--    statement only (inside this transaction).
ALTER TABLE public.profiles DISABLE TRIGGER profiles_security_fields;
UPDATE public.profiles
SET role = 'contributor', developer_status = 'approved'
WHERE account_type = 'studio' AND role = 'user';
ALTER TABLE public.profiles ENABLE TRIGGER profiles_security_fields;

COMMIT;

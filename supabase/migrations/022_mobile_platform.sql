-- 022: mobile games (Google Play / App Store). Issue #9.
--
-- 1) games.platform also accepts 'mobile'. Mobile games are listed on /mobile,
--    apart from the Steam (/games) and itch.io (/itch) catalogs.
-- 2) games.google_play_url and games.app_store_url hold the store pages. A
--    mobile game needs at least one of them: a game can be Android-only or
--    iOS-only. Steam and itch.io games carry no mobile store links.
-- 3) Links are stored in one normalized form (the app normalizes them before
--    saving), so the unique indexes catch the same game listed twice:
--      https://play.google.com/store/apps/details?id=<package>
--      https://apps.apple.com/app/id<digits>
--
-- No RLS or trigger changes: protect_game_fields (007) and the games policies
-- do not depend on platform or on store links.
--
-- Run this whole file in the SQL Editor (nothing selected).
-- Idempotent: safe to run more than once.

BEGIN;

ALTER TABLE public.games ADD COLUMN IF NOT EXISTS google_play_url text;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS app_store_url text;

-- The 017 checks only know 'steam' and 'itch'; replace them.
ALTER TABLE public.games DROP CONSTRAINT IF EXISTS games_platform_check;
ALTER TABLE public.games ADD CONSTRAINT games_platform_check CHECK (platform IN ('steam', 'itch', 'mobile'));

ALTER TABLE public.games DROP CONSTRAINT IF EXISTS games_google_play_url_check;
ALTER TABLE public.games ADD CONSTRAINT games_google_play_url_check CHECK (
  google_play_url IS NULL OR (
    char_length(google_play_url) <= 300
    AND google_play_url ~ '^https://play\.google\.com/store/apps/details\?id=[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$'
  )
);

ALTER TABLE public.games DROP CONSTRAINT IF EXISTS games_app_store_url_check;
ALTER TABLE public.games ADD CONSTRAINT games_app_store_url_check CHECK (
  app_store_url IS NULL OR app_store_url ~ '^https://apps\.apple\.com/app/id[0-9]{1,15}$'
);

-- Each platform carries only its own store links. A mobile game needs at
-- least one of the two mobile links.
ALTER TABLE public.games DROP CONSTRAINT IF EXISTS games_platform_link_check;
ALTER TABLE public.games ADD CONSTRAINT games_platform_link_check CHECK (
  (platform = 'steam' AND itch_url IS NULL AND google_play_url IS NULL AND app_store_url IS NULL)
  OR (platform = 'itch' AND itch_url IS NOT NULL AND google_play_url IS NULL AND app_store_url IS NULL)
  OR (platform = 'mobile' AND itch_url IS NULL AND (google_play_url IS NOT NULL OR app_store_url IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS games_google_play_url_key ON public.games (lower(google_play_url)) WHERE google_play_url IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS games_app_store_url_key ON public.games (app_store_url) WHERE app_store_url IS NOT NULL;

COMMIT;

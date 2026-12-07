-- Mobile platform checks for migration 022.
-- Run ONLY on a disposable database that has migrations 001-022 applied and
-- minimal auth/storage stubs (auth.uid(), auth.role(), auth.users, storage.*).
-- Never run against production. The whole script runs in one transaction and
-- rolls back, so it leaves no rows behind. Each check prints PASS or raises.
--
-- Usage: psql "$DISPOSABLE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/mobile_platform_check.sql

BEGIN;

-- Service-role rights, so the game field-protection trigger (007) lets the
-- test rows in. These checks are about the table constraints only.
SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- Passes only if the statement succeeds.
CREATE OR REPLACE FUNCTION pg_temp.check_allows(stmt text, label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE NOTICE 'PASS %', label;
END $$;

-- Passes only if the statement raises an error.
CREATE OR REPLACE FUNCTION pg_temp.check_rejects(stmt text, label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE EXCEPTION 'FAIL %: statement was allowed', label;
EXCEPTION WHEN OTHERS THEN
  IF SQLERRM LIKE 'FAIL %' THEN RAISE; END IF;
  RAISE NOTICE 'PASS % (rejected: %)', label, SQLERRM;
END $$;

-- Inserts one draft game with the given platform and store links.
CREATE OR REPLACE FUNCTION pg_temp.game_sql(slug text, platform text, itch text, play text, apple text)
RETURNS text LANGUAGE sql AS $$
  SELECT format(
    'INSERT INTO public.games (slug, title, short_description, long_description, developer_name, status, platform, itch_url, google_play_url, app_store_url) '
    'VALUES (%L, %L, %L, %L, %L, %L, %L, %L, %L, %L)',
    slug, 'Mobile test ' || slug, 'A test game for checks.', 'A test game used only by the migration 022 checks.', 'Test Studio', 'draft',
    platform, itch, play, apple)
$$;

-- 1) A mobile game needs at least one store link, and either one is enough.
SELECT pg_temp.check_allows(pg_temp.game_sql('m022-android', 'mobile', NULL, 'https://play.google.com/store/apps/details?id=com.example.androidonly', NULL), 'Android-only mobile game');
SELECT pg_temp.check_allows(pg_temp.game_sql('m022-ios', 'mobile', NULL, NULL, 'https://apps.apple.com/app/id1000000001'), 'iOS-only mobile game');
SELECT pg_temp.check_allows(pg_temp.game_sql('m022-both', 'mobile', NULL, 'https://play.google.com/store/apps/details?id=com.example.both', 'https://apps.apple.com/app/id1000000002'), 'mobile game on both stores');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-none', 'mobile', NULL, NULL, NULL), 'mobile game without a store link');

-- 2) Each platform keeps its own links.
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-steam-play', 'steam', NULL, 'https://play.google.com/store/apps/details?id=com.example.steam', NULL), 'Steam game with a Google Play link');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-itch-apple', 'itch', 'https://creator.itch.io/m022', NULL, 'https://apps.apple.com/app/id1000000003'), 'itch.io game with an App Store link');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-mobile-itch', 'mobile', 'https://creator.itch.io/m022b', 'https://play.google.com/store/apps/details?id=com.example.itch', NULL), 'mobile game with an itch.io link');
SELECT pg_temp.check_allows(pg_temp.game_sql('m022-steam', 'steam', NULL, NULL, NULL), 'plain Steam game still allowed');
SELECT pg_temp.check_allows(pg_temp.game_sql('m022-itch', 'itch', 'https://creator.itch.io/m022c', NULL, NULL), 'plain itch.io game still allowed');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-android-os', 'android', NULL, 'https://play.google.com/store/apps/details?id=com.example.os', NULL), 'unknown platform value');

-- 3) Only normalized store links are stored.
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-play-host', 'mobile', NULL, 'https://evil.example/store/apps/details?id=com.example.x', NULL), 'Google Play link on another host');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-play-extra', 'mobile', NULL, 'https://play.google.com/store/apps/details?id=com.example.x&hl=en', NULL), 'Google Play link with extra query');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-play-http', 'mobile', NULL, 'http://play.google.com/store/apps/details?id=com.example.x', NULL), 'Google Play link over http');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-apple-country', 'mobile', NULL, NULL, 'https://apps.apple.com/eg/app/game/id1000000004'), 'App Store link not normalized');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-apple-js', 'mobile', NULL, NULL, 'javascript:alert(1)'), 'App Store link with javascript:');

-- 4) The same store page cannot be listed twice.
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-dup-play', 'mobile', NULL, 'https://play.google.com/store/apps/details?id=COM.EXAMPLE.ANDROIDONLY', NULL), 'duplicate Google Play link (any case)');
SELECT pg_temp.check_rejects(pg_temp.game_sql('m022-dup-apple', 'mobile', NULL, NULL, 'https://apps.apple.com/app/id1000000001'), 'duplicate App Store link');

-- 5) Removing the last store link from a mobile game is rejected.
SELECT pg_temp.check_rejects($$UPDATE public.games SET google_play_url = NULL WHERE slug = 'm022-android'$$, 'clearing the only store link');
SELECT pg_temp.check_allows($$UPDATE public.games SET app_store_url = NULL WHERE slug = 'm022-both'$$, 'clearing one of two store links');

ROLLBACK;

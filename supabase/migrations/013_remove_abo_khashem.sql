-- 013: Remove Abo Khashem and its studio, Moving Dimensions.
-- The game is not Egyptian, so it does not belong in EGGameDB.
-- Ratings, reviews, wishlist rows and other game_id children go with it via ON DELETE CASCADE.

DELETE FROM public.games
WHERE slug = 'abo-khashem' OR steam_app_id = '662840';

DELETE FROM public.studios
WHERE slug = 'moving-dimensions';

-- 014: Remove Light Dude and its studio, Dergham Games.
-- The listing was added by an admin, not by the studio. Removing it lets the
-- real developer sign up with a studio account and publish the game themselves.
-- Ratings, reviews and wishlist rows go with it via ON DELETE CASCADE.

DELETE FROM public.games
WHERE slug = 'light-dude' OR steam_app_id = '3055110';

DELETE FROM public.studios
WHERE slug = 'dergham-games';

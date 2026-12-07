-- 019: logos for the studios added in 018.
--
-- The image files are in public/studios/ and are served by the site.
-- Sources: each studio's Steam developer or curator page; Dergham Games'
-- logo is the one the site used before.
-- Only fills a missing logo, so a logo a studio uploaded itself is kept.
-- Run this whole file in the SQL Editor (nothing selected). Safe to run again.

BEGIN;

-- Service-role rights so protect_studio_fields (016) allows the update.
SELECT set_config('request.jwt.claim.role', 'service_role', true);

UPDATE public.studios s
SET logo_url = v.logo_url
FROM (VALUES
  ('psychoravens',  '/studios/psychoravens.jpg'),
  ('essssam',       '/studios/essssam.jpg'),
  ('2024studios',   '/studios/2024studios.jpg'),
  ('dergham-games', '/studios/dergham-games.png')
) AS v(slug, logo_url)
WHERE s.slug = v.slug
  AND (s.logo_url IS NULL OR s.logo_url = '');

COMMIT;

-- 021: List the xZYADx itch.io games under the developer name ZyadDev.
-- Run this whole file in the SQL Editor. Idempotent.

BEGIN;

-- Service-role rights so the field-protection trigger allows the update.
SELECT set_config('request.jwt.claim.role', 'service_role', true);

UPDATE public.games
SET developer_name = 'ZyadDev'
WHERE platform = 'itch' AND developer_name = 'xZYADx';

COMMIT;

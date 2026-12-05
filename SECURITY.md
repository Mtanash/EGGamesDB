# Security Policy

## Reporting a vulnerability

**Please don't open a public issue for security problems.**

Report it privately through GitHub: go to the [Security tab](https://github.com/Zeyad97/EGGamesDB/security) and click **Report a vulnerability**. Include:

- what the problem is and where (page, API route, table or policy),
- steps to reproduce it,
- what an attacker could do with it.

Use your own test accounts. Don't access, change or download other people's data, and don't run load or spam tests against eggamedb.com.

You'll get a reply within about a week. Once a fix is live, we're happy to credit you unless you'd rather stay anonymous.

## Scope

In scope: the code in this repository and the live site at `eggamedb.com`.

Out of scope: Supabase, Vercel and Steam themselves (report those to the vendor), social engineering, and reports from automated scanners without a working proof.

## How the project is protected

For contributors, so new code follows the same model:

- **Row Level Security on every table.** The browser only ever holds the public anon key. What a visitor, player, studio or admin can read and write is decided by Postgres policies in `supabase/migrations/`, not by the UI.
- **Triggers guard sensitive fields.** Users can't change their own role, approve their own game or studio page, or edit counters such as views and ratings (`protect_profile_security_fields`, `protect_game_fields`, `protect_studio_fields`).
- **Moderation before publishing.** New games and studio pages stay private until an admin approves them.
- **Server-only secrets.** `SUPABASE_SERVICE_ROLE_KEY` is used only in server code (`src/lib/supabase/admin.ts`) and lives in the hosting provider's environment settings, never in the repository.
- **Input handling.** Inputs are validated with zod, game descriptions are sanitized HTML, state-changing API routes check the request origin and are rate limited.
- **Sign-up abuse.** A Supabase hook limits accounts per network (`supabase/migrations/011_signup_ip_limit.sql`).
- **Supply chain.** Dependabot opens weekly update PRs, and CI fails on high-severity `npm audit` findings.

`supabase/tests/*.sql` contains checks for these rules. Run them against a test project, never production.

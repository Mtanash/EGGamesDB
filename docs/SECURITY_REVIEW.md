# Security review and risk assessment

**Date:** 7 December 2026 · **Scope:** the whole site as it is in this repository (Next.js app, API routes, Supabase schema, row-level security, storage rules, headers, dependencies) · **Status:** findings below are fixed in this change unless marked otherwise.

No review can promise that a site is 100% secure. This one checks every place where data enters or leaves the site, fixes what it found, and lists the risks that remain so they can be handled on purpose.

## How EGGameDB is protected

| Layer | What protects it |
|---|---|
| Database | Row-level security on every table. Field-protection triggers (`protect_game_fields`, `protect_studio_fields`, `protect_profile_security_fields`) stop users changing owners, roles, status, counters or review fields, even when they call the database directly. |
| Browser writes | The browser writes to Supabase directly for profiles, ratings, wishlists, reports, contact messages, studios and claims. So the database rules, not the forms, are the real boundary. |
| Server routes | Every state-changing route checks the `Origin` header, the signed-in user and their role, and is rate limited. The service-role key is only used server-side (`server-only`), in four admin-gated or rate-limited places. |
| Content | Game descriptions go through an allowlist HTML sanitizer when they are shown. Images and video are limited to known hosts by `next/image`, the sanitizer and the Content Security Policy. |
| Accounts | Supabase Auth with email confirmation, signup limits per IP (migration 011), and an allowlist for the auth redirect. |
| Headers | CSP, HSTS, `nosniff`, `frame-ancestors 'none'`, a strict referrer policy, COOP and a locked-down permissions policy. |

## Findings fixed in this change

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Medium | **Search filter injection.** `/api/search` put the search text into a PostgREST `or()` filter without quoting. Commas, dots and parentheses could add extra filter conditions. The outer `status = approved` filter and RLS still applied, so no private data leaked, but the query was attacker-shaped. | Values are now double-quoted and escaped (`orValue` in `src/app/api/search/route.ts`). |
| 2 | Medium | **Unvalidated sort column.** The `sort` URL parameter on `/games` and `/itch` was passed straight to `.order()`. | Sort is limited to five known columns. Search, genre and tag are capped at 64 characters, and the page number at 500 (`CatalogPage.tsx`). |
| 3 | Medium | **Open import proxy.** `/api/steam` and `/api/itch` fetched Steam and itch.io pages for anyone, so the server could be used for free scraping. | Both now require a signed-in studio or admin account (`src/lib/security/require-studio.ts`). Only the submit form uses them. |
| 4 | Medium | **`javascript:` links in profiles.** The profile form accepted any URL scheme for `website`, and the database had no check. Profiles are written straight from the browser, so the form check alone was never enough. React 19 refuses to run `javascript:` links when it renders them, which is why this was not exploitable today. | The form accepts only `http(s)` links. Migration 017 adds `profiles_website_http` and length limits for profile text. |
| 5 | Low | **Game links not checked in the database.** A studio account could insert a game directly with a non-Steam `steam_url` or a non-https image. Admins review every game before it is public, and React and the CSP block the dangerous cases, but the data was still accepted. | `games_links_https` check (migration 017). |
| 6 | Low | **Contact messages.** A sender could set the status (e.g. mark their own message `resolved`), and name, email and subject had no length limit. | The insert rule now requires `status = 'new'`, and lengths are capped (migration 017). |
| 7 | Low | **Ratings on hidden games.** Anyone who knew a pending game's id could rate it. | Ratings are only accepted for approved games (migration 017). |
| 8 | Low | **Database errors shown to users.** `/api/games` returned raw Postgres error text, which reveals table and constraint names. | A generic message is returned, and the detail goes to the server log. |
| 9 | Low | **No explicit HSTS.** Vercel adds it on its own domains, but the app did not set it. | `Strict-Transport-Security: max-age=63072000` in `next.config.ts`. |
| 10 | Info | **Games owned by the admin account.** Games the site added belonged to the super admin, and the game page showed that account as the developer. | Games can now have no owner (migration 017). The developer shown is the studio, and developers get their games through the new claim flow, which an admin approves. |

## New features reviewed

- **Game claims (`game_claims`, migration 017).** Only studio accounts can claim, only approved games, at most 5 open claims each, one open claim per game. The contact email is filled in by a database trigger from the account, never from the form. Approval runs only on the server, behind an admin check, and is guarded so two admins cannot both approve the same claim.
- **Approval emails.** Every name and note is escaped, and non-ASCII text is written as entities, so a studio name cannot inject HTML into an email. The API key is server-only, and a failed email never undoes the approval.
- **itch.io importer.** Only `https://<creator>.itch.io/<game>` URLs are fetched, redirects are not followed (no SSRF through redirects), the response size is capped, and the description is sanitized.
- **Mobile importer (`/api/mobile`).** Same model as itch.io: studio or admin account only, rate limited. Links are normalized first, so only `https://play.google.com/store/apps/details?id=<package>` pages and Apple's `itunes.apple.com/lookup` API are fetched, with no redirects followed and the page size capped. Store descriptions are plain text; they are HTML-escaped, then sanitized. Migration 022 enforces the same link format in the database.
- **HLS trailers.** Only Steam video hosts are allowed by `media-src` and `connect-src`. hls.js runs in a `blob:` worker, which the CSP allows explicitly.

## Checked and found sound

- Row-level security is on for all 14 tables, and every policy was read. Users can only read and write their own rows. Admin-only tables (`audit_logs`, `contact_messages`, `reports`) are readable by admins only.
- Owners cannot change `developer_id`, `owner_id`, `status`, ratings, view counts or review fields. Only admins and the server can.
- Storage: users upload only into a folder named after their own user id. Studio logos are writable only by the studio owner or admins.
- Security-definer functions pin their `search_path`. Internal functions (`handle_new_user`, `increment_view_count_server`, signup-IP helpers) cannot be called by `anon` or `authenticated`.
- The auth callback only redirects to five fixed paths, so it cannot be used as an open redirect.
- Admin pages are checked twice: in `proxy.ts` and again on the page itself.
- The game description sanitizer was tested against the usual bypasses (unknown tags, broken attributes, `javascript:`/entity-encoded links, nested tags). It keeps only an allowlist of tags, and links and images must be `https`, with images on known hosts.
- `npm audit --omit=dev`: 0 known vulnerabilities.

## Remaining risks (accepted for now)

| Risk | Why it remains | What would remove it |
|---|---|---|
| CSP allows `'unsafe-inline'` styles | Animations set inline styles. Inline styles cannot run code; scripts now need a per-request nonce (`src/lib/security/csp.ts`, set in `proxy.ts`). | Nothing urgent. |
| IPv6 and DNSSEC (internet.nl) | DNS and hosting settings, not code. | Turn on DNSSEC at the domain registrar; IPv6 depends on Vercel. |
| Rate limits fall back to per-server memory | Without `UPSTASH_REDIS_REST_URL`/`TOKEN` in Vercel, each server instance counts separately. | Confirm both are set in Vercel Production. |
| Studio owners can edit an approved page's about text and links without re-review | Only a name change sends the page back to review (migration 016 design). | Send changes to links and about text back to the queue too, or log them for admins. |
| Admin accounts are protected by a password only | MFA is a Supabase dashboard setting, not code. | Turn on MFA (TOTP) for every admin and super admin account, and enable leaked-password protection under Authentication → Policies. |
| Profiles are public | By design: the developer pages need them. They hold no email, IP or private data. | Keep private data out of `profiles`; put it in a table only the owner can read. |
| Claim proof is checked by a person | Ownership of a Steam or itch.io game cannot be proven automatically. | Ask for a post on the studio's official channel that mentions EGGameDB, or an email from the studio's own domain. The claim form already suggests both. |
| Supabase is a temporary backend | The move to a self-run PostgreSQL backend will need its own review: auth, row-level security (or a replacement in the API), storage and backups. | Repeat this review when the new backend lands. |

## Checklist for the admin

1. Run migrations **017** and **018** in the SQL Editor, in order, each file whole with nothing selected.
2. In Vercel, confirm `RESEND_API_KEY`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY` are set for Production, and that none of them starts with `NEXT_PUBLIC_`.
3. In Supabase: turn on MFA for admin accounts and enable leaked-password protection.
4. Rotate the service-role key if it has ever been pasted into chat, an issue, a screenshot or a shared file.

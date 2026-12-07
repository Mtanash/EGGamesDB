# Maintainer guide

For the project owner and anyone with write access. It covers how outside changes reach eggamedb.com, and how to keep the site and its keys safe.

## The big picture

```
Contributor's fork ──PR──▶ GitHub (CI + your review) ──merge──▶ main ──you deploy──▶ eggamedb.com
                                                                  │
                                       migration file in the PR ──┴──▶ you run it in Supabase
```

- Contributors **never** get the production keys or database. They use demo mode or their own Supabase project.
- A pull request changes **nothing** until you merge it.
- A merge changes **nothing on the live site** until you deploy.
- Database changes arrive as new files in `supabase/migrations/`. **You** decide when to run them on production.

## One-time GitHub setup

### Protect `main`

**Settings → Rules → Rulesets → New ruleset → New branch ruleset**

1. **Ruleset name:** `Protect main` · **Enforcement status:** Active.
2. **Bypass list:** add **Repository admin** (that's you, for emergencies). Leave it empty if you want the rules to apply to you too.
3. **Target branches → Add target → Include default branch.**
4. Tick:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging**: Required approvals `1`, plus **Dismiss stale pull request approvals when new commits are pushed** and **Require conversation resolution before merging**
   - **Require status checks to pass**: tick **Require branches to be up to date before merging**, then **Add checks** and pick `Lint & Type Check` and `Build`. They show up in the list after CI has run once.
5. **Create.**

With a bypass, you can still push small fixes straight to `main`. Without one, you work through pull requests like everyone else.

### Other settings

| Where | Setting |
|---|---|
| Settings → General → Pull Requests | Allow **squash merging** only. Tick **Automatically delete head branches**. |
| Settings → Actions → General | **Fork pull request workflows**: Require approval for first-time contributors. **Workflow permissions**: Read repository contents. |
| Settings → Code security | Turn on **Dependabot alerts**, **Secret scanning** and **Push protection**, and **Private vulnerability reporting**. |
| Issues → Labels | Create `good first issue`, `help wanted`, `translation`, `database`. |

## Reviewing a pull request

1. Wait for CI to be green. A first-time contributor's CI runs only after you click **Approve and run**. Skim the diff first.
2. Read the diff: **Files changed** tab.
3. Watch for these:
   - **Files under `.github/`.** Workflow changes can try to read secrets. Be strict.
   - **New `supabase/migrations/*.sql`.** Check every table enables RLS and every policy is narrow. No `USING (true)` on writes. No `GRANT ... TO anon` on writes. No `SECURITY DEFINER` without `SET search_path`.
   - **`createAdminClient()` or `SUPABASE_SERVICE_ROLE_KEY`** in new code. It bypasses all security rules, so ask why.
   - **`dangerouslySetInnerHTML`** without `sanitize-html`.
   - **New dependencies in `package.json`.** Are they well known and maintained?
   - New text without both `en.json` and `ar.json` entries.
4. Try it locally if it's more than a small fix:
   ```bash
   gh pr checkout 123
   npm install && npm run dev
   ```
5. **Approve** or **Request changes** with a clear comment. To merge: **Squash and merge**.

To decline, close the PR with a short, kind reason.

## Releasing to eggamedb.com

After merging:

```bash
git checkout main
git pull
npm ci
npm run build
vercel --prod
```

If the merged PR added a migration, **run the migration first**, then deploy. In Supabase, go to **SQL Editor**, paste the new file and **Run**. Run only the new file, never the old ones on production.

If Vercel is connected to the GitHub repo, keep **Settings → Git → Git Fork Protection** on. Preview builds for fork pull requests then wait for your approval and can't read your environment variables.

## Secrets: where they live

| Secret | Lives in | Never in |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` on your machine, Vercel environment variables | the repo, issues, screenshots, chat |
| Supabase database password | your password manager | anywhere else |
| `UPSTASH_REDIS_REST_TOKEN` | `.env.local`, Vercel | the repo |
| SMTP / Resend API key | Supabase Auth settings | the repo |
| `RESEND_API_KEY` (studio approval emails) | `.env.local`, Vercel | the repo |

The anon key and project URL are public by design. Row Level Security protects the data.

**If a secret leaks:**
1. In Supabase, go to **Project Settings → API**, then roll the leaked key (JWT secret or API key).
2. Update it in Vercel and `.env.local`, then redeploy.
3. Deleting the commit is not enough: anything pushed to a public repo must be treated as stolen.

## Admin accounts

- Turn on multi-factor authentication for your Supabase, Vercel and GitHub accounts.
- Keep the number of `admin` and `super_admin` users small.
- To make someone an admin, use **Admin → Users** while signed in as super admin. Don't share database access.

# Contributing to EGGameDB

Thanks for helping the Egyptian games scene get seen. This guide covers how to set up the project, what a good pull request looks like, and what happens after you open one.

## How contributing works

```
 You                                   Maintainer
 ───                                   ──────────
 Fork the repo
 Make a branch, write code
 Open a pull request  ───────────────▶ CI runs lint, types and build
                                        Maintainer reviews the code
                       ◀─────────────── Asks for changes, or approves
 Push fixes (optional)
                                        Maintainer merges
                                        Maintainer deploys to eggamedb.com
```

- **Nothing you push goes live on its own.** Only a maintainer can merge into `main` and deploy.
- **You never get access to the production database or its keys.** You develop against demo mode or your own free Supabase project.
- **Database changes are migration files.** You add a numbered SQL file. The maintainer reviews it and runs it on production by hand.

## 1. Set up

Requirements: **Node.js 20.9+** and Git.

```bash
git clone https://github.com/<your-username>/EGGamesDB.git
cd EGGamesDB
npm install
cp .env.example .env.local
npm run dev
```

The site opens at <http://localhost:3000> in **demo mode** (sample games, no sign-in). That covers most UI work.

For features that need accounts, submissions or the admin panel, connect your own Supabase project. It takes about ten minutes: [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## 2. Pick something to work on

- Browse [open issues](https://github.com/Zeyad97/EGGamesDB/issues). [`good first issue`](https://github.com/Zeyad97/EGGamesDB/labels/good%20first%20issue) is a good start.
- Comment on the issue so others know you're on it.
- For a big change (new page, new table, redesign), **open an issue first** and agree on the approach before writing code.

Adding a game or a studio? You don't need code for that. Sign up on [eggamedb.com](https://www.eggamedb.com) with a studio account.

## 3. Make your change

```bash
git checkout -b fix/short-description
```

### Rules that keep the project healthy

**Text and translations**
- Every visible string goes in `src/i18n/messages/en.json` **and** `ar.json`. Never hard-code text in components.
- If you can't write Arabic, put the English text in `ar.json` and say so in the PR. Someone will translate it.
- Use logical CSS (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`) so the layout works right-to-left.

**Code**
- TypeScript everywhere; avoid `any`.
- Use the `Link` and `useRouter` from `@/i18n/navigation`, not from `next/link`, so the language prefix is kept.
- This is **Next.js 16**. Read the matching guide in `node_modules/next/dist/docs/` before using an API you remember from older versions. `params` is a Promise; middleware lives in `src/proxy.ts`.
- Validate all user input with the zod schemas in `src/lib/validators/`.
- Never render user HTML without `src/lib/security/sanitize-html.ts`.

**Database**
- Never edit an existing migration. Add a new file: `supabase/migrations/0NN_short_name.sql`, using the next number.
- Every new table must `ENABLE ROW LEVEL SECURITY` and define its policies in the same file.
- Write migrations so running them twice is safe (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `CREATE OR REPLACE`).
- Explain in the PR what the migration changes and who can read or write the new data.

**Secrets**
- Never commit `.env.local`, keys, tokens, passwords or real user data.
- Don't use `SUPABASE_SERVICE_ROLE_KEY` (`createAdminClient()`) in new code unless there's no other way. If you must, explain why in the PR.

## 4. Check before you push

```bash
npm run lint
npx tsc --noEmit
npm run build
```

All three must pass; CI runs the same checks. Also try your change:
- in English **and** Arabic,
- on a phone-sized window and on desktop,
- in light **and** dark theme.

## 5. Open a pull request

- Use a clear title: `Fix wishlist button on mobile`, `Add genre filter to Developers page`.
- Fill in the template. Add screenshots for UI changes.
- Keep it focused. One PR, one change.
- Link the issue: `Closes #123`.

### What happens next

| Step | Who | What |
|---|---|---|
| CI | Automatic | Lint, types, build. A red check means something to fix. |
| Review | Maintainer | Comments, asks for changes, or approves. |
| Merge | Maintainer | Squash-merges into `main`. |
| Release | Maintainer | Deploys to eggamedb.com and runs any migration. |
| Credit | Automatic | Your GitHub profile appears in the Hall of Fame on the About page. |

A PR can be closed without merging if it doesn't fit the project. That's not personal; the issue discussion helps avoid it.

## Code of Conduct

Be kind and constructive. Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Questions

Open a [discussion or issue](https://github.com/Zeyad97/EGGamesDB/issues), or use the [contact page](https://www.eggamedb.com/en/contact).

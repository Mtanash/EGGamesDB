<div align="center">

<img src="public/icon-192.png" width="88" height="88" alt="EGGameDB logo">

# EGGameDB

**The open database of games made in Egypt.**

Discover Egyptian games on Steam, follow the studios that make them, and help the scene get seen.
English and Arabic, with full right-to-left support.

[**eggamedb.com**](https://www.eggamedb.com) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/Zeyad97/EGGamesDB/issues/new/choose) · [Security](SECURITY.md)

[![CI](https://github.com/Zeyad97/EGGamesDB/actions/workflows/ci.yml/badge.svg)](https://github.com/Zeyad97/EGGamesDB/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-d6b15a.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e)

</div>

---

## What it does

| For players | For studios | For admins |
|---|---|---|
| Browse and search Egyptian games | Sign up as a studio and add games right away | Review every game before it goes live |
| Rate games and keep a wishlist | Build a studio page for the Developers page | Approve or reject studio pages, with a note |
| Read about every studio | Import game details from Steam, itch.io, Google Play or the App Store | Handle reports, ratings and messages |
| Browse Steam, itch.io and mobile games separately | Claim a listed game for their account | Approve or reject game claims |

**Nothing goes public without an admin.** New games and new studio pages wait in the admin panel until they are approved.

## Tech stack

- **[Next.js 16](https://nextjs.org)** (App Router) with React 19 and TypeScript
- **[Supabase](https://supabase.com)**: Postgres, auth and storage, protected by Row Level Security (temporary, see below)
- **[next-intl](https://next-intl.dev)** for English and Arabic routes (`/en/...`, `/ar/...`)
- **Tailwind CSS 4**, Framer Motion and Zustand
- Hosted on **Vercel**

> **Backend status:** Supabase is the **temporary** backend. We are building our own backend on **PostgreSQL** to replace it. Until it ships, everything runs on Supabase as described here. The schema in `supabase/migrations/` is plain Postgres and will carry over. Avoid adding new dependencies on Supabase-only features, such as new Edge Functions or Realtime channels, where plain Postgres would do.

## Run it locally in 2 minutes

You need **Node.js 20.9 or newer**.

```bash
git clone https://github.com/Zeyad97/EGGamesDB.git
cd EGGamesDB
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. With no database connected, the site runs in **demo mode** with sample games, which is enough for most UI work.

Need sign-in, submissions or the admin panel? Create your own free Supabase project and follow [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md). You never need access to the production database.

## Contributing

Contributions are welcome: bug fixes, UI polish, Arabic translations, accessibility, performance and new features.

1. Read **[CONTRIBUTING.md](CONTRIBUTING.md)**.
2. Fork the repo, make your change on a branch, and open a pull request.
3. CI runs lint, type checks and a build. A maintainer reviews it.
4. Once merged, it ships to [eggamedb.com](https://www.eggamedb.com) and you join the Hall of Fame on the About page.

Looking for a place to start? See issues labelled [`good first issue`](https://github.com/Zeyad97/EGGamesDB/labels/good%20first%20issue).

## Project layout

```
src/
  app/[locale]/        Pages, grouped by access: (public) (auth) (protected) (admin)
  app/api/             Server routes: games, Steam import, search, auth callback
  components/          UI, split by area: games, studios, profile, admin, layout
  i18n/messages/       en.json and ar.json; every text lives here
  lib/                 Supabase clients, validators, security helpers, Steam
supabase/
  migrations/          Database schema, numbered, applied in order
  templates/           Auth email templates
  tests/               SQL checks for the security rules
docs/                  Self-hosting, maintainer guide, architecture notes
```

## Security

Found a vulnerability? Please **don't** open a public issue. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Game names, art and trademarks belong to their studios.

<div align="center">
<sub>Made in Egypt 🇪🇬 by <a href="https://zyaddev.com">ZYAD</a> and contributors.</sub>
</div>

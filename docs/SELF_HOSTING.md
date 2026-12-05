# Run EGGameDB with your own database

Demo mode (no `.env.local` keys) is enough for most UI work. Follow this guide when you need real accounts, game submissions, studio pages or the admin panel.

You create **your own** free Supabase project. It is completely separate from eggamedb.com: nothing you do here touches production data.

## 1. Create a Supabase project

1. Sign in at [supabase.com](https://supabase.com) and click **New project**.
2. Pick any name, a strong database password and the closest region. The free plan is fine.
3. When it's ready, open **Project Settings → API** and copy into `.env.local`:

| Supabase value | `.env.local` key |
|---|---|
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` `public` key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` key (secret) | `SUPABASE_SERVICE_ROLE_KEY` |

## 2. Create the database

Open **SQL Editor → New query**. Run every file in `supabase/migrations/` **in number order**, from `001` to the last one: open the file, copy everything, paste, **Run**. Wait for "Success" before the next one.

> Running a migration twice is safe. If one fails, read the error, fix the cause and run that same file again before moving on.

The migrations create the tables, the security rules (Row Level Security), the triggers and the storage buckets. You don't create buckets by hand.

## 3. Configure sign-in

**Authentication → URL Configuration**

- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** add `http://localhost:3000/**`

**Authentication → Sign In / Providers → Email**

- Keep **Email** enabled.
- For quick local testing you can turn **Confirm email** off. Then new accounts sign in without an email link.

Optional:

- **Branded emails:** paste the files from `supabase/templates/` into **Authentication → Email Templates** (see `supabase/templates/README.md`).
- **Sign-up limit per network:** see `supabase/hooks/README.md`.

## 4. Make yourself an admin

1. Run `npm run dev`, open <http://localhost:3000> and register an account.
2. In **SQL Editor**, run this with your username (shown on your profile page):

```sql
BEGIN;
ALTER TABLE public.profiles DISABLE TRIGGER profiles_security_fields;
UPDATE public.profiles SET role = 'super_admin' WHERE username = 'your_username';
ALTER TABLE public.profiles ENABLE TRIGGER profiles_security_fields;
COMMIT;
```

The trigger is paused only for that one statement: it normally blocks every role change that doesn't come from a signed-in admin.

3. Sign out and in again. **Admin** now appears in the account menu.

## 5. Try the main flows

| Flow | How |
|---|---|
| Player | Register as **Player**, add games to your wishlist, rate a game. |
| Studio | Register a second account as **Studio**, fill in **Profile → Studio page**, then **Add game**. |
| Admin | With your admin account, open **Admin**: approve the game in **Game queue** and the studio page in **Studios**. |

## Roles

| Role | Can do |
|---|---|
| Visitor | Browse approved games and approved studio pages. |
| Player (`user`) | Wishlist, ratings, reports. |
| Studio (`contributor`) | Everything a player can do, plus add games and edit its own studio page. Both wait for admin approval. |
| Admin | Approve or reject games and studio pages, moderate ratings, reports and messages. |
| Super admin | Everything, plus changing other users' roles and deleting accounts. |

`contributor` is the database name for a studio account. It is unrelated to open-source code contributors.

## Deploy your own copy (optional)

1. Import your fork in [Vercel](https://vercel.com/new).
2. Add the same environment variables from `.env.local` under **Settings → Environment Variables**, and set `NEXT_PUBLIC_APP_URL` to your domain.
3. Add your domain to the Supabase **Site URL** and **Redirect URLs**.

## Troubleshooting

| Problem | Fix |
|---|---|
| The site still shows demo games | Restart `npm run dev` after editing `.env.local`. Check the URL starts with `https://`. |
| Confirmation link does nothing | Make sure **Redirect URLs** contains `http://localhost:3000/**`. |
| `role changes are restricted` | Use the admin SQL in step 4 with the trigger lines included. |
| "Studio pages are not enabled yet" | You skipped a migration. Run the files in order up to the last one. |

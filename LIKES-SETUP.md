# Project likes (shared counts)

Each project card has a heart button with a real, shared count across all
visitors — not just stored in one person's browser. It's backed by a small
serverless API (`/api/likes.js`) and a Supabase (Postgres) database.

## One-time setup

**1. Connect a Supabase database to this Vercel project.**

In the Vercel dashboard: **Project → Storage → Marketplace → Supabase**
(or, if you already have a Supabase project, **Settings → Integrations →
Supabase** and link the existing one instead of creating a new one).

Either way, Vercel automatically adds the environment variables this route
needs (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a few other name
variants) — you don't need to copy/paste any keys by hand.

**2. Run the SQL setup script once.**

Open your project in the **Supabase dashboard → SQL Editor → New query**,
paste in everything from `/supabase/setup.sql`, and click **Run**. This
creates:

- a `project_likes` table (one row per project, with a count)
- a Postgres function, `increment_like()`, that does the actual +1 as a
  single atomic database operation — so two people liking the same project
  at the same instant can't race each other and lose a count
- a read-only policy so anyone can see the counts, while writes are only
  possible through that function (not by hitting the table directly)

**3. Deploy.** `@supabase/supabase-js` is already listed in `package.json`,
so Vercel installs it automatically during the build. No further code
changes needed — the heart button on each project card will start saving
real, shared counts right after this deploy.

## How it works

- **GET /api/likes** returns the current like count for every project.
- **POST /api/likes** with `{ "id": "<project-slug>" }` calls the
  `increment_like()` database function for that project and returns the
  new total.
- A project's "id" is generated automatically from its name (lowercased,
  spaces to hyphens) — you don't need to add anything to `projects.json`
  for this to work.
- Each visitor's browser remembers (via `localStorage`) which projects
  they've already liked, so clicking again doesn't double-count. This is
  just a courtesy so people don't rapid-click their own button — the real
  count always lives in the database and is shared by everyone regardless.

## If the database isn't connected yet

The buttons still render and won't break the page. `/api/likes` responds
with a clear "not configured yet" status, counts show as 0, and clicking a
heart quietly fails with a small toast ("Couldn't save your like — try
again"). Nothing else on the site depends on this feature.

## Checking it's working

After deploying, open your site, open the browser's Network tab, and click
a heart. You should see a `POST /api/likes` request come back with a
`count` in the response. If it comes back with a 503, the environment
variables aren't wired up yet — double-check step 1. If it's a 500, open
the Vercel function logs for `/api/likes` — the actual Postgres/Supabase
error is logged there (never sent to the browser, to avoid leaking
internals), and it usually points straight at what's missing, most often
that `/supabase/setup.sql` hasn't been run yet.

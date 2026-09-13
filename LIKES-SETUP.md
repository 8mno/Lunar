# Project likes (shared counts)

Each project card has a heart button with a real, shared count across all
visitors — not just stored in one person's browser. It's backed by a small
serverless API (`/api/likes.js`) and a Redis database.

## One-time setup on Vercel

1. In your Vercel project dashboard: **Storage → Marketplace → add a database**.
   Pick an **Upstash Redis** database (this is the direct successor to Vercel's
   old built-in KV, which has been retired — Upstash is Vercel's recommended
   replacement and uses the same kind of storage).
2. Connect it to this project. Vercel will automatically add the right
   environment variables (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, or
   `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` depending on how it's
   provisioned — `api/likes.js` checks both names).
3. Deploy. `@upstash/redis` is already listed in `package.json`, so Vercel
   installs it automatically during the build.

That's it — no code changes needed after that. The button on each project
card will start saving real counts immediately after deploy.

## How it works

- **GET /api/likes** returns the current like count for every project.
- **POST /api/likes** with `{ "id": "<project-slug>" }` increments that
  project's count by one and returns the new total.
- The project's "id" is auto-generated from its name (lowercased, spaces to
  hyphens) — you don't need to add anything to `projects.json` for this to
  work.
- Each visitor's browser remembers (via `localStorage`) which projects
  they've already liked, so clicking again doesn't double-count — but this
  is just a convenience so people don't rapid-click their own button; the
  actual count lives in Redis and is shared by everyone.

## If the database isn't set up yet

The buttons still work and won't break the page — they'll just show "0" and
any click will quietly fail with a small toast ("Couldn't save your like").
Nothing about the rest of the site depends on this.

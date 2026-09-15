# Lunar Team site — setup notes

This covers three things that need manual setup or ongoing maintenance:
adding team members, the shared project-likes feature, and Discord profile
decorations. Everything else in the site works out of the box.

---

## 1. Adding team members

### ⚠️ customColor must be a quoted string, or the WHOLE page breaks

This is the #1 way to break the members page. `members.json` is strict
JSON — **one wrong character anywhere in the file stops every member
from loading**, not just the one you were editing.

```json
"customColor": "#7c4ddd"     ✅ correct — quotes around the hex code
"customColor": #7c4ddd       ❌ breaks the whole file — missing quotes
"customColor": 7c4ddd        ❌ breaks the whole file — missing quotes AND #
"customColor": null          ✅ correct — use this to auto-extract from their avatar
```

Also watch out for a **trailing comma** after the last item in a list —
this is valid in JavaScript but not in JSON:

```json
"links": [
  { "title": "GitHub", "url": "...", "icon": "fab fa-github" },
  { "title": "Discord", "url": "...", "icon": "fab fa-discord" },   ❌ remove this comma if it's the last item
]
```

If the page shows "members.json has a syntax error", it will now also
show you exactly what's wrong and roughly where — fix that line and
refresh. A free tool like https://jsonlint.com is also a fast way to
check the whole file before saving.

### Format

Edit `members.json`. Each entry:

```json
{
  "discord_id": "123456789012345678",
  "role": "Founder",
  "customColor": null,
  "links": [
    { "title": "GitHub", "url": "https://github.com/yourname", "icon": "fab fa-github", "class": "s-github" },
    { "title": "Discord", "url": "https://discord.com/users/123456789012345678", "icon": "fab fa-discord", "class": "s-discord" },
    { "title": "Twitter", "url": "https://twitter.com/yourname", "icon": "fab fa-twitter", "class": "s-twitter" }
  ]
}
```

- **discord_id** — the member's real Discord user ID (right-click their name in Discord with Developer Mode on → Copy User ID).
- **Important:** for live presence/avatar to show, each member must join the Lanyard public Discord server: https://discord.gg/lanyard — Lanyard only tracks presence for members of that server. Without this, the card falls back to a "Presence unavailable" state.
- **role** — shown under their name (e.g. "Founder", "Developer"). Optional.
- **customColor** — a hex string **in quotes** (e.g. `"#7c4ddd"`) to force the card's accent color. Leave as `null` (no quotes on `null`) to auto-extract a color from their Discord avatar instead. An invalid value (missing `#`, wrong length, not a real hex code) is now ignored safely and falls back to the auto-extracted or default color — it won't break the page, but it also won't do what you wanted, so double check it if the color isn't showing.
- **links** — as many as you want. `class` controls the button's hover tint; existing options are `s-discord`, `s-github`, `s-twitter`, `s-telegram`, or omit for a generic style. Any Font Awesome icon class works for `icon`.

Remove the placeholder entry (`discord_id: "000000000000000000"`) once you've added real members.

---

## 2. Project likes (shared counts)

Each project card has a heart button with a real, shared count across all
visitors — not just stored in one person's browser. It's backed by a small
serverless API (`/api/likes.js`) and a Supabase (Postgres) database.

### One-time setup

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

### How it works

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

### If the database isn't connected yet

The buttons still render and won't break the page. `/api/likes` responds
with a clear "not configured yet" status, counts show as 0, and clicking a
heart quietly fails with a small toast ("Couldn't save your like — try
again"). Nothing else on the site depends on this feature.

### Checking it's working

After deploying, open your site, open the browser's Network tab, and click
a heart. You should see a `POST /api/likes` request come back with a
`count` in the response. If it comes back with a 503, the environment
variables aren't wired up yet — double-check step 1. If it's a 500, open
the Vercel function logs for `/api/likes` — the actual Postgres/Supabase
error is logged there (never sent to the browser, to avoid leaking
internals), and it usually points straight at what's missing, most often
that `/supabase/setup.sql` hasn't been run yet.

---

## 3. Avatar decorations, profile banners & nameplates

Member cards can show a real Discord avatar decoration ring, profile
banner image, and nameplate badge — the same visual layer Discord's own
profile popouts show. This data does **not** come from the live presence
feed (Discord only sends a minimal user object over that), so it needs its
own small pipeline:

`api/profiles.js` (a scheduled job) → Discord's REST API (bot-authenticated)
→ cached in Supabase → `api/profile-cache.js` (read-only) → `members.js`

### One-time setup

**1. Create a Discord bot.**

Go to https://discord.com/developers/applications → **New Application** →
give it any name (this never needs to join a server or have any
permissions — it's only used to call `GET /users/{id}`, which works for
any public Discord user). Open **Bot** in the sidebar, click **Reset
Token**, and copy it.

**2. Add the bot token to Vercel.**

Project → Settings → Environment Variables → add `DISCORD_BOT_TOKEN` with
the value you copied. **Never commit this token to the repo or share it —
anyone with it can control that bot application.**

**3. Run the SQL migration** (if you haven't already run the full
`/supabase/setup.sql`, run it now — it includes the `discord_profiles`
table this feature needs).

**4. Deploy.** The cron job in `vercel.json` runs `/api/profiles`
automatically once a day (6:00 UTC) once deployed to production — Vercel
crons don't run on preview deployments, and the Hobby plan allows at most
once-per-day scheduling, which is more than enough since decorations and
banners change rarely.

**5. (Optional) Trigger it immediately instead of waiting for the next
scheduled run:**

```
vercel crons run /api/profiles
```

(This requires having already deployed with the cron configured — see
`vercel crons` in the Vercel CLI docs.)

### How it works

- `/api/profiles` loops through every member in `members.json`, calls
  Discord's `GET /users/{id}` with the bot token, and stores whatever
  avatar decoration, banner, and nameplate data comes back — including
  overwriting with "none" if a member has since removed one.
- `/api/profile-cache` is what the members page actually calls — a
  public, read-only endpoint that just returns whatever's cached, with no
  bot token involved. This keeps the bot token strictly server-side.
- If a member has never had `/api/profiles` run for them yet, or has none
  of these set on Discord, their card just doesn't show that layer —
  nothing breaks or looks empty/broken.
- A decoration image that fails to load (stale cache, asset removed) is
  automatically hidden rather than showing a broken-image icon.

### Nameplate colors

Discord's nameplate objects come with a `palette` name (e.g. `"crimson"`,
`"violet"`, `"forest"`) rather than a hex code. `members.css` maps the
known palette names to matching colors. If Discord adds new palette names
in the future, an unrecognized one just falls back to the member's own
accent color rather than looking wrong.

### If the bot token isn't set up yet

Everything still works exactly as before — `/api/profile-cache` returns
an empty set instead of erroring, and cards render with the plain
gradient banner and no decoration ring, same as they did before this
feature existed.

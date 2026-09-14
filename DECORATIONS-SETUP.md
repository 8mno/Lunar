# Avatar decorations, profile banners & nameplates

Member cards can show a real Discord avatar decoration ring, profile
banner image, and nameplate badge — the same visual layer Discord's own
profile popouts show. This data does **not** come from the live presence
feed (Discord only sends a minimal user object over that), so it needs its
own small pipeline:

`api/profiles.js` (a scheduled job) → Discord's REST API (bot-authenticated)
→ cached in Supabase → `api/profile-cache.js` (read-only) → `members.js`

## One-time setup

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

**3. Run the SQL migration (if you haven't already run the full
`/supabase/setup.sql`, run it now — it includes the `discord_profiles`
table this feature needs).**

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

## How it works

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

## Nameplate colors

Discord's nameplate objects come with a `palette` name (e.g. `"crimson"`,
`"violet"`, `"forest"`) rather than a hex code. `members.css` maps the
known palette names to matching colors. If Discord adds new palette names
in the future, an unrecognized one just falls back to the member's own
accent color rather than looking wrong.

## If the bot token isn't set up yet

Everything still works exactly as before — `/api/profile-cache` returns
an empty set instead of erroring, and cards render with the plain
gradient banner and no decoration ring, same as they did before this
feature existed.

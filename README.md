# Lunar Team site — full setup walkthrough

This walks through every single step needed to get the site fully
working, in order, assuming nothing is set up yet. It covers three
things: adding real team members, turning on shared project likes, and
turning on Discord avatar decorations/banners/nameplates. If some of
this is already done, just skip ahead to the part you need.

You'll need: access to this project's Vercel dashboard, a Discord
account, and a text editor.

---

## Part 1 — Adding real team members

### Step 1. Open `members.json`

It's in the root of the project. Right now it has one placeholder entry
that looks like this:

```json
[
    {
        "discord_id": "000000000000000000",
        "role": "Founder",
        "customColor": null,
        "links": [
            { "title": "GitHub", "url": "https://github.com/", "icon": "fab fa-github", "class": "s-github" },
            { "title": "Discord", "url": "https://discord.com/users/000000000000000000", "icon": "fab fa-discord", "class": "s-discord" },
            { "title": "Twitter", "url": "https://twitter.com/", "icon": "fab fa-twitter", "class": "s-twitter" }
        ]
    }
]
```

### Step 2. Get the first real member's Discord user ID

1. Open Discord (desktop app or web).
2. Click the gear icon (User Settings) in the bottom-left corner.
3. Click **Advanced** in the left sidebar.
4. Turn on **Developer Mode**.
5. Close settings. Find the person anywhere in Discord (a server
   member list, a DM, etc.).
6. Right-click their name or avatar.
7. Click **Copy User ID** at the bottom of the menu.
8. You now have their ID on your clipboard — it's a long number, e.g.
   `123456789012345678`.

### Step 3. Make sure that member is on the Lanyard Discord server

This step matters — skip it and their card will show "Presence
unavailable" forever, even though nothing is actually broken.

1. Go to https://discord.gg/lanyard in a browser.
2. Click **Accept Invite** (or **Join**) and confirm.
3. Do this once per member you're adding — each person needs to be a
   member of that server for Discord to send their live status to
   Lanyard.

### Step 4. Replace the placeholder entry

1. In `members.json`, replace `000000000000000000` (both places it
   appears) with the real ID you copied in Step 2.
2. Change `"role"` to whatever fits — e.g. `"Founder"`, `"Developer"`,
   `"Moderator"`. This is just a text label shown under their name.
3. Update the `links` array:
   - Change each `url` to that member's actual profile link.
   - For the Discord entry, the URL format is
     `https://discord.com/users/<their ID>` — same ID from Step 2.
   - Add or remove link objects as needed. Each one needs `title`,
     `url`, and `icon` (any Font Awesome icon class, e.g.
     `"fab fa-twitter"`). `class` is optional and just tints the
     button on hover — use `s-discord`, `s-github`, `s-twitter`, or
     `s-telegram` if you want that, or leave it out.
4. Leave `"customColor": null` for now unless you already want to set
   a fixed color — see Step 6 below.

### Step 5. Add more members (repeat as needed)

For each additional person:

1. Repeat Steps 2 and 3 for them (get their ID, get them into the
   Lanyard server).
2. In `members.json`, add a comma after the closing `}` of the last
   entry.
3. Paste in a new `{ ... }` block with the same shape as Step 4, filled
   in with their info.

Example of two members side by side:

```json
[
    {
        "discord_id": "111111111111111111",
        "role": "Founder",
        "customColor": null,
        "links": [
            { "title": "GitHub", "url": "https://github.com/alice", "icon": "fab fa-github", "class": "s-github" }
        ]
    },
    {
        "discord_id": "222222222222222222",
        "role": "Developer",
        "customColor": null,
        "links": [
            { "title": "GitHub", "url": "https://github.com/bob", "icon": "fab fa-github", "class": "s-github" }
        ]
    }
]
```

### Step 6. (Optional) Set a fixed accent color instead of auto-detecting one

By default, each member's card color is automatically picked from
their Discord avatar. To lock it to a specific color instead:

1. Pick a hex color, e.g. `#7c4ddd`.
2. Set `"customColor": "#7c4ddd"` — **the quotes around it matter, see
   the warning below.**

### ⚠️ Step 7. Before you save — check for the #1 mistake

`members.json` is strict JSON. **One wrong character anywhere in the
file stops every member from loading, not just the one you were
editing.** The most common way this happens:

```json
"customColor": "#7c4ddd"     ✅ correct — quotes around the hex code
"customColor": #7c4ddd       ❌ breaks the whole file — missing quotes
"customColor": 7c4ddd        ❌ breaks the whole file — missing quotes AND #
"customColor": null          ✅ correct — no quotes on null itself
```

The second most common mistake: a **trailing comma** after the last
item in a list. This is allowed in JavaScript but not JSON:

```json
"links": [
  { "title": "GitHub", "url": "...", "icon": "fab fa-github" },
  { "title": "Discord", "url": "...", "icon": "fab fa-discord" },   ❌ remove this comma — it's the last item
]
```

If you're not sure, paste the whole file into https://jsonlint.com
before saving — it'll tell you the exact line if something's wrong.

### Step 8. Save and deploy

1. Save `members.json`.
2. Deploy the project (push to your connected Git branch, or however
   you normally deploy to Vercel).
3. Open the site's `/members` page once the deploy finishes.

### Step 9. Check it worked

- If you see real names, avatars, and statuses: it worked.
- If you see "Presence unavailable" on a card: that member hasn't
  joined the Lanyard server yet — go back to Step 3 for them.
- If the whole page shows an error mentioning `members.json`: there's
  a JSON syntax mistake — the error message will tell you roughly
  where. Fix it, save, redeploy.

---

## Part 2 — Turning on shared project likes

Each project card has a heart button. Right now, clicking it won't
actually save anything anywhere until you complete this section — it's
backed by a small database that doesn't exist yet.

### Step 1. Open the Vercel dashboard for this project

Go to https://vercel.com/dashboard and click into this project.

### Step 2. Add a Supabase database

1. In the left sidebar, click **Storage**.
2. Click **Create Database** (or **Browse Marketplace**, depending on
   what you see — either gets you to the same place).
3. Find **Supabase** in the list and select it.
4. Click **Install** (or **Continue**, if it's already showing
   install options).
5. Choose a billing plan — the free tier is enough for this.
6. Choose a region for the database (pick one close to where most of
   your visitors are, or the default is fine).
7. Give the database a name, or leave the default.
8. Click **Create**.
9. Wait for it to finish provisioning — this takes under a minute.

When this is done, Vercel automatically adds several environment
variables to your project by itself — you don't need to type or paste
any keys manually. (Among them: `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY`, which the code already knows to look for.)

### Step 3. Open the Supabase SQL Editor

1. Still in the Vercel dashboard, on the **Storage** page, click into
   the database you just created.
2. Look for a button or link like **Open in Supabase** or **Supabase
   Dashboard** — click it. This opens Supabase's own dashboard for
   this specific database.
3. In the Supabase dashboard's left sidebar, click **SQL Editor**.
4. Click **New query**.

### Step 4. Run the setup script

1. Open the file `/supabase/setup.sql` from this project in your text
   editor.
2. Select all of it and copy it.
3. Paste it into the empty query box in the Supabase SQL Editor.
4. Click **Run** (or press Ctrl+Enter / Cmd+Enter).
5. You should see a success message with no red error text. This
   creates the `project_likes` table and the database function that
   safely handles the +1 counting.

If you already ran this same script earlier for another feature (see
Part 3), you don't need to run it twice for the parts that already
exist — but running it again is harmless, it just skips anything
that's already there.

### Step 5. Deploy

1. Go back to your project (push a commit, or trigger a redeploy from
   the Vercel dashboard **Deployments** tab if nothing changed in the
   code).
2. This step matters even if you didn't touch any code — environment
   variables only take effect on the *next* deployment after they were
   added, not on a deployment that was already running.

### Step 6. Check it worked

1. Open your live site.
2. Open your browser's developer tools (F12, or right-click → Inspect)
   and go to the **Network** tab.
3. Click a heart button on any project card.
4. Look for a request to `/api/likes` in the Network tab and click it.
5. If the response shows something like `{"id":"...","count":1}` —
   it's working. The heart should also turn red and the number should
   increase.
6. If the response is a `503` error: the environment variables aren't
   connected yet — go back to Step 2 and confirm the database was
   actually created and linked to this project.
7. If the response is a `500` error: go to the Vercel dashboard →
   your project → **Logs**, find the `/api/likes` request, and read
   the error there — it usually means Step 4 (running the SQL script)
   hasn't happened yet.

---

## Part 3 — Turning on avatar decorations, banners & nameplates

This makes member cards show real Discord avatar decorations, profile
banners, and nameplates — the same visual extras you'd see on an actual
Discord profile. This is optional and purely visual; skip this whole
section if you don't want it, nothing else on the site depends on it.

If you already completed Part 2, you already have a Supabase database
connected — you can reuse it, skip ahead to Step 4.

### Step 1. Create a Discord application

1. Go to https://discord.com/developers/applications
2. Log in with your Discord account if it asks.
3. Click **New Application** in the top-right corner.
4. Type any name for it (this is not shown to anyone — visitors never
   see this application or interact with it).
5. Accept the Developer Terms of Service and Developer Policy if
   prompted.
6. Click **Create**.

### ℹ️ No, you don't need an invite link, an OAuth2 login link, or to connect your account

There are two different things that sound similar here, and neither
is needed for this feature:

- **A bot invite link** (the kind that adds a bot to a server so it
  can send messages, react, etc.) — not needed, this bot never joins
  any server.
- **A user OAuth2 login link** — something shaped like
  `https://discord.com/oauth2/authorize?client_id=...&response_type=code&redirect_uri=...&scope=identify`,
  which is what lets a *visitor* click "Login with Discord," approve
  it, and get redirected back to your site with their own access
  token — also not needed here. That flow is for letting people log
  into a site with their Discord account, which isn't what this
  feature does. Nobody visiting the site logs into anything.

Skip both entirely — there's no invite-link or login-link step in this
walkthrough because neither is needed.

Here's why: this bot is used for exactly one thing — calling Discord's
`GET /users/{id}` endpoint with the bot token, to look up a person's
public profile info (their avatar decoration, banner, nameplate). That
endpoint works for any public Discord user the moment the bot exists
and has a token. It doesn't matter whether the bot shares a server
with them, has been invited anywhere, has any permissions granted, or
whether that person has ever "logged in" or approved anything.

So after Step 2 below (getting the token), you're done with the
Discord Developer Portal for good — there's nothing else to configure
there, no redirect URI to set up, and no `/callback` route needed
anywhere in the code.

### Step 2. Get the bot token

1. You should now be on the application's **General Information**
   page. In the left sidebar, click **Bot**.
2. A bot user is created automatically — you'll see its default
   username and icon already there.
3. Find the **Token** section and click **Reset Token**.
4. Confirm the prompt (and enter your 2FA code if Discord asks for
   one).
5. Click **Copy** to copy the token to your clipboard.
6. **Important: Discord only shows you this token once.** If you
   navigate away before copying it, you'll have to click Reset Token
   again to get a new one. Paste it somewhere temporarily safe (like a
   password manager) if you're not adding it to Vercel immediately.
7. Treat this token like a password. Never paste it into the code
   files, never commit it to Git, never share it publicly. Anyone who
   has it can control this bot application.

### Step 3. Add the bot token to Vercel

1. Go to your project in the Vercel dashboard.
2. Click **Settings** in the top navigation.
3. Click **Environment Variables** in the left sidebar.
4. Under "Add New" (or similar), type `DISCORD_BOT_TOKEN` in the
   **Name** field.
5. Paste the token you copied in Step 2 into the **Value** field.
6. Leave the environment checkboxes on their defaults (Production,
   Preview, Development all checked is fine).
7. Click **Save**.

### Step 4. Make sure the database table exists

If you already did Part 2 (project likes) and ran `/supabase/setup.sql`
there, this table already exists — skip to Step 5.

Otherwise:

1. Follow Part 2, Step 2 above to connect a Supabase database to this
   project, if you haven't already.
2. Follow Part 2, Steps 3–4 above to open the Supabase SQL Editor and
   run everything in `/supabase/setup.sql`. This single script creates
   both the likes table and the `discord_profiles` table this feature
   needs — you only need to run it once total, not once per feature.

### Step 5. Deploy

1. Deploy the project again (push a commit, or trigger a redeploy).
   This is required so the new `DISCORD_BOT_TOKEN` environment
   variable actually takes effect, and so the scheduled sync job
   becomes active.

### Step 6. Wait for the first sync, or trigger it manually

By default, a scheduled job automatically fetches each member's
decoration/banner/nameplate data once a day at 6:00 AM UTC. This only
runs after the site is deployed to **production** — it does not run on
preview deployments.

To see it working right away instead of waiting:

1. Install the Vercel CLI if you don't have it: run
   `npm install -g vercel` in a terminal.
2. Run `vercel login` and follow the prompts if you haven't linked
   your account before.
3. In the project folder, run:
   ```
   vercel crons run /api/profiles
   ```
4. This triggers the sync immediately instead of waiting for the next
   scheduled run.

### Step 7. Check it worked

1. Open your site's `/members` page.
2. Refresh it.
3. Any member who has a Discord profile banner, avatar decoration, or
   nameplate set on their real Discord account should now show it on
   their card.
4. Members with none of those set on Discord will just show the
   normal plain card — that's expected, not an error.
5. If nothing shows up for anyone: open the Vercel dashboard → your
   project → **Logs**, and look for a run of `/api/profiles`. Any
   errors logged there (missing token, missing database table, etc.)
   will say specifically what's wrong.

---

## Reference — what each piece does, and what happens if something isn't set up

### `members.json`
Plain data file. One object per team member. Read directly by the
members page and by the two API routes below.

### Project likes
- `/api/likes` (GET) returns the current like count for every project.
- `/api/likes` (POST) increments one project's count by one, using a
  database function that does the +1 as a single atomic step, so two
  people liking at the same instant can't race each other and lose a
  count.
- A project's internal ID is generated automatically from its name
  (lowercased, spaces turned into hyphens) — nothing needs to be added
  to `projects.json` for this to work.
- Each visitor's browser remembers which projects they've already
  liked (so their own button can't be clicked twice), but the real
  count always lives in the database and is shared by everyone.
- **If the database isn't connected yet:** the heart buttons still
  show up and the page still works — they just show 0 and clicking one
  quietly fails with a small "Couldn't save your like" message. Nothing
  else on the site is affected.

### Avatar decorations, banners & nameplates
- `/api/profiles` is the scheduled job. It reads `members.json`, asks
  Discord for each member's full profile using the bot token, and
  saves whatever decoration/banner/nameplate data comes back into the
  database — including clearing it out if someone has since removed
  one on Discord.
- `/api/profile-cache` is what the members page actually calls when it
  loads — a public, read-only endpoint that just returns whatever's
  currently saved. It never touches the bot token, which stays
  strictly on the server side inside `/api/profiles` only.
- Nameplates come from Discord with a color name (like `"crimson"` or
  `"violet"`) rather than a hex code — `members.css` already maps the
  known names to matching colors. An unrecognized name in the future
  just falls back to that member's own accent color instead of
  breaking.
- A decoration image that fails to load for any reason (stale cache,
  Discord removed the asset) is automatically hidden rather than
  showing a broken-image icon.
- **If the bot token isn't set up yet:** everything still works
  exactly as it did before this feature existed — plain gradient
  banners, no decoration ring, nothing broken or missing-looking.

---

## Part 4 — Discord link-preview cards (component embeds)

When someone pastes a link to either site into Discord, Discord
normally builds a plain preview card from the Open Graph tags in
`<head>`. The [`discord-component-embed`](https://github.com/seedcord/seedcord/tree/next/packages/discord-component-embed)
package replaces that with a richer card — title, text, a thumbnail,
and link buttons — built from Discord's own message components.

Both sites here are plain static HTML with no build step, so the card
has to be generated once and pasted directly into each page's
`<head>`. There are two cards, one per site, kept separate on
purpose.

### Step 1. Install the package

```sh
npm install
```

`discord-component-embed` is already listed in `package.json`.

### Step 2. Check the site URLs

Open `scripts/build-discord-embeds.mjs` and look at the two constants
near the top:

```js
const LUNAR_SITE_URL = 'https://lunar-team.vercel.app';
const MYTHX_SITE_URL = 'https://mythxdb.vercel.app';
```

These were pulled from cross-references inside the project's own
files. If either site has since moved to a custom domain, update the
constant here first — Discord needs the real public URL to fetch the
card's thumbnail image.

### Step 3. Generate the cards

```sh
npm run build:embeds
```

This prints two blocks to the terminal, each starting with a line
like `=== Paste into index.html <head> ===`.

### Step 4. Paste each block in

Open `index.html` and `mythx/index.html`. Each has a placeholder
comment in `<head>`:

```html
<!-- Discord component embed (link-preview card). Generated by `npm run build:embeds`.
     Replace this comment with the "index.html" block that command prints. -->
```

Replace that comment with the matching block from the terminal output
— the Lunar Team block goes in `index.html`, the Mythx block goes in
`mythx/index.html`.

### Step 5. Test it

Discord has to be able to reach the page, so testing on `localhost`
needs a public URL first (a [cloudflared quick tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)
works without an account). Once deployed for real, paste the live URL
into a DM or channel — Discord caches a preview for about 30 minutes,
so add a throwaway `?v=2` to the URL to force a fresh check while
you're testing changes.

- **If a pasted link still shows the old plain card:** Discord hasn't
  re-fetched the page yet — see the caching note above.
- **If the card never appears at all, even on a fresh URL:** Discord
  silently drops an invalid card and falls back to the Open Graph one
  rather than showing an error anywhere. Re-run `npm run build:embeds`
  and make sure the pasted block wasn't cut off, and that nothing else
  in `<head>` also has `id="discord:component-embed"`.
- Re-run `npm run build:embeds` and repeat Step 4 any time the copy,
  links, or colors in the script change.

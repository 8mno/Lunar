# Adding team members

## ⚠️ customColor must be a quoted string, or the WHOLE page breaks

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

## Format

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

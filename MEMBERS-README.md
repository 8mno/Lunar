# Adding team members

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
- **Important:** for live presence/avatar to show, each member must join the Lanyard public Discord server: https://discord.gg/lanyard — Lanyard only tracks presence for members of that server. Without this, the card falls back to a "Not on Lanyard" state.
- **role** — shown under their name (e.g. "Founder", "Developer"). Optional.
- **customColor** — a hex string (e.g. `"#7c4ddd"`) to force the card's accent color. Leave as `null` to auto-extract a color from their Discord avatar instead.
- **links** — as many as you want. `class` controls the button's hover tint; existing options are `s-discord`, `s-github`, `s-twitter`, `s-telegram`, or omit for a generic style. Any Font Awesome icon class works for `icon`.

Remove the placeholder entry (`discord_id: "000000000000000000"`) once you've added real members.

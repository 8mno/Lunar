// Builds the Discord "component embed" link-preview cards for this project
// and prints the two <script> tags to paste into each site's <head>.
//
// Usage:
//   npm install discord-component-embed
//   node scripts/build-discord-embeds.mjs
//
// Discord doesn't run JS when it fetches a page, so the JSON has to be
// baked into the static HTML — this script just does that baking for you,
// once. Re-run it any time the copy, links, or colors below change, then
// paste the fresh output over the old block.
//
// Update the two *_SITE_URL constants below to match wherever these two
// sites actually live if they're not on the vercel.app URLs referenced
// elsewhere in this project.

import { ActionRow, Container, LinkButton, Section, TextDisplay, Thumbnail, h, toComponentEmbedScript } from 'discord-component-embed';

const LUNAR_SITE_URL = 'https://lunar-team.vercel.app';
const MYTHX_SITE_URL = 'https://mythxdb.vercel.app';

// ---------------------------------------------------------------------------
// Lunar Team showroom (index.html) — brand accent from css/style.css --accent
// ---------------------------------------------------------------------------

const lunarCard = h(
    Container,
    { accentColor: 0x7c4ddd },
    h(
        Section,
        { accessory: h(Thumbnail, { url: `${LUNAR_SITE_URL}/lunar.png`, description: 'Lunar Team logo' }) },
        h(
            TextDisplay,
            null,
            `# [Lunar Team](${LUNAR_SITE_URL}/)\nBots that stay online, tools that actually get used.`
        ),
        h(TextDisplay, null, '🛰️ Mythx — emoji & sticker duplicate prevention\n🧹 Lunar Purger Engine — cross-platform cleanup utility')
    ),
    h(
        ActionRow,
        null,
        h(LinkButton, { url: 'https://discord.gg/zrFqsKJRyc', label: 'Discord Server' }),
        h(LinkButton, { url: 'https://github.com/lunar-tm', label: 'GitHub' }),
        h(LinkButton, { url: `${MYTHX_SITE_URL}/`, label: 'Meet Mythx' })
    )
);

// ---------------------------------------------------------------------------
// Mythx (mythx/index.html) — brand accent from mythx/css/style.css --accent
// ---------------------------------------------------------------------------

const mythxCard = h(
    Container,
    { accentColor: 0x7b5cf0 },
    h(
        Section,
        { accessory: h(Thumbnail, { url: `${MYTHX_SITE_URL}/logo.png`, description: 'Mythx logo' }) },
        h(
            TextDisplay,
            null,
            `# [Mythx — The Ultimate Discord Bot](${MYTHX_SITE_URL}/)\nEmojis, stickers, giveaways, economy, and casino games — all in one.`
        ),
        h(TextDisplay, null, '-# Trusted by hundreds of servers · 99.9% uptime')
    ),
    h(
        ActionRow,
        null,
        h(LinkButton, { url: 'https://discord.com/oauth2/authorize?client_id=968927186490884116', label: 'Add to Discord' }),
        h(LinkButton, { url: 'https://discord.gg/sfdRGj7Gqr', label: 'Support Server' })
    )
);

// ---------------------------------------------------------------------------

console.log('\n=== Paste into index.html <head>, where the placeholder comment is ===\n');
console.log(toComponentEmbedScript(lunarCard));

console.log('\n=== Paste into mythx/index.html <head>, where the placeholder comment is ===\n');
console.log(toComponentEmbedScript(mythxCard));

/**
 * /api/profiles
 *
 * Fetches each team member's avatar decoration and profile banner
 * from Discord's REST API (using a bot token) and caches the results
 * in Supabase, so members.js can render them without calling Discord
 * directly from the browser (which would need the bot token exposed
 * client-side — never do that).
 *
 * Nameplates are intentionally NOT fetched: Discord's own API marks
 * the nameplate "label" field as unused (it returns an internal
 * accessibility key, not a real display name), so there's nothing
 * reliable to show for it right now.
 *
 * Lanyard's live presence feed does NOT include any of this — Discord
 * only sends a minimal user object (id, username, avatar) over
 * presence updates. Decorations and banners only exist on the full
 * user object returned by GET /users/{id}, which needs bot
 * authentication. That's what this route does.
 *
 * This is meant to run on a schedule (see the "crons" entry in
 * vercel.json), not on every page load — Discord's REST API is
 * rate-limited per bot, and this data changes rarely.
 *
 * Setup (one-time):
 *   1. Create a Discord application + bot at
 *      https://discord.com/developers/applications, copy its token.
 *   2. Add it to Vercel as the DISCORD_BOT_TOKEN environment variable
 *      (Project → Settings → Environment Variables). Never commit it.
 *   3. The bot does not need to be in any server and does not need
 *      any special permissions — GET /users/{id} works for any public
 *      Discord user, bot-authenticated, regardless of shared servers.
 *   4. Run /supabase/setup.sql (already includes the discord_profiles
 *      table this route writes to).
 *
 * Contract:
 *   GET  /api/profiles            -> runs the sync, returns a summary
 *   (no POST — this route is not meant to be called by visitors)
 */

import { createClient } from '@supabase/supabase-js';
import { readFile } from 'fs/promises';
import { join } from 'path';

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY;
// Intentionally NOT falling back to the anon key here — writing to
// discord_profiles needs a key that can bypass its read-only RLS
// policy, which only the service role key can do.
const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey) : null;

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const DISCORD_API = 'https://discord.com/api/v10';

function decorationUrl(decoration) {
  if (!decoration?.asset) return null;
  return `https://cdn.discordapp.com/avatar-decoration-presets/${decoration.asset}.png?size=240&passthrough=true`;
}
function bannerUrl(userId, bannerHash) {
  if (!bannerHash) return null;
  const ext = bannerHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/banners/${userId}/${bannerHash}.${ext}?size=512`;
}
// Nameplates don't have a confirmed public CDN image path the way
// decorations and banners do, so rather than guess a URL that might
// 404, only the label + palette (both plainly documented fields on
// the API object) are stored — the frontend renders those as a
// colored tag instead of an unverified image.

async function fetchDiscordUser(id, attempt = 0) {
  const res = await fetch(`${DISCORD_API}/users/${id}`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  });
  if (res.status === 429 && attempt < 3) {
    const retryAfter = Number(res.headers.get('retry-after')) || 1;
    await new Promise(r => setTimeout(r, retryAfter * 1000 + 100));
    return fetchDiscordUser(id, attempt + 1); // bounded retry after a rate-limit wait
  }
  if (!res.ok) return null;
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` on
  // cron-triggered requests when a CRON_SECRET env var is set. Checking
  // it (when present) stops random requests from triggering Discord API
  // calls and database writes — this route does real work, so it isn't
  // meant to be publicly triggerable. If CRON_SECRET isn't set, this
  // check is skipped entirely (nothing to compare against).
  if (process.env.CRON_SECRET) {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
  }

  if (!BOT_TOKEN) {
    console.error('DISCORD_BOT_TOKEN is missing — see api/profiles.js setup notes.');
    return res.status(503).json({ error: 'Bot token not configured.' });
  }
  if (!supabase) {
    console.error('Supabase service role env vars are missing for /api/profiles.');
    return res.status(503).json({ error: 'Database not configured.' });
  }

  let members;
  try {
    // members.json is bundled with the deployment, so read it directly
    // from disk rather than making a self-HTTP-call back into the
    // same deployment (simpler and one less thing that can fail).
    const filePath = join(process.cwd(), 'members.json');
    const raw = await readFile(filePath, 'utf8');
    members = JSON.parse(raw);
  } catch (err) {
    console.error('Could not load members.json for profile sync:', err);
    return res.status(500).json({ error: 'Could not load members.json.' });
  }

  const ids = (members || [])
    .map(m => m.discord_id)
    .filter(id => id && !/^0+$/.test(id));

  const results = [];
  for (const id of ids) {
    try {
      const user = await fetchDiscordUser(id);
      if (!user) { results.push({ id, ok: false }); continue; }

      const row = {
        discord_id: id,
        avatar_decoration_url: decorationUrl(user.avatar_decoration_data),
        banner_url: bannerUrl(id, user.banner),
        banner_color: user.banner_color || (user.accent_color != null ? `#${user.accent_color.toString(16).padStart(6, '0')}` : null),
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from('discord_profiles').upsert(row, { onConflict: 'discord_id' });
      if (error) throw error;
      results.push({ id, ok: true });
    } catch (err) {
      console.error(`Profile sync failed for ${id}:`, err);
      results.push({ id, ok: false });
    }
    // Small delay between requests to stay comfortably under Discord's
    // per-route rate limit rather than firing every request at once.
    await new Promise(r => setTimeout(r, 250));
  }

  const failed = results.filter(r => !r.ok).length;
  return res.status(200).json({ synced: results.length - failed, failed, total: results.length });
}

/**
 * /api/profile-cache
 *
 * Read-only endpoint the members page polls to get each member's
 * avatar decoration / banner. Fetches straight from Discord's REST
 * API (bot-authenticated) on every call, in parallel for all members,
 * so a decoration change shows up on the next poll (see
 * DECORATION_POLL_MS in js/members.js) instead of waiting for the
 * once-daily /api/profiles.js cron.
 *
 * This does NOT replace /api/profiles.js — that route still runs
 * daily and keeps the discord_profiles Supabase table warm as a
 * fallback for when Discord's API is unreachable or the bot token is
 * briefly misconfigured, so the page still shows *something* rather
 * than every decoration vanishing at once.
 *
 * Rate limits: this fires one request per member per poll, from every
 * open tab. Fine for a small team; if the roster grows large, lower
 * the poll frequency in js/members.js or batch differently.
 *
 * Contract:
 *   GET /api/profile-cache -> { profiles: { [discordId]: {...} } }
 */

import { readFile } from 'fs/promises';
import { join } from 'path';

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const DISCORD_API = 'https://discord.com/api/v10';

// Supabase is used only as a fallback path (see fetchFallbackFromSupabase
// below) when a live Discord call fails, so the table from
// /api/profiles.js's daily sync isn't wasted — lazily imported so a
// missing @supabase/supabase-js dependency or missing env vars never
// breaks the live path.
let supabaseClientPromise = null;
async function getSupabase() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  if (!supabaseClientPromise) {
    supabaseClientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(supabaseUrl, supabaseKey)
    );
  }
  return supabaseClientPromise;
}

function decorationUrl(decoration) {
  if (!decoration?.asset) return null;
  return `https://cdn.discordapp.com/avatar-decoration-presets/${decoration.asset}.png?size=240&passthrough=true`;
}
function bannerUrl(userId, bannerHash) {
  if (!bannerHash) return null;
  const ext = bannerHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/banners/${userId}/${bannerHash}.${ext}?size=512`;
}

async function fetchDiscordUser(id, attempt = 0) {
  const res = await fetch(`${DISCORD_API}/users/${id}`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  });
  if (res.status === 429 && attempt < 2) {
    const retryAfter = Number(res.headers.get('retry-after')) || 1;
    await new Promise(r => setTimeout(r, retryAfter * 1000 + 100));
    return fetchDiscordUser(id, attempt + 1); // bounded retry after a rate-limit wait
  }
  if (!res.ok) return null;
  return res.json();
}

async function fetchFallbackFromSupabase(ids) {
  const supabase = await getSupabase();
  if (!supabase) return {};
  try {
    const { data, error } = await supabase
      .from('discord_profiles')
      .select('discord_id, avatar_decoration_url, banner_url, banner_color, updated_at')
      .in('discord_id', ids);
    if (error) throw error;
    const profiles = {};
    (data || []).forEach(row => { profiles[row.discord_id] = row; });
    return profiles;
  } catch (err) {
    console.error('Supabase fallback failed in /api/profile-cache:', err);
    return {};
  }
}

export default async function handler(req, res) {
  // No long HTTP cache here — freshness is the whole point of this
  // route now. The browser still won't poll more often than
  // js/members.js's interval allows.
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  let members;
  try {
    const filePath = join(process.cwd(), 'members.json');
    const raw = await readFile(filePath, 'utf8');
    members = JSON.parse(raw);
  } catch (err) {
    console.error('Could not load members.json for /api/profile-cache:', err);
    return res.status(200).json({ profiles: {} });
  }

  const ids = (members || [])
    .map(m => m.discord_id)
    .filter(id => id && !/^0+$/.test(id));

  if (!ids.length) return res.status(200).json({ profiles: {} });

  if (!BOT_TOKEN) {
    // No bot token configured — fall back to whatever the daily cron
    // last wrote to Supabase rather than showing nothing.
    console.error('DISCORD_BOT_TOKEN is missing — see api/profiles.js setup notes.');
    const profiles = await fetchFallbackFromSupabase(ids);
    return res.status(200).json({ profiles });
  }

  const profiles = {};
  const failedIds = [];

  await Promise.all(ids.map(async (id) => {
    try {
      const user = await fetchDiscordUser(id);
      if (!user) { failedIds.push(id); return; }
      profiles[id] = {
        discord_id: id,
        avatar_decoration_url: decorationUrl(user.avatar_decoration_data),
        banner_url: bannerUrl(id, user.banner),
        banner_color: user.banner_color || (user.accent_color != null ? `#${user.accent_color.toString(16).padStart(6, '0')}` : null),
        updated_at: new Date().toISOString(),
      };
    } catch (err) {
      console.error(`Live profile fetch failed for ${id}:`, err);
      failedIds.push(id);
    }
  }));

  // For any member the live call failed on (rate limit, transient
  // Discord API error), fill in from the Supabase cache instead of
  // leaving them with no decoration at all.
  if (failedIds.length) {
    const fallback = await fetchFallbackFromSupabase(failedIds);
    Object.assign(profiles, fallback);
  }

  return res.status(200).json({ profiles });
}

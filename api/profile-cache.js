/**
 * /api/profile-cache
 *
 * Read-only endpoint the members page calls to get the cached avatar
 * decoration / banner / nameplate data that /api/profiles.js (the
 * cron-triggered sync job) writes to Supabase. Kept separate from
 * that sync route so the public-facing read path never touches the
 * Discord bot token or triggers a Discord API call.
 *
 * Contract:
 *   GET /api/profile-cache -> { profiles: { [discordId]: {...} } }
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey) : null;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!supabase) {
    // Not configured yet — return an empty set rather than an error,
    // since decorations are a visual enhancement, not a requirement,
    // and the members page should render fine without them.
    return res.status(200).json({ profiles: {} });
  }

  try {
    const { data, error } = await supabase
      .from('discord_profiles')
      .select('discord_id, avatar_decoration_url, banner_url, banner_color, nameplate_label, nameplate_palette, updated_at');

    if (error) throw error;

    const profiles = {};
    (data || []).forEach(row => { profiles[row.discord_id] = row; });
    return res.status(200).json({ profiles });
  } catch (err) {
    console.error('GET /api/profile-cache failed:', err);
    return res.status(200).json({ profiles: {} }); // degrade gracefully
  }
}

/**
 * /api/likes
 *
 * Shared, cross-visitor like counts for projects, backed by Supabase
 * (Postgres). See /supabase/setup.sql for the one-time table + function
 * setup this route depends on.
 *
 * Setup (one-time):
 *   1. Add a Supabase database to this Vercel project: Project → Storage
 *      → Marketplace → Supabase. (Or connect an existing Supabase project
 *      via Integrations.) Vercel wires up the env vars below automatically.
 *   2. In the Supabase dashboard for that project, open the SQL Editor and
 *      run everything in /supabase/setup.sql once.
 *   3. `npm install @supabase/supabase-js` before deploying (already listed
 *      in package.json).
 *
 * Contract:
 *   GET  /api/likes                  -> { counts: { [projectId]: number } }
 *   POST /api/likes  { id: string }  -> { id, count } (increments by 1)
 *
 * The increment itself happens inside a Postgres function
 * (increment_like), not as a client-side read-then-write, so two
 * simultaneous likes can't race and lose a count.
 *
 * Duplicate-like prevention for a single visitor is handled on the
 * client (see app.js), which remembers which project IDs this browser
 * has already liked so repeat clicks don't inflate the count.
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL;

// Prefer the service role key when present — it's meant for trusted
// server-side code like this API route and bypasses RLS directly,
// which is fine here since writes are still only possible through the
// increment_like() function, not by writing to the table directly.
// Falls back to the anon/publishable key (works too, since the SELECT
// policy already allows public reads and the RPC function is grantable
// to anon regardless of which key calls it).
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey) : null;

// Loose slug check — mirrors the ids derived from projects.json names.
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

async function readJsonBody(req) {
  // Vercel's Node runtime usually parses JSON bodies into req.body
  // automatically, but that depends on the Content-Type header being
  // set correctly by the caller. Fall back to reading the raw stream
  // so a missing/odd header doesn't turn into a confusing 500.
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!supabase) {
    // Diagnostic info only — never the actual secret values, just
    // whether each expected variable name is present, so a
    // misconfiguration can be spotted without exposing anything.
    const seen = {
      SUPABASE_URL: !!process.env.SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      SUPABASE_SECRET_KEY: !!process.env.SUPABASE_SECRET_KEY,
      SUPABASE_ANON_KEY: !!process.env.SUPABASE_ANON_KEY,
      SUPABASE_PUBLISHABLE_KEY: !!process.env.SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    };
    console.error('Supabase env vars are missing — seen:', seen);
    return res.status(503).json({ error: 'Likes are not configured yet.', seen });
  }

  if (req.method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('project_likes')
        .select('project_id, likes');

      if (error) throw error;

      const counts = {};
      (data || []).forEach(row => { counts[row.project_id] = row.likes; });
      return res.status(200).json({ counts });
    } catch (err) {
      console.error('GET /api/likes failed:', err);
      return res.status(500).json({ error: 'Could not read like counts.' });
    }
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const id = body?.id;
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
        return res.status(400).json({ error: 'Invalid project id.' });
      }

      const { data, error } = await supabase.rpc('increment_like', { p_project_id: id });
      if (error) throw error;

      return res.status(200).json({ id, count: data });
    } catch (err) {
      console.error('POST /api/likes failed:', err);
      return res.status(500).json({ error: 'Could not save like.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed.' });
}

/**
 * /api/likes
 *
 * Shared, cross-visitor like counts for projects, backed by
 * Upstash Redis (the direct successor to the now-retired
 * Vercel KV — same Redis-compatible REST API).
 *
 * Setup (one-time, in the Vercel dashboard):
 *   1. Project → Storage → Marketplace → add an Upstash Redis database.
 *   2. Vercel wires up KV_REST_API_URL and KV_REST_API_TOKEN automatically
 *      (or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN — both are
 *      checked below, since Vercel's naming has changed over time).
 *   3. `npm install @upstash/redis` before deploying.
 *
 * Contract:
 *   GET  /api/likes                  -> { counts: { [projectId]: number } }
 *   POST /api/likes  { id: string }  -> { id, count } (increments by 1)
 *
 * Duplicate-like prevention is handled on the client (see app.js) by
 * remembering which project IDs this browser has already liked, so a
 * single visitor can't inflate a count by clicking repeatedly.
 */

import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const KEY_PREFIX = 'project_likes:';
// Loose slug check — mirrors the ids used in projects.json.
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    try {
      const keys = await redis.keys(KEY_PREFIX + '*');
      if (!keys.length) return res.status(200).json({ counts: {} });

      const values = await redis.mget(...keys);
      const counts = {};
      keys.forEach((key, i) => {
        counts[key.slice(KEY_PREFIX.length)] = Number(values[i]) || 0;
      });
      return res.status(200).json({ counts });
    } catch (err) {
      console.error('GET /api/likes failed:', err);
      return res.status(500).json({ error: 'Could not read like counts.' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { id } = req.body || {};
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
        return res.status(400).json({ error: 'Invalid project id.' });
      }
      const count = await redis.incr(KEY_PREFIX + id);
      return res.status(200).json({ id, count });
    } catch (err) {
      console.error('POST /api/likes failed:', err);
      return res.status(500).json({ error: 'Could not save like.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed.' });
}

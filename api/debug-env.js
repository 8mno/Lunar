/**
 * /api/debug-env
 *
 * TEMPORARY diagnostic route — only reports which Supabase-related
 * environment variable NAMES are present (never their values), so we
 * can figure out which ones Vercel's Supabase integration actually set
 * without exposing any secrets.
 *
 * Delete this file once /api/likes.js is confirmed working — it's not
 * meant to stay in the deployed site.
 */

const CANDIDATE_VARS = [
  'SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_JWT_SECRET',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'POSTGRES_URL_NON_POOLING',
  'POSTGRES_USER',
  'POSTGRES_HOST',
  'POSTGRES_PASSWORD',
  'POSTGRES_DATABASE',
];

export default function handler(req, res) {
  const present = {};
  for (const name of CANDIDATE_VARS) {
    present[name] = process.env[name] ? 'set' : 'missing';
  }

  // Also surface any env var name containing SUPABASE that we didn't
  // already list above, in case the integration used a different name
  // than expected (e.g. a project-specific prefix).
  const extra = Object.keys(process.env).filter(
    k => k.toUpperCase().includes('SUPABASE') && !CANDIDATE_VARS.includes(k)
  );

  res.status(200).json({ present, extraSupabaseVarsFound: extra });
}

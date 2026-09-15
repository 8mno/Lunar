-- Run this once in your Supabase project's SQL Editor
-- (Dashboard → SQL Editor → New query → paste → Run).

-- Table holding one row per project, with its like count.
create table if not exists public.project_likes (
    project_id text primary key,
    likes integer not null default 0
);

-- Row Level Security: allow anyone to read counts, but only allow
-- writes through the increment_like() function below (not directly),
-- so a visitor can't POST an arbitrary number over the API.
alter table public.project_likes enable row level security;

drop policy if exists "Anyone can read like counts" on public.project_likes;
create policy "Anyone can read like counts"
    on public.project_likes
    for select
    using (true);

-- Atomic increment: does the read-modify-write as a single database
-- operation, so two simultaneous likes can't race and lose a count.
-- security definer lets this run with the privileges needed to write
-- to the table even though the table itself has no public write policy.
create or replace function public.increment_like(p_project_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    new_count integer;
begin
    insert into public.project_likes (project_id, likes)
    values (p_project_id, 1)
    on conflict (project_id)
    do update set likes = project_likes.likes + 1
    returning likes into new_count;

    return new_count;
end;
$$;

-- Let the anonymous (public) API role call the function above.
grant execute on function public.increment_like(text) to anon;

-- ── DISCORD PROFILE CACHE ──
-- Holds each team member's avatar decoration and profile banner,
-- fetched periodically by /api/profiles.js using a bot token
-- (Lanyard's live presence data doesn't include these — they only
-- come from Discord's REST API). Refreshed on a schedule, not on
-- every page load, since this data changes rarely and Discord's REST
-- API is rate-limited per bot.
--
-- Nameplates are intentionally not stored here: Discord's API marks
-- the nameplate "label" field as unused (it returns an internal
-- accessibility key, not a real display name), so there's nothing
-- reliable to cache for it right now.
create table if not exists public.discord_profiles (
    discord_id text primary key,
    avatar_decoration_url text,
    banner_url text,
    banner_color text,
    updated_at timestamptz not null default now()
);

-- If you already ran an earlier version of this script that created
-- nameplate_url / nameplate_label / nameplate_palette columns, they're
-- harmless to leave in place (nothing reads or writes them anymore) —
-- or drop them yourself if you'd like a clean schema:
--   alter table public.discord_profiles
--     drop column if exists nameplate_url,
--     drop column if exists nameplate_label,
--     drop column if exists nameplate_palette;

alter table public.discord_profiles enable row level security;

drop policy if exists "Anyone can read cached profiles" on public.discord_profiles;
create policy "Anyone can read cached profiles"
    on public.discord_profiles
    for select
    using (true);

-- Writes happen only through the service role key from
-- /api/profiles.js (a scheduled/cron-triggered route, never
-- called by visitors), so no public write policy is defined —
-- RLS blocks all writes except from that trusted server context.

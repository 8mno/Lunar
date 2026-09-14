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

-- Habit Tracker: share your habit list by link.
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run again.
--
-- Each row is a frozen copy (snapshot) of some of the owner's habits: names, types,
-- weekly targets and steps. Never check-ins. Deleting the row turns the link off.

create table if not exists public.shared_lists (
  -- The secret part of the link. 32 random hex characters, so links can't be guessed.
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  habits jsonb not null check (jsonb_typeof(habits) = 'array' and jsonb_array_length(habits) between 1 and 100),
  created_at timestamptz not null default now()
);

create index if not exists shared_lists_owner_idx on public.shared_lists (owner, created_at);

-- Owners can make, see and turn off (delete) their own links. Nobody can list other people's.
alter table public.shared_lists enable row level security;

drop policy if exists "Read own shared lists" on public.shared_lists;
create policy "Read own shared lists" on public.shared_lists
  for select to authenticated using ((select auth.uid()) = owner);

drop policy if exists "Create own shared lists" on public.shared_lists;
create policy "Create own shared lists" on public.shared_lists
  for insert to authenticated with check ((select auth.uid()) = owner);

drop policy if exists "Delete own shared lists" on public.shared_lists;
create policy "Delete own shared lists" on public.shared_lists
  for delete to authenticated using ((select auth.uid()) = owner);

revoke all on public.shared_lists from anon;
grant select, insert, delete on public.shared_lists to authenticated;

-- Opening a link: anyone signed in who knows the exact id gets that one list.
-- Runs with the table owner's rights so it can bypass the "own lists only" rule above,
-- but it returns only the list asked for, and never who made it.
create or replace function public.get_shared_list(link_id text)
returns table (title text, habits jsonb, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.title, s.habits, s.created_at from public.shared_lists s where s.id = link_id;
$$;

revoke all on function public.get_shared_list(text) from public, anon;
grant execute on function public.get_shared_list(text) to authenticated;

-- Check: this should say the table is ready.
select 'shared links ready' as status, count(*) as links from public.shared_lists;

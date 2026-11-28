-- White Christmas Practice: a soft user base (Aaron, 28 Nov 2026). Performers don't sign in; the
-- welcome card's name joins (or picks) a person here, so a person's practice on any device counts
-- as theirs. Names are readable by anyone with the app (for the suggestions while typing); people
-- are only created or updated through wc_person_join(). Nothing outside wc_ is touched.
create table public.wc_people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  name_key text generated always as (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) stored,
  role text not null default 'singer' check (role in ('musician', 'singer', 'admin', 'other')),
  devices text[] not null default '{}',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create unique index wc_people_name_key on public.wc_people (name_key);
alter table public.wc_people enable row level security;
revoke all on public.wc_people from anon, authenticated;
grant select (id, name, role) on public.wc_people to anon, authenticated;
grant select on public.wc_people to authenticated;
create policy wc_people_read on public.wc_people for select to anon, authenticated using (true);

-- join by name: the same name (case and spaces ignored) is the same person
create or replace function public.wc_person_join(p_name text, p_role text, p_device text)
returns table (id uuid, name text, role text)
language plpgsql security definer set search_path = '' as $$
declare
  n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  r text := case when p_role in ('musician', 'singer', 'other') then p_role else 'singer' end;
  d text := left(coalesce(p_device, ''), 60);
begin
  if char_length(n) < 2 or char_length(n) > 40 then raise exception 'bad name'; end if;
  return query
  insert into public.wc_people as p (name, role, devices)
  values (n, r, case when d = '' then '{}'::text[] else array[d] end)
  on conflict (name_key) do update
    set role = excluded.role, last_seen_at = now(),
        devices = case when d = '' or d = any(p.devices) then p.devices else (p.devices || d)[greatest(1, cardinality(p.devices) - 18):] end
  returning p.id, p.name, p.role;
end;
$$;
revoke execute on function public.wc_person_join(text, text, text) from public;
grant execute on function public.wc_person_join(text, text, text) to anon, authenticated;

-- usage rows carry the person (set by the device; soft, like the rest of the analytics)
alter table public.wc_sessions add column person_id uuid references public.wc_people(id) on delete set null;
alter table public.wc_plays add column person_id uuid references public.wc_people(id) on delete set null;
alter table public.wc_events add column person_id uuid references public.wc_people(id) on delete set null;
create index wc_sessions_person on public.wc_sessions (person_id);
create index wc_plays_person on public.wc_plays (person_id);

create view public.wc_usage_people with (security_invoker = true) as
with s as (select person_id, count(*) as sessions, count(distinct device_id) as devices, sum(active_seconds) as active, max(last_seen_at) as last_seen
           from public.wc_sessions where person_id is not null group by person_id),
p as (select person_id, sum(seconds_played) as played, count(*) filter (where seconds_played >= 30) as plays, count(distinct song_slug) as songs
      from public.wc_plays where person_id is not null group by person_id)
select pe.id as person_id, pe.name, pe.role, pe.created_at, coalesce(s.sessions, 0) as sessions, coalesce(s.devices, 0) as devices,
       round(coalesce(s.active, 0) / 60.0, 1) as active_minutes, round(coalesce(p.played, 0) / 60.0, 1) as practice_minutes,
       coalesce(p.plays, 0) as plays, coalesce(p.songs, 0) as songs, s.last_seen
from public.wc_people pe left join s on s.person_id = pe.id left join p on p.person_id = pe.id;

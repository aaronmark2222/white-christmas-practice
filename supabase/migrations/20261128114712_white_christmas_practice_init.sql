-- White Christmas Practice: copy of Caroline Practice's migration caroline_practice_init (cp_ -> wc_), 28 Nov 2026.
-- White Christmas Practice shares the TSP Work Supabase project; its tables are prefixed wc_.
create table public.wc_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'performer' check (role in ('admin','performer')),
  created_at timestamptz not null default now()
);
create table public.wc_songs (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  position int not null default 0,
  start_beat double precision,
  end_beat double precision,
  duration_seconds double precision,
  bpm numeric,
  song_key text,
  lyrics jsonb not null default '{}'::jsonb,
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.wc_meta (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create or replace function public.wc_is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wc_users where user_id = (select auth.uid()));
$$;
create or replace function public.wc_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wc_users where user_id = (select auth.uid()) and role = 'admin');
$$;
revoke execute on function public.wc_is_member() from public, anon;
revoke execute on function public.wc_is_admin() from public, anon;
grant execute on function public.wc_is_member() to authenticated;
grant execute on function public.wc_is_admin() to authenticated;
alter table public.wc_users enable row level security;
alter table public.wc_songs enable row level security;
alter table public.wc_meta enable row level security;
create policy wc_users_read on public.wc_users for select to authenticated
  using (user_id = (select auth.uid()) or (select public.wc_is_admin()));
create policy wc_songs_read on public.wc_songs for select to authenticated using ((select public.wc_is_member()));
create policy wc_songs_admin_ins on public.wc_songs for insert to authenticated with check ((select public.wc_is_admin()));
create policy wc_songs_admin_upd on public.wc_songs for update to authenticated using ((select public.wc_is_admin())) with check ((select public.wc_is_admin()));
create policy wc_songs_admin_del on public.wc_songs for delete to authenticated using ((select public.wc_is_admin()));
create policy wc_meta_read on public.wc_meta for select to authenticated using ((select public.wc_is_member()));
create policy wc_meta_admin_ins on public.wc_meta for insert to authenticated with check ((select public.wc_is_admin()));
create policy wc_meta_admin_upd on public.wc_meta for update to authenticated using ((select public.wc_is_admin())) with check ((select public.wc_is_admin()));
revoke all on public.wc_users, public.wc_songs, public.wc_meta from anon;
insert into public.wc_users (user_id, name, role) select id, 'Aaron', 'admin' from auth.users where email = 'aaronmark2222@gmail.com' on conflict do nothing;
-- Performers do not sign in (see the open_access migration); there is no public sign-up.

-- White Christmas Practice: no sign-in for performers (Aaron, 28 Nov 2026).
-- Anyone with the link can read the song list / lyrics (wc_songs, wc_meta) and send usage rows.
-- Writes to songs and meta stay admin-only (wc_is_admin, Aaron's own sign-in).
-- Usage rows from devices that are not signed in go through wc_log() (below), never straight
-- into the tables; only the admin can read them. Nothing outside wc_ is touched.

-- 1. song data readable without signing in
grant select on public.wc_songs, public.wc_meta to anon;
create policy wc_songs_read_public on public.wc_songs for select to anon using (true);
create policy wc_meta_read_public on public.wc_meta for select to anon using (true);

-- 2. usage rows may come from devices with no sign-in (user_id empty)
alter table public.wc_sessions alter column user_id drop not null;
alter table public.wc_plays alter column user_id drop not null;
alter table public.wc_events alter column user_id drop not null;

-- 3. wc_log(table, rows): insert or update usage rows. A row may only be updated by the same
-- device that created it (device_id = a random id kept on that device). user_id is always set
-- here from the caller's sign-in (empty for performers), never taken from the request.
create or replace function public.wc_log(p_table text, p_rows jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cols text;
  sets text;
  n integer;
begin
  if p_table not in ('wc_sessions', 'wc_plays', 'wc_events') then raise exception 'bad table'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 then raise exception 'bad rows'; end if;
  if octet_length(p_rows::text) > 400000 then raise exception 'too big'; end if;
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position),
         string_agg(format('%1$I = excluded.%1$I', column_name), ', ' order by ordinal_position)
           filter (where column_name not in ('id', 'user_id', 'device_id'))
    into cols, sets
    from information_schema.columns
   where table_schema = 'public' and table_name = p_table and column_name <> 'user_id';
  execute format(
    'insert into public.%1$I as t (%2$s, user_id)
       select %2$s, $2 from jsonb_populate_recordset(null::public.%1$I, $1)
       where id is not null and device_id is not null
     on conflict (id) do update set %3$s
       where t.device_id = excluded.device_id', p_table, cols, sets)
    using p_rows, (select auth.uid());
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.wc_log(text, jsonb) from public;
grant execute on function public.wc_log(text, jsonb) to anon, authenticated;

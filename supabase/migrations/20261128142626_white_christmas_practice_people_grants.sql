-- Signed-in users (only the admin uses this app signed in) read the people list but not which
-- devices each person used. (Already run once by hand on 28 Nov; repeated here for the ledger.)
revoke select on public.wc_people from authenticated;
grant select (id, name, role, created_at, last_seen_at) on public.wc_people to authenticated;

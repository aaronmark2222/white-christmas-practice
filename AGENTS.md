# Working rules for AI assistants (White Christmas Practice)

Read `APP_PLAN.md` sections 0–4 before changing anything. Short version:

- Only the Practice page and the admin Ableton Sync page. No Song IDs, tasks, setlists, gigs or member tracker.
- Performers do not sign in (Aaron, 28 Nov 2026). Only Aaron (admin) signs in, for Ableton Sync.
- Commit and publish straight away so Aaron can test: `node --check` the JS, bump the `?v=` markers, `git push origin main && git push origin main:gh-pages`.
- Keep the Mac folder `/Users/aaron/Claude Folders/White Christmas` identical to GitHub (it is a clone; `private/` is git-ignored).
- **Never edit TSP Work or Caroline Practice** (repos `tsp-band-app-live`, `tsp-band-app`, `caroline-practice`; the TSPWork / CarolineSync control surfaces; any Supabase object not prefixed `wc_`). Never delete anything TSP Work uses.
- Never commit passwords or keys. RLS is the security boundary: anyone may read `wc_songs` / `wc_meta` and log usage through `wc_log()`; only `wc_is_admin()` writes songs, uploads or reads usage.
- Never modify the `.als`; warn Aaron about problems seen in it.
- When Aaron says **"Update App Plan"**, follow `APP_PLAN.md` section 0.
- Explain things plainly; Aaron is not a programmer.

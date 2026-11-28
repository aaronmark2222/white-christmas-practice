# White Christmas Practice

Practice player for the performers of **White Christmas 2K26** (1 December 2026). Aaron (playback engineer) is the admin.
Cloned from [Caroline Practice](https://github.com/aaronmark2222/caroline-practice) commit `904582e` (28 Nov 2026), itself a cut-down clone of the TSP Work band app.

- **Practice** (anyone with the link, no sign-in): song list from the set's locators; Mixdown or Multitrack (Vocals, Drums, Bass, Others stems on by default, Clicks, Prompts); AbleSet-style lyrics and chords in time; Key / BPM / Bar.Beat (follows meter changes); group practice rooms; offline audio; usage analytics.
- **Ableton Sync** (admin only, Aaron's sign-in): read the `.als`, export and upload through the **WhiteChristmasSync** control surface, manual upload, usage report.

Site: https://aaronmark2222.github.io/white-christmas-practice/ (GitHub Pages from `gh-pages`).
Backend shared with TSP Work: Supabase `hzvfrvjuqvmkeqbrgmqu` (only `wc_` objects, Edge Function `wc-audio`), R2 bucket `tsp-practice` prefix `whitechristmas/`.
See `APP_PLAN.md` for the full plan and runbooks.

# White Christmas Practice — starting prompt

Paste everything below the line into the first chat of the new claude.ai Project "White Christmas".
Before you send it, add this folder and the other two folders to the chat (+ › Add folder in the Claude desktop app):
`/Users/aaron/Claude Folders/White Christmas`, `/Users/aaron/Claude Folders/Caroline Practice`, `/Users/aaron/Desktop/WHITE CHRISTMAS Project`.

---

I'm Aaron, bassist and playback engineer. I run backing tracks from Ableton Live with AbleSet. I'm doing playback for a show called **White Christmas 2K26** on **1 December 2026**, and I need a practice app for the performers **ready to use as soon as possible** (today is 28 Nov, so we have about 2 days of practice time).

**Don't build from scratch.** Clone my existing app **Caroline Practice** and retarget it. Caroline Practice is already a cut-down clone of my band app (TSP Work): it has only a **Practice** page and an admin **Ableton Sync** page. Reuse its code and only rename, remove or switch off what this show doesn't need.

## Read first
1. `/Users/aaron/Claude Folders/White Christmas/SET_NOTES.md`: what is in my White Christmas Ableton set (songs, tracks, tempos, meters, issues). Written 28 Nov from the actual .als.
2. `/Users/aaron/Claude Folders/Caroline Practice/APP_PLAN.md`: Caroline's master plan (architecture, Supabase tables, Edge Function, CarolineSync control surface, runbooks, working rules). Treat that folder and its repo `aaronmark2222/caroline-practice` as **read-only reference**. Never edit Caroline Practice, and never edit TSP Work (repo `tsp-band-app-live` / `tsp-band-app`, the TSPWork control surface, or any non-`cp_`/`wc_` Supabase object).
3. The Ableton set: `/Users/aaron/Desktop/WHITE CHRISTMAS Project/WHITE CHRISTMAS.als`. Read it whenever you need to; never write to it (I save it myself). Warn me about any problems you see in it.

Ask me anything you're unsure about before building, but keep questions short and few: time is tight.

## What the app is
- **Practice** (everyone signed in): song list from the set's locators; **Mixdown** or **Multitrack** playback; AbleSet-style **lyrics and chords** in time with the audio (full screen, text sizes); live Key / BPM / Bar.Beat; **Group practice rooms**; **Offline audio saving**; **Usage analytics**. Keep all of these from Caroline.
- **Ableton Sync** (admin only, me): Read set → Save; **Export from Ableton** (select songs, export, auto-upload to R2) through a control surface; manual upload; practice-audio grid; **Usage report**.
- Nothing else: no Song IDs, tasks, setlists, gigs or member tracker.

## Decisions already made
- **Base code:** Caroline Practice (copy its files into a new repo; fresh git history is fine, but note in the plan which Caroline commit it came from: `904582e` as of 28 Nov).
- **Names:** local folder `/Users/aaron/Claude Folders/White Christmas` (make it a clone of the new repo, with a git-ignored `private/` for sign-ins, as in Caroline). GitHub repo `aaronmark2222/white-christmas-practice` (public, GitHub Pages from branch `gh-pages`, site `https://aaronmark2222.github.io/white-christmas-practice/`).
- **Backend: shared, like Caroline.** Same Supabase project `hzvfrvjuqvmkeqbrgmqu` and R2 bucket `tsp-practice`, fully separated by prefix:
  - tables `wc_users`, `wc_songs`, `wc_meta`, `wc_sessions`, `wc_plays`, `wc_events`, views `wc_usage_*`, functions `wc_is_member()`, `wc_is_admin()` (copy Caroline's two migrations with `cp_` → `wc_`; save them in the new repo's `supabase/migrations/`);
  - new Edge Function `wc-audio` (copy of `caroline-audio`, R2 prefix `whitechristmas/`, admin check via `wc_is_admin`);
  - browser storage keys `wc-…` instead of `cp-…` (auth `wc-auth-v1`, device id, caches, offline audio cache, analytics queue, mixer), service worker scope `/white-christmas-practice/` and its own cache names. Both apps share the origin `aaronmark2222.github.io`, so nothing may collide with Caroline or TSP Work.
- **Sign-in: one shared login** for all performers (username `whitechristmas` → `whitechristmas@example.com`, used on many devices), plus me as admin with my TSP Work email/password. Record the shared password only in the local `private/ACCESS.md`. Give me the password and a ready-to-send message (link + username + password + "Add to Home Screen" tip) to forward to the performers.
- **Practice tracks (and only these):**
  - **Stems:** STEMS › Vocals, Drums, Bass, Others. **They are the music in this show, so they are ON by default in the Multitrack** (Caroline turns stems off by default; change that).
  - **Clicks:** CPC › `CLICK Live +CLICK`.
  - **Prompts:** CPC › `PROMPTS +GUIDE` + `Vocal Prompts +GUIDE` + `Intro Que +GUIDE` rendered together as **one** Prompts track (the same split TSP Work uses; look at how TSP Work's exporter renders a combined element, read-only). **The Intro Que must be in the Prompts track** along with the prompts, in every song that has one (14 of the 15). Check an exported Prompts file to confirm the Intro Que is audible in it.
  - **Mixdown:** as in Caroline (the tracks above that are not muted in the set).
  - Ignore: `Guitar Part`, `Backup Que` (off), `Loop + LOOPGUIDE`, `KEYBOARD TONE Midi`, the top `Piano` MIDI track, the empty `Track` audio track, and the SONG DETAILS group.
- **Lyrics:** the ABLESET `+LYRICS` tracks (default track **Lyrics**, then Chords). Hide `+LYRICS` tracks that have no clips (Keyboard, Drums, Percussion are empty; Guitar has one clip). Sections from `SECTIONS +CC`.
- **Ableton bridge:** a new control surface **WhiteChristmasSync** (a copy of CarolineSync) with its **own ports** (use 47730 HTTP / 47731 HTTPS so it can sit next to TSPWork and CarolineSync), its own log, the same admin-token check, export only while `/Users/aaron/Desktop/WHITE CHRISTMAS Project/WHITE CHRISTMAS.als` is the open set and Live is stopped, uploads only to `whitechristmas/`. Default export folder `/Users/aaron/Desktop/WHITE CHRISTMAS Exports`. Give me exact install steps (which folder, which Control Surface slot) and tell me when to restart Live.
- **Look: a Christmas theme from the logo** (`/Users/aaron/Claude Folders/White Christmas/White_Christmas_Logo.png`): logo as the header and as the home-screen / apple-touch icon (make square PNG icons from it); a palette taken from it (deep night navy background, warm gold accents, frosted white text, a touch of holly red for warnings only). Track colours in the mixer and lyrics stay exactly as in the set (my colour language). Must stay readable in a dark room on an iPhone. Do the theme **after** the app works end to end.

## Things the set needs that Caroline's code may not handle (check and fix)
- Locators named `>` (four of them, inside End Of The Beginning and Oh Holy Night) are not songs: ignore them.
- One locator has a trailing space (`SNOW IS FALLING `): trim names before making slugs/titles.
- **Meter changes:** Oh Holy Night and Phoolon Se Pyaara are 6/8, Silent Night is 3/4, and End Of The Beginning and Helu Dootha Sainya have single 2/4 bars. Caroline stores one `sig` per song; Bar.Beat must follow the set's time-signature changes (song-relative bars, as AbleSet shows them).
- Tempo changes happen at song starts; keep Caroline's tempo map handling and check it against SET_NOTES.
- Lyrics: AbleSet syntax as in Caroline (`[X]` chords, `[Key:]`, `\` line break); ignore AbleSet size tags like `[tiny]`/`[small]` in track names when making labels.

## Working rules (same as my other apps)
- Install, commit and publish straight away so I can test at once; don't wait for me to say "commit". Bump the `?v=` cache markers on every frontend change; `node --check` before pushing; publish with `git push origin main:gh-pages`; keep my Mac folder identical to GitHub.
- Never put passwords, R2 keys or the service-role key in the repo.
- RLS is the security boundary: members read, admin writes; never weaken Caroline's or TSP Work's policies.
- Explain things plainly. I'm not a programmer (PCM science; computers through 12th), but I want to understand what each part does.
- Keep an `APP_PLAN.md` in the repo as the master resume document (same structure as Caroline's: §0 how to update, systems, identifiers, rules, database, frontend, the set, runbooks, testing, known issues, changelog). When I say **"Update App Plan"**, run the same routine as Caroline's §0 and also save it to this Project as `claude/APP_PLAN.md`.
- Test before handing over: Caroline's headless-browser checks (fake supabase-js, generated tones, two-page rooms) and the control-surface unit tests, adapted to the new names.

## Optional review tools from my Skill Shelf (only once everything works)
I've uploaded (or can upload) these Claude.ai skill zips; use them for a final pass, not before:
- **Design Review**: I'll send iPhone screenshots of Practice and full-screen lyrics; rank fixes by tap targets and contrast in a dark room.
- **Web Design Guidelines** (Vercel): a quick file:line audit of `index.html` / `styles.css` / `app.js`.
- **Refactoring UI**: keep spacing and type on fixed scales while applying the Christmas theme, without touching the set's track colours.

## Order of work
1. Create the repo and local clone from Caroline's code; rename everything (`cp`/Caroline → `wc`/White Christmas); new Supabase migrations, `wc-audio` Edge Function, sign-ins. Publish and confirm the empty app opens and I can sign in.
2. Ableton Sync: Read set → Save (check every song name, length, tempo, key and meter against SET_NOTES).
3. WhiteChristmasSync: install, export and upload all 15 songs (Mixdown, 4 stems, Clicks, Prompts). Tell me roughly how long a full export takes.
4. Test on my iPhone, iPad and MacBook: Mixdown, Multitrack (stems on), lyrics, full screen, a two-device room, offline save.
5. Christmas theme and icons, then the optional skill review.
6. Send me the performer message, then "Update App Plan".

# White Christmas Practice — App Plan (master document)

_Last reconciled: **2026-12-01** (Update App Plan, show day) · cache markers `app.js?v=20261130-01`, `styles.css?v=20261130-01`, `als.js?v=20261130-01`, `vendor/supabase.js?v=2.52.0` (supabase-js bundled, no CDN), `sw.js` (cache `wc-app-shell-v1`) · repo `main` = `gh-pages` · Supabase migrations `20261128114712_white_christmas_practice_init`, `20261128114736_white_christmas_practice_analytics`, `20261128114746_white_christmas_practice_open_access`, `20261128142328_white_christmas_practice_people`, `20261128142626_white_christmas_practice_people_grants`, `20261128143852_white_christmas_practice_people_seed` · Edge Function `wc-audio` **v2** (verify_jwt off; deployed source = repo) · control surface **WhiteChristmasSync 1.1** (copied into Remote Scripts 28 Nov, byte-identical; takes effect when Live restarts) · based on Caroline Practice commit `904582e`._

The single source of truth for resuming work on **White Christmas Practice**. Read sections 0–4 before changing anything. Live code and databases win over this file; this file wins over memory.

---

## 0. How to use and update this file

**Resume checklist**
1. Read sections 0–4.
2. Check live state: `git log --oneline | head` on `aaronmark2222/white-christmas-practice` (`main` and `gh-pages` on the same commit); Supabase `list_migrations` / `list_tables` (project `hzvfrvjuqvmkeqbrgmqu`, `wc_*` only); `list_edge_functions` (`wc-audio`).
3. The Mac folder `/Users/aaron/Claude Folders/White Christmas` is a clone of the repo and must match it.

**"Update App Plan" (Aaron's trigger phrase)**
1. Commit and push everything to `main`, then publish: `git push origin main:gh-pages`.
2. Compare the live Supabase `wc_` schema and migrations with `supabase/migrations/`; save any missing SQL.
3. Compare the deployed `wc-audio` source (`get_edge_function`) with `supabase/functions/wc-audio/index.ts`.
4. Pull the Mac clone so it matches GitHub.
5. Update this file (header, changed sections, decision log, known issues, changelog), commit "Update App Plan (<date>)", push, publish, and save it to the claude.ai Project "White Christmas Practice App" as `claude/APP_PLAN.md`.
6. Tell Aaron in a few lines what changed.

## 1. What it is

A practice player for the performers of **White Christmas 2K26** (show on **1 Dec 2026**; practice from 28 Nov). Aaron (bassist / playback engineer) runs playback from Ableton Live + AbleSet and is the admin. Cloned from Caroline Practice (`904582e`), which is a cut-down clone of TSP Work. Only:

1. **Practice** — **no sign-in** (Aaron, 28 Nov): open the link and practise. Song list from the set's locators; Mixdown or Multitrack; AbleSet-style lyrics and chords in time (full screen, text sizes); live Key / BPM / Bar.Beat; Group practice rooms; Offline audio; Usage analytics (per device).
2. **Ableton Sync** — admin only (Aaron signs in with his TSP Work email/password via account menu › Admin sign in): Read set → Save; Export from Ableton (WhiteChristmasSync); manual upload; practice-audio grid; Usage report.

## 2. Systems and data flow

```text
GitHub (public) aaronmark2222/white-christmas-practice ── gh-pages ──► https://aaronmark2222.github.io/white-christmas-practice/
Supabase hzvfrvjuqvmkeqbrgmqu (shared with TSP Work and Caroline Practice)
   tables wc_users, wc_songs, wc_meta, wc_sessions, wc_plays, wc_events (+ views wc_usage_*), fn wc_log()
   Edge Fn wc-audio (R2 keys = existing project secrets) ── presigned URLs ── Cloudflare R2 bucket tsp-practice, prefix whitechristmas/
   Realtime broadcast channels wc-room-<CODE> (group practice)
Ableton set /Users/aaron/Desktop/WHITE CHRISTMAS Project/WHITE CHRISTMAS.als ── read in the browser on the Sync page (als.js)
Sync page (Aaron's Mac) ── https://127.0.0.1:47731 / http://127.0.0.1:47730 ──► WhiteChristmasSync control surface inside Live
```

- **WhiteChristmasSync is separate** from TSPWork and CarolineSync (own folder, ports 47730/47731, own log). All three can be selected in Live at once.
- **Isolation:** every object is `wc_`-prefixed; R2 under `whitechristmas/` (TSP lists only `songs/`, Caroline only `caroline/`). Browser keys `wc-…` (sign-in `wc-auth-v1`) because all three apps share the origin `aaronmark2222.github.io`; service worker scope `/white-christmas-practice/`, caches `wc-app-shell-v1`, `wc-practice-audio-v1`.

## 3. Locations and identifiers

| Thing | Value |
|---|---|
| Repo | `aaronmark2222/white-christmas-practice` (public) |
| Mac folder | `/Users/aaron/Claude Folders/White Christmas` — git clone + git-ignored `private/` |
| Live site | https://aaronmark2222.github.io/white-christmas-practice/ |
| Ableton project | `/Users/aaron/Desktop/WHITE CHRISTMAS Project/WHITE CHRISTMAS.als` (Aaron saves it; the app never writes it) |
| Export folder | `~/Desktop/WHITE CHRISTMAS Exports` |
| Supabase | `hzvfrvjuqvmkeqbrgmqu`; publishable key in `app.js` (public by design) |
| Edge Function | `wc-audio`, verify_jwt **off**: `list`, `urls {song}`, `lyric_image_urls {images}` (anyone); `lyric_image_batch` (admin: PUT links for images R2 lacks); `upload`, `finalize`, `delete`, `upload_batch` (admin: caller's JWT must pass `wc_is_admin`) |
| WhiteChristmasSync | `~/Music/Ableton/User Library/Remote Scripts/WhiteChristmasSync/` (`__init__.py`, `whitechristmassync.py`, `exporter.py`, plus `whitechristmassync-localhost.crt/.key` = copies of CarolineSync's trusted 127.0.0.1 certificate, never committed). HTTP 47730, HTTPS 47731. Admin token checked with `rpc/wc_is_admin`; exports only while `WHITE CHRISTMAS.als` is open and Live is stopped; uploads only to `whitechristmas/` |
| R2 keys | `whitechristmas/<song-slug>/<track-slug>.<m4a|mp3|wav>` |
| Admin | Aaron, `aaronmark2222@gmail.com` (TSP Work login), row in `wc_users` role `admin` |

## 4. Standing rules

1. Keep it small: only Practice and Ableton Sync.
2. Install, commit and publish straight away; bump `?v=` markers (index.html, the `als.js` import and `APP_VERSION` in app.js) on every frontend change; `node --check` before pushing; `git push origin main:gh-pages`; keep the Mac folder identical to GitHub.
3. Never put passwords, R2 keys or the service-role key in the repo.
4. RLS is the security boundary. Never edit TSP Work, Caroline Practice or any non-`wc_` Supabase object; never delete anything TSP Work uses.
5. Never modify the `.als`; warn Aaron about problems in it.
6. Explain things plainly; Aaron is not a programmer.

## 5. Database (`wc_`, all RLS)

Same tables as Caroline (`cp_` → `wc_`), plus open access:

| Object | Purpose / access |
|---|---|
| `wc_users` | admin rows only (Aaron). Role `admin` / `performer` |
| `wc_songs`, `wc_meta` | set data (as Caroline; `lyrics.meters` added, see §6). **Readable by anyone** (anon policy); written by admin |
| `wc_sessions`, `wc_plays`, `wc_events` | usage analytics as Caroline; `user_id` may be empty (performers). Read: admin only |
| `wc_log(table, rows)` | security definer; the only way rows are written. Inserts or updates rows; an existing row is only updated by the same `device_id`; `user_id` comes from the caller's sign-in, never the request. Max 200 rows / 400 kB per call |
| `wc_people` | **soft user base** (28 Nov): `name` (unique ignoring case/spaces via `name_key`), `role` musician/singer, `devices` (device ids, not readable by anyone through the API). Anyone can read `id, name, role` (name suggestions); rows are only created/updated by `wc_person_join(name, role, device)` (security definer: same name = same person; returns id, name, role) |
| `person_id` on `wc_sessions` / `wc_plays` / `wc_events` | set by the device from its joined person, so usage adds up per person across devices; view `wc_usage_people` (sessions, devices, app-open and practice minutes, songs, last seen) |
| views `wc_usage_daily/devices/songs` | security-invoker summaries (IST days) |

## 6. Frontend (differences from Caroline)

- **No sign-in:** `boot()` opens as a guest (`state.user = {id:null, guest:true}`, member `Performer`). Account menu: Name this device, Admin sign in (overlay form, Cancel). A signed-in account that is not a `wc_users` admin is signed out locally and continues as a guest. Admin sign-in/out reloads the page.
- **Practice tracks** (`als.js PRACTICE_TRACKS`, matched by name start inside their group): `stems-vocals/drums/bass/others` (STEMS), `clicks` (CPC › CLICK Live), `prompts` = CPC › PROMPTS + Vocal Prompts + Intro Que rendered **together** into one file; plus `mixdown`. Each element carries `tracks` (set track names) for the exporter. **All tracks start On** in the Multitrack mixer (stems are the music).
- **Locators:** names without letters/digits (`>`) are ignored entirely (they neither start nor end a song); names trimmed; only `SONG END`/`END` ends the set (Caroline's reader also treated "END OF THE BEGINNING" as the end).
- **Bar.Beat:** `lyrics.meters = [[song beat, num, den], …]`; `barBeat()` counts bars across meter changes and beats in the meter's unit (6/8 → 1–6, 3/4 → 1–3, 2/4 → 1–2), song-relative.
- Lyrics labels drop AbleSet size tags (`[tiny]`); empty `+LYRICS` tracks never appear (only tracks with lines in a song are listed).
- **Running order (Aaron, 28 Nov):** `SHOW` in app.js = the 1 December order (17 items, with who sings). Songs are sorted in that order (prev/next, rooms' "next song" follow it); song names follow the .als locators; `s.title` only adds what a locator can't hold (`marys-boy-child` → "Mary’s Boy Child", locator MARYS BOY CHILD); `s.name` stays the locator name for the exporter and upload matching. Balmatta Acapella (9) and Guitar Solo (11) have no audio: listed, not playable.
- **Song selectors (swapped 29 Nov, Aaron):** the top glass box (number, title, who · key · BPM · length, ‹ › either side) opens the detailed **Running order** card (`songPicker`, focuses the card itself and scrolls the current song into view); the playback-bar song name holds the phone's native list (`#ss-select`, invisible over `#tp-song`).
- **Keys:** from every `[Key:] [X]` marker on any +LYRICS track (starting key and changes; duplicates a beat apart merged) → selector meta, transport Key chip (just the current key, e.g. `Key A`: no colour change, no "(from …)", Aaron 29 Nov). Inside the lyrics a marker shows as TSP does: `Key:  A`.
- **Lyrics box = no theme (Aaron, 28 Nov):** drawn exactly as TSP Work's "AbleSet look" (ported read-only from `tsp-band-app-live` app.js `lyricLineHtml` / `renderPracticeLyricsInner` and its CSS): near-black box `#0b0b0c`, small grey song-title tag, chords in boxes above the words, `Key:  E`, `\` breaks, (notes), **bold**/*italic*, `[colour]` clip prefix, `[>]`/`[<]` section placement, sections as pills in the deepened clip colour, AbleSet count dots under a section while nothing is on the track, past/next/current opacity and 1.1× growth, line colours from the set (`lyricInk` lifts very dark ones), Lyrics track 1.12× bigger. Sizes S/M/L as TSP (+XL). Full screen: the same box, neutral dark controls. Not ported: transpose, editing, follow-Ableton (images and sheet tracks were added later, see Chord charts). The current line grows and the others ease back over 0.55 s on every device, Reduce Motion included.
- **Theme (28 Nov):** light "frosted glass" from the logo (snow/ice background, white glass panels, navy ink, gold accents, holly red only for errors, pine for OK); the lyrics box and full screen have no theme (see above). Logo in the header, sign-in and boot screen; icons in `icons/` + `apple-touch-icon.png` (made from `White_Christmas_Logo.png`), `manifest.webmanifest`.
- **Playback as TSP Work (Aaron, 28 Nov):** `pt.mode` is the choice, `engineMode()` what plays. Choosing Multitrack before it is decoded keeps the Mixdown playing ("stands in") while the audible tracks decode two at a time (`loadAudibleTracks`), then `handOver()` moves to the multitrack at the same spot; after that a song's first load run (`pt.readyFor`), switching either way is instant (stop old engine, start new at the same position). A new song with Multitrack chosen plays its Mixdown until its tracks are in. A track switched on mid-song decodes and joins at the right spot; `syncAudible()` every 0.5 s makes sure nothing switched on sits silent; `engineWatch()` resumes a stalled audio clock, then asks for a tap. Phones: if the song's audible tracks would pass ~320 MB decoded in stereo, they decode in mono. Mixer rows: loading progress updates only the status text (a fader is never rebuilt mid-drag). **Meters:** peak dBFS mapped −48…0 dB, ~25 updates/s, fixed green→yellow→red fill with a cover sliding off (yellow/red only when the level reaches them), `hot` edge above −1 dBFS. Test hook `window.__wc` only with `?debug`.
- **Welcome (Aaron, 28 Nov):** on a device's first open (no `wc-device-name` / `wc-device-role` in localStorage, e.g. new device or site data cleared) a full-screen welcome shows the show logo, which rises as a glass card fades in asking politely for the name and **Musician / Singer / Admin**, over a faded, gently floating collage of the app made from the real show (Snow Is Falling lyrics and chords, running order with performers, key/BPM/bar chips, transport, mixer). The app is only reachable after a name (2+ characters) and a role are given. Nothing on it mentions usage records. The name names the device in the usage report (`device`, `info.name`, `info.role`); the account button shows it. Account menu: **Edit name** (same card, with Cancel) replaces "Name this device"; Sign out (admin only).
- **Admin on the welcome card (Aaron, 28 Nov):** "Other" became **Admin — Requires sign in**: choosing it greys out the name field ("Not needed for Admin"; the name comes from `wc_users.name`) and the button becomes **Sign in**, which then reveals email + password on the same card; only a `wc_users` admin gets in (otherwise signed out with a message), then the page reloads as admin. This is how Aaron signs in on any device (the separate "Admin sign in" menu item is gone). Choosing Musician/Singer in Edit name, or Sign out, ends the admin sign-in; a device remembered as Admin whose sign-in has gone asks again. On iPhone/iPad the Sync page hides **Read set** and **Export from Ableton** (they work on the MacBook, where Live and WhiteChristmasSync run) and keeps the audio grid, manual upload and Usage.
- **Wording:** this show has no backing tracks; the app never says "backing tracks" (items without audio say "no audio").
- **Welcome background (28 Nov):** a slow "roll credits" of the app built in `welTiles()` / `buildWelcomeCollage()` from real show excerpts (`WEL_SHOW`: a few lyric lines, chords, key, BPM, a section per song; `SHOW` for numbers and performers): lyrics gliding line to line, chords lighting on the beat (from each song's BPM), count dots, the song selector flicking through the running order, the running-order highlight moving down, mixer meters, multitrack waveforms, the transport (play pulse, seek, beat dots, key change), a chord-chart page, a group-practice room. 4–8 columns (by screen width), tilted, at three depths (far 12, mid 18, near 25 px/s; far columns smaller and softer); each column holds its tiles twice and moves by exactly one copy (seamless loop); all motion is CSS transform/opacity; a soft vignette keeps the card readable; it animates the same on every device **even with Reduce Motion on** (Aaron's iPhone has it on; Aaron wants the same experience everywhere, 28 Nov; nothing else in the app ignores the setting); no CSS filters (smaller, cheaper layers on phones, about 1.15 screens of tiles per copy); the collage is emptied when the welcome closes.
- **Name field + suggestions (soft user base, 28 Nov):** the field avoids Safari/iOS AutoFill (no "name" in id/name/autocomplete: `id=wel-who`, `name=wc-practising`, `autocomplete=off`, role=combobox), so no contacts/passwords button. While typing, names already in `wc_people` are suggested (word-start matches first, up to 6; keyboard and tap); picking one fills the name and that person's Musician/Singer. On Start, `wc_person_join` links the device to the person (`localStorage wc-person`), retried at the next open if offline; `person_id` goes on every usage row. The Usage report has a **By person** table (only people who have opened the app; the rest are listed as "Not opened the app yet"). **Seeded (28 Nov) with the running-order performers** as singers: Sherwin Maben, Ethan Tauro, Carl Joy, Beulah Newton, Adolf Jayathilak, Joshal Sweeda Dsouza, Sydney Sanjeevana, Malvika Balmi, John Newton, Darren Newton ("Malvika Balmi Beulah & John Newton" read as three people). Their practice is tracked from the moment someone picks the name and starts.
- **Staying signed in (28 Nov):** the device's name/role/person are also kept in Cache Storage (`wc-identity-v1`) and restored if localStorage is empty, so updates never bring back the welcome. The app never clears the role by itself: an admin device whose Supabase sign-in has ended carries on as a performer with a toast ("Edit name › Admin to sign in again"); only an explicit Sign out asks again.
- **Lyrics track by role:** every visit starts on the device's default track (Musician → Chords; Singer/Admin → Lyrics); a track picked during the visit is kept for that visit only (`sessionStorage wc-ly-track`). Changing the role in Edit name resets it.
- **Update toast (as TSP Work):** every 3 minutes, 8 s after opening and when the app comes back to the screen, `checkForUpdate()` fetches `index.html` and compares its `app.js?v=` with `APP_VERSION`; if newer, a pill at the top offers **Update** (refreshes the cached files, then reloads; never reloads by itself) or **Later** (30 min).
- **Mixer button:** a small three-fader glyph (SVG) instead of the 🎚 emoji.
- **Icons (28 Nov):** every icon is an SVG (`ICONS` in app.js = TSP Work's `ptIcons` / `LY_FS_ICONS` / room icon, plus chevrons and ✕), never a text symbol. Cause of the iPad problem: text symbols (▶ ❚❚ ⏮ ‹ ▾, emoji) render from different fonts per device with their own baseline and width, so the pause sign sat low and right after play. Icon buttons are `display: inline-grid; place-items: center; padding: 0; line-height: 0` and the SVG is a block, so it is centred by layout on every browser (measured: 0 px offset paused and playing). Transport buttons as TSP Work: glass pills in a row, play gold, **green while playing**.
- **Chord charts / image lyrics (Aaron, 28 Nov; ported from TSP Work's lyric images + sheet tracks):** a +LYRICS track (e.g. **Chord Chart**) whose MIDI clips are named `[img:<path>]` points at pictures in `WHITE CHRISTMAS Project/Lyrics/`. Read set (MacBook): `als.js` records `line.img = {p}` and the list of paths; the app asks **WhiteChristmasSync 1.1** `/lyric-images/scan` for each file's SHA-1 (only inside the Lyrics folder) and stores `{p, h, x}` on the line; missing files are listed as warnings. Save: `wc-audio lyric_image_batch` gives 24 h PUT links for images R2 lacks and the bridge's `/lyric-images/upload` PUTs them (link and hash checked) to `whitechristmas/lyric-images/<sha1>.<ext>`. Display: a track with images (or `[full]`, or "sheet"/"chart" in its name) is a **sheet stage** as in TSP/AbleSet: one list of section pill · count dots · page, the current item centred, each page as tall as the box (`--ly-box-h`) and filling it (contain), next/previous pages faded; `[scroll]` pages scroll top→bottom while their clip plays; full screen = the page fills the screen. Images come via 12 h signed links, are kept in Cache Storage `wc-lyric-images-v1` (offline after first view; the song's images are fetched when it opens; Save everything fetches all). Images in an ordinary lyrics track show as a box in the line. No lyrics editing (Aaron: not needed). Images change only through the .als + Lyrics folder and Read set.
- **Mixdown seeking (29 Nov, the iPhone bug):** the app keeps its own playhead (`pt.offset`) and re-applies it on play. iPhone Safari's player breaks for the rest of the song if `currentTime` is set before it has ever played (it then reports any position but keeps playing from where it was, so every seek acts like pause/play). Rules: the player is never moved before its first `playing` (`pt.primed`); a first play from a later point starts **muted**, jumps on `playing`, then unmutes; later jumps are remembered in `pt.want` and retried (on loadedmetadata/canplay/seeked, every 0.5 s, a seek stuck 2.5 s is redone); for the first 8 s of play `mixVerify` compares the player with start point + time played (paused while buffering) and moves it if > 1 s off (`seek_fixed` event). Tapping a lyric line, section or chord-chart page jumps there.
- **Fixed places (29 Nov, Aaron):** no button moves because of text or other elements. Top bar is a grid (logo | page buttons | fixed-width name button); the playback bar's top row is a grid of fixed cells (song with … | key | BPM | bar | Mixdown/Multitrack/mixer; two rows on phones); empty pills keep their place; Mixdown/Multitrack are fixed widths and the multitrack download shows as a gold fill inside the button (no "Multitrack 45%"); transport buttons and times fixed widths; loading/room messages float above the bar; the mixer header message is cut with … so Reset stays put; mixer On/Off/S fill their column with no browser padding (Safari pushed "Off" off-centre).
- **Wide tables (29 Nov):** the 7 usage tables sit in `.tbl-wrap` and scroll sideways inside their card only when the screen is too narrow (name column pinned on phones). Cards and the Sync grid never grow wider than the screen (`minmax(0,1fr)`, `min-width:0`); `html, body { overflow-x: clip }` (clip, not hidden, so the sticky top bar works). Top bar 95% white so the dark lyrics box no longer darkens it when scrolled under.
- **Download lyrics / chords (30 Nov, Aaron):** a "Lyrics & chords" card at the bottom of Practice. Each button saves one .txt (`White Christmas 2K26 - Lyrics.txt` / `- Chords.txt`, UTF-8): every item of the running order (number, title, singer, key, BPM; no-audio items listed), every section as `[Name]`, every line of the Lyrics or Chords track (`lyricsTextFile` / `lyricPlainText`: `[Key:] [C]` → "Key: C" for key changes only, markers dropped, `\` = new line, chord-only lines as `C   C   Dm`). Chord Charts (images) not included. Buttons stack on phones.
- **Dialogs:** the app's own yes/no box (`ask()`) replaces `confirm()` everywhere (on iPhone, closing the system box re-tapped the button underneath: Delete saved audio looped); a repeat tap while it is open is ignored. `showDlg` falls back to an in-page box where `<dialog>` is missing (iOS < 15.4).
- **All-devices pass (28 Nov):** supabase-js 2.52.0 is served from `vendor/supabase.js` (CSP `script-src 'self'`; no outside CDN needed to open the app). Song and audio lists give up after 8 s (25 s with nothing saved) and use the saved copy. iPhone ring/silent switch no longer mutes the multitrack (`navigator.audioSession.type = 'playback'`; a silent looping clip on iOS < 16.4). `:has()` / color-mix fallbacks; Segoe UI/Roboto for Windows/Android. A one-time tip in Instagram/Facebook/WebView in-app browsers suggests Safari/Chrome (`wc-inapp-told`).
- Everything else (offline audio, rooms with self-healing, analytics queue, usage report, manual upload, exporter UI) is Caroline's code with `cp` → `wc`.

## 7. The Ableton set (read 28 Nov 2026)

15 songs (locators), 0–6684 beats; `SONG END` at 6684; four `>` markers (1698, 1738, 2183, 2192) ignored. Tempo changes only at song starts. Meters: Oh Holy Night and Phoolon Se Pyaara 6/8, Silent Night 3/4, End Of The Beginning single 2/4 bars at 1576 and 1806, **Helu Dootha Sainya six single 2/4 bars** (song beats 236, 254, 272, 390, 408, 426 — SET_NOTES listed two). Lyrics: Lyrics (default), Chords, Guitar (one clip, Mary Did You Know); SECTIONS.

Issues seen: White Christmas has **no Intro Que clip inside its range** (3300–3684) in the saved set (Intro Que clips at 3684 and 3692 belong to Phoolon Se Pyaara); ~250 samples are referenced from the TSP LIVE MASTER PROJECT folder (Collect All and Save would make the project self-contained); Chords has one clip only in White Christmas, Gloria, Ah Ha Enchi. Feliz Navidad had no `[Key:]` marker on 28 Nov; it now shows Key A (fixed in the set). Only key change in the set: Snow Is Falling G → A (beat 1315/1316).

## 8. Runbooks

- **Frontend change:** edit → `cp app.js /tmp/a.mjs && node --check /tmp/a.mjs` → bump `?v=` → commit → `git push origin main && git push origin main:gh-pages` → pull the Mac clone.
- **Usage SQL:** `select * from wc_usage_daily order by day desc;` · `select * from wc_usage_devices;` · `select * from wc_usage_songs;` · errors: `select at, kind, device_id, song_slug, detail from wc_events where kind like '%error%' or kind = 'play_blocked' order by at desc;`
- **New set version:** Ableton Sync → Read set → Save; re-export changed songs.

## 9. Testing

`python3 -m unittest discover -s tools/ableton-remote-script/tests` (link guard, open-set guard, combined Prompts plan incl. muted Intro Que, locator moved). Headless browser checks as Caroline (§9 there). This sandbox cannot reach Supabase or GitHub Pages from a browser, so checks run against a local `python3 -m http.server` with the saved-data path (`wc-data-cache-v1` filled from SQL when real songs are needed). Patterns used (29–30 Nov): iPhone-width (390 px) layout and `scrollWidth`; a "fixed places" check that changes every changing text and compares button rectangles; a **fake iPhone player** (Chromium `currentTime`/`seeking` overridden to break when moved before its first play) to reproduce and verify the seek bug (old code real 2.9 s / shown 62.9 s; new code equal); download events for the lyrics/chords files. WebKit itself could not be installed here: real iPhone/iPad checks are Aaron's.

## 10. Known issues / not yet checked

- In use since 29 Nov: 18 people, 387 plays by 1 Dec 01:00. All 15 songs have audio.
- **Errors in the last 2 days (to look at after the show):** `play_blocked NotSupportedError` 25× on 2 devices (the player could not use its source: usually an expired stream link or a file that failed to load; the user sees "Tap play again"); `play_blocked AbortError` 17× on 6 devices (play interrupted by a pause or song change; mostly harmless); `engine_stalled` 15× on 1 device (audio clock stopped, usually the screen locked or another app took the sound); `audio_error Load failed` on stems/prompts for 1 device on 30 Nov morning (connection); 1 Mixdown "Format error" and 2 empty Mixdown errors. `seek_fixed` 4× on 2 devices on 30 Nov (the seek safety net working).
- The 29 Nov iPhone seek fix was verified with a simulated player; Aaron to confirm on his iPhone.
- Anyone with the link can play and download the audio (by design: no sign-in).

## 11. Decision log

- **2026-11-30:** Lyrics and chords can be downloaded as plain text by anyone (Aaron); chord-chart images stay in the app only.

- **2026-11-29:** Song pickers swapped (Aaron): top box = detailed running-order card, playback-bar name = the phone's native list.

- **2026-11-29:** Never move the Mixdown player before it has played once on iPhone (it breaks for the rest of the song); a first play from a later point starts muted and jumps once playing.

- **2026-11-29:** Buttons never move because of text or other elements (Aaron): fixed-width cells, texts cut with …, messages overlay instead of pushing. Key pill = current key only.

- **2026-11-28 (night):** Lyric line motion ignores Reduce Motion, like the welcome collage: Aaron wants the smooth TSP Work highlight on every device.

- **2026-11-28 (night):** The welcome background animates fully even when a device has Reduce Motion on (Aaron's choice, so every performer sees the same thing).

- **2026-11-28 (night):** Soft user base: performers are identified by the name they type (same name = same person on any device), with suggestions from names already used; no passwords. Usage is reported per person. The welcome is never shown again by itself after it has been answered.

- **2026-11-28:** Built from Caroline Practice `904582e`. Shared backend with `wc_` prefix, R2 `whitechristmas/`, own control surface on ports 47730/47731. **Aaron: no sign-in at all for performers** ("just join and practice"); a shared performer login was dropped before it was created. Only Aaron signs in, for Ableton Sync.

## 12. Changelog

- **2026-12-01:** Update App Plan: header, §6 (seeking rules, fixed places, wide tables, downloads, dialogs, all-devices pass, swapped pickers, plain key pill), §7, §9 test patterns, §10 usage and errors; live checks: `main` = `gh-pages` = Mac clone, 6 migrations = repo, `wc-audio` v2 unchanged.

- **2026-11-30:** "Lyrics & chords" card at the bottom of Practice with Download lyrics / Download chords: one .txt each ("White Christmas 2K26 - Lyrics.txt" / "- Chords.txt"), every song in the running order (number, title, singer, key, BPM), every section as [Name], every line of the Lyrics / Chords track (`lyricsTextFile`, `lyricPlainText`: "[Key:] [C]" -> "Key: C" for key changes, markers dropped, "\" = new line, chord-only lines as "C   C   Dm"). Chord Charts (images) are not included. Buttons stack on phones.

- **2026-11-29 (evening):** Wide tables really scroll on phones now: the Ableton Sync `.sync-grid` column grew to fit the widest table (grid items default to min-width:auto), so the card was wider than the screen and `overflow-x: clip` cut it off. Grid is `minmax(0,1fr)`, cards/views `min-width:0; max-width:100%`, long sentences wrap. Tables scroll inside their card only when the screen is too narrow (verified at 390 px: card 370 px, table scrolls, name column pinned; at 1280 px no scrolling).

- **2026-11-29 (afternoon):** Real cause of the jump-before-play bug (Aaron's report: only when seeking before the first play; then the playhead flicks to 0 and back, audio plays from the start, and every later seek is ignored): iPhone Safari's player breaks for good if `currentTime` is set before it has ever played. Now the Mixdown player is never moved before its first `playing` (`pt.primed`); a first play from a later point starts muted, jumps on `playing`, then unmutes. Reproduced with a fake player that breaks the same way: old code real 2.9 s / shown 62.9 s and later seeks dead; new code real = shown and later seeks work.

- **2026-11-29:** Jump-before-play fixed for iPhone Safari: a jump made before the Mixdown had loaded could stay "seeking" forever (app showed the jump point, audio played from 0:00). Now the jump is made again on the `playing` event, a seek stuck for 2.5 s is retried, and for the first 8 s of play `mixVerify` compares the player with start point + time played (paused while buffering) and moves it if it is more than 1 s off (logged as `seek_fixed`). Tapping a chord-chart page now jumps there too. Reproduced and verified with a simulated stuck-seek player.

- **2026-11-29:** Key pill shows only the current key ("Key A"), no "(from G)" and no gold. Fixed places: top bar is a grid (logo | page buttons | fixed-width name button); playback bar top row is a grid of fixed cells (song with … | key | BPM | bar | modes) on both phone and desktop; empty pills keep their place; Mixdown/Multitrack buttons fixed width and the multitrack download shows as a fill inside the button instead of "Multitrack 45%"; transport buttons and times fixed width; loading/room messages float above the bar (no height change); mixer header message cut with … so Reset stays put. Tested by changing every text: nothing but the song name's own width changes.

- **2026-11-29:** Song pickers swapped (Aaron): the top song box opens the detailed running-order card (`songPicker`); the playback-bar song name holds the phone's native list (`#ss-select`, invisible over `#tp-song`, now a label). Gold focus ring only for keyboard focus.

- **2026-11-29:** Delete saved audio (and the admin delete / cancel-export confirms) use the app's own yes/no box (`ask()`) instead of `confirm()`, which looped on iPhone. Dialogs focus themselves (`dlgFocus`), so "Snow Is Falling" no longer gets a blue ring, and the current song is scrolled into view in the picker. Marys Boy Child shown as "Mary’s Boy Child" (names follow the .als locators). The 7 usage tables scroll inside `.tbl-wrap` (first column sticky on phones) and `html, body { overflow-x: clip }`, so the page stays phone-wide and the top bar fills it. Top bar 95% white so the dark lyrics box no longer darkens it when scrolled under.

- **2026-11-28 (night), all-devices pass:** Mixer On/Off/S buttons fill their column with no browser padding (Safari pushed "Off" off-centre). supabase-js 2.52.0 now served from `vendor/supabase.js` (UMD) instead of esm.sh, so no outside CDN is needed to open the app; CSP script-src is 'self' only. Song/audio lists give up after 8 s (25 s with nothing saved) and use the saved copy. iPhone ring/silent switch no longer mutes the multitrack (`navigator.audioSession.type='playback'`, silent looping clip on iOS < 16.4). `<dialog>` fallback for iOS < 15.4 (`showDlg`). `:has()` and color-mix fallbacks; lyrics font adds Segoe UI/Roboto for Windows/Android. One-time tip in Instagram/Facebook/WebView in-app browsers to open in Safari/Chrome. Tested in Chromium as Mac, iPhone, in-app browser and with the database unreachable; real Safari/Android/Windows still to be tried on devices.

- **2026-11-28 (night):** Seeking fixed (as TSP Work): the app keeps its own playhead (`pt.offset`) for the Mixdown too and re-applies it on play; a jump the player drops (file not loaded yet, Safari, part not downloaded) is held in `pt.want` and re-applied on loadedmetadata/canplay/seeked and every 0.5 s until the player is there (gives up after ~10 s). Before, clicking a lyric before playing, or scrubbing ahead of the download, moved the lyrics but not the audio.

- **2026-11-28 (night):** Lyric highlight glides between lines (current line 1.1x, others ease back, 0.55 s, as TSP Work) even with Reduce Motion on; before, iPhones with Reduce Motion snapped. Text size button has a drawn icon again (its "Aa" text had been hidden by the icon-centring rule).

- **2026-11-28 (night):** Running-order performers added to `wc_people` as name suggestions; Usage › By person lists only people who have opened the app, plus who hasn't yet.

- **2026-11-28 (night):** Welcome background ignores Reduce Motion (Aaron): full tile animations and parallax on every device.

- **2026-11-28 (night):** Welcome background keeps drifting on iPhones with Reduce Motion (slow, one speed, no tile animations); blur filter removed and phone layers made smaller.

- **2026-11-28 (night):** Transport and all icon buttons switched to TSP Work's SVG icons and pill buttons (play green while playing); fixes off-centre icons on iPad (text-symbol fonts).

- **2026-11-28 (night):** Rolling, animated welcome background built from the show; name field without AutoFill; name suggestions and per-person usage (`wc_people`, `wc_person_join`, `person_id`, `wc_usage_people`, By person report); identity kept in Cache Storage and no automatic sign-outs after updates. Tested headless (phone/desktop): columns loop at three speeds, suggestions and picking, person id on usage rows, identity restored after wiping localStorage.

- **2026-11-28 (night):** Chord-chart image tracks from the Lyrics folder (TSP Work's lyric images and sheet stage): reader, WhiteChristmasSync 1.1 scan/upload, wc-audio v2 image links, stage display, offline caching. Tested: bridge unit tests (scan, path escape, link/hash checks), headless stage on phone/desktop/full screen.

- **2026-11-28 (night):** Admin on the welcome card: name field greyed out; Sign in first, then the email and password appear.

- **2026-11-28 (night):** Welcome card: Other → Admin (requires sign in, on the card); Read set/Export hidden on iPhone/iPad; "backing tracks" removed from all wording.

- **2026-11-28 (night):** First-open welcome (logo → name + Musician/Singer/Other over a collage of the show), default lyrics track by role, Edit name in the account menu (Name this device removed), TSP-style new-version Update toast, three-fader mixer glyph.

- **2026-11-28 (evening):** Playback made to behave like TSP Work: no stop when switching Mixdown/Multitrack (Mixdown stands in while the multitrack loads, then hands over), instant switching once loaded, tracks join mid-song, silent-track and stalled-engine watchdogs, phone memory plan, TSP-style meters (dB scale, fixed colour fill). Tested headless: no silent moment during the switch, positions continuous, meters correct per level.

- **2026-11-28 (evening):** Lyrics box: no theme, drawn exactly as TSP Work's AbleSet look (count dots, chords above words, Key: line, section placement).

- **2026-11-28 (evening):** Running order for 1 Dec with performers; song selector instead of song cards; key markers read from all lyrics tracks and shown properly (badges, key-change chip, header line); light Christmas frosted-glass theme with the logo, icons and manifest.

- **2026-11-28:** Created.

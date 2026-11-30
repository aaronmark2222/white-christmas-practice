// White Christmas Practice — a practice player for the White Christmas 2K26 performers, cloned
// from Caroline Practice (commit 904582e), itself a cut-down clone of the TSP Work app.
// No sign-in for performers: open the link, pick a song, play the Mixdown or a multitrack (on/solo/volume per track)
// with AbleSet-style lyrics in time, and practise together in a "room" where one device
// plays and the others follow. The admin (Aaron) has an Ableton Sync page that reads the
// .als (songs from locators, +LYRICS tracks, SECTIONS) and uploads the exported audio to R2.
// supabase-js 2.52.0 is kept in the site (vendor/supabase.js, loaded by index.html) rather than fetched
// from a CDN: one less outside site that could leave a performer with a blank page.
const { createClient } = window.supabase;
import { parseAlsFile } from './als.js?v=20261130-01';

const SUPABASE_URL = 'https://hzvfrvjuqvmkeqbrgmqu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_bXd0ymwEnYNqQCq1EwH2AA_0HajJecU';
// Own storage key: this app shares an origin (aaronmark2222.github.io) with TSP Work,
// so its sign-in must not overwrite or be overwritten by the band app's.
const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'wc-auth-v1', persistSession: true, autoRefreshToken: true } });
const USERNAME_DOMAIN = 'example.com';
const PHONE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const mb = (b) => `${(b / 1048576).toFixed(b > 10485760 ? 0 : 1)} MB`;
const sget = (k, d) => { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const sset = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

function toast(msg, ms = 3200) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, ms);
}

// Running order for 1 December 2026 (Aaron, 28 Nov). `slug` links an item to a song in the set;
// items without one (a cappella, guitar solo) have no audio in the app: listed, not playable.
// Song names follow the .als locators; `title` only adds what a locator can't hold (the apostrophe
// in "Mary’s Boy Child", whose locator is MARYS BOY CHILD).
const SHOW = [
  { slug: 'snow-is-falling', who: 'Sherwin Maben' },
  { slug: 'bethlehemachya-sheraanth', who: 'Ethan Tauro' },
  { slug: 'white-christmas', who: 'Carl Joy' },
  { slug: 'ah-ha-enchi', who: 'Beulah Newton' },
  { slug: 'gloria', who: 'Adolf Jayathilak & Joshal Sweeda Dsouza' },
  { slug: 'marys-boy-child', title: 'Mary’s Boy Child', who: 'Sherwin Maben' },
  { slug: 'oh-holy-night', who: 'Carl Joy' },
  { slug: 'silent-night', who: 'Beulah Newton' },
  { slug: null, title: 'Balmatta Acapella', who: 'a cappella · no audio' },
  { slug: 'mary-did-you-know', who: 'Beulah Newton' },
  { slug: null, title: 'Guitar Solo', who: 'no audio' },
  { slug: 'helu-dootha-sainya', who: 'Sydney Sanjeevana' },
  { slug: 'feliz-navidad', who: 'Carl Joy & Beulah Newton' },
  { slug: 'phoolon-se-pyaara', who: 'Adolf Jayathilak' },
  { slug: 'yellide-christmas', who: 'Malvika Balmi Beulah & John Newton' },
  { slug: 'end-of-the-beginning', who: 'Darren Newton' },
  { slug: 'jingle-bells', who: 'Beulah Newton' },
];
// Puts the songs in show order and adds .title (shown everywhere on Practice), .who and .no (show number).
// .name stays the set's locator name (the exporter and the upload matcher rely on it).
function applyShow(songs) {
  const at = (slug) => SHOW.findIndex((x) => x.slug === slug);
  for (const s of songs) {
    const i = at(s.slug), x = SHOW[i];
    s.title = x?.title || s.name; s.who = x?.who || ''; s.no = i >= 0 ? i + 1 : null;
  }
  return songs.sort((a, b) => (a.no ?? 999) - (b.no ?? 999) || a.position - b.position);
}
const songTitle = (s) => s?.title || s?.name || '';

const state = {
  user: null, member: null, songs: [], elements: [], audio: {}, setMeta: {},
  song: null, view: 'practice',
};

// ------------------------------------------------------------------ auth
// Focus the box itself, not its first button (that gave "Snow Is Falling" a blue ring), and bring
// the chosen song into view in the running-order picker.
function dlgFocus(d) {
  d.tabIndex = -1;
  try { d.focus({ preventScroll: true }); } catch { /* old browsers */ }
  d.querySelector('.list-btn.active')?.scrollIntoView({ block: 'center' });
}
function showDlg(d) { if (typeof d.showModal === 'function') { try { d.showModal(); dlgFocus(d); return; } catch { /* fall through */ } } if (typeof d.close !== 'function') d.close = () => { d.removeAttribute('open'); d.classList.remove('dlg-fallback'); }; d.setAttribute('open', ''); d.classList.add('dlg-fallback'); }
// Opened inside Instagram / Facebook / another app's built-in browser: those can forget the name
// and saved songs, so suggest Safari or Chrome once (a tip, never a block).
function inAppNote() {
  const ua = navigator.userAgent;
  if (!/FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|; wv\)/i.test(ua) || lget('wc-inapp-told', false)) return;
  const el = document.createElement('div'); el.className = 'inapp-note';
  el.innerHTML = `<span>For the smoothest practice, open this page in ${IOS ? 'Safari' : 'Chrome'}: tap the <b>⋯</b> menu, then <b>Open in ${IOS ? 'Safari' : 'browser'}</b>.</span><button type="button">OK</button>`;
  el.querySelector('button').onclick = () => { lset('wc-inapp-told', true); el.remove(); };
  document.body.appendChild(el);
}
async function boot() {
  wireStatic();
  inAppNote();
  // Who's on this device lives in localStorage, with a copy in Cache Storage so it survives
  // updates (and most clean-ups); the welcome shows only when neither has it.
  if (!lget('wc-device-name', '') || !lget('wc-device-role', '')) await identityRestore();
  if (!lget('wc-device-name', '') || !lget('wc-device-role', '')) showWelcome();
  else { identityBackup(); peopleLoad(); if (lget('wc-device-role', '') !== 'admin' && !me()?.id) personJoin(deviceName(), deviceRole()); }
  let data = {}, error = null;
  try { ({ data, error } = await db.auth.getSession()); } catch (e) { error = e; }
  // Performers never sign in (Aaron, 28 Nov 2026): the app opens straight into Practice.
  // Only the admin signs in (account menu › Admin sign in) to reach Ableton Sync.
  if (data?.session) await enter(data.session.user);
  else {
    // An admin device whose sign-in has ended keeps its name and carries on as a performer; it is
    // never sent back to the welcome by itself (Aaron, 28 Nov: no sign-outs after updates).
    await enterGuest();
    if (lget('wc-device-role', '') === 'admin' && !error && navigator.onLine) toast('Your admin sign-in has ended. Edit name › Admin to sign in again.', 6000);
  }
  db.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && state.user && !state.user.guest) location.reload(); });
}

const GUEST = { user_id: null, name: 'Performer', role: 'performer' };

// ---- welcome: the first time a device opens the app (or after its site data is cleared) it asks,
// politely, who is practising and as what. Musician -> Chords track first, Singer/Other -> Lyrics.
// The answer stays on the device (localStorage) and names it everywhere; "Edit name" changes it.
// "Admin" (Aaron, 28 Nov) asks for the admin email and password on the same card; it is how
// Aaron signs in on any device (Read set and Export stay on his MacBook, where Live runs).
const ROLE_TRACK = { musician: 'chords', singer: 'lyrics', admin: 'lyrics', other: 'lyrics' };
const deviceRole = () => lget('wc-device-role', '') || 'other';
const deviceName = () => lget('wc-device-name', '');
function showWelcome(edit = false) {
  const w = $('#welcome');
  w.hidden = false; w.classList.toggle('edit', edit);
  $('#boot').hidden = true;
  buildWelcomeCollage();
  $('#wel-who').value = deviceName();
  w.dataset.person = me()?.id || '';
  $('#wel-suggest').hidden = true;
  peopleLoad();
  w.dataset.role = lget('wc-device-role', '');
  $$('.wel-role', w).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.role === w.dataset.role)));
  welAdminFields();
  $('#wel-title').textContent = edit ? 'Your name on this device' : 'Welcome to White Christmas 2K26';
  $('#wel-sub').textContent = edit ? 'Change your name or how you practise. Musicians see the chords first, singers the lyrics.'
    : 'Your practice space for the 1 December show — every song, with its lyrics, chords and audio. Before we begin, may we know who’s practising on this device?';
  $('#wel-go').textContent = edit ? 'Save' : 'Start practising';
  $('#wel-cancel').hidden = !edit;
  $('#wel-msg').textContent = '';
  w.classList.remove('ready', 'leaving');
  // the logo first, then it rises and the card fades in
  requestAnimationFrame(() => setTimeout(() => { w.classList.add('ready'); setTimeout(() => $('#wel-who').focus({ preventScroll: true }), 650); }, edit ? 0 : 1300));
}
// ---- the welcome's background: a slow "roll credits" of the app, made from the real show.
// Short excerpts from the set (a few lines and chords per song) so performers recognise their own
// songs; every tile is animated in CSS (lyrics moving line to line, chords on the beat, meters,
// the song selector flicking through the running order...). Columns drift upwards at different
// speeds; each holds its tiles twice and moves by exactly one copy, so the loop never jumps.
const WEL_SHOW = {
  'snow-is-falling': { key: 'G', bpm: 102, sec: ['Song - Keys Only', '#1AFF2F'], lines: ['Snow is falling all around me', 'Children playing, having fun', "It's the season, love and understanding", 'Merry Christmas, everyone', 'Time for parties and celebrations'], chords: ['G-B/F#', 'Em-C', 'G-C', 'G-D'] },
  'marys-boy-child': { key: 'C', bpm: 120, sec: ['Song', '#10A4EE'], lines: ['Long time ago in Bethlehem', 'So the Holy Bible say', "Mary's boy child, Jesus Christ", 'Was born on Christmas day', 'Then see a bright new shining star'], chords: ['C', 'F', 'C-G', 'C'] },
  'oh-holy-night': { key: 'C', bpm: 87, sec: ['Chorus', '#1AFF2F'], lines: ['It is the night of the dear Saviour’s birth', 'Long lay the world in sin and error, pining', 'A thrill of hope, the weary world rejoices', 'For yonder breaks a new and glorious morn', 'Fall on your knees'], chords: ['C', 'G', 'C', 'C-G'] },
  'silent-night': { key: 'F', bpm: 98, sec: ['Song', '#10A4EE'], lines: ['Silent night, holy night', 'All is calm, all is bright', 'Round yon Virgin, Mother and Child', 'Holy Infant, so tender and mild', 'Sleep in heavenly peace'], chords: ['F', 'C', 'F', 'F'] },
  'mary-did-you-know': { key: 'Gm', bpm: 98, sec: ['Song', '#10A4EE'], lines: ['Mary, did you know', 'Did you know', 'And this child that you’ve delivered', 'Will soon deliver you?', 'Mary, did you know'], chords: ['Gm', 'F', 'Eb', 'Dsus4-D'] },
  'white-christmas': { key: 'C', bpm: 130, sec: ['Acapella', '#D4FDE1'], lines: ['I’m dreaming of a white Christmas', 'Just like the ones I used to know', 'Where the treetops glisten', 'And children listen', 'To hear sleigh bells in the snow'], chords: ['C', 'Dm', 'G', 'C'] },
  'phoolon-se-pyaara': { key: 'C#', bpm: 63, sec: ['Song', '#10A4EE'], lines: ['Phoolon se nyaara hai tu', 'Kitna dulaara hai tu', 'Woh goshala dhanya hai', 'Janma hai jismein tu', 'Phoolon se nyaara hai tu'], chords: ['C#-G#', 'F#', 'C#-Fm', 'F#'] },
  'bethlehemachya-sheraanth': { key: 'B', bpm: 112, sec: ['Song', '#10A4EE'], lines: ['Bethlemachya Sheranth,', 'Gorvancha thya Gotyanth,', 'Sodvandhar Zeju jalmalo', 'Anjani Gayan kele', 'Govli evn Sorpodle'], chords: ['G#m', 'A', 'F#', 'B'] },
  'end-of-the-beginning': { key: 'Dm', bpm: 85, sec: ['Chorus', '#1AFF2F'], lines: ['Just wishing that I could get out', 'And asked me what it was about', '“A history, a mystery in one”', 'From Matthew, Mark, Luke, and John', 'He was born of a virgin one holy night'], chords: ['Dm-C', 'Bb-D', 'Gm-E', 'A'] },
  'helu-dootha-sainya': { key: 'E', bpm: 125, sec: ['Song', '#10A4EE'], lines: ['ಹೇಳು ದೂತ ಸೈನ್ಯವೇ', 'ನಮಗಿರುವ ಸಂದೇಶವೇನು?', 'ಹೇಳು ಸ್ವರ್ಗೀಯ ಸೈನ್ಯವೇ', 'ನಮಗಿರುವ ಸಮಾಚಾರವೇನು?', 'ಹೇಳು ದೂತ ಸೈನ್ಯವೇ'], chords: ['E', 'F#m', 'G#m', 'Amaj7'] },
  'feliz-navidad': { key: 'A', bpm: 120, sec: ['Song', '#10A4EE'], lines: ['Feliz Navidad', 'Feliz Navidad', 'Próspero año y felicidad', 'Feliz Navidad', 'Próspero año y felicidad'], chords: ['A', 'E', 'F#m', 'D-E'] },
  'gloria': { key: 'E', bpm: 112, sec: ['Song', '#10A4EE'], lines: ['Gloriya... naman Jesu balka rayak', 'Yeya yeya sagli vosuya', 'Bethlehemachi vaat dharuya', 'Sovsaraso Raai zalmala munon', 'Sarvank kalith koruya'], chords: ['E', 'A', 'B', 'E'] },
};
const WEL_TRACKS = [['Vocals', '#FF94A6'], ['Drums', '#F7F47C'], ['Bass', '#5CFFE8'], ['Others', '#87FF67'], ['Clicks', '#FF94A6'], ['Prompts', '#E2675A']];
function welTitle(slug) { const x = SHOW.find((y) => y.slug === slug); return x?.title || titleOf(slug); }
function titleOf(slug) { return slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '); }
function welNo(slug) { return SHOW.findIndex((y) => y.slug === slug) + 1; }
function welWho(slug) { return SHOW.find((y) => y.slug === slug)?.who || ''; }
function welTiles() {
  const songs = Object.keys(WEL_SHOW);
  const e = esc, out = [];
  const lyrics = (slug) => {
    const d = WEL_SHOW[slug], ly = 9 + (welNo(slug) % 5);
    const lines = [...d.lines, d.lines[0], ...d.lines.slice(0, 3)];
    return `<div class="wc-tile wc-dark"><div class="wc-ly-title">${e(welTitle(slug))}</div><div class="wc-ly-key">Key:&nbsp; <b>${e(d.key)}</b></div><div class="wc-sec" style="--c:${d.sec[1]}">${e(d.sec[0])}</div>
      <div class="wc-lywin"><div class="wc-lylist" style="--ly:${ly}s">${lines.map((l, k) => `<div style="--i:${(k % 6) + 1}">${e(l)}</div>`).join('')}</div></div></div>`;
  };
  const chords = (slug) => {
    const d = WEL_SHOW[slug], beat = (4 * 60 / d.bpm).toFixed(2);
    return `<div class="wc-tile wc-dark"><div class="wc-label">Chords · ${e(welTitle(slug))}</div><div class="wc-sec" style="--c:${d.sec[1]}">${e(d.sec[0])}</div>
      <div class="wc-chords" style="--beat:${beat}s">${d.chords.map((c, i) => `<span style="--i:${i}">${e(c)}</span>`).join('')}</div>
      <div class="wc-dots">${Array.from({ length: 8 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div></div>`;
  };
  const pick = (slug) => `<div class="wc-pick"><span class="wc-num">${welNo(slug)}</span><span><b>${e(welTitle(slug))}</b><small>${e(welWho(slug))} · Key ${e(WEL_SHOW[slug].key)} · ${WEL_SHOW[slug].bpm} BPM</small></span></div>`;
  const sel = (k) => `<div class="wc-tile wc-glass"><div class="wc-label">Song selector</div><div class="wc-sel" style="--sel:${11 + k}s">${[0, 1, 2].map((i) => pick(songs[(k * 3 + i) % songs.length]).replace('class="wc-pick"', `class="wc-pick" style="--i:${i}"`)).join('')}</div></div>`;
  const order = (k) => {
    const items = SHOW.slice(k, k + 6);
    return `<div class="wc-tile wc-glass"><div class="wc-label">Running order · 1 December</div><div class="wc-order">${items.map((x, i) => `<div><span>${k + i + 1}</span>${e(x.title || titleOf(x.slug))}<small>${e(x.who.split(' & ')[0])}</small></div>`).join('')}</div></div>`;
  };
  const mixer = (k) => `<div class="wc-tile wc-glass"><div class="wc-label">Multitrack mixer</div><div class="wc-mix">${WEL_TRACKS.map(([n, c], i) => `<div><i style="background:${c}"></i>${n}<b style="--m:${(0.7 + ((i * 7 + k * 3) % 9) / 12).toFixed(2)}s"></b></div>`).join('')}</div></div>`;
  const wave = (k) => {
    const [n, c] = WEL_TRACKS[k % 4];
    return `<div class="wc-tile wc-dark"><div class="wc-label">Multitrack · ${n}</div><div class="wc-wave" style="--c:${c};--w:${(0.8 + (k % 3) * 0.25).toFixed(2)}s">${Array.from({ length: 26 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div></div>`;
  };
  const transport = (slug) => {
    const d = WEL_SHOW[slug];
    return `<div class="wc-tile wc-glass"><div class="wc-label">${e(welTitle(slug))}</div><div class="wc-chips"><span class="wc-keyswap"><span>Key ${e(d.key)}</span><span>Key ${e(slug === 'snow-is-falling' ? 'A (from G)' : d.key)}</span></span><span>${d.bpm} BPM</span><span>Bar <span class="wc-beats">${[0, 1, 2, 3].map((i) => `<i style="--i:${i}"></i>`).join('')}</span></span></div>
      <div class="wc-transport"><i>${ICONS.prev}</i><i>${ICONS.start}</i><i class="play">${ICONS.pause}</i><i>${ICONS.stop}</i><i>${ICONS.next}</i><span class="wc-seek"><b></b></span></div></div>`;
  };
  const chart = (slug) => {
    const c = WEL_SHOW[slug].chords;
    return `<div class="wc-tile wc-glass"><div class="wc-label">Chord chart</div><div class="wc-page"><h4>${e(welTitle(slug).toUpperCase())}</h4><em>${e(WEL_SHOW[slug].sec[0])}</em>${[0, 1, 2, 3].map((r) => `<div>| ${c.map((x, i) => c[(i + r) % c.length]).join('  | ')} |</div>`).join('')}</div></div>`;
  };
  const room = (k) => {
    const who = SHOW.filter((x) => x.slug).map((x) => x.who.split(' ')[0]).filter((v, i, a) => a.indexOf(v) === i).slice(k, k + 4);
    const cols = ['#c9973b', '#2f74c8', '#1c6b46', '#b3263a'];
    return `<div class="wc-tile wc-glass"><div class="wc-label">Group practice</div><div class="wc-room"><code>${['4F2K', 'N7QX', 'B3HZ'][k % 3]}</code><span class="wc-av">${who.map((n, i) => `<i style="--i:${i};background:${cols[i]}">${e(n[0])}</i>`).join('')}</span></div><div class="wc-sync">● synced ±${8 + k * 3} ms · ${who.length} devices</div></div>`;
  };
  songs.forEach((slug, i) => {
    out.push(lyrics(slug));
    if (i % 2 === 0) out.push(chords(songs[(i + 3) % songs.length]));
    if (i % 3 === 0) out.push(mixer(i), sel(i));
    if (i % 3 === 1) out.push(transport(slug), wave(i));
    if (i % 4 === 2) out.push(order(i % 11), chart(slug));
    if (i % 5 === 3) out.push(room(i % 3));
  });
  return out;
}
function buildWelcomeCollage() {
  const box = $('#wel-collage'); if (!box) return;
  const tiles = welTiles();
  const wide = innerWidth;
  const n = wide < 640 ? 4 : wide < 1100 ? 6 : 8;
  const depths = ['far', '', 'near', '', 'far', 'near', '', 'far'];
  const speeds = { far: 12, '': 18, near: 25 };   // px per second: nearer columns move faster (parallax)
  box.innerHTML = Array.from({ length: n }, (_, c) => `<div class="wc-col ${depths[c % depths.length]}"></div>`).join('');
  // just over a screen of tiles per copy (smaller layers on phones, so iOS keeps them animating)
  const need = innerHeight * (wide < 640 ? 1.15 : 1.35);
  $$('.wc-col', box).forEach((col, c) => {
    let html = '', k = c * 3;
    col.innerHTML = '';
    // fill one copy taller than the screen, then add the same copy again for a seamless loop
    for (let guard = 0; guard < 24 && col.scrollHeight < need; guard++) { html += tiles[(k++) % tiles.length]; col.innerHTML = html; }
    const copy = col.scrollHeight + 22;
    col.innerHTML = html + html;
    const depth = depths[c % depths.length];
    const dur = copy / speeds[depth];
    col.style.setProperty('--dur', `${dur.toFixed(1)}s`);
    col.style.setProperty('--delay', `${(-Math.random() * dur).toFixed(1)}s`);
  });
}

function hideWelcome() {
  const w = $('#welcome');
  w.classList.add('leaving');
  setTimeout(() => { w.hidden = true; w.classList.remove('leaving', 'ready'); $('#wel-collage').innerHTML = ''; }, 450);
}
const isAdmin = () => state.member?.role === 'admin';

// ---- soft user base (Aaron, 28 Nov): the welcome name joins a person in wc_people (same name =
// same person, on any device), so practice counts per person across devices. While typing, the
// names already in use are suggested; picking one is "that's me".
const me = () => lget('wc-person', null);
const personId = () => (lget('wc-device-role', '') === 'admin' ? null : me()?.id || null);
const people = { list: lget('wc-people-cache', []), loading: null };
function peopleLoad() {
  if (people.loading || navigator.onLine === false) return people.loading;
  people.loading = db.from('wc_people').select('id,name,role').order('name').then(({ data, error }) => {
    if (!error && Array.isArray(data)) { people.list = data; lset('wc-people-cache', data); }
  }).catch(() => {}).finally(() => { setTimeout(() => { people.loading = null; }, 30000); });
  return people.loading;
}
async function personJoin(name, role) {
  if (!name || role === 'admin' || navigator.onLine === false) return null;
  try {
    const { data, error } = await db.rpc('wc_person_join', { p_name: name, p_role: role, p_device: ana.deviceId });
    if (error) throw error;
    const p = Array.isArray(data) ? data[0] : data;
    if (!p?.id) return null;
    lset('wc-person', { id: p.id, name: p.name, role: p.role });
    if (p.name !== deviceName()) { lset('wc-device-name', p.name); renderAccountName(); }
    identityBackup();
    if (ana.session && ana.session.person_id !== p.id) { ana.session.person_id = p.id; anaHeartbeat(); }
    if (!people.list.some((x) => x.id === p.id)) { people.list.push({ id: p.id, name: p.name, role: p.role }); lset('wc-people-cache', people.list); }
    return p;
  } catch (e) { console.warn('person', e); return null; }
}
const IDENTITY_CACHE = 'wc-identity-v1', IDENTITY_KEY = 'https://wc-offline.local/identity';
function identityBackup() {
  try {
    const body = JSON.stringify({ name: deviceName(), role: lget('wc-device-role', ''), person: me(), device: ana.deviceId });
    caches.open(IDENTITY_CACHE).then((c) => c.put(IDENTITY_KEY, new Response(body, { headers: { 'Content-Type': 'application/json' } }))).catch(() => {});
  } catch { /* no cache storage */ }
}
async function identityRestore() {
  try {
    const hit = await (await caches.open(IDENTITY_CACHE)).match(IDENTITY_KEY);
    const v = hit ? await hit.json() : null;
    if (!v?.name || !v?.role) return;
    lset('wc-device-name', v.name); lset('wc-device-role', v.role);
    if (v.person?.id) lset('wc-person', v.person);
    if (v.device && !lget('wc-device-id', null)) { lset('wc-device-id', v.device); ana.deviceId = v.device; }
  } catch { /* nothing saved */ }
}
// suggestions under the name field
const normName = (x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
function suggestRender() {
  const input = $('#wel-who'), ul = $('#wel-suggest');
  const q = normName(input.value);
  const w = $('#welcome');
  if (w.dataset.role === 'admin' || q.length < 1) { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
  const hits = people.list.filter((p) => p.role !== 'admin')
    .map((p) => { const n = normName(p.name); const at = n.startsWith(q) ? 0 : n.split(' ').some((part) => part.startsWith(q)) ? 1 : n.includes(q) ? 2 : -1; return { p, at }; })
    .filter((x) => x.at >= 0 && !(w.dataset.person === x.p.id && normName(x.p.name) === q))
    .sort((a, b) => a.at - b.at || a.p.name.localeCompare(b.p.name)).slice(0, 6);
  if (!hits.length) { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
  const mark = (name) => { const i = normName(name).indexOf(q); return i < 0 ? esc(name) : `${esc(name.slice(0, i))}<b>${esc(name.slice(i, i + q.length))}</b>${esc(name.slice(i + q.length))}`; };
  ul.innerHTML = hits.map(({ p }, i) => `<li role="option" id="wel-sg-${i}" data-id="${esc(p.id)}" aria-selected="false"><span>${mark(p.name)}</span><small>${p.role === 'musician' ? 'Musician' : p.role === 'singer' ? 'Singer' : ''}</small></li>`).join('');
  ul.hidden = false; input.setAttribute('aria-expanded', 'true');
}
function suggestPick(id) {
  const p = people.list.find((x) => x.id === id); if (!p) return;
  const w = $('#welcome');
  $('#wel-who').value = p.name; w.dataset.person = p.id;
  if (ROLE_TRACK[p.role] && p.role !== 'admin' && p.role !== 'other') {
    w.dataset.role = p.role;
    $$('#welcome .wel-role').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.role === p.role)));
    welAdminFields();
  }
  $('#wel-suggest').hidden = true; $('#wel-who').setAttribute('aria-expanded', 'false');
  $('#wel-msg').textContent = '';
}
// The email/password fields show while Admin is chosen (and this device isn't signed in as admin yet).
// Admin chosen: the name field greys out (the admin's name comes from the account) and the
// button says Sign in; pressing it asks for the email and password.
function welAdminFields(reveal = false) {
  const admin = $('#welcome').dataset.role === 'admin';
  const signing = admin && !isAdmin();
  const nameEl = $('#wel-who');
  nameEl.disabled = admin;
  nameEl.placeholder = admin ? 'Not needed for Admin' : 'e.g. Beulah';
  nameEl.closest('form').classList.toggle('wel-admin-mode', admin);
  if (!reveal) $('#wel-admin').hidden = true;
  if (reveal && signing) { $('#wel-admin').hidden = false; setTimeout(() => $('#wel-email').focus(), 50); }
  $('#wel-go').textContent = signing ? 'Sign in' : $('#welcome').classList.contains('edit') ? 'Save' : 'Start practising';
}
async function saveWelcome(e) {
  e.preventDefault();
  let name = $('#wel-who').value.replace(/\s+/g, ' ').trim().slice(0, 40);
  const role = $('#welcome').dataset.role;
  if (role === 'admin' && !isAdmin() && $('#wel-admin').hidden) { welAdminFields(true); $('#wel-msg').textContent = ''; return; }
  if (role === 'admin') name = isAdmin() ? state.member.name : (name || 'Admin');
  if (role !== 'admin' && name.length < 2) { $('#wel-msg').textContent = 'Please tell us your name.'; $('#wel-who').focus(); return; }
  if (!ROLE_TRACK[role]) { $('#wel-msg').textContent = 'Please choose Musician, Singer or Admin.'; return; }
  if (role === 'admin' && !isAdmin()) {
    const email = $('#wel-email').value.trim(), password = $('#wel-pass').value;
    if (!email || !password) { $('#wel-msg').textContent = 'Admin needs your email and password.'; return; }
    $('#wel-msg').textContent = 'Signing in…'; $('#wel-go').disabled = true;
    try {
      const { data, error } = await db.auth.signInWithPassword({ email: email.includes('@') ? email : `${email.toLowerCase()}@${USERNAME_DOMAIN}`, password });
      if (error) throw new Error(/invalid/i.test(error.message) ? 'That email or password is not right.' : error.message);
      const { data: m } = await db.from('wc_users').select('role,name').eq('user_id', data.user.id).maybeSingle();
      if (m?.role !== 'admin') { await db.auth.signOut({ scope: 'local' }); throw new Error('This account is not the admin of this app.'); }
      name = m.name || name;
    } catch (err) { $('#wel-msg').textContent = err.message; $('#wel-go').disabled = false; return; }
    $('#wel-pass').value = '';
    lset('wc-device-name', name); lset('wc-device-role', 'admin');
    identityBackup();
    anaEvent('signin', { username: 'email' }); anaHeartbeat('noflush'); await aqFlush();
    location.reload();   // start again as the admin
    return;
  }
  if (role !== 'admin' && isAdmin()) { lset('wc-device-name', name); lset('wc-device-role', role); await signOut(); return; }
  const roleChanged = role !== lget('wc-device-role', '');
  if (normName(name) !== normName(me()?.name)) lset('wc-person', null);   // a different person
  lset('wc-device-name', name); lset('wc-device-role', role);
  identityBackup();
  personJoin(name, role);   // in the background; retried at the next open if offline
  if (roleChanged) { sset('wc-ly-track', null); if (state.song) renderLyrics(); }
  if (ana.session) { const d = deviceInfo(); ana.session.device = d.device; ana.session.info = d.info; anaHeartbeat(); }
  renderAccountName();
  const edit = $('#welcome').classList.contains('edit');
  hideWelcome();
  if (!edit) toast(`Welcome, ${name.split(' ')[0]}! Merry Christmas 🎄`);
}
function renderAccountName() {
  const el = $('#acct-name'); if (!el) return;
  el.textContent = state.member?.role === 'admin' ? state.member.name : (deviceName() || 'Performer');
}
async function enterGuest() {
  state.user = { id: null, guest: true };
  await enterAs(GUEST);
}

function showSignin(msg = '') {
  $('#boot').hidden = true; $('#signin').hidden = false;
  $('#si-msg').textContent = msg;
  setTimeout(() => $('#si-user').focus(), 50);
}
function hideSignin() { $('#signin').hidden = true; }

async function signIn(e) {
  e.preventDefault();
  const u = $('#si-user').value.trim(), p = $('#si-pass').value;
  const email = u.includes('@') ? u : `${u.toLowerCase()}@${USERNAME_DOMAIN}`;
  $('#si-msg').textContent = 'Signing in…';
  const { data, error } = await db.auth.signInWithPassword({ email, password: p });
  if (error) { $('#si-msg').textContent = /invalid/i.test(error.message) ? 'That username or password is not right.' : error.message; return; }
  $('#si-pass').value = '';
  anaEvent('signin', { username: u.includes('@') ? 'email' : u.toLowerCase() });
  anaHeartbeat('noflush'); await aqFlush();
  location.reload();   // start again as the admin (clean state, own analytics session)
}

async function enter(user) {
  if (state.user?.id === user.id) return;
  let { data: member, error } = await db.from('wc_users').select('user_id,name,role').eq('user_id', user.id).maybeSingle();
  // No connection: open from what this device saved last time.
  const cached = dataCacheGet();
  if (error && cached?.member?.user_id === user.id) { member = cached.member; error = null; state.offline = true; }
  if (error || member?.role !== 'admin') {
    // not the admin (or the server is unreachable): carry on as a performer
    if (!error) await db.auth.signOut({ scope: 'local' });
    return enterGuest();
  }
  state.user = user;
  await enterAs(member);
}

async function enterAs(member) {
  state.member = member;
  renderAccountName();
  $$('.admin-only').forEach((b) => { b.hidden = member.role !== 'admin'; });
  $('#signin').hidden = true; $('#boot').hidden = true; $('#app').hidden = false;
  $('#acct-pass').hidden = $('#acct-out').hidden = member.role !== 'admin';
  dataCachePut({ member });
  anaSessionStart();
  anaEvent(state.offline ? 'open_offline' : 'open', { role: member.role });
  await loadData();
  renderOfflineBanner();
  setView(member.role === 'admin' && lget('wc-view', 'practice') === 'sync' ? 'sync' : 'practice');
  const last = lget('wc-song', null);
  const first = state.songs.find((s) => s.slug === last) || state.songs[0];
  if (first) selectSong(first.slug, { quiet: true });
  roomRejoin();
}

async function signOut() {
  anaEvent('signout'); anaPlayClose(); anaHeartbeat('noflush'); await aqFlush();
  await roomLeave();
  enginePause();
  if (lget('wc-device-role', '') === 'admin') { lset('wc-device-role', ''); identityBackup(); }   // asks again who's practising
  await db.auth.signOut({ scope: 'local' });
  location.reload();
}

// ------------------------------------------------------------------ data
// Last loaded data is kept on the device so the app opens with no connection.
const DATA_CACHE = 'wc-data-cache-v1';
function dataCacheGet() { return lget(DATA_CACHE, null); }
function dataCachePut(patch) { lset(DATA_CACHE, { ...(dataCacheGet() || {}), ...patch, savedAt: new Date().toISOString() }); }

// A weak connection can hang instead of failing: give up after a while and use the saved copy.
function withTimeout(p, ms, what) { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what} timed out`)), ms); })]).finally(() => clearTimeout(t)); }
async function loadData() {
  let songs, meta;
  try {
    [songs, meta] = await withTimeout(Promise.all([
      db.from('wc_songs').select('*').eq('hidden', false).order('position'),
      db.from('wc_meta').select('key,value'),
    ]), dataCacheGet()?.songs?.length ? 8000 : 25000, 'song list');
    if (songs.error || meta.error) throw songs.error || meta.error;
    state.songs = songs.data || [];
    state.setMeta = (meta.data || []).find((m) => m.key === 'set')?.value || {};
    state.offline = false;
    dataCachePut({ songs: state.songs, setMeta: state.setMeta });
  } catch (e) {
    const c = dataCacheGet() || {};
    state.songs = c.songs || []; state.setMeta = c.setMeta || {}; state.offline = true;
    console.warn('offline: using saved data', e);
  }
  applyShow(state.songs);
  state.elements = state.setMeta.elements || [];
  await refreshAudioList();
  renderSongChips();
}

async function fn(body) {
  const { data, error } = await db.functions.invoke('wc-audio', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep */ }
    throw new Error(msg);
  }
  if (!data?.ok) throw new Error(data?.error || 'request failed');
  return data;
}

async function refreshAudioList() {
  try { state.audio = (await withTimeout(fn({ action: 'list' }), dataCacheGet()?.audio ? 8000 : 25000, 'audio list')).songs || {}; state.audioLive = true; dataCachePut({ audio: state.audio }); }
  catch (e) { state.audio = dataCacheGet()?.audio || {}; state.audioLive = false; console.warn('audio list', e); }
  renderOfflinePanel();
}

const elementBySlug = (slug) => state.elements.find((e) => e.slug === slug)
  || { slug, name: slug, label: slug.replace(/-/g, ' '), kind: 'other', color: null };

// ------------------------------------------------------------------ views
function setView(v) {
  if (v === 'sync' && state.member?.role !== 'admin') v = 'practice';
  state.view = v; lset('wc-view', v);
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === v));
  $('#view-practice').hidden = v !== 'practice';
  $('#view-sync').hidden = v !== 'sync';
  document.body.classList.toggle('view-sync', v === 'sync');
  if (v === 'sync') renderSync();
}

// Song selector (Aaron, 28 Nov: a selector, not cards): a native <select> laid over a glass button,
// so phones get their own picker wheel; items in show order, numbered, with who sings.
const hasAudio = (s) => !!(Object.keys(state.audio[s.slug] || {}).length || Object.keys(offline.manifest[s.slug] || {}).length);
function showItems() {
  const bySlug = new Map(state.songs.map((s) => [s.slug, s]));
  const items = SHOW.map((x, i) => ({ no: i + 1, song: x.slug ? bySlug.get(x.slug) || null : null, title: x.title || bySlug.get(x.slug)?.name || x.slug, who: x.who }));
  // songs in the set that are not in the running order go at the end
  for (const s of state.songs) if (!s.no) items.push({ no: null, song: s, title: s.name, who: '' });
  return items;
}
function songMeta(s) {
  return [s.song_key ? `Key ${s.song_key}` : '', s.bpm ? `${s.bpm} BPM` : '', fmt(s.duration_seconds), hasAudio(s) ? '' : 'no audio yet'].filter(Boolean).join(' · ');
}
// ---- Download lyrics / chords (Aaron, 30 Nov): every song in the running order, every section,
// every line, as plain text. Lines are cleaned the way the app shows them ("[Key:] [C]" -> "Key: C";
// colour, [full]/[scroll]/[img:]/[top]/[progress] markers dropped; "\" = new line; **bold** marks off).
function lyricPlainText(text) {
  let raw = lyricLineMeta(text).text;
  raw = raw.replace(/\[\s*(?:top(?:\s*[+-]\s*\d+)?|progress)\s*\]/gi, '').replace(/\*\*|\*/g, '');
  const out = [];
  for (let part of raw.split('\\')) {
    part = part.replace(/^\s*\[Key:\]\s*\[([^\]]+)\]/i, 'Key: $1').replace(/\s+/g, ' ').trim();
    if (!part) continue;
    // a line of chords only reads as "C   C   Dm"; words with chords keep them in [ ] where they fall
    if (/\[/.test(part) && !part.replace(/\[[^\]]*\]/g, '').trim()) part = (part.match(/\[([^\]]*)\]/g) || []).map((c) => c.slice(1, -1).trim()).filter(Boolean).join('   ');
    out.push(part);
  }
  return out;
}
function songTextTrack(song, kind) {
  const tracks = (song?.lyrics?.tracks || []).filter((t) => t.lines?.length && !lyricsIsSheetTrack(t));
  const want = kind === 'chords' ? /chord/i : /lyric/i;
  return tracks.find((t) => t.slug === kind) || tracks.find((t) => want.test(t.slug || '') || want.test(t.label || ''));
}
function lyricsTextFile(kind) {
  const name = kind === 'chords' ? 'Chords' : 'Lyrics';
  const out = [`WHITE CHRISTMAS 2K26 — ${name.toUpperCase()}`, 'Running order · 1 December 2026', ''];
  for (const it of showItems()) {
    const s = it.song;
    out.push('='.repeat(48));
    out.push(`${it.no ? it.no + '. ' : ''}${s ? songTitle(s) : it.title}${it.who ? ' — ' + it.who : ''}`);
    const meta = s ? [s.song_key ? `Key ${s.song_key}` : '', s.bpm ? `${s.bpm} BPM` : ''].filter(Boolean).join(' · ') : '';
    if (meta) out.push(meta);
    out.push('');
    const track = s && songTextTrack(s, kind);
    if (!track) { out.push(s ? `(no ${name.toLowerCase()} for this song)` : '(no lyrics or chords in the app)', ''); continue; }
    const secs = [...(s.lyrics.sections || [])].sort((a, b) => a.t - b.t);
    let si = 0, lastBlank = true;
    for (const line of [...track.lines].sort((a, b) => a.t - b.t)) {
      while (si < secs.length && secs[si].t <= line.t + 0.05) {
        if (!lastBlank) out.push('');
        out.push(`[${secs[si].name}]`); si++; lastBlank = false;
      }
      for (const l of lyricPlainText(line.text)) {
        if (line.t < 0.5 && s.song_key && l === `Key: ${s.song_key}`) continue;   // already in the heading
        out.push(l); lastBlank = false;
      }
    }
    while (si < secs.length) { if (!lastBlank) out.push(''); out.push(`[${secs[si].name}]`); si++; lastBlank = false; }
    out.push('');
  }
  return out.join('\r\n');
}
function downloadLyricsText(kind) {
  if (!state.songs.length) { toast('The songs have not loaded yet.'); return; }
  const name = `White Christmas 2K26 - ${kind === 'chords' ? 'Chords' : 'Lyrics'}.txt`;
  const blob = new Blob(['﻿' + lyricsTextFile(kind)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  anaEvent('download_text', { kind }, null);
}
function renderSongChips() {
  const sel = $('#ss-select'); if (!sel) return;
  const items = showItems(), cur = state.song;
  sel.innerHTML = (cur ? '' : '<option value="" selected disabled>Choose a song</option>') + items.map((it) => {
    const label = `${it.no ? it.no + '. ' : ''}${it.song ? songTitle(it.song) : it.title}${it.who && it.song ? ' — ' + it.who : ''}${it.song ? '' : ' (' + it.who + ')'}`;
    return it.song ? `<option value="${esc(it.song.slug)}" ${cur?.slug === it.song.slug ? 'selected' : ''}>${esc(label)}</option>` : `<option disabled>${esc(label)}</option>`;
  }).join('');
  $('#ss-num').textContent = cur?.no || '♪';
  $('#ss-title').textContent = cur ? songTitle(cur) : (state.songs.length ? 'Choose a song' : 'No songs yet');
  $('#ss-meta').textContent = cur ? [cur.who, songMeta(cur)].filter(Boolean).join(' · ') : '';
}

// ------------------------------------------------------------------ offline audio
// Same idea as TSP Work: every file played is saved on this device (always on),
// so it downloads once; "Save all" fills the device in one go; a newer upload
// shows an Update; with no connection the saved copies play. Files live in Cache
// Storage, with a manifest (version = bytes|upload time) in localStorage.
const OFFLINE_CACHE = 'wc-practice-audio-v1';
const OFFLINE_MANIFEST = 'wc-offline-manifest-v1';
const offline = { manifest: lget(OFFLINE_MANIFEST, {}), job: null, lastError: '', urls: new Map() };
const offlineSupported = () => typeof caches !== 'undefined';
const offlineVersion = (f) => `${f?.bytes || 0}|${f?.modified || ''}`;
const offlineKey = (song, el) => `https://wc-offline.local/${encodeURIComponent(song)}/${encodeURIComponent(el)}`;
function offlineSaveManifest() { lset(OFFLINE_MANIFEST, offline.manifest); }
try { navigator.storage?.persist?.(); } catch { /* ignore */ }
try { caches.delete('wc-audio-v1'); } catch { /* the old cache name */ }

// Songs opened in this visit stay in memory (compressed), so going back never downloads again.
const memBlobs = new Map();
const MEM_BUDGET = (PHONE ? 200 : 600) * 1048576;
function memGet(song, el, v) { const k = `${song}|${el}|${v}`; const b = memBlobs.get(k); if (b) { memBlobs.delete(k); memBlobs.set(k, b); } return b || null; }
function memPut(song, el, v, blob) {
  for (const k of [...memBlobs.keys()]) if (k.startsWith(`${song}|${el}|`)) memBlobs.delete(k);
  memBlobs.set(`${song}|${el}|${v}`, blob);
  let total = 0; for (const b of memBlobs.values()) total += b.size;
  for (const [k, b] of memBlobs) { if (total <= MEM_BUDGET) break; if (k.startsWith(`${song}|`)) continue; memBlobs.delete(k); total -= b.size; }
}
async function offlineRead(song, el) {
  if (!offlineSupported() || !offline.manifest[song]?.[el]) return null;
  try { const res = await (await caches.open(OFFLINE_CACHE)).match(offlineKey(song, el)); return res ? await res.blob() : null; } catch { return null; }
}
async function offlineWrite(song, el, file, blob) {
  if (!offlineSupported()) return;
  const ext = file.ext || 'm4a';
  await (await caches.open(OFFLINE_CACHE)).put(offlineKey(song, el), new Response(blob, { headers: { 'Content-Type': ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : 'audio/mp4' } }));
  (offline.manifest[song] ||= {})[el] = { v: offlineVersion(file), bytes: blob.size, ext, modified: file.modified || '' };
  offlineSaveManifest();
}
// A saved copy that is the current upload (or any saved copy when offline / no link).
function offlineIsCurrent(song, el, file) {
  const m = offline.manifest[song]?.[el];
  return !!m && (!file?.url || file.offline || m.v === offlineVersion(file));
}
async function offlineTrackBlob(song, el, file, onProgress) {
  const v = offlineVersion(file);
  const inMem = memGet(song, el, v); if (inMem) return inMem;
  if (offlineIsCurrent(song, el, file)) { const b = await offlineRead(song, el); if (b) { memPut(song, el, v, b); return b; } }
  if (!file?.url) throw new Error('not saved on this device, and no connection');
  const res = await fetch(file.url);
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || file.bytes || 0;
  let blob;
  if (res.body && onProgress && total) {
    const reader = res.body.getReader(); const parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress(got / total); }
    blob = new Blob(parts, { type: res.headers.get('content-type') || 'audio/mp4' });
  } else blob = await res.blob();
  memPut(song, el, v, blob);
  try { await offlineWrite(song, el, file, blob); offline.lastError = ''; }
  catch (e) { offline.lastError = `${e?.name || 'Error'}: ${e?.message || e}`; console.warn('not saved on device', e); }
  renderOfflinePanel();
  return blob;
}
function offlineStats() {
  let files = 0, bytes = 0, mixdowns = 0, multitracks = 0;
  for (const [song, saved] of Object.entries(offline.manifest)) {
    for (const m of Object.values(saved)) { files += 1; bytes += m.bytes || 0; }
    if (saved.mixdown) mixdowns += 1;
    const parts = Object.keys(state.audio[song] || {}).filter((el) => el !== 'mixdown');
    const savedParts = Object.keys(saved).filter((el) => el !== 'mixdown');
    if (parts.length ? parts.every((el) => saved[el]) : savedParts.length) multitracks += 1;
  }
  return { files, bytes, mixdowns, multitracks };
}
// Saved files whose upload is newer.
function offlineUpdates() {
  const out = [];
  if (!state.audioLive) return out;
  for (const [song, saved] of Object.entries(offline.manifest)) {
    for (const [el, m] of Object.entries(saved)) {
      const up = state.audio[song]?.[el];
      if (up && m.v !== offlineVersion(up)) out.push({ song, el, bytes: up.bytes || 0 });
    }
  }
  return out;
}
async function offlineDownload(slugs, { everything, onlyUpdates } = {}) {
  if (offline.job || !offlineSupported()) return;
  // chord-chart / lyric images of every song are small: always saved along with the audio
  const imgs = state.songs.flatMap((x) => lyricImagesOf(x.lyrics));
  imgs.forEach((img, i) => setTimeout(() => lyricImageUrl(img.h, img.x, imgs).catch(() => {}), i * 80));
  const job = { done: 0, total: 0, bytes: 0, totalBytes: 0, failed: 0, current: '', cancelled: false };
  offline.job = job;
  const plan = [];
  for (const song of slugs) {
    for (const [el, f] of Object.entries(state.audio[song] || {})) {
      if (!everything && !onlyUpdates && el !== 'mixdown') continue;
      const saved = offline.manifest[song]?.[el];
      if (saved && saved.v === offlineVersion(f)) continue;
      if (onlyUpdates && !saved) continue;
      plan.push({ song, el, bytes: f.bytes || 0 });
    }
  }
  job.total = plan.length; job.totalBytes = plan.reduce((a, p) => a + p.bytes, 0);
  renderOfflinePanel();
  for (const song of [...new Set(plan.map((p) => p.song))]) {
    if (job.cancelled) break;
    let files;
    try { files = (await fn({ action: 'urls', song })).files || {}; } catch { const n = plan.filter((p) => p.song === song).length; job.failed += n; job.done += n; continue; }
    for (const item of plan.filter((p) => p.song === song)) {
      if (job.cancelled) break;
      const f = files[item.el];
      job.current = `${state.songs.find((x) => x.slug === song)?.name || song} · ${elementBySlug(item.el).label}`;
      renderOfflinePanel();
      try {
        if (!f) throw new Error('missing');
        const res = await fetch(f.url); if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        await offlineWrite(song, item.el, f, blob);
        job.bytes += blob.size;
      } catch (e) { job.failed += 1; console.warn('offline save failed', song, item.el, e); }
      job.done += 1; renderOfflinePanel();
    }
  }
  offline.job = null;
  anaEvent('offline_save', { files: job.done - job.failed, failed: job.failed, bytes: job.bytes, cancelled: job.cancelled, everything: !!everything, updates: !!onlyUpdates }, null);
  toast(job.cancelled ? 'Stopped saving audio.' : `Saved ${job.done - job.failed} file${job.done - job.failed === 1 ? '' : 's'} on this device${job.failed ? ` (${job.failed} failed — try again on a better connection)` : ''}.`);
  renderOfflinePanel(); renderSongChips();
}
// The app's own yes/no box instead of the browser's confirm(): on iPhone, closing the system box
// can count as another tap on the button underneath, which opened it again, over and over.
let askOpen = null;
function ask(text, yes = 'OK', no = 'Cancel', danger = false) {
  if (askOpen) return askOpen.then(() => false);   // one at a time; a repeat tap is ignored
  askOpen = new Promise((resolve) => {
    const d = document.createElement('dialog'); d.className = 'dlg ask-dlg';
    d.innerHTML = `<p style="margin:0 0 4px;font-size:15px">${esc(text)}</p><div class="actions"><button type="button" class="btn" data-a="0">${esc(no)}</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-a="1">${esc(yes)}</button></div>`;
    document.body.appendChild(d);
    let done = false;
    const finish = (v) => { if (done) return; done = true; try { d.close(); } catch { /* fallback */ } d.remove(); setTimeout(() => { askOpen = null; }, 400); resolve(v); };
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { e.preventDefault(); e.stopPropagation(); finish(b.dataset.a === '1'); } });
    d.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    showDlg(d);
  });
  return askOpen;
}
async function offlineClear() {
  if (!(await ask('Delete the practice audio saved on this device? It saves again as songs are played.', 'Delete', 'Keep', true))) return;
  try { await caches.delete(OFFLINE_CACHE); } catch { /* ignore */ }
  anaEvent('offline_clear', offlineStats(), null);
  offline.manifest = {}; offlineSaveManifest(); memBlobs.clear();
  renderOfflinePanel(); renderSongChips();
}
function renderOfflinePanel() {
  const box = $('#offline-card'); if (!box) return;
  if (!offlineSupported()) { box.innerHTML = '<h2>Offline audio</h2><p class="muted small">This browser cannot save audio on the device.</p>'; return; }
  const st = offlineStats(), ups = offlineUpdates(), job = offline.job;
  const upBytes = ups.reduce((a, u) => a + u.bytes, 0);
  const all = state.songs.map((x) => x.slug).filter((sl) => state.audio[sl]);
  const totalMix = all.filter((sl) => state.audio[sl]?.mixdown).length;
  const prog = job ? `<div style="margin-top:10px"><div class="bar"><i style="width:${job.totalBytes ? Math.round(job.bytes / job.totalBytes * 100) : Math.round(job.done / Math.max(1, job.total) * 100)}%"></i></div>
    <p class="small">Saving ${job.done} of ${job.total}${job.current ? ` · ${esc(job.current)}` : ''} · ${mb(job.bytes)} of ${mb(job.totalBytes)} <button class="btn small" id="off-stop">Stop</button></p></div>` : '';
  box.innerHTML = `<div class="row"><h2 style="margin:0">Offline audio</h2><span class="ok small">● On</span><span class="spacer"></span><span class="muted small">${state.offline || !navigator.onLine ? 'No connection — playing saved audio' : ''}</span></div>
    <p class="muted small">Songs are saved on this device as you play them, so they download once and play with no internet.</p>
    <p class="small">Saved: <b>${st.mixdowns}</b> of ${totalMix} Mixdowns · <b>${st.multitracks}</b> full multitrack${st.multitracks === 1 ? '' : 's'} · ${st.files} files, ${mb(st.bytes)}</p>
    ${ups.length ? `<p class="warnc small">${ups.length} saved file${ups.length === 1 ? ' has' : 's have'} a newer version (${mb(upBytes)}). <button class="btn small" id="off-update" ${job ? 'disabled' : ''}>Update</button></p>` : ''}
    <div class="row">
      <button class="btn small" id="off-mix" ${job || state.offline ? 'disabled' : ''}>Save all Mixdowns</button>
      <button class="btn small" id="off-all" ${job || state.offline ? 'disabled' : ''}>Save everything</button>
      <span class="spacer"></span>
      <button class="btn small ghost" id="off-clear" ${job || !st.files ? 'disabled' : ''}>Delete saved audio</button></div>
    ${prog}${offline.lastError ? `<p class="badc small">Could not save on this device: ${esc(offline.lastError)}</p>` : ''}`;
}
function renderOfflineBanner() {
  const off = state.offline || !navigator.onLine;
  const b = $('#offline-banner'); if (b) b.hidden = !off;
}

// ------------------------------------------------------------------ usage analytics
// Every device records its sessions (time open, per page), practice plays (song, mode,
// seconds actually playing, seeks, pauses, played to the end, full screen, room role,
// mixer) and events (errors, audio problems, rooms, offline saves, uploads, exports).
// Rows are kept in a queue on the device first, so nothing is lost offline or when a
// tab is closed; they are sent every 15 s and when the connection returns. Only the
// admin can read everyone's rows (Ableton Sync › Usage).
const APP_VERSION = '20261130-01';
const AQ_KEY = 'wc-analytics-queue-v1';
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const ana = {
  deviceId: lget('wc-device-id', null) || uuid(), session: null, play: null, queue: lget(AQ_KEY, []),
  flushing: false, lastBeat: 0, hiddenAt: 0, lastTick: 0, pausedAt: 0, latencyLogged: false,
};
lset('wc-device-id', ana.deviceId);
function deviceInfo() {
  const ua = navigator.userAgent;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const model = /iPhone/.test(ua) ? 'iPhone' : ipad ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet')
    : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = (/OS (\d+[_.]\d+)/.exec(ua)?.[1] && (ipad || /iPhone/.test(ua)) ? 'iOS ' + /OS (\d+[_.]\d+)/.exec(ua)[1].replace('_', '.')
    : /Android ([\d.]+)/.exec(ua) ? 'Android ' + /Android ([\d.]+)/.exec(ua)[1]
    : /Mac OS X ([\d_]+)/.exec(ua) ? 'macOS' : /Windows NT ([\d.]+)/.exec(ua) ? 'Windows' : '');
  const name = lget('wc-device-name', '');
  return {
    device: name ? `${name} (${model})` : model, os, browser,
    standalone: !!(window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone),
    screen: `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`,
    info: { ua, name, role: lget('wc-device-role', ''), lang: navigator.language, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, cores: navigator.hardwareConcurrency || null,
      memory_gb: navigator.deviceMemory || null, connection: navigator.connection?.effectiveType || null, touch: navigator.maxTouchPoints || 0,
      viewport: `${innerWidth}x${innerHeight}` },
  };
}
function aqPut(table, row) {
  row = Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith('_')));   // local-only fields stay local
  const i = ana.queue.findIndex((q) => q.t === table && q.r.id === row.id);
  if (i >= 0) ana.queue[i].r = { ...row }; else ana.queue.push({ t: table, r: { ...row } });
  if (ana.queue.length > 800) ana.queue.splice(0, ana.queue.length - 800);
  lset(AQ_KEY, ana.queue);
}
async function aqFlush() {
  if (ana.flushing || !ana.queue.length || !navigator.onLine || !state.user) return;
  ana.flushing = true;
  try {
    ana.queue = ana.queue.filter((q) => q.r.user_id === state.user.id);   // never send another sign-in's rows
    const batch = ana.queue.slice(0, 120);
    const sent = new Set();
    for (const t of ['wc_sessions', 'wc_plays', 'wc_events']) {
      const items = batch.filter((q) => q.t === t);
      if (!items.length) continue;
      // through wc_log(): works with no sign-in; a row can only be updated by the device that made it
      const { error } = await db.rpc('wc_log', { p_table: t, p_rows: items.map((q) => q.r) });
      if (error) {
        // a rule or data problem would block the queue for ever: drop those rows; keep them on network trouble
        if (/^(42|23|22|PGRST)/.test(error.code || '')) { items.forEach((q) => sent.add(q)); console.warn('analytics dropped', t, error); }
        else throw error;
      } else items.forEach((q) => sent.add(q));
    }
    ana.queue = ana.queue.filter((q) => !sent.has(q));
    lset(AQ_KEY, ana.queue);
  } catch (e) { console.warn('analytics', e); }
  finally { ana.flushing = false; }
}
function anaSessionStart() {
  if (!state.user) return;
  const d = deviceInfo();
  ana.session = { id: uuid(), user_id: state.user.id, person_id: personId(), device_id: ana.deviceId, device: d.device, os: d.os, browser: d.browser, standalone: d.standalone,
    screen: d.screen, app_version: APP_VERSION, info: d.info, started_at: new Date().toISOString(), last_seen_at: new Date().toISOString(),
    active_seconds: 0, view_seconds: {}, offline: !!state.offline };
  ana.lastBeat = Date.now();
  aqPut('wc_sessions', ana.session);
}
function anaHeartbeat(force) {
  const s = ana.session; if (!s) return;
  const now = Date.now();
  if (document.visibilityState === 'visible') {
    const dt = Math.min(60, (now - ana.lastBeat) / 1000);
    s.active_seconds = Math.round(s.active_seconds + dt);
    const v = document.body.classList.contains('fs') ? 'fullscreen' : state.view;
    s.view_seconds = { ...s.view_seconds, [v]: Math.round((s.view_seconds[v] || 0) + dt) };
  }
  ana.lastBeat = now;
  s.last_seen_at = new Date().toISOString();
  s.offline = s.offline || !!state.offline || !navigator.onLine;
  aqPut('wc_sessions', s);
  if (ana.play) aqPut('wc_plays', ana.play);
  if (force !== 'noflush') aqFlush();
}
function anaEvent(kind, detail = {}, song = state.song?.slug || null) {
  if (!state.user) return;
  aqPut('wc_events', { id: uuid(), session_id: ana.session?.id || null, user_id: state.user.id, person_id: personId(), device_id: ana.deviceId,
    at: new Date().toISOString(), kind, song_slug: song, detail });
}
function anaMixer() {
  const out = {};
  for (const t of pt.tracks) { const m = mixerSetting(t.slug, t.kind); out[t.slug] = { on: m.on, solo: m.solo, vol: m.vol }; }
  return out;
}
function anaPlayClose() {
  const p = ana.play; if (!p) return;
  p.updated_at = new Date().toISOString();
  if (p.mode === 'multi') p.mixer = anaMixer();
  aqPut('wc_plays', p);
  ana.play = null;
}
// Called every frame: accumulates real playing time on the open play.
function anaTick() {
  const now = performance.now();
  const dt = ana.lastTick ? Math.min(0.5, (now - ana.lastTick) / 1000) : 0;
  ana.lastTick = now;
  if (!state.song || !state.user || !ana.session) return;
  const playing = !!engineIsPlaying();
  const mode = room.following ? 'follow' : engineMode();
  const role = room.code ? (room.host ? 'host' : 'follower') : null;
  const key = `${state.song.slug}|${mode}|${role || ''}|${room.code || ''}`;
  if (playing) {
    if (!ana.play || ana.play._key !== key || (ana.pausedAt && Date.now() - ana.pausedAt > 5 * 60e3)) {
      anaPlayClose();
      const pos = heardPosition();
      ana.play = { _key: key, id: uuid(), session_id: ana.session.id, user_id: state.user.id, person_id: personId(), device_id: ana.deviceId, song_slug: state.song.slug,
        mode, room_role: role, room_code: room.code || null, started_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        seconds_played: 0, start_pos: +pos.toFixed(2), end_pos: +pos.toFixed(2), max_pos: +pos.toFixed(2),
        song_seconds: +(room.following ? (room.anchor?.duration || state.song.duration_seconds) : songDuration()).toFixed(2),
        reached_end: false, seeks: 0, pauses: 0, fullscreen_seconds: 0, lyrics_track: lyricsTrackChoice(state.song)?.slug || null, mixer: null, offline: !!state.offline || !navigator.onLine };
    }
    ana.pausedAt = 0;
    const p = ana.play, pos = heardPosition();
    p.seconds_played = +(p.seconds_played + dt).toFixed(2);
    if (document.body.classList.contains('fs')) p.fullscreen_seconds = +(p.fullscreen_seconds + dt).toFixed(2);
    p.end_pos = +pos.toFixed(2);
    p.max_pos = +Math.max(p.max_pos, pos).toFixed(2);
    if (p.song_seconds && pos >= p.song_seconds - 1.5) p.reached_end = true;
  } else if (ana.play && !ana.pausedAt) ana.pausedAt = Date.now();
  if (!ana.latencyLogged && pt.ctx?.state === 'running') {
    ana.latencyLogged = true;
    anaEvent('audio_output', { outputLatency: pt.ctx.outputLatency ?? null, baseLatency: pt.ctx.baseLatency ?? null, sampleRate: pt.ctx.sampleRate });
  }
}
function anaCount(field) { if (ana.play) ana.play[field] = (ana.play[field] || 0) + 1; }
window.addEventListener('error', (e) => anaEvent('js_error', { message: String(e.message || '').slice(0, 500), source: String(e.filename || '').split('/').pop(), line: e.lineno, col: e.colno, stack: String(e.error?.stack || '').slice(0, 1500) }));
window.addEventListener('unhandledrejection', (e) => anaEvent('js_error', { message: String(e.reason?.message || e.reason || '').slice(0, 500), stack: String(e.reason?.stack || '').slice(0, 1500), promise: true }));
document.addEventListener('visibilitychange', () => {
  if (!state.user) return;
  if (document.visibilityState === 'hidden') { anaHeartbeat('noflush'); ana.hiddenAt = Date.now(); aqFlush(); }
  else {
    if (ana.hiddenAt && Date.now() - ana.hiddenAt > 5 * 60e3) { anaPlayClose(); anaHeartbeat('noflush'); anaSessionStart(); }   // away > 5 min: new session
    ana.lastBeat = Date.now(); ana.hiddenAt = 0;
  }
});
window.addEventListener('pagehide', () => { anaPlayClose(); anaHeartbeat('noflush'); });
setInterval(() => { if (state.user) anaHeartbeat(); }, 15000);
window.addEventListener('online', () => setTimeout(aqFlush, 2000));

// ------------------------------------------------------------------ engine
// One transport, two engines: the Mixdown streams through a single <audio>
// element; the Multitrack decodes each track into Web Audio and plays them in step.
// Switching works as in TSP Work (Aaron, 28 Nov): choosing Multitrack before its tracks are
// decoded keeps the Mixdown playing ("standing in") while they load, then hands over at the
// same spot without stopping. Once a song's multitrack is loaded, switching either way is
// instant. Turning a track on mid-song decodes it and it joins in at the right place.
const pt = {
  mode: sget('wc-mode', 'mix'), files: {}, filesFor: null, filesAt: 0,
  audio: new Audio(), ctx: null, master: null, tracks: [], playing: false,
  startAt: 0, offset: 0, want: null, wantTries: 0, wantAt: 0, verify: null, primed: false, mixer: sget('wc-mixer', {}), loadingToken: 0,
};
pt.audio.preload = 'auto';
pt.audio.setAttribute('playsinline', '');

// iPhone: the ring/silent switch mutes web audio (the multitrack) unless the page says it plays
// music. Safari 16.4+ has navigator.audioSession for that; older iPhones get the same effect from
// a silent clip playing alongside (an <audio> that plays switches the page to "music" too).
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
function audioSessionPlayback() {
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* not offered */ }
}
let silentKeeper = null;
function silentKeeperUrl() {
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}
function silentKeeperSet(on) {
  if (!IOS || navigator.audioSession) return;
  if (on) {
    if (!silentKeeper) { silentKeeper = new Audio(silentKeeperUrl()); silentKeeper.loop = true; silentKeeper.setAttribute('playsinline', ''); }
    silentKeeper.play().catch(() => {});
  } else silentKeeper?.pause();
}
function ensureCtx() {
  audioSessionPlayback();
  if (pt.ctx) return pt.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  try { pt.ctx = PHONE ? new AC({ sampleRate: 24000 }) : new AC(); } catch { pt.ctx = new AC(); }
  pt.master = pt.ctx.createGain(); pt.master.connect(pt.ctx.destination);
  return pt.ctx;
}
const hasMix = () => !!pt.files.mixdown;
const multiTracks = () => pt.tracks;
// The multitrack counts as loaded once this song's first load run is over (a track that
// failed or is being re-loaded later never sends playback back to the Mixdown).
const multiReady = () => pt.tracks.length > 0 && pt.readyFor === pt.loadingToken && pt.tracks.some((t) => t.buffer);
const multiLoading = () => pt.loadRun === pt.loadingToken && pt.readyFor !== pt.loadingToken;
const engineMode = () => {
  if (!pt.tracks.length) return 'mix';
  if (!hasMix()) return 'multi';
  return pt.mode === 'multi' && multiReady() ? 'multi' : 'mix';
};
const songDuration = () => {
  const d = pt.audio.duration;
  if (engineMode() === 'mix' && isFinite(d) && d > 0) return d;
  const bufs = pt.tracks.map((t) => t.buffer?.duration || 0);
  return Math.max(state.song?.duration_seconds || 0, ...bufs, 0);
};

function mixerSetting(slug, kind) {
  // White Christmas: the stems ARE the music, so every track starts on (Caroline started stems off)
  if (!pt.mixer[slug]) pt.mixer[slug] = { on: true, solo: false, vol: 0 };
  return pt.mixer[slug];
}
const anySolo = () => pt.tracks.some((t) => mixerSetting(t.slug, t.kind).solo);
function audible(t) { const m = mixerSetting(t.slug, t.kind); return anySolo() ? m.solo : m.on; }
const dbToGain = (db) => (db <= -60 ? 0 : 10 ** (db / 20));

function applyGains() {
  if (!pt.ctx) return;
  for (const t of pt.tracks) {
    if (!t.gain) continue;
    const g = audible(t) ? dbToGain(mixerSetting(t.slug, t.kind).vol) : 0;
    t.gain.gain.setTargetAtTime(g, pt.ctx.currentTime, 0.015);
  }
  sset('wc-mixer', pt.mixer);
}

function enginePosition() {
  if (room.following) return roomPosition();
  if (engineMode() === 'mix') {
    // Paused, or a jump the player hasn't carried out yet: the app's own record (as TSP Work).
    if (pt.audio.paused || pt.want != null) return pt.want ?? pt.offset;
    if (pt.verify && pt.verify.since == null) return pt.verify.base;
    return pt.audio.currentTime || 0;
  }
  return pt.playing ? pt.offset + (pt.ctx.currentTime - pt.startAt) : pt.offset;
}
// What you hear lags what the engine reports by the output latency (Bluetooth
// headphones and AirPods add ~0.1–0.3 s), so the lyrics, bar counter and room
// followers use the position you actually hear.
function outputLatency() {
  const c = pt.ctx;
  if (!c) return 0;
  const l = (Number(c.outputLatency) || 0) + (Number(c.baseLatency) || 0);
  return Math.max(0, Math.min(0.6, l));
}
function heardPosition() {
  const pos = enginePosition();
  if (room.following || !engineIsPlaying()) return pos;
  return Math.max(0, pos - outputLatency());
}
const engineIsPlaying = () => (room.following ? roomIsPlaying() : engineMode() === 'mix' ? !pt.audio.paused : pt.playing);

function stopSources() {
  for (const t of pt.tracks) { const src = t.src; t.src = null; try { if (src) { src.onended = null; src.stop(); } } catch { /* already stopped */ } }
}
function startSource(t, when, offset) {
  if (!t.buffer || offset >= t.buffer.duration) return;
  const src = pt.ctx.createBufferSource(); src.buffer = t.buffer; src.connect(t.gain);
  src.start(when, Math.max(0, offset)); t.src = src;
  src.onended = () => { if (t.src === src) t.src = null; };
}

async function enginePlay() {
  if (room.following) return roomCmd('play');
  if (!state.song) return;
  roomCancelAuto(true);
  if (engineMode() === 'mix') {
    if (!pt.audio.src) return;
    // Start from where the app says the playhead is, not where the player happens to be.
    if (pt.offset >= songDuration() - 0.05) pt.offset = 0;
    if (!pt.primed && pt.offset > 0.3) {
      // First play of this song's Mixdown from a point past the start. iPhone Safari breaks the
      // player (it then ignores every seek) if it is moved before it has ever played, which is
      // exactly what happened (Aaron, 29 Nov). So: start it muted, and jump once it is really
      // playing (the 'playing' handler), then unmute: the same as playing first and seeking.
      pt.want = pt.offset; pt.wantTries = 0; pt.wantAt = performance.now();
      pt.audio.muted = true; pt.verify = null;
    } else { mixSeek(pt.offset); mixVerifyFrom(pt.offset); }
    try { const c = ensureCtx(); if (c.state !== 'running') c.resume(); } catch { /* latency stays 0 */ }
    try { await pt.audio.play(); } catch (e) { toast('Tap play again to start audio.'); console.warn(e); anaEvent('play_blocked', { error: String(e?.name || e) }); }
  } else {
    const ctx = ensureCtx();
    silentKeeperSet(true);
    if (ctx.state !== 'running') await ctx.resume();
    if (pt.offset >= songDuration() - 0.05) pt.offset = 0;
    stopSources();
    pt.startAt = ctx.currentTime + 0.06;
    for (const t of pt.tracks) startSource(t, pt.startAt, pt.offset);
    pt.playing = true;
  }
  afterTransport();
}
function enginePause() {
  if (engineIsPlaying()) anaCount('pauses');
  if (room.following) return roomCmd('pause');
  roomCancelAuto();
  if (engineMode() === 'mix') { pt.offset = enginePosition(); pt.audio.pause(); pt.verify = null; pt.audio.muted = false; }
  else if (pt.playing) { pt.offset = enginePosition(); stopSources(); pt.playing = false; }
  afterTransport();
}
// Move the Mixdown player. A file that hasn't loaded yet (or a jump into a part that
// hasn't downloaded) can drop the jump without a word, so it is remembered in pt.want
// and carried out again until the player is really there.
function mixSeek(sec) {
  pt.want = sec; pt.wantTries = 0; pt.wantAt = performance.now();
  mixApplyWant();
}
function mixApplyWant() {
  if (!pt.primed) return;   // never move the player before it has played once (see enginePlay)
  if (pt.want == null || !pt.audio.getAttribute('src') || pt.audio.readyState < 1) return;   // waits for loadedmetadata
  if (Math.abs((pt.audio.currentTime || 0) - pt.want) < 0.3 && !pt.audio.seeking) { pt.want = null; return; }
  try { pt.audio.currentTime = pt.want; } catch { /* not ready: tried again shortly */ }
}
// After play starts, check where the audio REALLY is for the first seconds: iPhone Safari can
// drop a jump made before the audio was loaded and play from 0:00 while the app shows the
// jump point. Expected = start point + time played; if the player is off by more than a
// second, it is moved there. Stops once it has matched a few times, or after 8 s.
function mixVerifyFrom(t) {
  pt.verify = t > 0.5 ? { base: t, since: pt.audio.paused ? null : performance.now(), last: 0, ok: 0, fixes: 0 } : null;
}
function mixVerify() {
  const v = pt.verify;
  if (!v || v.since == null || !pt.primed || pt.audio.paused || engineMode() !== 'mix') return;
  const now = performance.now(), exp = v.base + (now - v.since) / 1000;
  if (now - v.since > 8000 || v.fixes > 6 || v.ok >= 4) { pt.verify = null; return; }
  // Buffering or seeking: the audio isn't moving, so neither does the expected position.
  if (pt.audio.seeking || pt.audio.readyState < 3) { v.since += now - (v.last || now); v.last = now; return; }
  v.last = now;
  const cur = pt.audio.currentTime || 0;
  if (Math.abs(cur - exp) > 1) { v.fixes++; v.ok = 0; v.base = exp; v.since = now; v.last = now; pt.want = null; try { pt.audio.currentTime = exp; } catch { /* next look */ } anaEvent('seek_fixed', { from: Math.round(cur * 10) / 10, to: Math.round(exp * 10) / 10 }); }
  else v.ok++;
}
function mixCheckWant() {
  if (pt.want == null || !pt.primed) return;
  // Safari can sit "seeking" forever on a jump made before the audio loaded: ask again.
  if (pt.audio.seeking) { if (performance.now() - (pt.wantAt || 0) > 2500) { pt.wantAt = performance.now(); try { pt.audio.currentTime = pt.want; } catch { /* later */ } } return; }
  if (Math.abs((pt.audio.currentTime || 0) - pt.want) < 0.3) { pt.want = null; return; }
  if (++pt.wantTries > 20) { pt.want = null; return; }   // give up after ~10 s rather than loop
  mixApplyWant();
}
function engineSeek(sec) {
  anaCount('seeks');
  if (room.following) return roomCmd('seek', { t: sec });
  roomCancelAuto();
  sec = Math.max(0, Math.min(sec, songDuration()));
  pt.offset = sec;
  if (engineMode() === 'mix') { mixSeek(sec); if (!pt.audio.paused) mixVerifyFrom(sec); else pt.verify = null; }
  else if (pt.playing) { stopSources(); pt.offset = sec; pt.startAt = pt.ctx.currentTime + 0.03; for (const t of pt.tracks) startSource(t, pt.startAt, sec); }
  else pt.offset = sec;
  lyricsJumpScroll = true;
  afterTransport();
}
function engineStop() {
  if (room.following) return roomCmd('stop');
  enginePause(); engineSeek(0);
}
function afterTransport() { if (!pt.playing) silentKeeperSet(false); renderTransport(); roomHostSend(true); mediaSessionUpdate(); wakeLockUpdate(); }

function setMode(mode) {
  if (mode !== pt.mode) anaEvent('mode', { mode });
  if (room.following) return;
  if (mode === 'mix' && !hasMix()) { toast('There is no Mixdown for this song yet.'); return; }
  if (mode === 'multi' && !pt.tracks.length) { toast('There are no separate tracks for this song yet.'); return; }
  const from = engineMode(), was = engineIsPlaying(), pos = enginePosition();
  pt.mode = mode; sset('wc-mode', mode);
  if (mode === 'multi' && !multiReady()) {
    // Not decoded yet: the Mixdown carries on (or stays where it is) and hands over when ready.
    loadAudibleTracks();
    renderTransport(); renderMixer();
    return;
  }
  const to = engineMode();
  if (to !== from) {
    // stop the old engine quietly and start the new one at the same spot
    if (from === 'mix') pt.audio.pause(); else { stopSources(); pt.playing = false; }
    pt.offset = pos;
    if (to === 'mix') mixSeek(pos);
    if (was) enginePlay();
  }
  renderTransport(); renderMixer(); afterTransport();
}
// The multitrack has finished loading while the Mixdown stood in: carry on from the same spot.
function handOver() {
  if (pt.mode !== 'multi' || engineMode() !== 'multi' || pt.playing) return;
  const was = !pt.audio.paused && !pt.audio.ended;
  const at = was && pt.want == null ? (pt.audio.currentTime || 0) : (pt.want ?? pt.offset);
  pt.audio.pause(); pt.want = null;
  pt.offset = at;
  if (was) enginePlay(); else afterTransport();
}

async function getFiles(slug) {
  if (pt.filesFor === slug && Date.now() - pt.filesAt < 2.5 * 3600e3) return pt.files;
  let files;
  try { files = (await fn({ action: 'urls', song: slug })).files || {}; pt.filesAt = Date.now(); }
  catch (e) {
    // No connection: what this device has saved for the song.
    const saved = offline.manifest[slug] || {};
    if (!Object.keys(saved).length) throw e;
    files = Object.fromEntries(Object.entries(saved).map(([el, m]) => [el, { url: null, offline: true, bytes: m.bytes, modified: m.modified, ext: m.ext }]));
    pt.filesAt = 0;
  }
  pt.files = files; pt.filesFor = slug;
  return pt.files;
}
// Mixdown: the saved copy when there is a current one (plays offline); otherwise it
// streams straight away and a copy is saved in the background for next time.
async function setMixdownSource(slug, file) {
  const token = pt.loadingToken;
  if (offlineIsCurrent(slug, 'mixdown', file)) {
    const blob = memGet(slug, 'mixdown', offlineVersion(file)) || await offlineRead(slug, 'mixdown');
    if (token !== pt.loadingToken) return;
    if (blob) {
      const old = offline.urls.get('mix'); if (old) URL.revokeObjectURL(old);
      const url = URL.createObjectURL(blob); offline.urls.set('mix', url);
      pt.primed = false; pt.audio.muted = false; pt.audio.src = url; return;
    }
  }
  if (!file.url) { $('#practice-note').textContent = 'The Mixdown is not saved on this device and there is no connection.'; return; }
  pt.primed = false; pt.audio.muted = false; pt.audio.src = file.url;
  offlineTrackBlob(slug, 'mixdown', file).catch(() => {});
}

// Decode a track (first time it is needed) and attach it to a playing mix.
async function ensureTrack(t) {
  if (t.buffer || t.loading || t.failed || t.silent) return t.loading;
  const token = pt.loadingToken;
  t.loading = (async () => {
    try {
      const ctx = ensureCtx();
      const buf = await (await offlineTrackBlob(state.song.slug, t.slug, pt.files[t.slug], (p) => { t.progress = p; renderMixerSub(t); renderLoadStatus(); })).arrayBuffer();
      if (token !== pt.loadingToken) return;
      let audioBuf = await ctx.decodeAudioData(buf);
      audioBuf = collapseDualMono(ctx, audioBuf);
      if (pt.mono && audioBuf.numberOfChannels > 1) audioBuf = toMono(ctx, audioBuf);
      if (token !== pt.loadingToken) return;
      t.buffer = audioBuf;
      t.gain = ctx.createGain(); t.gain.gain.value = 0;
      t.analyser = ctx.createAnalyser(); t.analyser.fftSize = 512;
      t.gain.connect(t.analyser); t.analyser.connect(pt.master);
      applyGains();
      if (pt.playing && engineMode() === 'multi' && !t.src) startSource(t, ctx.currentTime + 0.06, enginePosition() + 0.06);
    } catch (e) { console.warn('track', t.slug, e); t.failed = String(e.message || e); anaEvent('audio_error', { track: t.slug, error: t.failed, offline: !navigator.onLine }); }
    finally { t.loading = null; renderMixerRow(t); renderTransport(); }
  })();
  renderMixerSub(t);
  return t.loading;
}
function collapseDualMono(ctx, b) {
  if (b.numberOfChannels !== 2) return b;
  const l = b.getChannelData(0), r = b.getChannelData(1);
  const step = Math.max(1, Math.floor(l.length / 20000));
  for (let i = 0; i < l.length; i += step) if (Math.abs(l[i] - r[i]) > 1e-4) return b;
  const m = ctx.createBuffer(1, b.length, b.sampleRate); m.copyToChannel(l, 0);
  return m;
}
function toMono(ctx, b) {
  const m = ctx.createBuffer(1, b.length, b.sampleRate); const out = m.getChannelData(0); const n = b.numberOfChannels;
  for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / n; }
  return m;
}
// Phones have little memory for decoded audio (as TSP Work: about 320 MB). If this song's
// tracks would not fit in stereo, they are decoded in mono (fine for practising).
const DECODE_BUDGET = (PHONE ? 320 : 2048) * 1048576;
function planMemory() {
  const ctx = ensureCtx();
  const secs = Math.max(60, state.song?.duration_seconds || 300) + 5;
  const stereo = pt.tracks.filter(audible).length * secs * ctx.sampleRate * 2 * 4;
  pt.mono = stereo > DECODE_BUDGET;
}
// The first load run of a song: the tracks being listened to, two at a time. When it is
// over the multitrack is "loaded" and takes over from the Mixdown if Multitrack was chosen.
function loadAudibleTracks() {
  const token = pt.loadingToken;
  if (pt.loadRun === token && pt.loadRunP) return pt.loadRunP;
  pt.loadRun = token;
  planMemory();
  const queue = pt.tracks.filter((t) => audible(t) && !t.buffer && !t.failed);
  const worker = async () => { while (queue.length) { if (token !== pt.loadingToken) return; await ensureTrack(queue.shift()); } };
  renderTransport(); renderMixer();
  pt.loadRunP = Promise.all([worker(), worker()]).then(() => {
    if (token !== pt.loadingToken) return;
    pt.readyFor = token;
    handOver();
    renderTransport(); renderMixer(); roomHostSend(true);
  });
  return pt.loadRunP;
}
async function waitTracksReady() { if (pt.tracks.length && !multiReady()) await loadAudibleTracks(); }
// Twice a second (as TSP Work): nothing switched on may sit silent. Every audible track has
// a buffer (or a decode on its way) and, while the multitrack plays, a player of its own.
function syncAudible() {
  if (!pt.ctx || engineMode() !== 'multi') return;
  for (const t of pt.tracks) {
    if (!audible(t)) continue;
    if (!t.buffer) { if (!t.loading && !t.failed) ensureTrack(t); continue; }
    if (pt.playing && !t.src) startSource(t, pt.ctx.currentTime + 0.06, enginePosition() + 0.06);
  }
}
// The browser can leave the audio engine stopped (Safari after the screen was off, another
// app took the sound): the clock stands still. Nudge it, then ask for a tap (as TSP Work).
function engineWatch() {
  if (!pt.playing || !pt.ctx || document.hidden) { pt.stuck = 0; return; }
  const t = pt.ctx.currentTime;
  if (t !== pt.clockAt) { pt.clockAt = t; pt.stuck = 0; return; }
  pt.stuck = (pt.stuck || 0) + 1;
  if (pt.stuck === 1) { pt.ctx.resume().catch(() => {}); return; }
  if (pt.stuck >= 3) { pt.stuck = 0; pt.offset = enginePosition(); stopSources(); pt.playing = false; afterTransport(); toast('The browser paused the audio. Press play to carry on.'); anaEvent('play_blocked', { error: 'engine_stalled' }); }
}
setInterval(() => { syncAudible(); engineWatch(); if (engineMode() === 'mix') { mixCheckWant(); mixVerify(); } }, 500);

async function selectSong(slug, opts = {}) {
  const song = state.songs.find((s) => s.slug === slug);
  if (!song) return;
  const wasPlaying = !room.following && engineIsPlaying() && !opts.quiet;
  if (!room.following && state.song) enginePause();
  if (!opts.auto) roomCancelAuto(true);
  state.song = song; lset('wc-song', slug);
  pt.loadingToken += 1;
  stopSources(); pt.playing = false; pt.offset = 0; pt.want = null; pt.verify = null; pt.primed = false; pt.audio.muted = false;
  for (const t of pt.tracks) { try { t.gain?.disconnect(); t.analyser?.disconnect(); } catch { /* gone */ } }
  pt.tracks = []; pt.files = {}; pt.filesFor = null; pt.readyFor = -1; pt.loadRun = -1; pt.loadRunP = null;
  pt.audio.pause(); pt.audio.removeAttribute('src'); pt.audio.load();
  renderSongChips(); renderLyrics(); renderTransport(); renderMixer();
  $('#practice-note').textContent = '';
  if (!opts.fromRoom) roomHostSend(true);
  if (room.following) { renderTransport(); return; }   // followers hold no audio
  let files;
  try { files = await getFiles(slug); } catch (e) { anaEvent('audio_list_error', { error: String(e.message || e), offline: !navigator.onLine }, slug); $('#practice-note').textContent = state.offline || !navigator.onLine ? 'No connection, and this song is not saved on this device yet.' : `Could not load audio: ${e.message}`; return; }
  if (state.song?.slug !== slug) return;
  const order = state.elements.map((e) => e.slug);
  pt.tracks = Object.keys(files).filter((k) => k !== 'mixdown')
    .sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999))
    .map((k) => { const e = elementBySlug(k); return { slug: k, label: e.label, color: e.color, kind: e.kind, bytes: files[k].bytes }; });
  if (files.mixdown) setMixdownSource(slug, files.mixdown);
  if (!files.mixdown && !pt.tracks.length) $('#practice-note').textContent = 'No practice audio for this song yet — lyrics only.';
  if (pt.mode === 'multi' || !files.mixdown) loadAudibleTracks();
  renderTransport(); renderMixer(); mediaSessionUpdate();
  // Multitrack chosen but not loaded yet: the Mixdown plays meanwhile (no waiting).
  if (wasPlaying) { if (engineMode() === 'multi') await waitTracksReady(); if (state.song?.slug === slug) enginePlay(); }
}
function stepSong(d) {
  if (room.following) return roomCmd('song', { slug: neighbour(d) });
  const s = neighbour(d); if (s) selectSong(s);
}
function neighbour(d) {
  const i = state.songs.findIndex((s) => s.slug === state.song?.slug);
  return state.songs[(i + d + state.songs.length) % state.songs.length]?.slug;
}

pt.audio.addEventListener('error', () => { if (pt.audio.getAttribute('src')) anaEvent('audio_error', { track: 'mixdown', code: pt.audio.error?.code || null, message: pt.audio.error?.message || '' }); });
pt.audio.addEventListener('ended', () => { if (engineMode() === 'mix') { pt.want = null; pt.offset = songDuration(); } renderTransport(); roomHostSend(true); songEnded(); });
pt.audio.addEventListener('play', () => afterTransport());
// Paused from outside the app (headphones, a call, the lock screen): keep the app's record in step.
pt.audio.addEventListener('pause', () => { if (engineMode() === 'mix' && pt.want == null && pt.audio.getAttribute('src') && !pt.audio.ended) pt.offset = pt.audio.currentTime || 0; afterTransport(); });
pt.audio.addEventListener('loadedmetadata', () => { mixApplyWant(); renderTransport(); });
pt.audio.addEventListener('seeked', () => mixCheckWant());
// Playback has really started: a jump still waiting is made again now (the iPhone way to make it stick).
pt.audio.addEventListener('playing', () => {
  const first = !pt.primed;
  pt.primed = true;
  if (first && pt.want != null) {
    // The muted first start (see enginePlay): now the player is really playing, make the jump.
    const t = pt.want;
    pt.wantAt = performance.now();
    try { pt.audio.currentTime = t; } catch { /* checker retries */ }
    mixVerifyFrom(t); if (pt.verify) pt.verify.since = performance.now();
    const un = () => { pt.audio.muted = false; };
    pt.audio.addEventListener('seeked', un, { once: true }); setTimeout(un, 900);
    return;
  }
  pt.audio.muted = false;
  if (pt.verify && pt.verify.since == null) pt.verify.since = performance.now();
});
pt.audio.addEventListener('timeupdate', () => mixVerify());
pt.audio.addEventListener('canplay', () => mixApplyWant());

// ------------------------------------------------------------------ transport UI
// Icons are SVG (TSP Work's set), never text symbols: symbols like ▶ ❚❚ ⏮ come from different
// fonts on each device (emoji on iPad) with their own size and baseline, which pushed the pause
// sign off-centre. SVGs are centred by the button's grid, the same everywhere.
const ICONS = {
  start: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 3h2v10H3zM13 3v10L6 8z" fill="currentColor"/></svg>',
  play: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11L13.5 8z" fill="currentColor"/></svg>',
  pause: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>',
  stop: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5h9v9h-9z" fill="currentColor"/></svg>',
  prev: '<svg class="ic" viewBox="0 0 16 16" width="15" height="14" aria-hidden="true"><path d="M2 3h2v10H2zM9 3v10L4.5 8zM15 3v10L10.5 8z" fill="currentColor"/></svg>',
  next: '<svg class="ic" viewBox="0 0 16 16" width="15" height="14" aria-hidden="true"><path d="M12 3h2v10h-2zM7 3v10l4.5-5zM1 3v10l4.5-5z" fill="currentColor"/></svg>',
  fsEnter: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 2h5v2H4v3H2zM9 2h5v5h-2V4H9zM2 9h2v3h3v2H2zM12 9h2v5H9v-2h3z" fill="currentColor"/></svg>',
  fsExit: '<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 2h2v5H2V5h3zM9 2h2v3h3v2H9zM2 9h5v5H5v-3H2zM9 9h5v2h-3v3H9z" fill="currentColor"/></svg>',
};

let seeking = false;
function renderTransport() {
  const s = state.song;
  $('#tp-title').textContent = s ? `${s.no ? s.no + '. ' : ''}${songTitle(s)}` : 'Choose a song';
  const mode = engineMode();
  $$('#tp-modes .mode[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
    b.disabled = b.dataset.mode === 'mix' ? !hasMix() : !pt.tracks.length;
  });
  const busy = multiLoading() || (mode === 'multi' && pt.tracks.some((t) => audible(t) && t.loading));
  const playing = !!engineIsPlaying(), pb = $('#tp-play');
  if (pb.dataset.on !== String(playing)) { pb.dataset.on = String(playing); pb.innerHTML = playing ? ICONS.pause : ICONS.play; pb.classList.toggle('on', playing); pb.setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
  const playable = room.following || (mode === 'mix' ? hasMix() : pt.tracks.length > 0);
  ['#tp-play', '#tp-stop', '#tp-start', '#tp-seek'].forEach((q) => { $(q).disabled = !playable; });
  $('#tp-len').textContent = fmt(room.following ? room.anchor?.duration || s?.duration_seconds : songDuration());
  $('#tp-mixer').classList.toggle('open', !$('#mixer').hidden);
  $('#tp-mixer').disabled = !pt.tracks.length;
  let status = busy ? loadStatusText() : '';
  // the Multitrack button shows the download while the Mixdown stands in
  const mb = $('#tp-modes .mode[data-mode="multi"]');
  if (mb) { mb.classList.toggle('pending', pt.mode === 'multi' && mode !== 'multi'); const ld = pt.mode === 'multi' && mode !== 'multi' && multiLoading(); mb.classList.toggle('loading', ld); mb.style.setProperty('--p', ld ? loadPct() / 100 : 0); }
  const rs = room.code ? roomStatusText() : '';
  if (rs) status = rs;
  $('#tp-status').textContent = status;
  document.body.classList.toggle('following', room.following);
}

function loadPct() {
  const want = pt.tracks.filter(audible);
  if (!want.length) return 0;
  return Math.round(want.reduce((a, t) => a + (t.buffer || t.failed ? 1 : (t.progress || 0) * 0.95), 0) / want.length * 100);
}
function loadStatusText() {
  return engineMode() === 'mix' && pt.mode === 'multi' ? `Loading the multitrack… ${loadPct()}% (the Mixdown plays meanwhile)` : `Loading tracks… ${loadPct()}%`;
}
function renderLoadStatus() {
  if (room.code) return;
  if (multiLoading() || pt.tracks.some((t) => audible(t) && t.loading)) $('#tp-status').textContent = loadStatusText();
  const mb = $('#tp-modes .mode[data-mode="multi"]');
  if (mb && pt.mode === 'multi' && engineMode() !== 'multi' && multiLoading()) mb.style.setProperty('--p', loadPct() / 100);
  const hd = $('#mx-loadpct'); if (hd) hd.textContent = `${loadPct()}%`;
}

function tick() {
  try { anaTick(); } catch (e) { /* analytics never breaks playback */ }
  const s = state.song;
  if (s) {
    const pos = heardPosition();
    const dur = room.following ? (room.anchor?.duration || s.duration_seconds) : songDuration();
    checkSongEnd();
    $('#tp-pos').textContent = fmt(pos);
    if (!seeking) $('#tp-seek').value = dur ? Math.round((pos / dur) * 1000) : 0;
    liveChips(pos);
    lyricsFit();
    lyricsUpdate(pos);
    if (!$('#mixer').hidden) meters();
    if ((engineIsPlaying() ? 1 : 0) !== tick.wasPlaying) { tick.wasPlaying = engineIsPlaying() ? 1 : 0; renderTransport(); }
  }
  $('#offline-card').addEventListener('click', (e) => {
    const all = state.songs.map((x) => x.slug);
    if (e.target.id === 'off-mix') offlineDownload(all);
    if (e.target.id === 'off-all') offlineDownload(all, { everything: true });
    if (e.target.id === 'off-update') offlineDownload(all, { onlyUpdates: true });
    if (e.target.id === 'off-stop' && offline.job) offline.job.cancelled = true;
    if (e.target.id === 'off-clear') offlineClear();
  });
  window.addEventListener('online', async () => { roomWake(); renderOfflineBanner(); if (state.member) { await loadData(); renderOfflineBanner(); renderOfflinePanel(); } });
  window.addEventListener('offline', () => { renderOfflineBanner(); renderOfflinePanel(); });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker', e));
    // Also put what this page is running into the app cache, so the very first
    // visit already opens with no connection.
    window.addEventListener('load', () => setTimeout(async () => {
      try {
        const cache = await caches.open('wc-app-shell-v1');
        const urls = new Set([new URL('./', location.href).href, new URL('index.html', location.href).href, new URL('vendor/lamejs.js', location.href).href]);
        for (const e of performance.getEntriesByType('resource')) { const u = new URL(e.name); if ((u.origin === location.origin && u.pathname.startsWith(new URL('./', location.href).pathname) && !u.pathname.endsWith('sw.js')) || u.hostname === 'esm.sh') urls.add(u.href); }
        for (const el of document.querySelectorAll('script[src], link[rel=stylesheet][href], link[rel~=icon][href]')) urls.add(new URL(el.src || el.href, location.href).href);
        await Promise.all([...urls].map((u) => cache.match(u).then((hit) => hit || cache.add(u)).catch(() => {})));
      } catch { /* ignore */ }
    }, 3000));
  }
  requestAnimationFrame(tick);
}

function liveChips(pos) {
  const s = state.song; const ly = s?.lyrics || {};
  const key = (ly.keys || []).filter((k) => k.t <= pos + 0.05).pop()?.key || s?.song_key;
  const bpm = (ly.tempo || []).filter((p) => p[0] <= pos + 0.05).pop()?.[1] || s?.bpm;
  // Just the key that is playing now (Aaron, 29 Nov): no "(from …)", no colour change.
  $('#tp-key').textContent = key ? `Key ${key}` : '';
  $('#tp-bpm').textContent = bpm ? `${Math.round(bpm * 10) / 10} BPM` : '';
  // bar.beat from the tempo map (seconds -> beats)
  const tempo = ly.tempo?.length ? ly.tempo : (bpm ? [[0, bpm]] : null);
  if (tempo) {
    let beats = 0;
    for (let i = 0; i < tempo.length; i++) {
      const [t0, b0] = tempo[i]; const t1 = i + 1 < tempo.length ? tempo[i + 1][0] : Infinity;
      if (pos <= t0) break;
      beats += (Math.min(pos, t1) - t0) * b0 / 60;
    }
    $('#tp-bar').textContent = `Bar ${barBeat(beats, ly.meters?.length ? ly.meters : [[0, ly.sig?.[0] || 4, ly.sig?.[1] || 4]])}`;
  } else $('#tp-bar').textContent = '';
}

// Song-relative Bar.Beat as AbleSet / Live show it, following meter changes. `beats` are
// quarter notes from the song start; meters = [[start beat, numerator, denominator], ...].
// The beat counts in the meter's own unit (6/8 counts 1-6 in eighths, 2/4 counts 1-2).
function barBeat(beats, meters) {
  let bar = 0;
  for (let i = 0; i < meters.length; i++) {
    const [at, num, den] = meters[i];
    const unit = 4 / den;                         // quarter notes per counted beat
    const barLen = num * unit;
    const next = i + 1 < meters.length ? meters[i + 1][0] : Infinity;
    if (beats + 1e-6 < next) {
      const units = Math.floor((beats - at) / unit + 1e-6);   // 7.9999999 at a downbeat is beat 8
      return `${bar + Math.floor(units / num) + 1}.${(units % num) + 1}`;
    }
    bar += Math.ceil((next - at) / barLen - 1e-6);   // a partial bar before a change still counts as one
  }
  return '1.1';
}

// ------------------------------------------------------------------ mixer
function renderMixer() {
  const box = $('#mixer');
  if (box.hidden) return;
  if (!pt.tracks.length) { box.innerHTML = '<div class="mx-head">No separate tracks for this song.</div>'; return; }
  box.classList.toggle('idle', engineMode() !== 'multi');
  const head = engineMode() === 'multi' ? '' : pt.mode === 'multi' && multiLoading()
    ? ' · loading the multitrack <b id="mx-loadpct">' + loadPct() + '%</b> — the Mixdown plays meanwhile'
    : ' · the Mixdown is playing — <button class="btn small" id="mx-use">Use the Multitrack</button>';
  box.innerHTML = `<div class="mx-head"><span class="mx-head-text"><b>Mixer</b>${head}</span><button class="btn small" id="mx-reset">Reset</button></div>`
    + pt.tracks.map((t, i) => `<div class="mx-row" data-slug="${esc(t.slug)}"></div><div class="mx-meter" data-meter="${i}"><span><i></i></span></div>`).join('');
  pt.tracks.forEach(renderMixerRow);
}
const mixerSub = (t) => (t.failed ? 'failed — tap On to retry' : t.loading ? `loading ${Math.round((t.progress || 0) * 100)}%` : t.buffer ? (t.kind === 'stem' ? 'stem' : t.kind === 'cue' ? 'cue' : t.kind === 'part' ? 'part' : '') : 'not loaded');
// Only the small status text, so a fader being dragged is never rebuilt under the finger.
function renderMixerSub(t) {
  const el = $(`#mixer .mx-row[data-slug="${CSS.escape(t.slug)}"] .mx-name small`);
  if (el) el.textContent = mixerSub(t);
}
function renderMixerRow(t) {
  const row = $(`#mixer .mx-row[data-slug="${CSS.escape(t.slug)}"]`);
  if (!row) return;
  const m = mixerSetting(t.slug, t.kind);
  const sub = mixerSub(t);
  row.classList.toggle('muted-row', !audible(t));
  row.innerHTML = `<span class="mx-color" style="background:${esc(t.color || '#888')}"></span>
    <span class="mx-name">${esc(t.label)}<small>${esc(sub)}</small></span>
    <button class="mx-on ${m.on ? 'lit' : ''}" data-act="on" title="Track on/off">${m.on ? 'On' : 'Off'}</button>
    <button class="mx-solo ${m.solo ? 'lit' : ''}" data-act="solo" title="Solo">S</button>
    <input class="mx-fader" type="range" min="-40" max="6" step="0.5" value="${m.vol}" data-act="vol" aria-label="${esc(t.label)} volume">
    <span class="mx-db">${m.vol <= -40 ? '-∞' : (m.vol > 0 ? '+' : '') + m.vol} dB</span>`;
}
function mixerAction(slug, act, value) {
  const t = pt.tracks.find((x) => x.slug === slug); if (!t) return;
  const m = mixerSetting(slug, t.kind);
  if (act === 'on') { m.on = !m.on; if (t.failed && m.on) t.failed = null; }
  if (act === 'solo') m.solo = !m.solo;              // additive: each S joins or leaves the solo group
  if (act === 'vol') m.vol = Number(value) <= -40 ? -60 : Number(value);
  applyGains();
  for (const x of pt.tracks) { if (audible(x) && !x.buffer && !x.loading && (engineMode() === 'multi' || multiLoading())) ensureTrack(x); }
  if (act === 'vol') { const row = $(`#mixer .mx-row[data-slug="${CSS.escape(slug)}"] .mx-db`); if (row) row.textContent = `${m.vol <= -40 ? '-∞' : (m.vol > 0 ? '+' : '') + m.vol} dB`; }
  else pt.tracks.forEach(renderMixerRow);
  renderTransport();
}
// Meters as TSP Work: peak level in dBFS (-48 to 0 dB across the bar), about 25 times a
// second. The green-yellow-red fill always spans the whole meter (so yellow and red only
// show when the level really reaches them); a cover slides off it to show the level.
const meterBuf = new Float32Array(512);
let meterAt = 0;
function meters() {
  const now = performance.now();
  if (now - meterAt < 40) return;
  meterAt = now;
  const live = engineMode() === 'multi' && pt.playing;
  pt.tracks.forEach((t, i) => {
    const bar = $(`#mixer [data-meter="${i}"] span`); if (!bar) return;
    let shown = 0, hot = false;
    if (live && t.analyser && t.src && audible(t)) {
      t.analyser.getFloatTimeDomainData(meterBuf);
      let peak = 0; for (let k = 0; k < meterBuf.length; k++) { const v = Math.abs(meterBuf[k]); if (v > peak) peak = v; }
      const dbfs = peak > 0 ? 20 * Math.log10(peak) : -60;
      shown = Math.max(0, Math.min(1, (dbfs + 48) / 48));
      hot = dbfs > -1;
    }
    const cover = (1 - shown).toFixed(3);
    if (bar.dataset.cover !== cover) { bar.dataset.cover = cover; bar.firstElementChild.style.transform = `scaleX(${cover})`; }
    if (hot !== bar.classList.contains('hot')) bar.classList.toggle('hot', hot);
  });
}

// ------------------------------------------------------------------ lyrics
const LY_SIZES = ['S', 'M', 'L', 'XL'];
let lyLines = [], lySections = [], lyCurrent = -1, lyCurrentSec = -1, lyricsJumpScroll = false, lyTouchedAt = 0;

function lyricsTrackChoice(song) {
  const tracks = song?.lyrics?.tracks || [];
  // what was picked in this visit, otherwise the device's default (Musician: Chords, Singer/Other: Lyrics)
  const want = sget('wc-ly-track', null) || ROLE_TRACK[deviceRole()] || 'lyrics';
  return tracks.find((t) => t.slug === want) || tracks.find((t) => t.slug === 'lyrics') || tracks[0] || null;
}
// ---- Lyrics drawn exactly as TSP Work draws them (its "AbleSet look", ported read-only from
// tsp-band-app-live app.js 28 Nov 2026): chords above the words in small boxes, "[Key:] [E]" as
// "Key:  E", "\" line breaks, (notes), **bold**/*italic*, [colour] at the start of a clip, sections
// as pills in the clip colour, count dots under a section while nothing is on the track, line
// colours from the set (very dark ones lifted to read on black). No White Christmas theme here.
const ABLESET_COLORS = { gray: '#9ca3af', red: '#f87171', orange: '#fb923c', amber: '#fbbf24', yellow: '#facc15', lime: '#a3e635', green: '#4ade80', emerald: '#34d399', teal: '#2dd4bf', cyan: '#22d3ee', sky: '#38bdf8', blue: '#60a5fa', indigo: '#818cf8', violet: '#a78bfa', purple: '#c084fc', fuchsia: '#e879f9', pink: '#f472b6', rose: '#fb7185' };
function lyricInk(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '';
  const n = parseInt(m[1], 16);
  let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.45) {
    const k = Math.min(0.75, (0.45 - lum) / (1 - lum) + 0.15);
    [r, g, b] = [r, g, b].map((v) => Math.round(v + (255 - v) * k));
  }
  return `rgb(${r}, ${g}, ${b})`;
}
function lyricLineMeta(text) {
  let raw = String(text || '').replace(/\[\s*[<>]\s*\]/g, '');
  let color = '';
  const c = /^\s*\[\s*([a-z]+)\s*\]\s*/i.exec(raw);
  if (c && ABLESET_COLORS[c[1].toLowerCase()]) { color = ABLESET_COLORS[c[1].toLowerCase()]; raw = raw.slice(c[0].length); }
  raw = raw.replace(/\[\s*(?:full|scroll)\s*\]/gi, '').replace(/\[img:[^\]]+\]/gi, '');
  return { text: raw, color };
}
function lyricMarkdown(str, md) {
  return String(str || '').split(/(\*\*|\*)/).map((piece) => {
    if (piece === '**') { md.b = !md.b; return ''; }
    if (piece === '*') { md.i = !md.i; return ''; }
    if (!piece) return '';
    const html = esc(piece).replace(/\(([^)]*)\)/g, '<span class="ly-note">($1)</span>');
    return (md.b ? '<b>' : '') + (md.i ? '<i>' : '') + html + (md.i ? '</i>' : '') + (md.b ? '</b>' : '');
  }).join('');
}
function lyricLineHtml(text) {
  let raw = lyricLineMeta(text).text;
  // "[Key:] [E]" (possibly followed by more, e.g. "\ [A-C#/G#] ...") shows as "Key: E".
  let keyHtml = '';
  const keyMatch = raw.match(/^\s*\[Key:\]\s*\[([^\]]+)\]\s*/);
  if (keyMatch) {
    keyHtml = `<span class="ly-key">Key:&nbsp; <b>${esc(keyMatch[1])}</b></span>`;
    raw = raw.slice(keyMatch[0].length);
    if (!raw.trim()) return keyHtml;
    raw = raw.replace(/^\s*\\{1,2}\s*/, '');
    keyHtml += '<span class="ly-br"></span>';
  }
  const parts = [];
  let last = 0, pendingChord = null, m;
  const re = /\[([^\]\s]+)\]/g;
  const pushText = (str) => {
    const pieces = String(str || '').split(/\s*\\{1,2}\s*/);
    pieces.forEach((piece, i) => {
      if (i > 0) { if (pendingChord !== null) { parts.push({ chord: pendingChord, text: '' }); pendingChord = null; } parts.push({ br: true }); }
      if (!piece && pendingChord === null) return;
      parts.push({ chord: pendingChord, text: piece });
      pendingChord = null;
    });
  };
  while ((m = re.exec(raw))) {
    pushText(raw.slice(last, m.index));
    if (pendingChord !== null) parts.push({ chord: pendingChord, text: '' });
    pendingChord = m[1].trim();
    last = re.lastIndex;
  }
  pushText(raw.slice(last));
  if (pendingChord !== null) parts.push({ chord: pendingChord, text: '' });
  const kept = []; let row = [];
  const flush = () => { if (row.some((p) => p.chord != null || String(p.text || '').trim())) { if (kept.length) kept.push({ br: true }); kept.push(...row); } row = []; };
  for (const p of parts) { if (p.br) flush(); else row.push(p); }
  flush();
  const chordOnly = kept.every((p) => p.br || !String(p.text || '').trim());
  const md = { b: false, i: false };
  let rowStart = 0;
  for (let i = 0; i <= kept.length; i += 1) {
    if (i === kept.length || kept[i].br) {
      const r = kept.slice(rowStart, i);
      const noWords = r.every((p) => !String(p.text || '').trim());
      r.forEach((p) => { p.rowChordOnly = noWords; });
      rowStart = i + 1;
    }
  }
  return keyHtml + kept.map((p) => {
    if (p.br) return '<span class="ly-br"></span>';
    const words = lyricMarkdown(p.text, md);
    if (p.chord === null || p.chord === undefined) return `<span class="ly-seg"><span class="ly-word">${words}</span></span>`;
    return `<span class="ly-seg ${chordOnly || p.rowChordOnly ? 'ly-chord-only' : ''}"><span class="ly-chord">${esc(p.chord)}</span><span class="ly-word">${words || '&nbsp;'}</span></span>`;
  }).join('');
}
// Beats between two song times, from the tempo map (for the count dots).
function lyricsBeatsBetween(t0, t1) {
  const map = state.song?.lyrics?.tempo?.length ? state.song.lyrics.tempo : [[0, state.song?.bpm || 120]];
  const bpmAt = (t) => { let bpm = map[0][1]; for (const [pt, v] of map) { if (pt <= t) bpm = v; else break; } return bpm; };
  let beats = 0;
  for (let t = t0; t < t1; t += 0.05) beats += (Math.min(0.05, t1 - t) * bpmAt(t)) / 60;
  return beats;
}
function lyricsDotCount(t0, t1) {
  if (!(t1 > t0)) return 0;
  const beats = lyricsBeatsBetween(t0, t1);
  if (beats < 2.9) return 0;                                  // only gaps of 3 counts or more
  if (beats <= 8.1) return Math.max(1, Math.round(beats));    // one per beat
  return Math.min(4, Math.max(1, Math.round(beats / 4)));     // longer: one per bar, at most four
}
function lyricsDots(box, t) {
  box.querySelectorAll('.ly-dots').forEach((row) => {
    const t0 = Number(row.dataset.t), t1 = Number(row.dataset.t1), dots = row.children;
    const phase = t < t0 ? 'before' : t >= t1 - 0.08 ? 'after' : 'live';
    const lit = phase === 'live' ? Math.floor(((t - t0) / (t1 - t0)) * dots.length) + 1 : 0;
    const key = `${phase}${lit}`;
    if (row.dataset.lit === key) return;
    row.dataset.lit = key;
    [...dots].forEach((dot, i) => dot.classList.toggle('on', i < lit));
    row.classList.toggle('live', phase === 'live');
    row.classList.toggle('gone', phase !== 'live');
  });
}
// ---- Lyric / chord-chart images, as TSP Work (24 Nov 2026, ported 28 Nov). Stored once per file
// in R2 as whitechristmas/lyric-images/<sha1>.<ext> (WhiteChristmasSync uploads them from the
// project's Lyrics folder on Read set). A file never changes, so each one is kept on the device
// (Cache Storage) after its first view and works offline from then on.
const LYRIC_IMG_CACHE = 'wc-lyric-images-v1';
const LYRIC_IMG_TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
const lyricImages = { urls: new Map(), loading: new Map(), signed: new Map() };
const lyricImageCacheKey = (h) => `https://wc-offline.local/lyric-image/${h}`;
async function lyricImageSign(list) {
  const want = list.filter((img) => !lyricImages.signed.has(img.h) || lyricImages.signed.get(img.h).until < Date.now());
  if (!want.length) return;
  const data = await fn({ action: 'lyric_image_urls', images: want.map((img) => ({ h: img.h, x: img.x || 'png' })) });
  for (const [h, url] of Object.entries(data.urls || {})) lyricImages.signed.set(h, { url, until: Date.now() + 11 * 3600 * 1000 });
}
// A blob: URL for one image (memory, then the device, then R2).
async function lyricImageUrl(h, x = 'png', batch = null) {
  if (lyricImages.urls.has(h)) return lyricImages.urls.get(h);
  if (lyricImages.loading.has(h)) return lyricImages.loading.get(h);
  const job = (async () => {
    let blob = null;
    try { const hit = await (await caches.open(LYRIC_IMG_CACHE)).match(lyricImageCacheKey(h)); if (hit) blob = await hit.blob(); } catch { /* no cache */ }
    if (!blob) {
      await lyricImageSign(batch || [{ h, x }]);
      const signed = lyricImages.signed.get(h);
      if (!signed) throw new Error('not uploaded yet');
      const res = await fetch(signed.url);
      if (!res.ok) throw new Error(res.status === 404 ? 'not uploaded yet' : `download failed (${res.status})`);
      blob = new Blob([await res.arrayBuffer()], { type: LYRIC_IMG_TYPES[x] || 'image/png' });
      try { await (await caches.open(LYRIC_IMG_CACHE)).put(lyricImageCacheKey(h), new Response(blob, { headers: { 'Content-Type': blob.type } })); } catch { /* storage full: still shown */ }
    } else if (!blob.type) blob = new Blob([blob], { type: LYRIC_IMG_TYPES[x] || 'image/png' });
    const url = URL.createObjectURL(blob);
    lyricImages.urls.set(h, url);
    return url;
  })();
  lyricImages.loading.set(h, job);
  try { return await job; } finally { lyricImages.loading.delete(h); }
}
function lyricImagesOf(lyrics) {
  const seen = new Map();
  for (const track of lyrics?.tracks || []) for (const line of track.lines || []) if (line.img?.h) seen.set(line.img.h, { h: line.img.h, x: line.img.x || 'png' });
  return [...seen.values()];
}
// Fills every image placeholder under root; fetches the song's other images too, so the
// charts are on the device before they are needed.
function lyricImagesHydrate(root) {
  const all = lyricImagesOf(state.song?.lyrics);
  for (const el of root?.querySelectorAll('img[data-lyimg]') || []) {
    if (el.src) continue;
    lyricImageUrl(el.dataset.lyimg, el.dataset.lyimgX || 'png', all).then((url) => { el.src = url; el.closest('.ly-img-box, .ly-stage-page')?.classList.add('loaded'); }).catch((err) => {
      const box = el.closest('.ly-img-box, .ly-stage-page');
      if (box) { box.classList.add('ly-img-missing'); box.insertAdjacentHTML('beforeend', `<span>${esc(el.alt || 'Image')}: ${esc(err.message || 'not available')}</span>`); }
    });
  }
  all.forEach((img, i) => setTimeout(() => lyricImageUrl(img.h, img.x, all).catch(() => {}), 400 + i * 60));
}
const imgMissingHtml = (p) => `<div class="ly-img-missing"><span>Image not found: ${esc(p || '')}</span><small>Put it in the project's Lyrics folder, then Read set on the MacBook.</small></div>`;
function lyricImageHtml(line) {
  const img = line.img;
  if (!img?.h) return `<div class="ly-img-box">${imgMissingHtml(img?.p)}</div>`;
  return `<div class="ly-img-box"><img alt="${esc(img.p || '')}" data-lyimg="${esc(img.h)}" data-lyimg-x="${esc(img.x || 'png')}" draggable="false"></div>`;
}
// A track of pictures (e.g. "Chord Chart +LYRICS"), shown like AbleSet (TSP Work's sheet tracks):
// one continuous list - section name · count dots · page - scrolled so the current item sits in
// the middle of the box; a page is as tall as the box and fills it, never stretched or cropped.
function lyricsIsSheetTrack(track) {
  if (!track) return false;
  return !!track.attrs?.full || /sheet|chart/i.test(track.label || '') || (track.lines || []).some((line) => line.img || /\[img:/i.test(line.text || ''));
}
function lyricsStageItems(song, track) {
  const lines = (track?.lines || []).map((line, i) => ({ line, i })).sort((a, b) => a.line.t - b.line.t);
  const sections = (song.lyrics?.sections || []).slice().sort((a, b) => a.t - b.t);
  const duration = Number(song.duration_seconds) || songDuration() || 0;
  const items = [];
  const emit = (group, start, end) => {
    let cursor = start;
    for (const { line, i } of group) {
      if (lyricsDotCount(cursor, line.t)) items.push({ type: 'dots', t: cursor, t1: line.t });
      items.push({ type: 'page', t: line.t, e: line.e, i, line });
      cursor = Math.max(cursor, Number(line.e));
    }
    if (lyricsDotCount(cursor, end)) items.push({ type: 'dots', t: cursor, t1: end });
  };
  const inRange = (a, b) => lines.filter(({ line }) => line.t >= a - 0.05 && line.t < b - 0.05);
  if (!sections.length) { emit(lines, 0, duration); return items; }
  if (sections[0].t > 0.05) emit(inRange(-Infinity, sections[0].t), 0, sections[0].t);
  sections.forEach((sec, k) => {
    const end = sections[k + 1]?.t ?? duration;
    items.push({ type: 'section', t: sec.t, name: sec.name, c: sec.c });
    emit(inRange(sec.t, end), sec.t, end);
  });
  return items;
}
function lyricsStageHtml(song, track) {
  const scrollAll = !!track?.attrs?.scroll;
  return `<div class="ly-stage-list">${lyricsStageItems(song, track).map((it, k) => {
    if (it.type === 'section') return `<div class="ly-stage-item ly-stage-sec" data-stage-item="${k}" data-t="${it.t}"><span class="ly-stage-section" style="--sec-color:${/^#[0-9a-f]{6}$/i.test(it.c || '') ? it.c : '#2f4f7a'}">${esc(it.name)}</span></div>`;
    if (it.type === 'dots') return `<div class="ly-stage-item ly-stage-gaprow" data-stage-item="${k}" data-t="${it.t}"><div class="ly-dots ly-stage-dots" data-t="${it.t}" data-t1="${it.t1}">${'<span class="ly-dot"></span>'.repeat(lyricsDotCount(it.t, it.t1))}</div></div>`;
    const img = it.line.img;
    const scroll = scrollAll || /\[\s*scroll\s*\]/i.test(it.line.text || '');
    const body = img
      ? (img.h ? `<img data-lyimg="${esc(img.h)}" data-lyimg-x="${esc(img.x || 'png')}" alt="${esc(img.p || '')}" draggable="false">` : imgMissingHtml(img.p))
      : `<div class="ly-stage-text">${lyricLineHtml(it.line.text)}</div>`;
    return `<div class="ly-stage-item ly-stage-page${scroll ? ' ly-stage-scroll' : ''}" data-stage-item="${k}" data-t="${it.t}" data-e="${it.e}">${body}</div>`;
  }).join('')}</div>`;
}
function lyricsStageTick(box, t, force) {
  lyricsDots(box, t);
  const items = box._stageEls || [];
  if (!items.length) return;
  // What is current: the page playing, else the dots of the gap we are in, else the last thing that
  // has started (or the first, before the song).
  let cur = items.find((el) => el.classList.contains('ly-stage-page') && Number(el.dataset.t) <= t + 0.05 && t < Number(el.dataset.e));
  if (!cur) cur = items.find((el) => { const d = el.querySelector('.ly-stage-dots'); return d && Number(d.dataset.t) <= t + 0.05 && t < Number(d.dataset.t1) - 0.05; });
  if (!cur) cur = [...items].reverse().find((el) => Number(el.dataset.t) <= t + 0.05) || items[0];
  const k = Number(cur.dataset.stageItem);
  if (force || box.dataset.stageCur !== String(k)) {
    box.dataset.stageCur = String(k);
    items.forEach((el, j) => { el.classList.toggle('current', j === k); el.classList.toggle('past', j < k); el.classList.toggle('next', j > k); });
    scrollLyricsTo(cur, { center: true });
  }
  // [scroll] pages run from their top to their bottom while the clip plays.
  if (cur.classList.contains('ly-stage-scroll') && cur.classList.contains('ly-stage-page') && Date.now() - lyTouchedAt > 4000) {
    const sc = $('#lyrics-scroll');
    const p = Math.max(0, Math.min(1, (t - Number(cur.dataset.t)) / Math.max(0.05, Number(cur.dataset.e) - Number(cur.dataset.t))));
    const top = cur.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const goal = Math.round(top + p * Math.max(0, cur.offsetHeight - sc.clientHeight));
    if (Math.abs(sc.scrollTop - goal) > 1) { cancelAnimationFrame(lyScrollAnim); sc.scrollTop = goal; }
  }
}

function renderLyrics() {
  const song = state.song, box = $('#lyrics');
  const tracks = (song?.lyrics?.tracks || []).filter((t) => t.lines?.length);
  const cur = lyricsTrackChoice(song);
  $('#ly-tracks').innerHTML = tracks.map((t) => `<button class="ly-chip ${t === cur ? 'active' : ''}" data-ly="${esc(t.slug)}"><i style="background:${esc(t.color || '#888')}"></i>${esc(t.label)}</button>`).join('');
  lyLines = []; lySections = []; lyCurrent = -1; lyCurrentSec = -1;
  const stage = !!song && lyricsIsSheetTrack(cur);
  box.className = `lyrics ly-track-${cur?.slug || 'none'}${stage ? ' ly-sheet-stage' : ''}`;
  $('#lyrics-scroll')?.classList.toggle('sheet-on', !!stage);   // for browsers without :has()
  box._stageEls = null; box.dataset.stageCur = '';
  if (!song) { box.innerHTML = '<div class="ly-empty">Choose a song.</div>'; return; }
  if (stage) {
    box.innerHTML = lyricsStageHtml(song, cur);
    box._lineEls = []; box._secEls = [];
    box._stageEls = $$('[data-stage-item]', box);
    lyricsFit();
    $('#lyrics-scroll').scrollTop = 0;
    lyricsJumpScroll = true;
    lyricImagesHydrate(box);
    return;
  }
  // Sections and lines merged by time. A line goes under the section holding most of its clip;
  // [>] in the clip forces it under the later section, [<] under the earlier one.
  const items = [];
  const sections = (song.lyrics?.sections || []).slice().sort((a, b) => a.t - b.t);
  sections.forEach((sec, k) => items.push({ type: 'section', t: sec.t, at: sec.t, rank: 1, name: sec.name, c: sec.c, k }));
  const lines = (cur?.lines || []).slice().sort((a, b) => a.t - b.t);
  lines.forEach((line, i) => {
    const text = String(line.text || '');
    const forceNext = /\[\s*>\s*\]/.test(text), forcePrev = /\[\s*<\s*\]/.test(text);
    const end = Number.isFinite(line.e) ? line.e : line.t;
    const boundary = sections.find((sec) => sec.t >= line.t - 0.01 && sec.t < end - 0.01);
    let at = line.t, rank = 2;
    if (boundary) {
      const inNext = forceNext ? true : forcePrev ? false : (end - boundary.t) > (boundary.t - line.t);
      at = boundary.t; rank = inNext ? 2 : 0;
    }
    items.push({ type: 'line', t: line.t, e: line.e, at, rank, text, c: line.c, i });
  });
  items.sort((a, b) => a.at - b.at || a.rank - b.rank || a.t - b.t);
  const all = [];
  items.forEach((it, i) => {
    all.push(it);
    if (it.type !== 'section') return;
    const nextT = items[i + 1]?.t ?? (song.duration_seconds || it.t);
    const n = lyricsDotCount(it.t, nextT);
    if (n) all.push({ type: 'dots', t: it.t, t1: nextT, n });
  });
  lyLines = lines; lySections = sections;
  let html = `<div class="ly-title">${esc(songTitle(song))}</div>`;
  for (const it of all) {
    if (it.type === 'dots') html += `<div class="ly-dots" data-t="${it.t}" data-t1="${it.t1}">${'<span class="ly-dot"></span>'.repeat(it.n)}</div>`;
    else if (it.type === 'section') html += `<div class="ly-section" data-s="${it.k}" data-t="${it.t}"${/^#[0-9a-f]{6}$/i.test(it.c || '') ? ` style="--sec-color:${it.c}"` : ''}>${esc(it.name)}</div>`;
    else {
      const meta = lyricLineMeta(it.text);
      const ink = meta.color || lyricInk(it.c);
      const line = lines[it.i];
      html += line?.img
        ? `<div class="ly-line ly-img-line" data-i="${it.i}" data-t="${it.t}">${lyricImageHtml(line)}</div>`
        : `<div class="ly-line" data-i="${it.i}" data-t="${it.t}"${ink ? ` style="--ly-ink:${ink}"` : ''}>${lyricLineHtml(it.text)}</div>`;
    }
  }
  if (!lines.length && !sections.length) html += '<div class="ly-empty">No lyrics for this song.</div>';
  box.innerHTML = html;
  box._lineEls = lines.map((_, i) => box.querySelector(`.ly-line[data-i="${i}"]`));
  box._secEls = sections.map((_, k) => box.querySelector(`.ly-section[data-s="${k}"]`));
  $('#lyrics-scroll').scrollTop = 0;
  lyricsJumpScroll = true;
  lyricImagesHydrate(box);
}
function lyricsUpdate(pos) {
  const box = $('#lyrics'); const els = box._lineEls || [];
  if (box._stageEls) { lyricsStageTick(box, pos, lyricsJumpScroll); lyricsJumpScroll = false; return; }
  lyricsDots(box, pos);
  let idx = -1;
  for (let i = 0; i < lyLines.length; i++) { if (lyLines[i].t <= pos + 0.05) idx = i; else break; }
  const inside = idx >= 0 && pos < lyLines[idx].e;
  const cur = inside ? idx : -1;
  const next = inside ? -1 : idx + 1 < lyLines.length ? idx + 1 : -1;
  let sec = -1; for (let i = 0; i < lySections.length; i++) if (lySections[i].t <= pos + 0.05) sec = i;
  if (cur !== lyCurrent || next !== lyUpdateNext || lyricsJumpScroll) {
    els.forEach((el, i) => { if (!el) return; el.classList.toggle('current', i === cur); el.classList.toggle('next', i === next); el.classList.toggle('past', i < (cur >= 0 ? cur : next >= 0 ? next : lyLines.length)); });
    lyCurrent = cur; lyUpdateNext = next;
    const target = els[cur >= 0 ? cur : next] || (box._secEls || [])[sec];
    if (target) scrollLyricsTo(target);
  }
  // The section under the playhead is marked only while no line is live (as TSP Work).
  const showSec = cur < 0 ? sec : -1;
  if (showSec !== lyCurrentSec) {
    (box._secEls || []).forEach((el, i) => el?.classList.toggle('current', i === showSec));
    lyCurrentSec = showSec;
  }
  lyricsJumpScroll = false;
}
let lyUpdateNext = -1, lyScrollAnim = null;
// Puts a line about a third of the way down the lyrics box (same as TSP Work).
// Measured with getBoundingClientRect so it is right whatever the page layout,
// zoom or device; only the lyrics box scrolls, never the page.
function scrollLyricsTo(el, place) {
  const instant = lyricsJumpScroll;
  if (!instant && Date.now() - lyTouchedAt < 4000) return;   // the reader scrolled by hand: wait 4 s
  const sc = $('#lyrics-scroll');
  if (!sc || !sc.clientHeight) return;
  const at = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
  const top = place?.center ? at + el.offsetHeight / 2 - sc.clientHeight / 2 : at - sc.clientHeight * 0.35;
  const goal = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, Math.round(top)));
  if (Math.abs(sc.scrollTop - goal) < 2) return;
  cancelAnimationFrame(lyScrollAnim);
  if (instant) { sc.scrollTop = goal; return; }
  // iPhone/iPad: Safari's own smooth scrolling is the reliable way to glide there.
  if (PHONE && 'scrollBehavior' in document.documentElement.style) { sc.scrollTo({ top: goal, behavior: 'smooth' }); return; }
  const from = sc.scrollTop, dist = goal - from;
  const dur = Math.min(900, 420 + Math.abs(dist) * 0.6);
  const t0 = performance.now();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const step = (now) => {
    if (Date.now() - lyTouchedAt < 300) return;   // the reader took over
    const k = Math.min(1, (now - t0) / dur);
    sc.scrollTop = from + dist * ease(k);
    if (k < 1) lyScrollAnim = requestAnimationFrame(step);
  };
  lyScrollAnim = requestAnimationFrame(step);
}
// The lyrics box always ends just above the playback bar, and the space above
// the first line / below the last is sized to the box (not the screen), so the
// current line can sit a third of the way down on the page and in full screen.
function lyricsFit() {
  const sc = $('#lyrics-scroll'), box = $('#lyrics');
  if (!sc || !box || $('#view-practice').hidden) return;
  let h;
  if (document.body.classList.contains('fs')) h = window.innerHeight;
  else {
    // Sized from where the box sits with the page scrolled to the top (not where it is now),
    // so the box doesn't grow while the page scrolls and the Offline audio card stays reachable.
    const bar = $('#transport');
    const barH = bar && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect().height : 0;
    const topInPage = sc.getBoundingClientRect().top + window.scrollY;
    h = Math.round(Math.max(260, window.innerHeight - barH - 12 - topInPage));
  }
  if (Math.abs(sc.offsetHeight - h) > 2) sc.style.height = `${h}px`;
  const boxH = sc.clientHeight;
  if (boxH && sc._lyBoxH !== boxH) { sc._lyBoxH = boxH; sc.style.setProperty('--ly-box-h', `${boxH}px`); lyricsJumpScroll = true; }
  const stage = box.classList.contains('ly-sheet-stage');
  const padTop = stage ? '0px' : `${Math.round(h * 0.18)}px`, padBottom = stage ? '0px' : `${Math.round(h * 0.62)}px`;
  if (box.style.paddingTop !== padTop) box.style.paddingTop = padTop;
  if (box.style.paddingBottom !== padBottom) box.style.paddingBottom = padBottom;
}
function setLySize(sz) {
  LY_SIZES.forEach((s) => document.body.classList.remove(`ly-${s}`));
  document.body.classList.add(`ly-${sz}`); lset('wc-ly-size', sz); lyricsJumpScroll = true;
}

// full screen
let fsTimer = 0;
function toggleFs(on = !document.body.classList.contains('fs')) {
  document.body.classList.toggle('fs', on);
  document.body.classList.remove('fs-quiet');
  if (on) { try { document.documentElement.requestFullscreen?.(); } catch { /* iPhone */ } fsPoke(); }
  else { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* fine */ } }
  $('#btn-fs').classList.toggle('on', on); $('#btn-fs').innerHTML = on ? ICONS.fsExit : ICONS.fsEnter;
  lyricsFit(); lyricsJumpScroll = true;
}
function fsPoke() {
  document.body.classList.remove('fs-quiet');
  clearTimeout(fsTimer);
  if (document.body.classList.contains('fs')) fsTimer = setTimeout(() => { if (engineIsPlaying() && $('#mixer').hidden) document.body.classList.add('fs-quiet'); }, 3000);
}

// ------------------------------------------------------------------ group practice (rooms)
// One device plays (the host); the others follow its playhead for the lyrics and can drive
// its transport. Supabase Realtime broadcast; clocks matched by round trips (shortest wins).
// The connection is watched every second: a dropped or silent channel is rebuilt by itself
// (phones drop the socket when the screen locks or the network changes), a follower never
// runs on past the host's last message, and the host moves on to the next song at the end.
const room = {
  code: null, channel: null, host: false, following: false, anchor: null, offset: 0, bestRtt: Infinity, syncMs: null,
  members: 0, hostName: '', device: sget('wc-device', null) || Math.random().toString(36).slice(2, 10), lastSend: 0, pingTimer: 0, sendTimer: 0, lastHostSeen: 0,
  gen: 0, status: '', connectAt: 0, retry: 0, reconnectTimer: 0, watchTimer: 0, lastHello: 0, hostPresent: false, presenceAt: 0,
  endMode: lget('wc-room-end', 'next'), autoAt: 0, autoTimer: 0, autoSong: null, barKey: '',
};
sset('wc-device', room.device);
const roomCodeGen = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const ROOM_STALE_MS = 3000;        // a follower stops moving on when the host is silent this long
const ROOM_AUTO_MS = 5000;         // "Play the next song": countdown before it starts

async function roomOpen(code, host) {
  anaEvent('room', { action: host ? 'create' : 'join', code });
  await roomLeave(true);
  room.code = code; room.host = host; room.following = !host; room.anchor = null; room.offset = 0; room.bestRtt = Infinity; room.syncMs = null;
  room.lastHostSeen = 0; room.retry = 0; room.hostPresent = false; room.presenceAt = 0; room.members = 0; roomCancelAuto(true);
  sset('wc-room', { code, host });
  clearInterval(room.pingTimer); clearInterval(room.sendTimer); clearInterval(room.watchTimer);
  if (!host) {
    room.pingTimer = setInterval(roomPing, 4000);
    enginePauseLocal(); stopSources();
  } else room.sendTimer = setInterval(() => roomHostSend(false), 500);
  room.watchTimer = setInterval(roomWatch, 1000);
  await roomConnect();
  renderRoomBar(); renderTransport(); renderMixer(); wakeLockUpdate();
  if (!host) $('#mixer').hidden = true;
}
// (Re)build the realtime channel. Each build has its own number, so late messages or
// status changes from an old channel are ignored.
async function roomConnect() {
  const gen = ++room.gen;
  clearTimeout(room.reconnectTimer); room.reconnectTimer = 0;
  const old = room.channel; room.channel = null;
  if (old) { try { await db.removeChannel(old); } catch { /* gone */ } }
  if (gen !== room.gen || !room.code) return;
  const ch = db.channel(`wc-room-${room.code}`, { config: { broadcast: { self: false }, presence: { key: room.device } } });
  room.channel = ch; room.status = 'joining'; room.connectAt = Date.now();
  const on = (event, f) => ch.on('broadcast', { event }, ({ payload }) => { if (gen === room.gen) f(payload || {}); });
  on('state', roomOnState);
  // answered from the event itself (not a timer), so a host tab in the background still replies
  on('ping', (p) => { if (room.host) { ch.send({ type: 'broadcast', event: 'pong', payload: { ...p, th: Date.now() } }); roomHostSend(true); } });
  on('pong', roomOnPong);
  on('cmd', roomOnCmd);
  on('hello', () => roomHostSend(true));
  on('bye', () => { if (room.following) { toast('The host ended the room.'); roomLeave(); } });
  ch.on('presence', { event: 'sync' }, () => {
    if (gen !== room.gen) return;
    const ps = Object.values(ch.presenceState()).flat();
    room.members = Object.keys(ch.presenceState()).length;
    room.hostPresent = ps.some((m) => m.host);
    room.presenceAt = Date.now();
    renderRoomBar();
  });
  ch.subscribe(async (status) => {
    if (gen !== room.gen) return;
    room.status = status;
    if (status === 'SUBSCRIBED') {
      if (room.retry) anaEvent('room', { action: 'reconnected', code: room.code, role: room.host ? 'host' : 'follower', tries: room.retry });
      room.retry = 0;
      try { await ch.track({ name: state.member?.name, host: room.host }); } catch { /* presence is optional */ }
      if (room.host) roomHostSend(true);
      else { roomHello(); roomPing(); }
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') roomScheduleReconnect();
    renderRoomBar(); renderTransport();
  });
}
function roomScheduleReconnect(now) {
  if (!room.code || room.reconnectTimer) return;
  const wait = now ? 0 : Math.min(10000, 1000 * 2 ** room.retry);
  room.retry += 1;
  room.status = 'reconnecting';
  room.reconnectTimer = setTimeout(() => {
    room.reconnectTimer = 0;
    if (!room.code) return;
    anaEvent('room', { action: 'reconnect', code: room.code, role: room.host ? 'host' : 'follower', try: room.retry, quiet_ms: room.lastHostSeen ? Date.now() - room.lastHostSeen : null });
    roomConnect();
  }, wait);
  renderRoomBar(); renderTransport();
}
const roomJoined = () => room.channel?.state === 'joined';
const roomStale = () => room.following && (!room.lastHostSeen || Date.now() - room.lastHostSeen > ROOM_STALE_MS);
// Every second: notice a dead or silent channel and rebuild it; the host also checks for
// the end of the song here, because the frame loop stops when its tab is in the background.
function roomWatch() {
  if (!room.code) return;
  const now = Date.now();
  const joined = roomJoined();
  if (!joined && !room.reconnectTimer && now - room.connectAt > 8000) roomScheduleReconnect();
  if (room.host) { checkSongEnd(); roomHostSend(false); }
  else if (joined) {
    const quiet = room.lastHostSeen ? now - room.lastHostSeen : now - room.connectAt;
    if (quiet > 2500 && now - room.lastHello > 3000) roomHello();
    // joined, the host is in the room, and still nothing arrives: the socket is half-dead
    const hostThere = room.hostPresent || !room.presenceAt;
    if (quiet > 9000 && hostThere && now - room.connectAt > 9000 && !room.reconnectTimer) roomScheduleReconnect();
  }
  renderRoomBar();
  if (room.following || room.autoAt) renderTransport();
}
function roomHello() { room.lastHello = Date.now(); if (room.channel) room.channel.send({ type: 'broadcast', event: 'hello', payload: {} }); }
// Back on screen / back online: check the room at once instead of waiting.
function roomWake() {
  if (!room.code) return;
  if (!roomJoined()) { clearTimeout(room.reconnectTimer); room.reconnectTimer = 0; room.retry = 0; roomScheduleReconnect(true); }
  else if (room.following) { roomHello(); roomPing(); }
  else roomHostSend(true);
}
function enginePauseLocal() { pt.audio.pause(); if (pt.playing) { pt.offset = pt.ctx ? pt.offset + (pt.ctx.currentTime - pt.startAt) : pt.offset; stopSources(); pt.playing = false; } }
async function roomLeave(silent) {
  if (room.code) anaEvent('room', { action: 'leave', code: room.code, role: room.host ? 'host' : 'follower', members: room.members, sync_ms: room.syncMs });
  clearInterval(room.pingTimer); clearInterval(room.sendTimer); clearInterval(room.watchTimer); clearTimeout(room.reconnectTimer); room.reconnectTimer = 0;
  roomCancelAuto(true);
  room.gen += 1;
  const ch = room.channel, wasHost = room.host, wasFollowing = room.following;
  room.channel = null; room.code = null; room.host = false; room.following = false; room.anchor = null; room.status = ''; room.barKey = '';
  sset('wc-room', null);
  if (ch) {
    try { if (wasHost) await ch.send({ type: 'broadcast', event: 'bye', payload: {} }); } catch { /* offline */ }
    try { await db.removeChannel(ch); } catch { /* gone */ }
  }
  renderRoomBar(); renderTransport();
  if (wasFollowing && !silent && state.song) selectSong(state.song.slug, { quiet: true });
}
function roomRejoin() { const r = sget('wc-room', null); if (r?.code) roomOpen(r.code, r.host); }

function roomHostSend(force) {
  if (!room.host || !room.channel || !state.song) return;
  const now = Date.now();
  if (!force && now - room.lastSend < 450) return;
  room.lastSend = now;
  const dur = songDuration();
  const loading = engineMode() === 'multi' ? pt.tracks.some((t) => audible(t) && t.loading) : !hasMix();
  room.channel.send({ type: 'broadcast', event: 'state', payload: {
    song: state.song.slug, pos: Math.min(dur || Infinity, heardPosition()), at: now, playing: !!engineIsPlaying(), duration: dur, host: state.member?.name,
    loading: !!loading && !engineIsPlaying(), auto_in: room.autoAt ? Math.max(0, room.autoAt - now) : 0,
  } });
}
function roomOnState(p) {
  if (!room.following) return;
  room.lastHostSeen = Date.now();
  room.hostName = p.host || '';
  const newSong = p.song !== state.song?.slug;
  room.anchor = { ...p, recv: room.lastHostSeen };
  if (newSong) selectSong(p.song, { fromRoom: true, quiet: true });
  renderTransport();
}
// The host's position now. Never runs on more than ROOM_STALE_MS past the last message,
// so a lost connection freezes the lyrics instead of racing to the end of the song.
function roomPosition() {
  const a = room.anchor; if (!a) return 0;
  if (!a.playing) return a.pos;
  const hostNow = Math.min(Date.now(), (a.recv || Date.now()) + ROOM_STALE_MS) + room.offset;
  return Math.max(0, Math.min(a.duration || Infinity, a.pos + (hostNow - a.at) / 1000));
}
const roomIsPlaying = () => !!(room.anchor?.playing && !roomStale() && roomPosition() < (room.anchor.duration || Infinity) - 0.05);
function roomPing() { if (room.channel && room.following) room.channel.send({ type: 'broadcast', event: 'ping', payload: { from: room.device, t0: Date.now() } }); }
function roomOnPong(p) {
  if (p.from !== room.device) return;
  const t1 = Date.now(), rtt = t1 - p.t0;
  const off = p.th - (p.t0 + t1) / 2;
  // keep the least lopsided sample; let it age so a better network later can win
  room.bestRtt = Math.min(room.bestRtt * 1.05 + 2, 5000);
  if (rtt <= room.bestRtt) { room.bestRtt = rtt; room.offset = room.syncMs == null ? off : room.offset + (off - room.offset) * 0.5; room.syncMs = Math.round(rtt / 2); }
}
function roomCmd(cmd, extra = {}) {
  if (!room.channel) { toast('Reconnecting to the room — try again in a moment.'); return; }
  room.channel.send({ type: 'broadcast', event: 'cmd', payload: { cmd, ...extra } });
  if (!roomJoined()) roomWake();
}
function roomOnCmd(p) {
  if (!room.host) return;
  if (p.cmd === 'play') enginePlay();
  else if (p.cmd === 'pause') enginePause();
  else if (p.cmd === 'stop') engineStop();
  else if (p.cmd === 'seek') engineSeek(Number(p.t) || 0);
  else if (p.cmd === 'song' && p.slug) selectSong(p.slug);
}

// ---- end of a song (host only): stay, go to the next song, or play the next song
// The multitrack has no "ended" event, so this is checked every frame and every second.
function checkSongEnd() {
  if (room.following || !state.song) return;
  if (engineMode() === 'multi' && pt.playing && enginePosition() >= songDuration() - 0.02) {
    pt.playing = false; stopSources(); pt.offset = songDuration(); afterTransport(); songEnded();
  }
}
async function songEnded() {
  if (!room.host || !state.song) return;
  const mode = room.endMode;
  if (mode === 'stay') return;
  const i = state.songs.findIndex((s) => s.slug === state.song.slug);
  const last = i === state.songs.length - 1;
  const next = state.songs[(i + 1) % state.songs.length]?.slug;
  if (!next || next === state.song.slug) return;
  anaEvent('room', { action: 'song_end', code: room.code, then: mode, next });
  await selectSong(next, { quiet: true, auto: true });
  // after the last song, go back to the first one but wait
  if (mode === 'play' && !last && state.song?.slug === next) {
    room.autoSong = next; room.autoAt = Date.now() + ROOM_AUTO_MS;
    clearTimeout(room.autoTimer);
    room.autoTimer = setTimeout(roomAutoPlay, ROOM_AUTO_MS);
    roomHostSend(true); renderTransport();
  }
}
async function roomAutoPlay() {
  const slug = room.autoSong;
  room.autoTimer = 0;
  if (!room.autoAt || !room.host || state.song?.slug !== slug) { roomCancelAuto(true); return; }
  if (engineMode() === 'multi') await waitTracksReady();
  if (!room.autoAt || state.song?.slug !== slug) return;
  room.autoAt = 0; room.autoSong = null;
  enginePlay();
}
function roomCancelAuto(quiet) {
  if (!room.autoAt && !room.autoTimer) return;
  clearTimeout(room.autoTimer); room.autoTimer = 0; room.autoAt = 0; room.autoSong = null;
  if (!quiet) { roomHostSend(true); renderTransport(); }
}
function roomStatusText() {
  if (room.following) {
    if (!roomJoined() || room.status === 'reconnecting') return 'Reconnecting to the room…';
    if (room.presenceAt && !room.hostPresent && roomStale()) return 'Waiting for the host to come back…';
    if (!room.lastHostSeen) return 'Waiting for the host…';
    if (roomStale()) return 'Waiting for the host’s signal…';
    const a = room.anchor;
    const left = a?.auto_in ? Math.ceil((a.auto_in - (Date.now() - a.recv)) / 1000) : 0;
    if (left > 0) return `${state.song?.name || 'Next song'} starts in ${left} s`;
    if (a?.loading) return `${room.hostName || 'The host'} is loading the song…`;
    return `Following ${room.hostName || 'the host'} · ${room.syncMs != null ? `synced ±${room.syncMs} ms` : 'syncing…'}`;
  }
  if (room.host) {
    if (room.autoAt) return `${state.song?.name || 'Next song'} starts in ${Math.max(1, Math.ceil((room.autoAt - Date.now()) / 1000))} s · press Stop to stay here`;
    if (!roomJoined()) return 'Room: reconnecting…';
  }
  return '';
}
function renderRoomBar() {
  const bar = $('#room-bar');
  $('#btn-room').classList.toggle('on', !!room.code);
  if (!room.code) { bar.hidden = true; room.barKey = ''; return; }
  bar.hidden = false;
  const conn = !roomJoined() ? ' · <b class="warn">reconnecting…</b>' : '';
  const devices = `${room.members || 1} device${(room.members || 1) === 1 ? '' : 's'}`;
  const ends = [['stay', 'Stay on this song'], ['next', 'Go to the next song'], ['play', 'Play the next song']];
  const html = room.host
    ? `<span>Group practice · room <span class="code">${esc(room.code)}</span> · you are playing the audio · ${devices}${conn}</span><span class="spacer"></span>
       <label class="small room-end-mode">When a song ends <select id="room-endmode">${ends.map(([v, l]) => `<option value="${v}"${room.endMode === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
       <button class="btn small" id="room-end">End room</button>`
    : `<span>Following room <span class="code">${esc(room.code)}</span> · lyrics follow the host's playback${conn}</span><span class="spacer"></span><button class="btn small" id="room-end">Leave</button>`;
  if (html === room.barKey) return;          // re-drawn only when something changed
  room.barKey = html;
  bar.innerHTML = html;
}
function roomDialog() {
  const d = $('#dlg');
  if (room.code) {
    d.innerHTML = `<h3>Group practice</h3><p>${room.host ? 'Share this code with the other devices:' : 'You are following room:'}</p><div class="big-code">${esc(room.code)}</div>
      <div class="actions"><button class="btn" value="close">Close</button><button class="btn danger" id="dlg-leave">${room.host ? 'End room' : 'Leave room'}</button></div>`;
  } else {
    d.innerHTML = `<h3>Group practice</h3>
      <p class="muted">One device plays the audio (connect it to the speaker). Every other device follows its lyrics in time, and can play, pause, seek or change song for everyone.</p>
      <button class="list-btn" id="dlg-make"><b>Make a room</b><br><span class="muted small">This device plays the audio</span></button>
      <div class="list-btn"><b>Join a room</b><div class="row" style="margin-top:8px"><input class="field" id="dlg-code" maxlength="4" placeholder="CODE" autocapitalize="characters" style="flex:1;text-transform:uppercase;letter-spacing:.2em"><button class="btn primary" id="dlg-join">Join</button></div></div>
      <div class="actions"><button class="btn" value="close">Close</button></div>`;
  }
  showDlg(d);
}

// ------------------------------------------------------------------ media session + wake lock
function mediaSessionUpdate() {
  if (!('mediaSession' in navigator) || !state.song) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: songTitle(state.song), artist: 'White Christmas 2K26', album: engineMode() === 'mix' ? 'Mixdown' : 'Multitrack', artwork: [{ src: 'apple-touch-icon.png', sizes: '180x180', type: 'image/png' }] });
  } catch { /* old browser */ }
}
if ('mediaSession' in navigator) {
  const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* unsupported */ } };
  h('play', () => enginePlay()); h('pause', () => enginePause());
  h('previoustrack', () => stepSong(-1)); h('nexttrack', () => stepSong(1));
  h('seekto', (e) => engineSeek(e.seekTime));
}
let wakeLock = null;
async function wakeLockUpdate() {
  const want = engineIsPlaying() || room.following;
  try {
    if (want && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}

// ------------------------------------------------------------------ dialogs
function songPicker() {
  const d = $('#dlg');
  d.innerHTML = `<h3>Running order · 1 December</h3>${showItems().map((it) => it.song
    ? `<button class="list-btn ${it.song.slug === state.song?.slug ? 'active' : ''}" data-pick="${esc(it.song.slug)}"><span class="lb-no">${it.no || '·'}</span><span class="lb-text"><b>${esc(songTitle(it.song))}</b><span class="muted small">${esc([it.who, songMeta(it.song)].filter(Boolean).join(' · '))}</span></span></button>`
    : `<div class="list-btn off"><span class="lb-no">${it.no}</span><span class="lb-text"><b>${esc(it.title)}</b><span class="muted small">${esc(it.who)}</span></span></div>`).join('')}<div class="actions"><button class="btn" value="close">Close</button></div>`;
  showDlg(d);
}
function sizePicker() {
  const d = $('#dlg'); const cur = lget('wc-ly-size', 'M');
  d.innerHTML = `<h3>Text size</h3><div class="row">${LY_SIZES.map((s) => `<button class="btn ${s === cur ? 'primary' : ''}" data-size="${s}">${s}</button>`).join('')}</div><div class="actions"><button class="btn" value="close">Close</button></div>`;
  showDlg(d);
}
function passwordDialog() {
  const d = $('#dlg');
  d.innerHTML = `<h3>Change password</h3><p class="muted small">At least 8 characters. Your other devices stay signed in.</p>
    <input class="field" id="pw1" type="password" autocomplete="new-password" placeholder="New password">
    <input class="field" id="pw2" type="password" autocomplete="new-password" placeholder="Repeat it" style="margin-top:8px">
    <p class="msg" id="pw-msg"></p><div class="actions"><button class="btn" value="close">Cancel</button><button class="btn primary" id="pw-save">Save</button></div>`;
  showDlg(d);
}

// ------------------------------------------------------------------ wiring
function wireStatic() {
  setLySize(lget('wc-ly-size', 'M'));
  $('#signin-form').addEventListener('submit', signIn);
  $('#si-cancel').addEventListener('click', hideSignin);
  $$('.tab').forEach((t) => t.addEventListener('click', () => setView(t.dataset.view)));
  $('#acct-btn').addEventListener('click', (e) => { e.stopPropagation(); $('#acct-menu').hidden = !$('#acct-menu').hidden; });
  document.addEventListener('click', () => { $('#acct-menu').hidden = true; });
  $('#acct-out').addEventListener('click', signOut);
  $('#acct-pass').addEventListener('click', passwordDialog);
  $('#acct-device').addEventListener('click', () => showWelcome(true));
  $('#wel-form').addEventListener('submit', saveWelcome);
  const who = $('#wel-who'), sg = $('#wel-suggest');
  who.addEventListener('input', () => { const w = $('#welcome'); const p = people.list.find((x) => x.id === w.dataset.person); if (!p || normName(p.name) !== normName(who.value)) w.dataset.person = ''; suggestRender(); });
  who.addEventListener('focus', () => { peopleLoad()?.then(suggestRender); suggestRender(); });
  who.addEventListener('blur', () => setTimeout(() => { sg.hidden = true; who.setAttribute('aria-expanded', 'false'); }, 180));
  who.addEventListener('keydown', (e) => {
    if (sg.hidden) return;
    const items = $$('li', sg); let i = items.findIndex((x) => x.getAttribute('aria-selected') === 'true');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, k) => x.setAttribute('aria-selected', String(k === i))); who.setAttribute('aria-activedescendant', items[i].id); }
    else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); suggestPick(items[i].dataset.id); }
    else if (e.key === 'Escape') { sg.hidden = true; }
  });
  sg.addEventListener('pointerdown', (e) => { const li = e.target.closest('li[data-id]'); if (li) { e.preventDefault(); suggestPick(li.dataset.id); } });
  $('#wel-cancel').addEventListener('click', hideWelcome);
  $$('#welcome .wel-role').forEach((btn) => btn.addEventListener('click', () => {
    $('#welcome').dataset.role = btn.dataset.role;
    $$('#welcome .wel-role').forEach((x) => x.setAttribute('aria-checked', String(x === btn)));
    $('#wel-msg').textContent = '';
    welAdminFields();
    if (btn.dataset.role !== 'admin' && $('#wel-who').value.trim().length < 2) setTimeout(() => $('#wel-who').focus(), 50);
  }));
  $('#ss-select').addEventListener('change', (e) => {
    const slug = e.target.value; if (!slug) return;
    if (room.following) { roomCmd('song', { slug }); renderSongChips(); } else selectSong(slug);
  });
  $('#dl-lyrics').addEventListener('click', () => downloadLyricsText('lyrics'));
  $('#dl-chords').addEventListener('click', () => downloadLyricsText('chords'));
  $('#ss-prev').addEventListener('click', () => stepSong(-1));
  $('#ss-next').addEventListener('click', () => stepSong(1));
  $('#ly-tracks').addEventListener('click', (e) => { const b = e.target.closest('[data-ly]'); if (!b) return; sset('wc-ly-track', b.dataset.ly); renderLyrics(); });
  $('#lyrics').addEventListener('click', (e) => {
    const l = e.target.closest('.ly-line'); const s = e.target.closest('.ly-section');
    const st = e.target.closest('.ly-stage-item[data-t]');
    if (l) engineSeek(+l.dataset.t); else if (s) engineSeek(+s.dataset.t); else if (st) engineSeek(+st.dataset.t);
    else if (document.body.classList.contains('fs')) document.body.classList.toggle('fs-quiet');
  });
  const sc = $('#lyrics-scroll');
  // A hand scroll (touch, wheel, keys, scrollbar) pauses the autoscroll for 4 s.
  ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((ev) => sc.addEventListener(ev, () => { lyTouchedAt = Date.now(); cancelAnimationFrame(lyScrollAnim); }, { passive: true }));
  window.addEventListener('resize', () => { lyricsFit(); lyricsJumpScroll = true; });
  if (window.ResizeObserver) new ResizeObserver(() => { lyricsFit(); }).observe($('#transport'));
  $('#btn-size').addEventListener('click', sizePicker);
  $('#btn-fs').addEventListener('click', () => toggleFs());
  $('#btn-room').addEventListener('click', roomDialog);
  $('#room-bar').addEventListener('click', (e) => { if (e.target.id === 'room-end') roomLeave(); });
  $('#room-bar').addEventListener('change', (e) => {
    if (e.target.id !== 'room-endmode') return;
    room.endMode = e.target.value; lset('wc-room-end', room.endMode);
    if (room.endMode !== 'play') roomCancelAuto();
    anaEvent('room', { action: 'end_mode', code: room.code, mode: room.endMode });
  });
  // Only a real mouse movement brings the full-screen controls back: browsers also fire
  // mousemove when the lyrics scroll under a pointer that is not moving (every new line).
  document.addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) fsPoke(); }, { passive: true });
  ['touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, fsPoke, { passive: true }));

  $('#tp-play').addEventListener('click', () => (engineIsPlaying() ? enginePause() : enginePlay()));
  $('#tp-stop').addEventListener('click', engineStop);
  $('#tp-start').addEventListener('click', () => engineSeek(0));
  $('#tp-prev').addEventListener('click', () => stepSong(-1));
  $('#tp-next').addEventListener('click', () => stepSong(1));
  // Top song box: the detailed running-order card. Playback-bar song name: the phone's quick list (Aaron, 29 Nov).
  $('#ss-open').addEventListener('click', songPicker);
  $('#ss-open').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); songPicker(); } });
  const seek = $('#tp-seek');
  seek.addEventListener('input', () => { seeking = true; const dur = room.following ? room.anchor?.duration || 0 : songDuration(); $('#tp-pos').textContent = fmt(seek.value / 1000 * dur); });
  seek.addEventListener('change', () => { const dur = room.following ? room.anchor?.duration || 0 : songDuration(); engineSeek(seek.value / 1000 * dur); seeking = false; });
  $('#tp-modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]'); if (b) return setMode(b.dataset.mode);
    if (e.target.closest('#tp-mixer')) { $('#mixer').hidden = !$('#mixer').hidden; renderMixer(); renderTransport(); }
  });
  const mx = $('#mixer');
  mx.addEventListener('click', (e) => {
    if (e.target.id === 'mx-reset') { pt.mixer = {}; applyGains(); renderMixer(); return; }
    if (e.target.id === 'mx-use') { setMode('multi'); return; }
    const b = e.target.closest('[data-act]'); const row = e.target.closest('.mx-row');
    if (b && row && b.dataset.act !== 'vol') mixerAction(row.dataset.slug, b.dataset.act);
  });
  mx.addEventListener('input', (e) => { const row = e.target.closest('.mx-row'); if (row && e.target.dataset.act === 'vol') mixerAction(row.dataset.slug, 'vol', e.target.value); });
  document.addEventListener('pointerdown', (e) => {
    if (!mx.hidden && !e.target.closest('#mixer') && !e.target.closest('#tp-mixer') && !e.target.closest('#dlg')) { mx.hidden = true; renderTransport(); }
  });

  const d = $('#dlg');
  d.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.value === 'close' || t === d) { d.close(); return; }
    const pick = t.closest('[data-pick]');
    if (pick) { d.close(); if (room.following) roomCmd('song', { slug: pick.dataset.pick }); else selectSong(pick.dataset.pick); return; }
    const size = t.closest('[data-size]');
    if (size) { setLySize(size.dataset.size); d.close(); return; }
    if (t.closest('#dlg-make')) { d.close(); await roomOpen(roomCodeGen(), true); roomDialog(); return; }
    if (t.id === 'dlg-join') {
      const code = $('#dlg-code').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(code)) { toast('Type the 4-character room code.'); return; }
      d.close(); await roomOpen(code, false); toast(`Joined room ${code}. Waiting for the host…`); return;
    }
    if (t.id === 'dlg-leave') { d.close(); roomLeave(); return; }
    if (t.id === 'pw-save') {
      const a = $('#pw1').value, b = $('#pw2').value;
      if (a.length < 8) { $('#pw-msg').textContent = 'Use at least 8 characters.'; return; }
      if (a !== b) { $('#pw-msg').textContent = 'The two passwords differ.'; return; }
      const { error } = await db.auth.updateUser({ password: a });
      if (error) { $('#pw-msg').textContent = error.message; return; }
      d.close(); toast('Password changed.');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || $('#app').hidden || state.view !== 'practice') return;
    if (e.code === 'Space') { e.preventDefault(); engineIsPlaying() ? enginePause() : enginePlay(); }
    else if (e.key === 'f' || e.key === 'F') toggleFs();
    else if (e.key === 'Escape' && document.body.classList.contains('fs')) toggleFs(false);
    else if (e.key === 'ArrowRight') engineSeek(enginePosition() + 5);
    else if (e.key === 'ArrowLeft') engineSeek(enginePosition() - 5);
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('fs')) toggleFs(false); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { wakeLockUpdate(); if (pt.ctx?.state === 'suspended' && pt.playing) pt.ctx.resume(); roomWake(); }
  });
  requestAnimationFrame(tick);
}

// ================================================================== Ableton Sync (admin)
const sync = { parsed: null, alsName: '', rows: [], busy: false, convert: true, skipSilent: true };

function renderSync() {
  const v = $('#view-sync');
  const meta = state.setMeta || {};
  const els = state.elements.filter((e) => e.slug);
  v.innerHTML = `<div class="sync-grid">
    <section class="card">
      <div class="row"><h2 style="margin:0">Ableton set</h2><span class="spacer"></span>
        ${PHONE ? '' : '<label class="btn primary">Read set (.als)…<input type="file" id="als-file" accept=".als" hidden></label>'}</div>
      ${PHONE ? '<p class="warnc small">Read set and Export from Ableton work on your MacBook, where Ableton Live and WhiteChristmasSync run. Here you can check the audio and the usage.</p>' : ''}
      <p class="muted small">${meta.als_name ? `Last read: <b>${esc(meta.als_name)}</b> · ${esc(new Date(meta.read_at).toLocaleString())}` : 'No set read yet.'}
       Songs come from the <b>locators</b> (one at each song start, plus “SONG END” after the last). Lyrics from every <b>+LYRICS</b> track, sections from <b>SECTIONS</b>.</p>
      <div id="als-preview"></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Song</th><th>Length</th><th>Key</th><th>BPM</th><th>Lyrics tracks</th><th>Sections</th></tr></thead><tbody>
      ${state.songs.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td>${fmt(s.duration_seconds)}</td><td>${esc(s.song_key || '')}</td><td>${esc(s.bpm || '')}</td><td>${(s.lyrics?.tracks || []).map((t) => esc(t.label)).join(', ')}</td><td>${(s.lyrics?.sections || []).length}</td></tr>`).join('')}
      </tbody></table></div>
    </section>

    <section class="card">
      <div class="row"><h2 style="margin:0">Practice audio</h2><span class="spacer"></span><button class="btn small" id="aud-refresh">Refresh</button></div>
      ${state.songs.map((s) => {
        const have = state.audio[s.slug] || {};
        return `<h3>${esc(s.name)}</h3><div class="status-grid">${els.map((e) => {
          const f = have[e.slug];
          return `<div class="st ${f ? 'have' : ''}"><b><span class="dot" style="background:${esc(e.color || '#888')}"></span>${esc(e.label)}</b>${f ? `<span class="ok">✓ ${mb(f.bytes)} · ${esc(f.ext)}</span> <button class="btn small ghost" data-del="${esc(s.slug)}|${esc(e.slug)}" title="Delete this file" aria-label="Delete this file"><svg class="ic ic-line" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>` : '<span class="muted">—</span>'}</div>`;
        }).join('')}${Object.keys(have).filter((k) => !els.some((e) => e.slug === k)).map((k) => `<div class="st have"><b>${esc(k)}</b><span class="warnc">not in the set any more</span> <button class="btn small ghost" data-del="${esc(s.slug)}|${esc(k)}" aria-label="Delete this file"><svg class="ic ic-line" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>`).join('')}</div>`;
      }).join('')}
    </section>

    <section class="card" id="exp-card" ${PHONE ? 'hidden' : ''}></section>

    <section class="card">
      <h2>Upload exports by hand</h2>
      <details class="help"><summary>How to export from Ableton</summary><ol>
        <li>In Ableton, click the song's locator, then shift-click the next locator so the song's time range is selected (or set the loop brace over the song).</li>
        <li>File › Export Audio/Video. <b>Rendered Track: All Individual Tracks</b> (gives each track) — and once with <b>Main</b> for the Mixdown.</li>
        <li>Turn on <b>Encode MP3</b> (smaller and quicker; WAV also works and is converted here).</li>
        <li>Save with the <b>song name</b> as the file name (e.g. “Lean On Me”), so each file is matched to its song and track automatically.</li>
        <li>Drop all the files below, check the matches, press Upload. Silent tracks are skipped.</li></ol></details>
      <div class="drop" id="drop" style="margin-top:12px">Drop exported audio files here<br><span class="small">or</span><br>
        <label class="btn small">Choose files<input type="file" id="aud-files" accept="audio/*,.wav,.aif,.aiff,.mp3,.m4a" multiple hidden></label>
        <label class="btn small">Choose a folder<input type="file" id="aud-folder" webkitdirectory multiple hidden></label></div>
      <div class="row" style="margin:10px 0">
        <label><input type="checkbox" id="opt-convert" ${sync.convert ? 'checked' : ''}> Convert WAV/AIFF to MP3 before uploading</label>
        <label><input type="checkbox" id="opt-silent" ${sync.skipSilent ? 'checked' : ''}> Skip silent tracks</label>
      </div>
      <div id="up-table"></div>
    </section>

    <section class="card" id="usage-card"><h2>Usage</h2><p class="muted small">Loading…</p></section>

    <section class="card"><h2>Sign-ins</h2><div id="users">Loading…</div>
      <p class="muted small">Performers don't sign in: anyone with the link can practise. Only the admin signs in (account menu › Edit name › Admin) to use this page; Read set and Export work on the MacBook.</p></section>
  </div>`;
  renderUploadTable();
  if (!PHONE) { renderExportCard(); bridgeWatch(); }
  renderUsage();
  db.from('wc_users').select('name,role,created_at').order('created_at').then(({ data }) => {
    const u = $('#users'); if (u) u.innerHTML = (data || []).map((m) => `<div>${esc(m.name)} <span class="muted small">· ${esc(m.role)}</span></div>`).join('');
  });
  wireSync();
}

function wireSync() {
  const v = $('#view-sync');
  $('#als-file', v)?.addEventListener('change', (e) => readAls(e.target.files[0]));
  $('#aud-refresh', v).addEventListener('click', async () => { await refreshAudioList(); renderSongChips(); renderSync(); });
  $('#aud-files', v).addEventListener('change', (e) => addFiles(e.target.files));
  $('#aud-folder', v).addEventListener('change', (e) => addFiles(e.target.files));
  $('#opt-convert', v).addEventListener('change', (e) => { sync.convert = e.target.checked; });
  $('#opt-silent', v).addEventListener('change', (e) => { sync.skipSilent = e.target.checked; });
  const drop = $('#drop', v);
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
  if (v._wired) return;   // the delegated listeners below are added once
  v._wired = true;
  v.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const [song, el] = del.dataset.del.split('|');
      if (!(await ask(`Delete ${el} of ${song}? Players will no longer have it.`, 'Delete', 'Keep', true))) return;
      try { await fn({ action: 'delete', song, element: el }); toast('Deleted.'); await refreshAudioList(); renderSync(); } catch (err) { toast(`Delete failed: ${err.message}`); }
    }
    if (e.target.id === 'als-save') saveAls();
    if (e.target.id === 'exp-all') { exp.selected = new Set(state.songs.map((x) => x.slug)); lset('wc-exp-sel', [...exp.selected]); renderExportCard(); }
    if (e.target.id === 'exp-none') { exp.selected = new Set(); lset('wc-exp-sel', []); renderExportCard(); }
    if (e.target.id === 'exp-start') exportStart();
    if (e.target.id === 'exp-after') bridgeCall('/export/cancel', { after_song: true }).then(exportPoll);
    if (e.target.id === 'exp-cancel') { if (await ask('Cancel the export now? Live is put back as it was.', 'Cancel export', 'Keep going', true)) bridgeCall('/export/cancel', {}).then(exportPoll); }
    if (e.target.id === 'exp-retry') bridgeProbe(true);
    if (e.target.id === 'up-go') uploadAll();
    if (e.target.id === 'up-clear') { sync.rows = []; renderUploadTable(); }
  });
  v.addEventListener('change', (e) => {
    if (e.target.matches('[data-exp-song]')) {
      e.target.checked ? exp.selected.add(e.target.dataset.expSong) : exp.selected.delete(e.target.dataset.expSong);
      lset('wc-exp-sel', [...exp.selected]); renderExportCard(); return;
    }
    if (e.target.id === 'exp-folder') { exp.folder = e.target.value.trim(); lset('wc-exp-folder', exp.folder); return; }
    if (e.target.id === 'exp-upload') { exp.upload = e.target.checked; return; }
    const sel = e.target.closest('select[data-row]'); if (!sel) return;
    const r = sync.rows[+sel.dataset.row]; r[sel.dataset.field] = sel.value; r.status = 'ready'; markDuplicates(); renderUploadTable();
  });
}

async function readAls(file) {
  if (!file) return;
  const p = $('#als-preview'); p.innerHTML = '<p>Reading the set…</p>';
  try {
    const parsed = await parseAlsFile(await file.arrayBuffer());
    sync.parsed = parsed; sync.alsName = file.name;
    if (parsed.images?.length) { p.innerHTML = `<p>Reading ${parsed.images.length} image${parsed.images.length === 1 ? '' : 's'} from the project's Lyrics folder…</p>`; await resolveLyricImages(parsed); }
    const old = new Set(state.songs.map((s) => s.slug));
    const neu = new Set(parsed.songs.map((s) => s.slug));
    const removed = state.songs.filter((s) => !neu.has(s.slug));
    p.innerHTML = `<div class="card" style="background:rgba(201,151,59,.12)">
      <b>${esc(file.name)}</b>: ${parsed.songs.length} song${parsed.songs.length === 1 ? '' : 's'} · ${parsed.elements.length - 1} audio tracks
      <ul class="small">${parsed.songs.map((s) => `<li>${esc(s.name)} — ${fmt(s.duration_seconds)} · ${s.lyrics.tracks.length} lyrics tracks · ${s.lyrics.sections.length} sections ${old.has(s.slug) ? '' : '<span class="ok">(new)</span>'}</li>`).join('')}</ul>
      ${removed.length ? `<p class="warnc small">Not in the set any more (will be hidden): ${removed.map((s) => esc(s.name)).join(', ')}</p>` : ''}
      ${parsed.imageNote ? `<p class="ok small">${esc(parsed.imageNote)}</p>` : ''}
      ${parsed.warnings.map((w) => `<p class="warnc small">⚠ ${esc(w)}</p>`).join('')}
      <div class="row"><button class="btn primary" id="als-save">Save to the app</button></div></div>`;
  } catch (e) { p.innerHTML = `<p class="badc">Could not read that file: ${esc(e.message)}</p>`; }
}

// [img:...] clips: WhiteChristmasSync (on the MacBook, inside Live) reads each file in the project's
// Lyrics folder and gives its SHA-1; the lines get {p, h, x}. Missing files are listed as warnings.
async function resolveLyricImages(parsed) {
  const r = await bridgeCall('/lyric-images/scan', { paths: parsed.images }, 120000).catch((e) => ({ ok: false, error: String(e.message || e) }));
  if (!r?.ok) {
    parsed.warnings.push(r?.error === 'not_running'
      ? 'Chord chart images: WhiteChristmasSync isn\'t answering, so the images were not read. Open Ableton with the White Christmas set (WhiteChristmasSync 1.1 in a Control Surface slot) and read the set again.'
      : `Chord chart images could not be read (${r?.error || 'no answer'}). ${/not_found/.test(r?.error || '') ? 'WhiteChristmasSync 1.1 is needed: restart Live after updating it.' : ''}`);
    parsed.imageFiles = null;
    return;
  }
  parsed.imageFiles = {};
  const missing = [];
  for (const s of parsed.songs) for (const t of s.lyrics.tracks) for (const line of t.lines) {
    if (!line.img) continue;
    const f = r.files[line.img.p];
    if (f && !f.missing) { line.img = { p: line.img.p, h: f.h, x: f.x }; parsed.imageFiles[f.h] = { p: line.img.p, x: f.x }; }
    else missing.push(`${line.img.p} (${s.name})`);
  }
  if (missing.length) parsed.warnings.push(`Not in the project's Lyrics folder (nothing shows there): ${[...new Set(missing)].slice(0, 12).join(', ')}${missing.length > 12 ? '…' : ''}`);
  parsed.imageNote = `${Object.keys(parsed.imageFiles).length} chart image${Object.keys(parsed.imageFiles).length === 1 ? '' : 's'} found.`;
}
// On Save: images R2 doesn't have yet are uploaded by WhiteChristmasSync (24 h PUT links).
async function uploadLyricImages(parsed) {
  const files = Object.entries(parsed.imageFiles || {}).map(([h, f]) => ({ h, x: f.x, p: f.p }));
  if (!files.length) return '';
  const data = await fn({ action: 'lyric_image_batch', images: files.map((f) => ({ h: f.h, x: f.x })) });
  const items = files.filter((f) => data.put?.[f.h]).map((f) => ({ h: f.h, p: f.p, put: data.put[f.h] }));
  if (!items.length) return '';
  const out = await bridgeCall('/lyric-images/upload', { items }, 10 * 60 * 1000);
  if (!out?.ok) throw new Error(out?.error || 'WhiteChristmasSync could not upload them');
  anaEvent('upload', { images: out.uploaded, failed: out.failed?.length || 0 }, null);
  return out.failed?.length ? `${out.failed.length} image(s) could not be uploaded; read the set and save again.` : `${out.uploaded} new image${out.uploaded === 1 ? '' : 's'} uploaded.`;
}

async function saveAls() {
  const parsed = sync.parsed; if (!parsed) return;
  const btn = $('#als-save'); btn.disabled = true; btn.textContent = 'Saving…';
  let imgNote = '';
  if (parsed.imageFiles) {
    btn.textContent = 'Uploading images…';
    try { imgNote = await uploadLyricImages(parsed); } catch (e) { imgNote = `Images not uploaded: ${e.message}. Read the set and save again.`; }
    btn.textContent = 'Saving…';
  }
  const rows = parsed.songs.map((s) => ({ ...s, hidden: false, updated_at: new Date().toISOString() }));
  const { error } = await db.from('wc_songs').upsert(rows, { onConflict: 'slug' });
  if (error) { toast(`Save failed: ${error.message}`); btn.disabled = false; btn.textContent = 'Save to the app'; return; }
  const keep = parsed.songs.map((s) => s.slug);
  const gone = state.songs.filter((s) => !keep.includes(s.slug)).map((s) => s.slug);
  if (gone.length) await db.from('wc_songs').update({ hidden: true }).in('slug', gone);
  await db.from('wc_meta').upsert({ key: 'set', value: { elements: parsed.elements, als_name: sync.alsName, read_at: new Date().toISOString() }, updated_at: new Date().toISOString() });
  sync.parsed = null;
  await loadData();
  if (state.song) { state.song = state.songs.find((s) => s.slug === state.song.slug) || null; renderLyrics(); }
  toast(`Saved. Every device sees the new lyrics next time it opens the song.${imgNote ? ' ' + imgNote : ''}`, imgNote ? 6000 : 3200);
  renderSync();
}

// ---- usage report (admin): what every device has done, from wc_sessions / wc_plays / wc_events
const usageSongName = (slug) => state.songs.find((x) => x.slug === slug)?.name || slug;
const minutes = (m) => (m == null ? '0' : Number(m) >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Number(m).toFixed(m < 10 ? 1 : 0)} min`);
async function renderUsage() {
  const box = $('#usage-card'); if (!box) return;
  await aqFlush();
  const [daily, devices, songs, errors, recent, persons] = await Promise.all([
    db.from('wc_usage_daily').select('*').order('day', { ascending: false }).limit(21),
    db.from('wc_usage_devices').select('*').order('last_seen', { ascending: false }),
    db.from('wc_usage_songs').select('*'),
    db.from('wc_events').select('at,kind,song_slug,detail,device_id').or('kind.like.%error%,kind.eq.play_blocked').order('at', { ascending: false }).limit(25),
    db.from('wc_plays').select('started_at,song_slug,mode,room_role,seconds_played,reached_end,seeks,device_id').order('started_at', { ascending: false }).limit(15),
    db.from('wc_usage_people').select('*').order('practice_minutes', { ascending: false }),
  ]);
  if (daily.error) { box.innerHTML = `<h2>Usage</h2><p class="badc small">${esc(daily.error.message)}</p>`; return; }
  const devName = (id) => (devices.data || []).find((d) => d.device_id === id)?.device || (id || '').slice(0, 8);
  const tot = (daily.data || []).reduce((a, d) => ({ s: a.s + d.sessions, p: a.p + Number(d.practice_minutes), a: a.a + Number(d.active_minutes) }), { s: 0, p: 0, a: 0 });
  const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  box.innerHTML = `<div class="row"><h2 style="margin:0">Usage</h2><span class="spacer"></span><button class="btn small" id="usage-refresh">Refresh</button><button class="btn small" id="usage-csv">Download all data (CSV)</button></div>
    <p class="small">Last 3 weeks: <b>${tot.s}</b> sessions · <b>${minutes(tot.a)}</b> app open · <b>${minutes(tot.p)}</b> of practice playing · ${(devices.data || []).length} device${(devices.data || []).length === 1 ? '' : 's'}</p>
    <h3>By day</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Day</th><th>Sessions</th><th>Devices</th><th>App open</th><th>Practice</th><th>Plays</th></tr></thead><tbody>
    ${(daily.data || []).map((d) => `<tr><td>${esc(new Date(d.day + 'T00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }))}</td><td>${d.sessions}</td><td>${d.devices}</td><td>${minutes(d.active_minutes)}</td><td>${minutes(d.practice_minutes)}</td><td>${d.plays}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>
    <h3>By person</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Person</th><th>Devices</th><th>Sessions</th><th>App open</th><th>Practice</th><th>Songs</th><th>Last seen</th></tr></thead><tbody>
    ${(persons.data || []).filter((x) => x.sessions > 0).map((x) => `<tr><td><b>${esc(x.name)}</b><br><span class="muted small">${esc(x.role === 'musician' ? 'Musician' : x.role === 'singer' ? 'Singer' : x.role)}</span></td><td>${x.devices}</td><td>${x.sessions}</td><td>${minutes(x.active_minutes)}</td><td>${minutes(x.practice_minutes)}</td><td>${x.songs}</td><td class="small">${x.last_seen ? esc(when(x.last_seen)) : '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted small">No one yet.</td></tr>'}</tbody></table></div>
    ${(() => { const waiting = (persons.data || []).filter((x) => !x.sessions).map((x) => x.name); return waiting.length ? `<p class="muted small">Not opened the app yet: ${waiting.map(esc).join(', ')}.</p>` : ''; })()}
    <h3>By song</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Song</th><th>Plays</th><th>To the end</th><th>Practice</th><th>Mixdown / Multitrack / Room</th><th>Devices</th></tr></thead><tbody>
    ${(songs.data || []).map((x) => `<tr><td><b>${esc(usageSongName(x.song_slug))}</b></td><td>${x.plays}</td><td>${x.played_to_end}</td><td>${minutes(x.practice_minutes)}</td><td class="small">${minutes(x.mixdown_minutes)} / ${minutes(x.multitrack_minutes)} / ${minutes(x.room_minutes)}</td><td>${x.devices}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>
    <h3>By device</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Device</th><th>Sessions</th><th>App open</th><th>Practice</th><th>Errors</th><th>Last seen</th></tr></thead><tbody>
    ${(devices.data || []).map((d) => `<tr><td><b>${esc(d.device || '?')}</b><br><span class="muted small">${esc([d.os, d.browser, d.home_screen_app ? 'home-screen app' : ''].filter(Boolean).join(' · '))}</span></td><td>${d.sessions}</td><td>${minutes(d.active_minutes)}</td><td>${minutes(d.practice_minutes)}</td><td class="${d.errors ? 'badc' : ''}">${d.errors}</td><td class="small">${esc(when(d.last_seen))}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>
    <h3>Latest plays</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Song</th><th>How</th><th>Played</th><th>Device</th></tr></thead><tbody>
    ${(recent.data || []).map((x) => `<tr><td class="small">${esc(when(x.started_at))}</td><td>${esc(usageSongName(x.song_slug))}${x.reached_end ? ' <span class="ok small">✓ end</span>' : ''}</td><td class="small">${esc(x.mode)}${x.room_role ? ' · room ' + esc(x.room_role) : ''}${x.seeks ? ` · ${x.seeks} seeks` : ''}</td><td>${minutes(Number(x.seconds_played) / 60)}</td><td class="small">${esc(devName(x.device_id))}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>
    <h3>Problems</h3>${(errors.data || []).map((e) => `<div class="small" style="margin:4px 0"><span class="badc">${esc(e.kind)}</span> · ${esc(when(e.at))} · ${esc(devName(e.device_id))}${e.song_slug ? ' · ' + esc(usageSongName(e.song_slug)) : ''}<br><span class="muted">${esc(String(e.detail?.message || e.detail?.error || JSON.stringify(e.detail)).slice(0, 220))}</span></div>`).join('') || '<p class="ok small">No errors recorded.</p>'}`;
  $('#usage-refresh').onclick = renderUsage;
  $('#usage-csv').onclick = usageCsv;
}
async function usageCsv() {
  const csv = (rows) => {
    if (!rows.length) return '';
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const cell = (v) => { const t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
  };
  for (const t of ['wc_sessions', 'wc_plays', 'wc_events']) {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(t).select('*').order(t === 'wc_events' ? 'at' : 'started_at').range(from, from + 999);
      if (error) { toast(`${t}: ${error.message}`); return; }
      all.push(...data); if (data.length < 1000) break;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv(all)], { type: 'text/csv' }));
    a.download = `white-christmas-practice-${t.replace('wc_', '')}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    await new Promise((r) => setTimeout(r, 400));
  }
}

// ---- export from Ableton (WhiteChristmasSync control surface on Aaron's Mac)
// WhiteChristmasSync is a separate Ableton control surface (tools/ableton-remote-script/WhiteChristmasSync),
// never the band's TSPWork. It listens on 127.0.0.1 only and checks the admin's token itself.
const BRIDGE_URLS = ['https://127.0.0.1:47731', 'http://127.0.0.1:47730'];
const exp = { base: null, status: null, job: null, timer: 0, poll: 0, selected: new Set(lget('wc-exp-sel', [])), folder: lget('wc-exp-folder', '~/Desktop/WHITE CHRISTMAS Exports'), upload: true, starting: false, error: '' };
const EXP_ERRORS = {
  wc_set_not_open: 'Open WHITE CHRISTMAS.als in Ableton first (WhiteChristmasSync only exports that set).',
  live_playing: 'Stop playback in Ableton first.', busy: 'WhiteChristmasSync is busy — try again in a moment.',
  export_folder_missing: 'That export folder’s parent folder does not exist on this Mac.', bad_export_folder: 'The export folder must be in your home folder or on an external drive.',
  not_admin: 'Only the admin can export.', auth_required: 'Sign in again, then retry.', auth_unreachable: 'WhiteChristmasSync could not check your sign-in (is this Mac online?).',
};
async function bridgeFetch(base, path, body, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || (body ? 15000 : 1500));
  try {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'text/plain' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ctl.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
async function bridgeProbe(render) {
  let status = null;
  for (const base of exp.base ? [exp.base, ...BRIDGE_URLS.filter((b) => b !== exp.base)] : BRIDGE_URLS) {
    try { const r = await bridgeFetch(base, '/status'); if (r?.app === 'whitechristmassync') { exp.base = base; status = r; break; } } catch { /* not there */ }
  }
  exp.status = status;
  if (status?.exporting) { exp.job = status.exporting; if (!exp.poll) exportPoll(); }
  if (render) renderExportCard();
  return status;
}
async function bridgeCall(path, body, ms = 30000) {
  const token = async (refresh) => { try { const { data } = refresh ? await db.auth.refreshSession() : await db.auth.getSession(); return data?.session?.access_token; } catch { return null; } };
  if (!exp.base) await bridgeProbe();
  if (!exp.base) return { ok: false, error: 'not_running' };
  let r = await bridgeFetch(exp.base, path, { ...body, _auth: await token(false) }, ms);
  if (r && ['auth_required', 'not_admin'].includes(r.error)) r = await bridgeFetch(exp.base, path, { ...body, _auth: await token(true) }, ms);
  return r;
}
function bridgeWatch() {
  clearInterval(exp.timer);
  bridgeProbe(true);
  exp.timer = setInterval(() => { if (state.view !== 'sync') { clearInterval(exp.timer); return; } if (!exp.poll) bridgeProbe(true); }, 5000);
}
async function exportStart() {
  const songs = state.songs.filter((s) => exp.selected.has(s.slug));
  if (!songs.length) { toast('Tick at least one song.'); return; }
  exp.starting = true; exp.error = ''; renderExportCard();
  try {
    const elements = state.elements.map((e) => ({ slug: e.slug, track: e.name, tracks: e.tracks || [], group: e.group, label: e.label }));
    let uploads = {};
    if (exp.upload) uploads = (await fn({ action: 'upload_batch', songs: songs.map((s) => s.slug), elements: elements.map((e) => e.slug) })).urls;
    const r = await bridgeCall('/export', {
      export_root: exp.folder || '~/Desktop/WHITE CHRISTMAS Exports', uploads, elements,
      songs: songs.map((s) => ({ song_id: s.slug, song_name: s.name, start_beat: s.start_beat, end_beat: s.end_beat, locator: s.name })),
    });
    if (!r?.ok) throw new Error(EXP_ERRORS[r?.error] || r?.error || 'WhiteChristmasSync did not answer');
    exp.job = r.job; exportPoll();
  } catch (e) { exp.error = e.message; }
  exp.starting = false; renderExportCard();
}
async function exportPoll() {
  clearTimeout(exp.poll); exp.poll = 0;
  let r; try { r = await bridgeCall('/export/state', {}); } catch { r = null; }
  if (r?.job) exp.job = r.job;
  renderExportCard();
  const st = exp.job?.state;
  if (['starting', 'running', 'uploading'].includes(st)) exp.poll = setTimeout(exportPoll, 3000);
  else if (st && exp.job.finished_at && exp.lastFinished !== exp.job.finished_at) {
    exp.lastFinished = exp.job.finished_at;
    anaEvent('export', { state: exp.job.state, results: (exp.job.results || []).map((r) => ({ song: r.song_id, state: r.state, files: r.files, error: r.error || null, seconds: r.seconds })), uploaded: exp.job.uploaded, upload_failed: exp.job.upload_failed || [] }, null);
    const done = (exp.job.results || []).filter((x) => x.state === 'done').map((x) => x.song_id);
    done.forEach((sl) => exp.selected.delete(sl)); lset('wc-exp-sel', [...exp.selected]);
    await refreshAudioList(); renderSongChips(); pt.filesFor = null;
    toast(st === 'done' ? 'Export finished — the new audio is live for everyone.' : `Export ended: ${exp.job.error || st}`);
    renderSync();
  }
}
function renderExportCard() {
  const box = $('#exp-card'); if (!box) return;
  const s = exp.status, job = exp.job;
  const running = ['starting', 'running', 'uploading'].includes(job?.state);
  let head;
  if (!s && !running) head = `<p class="warnc">WhiteChristmasSync isn't answering on this Mac.</p>
    <details class="help" open><summary>How to switch it on</summary><ol>
    <li>Open Ableton Live with <b>WHITE CHRISTMAS.als</b>.</li>
    <li>Live › Settings › <b>Link, Tempo &amp; MIDI</b> › an empty <b>Control Surface</b> slot › choose <b>WhiteChristmasSync</b> (Input and Output: None). Leave TSPWork where it is.</li>
    <li>Use this page in a browser on the same Mac.</li></ol></details><button class="btn small" id="exp-retry">Check again</button>`;
  else if (s && !s.wc_open && !running) head = `<p class="warnc">WhiteChristmasSync ${esc(s.version)} is connected, but the open set is not WHITE CHRISTMAS.als. Open <b>WHITE CHRISTMAS.als</b> in Ableton.</p><button class="btn small" id="exp-retry">Check again</button>`;
  else head = `<p class="ok small">WhiteChristmasSync ${esc(s?.version || '')} connected · WHITE CHRISTMAS.als is open.</p>`;
  const have = (slug) => !!state.audio[slug]?.mixdown;
  const list = state.songs.map((x) => `<label class="row" style="gap:8px;padding:4px 0"><input type="checkbox" data-exp-song="${esc(x.slug)}" ${exp.selected.has(x.slug) ? 'checked' : ''} ${running ? 'disabled' : ''}>
    <span class="${have(x.slug) ? 'ok' : ''}">${esc(x.name)}</span><span class="muted small">${fmt(x.duration_seconds)}${have(x.slug) ? ' · uploaded' : ''}</span></label>`).join('');
  let prog = '';
  if (job) {
    const q = job.queue || []; const idx = job.song_index || 0;
    const name = state.songs.find((x) => x.slug === job.song_id)?.name || job.song_id;
    const label = (sl) => state.elements.find((e) => e.slug === sl)?.label || sl;
    const doneSongs = (job.results || []).filter((r) => r.state === 'done').length;
    const pct = q.length ? Math.round(((doneSongs + (job.total ? (job.done || []).length / job.total : 0)) / q.length) * 100) : 0;
    prog = `<div style="margin-top:12px"><div class="bar"><i style="width:${running ? Math.min(99, pct) : 100}%"></i></div>
      <p class="small">${running ? `${job.state === 'uploading' ? 'Finishing uploads' : `Exporting <b>${esc(name)}</b> (${idx + 1} of ${q.length})${job.current ? ` · ${esc(label(job.current))}` : ''}`}` : `Last export: <b>${esc(job.state)}</b>`}
      · ${job.uploaded || 0} uploaded${job.upload_pending ? `, ${job.upload_pending} waiting` : ''}${job.stop_after_song ? ' · will stop after this song' : ''}</p>
      ${(job.results || []).map((r) => `<div class="small">${r.state === 'done' ? '<span class="ok">✓</span>' : r.state === 'error' ? '<span class="badc">✕</span>' : '·'} ${esc(state.songs.find((x) => x.slug === r.song_id)?.name || r.song_id)} — ${esc(r.state)}${r.files ? `, ${r.files} files` : ''}${r.error ? ` <span class="badc">${esc(r.error)}</span>` : ''}</div>`).join('')}
      ${(job.upload_failed || []).map((f) => `<div class="small badc">Upload failed: ${esc(f.song_id)} ${esc(label(f.label))} — ${esc(f.error)}</div>`).join('')}
      ${job.error && !running ? `<p class="badc small">${esc(job.error)}</p>` : ''}</div>`;
  }
  box.innerHTML = `<div class="row"><h2 style="margin:0">Export from Ableton</h2></div>
    <p class="muted small">Like TSP Work's overnight export: tick songs, press Start, and leave Ableton alone. Each track (stems, click, prompts, parts) is rendered on its own, plus a Mixdown of the tracks that are switched on in the set, then uploaded for everyone.</p>
    ${head}
    <div class="row" style="margin:6px 0"><button class="btn small" id="exp-all" ${running ? 'disabled' : ''}>Select all</button><button class="btn small" id="exp-none" ${running ? 'disabled' : ''}>Clear</button></div>
    ${list}
    <div class="row" style="margin-top:10px"><label class="small" style="flex:1;min-width:240px">Export folder on this Mac<input class="field" id="exp-folder" value="${esc(exp.folder)}" style="width:100%;margin-top:4px" ${running ? 'disabled' : ''}></label>
      <label class="small"><input type="checkbox" id="exp-upload" ${exp.upload ? 'checked' : ''} ${running ? 'disabled' : ''}> Upload to the app</label></div>
    <div class="row" style="margin-top:10px"><span class="spacer"></span>
      ${running ? `<button class="btn" id="exp-after">${job.stop_after_song ? 'Keep going' : 'Stop after this song'}</button><button class="btn danger" id="exp-cancel">Cancel</button>`
      : `<button class="btn primary" id="exp-start" ${!s?.wc_open || exp.starting || !exp.selected.size ? 'disabled' : ''}>${exp.starting ? 'Starting…' : `Start export (${exp.selected.size} song${exp.selected.size === 1 ? '' : 's'})`}</button>`}</div>
    ${exp.error ? `<p class="badc small">${esc(exp.error)}</p>` : ''}${prog}`;
}

// ---- upload exports
const norm = (s) => String(s).toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
function matchFile(name) {
  const n = norm(name);
  let song = null, best = 0;
  for (const s of state.songs) { const k = norm(s.name); if (k && n.includes(k) && k.length > best) { song = s; best = k.length; } }
  let rest = song ? n.replace(norm(song.name), ' ').replace(/\s+/g, ' ').trim() : n;
  rest = rest.replace(/^\d+\s+/, '').trim();
  let el = null;
  if (/(^|\s)(main|master|mixdown|mix)$/.test(rest) || rest === '') el = state.elements.find((e) => e.kind === 'mixdown') || null;
  let len = 0;
  for (const e of state.elements) {
    if (e.kind === 'mixdown') continue;
    const k = norm(e.name);
    if (k && (rest === k || rest.endsWith(' ' + k)) && k.length > len) { el = e; len = k.length; }
  }
  return { song: song?.slug || '', element: el?.slug || '' };
}
function addFiles(list) {
  const files = [...(list || [])].filter((f) => /\.(wav|aiff?|mp3|m4a)$/i.test(f.name));
  if (!files.length) { toast('No audio files there.'); return; }
  for (const f of files) {
    const m = matchFile(f.name);
    sync.rows.push({ file: f, song: m.song || state.song?.slug || '', element: m.element, status: 'ready', note: '', progress: 0 });
  }
  markDuplicates(); renderUploadTable();
}
function markDuplicates() {
  const seen = new Map();
  for (const r of sync.rows) {
    if (r.status === 'duplicate') r.status = 'ready';
    if (!r.song || !r.element || ['done', 'skipped'].includes(r.status)) continue;
    const k = `${r.song}|${r.element}`;
    if (seen.has(k)) { r.status = 'duplicate'; seen.get(k).dup = true; } else seen.set(k, r);
  }
}
function renderUploadTable() {
  const box = $('#up-table'); if (!box) return;
  if (!sync.rows.length) { box.innerHTML = ''; return; }
  const songOpts = (v) => `<option value="">— song —</option>${state.songs.map((s) => `<option value="${esc(s.slug)}" ${s.slug === v ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}`;
  const elOpts = (v) => `<option value="">— skip this file —</option>${state.elements.map((e) => `<option value="${esc(e.slug)}" ${e.slug === v ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}`;
  const stat = (r) => ({
    ready: r.song && r.element ? '<span class="muted">ready</span>' : '<span class="muted">will be skipped</span>',
    duplicate: '<span class="warnc">two files for this track — pick one</span>',
    working: `<div class="bar"><i style="width:${Math.round(r.progress * 100)}%"></i></div><span class="small muted">${esc(r.note)}</span>`,
    done: `<span class="ok">✓ ${esc(r.note || 'uploaded')}</span>`, skipped: `<span class="muted">${esc(r.note)}</span>`, error: `<span class="badc">${esc(r.note)}</span>`,
  }[r.status] || '');
  box.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>File</th><th>Song</th><th>Track</th><th>Status</th></tr></thead><tbody>${sync.rows.map((r, i) => `<tr>
    <td>${esc(r.file.name)}<br><span class="muted small">${mb(r.file.size)}</span></td>
    <td><select data-row="${i}" data-field="song" ${sync.busy ? 'disabled' : ''}>${songOpts(r.song)}</select></td>
    <td><select data-row="${i}" data-field="element" ${sync.busy ? 'disabled' : ''}>${elOpts(r.element)}</select></td>
    <td>${stat(r)}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn" id="up-clear" ${sync.busy ? 'disabled' : ''}>Clear list</button><button class="btn primary" id="up-go" ${sync.busy ? 'disabled' : ''}>Upload ${sync.rows.filter((r) => r.status === 'ready' && r.song && r.element).length} files</button></div>`;
}

async function uploadAll() {
  if (sync.busy) return;
  sync.busy = true;
  const todo = sync.rows.filter((r) => r.status === 'ready' && r.song && r.element);
  for (const r of todo) {
    r.status = 'working'; r.progress = 0; r.note = 'checking…'; renderUploadTable();
    try { await uploadOne(r); } catch (e) { r.status = 'error'; r.note = e.message || String(e); }
    renderUploadTable();
  }
  sync.busy = false;
  anaEvent('upload', { files: todo.map((r) => ({ song: r.song, track: r.element, state: r.status, note: r.note })) }, null);
  await refreshAudioList(); renderSongChips();
  if (state.song) { pt.filesFor = null; }
  const ok = todo.filter((r) => r.status === 'done').length;
  toast(`${ok} file${ok === 1 ? '' : 's'} uploaded.`);
  renderSync();
}

async function uploadOne(r) {
  const song = state.songs.find((s) => s.slug === r.song);
  const isWav = /\.(wav|aiff?)$/i.test(r.file.name);
  const raw = await r.file.arrayBuffer();
  // decode once to check silence and length (and to convert)
  let decoded = null;
  try {
    const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    decoded = await new AC(2, 1, 44100).decodeAudioData(raw.slice(0));
  } catch { decoded = null; }
  if (decoded) {
    let peak = 0;
    for (let c = 0; c < decoded.numberOfChannels; c++) { const d = decoded.getChannelData(c); for (let i = 0; i < d.length; i += 7) { const a = Math.abs(d[i]); if (a > peak) peak = a; } }
    if (sync.skipSilent && peak < 0.0005) { r.status = 'skipped'; r.note = 'silent — skipped'; return; }
    const diff = Math.abs(decoded.duration - (song?.duration_seconds || decoded.duration));
    if (diff > 1.5) r.warn = `length ${fmt(decoded.duration)} vs song ${fmt(song.duration_seconds)} — lyrics may drift`;
  }
  let body = raw, ext = (/\.([a-z0-9]+)$/i.exec(r.file.name)?.[1] || 'mp3').toLowerCase();
  if (ext === 'aif' || ext === 'aiff') ext = 'wav';
  if (isWav && sync.convert && decoded) {
    r.note = 'converting to MP3…'; renderUploadTable();
    body = await encodeMp3(decoded, (p) => { r.progress = p * 0.6; renderUploadTableThrottled(); });
    ext = 'mp3';
  } else if (isWav && !/\.wav$/i.test(r.file.name)) throw new Error('AIFF needs conversion: tick “Convert to MP3”.');
  r.note = 'uploading…';
  const { put, content_type: ct } = await fn({ action: 'upload', song: r.song, element: r.element, ext });
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open('PUT', put); x.setRequestHeader('Content-Type', ct);
    const base = r.progress;
    x.upload.onprogress = (e) => { if (e.lengthComputable) { r.progress = base + (1 - base) * e.loaded / e.total; renderUploadTableThrottled(); } };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`upload failed (${x.status})`)));
    x.onerror = () => reject(new Error('upload failed (network)'));
    x.send(new Blob([body], { type: ct }));
  });
  await fn({ action: 'finalize', song: r.song, element: r.element, ext });
  r.status = 'done'; r.progress = 1; r.note = `${mb(body.byteLength ?? body.size)} ${ext}${r.warn ? ' · ⚠ ' + r.warn : ''}`;
}
let tableTimer = 0;
function renderUploadTableThrottled() { if (tableTimer) return; tableTimer = setTimeout(() => { tableTimer = 0; renderUploadTable(); }, 250); }

async function encodeMp3(buf, onProgress) {
  const { Mp3Encoder } = await import('./vendor/lamejs.js');
  const ch = Math.min(2, buf.numberOfChannels);
  const enc = new Mp3Encoder(ch, buf.sampleRate, 192);
  const L = buf.getChannelData(0), R = ch > 1 ? buf.getChannelData(1) : null;
  const toI16 = (f, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i - a] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
  const out = []; const block = 1152 * 64;
  for (let i = 0; i < L.length; i += block) {
    const j = Math.min(L.length, i + block);
    const l = toI16(L, i, j), r = R ? toI16(R, i, j) : null;
    for (let k = 0; k < l.length; k += 1152) {
      const b = r ? enc.encodeBuffer(l.subarray(k, k + 1152), r.subarray(k, k + 1152)) : enc.encodeBuffer(l.subarray(k, k + 1152));
      if (b.length) out.push(new Uint8Array(b));
    }
    onProgress(j / L.length);
    await new Promise((res) => setTimeout(res, 0));   // keep the page responsive
  }
  const tail = enc.flush(); if (tail.length) out.push(new Uint8Array(tail));
  return new Blob(out, { type: 'audio/mpeg' }).arrayBuffer();
}

// ---- New version check (as TSP Work): GitHub Pages caches index.html for ~10 minutes, so an
// open app can keep running an old version. Look for a newer one now and then and offer a
// one-tap Update at the top (never reloads by itself: practice might be playing).
async function checkForUpdate() {
  if (navigator.onLine === false || document.getElementById('update-bar')) return;
  try {
    const html = await fetch(`index.html?check=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''));
    const latest = (html.match(/app\.js\?v=([^"'&]+)/) || [])[1];
    if (!latest || latest === APP_VERSION) return;
    const bar = document.createElement('div');
    bar.id = 'update-bar'; bar.className = 'update-bar';
    bar.innerHTML = '<span>A new version of the app is ready.</span><button type="button" class="btn primary small">Update</button><button type="button" class="btn ghost small" aria-label="Later">Later</button>';
    bar.querySelector('.primary').onclick = async () => {
      bar.querySelector('.primary').textContent = 'Updating…';
      try { await Promise.all(['index.html', './', `app.js?v=${latest}`, `styles.css?v=${latest}`, `als.js?v=${latest}`].map((u) => fetch(u, { cache: 'reload' }))); } catch { /* ignore */ }
      location.reload();
    };
    bar.querySelector('.ghost').onclick = () => { bar.remove(); checkForUpdate.snoozedUntil = Date.now() + 30 * 60 * 1000; };
    document.body.append(bar);
  } catch { /* offline or blocked: try later */ }
}
function maybeCheckForUpdate() { if (Date.now() >= (checkForUpdate.snoozedUntil || 0)) checkForUpdate(); }
setTimeout(maybeCheckForUpdate, 8000);
setInterval(maybeCheckForUpdate, 3 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) maybeCheckForUpdate(); });

// Test hook for the headless checks (only with ?debug in the address).
if (/[?&]debug\b/.test(location.search)) window.__wc = { pt, engineMode, multiReady, enginePosition, heardPosition, ask };
boot().catch((e) => { console.error(e); $('#boot').textContent = `Could not start: ${e.message}`; });

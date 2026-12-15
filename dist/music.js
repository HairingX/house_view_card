// music.js - the Music page of house-view-card, and the small model behind the overview's Music link.
// Loaded by house_view_card.js only when the YAML has music: (a dynamic import, so the house overview stays light).
//
// The page is its own Home Assistant sub-view (a panel view) with this card on it:
//   type: custom:house-view-card
//   config: /local/house3d/house.yaml
//   page: music
//
// Everything comes from music: in the YAML (docs/configuration.md). Nothing here knows a particular house:
//   rooms     Sonos rooms: grouped, played, paused, volume per room and for the group, queue, sleep timer, Sonos favourites
//   speakers  Google / Cast speakers: shown only while they play, with Stop (they are mostly started by voice)
//   stereo    an AV receiver with Spotify Connect: always a card (on, off, the TV, what plays); a place to play when a person's Spotify can reach it
//   people    who plays what: the Sonos account number in what a room plays, or the person's own Spotify (Spotify Connect)

const FIT = await import(new URL(`./fit.js${new URL(import.meta.url).search}`, import.meta.url).href); // pages that fit the screen, scrolling that stays put
const P = {
  home: 'M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z',
  play: 'M8,5.14V19.14L19,12.14L8,5.14Z',
  stop: 'M18,18H6V6H18V18Z',
  speaker: 'M12,12A3,3 0 0,0 9,15A3,3 0 0,0 12,18A3,3 0 0,0 15,15A3,3 0 0,0 12,12M12,20A5,5 0 0,1 7,15A5,5 0 0,1 12,10A5,5 0 0,1 17,15A5,5 0 0,1 12,20M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8C10.89,8 10,7.1 10,6C10,4.89 10.89,4 12,4M17,2H7C5.89,2 5,2.89 5,4V20A2,2 0 0,0 7,22H17A2,2 0 0,0 19,20V4C19,2.89 18.1,2 17,2Z',
  offline: 'M4,1C2.89,1 2,1.89 2,3V7C2,8.11 2.89,9 4,9H1V11H13V9H10C11.11,9 12,8.11 12,7V3C12,1.89 11.11,1 10,1H4M4,3H10V7H4V3M14,13C12.89,13 12,13.89 12,15V19C12,20.11 12.89,21 14,21H11V23H23V21H20C21.11,21 22,20.11 22,19V15C22,13.89 21.11,13 20,13H14M3.88,13.46L2.46,14.88L4.59,17L2.46,19.12L3.88,20.54L6,18.41L8.12,20.54L9.54,19.12L7.41,17L9.54,14.88L8.12,13.46L6,15.59L3.88,13.46M14,15H20V19H14V15Z',
  check: 'M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z',
  shared: 'M11,14C12,14 13.05,14.16 14.2,14.44C13.39,15.31 13,16.33 13,17.5C13,18.39 13.25,19.23 13.78,20H3V18C3,16.81 3.91,15.85 5.74,15.12C7.57,14.38 9.33,14 11,14M11,12C9.92,12 9,11.61 8.18,10.83C7.38,10.05 7,9.11 7,8C7,6.92 7.38,6 8.18,5.18C9,4.38 9.92,4 11,4C12.11,4 13.05,4.38 13.83,5.18C14.61,6 15,6.92 15,8C15,9.11 14.61,10.05 13.83,10.83C13.05,11.61 12.11,12 11,12M18.5,10H20L22,10V12H20V17.5A2.5,2.5 0 0,1 17.5,20A2.5,2.5 0 0,1 15,17.5A2.5,2.5 0 0,1 17.5,15C17.86,15 18.19,15.07 18.5,15.21V10Z',
  tile: 'M15,6H3V8H15V6M15,10H3V12H15V10M3,16H11V14H3V16M17,6V14.18C16.69,14.07 16.35,14 16,14A3,3 0 0,0 13,17A3,3 0 0,0 16,20A3,3 0 0,0 19,17V8H22V6H17Z',
  note: 'M12 3V13.55C11.41 13.21 10.73 13 10 13C7.79 13 6 14.79 6 17S7.79 21 10 21 14 19.21 14 17V7H18V3H12Z',
  pause: 'M14,19H18V5H14M6,19H10V5H6V19Z',
  queue: 'M3 10H14V12H3V10M3 6H14V8H3V6M3 14H10V16H3V14M16 13V21L22 17L16 13Z',
  sleep: 'M12,20A7,7 0 0,1 5,13A7,7 0 0,1 12,6A7,7 0 0,1 19,13A7,7 0 0,1 12,20M19.03,7.39L20.45,5.97C20,5.46 19.55,5 19.04,4.56L17.62,6C16.07,4.74 14.12,4 12,4A9,9 0 0,0 3,13A9,9 0 0,0 12,22C17,22 21,17.97 21,13C21,10.88 20.26,8.93 19.03,7.39M11,14H13V8H11M15,1H9V3H15V1Z',
  other: 'M4,6H2V20A2,2 0 0,0 4,22H18V20H4M18,7H15V12.5A2.5,2.5 0 0,1 12.5,15A2.5,2.5 0 0,1 10,12.5A2.5,2.5 0 0,1 12.5,10C13.07,10 13.58,10.19 14,10.5V5H18M20,2H8A2,2 0 0,0 6,4V16A2,2 0 0,0 8,18H20A2,2 0 0,0 22,16V4A2,2 0 0,0 20,2Z',
  shuffle: 'M17,3L22.25,7.5L17,12L22.25,16.5L17,21V18H14.26L11.44,15.18L13.56,13.06L15.5,15H17V12L17,9H15.5L6.5,18H2V15H5.26L14.26,6H17V3M2,6H6.5L9.32,8.82L7.2,10.94L5.26,9H2V6Z',
  prev: 'M6,18V6H8V18H6M9.5,12L18,6V18L9.5,12Z',
  next: 'M16,18H18V6H16M6,18L14.5,12L6,6V18Z',
  repeat: 'M17,17H7V14L3,18L7,22V19H19V13H17M7,7H17V10L21,6L17,2V5H5V11H7V7Z',
  repeatOne: 'M13,15V9H12L10,10V11H11.5V15M17,17H7V14L3,18L7,22V19H19V13H17M7,7H17V10L21,6L17,2V5H5V11H7V7Z',
  volHigh: 'M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z',
  volOff: 'M12,4L9.91,6.09L12,8.18M4.27,3L3,4.27L7.73,9H3V15H7L12,20V13.27L16.25,17.53C15.58,18.04 14.83,18.46 14,18.7V20.77C15.38,20.45 16.63,19.82 17.68,18.96L19.73,21L21,19.73L12,10.73M19,12C19,12.94 18.8,13.82 18.46,14.64L19.97,16.15C20.62,14.91 21,13.5 21,12C21,7.72 18,4.14 14,3.23V5.29C16.89,6.15 19,8.83 19,12M16.5,12C16.5,10.23 15.5,8.71 14,7.97V10.18L16.45,12.63C16.5,12.43 16.5,12.21 16.5,12Z',
  minus: 'M19,13H5V11H19V13Z',
  plus: 'M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z',
  close: 'M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z',
  music: 'M21,3V15.5A3.5,3.5 0 0,1 17.5,19A3.5,3.5 0 0,1 14,15.5A3.5,3.5 0 0,1 17.5,12C18.04,12 18.55,12.12 19,12.34V6.47L9,8.6V17.5A3.5,3.5 0 0,1 5.5,21A3.5,3.5 0 0,1 2,17.5A3.5,3.5 0 0,1 5.5,14C6.04,14 6.55,14.12 7,14.34V6L21,3Z',
  chevron: 'M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z',
  back: 'M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z',
  qadd: 'M3 16H10V14H3M18 14V10H16V14H12V16H16V20H18V16H22V14M14 6H3V8H14M14 10H3V12H14V10Z',
  list: 'M7,5H21V7H7V5M7,13V11H21V13H7M4,4.5A1.5,1.5 0 0,1 5.5,6A1.5,1.5 0 0,1 4,7.5A1.5,1.5 0 0,1 2.5,6A1.5,1.5 0 0,1 4,4.5M4,10.5A1.5,1.5 0 0,1 5.5,12A1.5,1.5 0 0,1 4,13.5A1.5,1.5 0 0,1 2.5,12A1.5,1.5 0 0,1 4,10.5M7,19V17H21V19H7M4,16.5A1.5,1.5 0 0,1 5.5,18A1.5,1.5 0 0,1 4,19.5A1.5,1.5 0 0,1 2.5,18A1.5,1.5 0 0,1 4,16.5Z',
  dots: 'M16,12A2,2 0 0,1 18,10A2,2 0 0,1 20,12A2,2 0 0,1 18,14A2,2 0 0,1 16,12M10,12A2,2 0 0,1 12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12M4,12A2,2 0 0,1 6,10A2,2 0 0,1 8,12A2,2 0 0,1 6,14A2,2 0 0,1 4,12Z',
  heart: 'M12,21.35L10.55,20.03C5.4,15.36 2,12.27 2,8.5C2,5.41 4.42,3 7.5,3C9.24,3 10.91,3.81 12,5.08C13.09,3.81 14.76,3 16.5,3C19.58,3 22,5.41 22,8.5C22,12.27 18.6,15.36 13.45,20.03L12,21.35Z',
  history: 'M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3',
  album: 'M12,11A1,1 0 0,0 11,12A1,1 0 0,0 12,13A1,1 0 0,0 13,12A1,1 0 0,0 12,11M12,16.5C9.5,16.5 7.5,14.5 7.5,12C7.5,9.5 9.5,7.5 12,7.5C14.5,7.5 16.5,9.5 16.5,12C16.5,14.5 14.5,16.5 12,16.5M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z',
  eq: 'M10,20H14V4H10V20M4,20H8V12H4V20M16,9V20H20V9H16Z',
  radio: 'M20,6A2,2 0 0,1 22,8V20A2,2 0 0,1 20,22H4A2,2 0 0,1 2,20V8C2,7.15 2.53,6.42 3.28,6.13L15.71,1L16.47,2.83L8.83,6H20M20,8H4V12H16V10H18V12H20V8M7,14A3,3 0 0,0 4,17A3,3 0 0,0 7,20A3,3 0 0,0 10,17A3,3 0 0,0 7,14Z',
  alert: 'M13,13H11V7H13M13,17H11V15H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z',
  help: 'M10,19H13V22H10V19M12,2C17.35,2.22 19.68,7.62 16.5,11.67C15.67,12.67 14.33,13.33 13.67,14.17C13,15 13,16 13,17H10C10,15.33 10,13.92 10.67,12.92C11.33,11.92 12.67,11.33 13.5,10.67C15.92,8.43 15.32,5.26 12,5A3,3 0 0,0 9,8H6A6,6 0 0,1 12,2Z',
  clear: 'M14,10H3V12H14V10M14,6H3V8H14V6M3,16H10V14H3V16M14.4,22L17,19.4L19.6,22L21,20.6L18.4,18L21,15.4L19.6,14L17,16.6L14.4,14L13,15.4L15.6,18L13,20.6L14.4,22Z',
  power: 'M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13',
  undo: 'M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z',
  artist: 'M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z',
  star: 'M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27Z',
};
export const icon = (k, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" focusable="false"><path fill="currentColor" d="${P[k]}"/></svg>`;
const ic = icon;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const poss = (n) => `${n}${/s$/i.test(n) ? "'" : "'s"}`;           // Alex' Spotify, Sam's Spotify
const live = (s) => !!s && !['unavailable', 'unknown'].includes(s.state);
const OFF = ['off', 'standby', 'unavailable', 'unknown'];
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const plus = (xs) => xs.join(' + ');
const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
let LOCALE = null; // HA's language and 12/24 h setting (hass.locale)
const hhmm = (t) => { const l = LOCALE || {}, h12 = l.time_format === '12' ? true : l.time_format === '24' ? false : undefined;
  return new Date(t).toLocaleTimeString(l.language || [], { hour: '2-digit', minute: '2-digit', hour12: h12 }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem('house-music:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('house-music:' + k, JSON.stringify(v)); } catch (e) { /* private window: nothing kept */ } },
};
// what a Sonos room plays from: radio has no account behind it (and no seek, skip or queue)
const RADIO = /^(x-sonosapi-(stream|radio|hls)|x-rincon-mp3radio|aac:|hls-radio|x-sonosprog-http)/;
// Spotify browse categories offered (HA's Spotify integration; Podcasts and Top Artists left out)
const SP_CATS = [['current_user_playlists', 'Playlists', 'tile'], ['current_user_saved_tracks', 'Liked songs', 'heart'], ['current_user_recently_played', 'Recently played', 'history'],
  ['current_user_saved_albums', 'Albums', 'album'], ['current_user_top_tracks', 'Top tracks', 'star']];

const spUri = (id) => String(id || '').replace(/^spotify:\/\/[^/]*\//, ''); // HA's media browser id (spotify://<account>/spotify:playlist:x) -> spotify:playlist:x
const spType = (it) => String(it?.media_content_type || '').replace('spotify://', ''); // track, playlist, album, artist, or a folder
const spLink = (uri) => { const m = /^spotify:(\w+):(\w+)$/.exec(uri); return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : uri; }; // Sonos and Music Assistant both play Spotify share links
const LIKED = 'current_user_saved_tracks';

// ---------- configuration ----------
export function normMusic(c) {
  if (!c || typeof c !== 'object') return null;
  const list = (x) => [].concat(x || []).map((r) => (typeof r === 'string' ? { entity: r } : r)).filter((r) => r && r.entity);
  const st = typeof c.stereo === 'string' ? { entity: c.stereo } : c.stereo;
  return {
    path: c.path || null, back: c.back || null,
    rooms: list(c.rooms), speakers: list(c.speakers),
    exclude: [].concat(c.exclude || []),           // players to leave out (or hide them in HA)
    ...playThrough(c),                             // play_through: [assistant, sonos] - what Spotify may play through; the first is the default
    stereo: st?.entity ? { music_sources: ['Spotify', 'NET RADIO', 'AirPlay', 'SERVER', 'USB', 'Bluetooth'], spotify_source: 'Spotify', ...st } : null,
    people: [].concat(c.people || []).filter((p) => p && p.person).map((p) => ({ ...p, account: p.sonos_account == null ? null : String(p.sonos_account) })),
    favourites: c.favourites || {},
    link_account: c.link_account || null,          // the person whose Spotify Sonos plays links with (Spotify playlists sent to Sonos)
    stop_all: [].concat(c.stop_all || ['rooms', 'speakers']),
    paused_minutes: c.paused_minutes ?? 30,        // a paused room still counts as in use this long (taking it asks first); paused music is always listed
    sleep_minutes: [].concat(c.sleep_minutes || [15, 30, 45, 60, 120]),
    checking_seconds: c.checking_seconds ?? 45,     // Spotify Connect: how long "Checking" shows before "Unknown"
  };
}
// play_through: Music Assistant (its player for each room and speaker) and/or Sonos itself (Spotify links from link_account, Sonos favourites).
// Both by default, Music Assistant first; one = only that one. assistant: false (older) = only Sonos.
function playThrough(c) {
  const k = (x) => { x = String(x || '').toLowerCase().replace(/[^a-z]/g, ''); return x === 'musicassistant' || x === 'ma' ? 'assistant' : x; };
  const pt = [...new Set([].concat(c.play_through || (c.assistant === false ? ['sonos'] : ['assistant', 'sonos'])).map(k).filter((x) => x === 'assistant' || x === 'sonos'))];
  const play_through = pt.length ? pt : ['assistant', 'sonos'];
  return { play_through, assistant: play_through.includes('assistant') };
}
// a path in music: (path, back) may be relative to the dashboard the card is on: music = /<this dashboard>/music, '' = its first view
export function musicPath(p) { if (String(p).startsWith('/')) return p; const d = location.pathname.split('/')[1] || 'lovelace'; return `/${d}${p ? '/' + p : ''}`; }
// The rooms and speakers in use: exactly those listed in the YAML, in its order (a player HA has deleted is left out; one that is
// only offline stays, marked Unavailable). Music Assistant's player for each is the one its assistant: names - nothing is found.
export function resolveMusic(h, m) {
  if (!m || !h?.states) return m;
  const E = h.entities || null; if (m._res && m._rk === E) return m._res;
  const ex = new Set(m.exclude || []), reg = E && Object.keys(E).length ? E : null;
  const there = (id) => !reg || !!reg[id] || !!h.states[id];
  const pick = (list) => list.filter((r) => !ex.has(r.entity) && there(r.entity));
  const res = { ...m, rooms: pick(m.rooms), speakers: pick(m.speakers) };
  res.ma = {}; if (m.assistant) for (const r of [...res.rooms, ...res.speakers]) if (typeof r.assistant === 'string') res.ma[r.entity] = r.assistant;
  m._rk = E; m._res = res; return res;
}
export function musicEntities(m) {
  return m ? [...m.rooms.map((r) => r.entity), ...m.speakers.map((s) => s.entity), ...Object.values(m.ma || {}), m.stereo?.entity, m.stereo?.tv, ...m.people.flatMap((p) => [p.person, p.spotify])].filter(Boolean) : [];
}

// ---------- what plays where, and who ----------
export function musicModel(h, m0, mem = {}) {
  const m = resolveMusic(h, m0);
  const S = h.states, now = Date.now(), A = (id) => S[id]?.attributes || {};
  mem.first = mem.first || {}; if (Object.keys(mem.first).length > 300) mem.first = {}; // when each stream was first seen
  const people = m.people.map((p) => { const a = A(p.person), name = p.name || a.friendly_name || p.person.split('.')[1]; return { ...p, name, pic: a.entity_picture || null, user: a.user_id || null, ini: name.slice(0, 1).toUpperCase() }; });
  const byAcc = new Map(people.filter((p) => p.account).map((p) => [p.account, p]));
  const rc = new Map(m.rooms.map((r) => [r.entity, r]));
  const nm = (id) => rc.get(id)?.name || A(id).friendly_name || id;
  // where it plays: the icon of the room's HA area (the entity's own area, else its device's), or icon: in the YAML
  const areaOf = (id) => { const e = h.entities?.[id], a = e?.area_id || h.devices?.[e?.device_id]?.area_id; return a ? h.areas?.[a] || null : null; };
  const iconOf = (c) => c?.icon || areaOf(c?.entity)?.icon || null;
  const sc = m.stereo, stA = sc ? A(sc.entity) : {};
  const stereoName = sc ? sc.name || stA.friendly_name || 'Stereo' : '';
  // the stereo's name in Spotify's list of devices: spotify_name, or anything with the first word of its HA name in it
  const isStereo = (name) => { if (!sc || !name) return false; const n = String(name).toLowerCase(); if (sc.spotify_name) return n === String(sc.spotify_name).toLowerCase();
    const k = String(stA.friendly_name || '').split(/\s+/)[0].toLowerCase(); return k.length > 2 && n.includes(k); };
  const spOn = (match) => people.find((p) => { const s = S[p.spotify]; return s && ['playing', 'paused'].includes(s.state) && match(s.attributes.source); });
  const whoOf = (key, id, src, names, radio, fresh) => {
    if (src === 'Spotify Connect' || /^x-sonos-vli:/.test(id)) { // started from a phone: only that person's Spotify (in HA) knows - it polls every 30 s
      const p = spOn((s) => names.includes(s)); if (p) return { p, status: 'known', why: 'connect' };
      if (!fresh) return { status: 'unknown', why: 'connect' };
      const k = `${key}|${id}`; mem.first[k] = mem.first[k] || now;
      return now - mem.first[k] < m.checking_seconds * 1000 ? { status: 'checking', why: 'connect', until: mem.first[k] + m.checking_seconds * 1000 } : { status: 'unknown', why: 'connect' };
    }
    if (radio) return { status: 'unknown', why: 'radio' };
    const sn = /[?&]sn=(\d+)/.exec(id)?.[1], p = sn && byAcc.get(sn); // a Sonos favourite or the Sonos app: the account number is in what plays
    if (p) return { p, status: 'known', why: /spotify/i.test(id) ? 'spotify' : 'sonos' };
    if (src === 'TV' || src === 'Line-in') return { status: 'none', why: 'line' };
    return { status: 'unknown', why: 'other' };
  };
  // Music Assistant playing its own queue on a player (it says app_id music_assistant): what plays, and the controls, come from it then
  const maOn = (id) => { const x = m.ma?.[id], s = x && S[x]; return s && ['playing', 'paused', 'buffering'].includes(s.state) && s.attributes.app_id === 'music_assistant' ? s : null; };
  const fromMa = (g, ms) => { const b = ms.attributes;
    Object.assign(g, { ma: ms.entity_id, ctl: ms.entity_id, title: b.media_title || g.title, by: b.media_artist || '', artist: [b.media_artist, b.media_album_name].filter((x) => x && x !== b.media_title).join(' · '),
      list: null, station: null, radio: false, connect: false, line: false, pic: b.entity_picture || g.pic, dur: +b.media_duration || 0, pos: b.media_position ?? null,
      posAt: b.media_position_updated_at ? Date.parse(b.media_position_updated_at) : null, shuffle: !!b.shuffle, repeat: b.repeat || 'off', who: { status: 'unknown', why: 'ma' } });
    if (ms.state === 'playing' || ms.state === 'buffering') { g.playing = true; g.paused = false; } else if (!g.playing) g.paused = true;
    g.listed = g.playing || g.paused; g.active = g.active || g.listed;
  };
  const groups = [], groupOf = {}, seen = new Set();
  for (const r of m.rooms) {
    if (seen.has(r.entity)) continue;
    const s = S[r.entity]; if (!live(s)) continue;
    const gm = (s.attributes.group_members || []).length ? s.attributes.group_members : [r.entity];
    const coord = gm[0], cs = live(S[coord]) ? S[coord] : s, a = cs.attributes; // the coordinator (first of group_members) holds what the group plays
    const members = gm.filter((id) => rc.has(id) && live(S[id])); if (!members.includes(r.entity)) members.push(r.entity);
    members.sort((x, y) => m.rooms.findIndex((q) => q.entity === x) - m.rooms.findIndex((q) => q.entity === y));
    members.forEach((id) => seen.add(id));
    const id = a.media_content_id || '', radio = RADIO.test(id) || !!a.media_channel;
    const playing = cs.state === 'playing', paused = cs.state === 'paused' && !!a.media_title, since = now - Date.parse(cs.last_changed || 0);
    const g = {
      id: coord, coord, members, names: members.map(nm), icons: members.map((x) => iconOf(rc.get(x))), st: cs, playing, paused, listed: playing || paused, active: playing || (paused && since < m.paused_minutes * 60000),
      title: a.media_title || a.media_channel || a.source || '', artist: [a.media_artist, a.media_album_name].filter((x) => x && x !== a.media_title).join(' · '), by: a.media_artist || '',
      list: a.media_playlist || null, station: radio && a.media_channel && a.media_channel !== a.media_title ? a.media_channel : null,
      pic: a.entity_picture || null, radio, connect: a.source === 'Spotify Connect' || /^x-sonos-vli:/.test(id), line: ['TV', 'Line-in'].includes(a.source),
      dur: +a.media_duration || 0, pos: a.media_position ?? null, posAt: a.media_position_updated_at ? Date.parse(a.media_position_updated_at) : null,
      shuffle: !!a.shuffle, repeat: a.repeat || 'off', qpos: a.queue_position ?? null, qsize: a.queue_size ?? null,
    };
    g.who = g.listed ? whoOf(coord, id, a.source, members.map((x) => A(x).friendly_name).concat(g.names), radio, g.active) : { status: 'none' };
    if (!g.list && g.connect && g.who.p?.spotify) g.list = A(g.who.p.spotify).media_playlist || null; // Spotify Connect: the person's Spotify knows the playlist
    g.ctl = coord; g.maId = m.ma?.[coord] || null; const ms = maOn(coord); if (ms) fromMa(g, ms);
    groups.push(g); for (const x of members) groupOf[x] = g;
  }
  const rooms = m.rooms.map((r) => { const s = S[r.entity], g = groupOf[r.entity]; return { id: r.entity, name: nm(r.entity), icon: iconOf(r), ok: live(s), st: s, g: g && g.listed ? g : null, busy: g && g.active ? g : null }; });
  // Google / Cast speakers: each one like a room of its own (no Sonos grouping). One with a Music Assistant player is a place to play
  // music (always listed); one without shows only while it plays (or was paused a moment ago), to stop it.
  const spkAll = m.speakers.map((c) => { const s = S[c.entity], a = s?.attributes || {}, name = c.name || a.friendly_name || c.entity, icon = iconOf(c);
    const playing = s?.state === 'playing', paused = s?.state === 'paused';
    const u = { id: c.entity, coord: c.entity, ctl: c.entity, c, spk: true, maId: m.ma?.[c.entity] || null, members: [c.entity], names: [name], icons: [icon], name, icon, st: s, ok: live(s),
      playing, paused, listed: playing || paused, active: playing || paused, title: a.media_title || a.app_name || 'Playing', by: a.media_artist || '', artist: [a.media_artist, a.media_album_name].filter((x) => x && x !== a.media_title).join(' · '),
      sub: a.media_artist || '', list: null, station: null, pic: a.entity_picture || null, radio: false, connect: false, line: false, dur: +a.media_duration || 0, pos: a.media_position ?? null,
      posAt: a.media_position_updated_at ? Date.parse(a.media_position_updated_at) : null, shuffle: !!a.shuffle, repeat: a.repeat || 'off', qpos: null, qsize: null, who: { status: 'none' } };
    const ms = maOn(c.entity); if (ms) { fromMa(u, ms); u.sub = u.by; }
    groupOf[c.entity] = u; return u; });
  const spk = spkAll.filter((x) => x.playing || x.paused);
  const castGroups = spk.filter((x) => x.c.group); // a Cast group plays: its members report the same thing - one row is enough
  const speakers = spk.filter((x) => x.c.group || !castGroups.some((g) => g.title === x.title));
  let stereo = null;
  if (sc) {
    const s = S[sc.entity], a = s?.attributes || {}, on = !!s && !OFF.includes(s.state), music = on && sc.music_sources.includes(a.source);
    const sp = spOn(isStereo), spa = sp ? A(sp.spotify) : {}, spSt = sp ? S[sp.spotify].state : null;
    const playing = music && (s.state === 'playing' || spSt === 'playing'), paused = music && !playing && (s.state === 'paused' || spSt === 'paused');
    stereo = {
      id: 'stereo', c: sc, name: stereoName, icon: iconOf(sc), st: s, ok: live(s), on, music, tv: on && !music, playing, paused, active: playing || paused, idle: music && !playing && !paused,
      title: spa.media_title || a.media_title || a.source || '', artist: [spa.media_artist || a.media_artist, spa.media_album_name || a.media_album_name].filter(Boolean).join(' · '),
      by: spa.media_artist || a.media_artist || '', list: spa.media_playlist || null,
      pic: spa.entity_picture || a.entity_picture || null, sp: sp?.spotify || null, src: a.source,
      who: sp ? { p: sp, status: 'known', why: 'connect' } : music ? { status: 'unknown', why: a.source === sc.spotify_source ? 'connect' : 'radio' } : { status: 'none' },
      vol: a.volume_level ?? null, muted: !!a.is_volume_muted,
      // whose Spotify can play there right now (Spotify only starts music on a device the account already sees)
      reach: Object.fromEntries(people.filter((p) => p.spotify).map((p) => [p.person, (A(p.spotify).source_list || []).find(isStereo) || null])),
    };
  }
  const count = groups.filter((g) => g.playing).length + speakers.filter((x) => x.playing).length + (stereo?.playing ? 1 : 0);
  const avatars = [];
  for (const w of [...groups.filter((g) => g.playing).map((g) => g.who), stereo?.playing ? stereo.who : null]) if (w?.p && !avatars.includes(w.p)) avatars.push(w.p);
  const unit = (id) => groups.find((g) => g.id === id) || spkAll.find((u) => u.id === id) || null; // a Sonos group or a speaker, by its id
  return { now, people, groups, listed: groups.filter((g) => g.listed), active: groups.filter((g) => g.active), groupOf, rooms, speakers, spk: spkAll, unit, stereo, count, avatars, stereoName };
}

// ---------- the page ----------
const STYLE = `
:host { display: block; }
.mu { --bg: #14181d; --panel: #191e24; --card: #232930; --raised: #2c333b; --tile: #1b2026; --line: #353c45; --outline: #737d89; --tx: #e9edf2; --tx2: #b6c0cc; --tx3: #9aa5b3;
  --amber: #f2b45c; --onamber: #2a1a05; --track: #6c7684; --red: #ff6b5b;
  position: relative; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; background: var(--bg); color: var(--tx); border: 0; border-radius: 0; box-shadow: none;
  transition: none; /* HA's ha-card eases all it changes over .3 s: the page's height, fitted to the screen, would be measured half way */
  font-family: var(--ha-font-family-body, Roboto, Roboto, Noto, sans-serif); font-size: 16px; line-height: 1.25; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
.mu *, .mu *::before, .mu *::after { box-sizing: border-box; }
:where(.mu) button { font: inherit; color: inherit; cursor: pointer; margin: 0; -webkit-tap-highlight-color: transparent; touch-action: manipulation; } /* :where - no weight, so each button's own colour wins */
:where(.mu) button:disabled, :where(.mu) button[aria-disabled="true"] { cursor: default; }
.mu :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.mu svg { flex: none; display: block; }
.mu h1, .mu h2, .mu h3, .mu p { margin: 0; }
.scroll { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.scroll > * { flex: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
/* the top row: the way home (as in the room view), then Stop all music */
.top { flex: none; display: flex; align-items: center; gap: 16px; padding: 20px 24px 0; }
.top .sp { flex: 1; }
.home { width: 56px; height: 56px; padding: 0; border-radius: 50%; border: 0; background: var(--amber); color: var(--onamber); display: grid; place-items: center; box-shadow: 0 2px 10px #0008; }
.btn { height: 56px; padding: 0 24px 0 18px; border-radius: 28px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-weight: 500; font-size: 18px; white-space: nowrap; }
.btn.light { background: var(--tx); color: var(--bg); border-color: var(--tx); }
.btn:disabled { background: transparent; border-color: #4a525c; color: var(--tx3); }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: clamp(320px, 40%, 560px) minmax(0, 1fr); gap: 24px; padding: 16px 24px; }
/* Rooms: every room in the order of the configuration, with what plays or is ready there */
.list { container: list / inline-size; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding-bottom: 4px; }
/* a narrow list (a small window): the rows take the phone's sizes, so the song and the rooms keep some room */
@container list (max-width: 420px) { .mu:not(.compact) .gw { font-size: 16px; column-gap: 10px; } .mu:not(.compact) .gq { font-size: 15px; } .mu:not(.compact) .gc { font-size: 14px; } .mu:not(.compact) .cover { width: 56px; height: 56px; } .mu:not(.compact) .gmain { gap: 10px; } .mu:not(.compact) .grow .rb { width: 48px; height: 48px; }
  .mu:not(.compact) .who .av, .mu:not(.compact) .who .ring { width: 40px; height: 40px; font-size: 17px; } }
.lh { font-size: 18px; font-weight: 600; color: var(--tx2); }
.lh.more { margin-top: 8px; }
.srow, .grow { display: flex; align-items: center; gap: 10px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); padding: 10px 13px 10px 10px; }
.srow { padding: 11px 12px 11px 16px; gap: 14px; }
.grow.sel { border: 2px solid var(--amber); padding: 9px 12px 9px 9px; }
.grow.idle { background: var(--tile); } .grow.idle .gmain { min-height: 52px; }
.grow.idle .cover { width: 48px; height: 48px; border-radius: 50%; color: var(--tx2); }
.grow.off { border-style: dashed; background: transparent; } .grow.off .gt, .grow.off .cover { color: var(--tx3); } .grow.off .cover { background: var(--tile); }
.gmain, .smain { flex: 1; min-width: 0; min-height: 82px; display: flex; align-items: center; gap: 14px; padding: 0; border: 0; background: transparent; text-align: left; }
.smain { min-height: 48px; }
.cover { width: 64px; height: 64px; border-radius: 10px; background: var(--raised) center / cover no-repeat; color: #6c7684; display: grid; place-items: center; flex: none; overflow: hidden; }
.cover img, .art img, .tart img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gtx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.gt { font-size: 20px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* where (each room: its area's icon and name) above what plays there - both read at a glance */
.gw { display: flex; flex-wrap: wrap; align-items: center; column-gap: 14px; row-gap: 2px; min-width: 0; font-size: 18px; font-weight: 600; color: var(--tx); }
.rmn { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }
.rmn > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.rmn ha-icon, .chip ha-icon { --mdc-icon-size: 22px; display: inline-flex; flex: none; color: var(--tx2); } .rmn > svg { color: var(--tx2); }
.cover ha-icon { --mdc-icon-size: 26px; display: inline-flex; }
.gq { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 16px; color: #d3dae2; }
.gq .gt { font-size: inherit; font-weight: 400; min-width: 0; } .gq .by { color: var(--tx3); } .gq .sti { color: var(--amber); }
.rb:disabled, .pp:disabled { cursor: default; }
.gc { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 15px; color: var(--tx3); } .gc svg { flex: none; } .gc > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.t3 { display: flex; align-items: center; gap: 8px; font-size: 17px; color: var(--tx2); min-width: 0; } .t3 svg { flex: none; } .t3 span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.grow.idle .gq, .gq.none { color: var(--tx3); } .grow.idle .gq .gt, .gq.none .gt { font-weight: 400; }
.ph .pt.gw { display: flex; flex-wrap: nowrap; overflow: hidden; font-size: 20px; font-weight: 500; }
.gr { display: flex; align-items: flex-start; gap: 6px; color: var(--tx2); }
.gr svg { margin-top: 1px; } .gr .eq { color: var(--amber); } .gr .pz { color: var(--tx3); }
.nw { white-space: nowrap; } .gr > span:last-child { min-width: 0; }
.gr .nw { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; } /* a room name longer than the line ends in … instead of running under the avatar */
.who { flex: none; display: grid; place-items: center; } /* who plays: the picture only */
.who .av, .who .ring { width: 48px; height: 48px; font-size: 20px; }
.av { width: 56px; height: 56px; border-radius: 50%; background: #3a424c; display: grid; place-items: center; font-size: 22px; font-weight: 600; flex: none; object-fit: cover; color: var(--tx); }
.av.q { background: var(--raised); color: var(--tx2); }
.ring { width: 56px; height: 56px; border-radius: 50%; border: 2.5px dashed var(--tx3); flex: none; animation: spin 2.4s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .ring, .spin { animation: none !important; } }
.rb { width: 56px; height: 56px; padding: 0; border-radius: 50%; border: 1.5px solid var(--outline); background: var(--raised); display: grid; place-items: center; flex: none; }
.sico { width: 48px; height: 48px; border-radius: 50%; background: var(--raised); color: var(--tx2); display: grid; place-items: center; flex: none; }
.stx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.stx b { font-size: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stx span { color: var(--tx3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pill { height: 48px; padding: 0 16px 0 12px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 8px; font-weight: 500; white-space: nowrap; flex: none; }
.pill.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
/* Music on the right, always; Now playing slides up over it from the bar, and closes again with its ⌄ */
.pane { container: pane / inline-size; position: relative; min-height: 0; min-width: 0; display: flex; flex-direction: column; border-radius: 18px; background: var(--panel); border: 1px solid var(--raised); padding: 22px 24px; }
.mus { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; }
.sheet { position: absolute; inset: -1px; z-index: 3; display: flex; flex-direction: column; gap: 16px; padding: 22px 24px; border-radius: 18px; background: #1d232a; border: 1px solid var(--line); box-shadow: 0 -12px 40px #000a; animation: shup .28s cubic-bezier(.2, .7, .2, 1) both; }
.sheet[hidden] { display: none; }
.hassheet .mus { visibility: hidden; } /* under the sheet: kept as it was (its scroll too), out of reach of the keyboard and screen readers */
@keyframes shup { from { transform: translateY(40px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
.npc svg { rotate: 90deg; }
/* in progress (see _pend): a ring turning around a round button, a spinner in place of a pill's or chip's icon, a spinner over a tile */
.rb, .pp, .tb, .ib, .rm { position: relative; }
.rb.busy::after, .pp.busy::after, .tb.busy::after, .ib.busy::after, .rm.busy::after { content: ''; position: absolute; inset: -5px; border-radius: 50%; border: 3px solid transparent;
  border-top-color: var(--amber); border-right-color: var(--amber); animation: spin .9s linear infinite; animation-delay: var(--bd, 0s); pointer-events: none; }
.btn.busy > svg, .pill.busy > svg, .chip.busy > svg, .chip.busy > ha-icon { display: none; }
.btn.busy::before, .pill.busy::before, .chip.busy::before { content: ''; flex: none; width: 20px; height: 20px; border-radius: 50%; border: 2.5px solid #4a525c; border-top-color: var(--amber);
  animation: spin .9s linear infinite; animation-delay: var(--bd, 0s); }
.tart { position: relative; }
.tile.busy .tart, .tile.now .tart { outline: 3px solid var(--amber); outline-offset: 3px; }
.tst { position: absolute; inset: 0; display: grid; place-items: center; background: #000a; }
.tst .spin { width: 44px; height: 44px; border-width: 4px; border-color: #ffffff33; border-top-color: var(--amber); animation-duration: .9s; }
.tst.on { background: transparent; place-items: end start; padding: 8px; }
.teq { width: 40px; height: 40px; border-radius: 50%; background: var(--amber); color: var(--onamber); display: grid; place-items: center; box-shadow: 0 2px 8px #0008; }
.tile.busy .ts, .tile.now .ts { color: var(--amber); }
.qn .spin { width: 22px; height: 22px; }
/* a press shows at once */
:where(.mu) button:not(:disabled):not([aria-disabled="true"]):active { transform: scale(.96); }
:where(.mu) button { transition: transform .08s ease; }
@media (prefers-reduced-motion: reduce) { .busy::after, .busy::before, .tst .spin { animation: none !important; } :where(.mu) button:active { transform: none; } }
/* the bar along the bottom: the chosen room's music */
.np { flex: none; display: flex; align-items: center; gap: 16px; min-height: 96px; padding: 12px 24px calc(12px + env(safe-area-inset-bottom)); background: var(--panel); border-top: 1px solid var(--raised); }
.np:empty { display: none; }
.npi { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 0; border: 0; background: transparent; text-align: left; }
.npi .cover { width: 64px; height: 64px; }
.nptr { flex: none; display: flex; align-items: center; gap: 4px; } .nptr .pp { width: 64px; height: 64px; }
.npv { flex: none; width: clamp(200px, 24%, 340px); display: flex; align-items: center; gap: 8px; } .npv .vp { width: 48px; }
.npx svg { rotate: -90deg; transition: rotate .2s; } .npx[aria-expanded="true"] svg { rotate: 90deg; }
.ph { flex: none; display: flex; align-items: center; gap: 10px; min-width: 0; }
.ph .pt { flex: 1; min-width: 0; font-size: 20px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ph .sub { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .ph .sub small { color: var(--tx3); font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pb { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; }
.ib { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 1px solid var(--outline); background: var(--raised); display: grid; place-items: center; flex: none; }
.ib.flat { border: 0; background: transparent; }
.ib.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
.hero { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.art { width: 216px; height: 216px; border-radius: 14px; background: var(--raised); color: #6c7684; display: grid; place-items: center; flex: none; overflow: hidden; }
.info { flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.t1 { font-size: 30px; font-weight: 500; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.t2 { font-size: 18px; color: var(--tx2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wl { display: flex; align-items: center; gap: 12px; margin-top: 2px; min-width: 0; }
.wl .wt { display: flex; flex-direction: column; min-width: 0; } .wl b { font-size: 20px; font-weight: 500; } .wl small { color: var(--tx3); font-size: 16px; }
.live { display: flex; align-items: center; gap: 8px; font-size: 18px; color: var(--tx2); } .live i { width: 10px; height: 10px; border-radius: 50%; background: var(--amber); }
.seek { display: flex; align-items: center; gap: 12px; margin-top: 2px; }
.tc { width: 48px; color: var(--tx2); font-variant-numeric: tabular-nums; } .tc.end { text-align: right; }
.tr { display: flex; align-items: center; justify-content: space-between; padding: 0 24px; margin-top: 4px; }
.tr.solo { justify-content: flex-start; padding: 0; }
.tb { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 0; background: transparent; color: var(--tx2); display: grid; place-items: center; flex: none; }
.tb.big { width: 56px; height: 56px; color: var(--tx); }
.tb.on { background: var(--amber); color: var(--onamber); }
.pp { width: 72px; height: 72px; padding: 0; border-radius: 50%; border: 0; background: var(--tx); color: var(--bg); display: grid; place-items: center; flex: none; }
.sh { font-size: 18px; font-weight: 600; color: var(--tx2); margin-bottom: -6px; }
.vrows { display: flex; flex-direction: column; gap: 8px; }
.vrow { height: 60px; border-radius: 12px; background: var(--tile); display: flex; align-items: center; gap: 8px; padding: 0 8px 0 16px; }
.vrow.grp { background: var(--card); }
.vrow .vn { width: 130px; font-size: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: none; } .vrow.grp .vn { font-weight: 500; }
.vp { width: 56px; text-align: right; color: var(--tx2); font-variant-numeric: tabular-nums; flex: none; white-space: nowrap; }
.vx { width: 48px; flex: none; }
.rm { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 0; background: transparent; color: var(--tx2); display: grid; place-items: center; flex: none; }
/* a narrow pane (a small window): the buttons in its head go to a line of their own, the cover shrinks, and what plays goes under the cover when there is no room beside it */
.mus > .ph, .sheet > .ph { flex-wrap: wrap; row-gap: 10px; } .mus > .ph .pt, .sheet > .ph .pt { flex: 1 1 120px; }
@container pane (max-width: 600px) { .hero { gap: 16px; } .art { width: 140px; height: 140px; } .tr { padding: 0; } .vrow .vn { width: 96px; } .vp { width: 46px; } }
@container pane (max-width: 440px) { .vrow [data-act$="vdn"], .vrow [data-act$="vup"] { display: none; } .vrow .vn { width: 84px; } } /* the slider alone: no room for - and + */
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.chips .lbl { color: var(--tx3); margin-right: 2px; }
.chip { height: 48px; padding: 0 18px 0 12px; border-radius: 24px; border: 1px solid var(--outline); background: transparent; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; max-width: 100%; }
.chip.nob { padding: 0 18px; }
.chip .c3 { color: var(--tx3); overflow: hidden; text-overflow: ellipsis; }
.chip.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); font-weight: 500; } .chip.on .c3 { color: inherit; font-weight: 400; }
.chip:disabled { border-style: dashed; color: var(--tx3); }
input[type=range] { -webkit-appearance: none; appearance: none; background: transparent; height: 48px; margin: 0; cursor: pointer; flex: 1; min-width: 0; touch-action: none; --v: 0%; }
input[type=range]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--amber) var(--v), var(--track) var(--v)); }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; margin-top: -9px; border-radius: 50%; background: var(--amber); border: 3px solid var(--panel); }
input[type=range]::-moz-range-track { height: 6px; border-radius: 3px; background: var(--track); }
input[type=range]::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--amber); }
input[type=range]::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: var(--amber); border: 3px solid var(--panel); }
input[type=range]:disabled { opacity: .45; cursor: default; }
/* Play music */
.ptitle { font-size: 20px; font-weight: 500; }
.h3 { font-size: 18px; font-weight: 600; color: var(--tx2); margin-top: 4px; }
.seg { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 30px; border: 1px solid var(--outline); background: var(--tile); max-width: 100%; min-width: 0; }
.seg button { height: 52px; padding: 0 22px; border-radius: 26px; border: 0; background: transparent; font-weight: 500; font-size: 18px; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; flex: 1 1 auto; overflow: hidden; }
.seg button span { overflow: hidden; text-overflow: ellipsis; }
.seg button.on { background: var(--amber); color: var(--onamber); }
.seg button small { font-size: 16px; font-weight: 400; color: var(--tx2); } .seg button.on small { color: inherit; }
.hint { color: var(--tx2); }
.pchip { height: 56px; padding: 0 20px 0 8px; border-radius: 28px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 10px; font-weight: 500; font-size: 18px; }
.pchip .av { width: 40px; height: 40px; font-size: 17px; }
.pchip.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); } .pchip.on .av:not(img) { background: var(--onamber); color: var(--amber); }
.tabs { display: flex; gap: 8px; border-bottom: 1px solid var(--raised); margin-top: 4px; overflow-x: auto; scrollbar-width: none; }
.tabs button { height: 48px; padding: 0 16px; border: 0; border-bottom: 3px solid transparent; background: transparent; font-weight: 500; font-size: 18px; white-space: nowrap; }
.tabs button[aria-selected="true"] { border-bottom-color: var(--amber); }
.tabs button[aria-disabled="true"] { color: var(--tx3); font-weight: 400; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
.tw { position: relative; min-width: 0; display: flex; } .tw > .tile { flex: 1; min-width: 0; }
.tmore { position: absolute; top: 4px; right: 4px; width: 44px; height: 44px; border-radius: 22px; border: 0; padding: 0; background: rgba(18, 20, 23, .72); color: #fff; display: grid; place-items: center; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.spacts { display: flex; gap: 10px; align-items: center; margin-top: 12px; flex-wrap: wrap; } .spacts .pill.pri { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
.spacts .pill.ico { padding: 0; width: 48px; justify-content: center; }
.dlg.msheet { gap: 4px; padding: 18px 10px 10px; } .msheet h2, .msheet .dsub { padding: 0 12px; } .msheet .dsub { margin-bottom: 8px; }
.mopt { display: flex; align-items: center; gap: 16px; min-height: 56px; padding: 0 14px; border: 0; border-radius: 12px; background: transparent; color: var(--tx); font-size: 18px; text-align: left; }
.mopt:hover, .mopt:focus-visible { background: var(--raised); } .mopt svg { color: var(--tx2); flex: none; }
.msheet .acts { margin-top: 4px; }
.tile { display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: transparent; text-align: left; min-width: 0; }
.tile[aria-disabled="true"] { opacity: .45; }
.tart { width: 100%; aspect-ratio: 1; border-radius: 12px; background: var(--raised); color: #6c7684; display: grid; place-items: center; overflow: hidden; }
.tile .tn { font-weight: 500; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.tile .ts { color: var(--tx3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.crumb { align-self: flex-start; height: 48px; padding: 0 16px 0 8px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 6px; font-weight: 500; }
.crumb svg { transform: rotate(180deg); }
.note2 { color: var(--tx3); }
.state { height: 64px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); display: flex; align-items: center; gap: 12px; padding: 0 8px 0 14px; }
.state > span:not(.sic) { flex: 1; display: flex; flex-direction: column; gap: 2px; } .state small { color: var(--tx3); font-size: 16px; } .state b { font-weight: 500; }
.sic { width: 40px; height: 40px; border-radius: 50%; background: var(--raised); display: grid; place-items: center; flex: none; } .sic.err { color: var(--red); }
.spin { width: 24px; height: 24px; border-radius: 50%; border: 2.5px solid #4a525c; border-top-color: var(--tx); animation: spin 1s linear infinite; }
/* the queue */
.qrow { display: flex; align-items: center; gap: 4px; border-radius: 12px; }
.qrow.cur { background: var(--card); border: 2px solid var(--amber); }
.qmain { flex: 1; min-width: 0; min-height: 64px; display: flex; align-items: center; gap: 14px; padding: 0 8px 0 10px; border: 0; background: transparent; text-align: left; }
.qn { width: 48px; height: 48px; border-radius: 8px; background: var(--raised); color: var(--tx3); display: grid; place-items: center; flex: none; font-variant-numeric: tabular-nums; }
.qrow.cur .qn { color: var(--amber); }
.qt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .qt b { font-size: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .qt small { color: var(--tx2); font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* phone: Rooms with the bar (mini) and Play music / Stop all music at the bottom; Music and Now playing are screens over it */
.bar { display: none; }
.layer { position: absolute; inset: 0; z-index: 5; background: var(--panel); display: flex; flex-direction: column; }
.layer.nlayer { z-index: 7; }
.mlayer .pb { padding-bottom: calc(96px + env(safe-area-inset-bottom)) !important; } /* the mini bar stays over Music */
.layer[hidden] { display: none; }
.mu.compact .top { display: none; }
.mu.compact .cols { grid-template-columns: minmax(0, 1fr); padding: 12px 16px 0; gap: 0; }
.mu.compact .pane { display: none; }
.mu.compact .list { gap: 8px; padding-bottom: calc(176px + env(safe-area-inset-bottom)); }
.mu.compact .np { position: absolute; left: 0; right: 0; bottom: calc(80px + env(safe-area-inset-bottom)); z-index: 6; min-height: 72px; padding: 8px 8px 8px 12px; gap: 8px; }
.mu.compact .npi .cover { width: 48px; height: 48px; } .mu.compact .npi .gw { font-size: 16px; } .mu.compact .npi .gq { font-size: 15px; } .mu.compact .npi .gc { display: none; }
.mu.compact .npv { display: none; } .mu.compact .nptr .pp { width: 48px; height: 48px; }
.mu.compact.hasmusic .np { bottom: 0; padding-bottom: calc(8px + env(safe-area-inset-bottom)); }
.mu.compact.haslayer .np { display: none; }
.mu.compact .lh { font-size: 16px; }
.mu.compact .bar { display: flex; gap: 8px; position: absolute; left: 0; right: 0; bottom: 0; z-index: 4; padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); background: var(--bg); border-top: 1px solid var(--raised); }
.mu.compact .bar .btn { flex: 1; min-width: 0; padding: 0 12px; font-size: 18px; }
.mu.compact .grow { padding: 6px 8px 6px 6px; } .mu.compact .grow.sel { padding: 5px 7px 5px 5px; }
.mu.compact .gmain { min-height: 68px; gap: 10px; }
.mu.compact .cover { width: 56px; height: 56px; }
.mu.compact .gt { font-size: 18px; } .mu.compact .gw { font-size: 16px; column-gap: 10px; } .mu.compact .gq { font-size: 15px; } .mu.compact .gc { font-size: 14px; } .mu.compact .rmn ha-icon { --mdc-icon-size: 20px; }
.mu.compact .av:not(.big) { width: 40px; height: 40px; font-size: 17px; } .mu.compact .who .ring { width: 40px; height: 40px; }
.mu.compact .ring:not(.big) { width: 40px; height: 40px; }
.mu.compact .rb { width: 48px; height: 48px; }
.mu.compact .srow { padding: 6px 8px 6px 12px; gap: 10px; } .mu.compact .stx b { font-size: 16px; }
.layer .ph { height: 56px; padding: 0 8px; gap: 8px; }
.layer .ph h1 { font-size: 20px; font-weight: 500; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.layer .pb { padding: 0 16px 24px; gap: 12px; }
.layer .pb.wide { padding: 0 20px 24px; }
.layer .pt1 { font-size: 20px; font-weight: 500; }
.layer .hero { gap: 16px; align-items: center; } .layer .art { width: 120px; height: 120px; border-radius: 12px; }
.layer .t1 { font-size: 20px; } .layer .t2 { font-size: 16px; }
.layer .wl b { font-size: 18px; } .layer .av.big, .layer .ring.big { width: 40px; height: 40px; font-size: 17px; }
.layer .tr { padding: 0; }
.layer .full { width: 100%; height: 48px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-weight: 500; font-size: 18px; }
.vcard { border-radius: 12px; background: var(--card); border: 1px solid var(--line); padding: 6px 8px 6px 14px; display: flex; flex-direction: column; gap: 6px; }
.vcard .vl1 { display: flex; align-items: center; gap: 16px; min-height: 40px; } .vcard .vl1 .vn { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vcard.grp .vl1 .vn { font-weight: 500; }
.vcard .vl1 .vp { width: auto; padding-right: 8px; } .vcard .vl1 .ib.flat { margin: -4px 0; }
.vcard .vl2 { display: flex; align-items: center; gap: 8px; }
.srow2 { min-height: 64px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); display: flex; align-items: center; gap: 12px; padding: 0 8px 0 14px; text-align: left; width: 100%; }
.srow2 > .st { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .srow2 small { color: var(--tx3); font-size: 16px; } .srow2 b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.srow2[aria-expanded="true"] > svg:last-child { transform: rotate(90deg); }
.srow2 .av { width: 40px; height: 40px; font-size: 17px; }
.layer .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.layer .tabs button { flex: 1; padding: 0 8px; font-size: 16px; }
/* dialogs, the snackbar, the reconnect banner */
.scrim { position: absolute; inset: 0; z-index: 20; background: #000000a6; display: grid; place-items: center; padding: 16px; }
.scrim[hidden] { display: none; }
.dlg { width: min(560px, 100%); border-radius: 14px; background: #262b31; border: 1px solid #383c41; box-shadow: 0 16px 40px #000a; padding: 22px 22px 18px; display: flex; flex-direction: column; gap: 10px; }
.dlg h2 { font-size: 20px; font-weight: 500; } .dlg p { font-size: 18px; line-height: 1.4; color: var(--tx2); } .dlg .dsub { color: var(--tx3); }
.dlg .acts { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 8px; flex-wrap: wrap; }
.dlg .acts .st { flex: 1; color: var(--tx2); }
.dbtn { height: 48px; padding: 0 20px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); font-weight: 500; }
.dbtn.pri { background: var(--tx); color: var(--bg); border-color: var(--tx); }
.snack { position: absolute; left: 16px; bottom: 112px; z-index: 15; width: min(560px, calc(100% - 32px)); min-height: 64px; border-radius: 12px; background: var(--tx); color: var(--bg); box-shadow: 0 8px 24px #0009;
  display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 18px; }
.snack[hidden] { display: none; }
.mu:not(.compact) .snack { left: auto; right: 24px; } /* a tablet: over Music's corner, not over the rooms */
.snack span { flex: 1; line-height: 1.3; }
.snack button { height: 48px; padding: 0 16px; border-radius: 24px; border: 0; background: transparent; color: var(--bg); font-weight: 700; font-size: 18px; flex: none; }
.mu.compact .snack { bottom: calc(168px + env(safe-area-inset-bottom)); } .mu.compact.hasmusic .snack { bottom: calc(88px + env(safe-area-inset-bottom)); } .mu.compact.haslayer .snack { bottom: calc(16px + env(safe-area-inset-bottom)); }
.banner { position: absolute; left: 16px; right: 16px; top: 16px; z-index: 16; border-radius: 12px; background: var(--raised); border: 1px solid #383c41; padding: 12px 16px; display: flex; align-items: center; gap: 12px; box-shadow: 0 8px 24px #0009; }
.banner[hidden] { display: none; }
`;

export class MusicPage {
  constructor(card, cfg) {
    this.card = card; this.cfg = cfg.music; this.m = cfg.music; this.idleSec = cfg.ui?.idle?.seconds ?? 300;
    this.base = musicEntities(this.m); this.ids = this.base;
    this.mem = {}; this.sel = null; this.selAt = 0; this.sheet = null; this.layer = null; this.mopen = false; this.pl = null; this.drag = null; this.vt = 0;
    this.q = null; this.fav = { img: {}, radio: {}, at: 0 }; this.spc = {}; this.stTry = null; this.on = true; this.ctx = store.get('ctx', {}) || {};
    const root = card.shadowRoot || card.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${STYLE}</style>
      <ha-card class="mu">
        <div class="top">
          <button type="button" class="home" data-act="home" aria-label="Back to the house" title="Back to the house">${ic('home', 28)}</button>
          <span class="sp"></span>
          <button type="button" class="btn" data-act="stop-all">${ic('stop')}Stop all music</button>
        </div>
        <div class="cols"><div class="list scroll" id="list"></div><section class="pane" id="pane" aria-label="Music"><div class="mus" id="music"></div><div class="sheet" id="sheet" role="region" aria-label="Now playing" hidden></div></section></div>
        <div class="np" id="np" role="region" aria-label="Now playing"></div>
        <div class="bar"><button type="button" class="btn light" data-act="play-new">${ic('play')}Play music</button><button type="button" class="btn" data-act="stop-all">${ic('stop')}Stop all music</button></div>
        <div class="layer mlayer" id="mlayer" hidden></div>
        <div class="layer nlayer" id="layer" hidden></div>
        <div class="snack" id="snack" role="status" hidden><span></span><button type="button"></button></div>
        <div class="banner" id="banner" role="status" hidden><span class="spin"></span><span>Reconnecting to Home Assistant… The buttons work again as soon as it is back.</span></div>
        <div class="scrim" id="scrim" hidden></div>
      </ha-card>`;
    this.el = root.querySelector('.mu'); this.$ = (s) => root.getElementById(s) || this.el.querySelector(s);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b || !this.el.contains(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
      this._act(b.dataset.act, b.dataset, b);
    });
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.$('#scrim').hidden) this.$('#scrim').click(); });
    this.el.addEventListener('input', (e) => this._range(e.target, false));
    this.el.addEventListener('change', (e) => this._range(e.target, true));
    // nothing on the page is rebuilt while a finger is on it (a tap that lands while a list is redrawn is lost)
    this.el.addEventListener('pointerdown', () => { this.down = Date.now(); this._armIdle(); }, true);
    const up = () => setTimeout(() => { this.down = false; this.drag = null; this.seeking = null; if (this.pending) { this.pending = false; this.render(); } }, 60); // a cancelled drag must not keep the page from updating
    for (const t of ['pointerup', 'pointercancel']) { this.el.addEventListener(t, up, true); window.addEventListener(t, up, true); } // also a finger lifted outside the page
    this.ro = new ResizeObserver(() => this._layout()); this.ro.observe(this.el);
    this._onVp = () => this._fit(); window.addEventListener('resize', this._onVp); window.visualViewport?.addEventListener('resize', this._onVp);
    this.resume();
  }
  set hass(h) {
    const old = this._h; this._h = h; LOCALE = h.locale || null;
    const m = resolveMusic(h, this.cfg); if (m !== this.m) { this.m = m; this.base = musicEntities(m); this.ids = this.base; return this.render(true); } // a player added to or deleted from HA
    if (!old || old.connected !== h.connected || this.ids.some((id) => old.states[id] !== h.states[id])) this.render();
  }
  get hass() { return this._h; }
  // the card's view is cached by HA: it is detached when another view is shown and attached again when it comes back
  pause() { clearTimeout(this.chkT); this.sf?.stop(); this.on = false; this.down = 0; this.drag = null; clearInterval(this.tick); clearTimeout(this.idle); }
  resume() {
    this.on = true; clearInterval(this.tick); this.tick = setInterval(() => this._tick(), 1000);
    this.sel = null; this.sheet = null; this.layer = null; this.mopen = false; // back on the page: it opens on what plays (else the room used last), as the first time
    requestAnimationFrame(() => this._fit()); setTimeout(() => this._fit(), 400); this._armIdle(); this.render();
  }
  destroy() { this.pause(); this.sf?.destroy(); this.ro?.disconnect(); window.removeEventListener('resize', this._onVp); window.visualViewport?.removeEventListener('resize', this._onVp); }

  // ---------- layout ----------
  _fit() { (this.sf ||= new FIT.ScreenFit(this.el, 360)).fit(); } // exactly the screen below HA's header: the page itself never scrolls, the lists inside it do
  _layout() {
    const r = this.el.getBoundingClientRect(), c = r.width < 760 || r.height < 520;
    if (c === this.compact) return;
    this.compact = c; this.el.classList.toggle('compact', c);
    if (c && this.sheet) { this.layer = this.sheet; this.sheet = null; }                 // Now playing: a sheet on a tablet, its own screen on a phone
    if (!c) { if (this.layer) this.sheet = this.layer; this.layer = null; this.mopen = false; }
    this.render(true);
  }
  _armIdle() { // back to the house after the same idle time as the house overview
    clearTimeout(this.idle); if (!this.on || !(this.idleSec > 0)) return;
    this.idle = setTimeout(() => { if (this.on && this.el.isConnected && !this.compact) this._home(); }, this.idleSec * 1000); // not on a phone: its user is reading
  }
  _home() { this._nav(musicPath(this.m.back || '')); }
  _nav(path) { history.pushState(null, '', path); window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } })); }

  // ---------- rendering ----------
  // Three places, each with one job, and nothing moves by itself (as the big music apps do it):
  //   Rooms (left; the main screen on a phone)  every room in the order of the configuration: what plays or is ready, who, play/pause
  //   Music (right; its own screen on a phone)  Plays in, Music from, Sonos favourites / Spotify - starting something keeps you there
  //   the bar along the bottom                  the chosen room's music; a tap opens Now playing over the Music, closed with ⌄
  // The chosen room (amber on the left) is the room the page works with: the bar shows it and Music plays there.
  _set(el, html) { // redraw only what changed; a list someone scrolled stays where it was (new content - another tab or folder - starts at the top)
    if (!el || el._h === html) return false;
    const scs = () => [...(el.matches('.scroll') ? [el] : []), ...el.querySelectorAll('.scroll')]; // the lists in it, and it when it is one
    const keep = this.fresh ? [] : scs().map((_, i) => FIT.keepPlace(() => scs()[i], { redraw: true }));
    el._h = html; el.innerHTML = html;
    for (const k of keep) k();
    return true;
  }
  render(force) {
    const h = this._h; if (!h || !this.el) return;
    if (!force && ((this.down && Date.now() - this.down < 8000) || this.drag)) { this.pending = true; return; } // a touch that never ended (the app put away mid-touch) holds it 8 s at most
    const md = this.md = musicModel(h, this.m, this.mem), C = this.compact;
    this.ids = [...new Set([...this.base, ...md.groups.map((g) => g.coord)])];
    this._maWho(md); this._pick(md); this._settle(md); this._ctxCheck(md);
    const playing = md.groups.some((g) => g.playing) || md.speakers.length || md.stereo?.playing, sa = this._b('stopall');
    for (const b of this.el.querySelectorAll('[data-act="stop-all"]')) { b.disabled = !playing && !sa.b; b.classList.toggle('busy', !!sa.b); if (sa.b) { b.setAttribute('aria-busy', 'true'); b.dataset.bk = 'stopall'; } else { b.removeAttribute('aria-busy'); delete b.dataset.bk; } }
    this.$('#banner').hidden = h.connected !== false;
    this._set(this.$('#list'), this._listHtml(md));
    this._set(this.$('#np'), this._barHtml(md));
    const sh = this.$('#sheet'), L = this.$('#layer'), M = this.$('#mlayer');
    this._set(this.$('#music'), C ? '' : this._playHtml(md, false));
    sh.hidden = C || !this.sheet; this._set(sh, sh.hidden ? '' : this._sheetHtml(md, this.sheet, false));
    L.hidden = !C || !this.layer; this._set(L, L.hidden ? '' : this._sheetHtml(md, this.layer, true));
    M.hidden = !C || !this.mopen; this._set(M, M.hidden ? '' : this._playHtml(md, true));
    this.el.classList.toggle('haslayer', !L.hidden); this.el.classList.toggle('hasmusic', !M.hidden); this.el.classList.toggle('hassheet', !sh.hidden);
    this.fresh = false;
    // "Checking" ends at a known time: a redraw then, whether the page's clock runs or not
    const chk = md.groups.filter((g) => g.who.status === 'checking').map((g) => g.who.until).filter(Boolean);
    clearTimeout(this.chkT); if (chk.length) this.chkT = setTimeout(() => this.render(), Math.max(50, Math.min(...chk) - Date.now() + 50));
    this._positions();
    for (const e of this.el.querySelectorAll('[data-bk]')) { const b = this.busy?.get(e.dataset.bk); if (b) e.style.setProperty('--bd', `-${(Date.now() - b.t0) % 900}ms`); } // a redrawn spinner goes on where it was
    if (this.focusTo) { this.el.querySelector(this.focusTo)?.focus({ preventScroll: true }); this.focusTo = null; } // the keyboard follows a sheet that opens or closes
  }
  // the room the page works with (its group, or the stereo): a tap on a room chooses it; on opening, what plays, else the room used last
  _pick(md) {
    const ok = (id) => (id === 'stereo' ? !!md.stereo : md.groups.some((g) => g.id === id) || md.spk.some((u) => u.id === id && this._spkCard(u)));
    if (this.sel && !ok(this.sel)) { // its group changed coordinator (a room left or joined): follow its rooms
      const g = (this.selRooms || []).map((r) => md.groupOf[r]).find(Boolean); this.sel = g ? g.id : null; if (this.sel) this._syncPl();
    }
    if (!this.sel) {
      const last = store.get('lastSel', null);
      const lg = md.groupOf[last], lu = lg && (!lg.spk || this._spkCard(lg)) ? lg : null;
      const g = md.groups.find((x) => x.playing) || md.spk.find((u) => this._spkCard(u) && u.playing) || (md.stereo?.playing ? { id: 'stereo' } : null) || (last === 'stereo' && md.stereo ? { id: 'stereo' } : lu) || md.listed[0] || md.groups[0];
      this.sel = g?.id || (md.stereo ? 'stereo' : null); if (this.sel) this._syncPl();
    }
    if (!this.pl) this._newPl();
    if (this.sel && this.sel !== 'stereo') this.selRooms = md.unit(this.sel)?.members;
    const qok = md.groups.some((g) => g.id === this.q?.coord && g.listed);
    if (this.sheet === 'queue' && !qok) this.sheet = 'now';
    if (this.layer === 'queue' && !qok) this.layer = 'now';
  }
  _who(w, big) {
    const p = w?.p;
    if (w?.status === 'known') return { v: this._av(p, big), n: p.name, s: w.why === 'sonos' ? `${poss(p.name)} account` : w.why === 'ma' ? 'Through Music Assistant' : `${poss(p.name)} Spotify` };
    if (w?.status === 'checking') return { v: `<span class="ring${big ? ' big' : ''}" aria-hidden="true"></span>`, n: big ? 'Checking who is playing…' : 'Checking', s: 'Spotify can take up to 30 s to tell', dim: 1 };
    if (w?.status === 'unknown') return { v: `<span class="av q${big ? ' big' : ''}" aria-hidden="true">${ic('help', 28)}</span>`, n: 'Unknown', dim: 1,
      s: w.why === 'radio' ? "Radio isn't linked to anyone" : w.why === 'connect' ? 'Spotify not linked' : w.why === 'ma' ? 'Started in Music Assistant' : 'Not linked to anyone' };
    return null;
  }
  // Music Assistant or Sonos: the choice on this tablet (Play through), else the first of play_through
  get via() { const pt = this.m.play_through || ['sonos'], v = store.get('via', null); return pt.includes(v) ? v : pt[0]; }
  get sonosOk() { return (this.m.play_through || ['sonos']).includes('sonos'); }
  _maUse(id) { const x = this.m.ma?.[id]; return this.via === 'assistant' && x && live(this._h.states[x]) ? x : null; } // its player, when Music Assistant is chosen and answers
  _spkCard(u) { return !!u.maId && (!!u.ma || !!this._maUse(u.id)); } // a speaker as a card (a place to play) - else only while it plays, to stop it
  _maWho(md) { // music started here through Music Assistant: whose music was chosen (Music Assistant itself doesn't say)
    for (const u of [...md.groups, ...md.spk]) if (u.ma) { const c = this.ctx[u.coord], p = c?.ma && c.p ? md.people.find((x) => x.person === c.p) : null; if (p) u.who = { p, status: 'known', why: 'ma' }; }
  }
  _av(p, big) { return p?.pic ? `<img class="av${big ? ' big' : ''}" src="${esc(p.pic)}" alt="">` : `<span class="av${big ? ' big' : ''}" aria-hidden="true">${esc(p?.ini || '?')}</span>`; }
  _listHtml(md) {
    const sel = this.sel, cards = [], seen = new Set();
    for (const r of md.rooms) { // every room, always in the order of the configuration (a group where its first room is): nothing moves when music starts
      if (seen.has(r.id)) continue;
      const g = r.ok ? md.groupOf[r.id] : null;
      if (!g) { cards.push(`<div class="grow idle off"><span class="gmain" role="img" aria-label="${esc(r.name)}: unavailable"><span class="cover">${ic('offline', 22)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${esc(r.name)}</span></span></span><span class="gq"><span class="gt">Unavailable</span></span></span></span></div>`); continue; }
      g.members.forEach((id) => seen.add(id));
      cards.push(this._card(g, sel === g.id));
    }
    if (md.stereo) cards.push(this._stereoCard(md.stereo, sel === 'stereo'));
    // Google / Cast speakers: one with a Music Assistant player is a place to play, like a room; the others only while they play, to stop them
    const mas = md.spk.filter((u) => this._spkCard(u)).map((u) => (u.ok ? this._card(u, sel === u.id) : `<div class="grow idle off"><span class="gmain" role="img" aria-label="${esc(u.name)}: unavailable"><span class="cover">${ic('offline', 22)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${esc(u.name)}</span></span></span><span class="gq"><span class="gt">Unavailable</span></span></span></span></div>`)).join('');
    const spk = mas + md.speakers.filter((x) => !this._spkCard(x)).map((x) => `<div class="srow"><button type="button" class="smain" data-act="info" data-e="${esc(x.id)}" aria-label="${esc(x.name)}: ${esc(x.title)}">
      <span class="sico">${this._big(x.icon)}</span><span class="stx"><b>${esc(x.name)}</b><span>${x.paused ? 'Paused · ' : ''}${esc(x.title)}</span></span></button>
      <button type="button" class="pill${this._b(`spk:${x.id}`).c}"${this._b(`spk:${x.id}`).a} data-act="stop-spk" data-e="${esc(x.id)}" aria-label="Stop ${esc(x.name)}">${ic('stop', 20)}Stop</button></div>`).join('');
    return `<h2 class="lh">Sonos</h2>${cards.join('')}${spk ? `<h2 class="lh more">Google</h2>${spk}` : ''}`;
  }
  // where it plays: each room with its HA area's icon (or icon: in the YAML) - as easy to read as what plays there
  _where(names, icons) { return names.map((n, i) => `<span class="rmn">${icons?.[i] ? `<ha-icon icon="${esc(icons[i])}"></ha-icon>` : ic('speaker', 20)}<span>${esc(n)}</span></span>`).join(''); }
  // what plays: the song and who sings it; on a third line where it comes from (a playlist or a radio station) when that is known
  _what(title, by, from, radio) {
    return `<span class="gq"><span class="gt">${esc(title)}${by && by !== title ? `<span class="by"> · ${esc(by)}</span>` : ''}</span></span>${from ? `<span class="gc">${ic(radio ? 'radio' : 'queue', 16)}<span>${esc(from)}</span></span>` : ''}`;
  }
  _from(g) { return g.list || g.station || this.ctx?.[g.coord]?.n || null; } // HA's playlist or station, else what was started here (until other music is queued there)
  _big(icon) { return icon ? `<ha-icon icon="${esc(icon)}"></ha-icon>` : ic('speaker', 22); } // a room with nothing: its icon where the cover would be
  _card(g, cur) { // a room (or a group): where, what plays or is ready there, whose it is, and play/pause; a tap chooses it
    const id = g.id, txt = and(g.names), sn = this._startingIn(id);
    const open = `<div class="grow${g.listed || sn ? '' : ' idle'}${cur ? ' sel' : ''}"><button type="button" class="gmain" data-act="sel" data-g="${esc(id)}"${cur ? ' aria-current="true"' : ''}`;
    if (sn) return `${open} aria-label="${esc(txt)}: starting ${esc(sn)}" aria-busy="true"><span class="cover">${ic('note', 28)}</span><span class="gtx"><span class="gw">${this._where(g.names, g.icons)}</span><span class="gq"><span class="gt sti">Starting ${esc(sn)}…</span></span></span></button>${this._spinBtn('rb', 28)}</div>`;
    if (!g.listed) return `${open} aria-label="${esc(txt)}: not playing"><span class="cover">${this._big(g.icons[0])}</span><span class="gtx"><span class="gw">${g.names.map((n) => `<span class="rmn"><span>${esc(n)}</span></span>`).join('')}</span><span class="gq"><span class="gt">Not playing</span></span></span></button></div>`;
    const w = g.playing || g.who?.status === 'known' ? this._who(g.who) : null; // paused: whose it was, when that is known (no "Checking" on old music)
    return `${open} aria-label="${esc(txt)}: ${esc(g.title)}${w ? ', ' + esc(w.n) : ''}${g.playing ? '' : ', paused'}">
      <span class="cover">${g.pic ? `<img src="${esc(g.pic)}" alt="" loading="lazy">` : ic('note', 28)}</span>
      <span class="gtx"><span class="gw">${this._where(g.names, g.icons)}</span>${this._what(g.title, g.by, this._from(g), g.radio)}</span>
      ${w ? `<span class="who" title="${esc(w.n)}">${w.v}</span>` : ''}</button>
      ${this._ppBtn('rb', id, g.playing, txt, 28)}</div>`;
  }
  _spinBtn(cls, size) { return `<button type="button" class="${cls} busy" aria-busy="true" aria-label="Starting" disabled>${ic('pause', size)}</button>`; } // music on its way: the ring where play/pause will be
  _ppBtn(cls, id, playing, name, size) { // play/pause: what it will be shows at once, with the ring until the room does it
    const k = this._b(`pp:${id}`), on = k.b ? k.b.want : playing;
    return `<button type="button" class="${cls}${k.c}"${k.a} data-act="pp" data-g="${esc(id)}" aria-label="${on ? 'Pause' : 'Play'}${name ? ' ' + esc(name) : ''}">${ic(on ? 'pause' : 'play', size)}</button>`;
  }
  _stState(st) { return !st.ok ? 'Unavailable' : st.idle ? 'On · not playing' : st.tv ? 'On · the TV is using it' : st.on ? 'On' : 'Off'; }
  _stereoCard(st, cur) {
    const open = `<div class="grow${st.active ? '' : ' idle'}${cur ? ' sel' : ''}"><button type="button" class="gmain" data-act="sel" data-g="stereo"${cur ? ' aria-current="true"' : ''}`;
    const sn = this._startingIn('stereo');
    if (sn) return `${open.replace(' idle', '')} aria-label="${esc(st.name)}: starting" aria-busy="true"><span class="cover">${ic('note', 28)}</span><span class="gtx"><span class="gw">${this._where([st.name], [st.icon])}</span><span class="gq"><span class="gt sti">Starting ${esc(sn)}…</span></span></span></button>${this._spinBtn('rb', 28)}</div>`;
    if (st.active) { // music plays there, or is paused: like a room
      const w = st.playing || st.who?.status === 'known' ? this._who(st.who) : null;
      return `${open} aria-label="${esc(st.name)}: ${esc(st.title)}${w ? ', ' + esc(w.n) : ''}${st.playing ? '' : ', paused'}">
        <span class="cover">${st.pic ? `<img src="${esc(st.pic)}" alt="" loading="lazy">` : ic('note', 28)}</span>
        <span class="gtx"><span class="gw">${this._where([st.name], [st.icon])}</span>${this._what(st.title, st.by, st.list, false)}</span>
        ${w ? `<span class="who" title="${esc(w.n)}">${w.v}</span>` : ''}</button>
        ${this._ppBtn('rb', 'stereo', st.playing, st.name, 28)}</div>`;
    }
    const s = this._stState(st), ko = this._b('stoff'), pw = st.idle ? `<button type="button" class="rb${ko.c}"${ko.a} data-act="stoff" aria-label="Turn off ${esc(st.name)}" title="Turn off">${ic('power', 26)}</button>` : ''; // on, nothing playing: one tap switches it off
    return `${open} aria-label="${esc(st.name)}: ${esc(s.toLowerCase())}"><span class="cover">${this._big(st.icon)}</span><span class="gtx"><span class="gw"><span class="rmn"><span>${esc(st.name)}</span></span></span><span class="gq"><span class="gt">${esc(s)}</span></span></span></button>${pw}</div>`;
  }
  // the chosen room's music, for the bar
  _selInfo(md) {
    if (this.sel === 'stereo') {
      const st = md.stereo; if (!st) return null;
      const w = st.active && st.who?.status === 'known' ? st.who.p : null;
      return { id: 'stereo', name: st.name, names: [st.name], icons: [st.icon], title: st.active ? st.title : this._stState(st), by: st.active ? st.by : '', from: st.active ? st.list : null, radio: false, who: w, pic: st.active ? st.pic : null, playing: st.playing, paused: st.paused, pp: st.active, skip: st.active && !!st.sp,
        vol: st.on ? { kind: 'r', key: st.c.entity, v: st.vol, muted: st.muted, name: st.name } : null };
    }
    const g = md.unit(this.sel); if (!g) return null;
    const A = (id) => this._h.states[id]?.attributes || {}, multi = g.members.length > 1, vols = g.members.map((id) => A(id).volume_level ?? 0);
    const w = g.listed && g.who?.status === 'known' ? g.who.p : null;
    return { id: g.id, name: and(g.names), names: g.names, icons: g.icons, title: g.listed ? g.title : 'Not playing', by: g.listed ? g.by : '', from: g.listed ? this._from(g) : null, radio: g.radio, who: w, pic: g.listed ? g.pic : null, playing: g.playing, paused: g.paused, pp: g.listed, skip: g.listed && !g.radio && !g.line,
      vol: multi ? { kind: 'g', key: g.id, v: vols.reduce((a, b) => a + b, 0) / vols.length, muted: g.members.every((id) => A(id).is_volume_muted), name: 'the group' }
        : { kind: 'r', key: g.id, v: A(g.id).volume_level, muted: !!A(g.id).is_volume_muted, name: g.names[0] } };
  }
  _barHtml(md) {
    const C = this.compact, x = this._selInfo(md); if (!x) return '';
    const open = C ? !!this.layer : !!this.sheet, id = esc(x.id), sn = this._startingIn(x.id);
    if (sn) { x.title = `Starting ${sn}…`; x.by = ''; x.from = null; x.who = null; x.pp = true; x.skip = false; x.starting = true; }
    const kp = this._b(`prev:${x.id}`), kn = this._b(`next:${x.id}`);
    const tr = !x.pp ? '' : `${x.skip && !C ? `<button type="button" class="tb big${kp.c}"${kp.a} data-act="prev" data-g="${id}" aria-label="Previous song">${ic('prev', 30)}</button>` : ''}${x.starting ? this._spinBtn('pp', C ? 28 : 32) : this._ppBtn('pp', x.id, x.playing, x.name, C ? 28 : 32)}${x.skip && !C ? `<button type="button" class="tb big${kn.c}"${kn.a} data-act="next" data-g="${id}" aria-label="Next song">${ic('next', 30)}</button>` : ''}`;
    let vol = '';
    if (!C && x.vol) {
      const v = Math.round((x.vol.v || 0) * 100), act = x.vol.kind === 'g' ? 'g' : '';
      vol = `<div class="npv"><button type="button" class="ib${x.vol.muted ? ' on' : ''}" data-act="${act}mute" data-e="${esc(x.vol.key)}" aria-label="Mute ${esc(x.vol.name)}" aria-pressed="${x.vol.muted}">${ic(x.vol.muted ? 'volOff' : 'volHigh', 22)}</button>
        <input type="range" min="0" max="100" step="1" value="${v}" style="--v:${v}%" data-${x.vol.kind === 'g' ? 'gvol' : 'vol'}="${esc(x.vol.key)}" aria-label="Volume, ${esc(x.vol.name)}"><span class="vp" data-pct="${esc(x.vol.key)}">${v}%</span></div>`;
    }
    return `<button type="button" class="npi" data-act="np" aria-expanded="${open}" aria-label="${open ? 'Close' : 'Open'} Now playing: ${esc(x.name)}"><span class="cover">${x.pic ? `<img src="${esc(x.pic)}" alt="">` : x.pp ? ic('note', C ? 24 : 28) : this._big(x.icons[0])}</span>
      <span class="gtx"><span class="gw">${this._where(x.names, x.icons)}</span>${x.starting ? `<span class="gq"><span class="gt sti">${esc(x.title)}</span></span>` : x.pp ? this._what(x.title, x.by, x.from, x.radio) : `<span class="gq none"><span class="gt">${esc(x.title)}</span></span>`}</span></button>${x.who && !x.starting ? `<span class="who" title="${esc(x.who.name)}">${this._av(x.who)}</span>` : ''}<div class="nptr">${tr}</div>${vol}
      <button type="button" class="ib npx" data-act="np" aria-expanded="${open}" aria-label="${open ? 'Close' : 'Open'} Now playing" title="Now playing">${ic('chevron')}</button>`;
  }
  _sheetHtml(md, kind, compact) { // Now playing (or its queue): over the Music on a tablet, its own screen on a phone
    if (kind === 'queue') return this._queueHtml(md, compact);
    if (this.sel === 'stereo') return md.stereo ? this._stereoHtml(md, compact) : '';
    const g = md.unit(this.sel); return g ? this._groupHtml(md, g, compact) : '';
  }
  _close(compact) { return `<button type="button" class="ib${compact ? ' flat' : ''} npc" data-act="npclose" aria-label="Close Now playing" title="Close">${ic('chevron')}</button>`; }
  _sleepEnd(coord) { const t = store.get('sleep', {})[coord]; return t && t > Date.now() ? t : null; }
  _transport(g, id) {
    const pp = this._ppBtn('pp', id, g.playing, '', 34);
    if (g.radio || g.line) return `<div class="tr solo">${pp}</div>`; // radio: nothing to skip, seek or shuffle
    const rep = { off: ['repeat', 'Repeat: off'], all: ['repeat', 'Repeat: all'], one: ['repeatOne', 'Repeat: one song'] }[g.repeat] || ['repeat', 'Repeat: off'];
    const k = (a) => this._b(`${a}:${id}`), ks = k('shuffle'), kp = k('prev'), kn = k('next'), kr = k('repeat');
    return `<div class="tr"><button type="button" class="tb${g.shuffle ? ' on' : ''}${ks.c}"${ks.a} data-act="shuffle" data-g="${esc(id)}" aria-label="Shuffle" aria-pressed="${g.shuffle}">${ic('shuffle')}</button>
      <button type="button" class="tb big${kp.c}"${kp.a} data-act="prev" data-g="${esc(id)}" aria-label="Previous song">${ic('prev', 32)}</button>${pp}
      <button type="button" class="tb big${kn.c}"${kn.a} data-act="next" data-g="${esc(id)}" aria-label="Next song">${ic('next', 32)}</button>
      <button type="button" class="tb${g.repeat !== 'off' ? ' on' : ''}${kr.c}"${kr.a} data-act="repeat" data-g="${esc(id)}" aria-label="${rep[1]}">${ic(rep[0])}</button></div>`;
  }
  _seek(g, id) {
    if (g.radio || g.line || !(g.dur > 0)) return '';
    return `<div class="seek"><span class="tc" data-cur="${esc(id)}">${mmss(g.pos)}</span><input type="range" min="0" max="${Math.round(g.dur)}" step="1" data-seek="${esc(id)}" aria-label="Position in the song" aria-valuetext="${mmss(g.pos)} of ${mmss(g.dur)}"><span class="tc end">${mmss(g.dur)}</span></div>`;
  }
  _groupHtml(md, g, compact) {
    const id = g.id, w = g.listed ? this._who(g.who, true) : null, end = g.spk ? null : this._sleepEnd(g.coord), qok = g.listed && !g.ma && !g.radio && !g.connect && !g.line && g.qsize > 0;
    const names = g.names.map((n) => `<span class="nw">${esc(n)}</span>`).join(' + ');
    const art = `<div class="art">${g.listed && g.pic ? `<img src="${esc(g.pic)}" alt="">` : ic(g.listed ? 'note' : 'speaker', compact ? 44 : 64)}</div>`;
    const whoH = w ? `<div class="wl">${w.v}<span class="wt"><b>${esc(w.n)}</b>${w.s ? `<small>${esc(w.s)}</small>` : ''}</span></div>` : '';
    const from = g.listed ? this._from(g) : null;
    const sub = !g.listed ? '' : `${g.radio ? `<div class="live"><i></i>Live radio</div>` : g.artist ? `<div class="t2">${esc(g.artist)}</div>` : ''}${from ? `<div class="t3">${ic(g.radio ? 'radio' : 'queue', 18)}<span>${esc(from)}</span></div>` : ''}`;
    const other = g.listed ? 'Play something else' : 'Play music', sleepLbl = end ? `Stops ${hhmm(end)}` : 'Sleep timer';
    const sleepB = !g.listed || g.spk ? '' : compact ? `<button type="button" class="ib${end ? ' on' : ' flat'}" data-act="sleep" data-g="${esc(id)}" aria-label="${end ? `Sleep timer: music stops at ${hhmm(end)}` : 'Sleep timer'}">${ic('sleep')}</button>`
      : `<button type="button" class="pill${end ? ' on' : ''}" data-act="sleep" data-g="${esc(id)}">${ic('sleep', 22)}${sleepLbl}</button>`;
    const kc = this._b(`clear:${g.coord}`), clr = !g.listed ? '' : compact ? `<button type="button" class="ib flat${kc.c}"${kc.a} data-act="clear" data-g="${esc(id)}" aria-label="Clear ${esc(and(g.names))}" title="Clear">${ic('clear')}</button>`
      : `<button type="button" class="pill${kc.c}"${kc.a} data-act="clear" data-g="${esc(id)}">${ic('clear', 22)}Clear</button>`;
    const head = compact
      ? `<div class="ph">${this._close(true)}<span style="flex:1"></span>${clr}${qok ? `<button type="button" class="ib flat" data-act="queue" data-g="${esc(id)}" aria-label="Queue">${ic('queue')}</button>` : ''}${sleepB}</div>`
      : `<div class="ph">${this._close(false)}<h2 class="pt gw">${this._where(g.names, g.icons)}</h2>${qok ? `<button type="button" class="pill" data-act="queue" data-g="${esc(id)}">${ic('queue', 22)}Queue</button>` : ''}${sleepB}
          ${clr}<button type="button" class="pill" data-act="else" data-g="${esc(id)}">${ic('other', 22)}${other}</button></div>`;
    const t1 = g.listed ? esc(g.title) : 'Not playing', ctl = g.listed ? `${this._seek(g, id)}${this._transport(g, id)}` : '';
    const hero = compact
      ? `<h1 class="pt1 gw">${this._where(g.names, g.icons)}</h1><div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}</div></div>${ctl}
         <button type="button" class="full" data-act="else" data-g="${esc(id)}">${ic('other', 22)}${other}</button>`
      : `<div class="hero">${art}<div class="info"><div class="t1">${t1}</div>${sub}${whoH}${ctl}</div></div>`;
    const A = this._h.states[g.id]?.attributes || {}, rooms = g.spk ? `<h3 class="sh">Volume</h3><div class="vrows">${this._volRow('r', g.id, 'Volume', A.volume_level, !!A.is_volume_muted, compact, g.id, false)}</div>` // a speaker: its own volume (no grouping)
      : `<h3 class="sh">Speakers</h3>${this._roomsHtml(md, g, compact)}`;
    return `${head}<div class="pb scroll${compact ? ' wide' : ''}">${hero}${rooms}</div>`;
  }
  _volRow(kind, id, name, vol, muted, compact, gid, canRemove) {
    const v = Math.round((vol || 0) * 100), act = kind === 'g' ? 'g' : '', key = kind === 'g' ? gid : id;
    const lbl = kind === 'g' ? 'the group' : name;
    const mute = `<button type="button" class="ib${muted ? ' on' : ''}" data-act="${act}mute" data-e="${esc(key)}" aria-label="Mute ${esc(lbl)}" aria-pressed="${muted}">${ic(muted ? 'volOff' : 'volHigh', 22)}</button>`;
    const dn = `<button type="button" class="ib" data-act="${act}vdn" data-e="${esc(key)}" aria-label="${esc(kind === 'g' ? 'Group' : name)} volume down">${ic('minus', 22)}</button>`;
    const up = `<button type="button" class="ib" data-act="${act}vup" data-e="${esc(key)}" aria-label="${esc(kind === 'g' ? 'Group' : name)} volume up">${ic('plus', 22)}</button>`;
    const rng = `<input type="range" min="0" max="100" step="1" value="${v}" style="--v:${v}%" data-${kind === 'g' ? 'gvol' : 'vol'}="${esc(key)}" aria-label="Volume, ${esc(lbl)}">`;
    const pct = `<span class="vp" data-pct="${esc(key)}">${muted && compact ? 'Muted · ' : ''}${v}%</span>`;
    const nm = kind === 'g' ? 'Group volume' : name;
    if (compact) {
      const kr = this._b(`rm:${id}`), more = canRemove ? `<button type="button" class="ib flat${kr.c}"${kr.a} data-act="roommenu" data-e="${esc(id)}" data-g="${esc(gid)}" aria-label="More for ${esc(name)}" aria-haspopup="dialog">${ic('dots', 22)}</button>` : '';
      return `<div class="vcard${kind === 'g' ? ' grp' : ''}"><div class="vl1"><span class="vn">${esc(nm)}</span>${pct}${more}</div><div class="vl2">${mute}${dn}${rng}${up}</div></div>`;
    }
    const kx = this._b(`rm:${id}`), rm = canRemove ? `<button type="button" class="rm${kx.c}"${kx.a} data-act="remove" data-e="${esc(id)}" data-g="${esc(gid)}" aria-label="Take ${esc(name)} out of the group">${ic('close', 22)}</button>` : '<span class="vx"></span>';
    return `<div class="vrow${kind === 'g' ? ' grp' : ''}"><span class="vn">${esc(nm)}</span>${mute}${dn}${rng}${up}${pct}${rm}</div>`;
  }
  _roomsHtml(md, g, compact) {
    const S = this._h.states, A = (id) => S[id]?.attributes || {}, multi = g.members.length > 1;
    const vols = g.members.map((id) => A(id).volume_level ?? 0), avg = vols.reduce((a, b) => a + b, 0) / (vols.length || 1);
    let h = '<div class="vrows">';
    if (multi) h += this._volRow('g', g.id, 'Group volume', avg, g.members.every((id) => A(id).is_volume_muted), compact, g.id, false);
    for (const id of g.members) h += this._volRow('r', id, md.rooms.find((r) => r.id === id)?.name || A(id).friendly_name || id, A(id).volume_level, !!A(id).is_volume_muted, compact, g.id, multi);
    h += '</div>';
    const others = md.rooms.filter((r) => !g.members.includes(r.id));
    if (others.length) h += `<div class="chips">${compact ? '' : '<span class="lbl">Add a speaker:</span>'}${others.map((r) => {
      const busy = r.busy ? (r.busy.who.p ? `${r.busy.who.p.name} is playing` : 'playing') : '';
      const ka = this._b(`add:${r.id}`);
      return `<button type="button" class="chip${ka.c}"${ka.a} data-act="add" data-e="${esc(r.id)}" data-g="${esc(g.id)}"${r.ok ? '' : ' disabled'} aria-label="Add ${esc(r.name)} to the group${busy ? `. ${esc(busy)} there` : ''}${r.ok ? '' : ', unavailable'}">${ic('plus', 20)}${esc(r.name)}${busy ? `<span class="c3"> · ${esc(busy)}</span>` : ''}${r.ok ? '' : '<span class="c3"> · unavailable</span>'}</button>`; }).join('')}</div>`;
    return h;
  }
  _stereoHtml(md, compact) {
    const st = md.stereo, w = st.active ? this._who(st.who, true) : null, sp = st.sp && this._h.states[st.sp];
    const ctl = !!sp; // transport through the person's Spotify while it plays there
    const g = { playing: st.playing, radio: !ctl, line: false, shuffle: !!sp?.attributes?.shuffle, repeat: sp?.attributes?.repeat || 'off' };
    const art = `<div class="art">${st.active && st.pic ? `<img src="${esc(st.pic)}" alt="">` : ic(st.active ? 'note' : 'speaker', compact ? 44 : 64)}</div>`;
    const whoH = w ? `<div class="wl">${w.v}<span class="wt"><b>${esc(w.n)}</b>${w.s ? `<small>${esc(w.s)}</small>` : ''}</span></div>` : '';
    const state = st.idle ? `On${st.src ? ` · ${st.src}` : ''}` : this._stState(st);
    const sub = st.active ? `${st.artist ? `<div class="t2">${esc(st.artist)}</div>` : ''}${st.list ? `<div class="t3">${ic('queue', 18)}<span>${esc(st.list)}</span></div>` : ''}` : `<div class="t2">${esc(state)}</div>`;
    const other = st.active ? 'Play something else' : 'Play music';
    const tr = !st.active ? '' : ctl ? this._transport(g, 'stereo') : `<div class="tr solo"><button type="button" class="pp" data-act="pp" data-g="stereo" aria-label="${st.playing ? 'Pause' : 'Play'}">${ic(st.playing ? 'pause' : 'play', 34)}</button></div>`;
    // Turn off: the stereo itself (the TV and its inputs stay in the receiver window on the house)
    const ko = this._b('stoff'), off = !st.on ? '' : compact ? `<button type="button" class="ib flat${ko.c}"${ko.a} data-act="stoff" aria-label="Turn off ${esc(st.name)}">${ic('power')}</button>` : `<button type="button" class="pill${ko.c}"${ko.a} data-act="stoff">${ic('power', 22)}Turn off</button>`;
    const head = compact ? `<div class="ph">${this._close(true)}<h1>${esc(st.name)}</h1>${off}</div>`
      : `<div class="ph">${this._close(false)}<h2 class="pt">${esc(st.name)}</h2><button type="button" class="pill" data-act="else" data-g="stereo">${ic('other', 22)}${other}</button>${off}</div>`;
    const hero = `<div class="hero">${art}<div class="info"><div class="t1">${esc(st.active ? st.title : 'Not playing')}</div>${sub}${whoH}${compact ? '' : tr}</div></div>${compact ? `${tr}<button type="button" class="full" data-act="else" data-g="stereo">${ic('other', 22)}${other}</button>` : ''}`;
    const vol = st.on ? `<h3 class="sh">Volume</h3><div class="vrows">${this._volRow('r', st.c.entity, 'Volume', st.vol, st.muted, compact, 'stereo', false)}</div>` : '';
    return `${head}<div class="pb scroll${compact ? ' wide' : ''}">${hero}${vol}</div>`;
  }
  _queueHtml(md, compact) {
    const g = md.groups.find((x) => x.id === this.q?.coord); if (!g) return '';
    const q = this.q, cur = (g.qpos || 1) - 1, items = q.items || [];
    const head = `<div class="ph"><button type="button" class="ib${compact ? ' flat' : ''}" data-act="qback" aria-label="Back to Now playing">${ic('back')}</button>
      <div class="sub"><h2 class="ptitle">Queue</h2><small>${esc(plus(g.names))}${g.qsize ? ` · ${g.qsize} songs` : ''}</small></div></div>`;
    if (q.loading && !items.length) return `${head}<div class="pb"><p class="hint">Getting the queue…</p></div>`;
    if (q.error) return `${head}<div class="pb"><p class="hint">Couldn't get the queue.</p><button type="button" class="crumb" data-act="qreload">Try again</button></div>`;
    const from = Math.max(0, cur), to = Math.min(items.length, from + (q.n || 60));
    let rows = '';
    for (let i = from; i < to; i++) {
      const it = items[i] || {}, now = i === cur, t = it.media_title || 'Song', a = it.media_artist || '';
      rows += `<div role="listitem" class="qrow${now ? ' cur' : ''}"${now ? ' aria-current="true"' : ''}><button type="button" class="qmain" data-act="qplay" data-i="${i}" aria-label="${now ? 'Now playing' : 'Play'}: ${esc(t)}">
        <span class="qn">${this.busy?.get(`q:${i}`) ? '<span class="spin" aria-hidden="true"></span>' : now ? ic('eq', 22) : i + 1}</span><span class="qt"><b>${esc(t)}</b><small>${esc(a)}${now ? ' · now playing' : ''}</small></span></button>
        ${now ? '' : `<button type="button" class="rm" data-act="qdel" data-i="${i}" aria-label="Take ${esc(t)} out of the queue">${ic('close', 22)}</button>`}</div>`;
    }
    const more = to < items.length ? `<button type="button" class="crumb" data-act="qmore" style="align-self:center">Show more</button>` : '';
    return `${head}<div class="pb scroll" role="list" style="gap:6px">${rows}${more}</div>`;
  }

  // ---------- Play music ----------
  _newPl() {
    const md = this.md, mine = md.people.find((p) => p.user && p.user === this._h.user?.id);
    let person = store.get('lastPerson', null) || mine?.person || md.people[0]?.person || 'shared';
    if (!md.people.some((p) => p.person === person) && person !== 'shared') person = md.people[0]?.person || 'shared';
    this.pl = { from: null, g: null, rooms: new Set(), spk: null, last: [], target: 'sonos', person, tab: 'fav', path: [], open: {} };
    this._loadFav();
  }
  _syncPl() { // Music plays where the chosen room is: its group's rooms, or the stereo (the chips can add more rooms before starting)
    const md = this.md; if (!md) return;
    if (!this.pl) this._newPl();
    const pl = this.pl, g = this.sel === 'stereo' ? null : md.unit(this.sel);
    if (this.sel === 'stereo') pl.target = 'stereo'; else if (g?.spk) { pl.target = 'speaker'; pl.spk = g.id; } else { pl.target = 'sonos'; pl.rooms = new Set(g ? g.members : []); }
    pl.g = this.sel; pl.last = []; this.stTry = null;
    store.set('lastSel', this.sel === 'stereo' ? 'stereo' : g?.members[0] || null);
  }
  _playState(md) {
    const pl = this.pl, person = md.people.find((p) => p.person === pl.person) || null, st = md.stereo;
    const reach = person && st?.ok ? st.reach[person.person] : null;              // this person's Spotify sees the stereo right now
    if (pl.target === 'stereo' && !st) pl.target = 'sonos';
    const spks = md.spk.filter((u) => this._maUse(u.id)); if (pl.target === 'speaker' && !spks.length) pl.target = 'sonos';
    if (pl.target === 'speaker' && !spks.some((u) => u.id === pl.spk)) pl.spk = null;
    // Spotify on Sonos: through Music Assistant when every room chosen (or every room, before any is) has its player, else as a link (one account)
    const rs = pl.rooms.size ? [...pl.rooms] : md.rooms.filter((r) => r.ok).map((r) => r.id), viaMa = rs.length > 0 && rs.every((id) => this._maUse(id));
    const spSonos = !!person?.spotify && (viaMa || (this.sonosOk && person.person === this.m.link_account));
    const spOk = !!person?.spotify && (pl.target === 'stereo' ? !!reach : pl.target === 'speaker' ? true : spSonos);
    if (pl.target === 'stereo' || pl.target === 'speaker') pl.tab = 'sp'; else if (pl.tab === 'sp' && !spOk) pl.tab = 'fav';
    const spLabel = !person?.spotify ? null : spOk ? 'Spotify' : reach ? 'Spotify · stereo only' : null;
    return { person, reach, spOk, spLabel, spks };
  }
  _favs(md) { // Sonos favourites (the same in every room): whose account each plays from, from favourites: in the YAML
    const any = this.m.rooms.map((r) => this._h.states[r.entity]).find((s) => s?.attributes?.source_list);
    const names = (any?.attributes?.source_list || []).filter((n) => !['TV', 'Line-in'].includes(n));
    return names.map((n) => { const o = this.m.favourites[n], p = o && o !== 'shared' ? md.people.find((x) => x.person === o) : null; return { n, p, radio: !!this.fav.radio[n], img: this.fav.img[n] || null }; });
  }
  _playHtml(md, compact) {
    const pl = this.pl; if (!pl) return '';
    const { person, reach, spOk, spLabel, spks } = this._playState(md), st = md.stereo;
    const head = compact ? `<div class="ph">${pl.from === 'now' ? `<button type="button" class="ib flat" data-act="pback" aria-label="Back to Now playing">${ic('back')}</button>` : `<button type="button" class="ib flat" data-act="mclose" aria-label="Close">${ic('close')}</button>`}<h1>Play music</h1></div>`
      : `<div class="ph"><h2 class="ptitle">Play music</h2></div>`;
    // where it plays
    const stLbl = !st ? '' : !st.ok ? 'Unavailable' : st.tv ? 'TV is using it' : !st.on ? 'Off' : st.playing ? 'Playing' : '';
    const segB = (t, inner) => `<button type="button" role="radio" aria-checked="${pl.target === t}" class="${pl.target === t ? 'on' : ''}" data-act="ptarget" data-t="${t}">${inner}</button>`;
    const seg = st || spks.length ? `<div class="seg" role="radiogroup" aria-label="Plays in">${segB('sonos', 'Sonos')}${spks.length ? segB('speaker', 'Google') : ''}${st ? segB('stereo', `<span>${esc(st.name)}</span>${stLbl && pl.target !== 'stereo' ? `<small>· ${esc(stLbl)}</small>` : ''}`) : ''}</div>` : '';
    // Google speakers (through Music Assistant): one at a time - each plays on its own (a Google Home group plays several together)
    const spkChips = `<div class="chips" role="radiogroup" aria-label="Google speakers">${spks.map((u) => {
      const on = pl.spk === u.id, busy = u.active && u.id !== pl.g ? (u.who?.p ? `${u.who.p.name} is playing` : 'playing') : '', suf = !u.ok ? 'unavailable' : busy;
      return `<button type="button" role="radio" aria-checked="${on}" class="chip${on ? ' on' : ''}" data-act="pspk" data-e="${esc(u.id)}"${u.ok ? '' : ' disabled'}>${on ? ic('check', 20) : u.icon ? `<ha-icon icon="${esc(u.icon)}"></ha-icon>` : ic('speaker', 20)}${esc(u.name)}${suf ? `<span class="c3"> · ${esc(suf)}</span>` : ''}</button>`; }).join('')}</div>`;
    const roomChips = `<div class="chips" role="group" aria-label="Sonos speakers">${md.rooms.map((r) => {
      const on = pl.rooms.has(r.id), busy = r.busy && r.busy.id !== pl.g ? (r.busy.who.p ? `${r.busy.who.p.name} is playing` : 'playing') : '';
      const suf = !r.ok ? 'unavailable' : busy;
      return `<button type="button" role="checkbox" aria-checked="${on}" class="chip${on ? ' on' : ''}" data-act="proom" data-e="${esc(r.id)}"${r.ok ? '' : ' disabled'}>${on ? ic('check', 20) : r.icon ? `<ha-icon icon="${esc(r.icon)}"></ha-icon>` : ic('speaker', 20)}${esc(r.name)}${suf ? `<span class="c3"> · ${esc(suf)}</span>` : ''}</button>`; }).join('')}</div>`;
    // the stereo only starts through a person's Spotify that can see it (Spotify Connect starts nothing on a device the account doesn't know)
    const noReach = pl.target === 'stereo' && !reach ? `<p class="hint">${person?.spotify ? `${esc(poss(person.name))} Spotify can't see ${esc(st.name)} right now. Choose it once in the Spotify app on a phone; then it can be started from here.` : `Music on ${esc(st.name)} plays through someone's Spotify. Choose a person below.`}</p>` : '';
    // Play through (when both may be used): Music Assistant or Sonos itself - Sonos plays on if Music Assistant stops working one day
    const both = this.m.play_through?.length > 1 && Object.values(this.m.ma || {}).some((x) => this._h.states[x]), maDown = this.via === 'assistant' && !Object.keys(this.m.ma || {}).some((id) => this._maUse(id));
    const viaB = (v, t) => `<button type="button" role="radio" aria-checked="${this.via === v}" class="${this.via === v ? 'on' : ''}" data-act="pvia" data-v="${v}">${t}</button>`;
    const through = !both ? '' : `<h3 class="h3" id="pvia">Play through</h3><div class="seg" role="radiogroup" aria-labelledby="pvia">${viaB('assistant', 'Music Assistant')}${viaB('sonos', 'Sonos')}</div>${maDown ? `<p class="hint">Music Assistant isn't answering. Spotify plays through Sonos meanwhile.</p>` : ''}`;
    const noSp = pl.target === 'speaker' && !person?.spotify ? `<p class="hint">Music on the Google speakers comes from Spotify. Choose a person with Spotify below.</p>` : '';
    const where = pl.target === 'stereo' ? `${this._stereoState(md)}${noReach}` : pl.target === 'speaker' ? `${spkChips}${pl.spk ? '' : '<p class="hint">Pick a Google speaker.</p>'}${noSp}`
      : `${roomChips}${pl.rooms.size ? '' : '<p class="hint">Pick one or more speakers.</p>'}`;
    // whose music
    const ppl = md.people.map((p) => `<button type="button" role="radio" aria-checked="${pl.person === p.person}" class="pchip${pl.person === p.person ? ' on' : ''}" data-act="pperson" data-p="${esc(p.person)}">${this._av(p)}${esc(p.name)}</button>`);
    const favs = this._favs(md), hasShared = favs.some((f) => !f.p);
    if (hasShared) ppl.push(`<button type="button" role="radio" aria-checked="${pl.person === 'shared'}" class="pchip${pl.person === 'shared' ? ' on' : ''}" data-act="pperson" data-p="shared"><span class="av" aria-hidden="true">${ic('shared', 22)}</span>Shared</button>`);
    const who = `<div class="chips" role="radiogroup" aria-labelledby="mfrom">${ppl.join('')}</div>`;
    // what
    const favDis = pl.target === 'stereo' || pl.target === 'speaker';
    const tabs = noReach || noSp ? '' : `<div class="tabs" role="tablist" aria-label="What to play"><button type="button" role="tab" id="tfav" aria-controls="tpan" aria-selected="${pl.tab === 'fav'}"${favDis ? ' aria-disabled="true"' : ''} data-act="ptab" data-t="fav">Sonos favourites${favDis ? ' · Sonos only' : ''}</button>
      ${spLabel ? `<button type="button" role="tab" id="tsp" aria-controls="tpan" aria-selected="${pl.tab === 'sp'}"${spOk ? '' : ' aria-disabled="true"'} data-act="ptab" data-t="sp">${esc(spLabel)}</button>` : ''}</div>`;
    const canPlay = pl.target === 'stereo' ? !!reach : pl.target === 'speaker' ? !!pl.spk : pl.rooms.size > 0;
    let panel = '';
    if (noReach || noSp) panel = '';
    else if (pl.tab === 'fav') {
      const mine = favs.filter((f) => (pl.person === 'shared' ? !f.p : f.p?.person === pl.person));
      panel = mine.length ? `<div class="grid">${mine.map((f) => this._tile('pfav', `data-n="${esc(f.n)}"`, `fav:${f.n}`, this._favNow(md, f.n), canPlay, f.img, f.radio ? 'radio' : 'tile', f.n, f.p ? `${poss(f.p.name)} Spotify` : f.radio ? 'Radio' : 'Shared')).join('')}</div>`
        : `<p class="note2">${pl.person === 'shared' ? 'No shared favourites.' : `No Sonos favourites for ${esc(person?.name || '')}.`}</p>`;
    } else panel = this._spHtml(md, person, canPlay);
    const body = compact
      ? `${this._acc('where', 'speaker', 'Plays in', pl.target === 'stereo' ? st.name : pl.target === 'speaker' ? md.unit(pl.spk)?.name || 'Pick a Google speaker' : pl.rooms.size ? plus(md.rooms.filter((r) => pl.rooms.has(r.id)).map((r) => r.name)) : 'Pick speakers', `${seg}${where}`)}
         ${this._acc('who', null, 'Music from', pl.person === 'shared' ? 'Shared' : person ? `${person.name}${person.user && person.user === this._h.user?.id ? ' (you)' : ''}` : '', who, person)}${through}`
      : `<h3 class="h3" id="pin">Plays in</h3>${seg}${where}<h3 class="h3" id="mfrom">Music from</h3>${who}${through}`;
    return `${head}<div class="pb scroll">${body}${tabs}<div role="tabpanel" id="tpan" aria-labelledby="${pl.tab === 'fav' ? 'tfav' : 'tsp'}">${panel}</div></div>`;
  }
  _acc(k, icn, label, value, inner, person) { // phone: a summary row that opens its choices below it
    const open = !!this.pl.open[k];
    return `<button type="button" class="srow2" data-act="acc" data-k="${k}" aria-expanded="${open}">${icn ? ic(icn) : person ? this._av(person) : `<span class="av" aria-hidden="true">${ic('shared', 22)}</span>`}<span class="st"><small>${label}</small><b>${esc(value)}</b></span>${ic('chevron')}</button>${open ? `<div style="display:flex;flex-direction:column;gap:10px">${inner}</div>` : ''}`;
  }
  _stereoState(md) {
    const st = md.stereo, t = this.stTry;
    if (t?.phase === 'starting') return `<div class="state" role="status"><span class="sic"><span class="spin"></span></span><span><b>${esc(st.name)}</b><small>Starting the stereo…</small></span></div>`;
    if (t?.phase === 'failed') return `<div class="state" role="alert"><span class="sic err">${ic('alert')}</span><span><b>The stereo didn't start</b><small>Check that it has power.</small></span><button type="button" class="pill" data-act="stretry">Try again</button></div>`;
    if (!st.on) return '<p class="hint">The stereo is off. It turns on when you play.</p>';
    if (st.tv) return '<p class="hint">The TV is using the stereo. Its sound stops while music plays.</p>';
    return '';
  }
  _spHtml(md, person, canPlay) { // the person's Spotify, through HA's Spotify integration
    const pl = this.pl;
    const cont = pl.target === 'stereo' ? this._tile('stcont', '', 'stcont', null, canPlay, null, 'play', 'Continue on the stereo', `What ${person.name} played last`) : '';
    if (!pl.path.length) return `<div class="grid">${cont}${SP_CATS.map(([id, n, i]) => `<button type="button" class="tile" data-act="spcat" data-c="${id}" data-n="${esc(n)}"><span class="tart">${ic(i, 40)}</span><span class="tn">${esc(n)}</span><span class="ts">${esc(poss(person.name))} Spotify</span></button>`).join('')}</div>`;
    const top = pl.path[pl.path.length - 1], c = this.spc[`${person.spotify}|${top.id}`];
    const crumb = `<button type="button" class="crumb" data-act="spback">${ic('chevron', 22)}${esc(pl.path.length > 1 ? pl.path[pl.path.length - 2].n : 'Spotify')}</button>`;
    if (!c || c.loading) return `${crumb}<p class="hint" style="margin-top:12px">Getting ${esc(top.n)}…</p>`;
    if (c.error) return `${crumb}<p class="hint" style="margin-top:12px">Couldn't get ${esc(top.n)} from Spotify${c.msg ? `: ${esc(c.msg)}` : '.'}</p><button type="button" class="crumb" data-act="spretry" style="margin-top:8px">Try again</button>`;
    if (!c.items.length) return `${crumb}<p class="hint" style="margin-top:12px">Nothing here.</p>`;
    // a list of songs (or a playlist or album opened): Play and Shuffle it all, and add it to what plays (as Spotify does)
    const q = this._qTarget(person), all = this._spSel(person, 0, true, true), stereoNo = pl.target === 'stereo' && !all?.ctx && !top.play;
    const acts = all && !stereoNo ? `<div class="spacts"><button type="button" class="pill pri${this._b(`spall:${top.id}:0`).c}"${this._b(`spall:${top.id}:0`).a} data-act="spall" data-s="0"${canPlay ? '' : ' aria-disabled="true"'}>${ic('play', 22)}Play</button>
      <button type="button" class="pill${this._b(`spall:${top.id}:1`).c}"${this._b(`spall:${top.id}:1`).a} data-act="spall" data-s="1"${canPlay ? '' : ' aria-disabled="true"'}>${ic('shuffle', 22)}Shuffle</button>
      ${q ? `<button type="button" class="pill ico${this._b(`spq:${top.id}`).c}"${this._b(`spq:${top.id}`).a} data-act="spmore" data-i="-1" aria-label="More for ${esc(top.n)}">${ic('dots', 22)}</button>` : ''}</div>` : '';
    return `${crumb}${acts}<div class="grid" style="margin-top:12px">${c.items.map((it, i) => { const uri = spUri(it.media_content_id);
      const more = it.can_play ? `<button type="button" class="tmore" data-act="spmore" data-i="${i}" aria-label="More for ${esc(it.title)}">${ic('dots', 22)}</button>` : '';
      return this._tile('spitem', `data-i="${i}"`, `sp:${uri}`, it.can_play ? this._spNow(md, uri) : null, !it.can_play || canPlay, it.thumbnail, 'tile', it.title,
        it.can_expand && !it.can_play ? 'Open' : spType(it).replace(/^./, (x) => x.toUpperCase()), more); }).join('')}</div>`;
  }
  // a tile: its picture, name and line; while starting a spinner over the picture, while it plays a mark and where it plays
  _tile(act, data, key, now, ok, img, icon, name, sub, more) {
    const k = this._b(key), st = k.b ? '<span class="tst" aria-hidden="true"><span class="spin"></span></span>' : now ? `<span class="tst on" aria-hidden="true"><span class="teq">${ic('eq', 22)}</span></span>` : '';
    const line = k.b ? k.b.label || 'Starting…' : now ? `Playing in ${plus(now.names)}` : sub;
    return `<button type="button" class="tile${k.c}${now && !k.b ? ' now' : ''}"${k.a} data-act="${act}" ${data}${ok ? '' : ' aria-disabled="true"'}>
      <span class="tart">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ic(icon, 40)}${st}</span><span class="tn">${esc(name)}</span><span class="ts">${esc(line)}</span></button>`
      .replace(/^/, more ? '<div class="tw">' : '') + (more ? `${more}</div>` : '');
  }
  _gName(id) { if (id === 'stereo') return this.md?.stereo?.name || 'the stereo'; const g = this.md?.unit(id); return g ? and(g.names) : 'the group'; }

  // ---------- in progress ----------
  // The control that was pressed shows that its command is on its way until what it asked for has happened (a Sonos room or
  // Spotify can take seconds): a ring turning around a round button, a spinner in a pill or chip, a spinner over a tile's picture.
  // A play/pause button shows what it will be at once. If nothing happens in time, it goes back and a message says so.
  _pend(key, until, { want = null, ms = 20000, fail = null, label = null } = {}) { (this.busy ||= new Map()).set(key, { t0: Date.now(), until, want, ms, fail, label }); }
  _unpend(key) { if (this.busy?.delete(key)) this.render(true); }
  _b(key) { const b = this.busy?.get(key); return b ? { c: ' busy', a: ` aria-busy="true" data-bk="${esc(key)}"`, b } : { c: '', a: '', b: null }; }
  _ctxCheck(md) { // what was started here stays the room's "from" while its queue is the one it got then
    let ch = false;
    for (const [c, v] of Object.entries(this.ctx)) {
      const g = md.unit(c);
      if (!g || !g.listed) { if (!this.busy?.has(v.key)) { delete this.ctx[c]; ch = true; } continue; }
      if (v.ma) { if (!g.ma && !this.busy?.has(v.key)) { delete this.ctx[c]; ch = true; } continue; } // through Music Assistant: while it plays its queue there
      if (v.qs == null) { if (!this.busy?.has(v.key) && g.playing) { v.qs = g.qsize ?? -1; ch = true; } }
      else if ((g.qsize ?? -1) !== v.qs) { delete this.ctx[c]; ch = true; }
    }
    if (ch) store.set('ctx', this.ctx);
  }
  _settle(md) {
    for (const [k, b] of this.busy || []) {
      let done = false; try { done = !!b.until?.(md); } catch (e) { done = true; }
      if (done) this.busy.delete(k);
      else if (Date.now() - b.t0 > b.ms) { this.busy.delete(k); if (b.fail) this._snack(b.fail, '', null, 8000); }
    }
  }
  _snapG(coord, ma) { const one = (id) => { const s = this._h.states[id], a = s?.attributes || {}; return { title: a.media_title, cid: a.media_content_id, playing: s?.state === 'playing' }; };
    return { ...one(coord), ma: ma ? { id: ma, ...one(ma) } : null, t: Date.now() }; }
  _isStarted(coord, before) { // the room plays, and something new (or it wasn't playing, or a few seconds went by: the same music again)
    const t = (id, b) => { const s = this._h.states[id]; if (s?.state !== 'playing') return false; const a = s.attributes || {};
      return a.media_content_id !== b.cid || a.media_title !== b.title || !b.playing || Date.now() - before.t > 6000; };
    return before.ma ? t(before.ma.id, before.ma) && this._h.states[before.ma.id]?.attributes?.app_id === 'music_assistant' : t(coord, before); // through Music Assistant: its player says
  }
  _startingIn(id) { // music on its way to this room (or the stereo): its name
    if (id === 'stereo' && this.stTry?.phase === 'starting') return this.started?.coord === 'stereo' ? this.started.what || 'music' : 'music';
    const s = this.started; return s && s.coord === id && this.busy?.has(s.key) ? s.what || 'music' : null;
  }
  _favNow(md, name) { // a favourite that plays now: what Sonos says (its playlist or radio name), or what was started from here
    return md.listed.find((g) => g.playing && ([g.st?.attributes?.media_playlist, g.st?.attributes?.media_channel].includes(name) || (this.started?.key === `fav:${name}` && this.started.coord === g.id))) || null;
  }
  _spNow(md, uri) {
    const st = this.started; if (st?.key !== `sp:${uri}`) return null;
    if (st.coord === 'stereo') return md.stereo?.playing ? { names: [md.stereo.name] } : null;
    const g = md.unit(st.coord); return g?.playing ? g : null;
  }

  // ---------- live position ----------
  _positions() {
    if (!this.md) return;
    for (const r of this.el.querySelectorAll('input[data-seek]')) {
      const g = this.md.unit(r.dataset.seek); if (!g || this.seeking === g.id) continue;
      let p = g.pos ?? 0; if (g.playing && g.posAt) p += (Date.now() - g.posAt) / 1000; p = Math.min(p, g.dur);
      r.value = Math.round(p); r.style.setProperty('--v', `${(p / g.dur) * 100}%`); r.setAttribute('aria-valuetext', `${mmss(p)} of ${mmss(g.dur)}`);
      const t = this.el.querySelector(`[data-cur="${CSS.escape(g.id)}"]`); if (t) t.textContent = mmss(p);
    }
  }
  _tick() {
    if (!this.on || !this.md) return;
    this._positions();
    const n = Date.now();
    // time-dependent states: "Checking" turns into "Unknown", a sleep timer runs out
    if (n - (this.lastFull || 0) > 30000 || this.md.groups.some((g) => g.who.status === 'checking')) { this.lastFull = n; this.render(); }
    if (this.stTry?.phase === 'starting' && n - this.stTry.t0 > 25000) { this.stTry.phase = 'failed'; this.render(true); }
    if (this.busy?.size && [...this.busy.values()].some((b) => n - b.t0 > b.ms)) this.render(true); // something that never happened: back as it was
  }

  // ---------- input ----------
  _range(r, done) {
    if (r?.type !== 'range') return;
    const d = r.dataset, v = +r.value, max = +r.max || 100;
    r.style.setProperty('--v', `${(v / max) * 100}%`);
    if (d.seek) {
      this.seeking = done ? null : d.seek; const t = this.el.querySelector(`[data-cur="${CSS.escape(d.seek)}"]`); if (t) t.textContent = mmss(v);
      if (done) this._call('media_player', 'media_seek', { entity_id: this.md?.unit(d.seek)?.ctl || d.seek, seek_position: v }); return;
    }
    const key = d.vol || d.gvol; if (!key) return;
    this.drag = done ? null : key;
    for (const pct of this.el.querySelectorAll(`[data-pct="${CSS.escape(key)}"]`)) pct.textContent = `${v}%`;
    if (done || Date.now() - this.vt > 300) { // a tap sends input and change with the same value: send it once
      this.vt = Date.now(); const same = this.sent?.[key] === v; (this.sent ||= {})[key] = v; if (done) delete this.sent[key];
      if (!(done && same)) { if (d.vol) this._vol(key, v / 100); else this._gvol(key, v / 100); }
    }
    if (done) setTimeout(() => this.render(), 400);
  }
  _vol(id, v) { return this._call('media_player', 'volume_set', { entity_id: id, volume_level: Math.max(0, Math.min(1, v)) }); }
  _gvol(gid, target) { // the group: every room moves by the same share, so their balance stays as it was
    const g = this.md.groups.find((x) => x.id === gid); if (!g) return;
    const A = (id) => this._h.states[id]?.attributes || {}, vols = g.members.map((id) => A(id).volume_level ?? 0), avg = vols.reduce((a, b) => a + b, 0) / (vols.length || 1);
    g.members.forEach((id, i) => this._vol(id, avg > 0.01 ? (vols[i] * target) / avg : target));
  }

  // ---------- actions ----------
  _act(a, d, el) {
    const md = this.md; if (!md) return;
    const g = (id) => (id === 'stereo' ? null : md.unit(id));
    switch (a) {
      case 'home': return this._home();
      case 'play-new': this._syncPl(); this.pl.from = 'bar'; this.mopen = true; this.layer = null; this._loadFav(); this.focusTo = '#mlayer .ph button'; return this.render(true);
      case 'stop-all': return this._stopAll();
      case 'info': return this.card.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: d.e }, bubbles: true, composed: true }));
      case 'stop-spk': { const k = `spk:${d.e}`; this._pend(k, (m) => !m.speakers.some((x) => x.id === d.e), { ms: 15000 }); this.render(true);
        return this._call('media_player', 'media_stop', { entity_id: d.e }).then((y) => y || this._unpend(k)); }
      case 'sel': { // choose the room: the bar and Music follow it, nothing else moves; a phone opens it (Now playing, or Music when nothing is there)
        this.sel = d.g; this.selAt = Date.now(); this.selRooms = null; this._syncPl();
        if (this.compact) { const live = d.g === 'stereo' ? md.stereo?.active : md.unit(d.g)?.listed;
          if (live) { this.layer = 'now'; this.focusTo = '#layer .npc'; } else { this.pl.from = 'bar'; this.mopen = true; this._loadFav(); this.focusTo = '#mlayer .ph button'; } }
        return this.render(true);
      }
      case 'np': { const open = this.compact ? !this.layer : !this.sheet; if (this.compact) this.layer = open ? 'now' : null; else this.sheet = open ? 'now' : null;
        this.focusTo = open ? (this.compact ? '#layer .npc' : '#sheet .npc') : '#np .npx'; return this.render(true); }
      case 'npclose': if (this.compact) this.layer = null; else this.sheet = null; this.focusTo = '#np .npx'; return this.render(true);
      case 'mclose': this.mopen = false; return this.render(true);
      case 'pp': {
        if (this.busy?.has(`pp:${d.g}`) && Date.now() - this.busy.get(`pp:${d.g}`).t0 < 2000) return; // a second tap right after the first: it is on its way
        if (d.g === 'stereo') { const st = md.stereo, want = !st.playing, k = 'pp:stereo';
          this._pend(k, (m) => m.stereo?.playing === want, { want, fail: `${st.name} didn't ${want ? 'start' : 'pause'}. Try again.` }); this.render(true);
          return (st.sp ? this._call('media_player', 'media_play_pause', { entity_id: st.sp }) : this._call('media_player', st.playing ? 'media_pause' : 'media_play', { entity_id: st.c.entity })).then((y) => y || this._unpend(k)); }
        const x = g(d.g); if (!x) return; const want = !x.playing, first = x.members[0], k = `pp:${x.id}`;
        this._pend(k, (m) => m.groupOf[first]?.playing === want, { want, fail: `${and(x.names)} didn't ${want ? 'start' : 'pause'}. Try again.` }); this.render(true);
        return this._call('media_player', 'media_play_pause', { entity_id: x.ctl }, and(x.names)).then((y) => y || this._unpend(k));
      }
      case 'prev': case 'next': { // done when the song changes (previous may only start the song again: its position is new then)
        const st = d.g === 'stereo', x = st ? null : g(d.g), first = x?.members[0], k = `${a}:${d.g}`, now = (m) => (st ? m.stereo : m.groupOf[first]) || {};
        const b0 = now(md), t0 = b0.title, p0 = st ? this._h.states[md.stereo.sp]?.attributes?.media_position_updated_at : b0.posAt;
        this._pend(k, (m) => { const y = now(m); return y.title !== t0 || (st ? this._h.states[md.stereo.sp]?.attributes?.media_position_updated_at : y.posAt) !== p0; }, { ms: 10000 }); this.render(true);
        return this._call('media_player', a === 'prev' ? 'media_previous_track' : 'media_next_track', { entity_id: st ? md.stereo.sp : x?.ctl }).then((y) => y || this._unpend(k)); }
      case 'shuffle': { const id = d.g === 'stereo' ? md.stereo.sp : g(d.g)?.ctl, was = !!this._h.states[id]?.attributes?.shuffle, k = `shuffle:${d.g}`;
        this._pend(k, () => !!this._h.states[id]?.attributes?.shuffle !== was, { ms: 8000 }); this.render(true);
        return this._call('media_player', 'shuffle_set', { entity_id: id, shuffle: !was }).then((y) => y || this._unpend(k)); }
      case 'repeat': { const id = d.g === 'stereo' ? md.stereo.sp : g(d.g)?.ctl, r = this._h.states[id]?.attributes?.repeat || 'off', k = `repeat:${d.g}`;
        this._pend(k, () => (this._h.states[id]?.attributes?.repeat || 'off') !== r, { ms: 8000 }); this.render(true);
        return this._call('media_player', 'repeat_set', { entity_id: id, repeat: { off: 'all', all: 'one', one: 'off' }[r] || 'off' }).then((y) => y || this._unpend(k)); }
      case 'mute': return this._call('media_player', 'volume_mute', { entity_id: d.e, is_volume_muted: !this._h.states[d.e]?.attributes?.is_volume_muted });
      case 'vdn': case 'vup': return this._vol(d.e, (this._h.states[d.e]?.attributes?.volume_level ?? 0) + (a === 'vup' ? 0.02 : -0.02));
      case 'gmute': { const x = g(d.e); if (!x) return; const all = x.members.every((id) => this._h.states[id]?.attributes?.is_volume_muted);
        return x.members.forEach((id) => this._call('media_player', 'volume_mute', { entity_id: id, is_volume_muted: !all })); }
      case 'gvdn': case 'gvup': { const x = g(d.e); if (!x) return; const vols = x.members.map((id) => this._h.states[id]?.attributes?.volume_level ?? 0);
        return this._gvol(x.id, vols.reduce((p, c) => p + c, 0) / vols.length + (a === 'gvup' ? 0.02 : -0.02)); }
      case 'remove': return this._remove(d.e, d.g);
      case 'roommenu': return this._dialog({ title: md.rooms.find((r) => r.id === d.e)?.name || '', ok: 'Take out of the group', cancel: 'Cancel', text: 'Its music stops. You can undo it right after.' }).then((y) => y && this._remove(d.e, d.g));
      case 'add': return this._add(d.e, d.g);
      case 'else': this._syncPl(); if (this.compact) { this.pl.from = 'now'; this.layer = null; this.mopen = true; this._loadFav(); } else { this.sheet = null; this.focusTo = '#music .ph h2'; } return this.render(true); // Music, for this room
      case 'queue': this.q = { coord: g(d.g)?.coord, items: [], loading: true, n: 60 }; this._loadQueue(); if (this.compact) this.layer = 'queue'; else this.sheet = 'queue'; return this.render(true);
      case 'qback': if (this.compact) this.layer = 'now'; else this.sheet = 'now'; return this.render(true);
      case 'qreload': this.q.error = false; this.q.loading = true; this._loadQueue(); return this.render(true);
      case 'qmore': this.q.n = (this.q.n || 60) + 60; return this.render(true);
      case 'qplay': { const c = this.q.coord, k = `q:${d.i}`; this._pend(k, (m) => m.groups.find((x) => x.coord === c)?.qpos === +d.i + 1, { ms: 10000 }); this.render(true);
        return this._call('sonos', 'play_queue', { entity_id: c, queue_position: +d.i }).then((y) => { if (!y) return this._unpend(k); setTimeout(() => this._loadQueue(), 800); }); }
      case 'qdel': return this._call('sonos', 'remove_from_queue', { entity_id: this.q.coord, queue_position: +d.i }).then((y) => { if (!y) return; this.q.items.splice(+d.i, 1); this.render(true); setTimeout(() => this._loadQueue(), 1200); });
      case 'sleep': return this._sleep(g(d.g));
      case 'clear': return this._clear(g(d.g));
      case 'pback': this.mopen = false; this.layer = 'now'; return this.render(true);
      case 'ptarget': this.fresh = true; this.pl.target = d.t; this.stTry = null; if (d.t === 'speaker' && !this.pl.spk) this.pl.spk = md.unit(this.sel)?.spk ? this.sel : null; return this.render(true);
      case 'pspk': this.pl.spk = d.e; return this.render(true);
      case 'pvia': store.set('via', d.v); this.fresh = true; return this.render(true);
      case 'proom': { const s = this.pl.rooms; if (s.has(d.e)) s.delete(d.e); else s.add(d.e); this.pl.last = []; return this.render(true); }
      case 'pperson': this.fresh = true; this.pl.person = d.p; this.pl.path = []; store.set('lastPerson', d.p); return this.render(true);
      case 'ptab': this.fresh = true; this.pl.tab = d.t; this.pl.path = []; return this.render(true);
      case 'acc': this.pl.open[d.k] = !this.pl.open[d.k]; return this.render(true);
      case 'pfav': return this._startFav(d.n);
      case 'spcat': this.fresh = true; this.pl.path = [{ id: d.c, type: `spotify://${d.c}`, n: d.n }]; this._loadSp(); return this.render(true);
      case 'spback': this.fresh = true; this.pl.path.pop(); return this.render(true);
      case 'spretry': { const person = md.people.find((p) => p.person === this.pl.person), top = this.pl.path[this.pl.path.length - 1]; if (person && top) delete this.spc[`${person.spotify}|${top.id}`]; this._loadSp(); return this.render(true); }
      case 'spitem': return this._spItem(+d.i);
      case 'spall': return this._spAll(d.s === '1');
      case 'spmore': return this._spMenu(+d.i);
      case 'stretry': return this.stTry?.run?.();
      case 'stoff': { // the person's Spotify pauses first (or it keeps playing to a receiver that is off), then the receiver goes off
        const st = md.stereo; if (!st) return;
        const sp = st.sp && this._h.states[st.sp]?.state === 'playing' ? st.sp : null;
        this._pend('stoff', (m) => !m.stereo?.on, { ms: 25000, fail: `${st.name} didn't turn off. Try again.` }); this.render(true);
        return (sp ? this._call('media_player', 'media_pause', { entity_id: sp }) : Promise.resolve(true))
          .then(() => this._call('media_player', 'turn_off', { entity_id: st.c.entity }, st.name)).then((y) => (y ? this._snack(`Turning off ${st.name}…`, '', null, 5000) : this._unpend('stoff')));
      }
      case 'stcont': { const person = md.people.find((p) => p.person === this.pl.person); return person && this._startStereo(person, null, null, null, 'stcont'); }
      default: return undefined;
    }
  }
  _call(domain, service, data, what) { // resolves to true when HA took it, false when it failed (then the snackbar says so, with Try again)
    const h = this._h; if (!h || !data || data.entity_id == null) return Promise.resolve(false);
    return Promise.resolve().then(() => h.callService(domain, service, data, undefined, false)).then(() => true, (e) => {
      const msg = String(e?.message || e || ''), name = what || this._name(data.entity_id), retry = () => this._call(domain, service, data, what);
      console.warn(`house-view-card music: ${domain}.${service} failed`, data, e);
      this._snack(/unavailable|timed? ?out|timeout|connect|refused|unreachable/i.test(msg) || !msg ? `Couldn't reach ${name}. Check that it has power.` : `${name}: ${msg.split('\n')[0].slice(0, 120)}`, 'Try again', retry, 10000);
      return false;
    });
  }
  _quiet(domain, service, data) { const h = this._h; return Promise.resolve().then(() => h.callService(domain, service, data, undefined, false)).then(() => true, () => false); } // a step that may fail without a word
  _name(id) { const ids = [].concat(id); return and(ids.map((x) => this.md?.rooms.find((r) => r.id === x)?.name || this.m.speakers.find((s) => s.entity === x)?.name || this._h.states[x]?.attributes?.friendly_name || x)); }
  _snack(text, action, fn, ms = 8000) {
    const s = this.$('#snack'), b = s.querySelector('button'); clearTimeout(this.snT);
    s.querySelector('span').textContent = text; b.textContent = action || ''; b.hidden = !action;
    b.onclick = () => { s.hidden = true; fn?.(); }; s.hidden = false; this.snT = setTimeout(() => { s.hidden = true; }, ms);
  }
  _dialog({ title, text, ok, cancel = 'Cancel', sub }) {
    const sc = this.$('#scrim');
    return new Promise((res) => {
      sc.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlt" aria-describedby="dld"><h2 id="dlt">${esc(title)}</h2>${sub ? `<span class="dsub">${esc(sub)}</span>` : ''}${text ? `<p id="dld">${esc(text)}</p>` : ''}
        <div class="acts"><button type="button" class="dbtn" data-r="0">${esc(cancel)}</button><button type="button" class="dbtn pri" data-r="1">${esc(ok)}</button></div></div>`;
      sc.hidden = false;
      const done = (v) => { sc.hidden = true; sc.innerHTML = ''; sc.onclick = null; res(v); };
      sc.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === sc) done(false); };
      sc.querySelector('.pri').focus();
    });
  }
  _menu(title, sub, opts) { // an action sheet: resolves to the chosen option's key, or null
    const sc = this.$('#scrim');
    return new Promise((res) => {
      sc.innerHTML = `<div class="dlg msheet" role="dialog" aria-modal="true" aria-labelledby="dlt"><h2 id="dlt">${esc(title)}</h2>${sub ? `<span class="dsub">${esc(sub)}</span>` : ''}
        ${opts.map((o) => `<button type="button" class="mopt" data-r="${o.k}">${ic(o.i, 24)}<span>${esc(o.n)}</span></button>`).join('')}<div class="acts"><button type="button" class="dbtn" data-r="">Cancel</button></div></div>`;
      sc.hidden = false;
      const done = (v) => { sc.hidden = true; sc.innerHTML = ''; sc.onclick = null; res(v || null); };
      sc.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r); else if (e.target === sc) done(null); };
      sc.querySelector('.mopt')?.focus();
    });
  }
  _stopAll() {
    const md = this.md, on = (k) => this.m.stop_all.includes(k);
    this._pend('stopall', (m) => !(on('rooms') && m.groups.some((g) => g.playing)) && !(on('speakers') && m.speakers.length) && !(on('stereo') && m.stereo?.playing), { ms: 15000 }); this.render(true);
    const gs = on('rooms') ? md.groups.filter((g) => g.playing) : [], sp = on('speakers') ? md.speakers : [];
    for (const g of gs) this._call('media_player', 'media_pause', { entity_id: g.ctl }, and(g.names)); // pause, so it can be resumed
    for (const x of sp) this._call('media_player', 'media_stop', { entity_id: x.ctl });                // a speaker: stop it
    const st = on('stereo') && md.stereo?.playing ? md.stereo : null;
    if (st) this._call('media_player', st.sp ? 'media_pause' : 'media_stop', { entity_id: st.sp || st.c.entity });
    const n = gs.reduce((a, g) => a + g.members.length, 0), parts = [];
    if (n) parts.push(`Paused ${n} room${n > 1 ? 's' : ''}`);
    if (sp.length) parts.push(`Stopped ${and(sp.map((x) => x.name))}`);
    if (st) parts.push(`Paused ${st.name}`);
    if (parts.length) this._snack(parts.join(' · '), n ? `Resume ${n} room${n > 1 ? 's' : ''}` : '', () => gs.forEach((g) => this._call('media_player', 'media_play', { entity_id: g.ctl }, and(g.names))), 10000);
  }
  _busyText(rs) {
    const ws = [...new Set(rs.map((r) => r.busy?.who?.p?.name).filter(Boolean))];
    const titles = [...new Set(rs.map((r) => r.busy?.title).filter(Boolean))];
    return { title: `Take ${and(rs.map((r) => r.name))}${ws.length ? ` from ${and(ws)}` : ''}?`, text: `${titles.length ? `${and(titles)} stops playing there.` : 'What plays there stops.'}` };
  }
  async _add(id, gid) {
    const md = this.md, r = md.rooms.find((x) => x.id === id), g = md.groups.find((x) => x.id === gid); if (!r || !g) return;
    if (r.busy && r.busy.id !== g.id) { const t = this._busyText([r]); if (!(await this._dialog({ title: t.title, text: `${t.text} ${r.name} joins ${and(g.names)}.`, ok: `Take ${r.name}` }))) return; }
    const k = `add:${id}`; this._pend(k, (m) => m.groupOf[id]?.coord === g.coord, { ms: 15000, fail: `${r.name} didn't join. Try again.` }); this.render(true);
    this._call('media_player', 'join', { entity_id: g.coord, group_members: [id] }, r.name).then((y) => y || this._unpend(k));
  }
  _remove(id, gid) {
    const md = this.md, g = md.groups.find((x) => x.id === gid), r = md.rooms.find((x) => x.id === id); if (!g || !r) return;
    const rest = g.members.filter((x) => x !== id), k = `rm:${id}`;
    this._pend(k, (m) => !m.groupOf[g.coord]?.members.includes(id), { ms: 15000 }); this.render(true);
    this._call('media_player', 'unjoin', { entity_id: id }, r.name).then((y) => !y ? this._unpend(k) : this._snack(`${r.name} stopped and left the group`, 'Undo', () => {
      const back = rest.map((x) => this.md.groupOf[x]).find(Boolean); if (back) this._call('media_player', 'join', { entity_id: back.coord, group_members: [id] }, r.name);
    }, 10000));
  }
  // Clear (no question): stop the room and empty its Sonos queue, so nothing is ready there (its own play button starts nothing). Music that
  // isn't in the queue - Spotify Connect from a phone, radio - Sonos keeps after a stop; the message says where to end it then.
  async _clear(g) {
    if (!g) return;
    const n = and(g.names);
    const k = `clear:${g.coord}`, c = g.coord, first = g.members[0];
    const tail = g.connect ? ` Sonos still holds the Spotify session: end it in ${g.who?.p ? `${poss(g.who.p.name)} Spotify app` : 'the Spotify app that started it'}.` : g.radio ? ' Sonos still holds the radio station.' : '';
    this._pend(k, (m) => !m.groupOf[first]?.listed, { ms: 15000, fail: `${n} still has ${g.title || 'music'} ready.${tail}` }); this.render(true);
    if (g.ma) { // Music Assistant's queue there first (else it goes on with it)
      if (!(await this._call('media_player', 'media_stop', { entity_id: g.ma }, n))) return this._unpend(k);
      await this._call('media_player', 'clear_playlist', { entity_id: g.ma }, n);
    }
    if (g.ma !== c && !(await this._call('media_player', 'media_stop', { entity_id: c }, n))) return this._unpend(k); // a speaker that is Music Assistant's player: stopped already
    if (!g.spk && !(await this._call('media_player', 'clear_playlist', { entity_id: c }, n))) return this._unpend(k);
    delete this.ctx[c]; store.set('ctx', this.ctx);
  }
  async _sleep(g) {
    if (!g) return;
    const all = store.get('sleep', {}), end = this._sleepEnd(g.coord), mins = this.m.sleep_minutes;
    const lbl = (m) => (m % 60 ? `${m} min` : `${m / 60} h`);
    const sc = this.$('#scrim'); let pick = end ? Math.round((end - Date.now()) / 60000) : 0;
    const draw = () => {
      const cur = (m) => (m === 0 ? !end && !pick : pick === m);
      sc.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="slt"><h2 id="slt">Sleep timer</h2><span class="dsub">${esc(plus(g.names))}</span>
        <div class="chips" role="radiogroup" aria-labelledby="slt"><button type="button" role="radio" aria-checked="${cur(0)}" class="chip nob${cur(0) ? ' on' : ''}" data-m="0">Off</button>${mins.map((m) => `<button type="button" role="radio" aria-checked="${cur(m)}" class="chip nob${cur(m) ? ' on' : ''}" data-m="${m}">${lbl(m)}</button>`).join('')}</div>
        <div class="acts"><span class="st" role="status">${pick ? `Music stops at ${hhmm(Date.now() + pick * 60000)}` : end ? `Music stops at ${hhmm(end)}` : 'No sleep timer'}</span><button type="button" class="dbtn pri" data-done="1">Done</button></div></div>`;
    };
    draw(); sc.hidden = false;
    sc.onclick = (e) => {
      const c = e.target.closest('[data-m]');
      if (c) { const m = +c.dataset.m; pick = m;
        if (m) { this._call('sonos', 'set_sleep_timer', { entity_id: g.coord, sleep_time: m * 60 }, and(g.names)); all[g.coord] = Date.now() + m * 60000; }
        else { this._call('sonos', 'clear_sleep_timer', { entity_id: g.coord }, and(g.names)); delete all[g.coord]; }
        store.set('sleep', all); draw(); return; }
      if (e.target.closest('[data-done]') || e.target === sc) { sc.hidden = true; sc.innerHTML = ''; sc.onclick = null; this.render(true); }
    };
  }

  // ---------- starting music ----------
  async _rooms() { // the chosen rooms become one group: keep a coordinator that is already there, join the rest, let the others go
    const md = this.md, want = [...this.pl.rooms].filter((id) => md.rooms.some((r) => r.id === id && r.ok)); if (!want.length) return null;
    const busy = md.rooms.filter((r) => want.includes(r.id) && r.busy && r.busy.id !== this.pl.g);
    if (busy.length) { const t = this._busyText(busy); if (!(await this._dialog({ title: t.title, text: t.text, ok: `Take ${busy.length > 1 ? 'them' : busy[0].name}` }))) return null; }
    const coord = want.map((id) => md.groupOf[id]).filter((g) => g && want.includes(g.coord)).sort((a, b) => b.members.filter((x) => want.includes(x)).length - a.members.filter((x) => want.includes(x)).length)[0]?.coord || want[0];
    const cur = md.groupOf[coord]?.members || [coord];
    for (const id of cur) if (id !== coord && !want.includes(id) && !(await this._call('media_player', 'unjoin', { entity_id: id }))) return null;
    const add = want.filter((id) => id !== coord && !cur.includes(id));
    if (add.length && !(await this._call('media_player', 'join', { entity_id: coord, group_members: add }))) return null;
    store.set('lastRooms', want);
    return coord;
  }
  _started(coord, what, key, ma) { // the page works with where the music starts now; you stay where you are, a short message says what starts where
    const md = this.md, u = coord === 'stereo' ? null : md.unit(coord), spk = !!u?.spk;
    const names = coord === 'stereo' ? [md.stereo?.name] : spk ? [u.name] : [...this.pl.rooms].map((id) => md.rooms.find((r) => r.id === id)?.name).filter(Boolean);
    this.sel = coord; this.selAt = Date.now(); this.selRooms = null; this.pl.g = coord;
    if (key) this.started = { key, coord, what };
    if (what && coord !== 'stereo') { this.ctx[coord] = { n: what, key, qs: null, ...(ma ? { ma: true, p: this.pl.person } : {}) }; store.set('ctx', this.ctx); }
    store.set('lastSel', coord === 'stereo' ? 'stereo' : spk ? coord : [...this.pl.rooms][0] || coord);
    this.render(true);
    if (what && coord !== 'stereo') this._snack(`Starting ${what} in ${and(names)}…`, '', null, 6000);
  }
  async _startFav(name) {
    const k = `fav:${name}`; this._pend(k, () => false, { ms: 60000 }); this.render(true); // the tile shows it at once (a question may come first)
    const coord = await this._rooms(); if (!coord) return this._unpend(k);
    const before = this._snapG(coord); this._pend(k, () => this._isStarted(coord, before), { ms: 30000, fail: `${name} didn't start. Try again.` });
    this._started(coord, name, k); if (!(await this._call('media_player', 'select_source', { entity_id: coord, source: name }, name))) this._unpend(k);
  }
  _spPerson() { return this.md.people.find((p) => p.person === this.pl.person); }
  _spTop() { const pl = this.pl; return pl.path[pl.path.length - 1]; }
  // what a tap, Play or a menu plays. One item: a song, playlist, album or artist. list: a song in a list of songs and the songs after
  // it (as Spotify plays a list from the song tapped). whole: the list itself, for Play and Shuffle - an opened playlist or album: itself
  _spSel(person, i, list, whole) {
    const top = this._spTop(), items = (top && this.spc[`${person?.spotify}|${top.id}`]?.items) || [], it = items[i];
    if (!list) return it?.can_play ? { key: spUri(it.media_content_id), title: it.title, uris: [spUri(it.media_content_id)], type: spType(it), it } : null;
    if (whole && top.play) return { key: top.id, title: top.n, uris: [spUri(top.id)], type: spType({ media_content_type: top.type }), all: true };
    const songs = items.slice(i).filter((x) => x.can_play && spType(x) === 'track'); if (!songs.length) return null;
    const liked = whole && top.id === LIKED;
    return { key: whole ? top.id : spUri(it.media_content_id), title: whole ? top.n : it.title, uris: songs.map((x) => spUri(x.media_content_id)), type: 'track', all: !!whole,
      ctx: liked ? LIKED : null, ma: liked ? person.liked_songs || null : null }; // liked songs: Spotify plays all of them as one; Music Assistant from liked_songs: in the YAML
  }
  // what Play next and Add to queue add to: what plays (or is paused) in the chosen place now, through what plays it - Music Assistant's
  // queue, Sonos's queue (Spotify links, from link_account) or a person's Spotify (Spotify Connect: songs only, at the end)
  _qTarget(person) {
    const md = this.md, pl = this.pl; if (!person) return null;
    if (pl.target === 'stereo') { const st = md.stereo; return st?.active && st.sp ? { kind: 'spotify', ent: st.sp, name: st.name } : null; }
    const u = pl.target === 'speaker' ? md.unit(pl.spk) : [...pl.rooms].map((id) => md.groupOf[id]).find((g) => g?.listed);
    if (!u?.listed || u.radio || u.line) return null;
    const name = this._gName(u.id);
    if (u.ma) return { kind: 'ma', ent: u.ma, name };
    if (u.connect) return u.who?.p?.spotify ? { kind: 'spotify', ent: u.who.p.spotify, name } : null;
    return !u.spk && this.sonosOk && person.person === this.m.link_account ? { kind: 'sonos', ent: u.coord, name } : null;
  }
  async _spItem(i) {
    const pl = this.pl, person = this._spPerson(); if (!person) return;
    const top = this._spTop(), it = this.spc[`${person.spotify}|${top.id}`]?.items?.[i]; if (!it) return;
    if (it.can_expand && !it.can_play) return this._spOpen(it);
    const song = spType(it) === 'track' && pl.target !== 'stereo'; // the stereo plays one song: Spotify keeps a queue of its own, which this page can't empty
    return this._spGo(person, this._spSel(person, i, song), 'replace', null);
  }
  _spOpen(it) { this.fresh = true; this.pl.path.push({ id: it.media_content_id, type: it.media_content_type, n: it.title, play: !!it.can_play }); this._loadSp(); this.render(true); }
  _spAll(shuffle) { const person = this._spPerson(), sel = person && this._spSel(person, 0, true, true); if (sel) return this._spGo(person, { ...sel, key: `spall:${this._spTop().id}:${shuffle ? 1 : 0}` }, 'replace', shuffle); }
  async _spMenu(i) { // ⋯ on a tile (i) or beside Play (-1): play, shuffle, play next, add to the queue, show the songs
    const pl = this.pl, person = this._spPerson(); if (!person) return;
    const top = this._spTop(), whole = i < 0, sel = whole ? this._spSel(person, 0, true, true) : this._spSel(person, i, false); if (!sel) return;
    const q = this._qTarget(person), it = sel.it, ctr = ['playlist', 'album', 'artist'].includes(sel.type), songs = sel.type === 'track';
    const opts = [];
    if (!whole) { opts.push({ k: 'play', n: 'Play', i: 'play' }); if (ctr) opts.push({ k: 'shuffle', n: 'Shuffle', i: 'shuffle' }); }
    if (q && q.kind !== 'spotify') opts.push({ k: 'next', n: 'Play next', i: 'queue' });
    if (q && (q.kind !== 'spotify' || songs)) opts.push({ k: 'add', n: 'Add to queue', i: 'qadd' });
    if (it?.can_expand) opts.push({ k: 'open', n: 'Show songs', i: 'list' });
    const r = await this._menu(sel.title, q ? `${pl.target === 'stereo' ? '' : 'Plays '}in ${q.name}` : spType(it || { media_content_type: top.type }).replace(/^./, (x) => x.toUpperCase()), opts);
    if (!r) return;
    if (r === 'open') return this._spOpen(it);
    if (r === 'play') return this._spItem(i);
    if (r === 'shuffle') return this._spGo(person, sel, 'replace', true);
    return this._spQueue(person, whole ? { ...sel, key: `spq:${top.id}` } : sel, r, q);
  }
  // play from Spotify in the chosen place. shuffle: true (Shuffle), false (Play: in order), null (leave it as it is)
  async _spGo(person, sel, how, shuffle) {
    const pl = this.pl; if (!sel) return;
    const k = sel.key.startsWith('spall:') ? sel.key : `sp:${sel.key}`;
    if (pl.target === 'stereo') return this._startStereo(person, sel.ctx || sel.uris[0], sel.ctx || sel.type, sel.title, k, shuffle);
    const links = sel.uris.map(spLink);
    this._pend(k, () => false, { ms: 60000 }); this.render(true);
    let coord;
    if (pl.target === 'speaker') { // a Google speaker: through its Music Assistant player
      const u = this.md.unit(pl.spk); if (!u || !this._maUse(u.id)) return this._unpend(k);
      if (u.active && u.id !== pl.g) { const t = this._busyText([{ name: u.name, busy: u }]); if (!(await this._dialog({ title: t.title, text: t.text, ok: `Take ${u.name}` }))) return this._unpend(k); }
      coord = u.id;
    } else { coord = await this._rooms(); if (!coord) return this._unpend(k); }
    const ma = this._maUse(coord); // Music Assistant plays it there when chosen and it has the player, else Sonos plays the link (from link_account's Spotify)
    const sonosLink = pl.target !== 'speaker' && this.sonosOk && person.person === this.m.link_account;
    if (!ma && !sonosLink) { this._unpend(k); return this._snack(`${this._gName(coord)} has no Music Assistant player, so ${poss(person.name)} Spotify can't play there.`, '', null, 10000); }
    const before = this._snapG(coord, ma); this._pend(k, () => this._isStarted(coord, before), { ms: 30000, fail: `${sel.title} didn't start. Try again.` });
    this._started(coord, sel.title, k, !!ma);
    const mt = ['track', 'album', 'playlist', 'artist'].includes(sel.type) ? { media_type: sel.type } : {};
    // Sonos: the first song replaces the queue, the rest are added after it, then Sonos shuffles them (or not)
    const viaSonos = async () => { let ok = await this._call('media_player', 'play_media', { entity_id: coord, media_content_id: links[0], media_content_type: 'music' }, sel.title);
      for (const l of links.slice(1)) if (ok) ok = await this._call('media_player', 'play_media', { entity_id: coord, media_content_id: l, media_content_type: 'music', enqueue: 'add' }, sel.title);
      if (ok && shuffle != null) await this._quiet('media_player', 'shuffle_set', { entity_id: coord, shuffle }); return ok; };
    let ok;
    if (ma) { // Music Assistant shuffles what it is given when its queue shuffles; an album turns that off, so Shuffle says it again after
      if (shuffle != null) await this._quiet('media_player', 'shuffle_set', { entity_id: ma, shuffle });
      ok = await this._call('music_assistant', 'play_media', { entity_id: ma, media_id: sel.ma || (links.length > 1 ? links : links[0]), ...(sel.ma ? { media_type: 'playlist' } : mt), enqueue: 'replace' }, sel.title);
      if (ok && shuffle) await this._quiet('media_player', 'shuffle_set', { entity_id: ma, shuffle: true });
    } else ok = await viaSonos();
    if (!ok) { this._unpend(k); // Music Assistant didn't take it: Sonos itself can, when it plays this account's links
      if (ma && sonosLink) this._snack(`Music Assistant couldn't play ${sel.title}.`, 'Play through Sonos', () => { const b0 = this._snapG(coord); this._pend(k, () => this._isStarted(coord, b0), { ms: 30000 }); this._started(coord, sel.title, k); viaSonos().then((y) => y || this._unpend(k)); }, 12000); }
  }
  // add to what plays now: next (after the song playing) or add (at the end of the queue). Spotify Connect can only add songs at the end
  async _spQueue(person, sel, how, q = this._qTarget(person)) {
    if (!q || !sel) return;
    const k = sel.key.startsWith('spq:') ? sel.key : `sp:${sel.key}`, n = sel.uris.length;
    this._pend(k, () => false, { ms: 120000, label: 'Adding…' }); this.render(true);
    let ok;
    if (q.kind === 'ma') ok = await this._call('music_assistant', 'play_media', { entity_id: q.ent, media_id: sel.ma || (n > 1 ? sel.uris.map(spLink) : spLink(sel.uris[0])),
      ...(sel.ma ? { media_type: 'playlist' } : ['track', 'album', 'playlist', 'artist'].includes(sel.type) ? { media_type: sel.type } : {}), enqueue: how }, sel.title);
    else { // one at a time; next puts each right after the song playing, so the last goes first
      const list = how === 'next' ? [...sel.uris].reverse() : sel.uris; ok = true;
      for (const u of list) if (ok) ok = await this._call('media_player', 'play_media', q.kind === 'sonos' ? { entity_id: q.ent, media_content_id: spLink(u), media_content_type: 'music', enqueue: how }
        : { entity_id: q.ent, media_content_id: u, media_content_type: `spotify://${sel.type}`, enqueue: 'add' }, sel.title);
    }
    this._unpend(k);
    if (ok) this._snack(how === 'next' ? `${sel.title} plays next in ${q.name}` : `Added ${n > 1 && !sel.all ? `${n} songs` : sel.title} to the queue in ${q.name}`, '', null, 6000);
  }
  async _startStereo(person, uri, type, title, key, shuffle = null) { // the receiver on, on its Spotify input, then that person's Spotify plays there
    const md = this.md, st = md.stereo, sc = st.c, R = sc.entity;
    if (st.tv && !(await this._dialog({ title: 'Take the stereo from the TV?', text: 'The TV is using the stereo. Its sound stops while music plays.', ok: 'Play music' }))) return;
    const run = async () => {
      this.stTry = { phase: 'starting', t0: Date.now(), run };
      if (key) this._pend(key, (m) => !!m.stereo?.playing && m.stereo.sp === person.spotify, { ms: 45000 });
      this.render(true);
      const fail = () => { if (this.stTry) this.stTry.phase = 'failed'; if (key) this.busy?.delete(key); this.render(true); };
      const s = this._h.states[R], who = `${poss(person.name)} Spotify`;
      if (!s || OFF.includes(s.state)) { if (!(await this._call('media_player', 'turn_on', { entity_id: R }, st.name))) return fail(); await sleep(4000); } // a receiver ignores commands while it wakes
      if (this._h.states[R]?.attributes?.source !== sc.spotify_source) { if (!(await this._call('media_player', 'select_source', { entity_id: R, source: sc.spotify_source }, st.name))) return fail(); await sleep(1500); }
      const dev = this.md.stereo?.reach[person.person] || md.stereo.reach[person.person];
      if (!dev || !(await this._call('media_player', 'select_source', { entity_id: person.spotify, source: dev }, who))) return fail(); await sleep(1000);
      // a choice plays at once; Continue moves what plays (or played last) over and makes sure it plays
      if (uri && shuffle != null) await this._quiet('media_player', 'shuffle_set', { entity_id: person.spotify, shuffle }); // before: Spotify shuffles a playlist as it starts it
      if (!(await (uri ? this._call('media_player', 'play_media', { entity_id: person.spotify, media_content_id: uri, media_content_type: `spotify://${type}` }, who)
        : this._call('media_player', 'media_play', { entity_id: person.spotify }, who)))) return fail();
      const ok = await this._wait(() => this.md.stereo?.playing && this.md.stereo.sp === person.spotify, 20000);
      if (!ok) return fail();
      this.stTry = null; this._started('stereo', title, key);
    };
    return run();
  }
  _wait(fn, ms) { return new Promise((res) => { const t0 = Date.now(), f = () => { if (fn()) return res(true); if (Date.now() - t0 > ms) return res(false); setTimeout(f, 500); }; f(); }); }

  // ---------- loading ----------
  async _ws(msg) { return this._h.connection.sendMessagePromise(msg); }
  async _loadQueue() {
    const q = this.q; if (!q?.coord) return;
    try {
      const r = await this._ws({ type: 'call_service', domain: 'sonos', service: 'get_queue', service_data: {}, target: { entity_id: q.coord }, return_response: true });
      const list = r?.response?.[q.coord] || [];
      if (this.q === q) { q.items = list; q.loading = false; q.error = false; this.render(true); }
    } catch (e) { console.warn('house-view-card music: get_queue failed', e); if (this.q === q) { q.loading = false; q.error = true; this.render(true); } }
  }
  async _loadFav() { // pictures of the Sonos favourites (and which are radio), every 10 minutes at most
    if (Date.now() - this.fav.at < 600000 || this.fav.busy) return; this.fav.busy = true;
    const ent = this.m.rooms.map((r) => r.entity).find((id) => live(this._h.states[id]));
    try {
      if (!ent) return;
      const root = await this._ws({ type: 'media_player/browse_media', entity_id: ent, media_content_id: '', media_content_type: 'favorites' });
      for (const f of root?.children || []) {
        const sub = f.can_expand ? await this._ws({ type: 'media_player/browse_media', entity_id: ent, media_content_id: f.media_content_id, media_content_type: f.media_content_type }) : { children: [f] };
        for (const it of sub?.children || []) {
          if (/audioBroadcast/i.test(f.media_content_id || '') || it.media_class === 'channel') this.fav.radio[it.title] = true;
          if (it.thumbnail) this.fav.img[it.title] = await this._sign(it.thumbnail);
        }
      }
      this.fav.at = Date.now(); this.render();
    } catch (e) { console.warn('house-view-card music: favourites', e); this.fav.at = Date.now() - 540000; } finally { this.fav.busy = false; }
  }
  async _sign(url) { // HA's own media proxy needs a signed path in an <img>
    if (!url || !url.startsWith('/')) return url;
    try { const r = await this._ws({ type: 'auth/sign_path', path: url, expires: 86400 }); return r?.path || url; } catch (e) { return url; }
  }
  // the person's Spotify account in HA (its config entry, from the Spotify player's device; spotify_entry: in the YAML wins)
  _spEntry(person) { const h = this._h, e = h.entities?.[person.spotify], d = e?.device_id ? h.devices?.[e.device_id] : null; return person.spotify_entry || d?.primary_config_entry || d?.config_entries?.[0] || null; }
  async _loadSp() {
    const pl = this.pl, person = this.md.people.find((p) => p.person === pl.person), top = pl.path[pl.path.length - 1]; if (!person?.spotify || !top) return;
    const key = `${person.spotify}|${top.id}`, c = this.spc[key];
    if (c && !c.error && Date.now() - c.at < 300000) return;
    this.spc[key] = { loading: true, items: [], at: Date.now() };
    try {
      // HA's Spotify player only browses while that account plays something (idle it offers just Select source: "Player does not
      // support browsing media"). A Sonos room browses every Spotify account in HA at any time, so the library goes through one.
      const entry = this._spEntry(person), via = this.m.rooms.map((r) => r.entity).find((id) => live(this._h.states[id]));
      const msg = entry && via ? { type: 'media_player/browse_media', entity_id: via, media_content_type: top.type, media_content_id: top.id.startsWith('spotify://') ? top.id : `spotify://${entry}/${top.id}` }
        : { type: 'media_player/browse_media', entity_id: person.spotify, media_content_id: top.id, media_content_type: top.type };
      const r = await this._ws(msg);
      this.spc[key] = { items: r?.children || [], at: Date.now() };
    } catch (e) { console.warn('house-view-card music: Spotify browse failed', person.spotify, top, e);
      this.spc[key] = { error: true, msg: String(e?.message || e?.code || e || '').split('\n')[0].slice(0, 160), items: [], at: Date.now() }; }
    this.render(true);
  }
}

// house-view-card: a picture of the house with live, configurable layers ("tabs") on top.
// Everything shown comes from configuration; the card knows nothing about any particular house.
//
// Installed through HACS (a Dashboard repository), which adds the resource. Card:
//   type: custom:house-view-card
//   config: /local/house3d/house.yaml         # the configuration below, in a file (keys written on the card win)
//
// Configuration (full reference with examples: docs/configuration.md; the addresses of its windows: docs/links.md)
//   background:   manifest (images, rendered light layers, projection or north), night/lux, night_brightness, tdbu_delay
//   ui:           tabs { position, display: icon | icon_text | text, collapse: auto | open | closed }
//                 warnings { position, max, collapse }, idle { seconds, camera_seconds, tab }, fit, height, room_panel: open | closed
//   warnings:     rules [...], battery {...} | false, offline {...} | false, missing: true | false
//   tabs:         [{ id, name, icon, items: [...] }]  item types: light, climate, cover, cover_room, motion, camera, entity, warning_pins
//   controls:     corner buttons with an action panel (compass | buttons), see the docs
//   rooms:        [{ id, area, outline?, crop? }]  tap a room's floor: its own render (house pack) + every device of its HA area
//   music:        the Music page (its own HA sub-view: page: music on the card) and the Music link beside the tab bar - music.js
//   controls:     type: history - the heating history (heat map, rooms, a room's course) - heat.js
//   windows:      { <name>: { title, hero, status, blocks } } - windows put together in the YAML, opened by tap: window - windows.js
const CARD_VERSION = '3.0.82';
// what a motion sensor's sensors can be: the name each is shown by when it has none of its own, and whether it sees movement (it
// makes the marker pulse) or only that someone is there
const MOTION_TYPES = { pir: { label: 'PIR', moves: true }, mmwave: { label: 'mmWave', moves: false }, motion: { label: 'Motion', moves: true }, presence: { label: 'Presence', moves: false } };
const FIT = await import(new URL(`./fit.js?v=${CARD_VERSION}`, import.meta.url).href); // pages that fit the screen, scrolling that stays put
// one look for curtains and windows: on the plan, in the room and in their windows (calm on a dark dashboard)
const HV = { frame: '#c9d1dc', fabric: '#b9c1cb', stripe: '#a5aeb9' };
const CARD_TAG = 'house-view-card';
const CHEV_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z"/></svg>';
const CHEV_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z"/></svg>';
const POSITIONS = ['top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right'];
const SHADES_ALL = '<svg viewBox="0 0 36 36"><g fill="none" stroke="#c9d1dc" stroke-width="1.4"><rect x="2" y="7" width="9" height="22" rx="1"/><rect x="13.5" y="7" width="9" height="22" rx="1"/><rect x="25" y="7" width="9" height="22" rx="1"/></g><g fill="#b9c1cb"><rect x="2.8" y="8" width="7.4" height="12"/><rect x="14.3" y="8" width="7.4" height="12"/><rect x="25.8" y="8" width="7.4" height="12"/></g><g fill="#c9d1dc"><rect x="1" y="4.5" width="11" height="3" rx="1"/><rect x="12.5" y="4.5" width="11" height="3" rx="1"/><rect x="24" y="4.5" width="11" height="3" rx="1"/></g></svg>';
const SHADE_PRIVACY = '<svg viewBox="0 0 28 36"><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.2"/><rect x="2.8" y="14" width="22.4" height="10.5" fill="#b9c1cb"/><g stroke="#a5aeb9" stroke-width=".8"><line x1="3" y1="17.5" x2="25" y2="17.5"/><line x1="3" y1="21" x2="25" y2="21"/></g><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="1.5" y="12.5" width="25" height="3" rx="1" fill="#c9d1dc"/><rect x="1.5" y="23.5" width="25" height="3" rx="1" fill="#c9d1dc"/></svg>'; // fabric over the middle third, clear light above and below
const SHADE_FLOOR = '<svg viewBox="0 0 28 36"><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.2"/><rect x="2.8" y="23" width="22.4" height="11" fill="#b9c1cb"/><g stroke="#a5aeb9" stroke-width=".8"><line x1="3" y1="27" x2="25" y2="27"/><line x1="3" y1="30.5" x2="25" y2="30.5"/></g><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="1.5" y="21.5" width="25" height="3" rx="1" fill="#c9d1dc"/><rect x="1.5" y="32.5" width="25" height="3" rx="1" fill="#c9d1dc"/></svg>';
const SHADE_OPEN = '<svg viewBox="0 0 28 36"><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.6"/><rect x="2" y="5" width="24" height="2.4" rx="1" fill="#8e98a4"/></svg>';
const SHADE_CLOSED = '<svg viewBox="0 0 28 36"><rect x="1" y="1" width="26" height="4.5" rx="1.5" fill="#c9d1dc"/><rect x="2.2" y="4" width="23.6" height="30.6" rx="1.5" fill="#5a7d9c" stroke="#c9d1dc" stroke-width="1.6"/><rect x="3" y="6" width="22" height="27" fill="#b9c1cb"/><path d="M3 9h22M3 12h22M3 15h22M3 18h22M3 21h22M3 24h22M3 27h22M3 30h22" stroke="#a5aeb9" stroke-width=".9"/><rect x="2" y="31.6" width="24" height="2.4" rx="1" fill="#8e98a4"/></svg>';
const ICONS = {
  ceiling: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v2.5H3z"/><path d="M8 7h8l2.5 6h-13z"/><circle cx="12" cy="16.5" r="2"/></svg>',
  lamp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3h10l3 8H4z"/><path d="M11 11h2v8h-2z"/><path d="M7 19h10v2H7z"/></svg>',
  outdoor: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h3v18H4z"/><path d="M8 6h9l2 3v6l-2 3H8z"/><path d="M19.5 10h2v4h-2z" opacity=".7"/></svg>',
  // a Netatmo-style indoor station: the small column with a thermometer cut out
  netatmo: '<svg viewBox="3 2 18 20" fill="currentColor"><path fill-rule="evenodd" d="M8 4.6C8 3.7 9.8 3 12 3s4 .7 4 1.6V20c0 .6-1.8 1-4 1s-4-.4-4-1zM12 5.4c1.5 0 2.7-.3 2.7-.8S13.5 3.8 12 3.8s-2.7.3-2.7.8.9.8 2.7.8zM12 8.3a1.2 1.2 0 0 0-1.2 1.2v4.6a2 2 0 1 0 2.4 0V9.5A1.2 1.2 0 0 0 12 8.3z"/></svg>',
};
// The icons the card picks by itself - where the YAML gives none and the thing has none of its own in HA - each by a name;
// ui.icons: { <name>: <icon> } sets any of them. The code names no icon but these (a test checks it).
const DEFAULT_ICONS = {
  // things on the house
  washer: 'mdi:washing-machine', dryer: 'mdi:tumble-dryer', charger: 'mdi:ev-station', car: 'mdi:car-electric', no_icon: 'mdi:help-circle-outline',
  // the car's window: what it shows of the car, its controls (on, off), its numbers and its tabs
  car_battery: 'mdi:lightning-bolt', car_picture: 'mdi:car-side',
  car_climate: 'mdi:fan', car_climate_off: 'mdi:fan-off', car_defrost: 'mdi:car-defrost-front', car_defrost_off: 'mdi:car-defrost-front',
  car_charge_stop: 'mdi:stop', car_charge_start: 'mdi:play', control: 'mdi:toggle-switch', control_off: 'mdi:toggle-switch-off', car_setting: 'mdi:toggle-switch-outline',
  car_power: 'mdi:flash', car_time_to_limit: 'mdi:timer-sand', car_battery_energy: 'mdi:battery-high', car_charge_speed: 'mdi:speedometer', car_climate_ready: 'mdi:timer-sand',
  car_location: 'mdi:map-marker-outline', car_odometer: 'mdi:counter', car_per_year: 'mdi:calendar-range', car_service: 'mdi:wrench-clock', car_service_in: 'mdi:wrench-outline',
  car_charging: 'mdi:ev-station', car_plugged_in: 'mdi:power-plug', car_unplugged: 'mdi:power-plug-off-outline',
  car_locked: 'mdi:lock', car_unlocked: 'mdi:lock-open-variant', car_home: 'mdi:home-outline', car_away: 'mdi:car-info',
  // windows: folded parts, readings and modes, a washer's state, a room's climate, heating
  settings: 'mdi:cog-outline', section: 'mdi:chevron-down-circle-outline', all_values: 'mdi:format-list-bulleted', button: 'mdi:gesture-tap-button',
  mode: 'mdi:information-outline', reading: 'mdi:information-outline', value: 'mdi:gauge', time_left: 'mdi:timer-sand', time_run: 'mdi:timer-outline',
  ventilation: 'mdi:fan', heat_recovery: 'mdi:heat-wave', motion: 'mdi:motion-sensor',
  machine_off: 'mdi:power', machine_done: 'mdi:check-circle-outline', start: 'mdi:play', stop: 'mdi:stop',
  air_temperature: 'mdi:thermometer', floor_temperature: 'mdi:heating-coil', humidity: 'mdi:water-percent', co2: 'mdi:molecule-co2', alert: 'mdi:alert-circle-outline',
  heating: 'mdi:heating-coil', cooling: 'mdi:snowflake', heating_off: 'mdi:power-sleep',
  // media and actions
  play: 'mdi:play', pause: 'mdi:pause', previous: 'mdi:skip-previous', next: 'mdi:skip-next', volume: 'mdi:volume-high', muted: 'mdi:volume-off', power: 'mdi:power',
  favourite: 'mdi:star-outline', action: 'mdi:play',
  // warnings
  warning: 'mdi:alert-outline', warning_done: 'mdi:check-circle-outline', warnings: 'mdi:bell-alert', mark_done: 'mdi:check-bold', undo: 'mdi:undo',
  waste: 'mdi:trash-can-outline', offline: 'mdi:lan-disconnect', battery_low: 'mdi:battery-alert-variant-outline', unknown_entity: 'mdi:help-circle-outline',
  icon_missing: 'mdi:image-broken-variant',
};
const WARM = [1, 0.73, 0.45];
const SVGNS = 'http://www.w3.org/2000/svg';
// room view: entity domains never listed (no use on a wall tablet), and the order a device's main entity is picked in
const ROOM_SKIP = new Set(['update', 'event', 'image', 'tts', 'stt', 'wake_word', 'conversation', 'assist_satellite', 'automation', 'device_tracker', 'person', 'zone', 'sun', 'weather', 'calendar', 'todo', 'notify', 'ai_task']);
const ROOM_RANK = ['light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'lock', 'vacuum', 'lawn_mower', 'humidifier', 'water_heater', 'valve', 'alarm_control_panel', 'camera', 'select', 'number', 'button', 'sensor', 'binary_sensor'];

class HouseViewCard extends HTMLElement {
  setConfig(config) {
    if (!config.config && !config.tabs) throw new Error('Add config: /local/.../house.yaml or tabs: to the card');
    this._inline = config;
  }
  static get icons() { return { ...DEFAULT_ICONS }; } // the icons the card picks by itself, by name
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 'full', min_columns: 6 }; }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (this._inline?.page === 'music') { if (this._musicPage) this._musicPage.hass = hass; else this._load(); return; } // the Music page: music.js
    if (!this._m) { this._load(); return; }
    if (this._down) { this._held = this._held || old || true; return; } // nothing is rebuilt under a finger: a tap whose button is replaced is lost
    this._update(old, hass); this._fillPics();
  }
  _update(old, hass) {
    if (old && !this._changed(old, hass)) { if (old.states !== hass.states) { this._renderWarnings?.(); if (this._roomOpen) this._renderRoomPanel(); this._sheetRender?.(); } return; } // HA replaces a state object only when that entity changes
    this._render();
  }

  // ---------- configuration ----------
  async _load() {
    if (this._loading) return; this._loading = true;
    try {
      let file = {};
      if (this._inline.config) {
        const r = await fetch(this._inline.config, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`${this._inline.config}: HTTP ${r.status}`);
        const { load } = await import(new URL('./js-yaml.js', import.meta.url).href);
        try { file = load(await r.text()) || {}; } catch (e) { throw new Error(`${this._inline.config}: ${e.message.split('\n')[0]}`); }
      }
      const raw = { ...file, ...this._inline, ...(file.ui && this._inline.ui ? { ui: { ...file.ui, ...this._inline.ui } } : {}) }; // ui: options in the card's own config add to the file's
      // music: the Music page and the overview's Music link live in music.js, loaded only when music: is configured
      if (raw.music || raw.page === 'music') this._mu = await import(new URL(`./music.js?v=${CARD_VERSION}`, import.meta.url).href);
      if (raw.page === 'music') {
        const music = this._mu.normMusic(raw.music);
        if (!music) throw new Error('page: music needs music: in the configuration');
        this._musicPage = new this._mu.MusicPage(this, { music, ui: { idle: { seconds: 300, ...(raw.ui?.idle || {}) } } });
        if (this._hass) this._musicPage.hass = this._hass;
        return;
      }
      this._config = this._norm(raw);
      this._config.music = this._mu ? this._mu.normMusic(raw.music) : null;
      const man = this._config.background.manifest;
      if (!man) throw new Error('background.manifest is required');
      this._base = man.replace(/[^/]*$/, '');
      const res = await fetch(man, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${man}: HTTP ${res.status}`);
      const m = await res.json();
      m.day = m.day || m.image; m.lights = m.lights || [];
      if (!m.day) throw new Error(`${man}: needs "day" (or "image")`);
      if (!m.width || !m.height) { // flat floor plan without size: read it from the picture
        const img = new Image(); img.src = `${this._base}${m.day}`; await img.decode();
        m.width = img.naturalWidth; m.height = img.naturalHeight;
      }
      this._m = m;
    } catch (e) {
      this._loading = false;
      this.innerHTML = `<ha-card><div style="padding:16px;color:var(--error-color,#db4437)">house-view-card: ${e.message}</div></ha-card>`;
      return;
    }
    this._ids = this._watched();
    this._build();
    this._render();
    this._fromUrl(true);
  }
  // ui.icons: the card's own icons by name; a name it does not know, or what is no icon, is said and left out
  _normIcons(m) {
    if (m == null) return {};
    if (typeof m !== 'object' || Array.isArray(m)) { console.warn('house-view-card: ui.icons is a map of names to icons (offline: mdi:wifi-off)', m); return {}; }
    const out = {};
    for (const [k, v] of Object.entries(m)) {
      if (!(k in DEFAULT_ICONS)) console.warn(`house-view-card: ui.icons: no icon called ${k} - the names are in docs/configuration.md`);
      else if (typeof v !== 'string' || !v.includes(':')) console.warn(`house-view-card: ui.icons: ${k}: ${v} is no icon (mdi:...)`);
      else out[k] = v;
    }
    return out;
  }
  // defaults live here; the YAML only says what is different
  _norm(c) {
    const pos = (p, d) => (POSITIONS.includes(p) ? p : d);
    const ui = c.ui || {};
    const bg = { night: 'sun', lux_threshold: 10, lux_day: 100, night_brightness: 2.4, tdbu_delay: 1, ...(c.background || {}) };
    if (!bg.manifest && c.manifest) bg.manifest = c.manifest; // v1 style
    const tabs = (c.tabs || []).filter((t) => t && t.id).map((t) => ({ ...t, name: t.name || t.id, items: (t.items || []).map((it) => this._normItem(it, t.id)).filter(Boolean) }));
    if (!tabs.length) throw new Error('No tabs configured');
    const w = c.warnings || {};
    return {
      background: bg,
      ui: {
        fit: ui.fit !== false, height: ui.height,
        tabs: { display: 'icon', collapse: 'auto', ...(ui.tabs || {}), position: pos(ui.tabs?.position, 'top-left') },
        warnings: { max: 5, collapse: 'auto', width: 260, ...(ui.warnings || {}), position: pos(ui.warnings?.position, 'top-right') },
        idle: { seconds: 300, camera_seconds: 600, ...(ui.idle || {}) },
        room_hide_motion: ui.room_hide_motion, room_hide_climate: ui.room_hide_climate, room_panel: ui.room_panel === 'closed' ? 'closed' : 'open',
        icons: this._normIcons(ui.icons),
        hold_to_press: ui.hold_to_press, debug_taps: ui.debug_taps === true, show_position: ui.show_position === true, hide_unavailable_label: ui.hide_unavailable_label || null,
      },
      warnings: {
        rules: Array.isArray(w) ? w : w.rules || [],
        // a source is on only when it is written in the configuration; its settings have defaults
        battery: w.battery ? { below: 20, exclude_label: null, exclude_models: [], exclude_integrations: [], exclude: [], ...(w.battery === true ? {} : w.battery) } : false,
        offline: w.offline ? { after_minutes: 10, exclude_label: null, exclude_integrations: [], exclude: [], ...(w.offline === true ? {} : w.offline) } : false,
        missing: !!w.missing,
        placed: w.placed ? { after_minutes: 10, ...(w.placed === true ? {} : w.placed) } : false,
        // key_entities: [...] - for the devices of these entities, only these say whether the device is unavailable (a receiver
        // that makes everything unavailable when switched off, but keeps its power entity online)
        key_entities: [].concat(w.key_entities || []),
      },
      tabs,
      windows: c.windows && typeof c.windows === 'object' ? c.windows : {},   // windows a tap opens, put together in the YAML (windows.js)
      controls: c.controls || [],
      ev: c.ev ? { charger: c.ev.charger || null, cars: (c.ev.cars || []).filter(Boolean), prices: c.ev.prices || null, title: c.ev.title || null, picture: c.ev.picture || null } : null,   // EV charging: one charger, any number of cars
      // a room's own items exist only in the room picture: at: is where they are in it (room_at: also works)
      rooms: (c.rooms || []).filter((r) => r && r.id).map((r) => ({ ...r, items: (r.items || []).map((it) => (typeof it === 'string' ? { entity: it } : it)).map((it) => this._normItem({ ...it, at: it.room_at || it.at, _room: r.id }, 'room:' + r.id)).filter(Boolean) })),
    };
  }
  _normItem(it, tab) {
    if (typeof it === 'string') it = { entity: it };
    const dom = it.entity?.split('.')[0];
    const type = it.type || ({ light: 'light', cover: 'cover', camera: 'camera', climate: 'climate' }[dom]) || (it.top && it.bottom ? 'cover' : it.entity ? 'entity' : null);
    const bad = (why) => { console.warn(`house-view-card: tab ${tab}: ${why}`, it); return null; };
    if (!type) return bad('item without type or entity');
    if (type === 'warning_pins') return { type, tab };
    if (type === 'climate') { if (!it.at) return bad('climate without at'); return { ...it, type, tab, climate: [].concat(it.climate || (dom === 'climate' ? it.entity : [])), temperature: [].concat(it.temperature || []), humidity: [].concat(it.humidity || []), floor: [].concat(it.floor || []), co2: [].concat(it.co2 || []) }; }
    if (type === 'cover_room') { if (!it.id) return bad('cover_room without id'); return { ...it, type, tab, name: it.name || it.id }; }
    if (type === 'camera') { if (!it.entity || !(it.at || it.tile?.at)) return bad('camera needs entity and at'); return { ...it, type, tab }; }
    if (type === 'waste') { if (!it.at || !Array.isArray(it.bins) || !it.bins.length) return bad('waste needs at and bins'); return { ...it, type, tab, bins: it.bins.map((b) => (typeof b === 'string' ? { entity: b } : b)), red_from: it.red_from || '17:00' }; }
    if (type === 'ev') { if (!it.at) return bad('ev needs at'); return { ...it, type, tab, show: it.show === 'car' ? 'car' : 'charger', car: it.car ?? 0 }; }
    if (type === 'appliance') { if (!it.at || !it.entity) return bad('appliance needs entity and at'); return { ...it, type, tab }; }
    if (type === 'motion') { if (!it.at) return bad('motion without at');
      if (it.motion || it.presence || it.kinds) return bad('motion: write its sensors as sensors: [{ entity, type: pir | mmwave | motion | presence, name }]');
      const sensors = [].concat(it.sensors || []).map((x) => (typeof x === 'string' ? { entity: x } : x)).filter((x) => x?.entity), odd = sensors.find((x) => x.type && !MOTION_TYPES[x.type]);
      if (odd) return bad(`motion: sensor type ${odd.type} is none of ${Object.keys(MOTION_TYPES).join(', ')}`);
      if (!it.occupancy && !sensors.length) return bad('motion needs occupancy or sensors');
      return { ...it, type, tab, sensors: sensors.map((x) => ({ ...x, type: x.type || 'motion' })), automation: [].concat(it.automation || []) }; }
    if (type === 'cover') { if (!it.at || !(it.entity || (it.top && it.bottom))) return bad('cover needs at and entity (or top + bottom)'); const kind = it.top ? 'tdbu' : it.kind || 'roller'; return { ...it, type, tab, kind, protect: it.protect ?? ['window', 'garage'].includes(kind) }; }
    if (!it.at) return bad(`${type} without at`);
    if (!['light', 'entity'].includes(type)) return bad(`unknown item type ${type}`);
    return { ...it, type, tab };
  }
  _watched(h = this._hass) {
    const ids = new Set(), add = (x) => x && ids.add(x), bg = this._config.background;
    for (const t of [...this._config.tabs, ...this._config.rooms]) for (const it of t.items) {
      for (const b of it.bins || []) [b.entity, b.out].forEach(add);
      [it.entity, it.top, it.bottom, it.occupancy, it.full, ...(it.climate || []), ...(it.temperature || []), ...(it.humidity || []), ...(it.floor || []), ...(it.co2 || []), ...((it.sensors || []).map((x) => x.entity))].forEach(add);
    }
    for (const l of this._m.lights) add(l.entity);
    const ev = this._config.ev; // the charger and car markers
    if (ev) { const g = ev.charger || {}; [g.status, g.power, g.connected, g.error, g.session_energy].forEach(add); for (const c of ev.cars || []) [c.battery, c.range, c.charging_state, c.charging_power, c.plugged].forEach(add); }
    for (const w of this._config.warnings.rules) [].concat(w.entities || w.entity || [], w.done || []).forEach(add);
    if (bg.lux_entity) add(bg.lux_entity);
    add(bg.night === 'sun' ? 'sun.sun' : bg.night);
    if (this._config.music && this._mu) this._mu.musicEntities(this._mu.resolveMusic(h, this._config.music)).forEach(add); // the Music link: what plays, and who (players found in HA too)
    return [...ids];
  }
  _changed(a, b) {
    if (this._config?.music && this._idsE !== b.entities) { this._idsE = b.entities; this._ids = this._watched(b); this._refs = null; return true; } // players found in HA: again when one is added or deleted
    if (this._ids.some((id) => a.states[id] !== b.states[id])) return true;
    if (!this._sceneIds || Date.now() - this._sceneT > 60000) { this._sceneT = Date.now(); this._sceneIds = (this._roomItems || []).flatMap((r) => this._roomScenes(r, b)); } // room chips show the last scene run
    return this._sceneIds.some((id) => a.states[id] !== b.states[id]);
  }
  _img(name) { return `${this._base}${name}?v=${this._m.version || 1}`; }
  // a light layer in the manifest: its file, or { src, box } - the picture cut to the part its light reaches, box [x0, y0, x1, y1]
  // in the pixels of the whole picture (size [width, height]) - placed where it was cut from; returns its file
  _layerAt(img, image, size) {
    if (typeof image === 'string') return image;
    const [x0, y0, x1, y1] = image.box, [w, h] = size;
    Object.assign(img.style, { left: x0 / w * 100 + '%', top: y0 / h * 100 + '%', width: (x1 - x0) / w * 100 + '%', height: (y1 - y0) / h * 100 + '%' });
    return image.src;
  }
  // screen angle (radians, 0 = right, clockwise) of a world direction [east, north]: 3D projection from Blender, or north: <degrees> for a flat plan
  _screenAngle(v) {
    const m = this._m;
    if (m.north != null) { const bearing = Math.atan2(v[0], v[1]) * 180 / Math.PI; return (m.north + bearing - 90) * Math.PI / 180; }
    const P = m.projection || { ux: 1, uy: 0, vx: 0, vy: -1 }; // neither given: north is up
    return Math.atan2((P.vx * v[0] + P.vy * v[1]) * m.height, (P.ux * v[0] + P.uy * v[1]) * m.width);
  }

  // ---------- build ----------
  _build() {
    const m = this._m, cfg = this._config, bg = cfg.background, root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    if (!this._icObs) { this._icObs = new MutationObserver(() => this._iconCheckSoon()); this._icObs.observe(root, { childList: true, subtree: true }); }
    const nightImg = m.night || m.day, nightFilter = m.night ? `brightness(${bg.night_brightness}) saturate(1.1)` : 'brightness(.38) saturate(.75)';
    root.innerHTML = `
      <style>
        :host { display: block; } ha-icon.icmiss { color: #ff5c5c !important; --icon-primary-color: #ff5c5c; }
        /* fit: the whole house fits the screen below HA's header (no scrolling); letterbox if the screen is a different shape */
        ha-card { position: relative; isolation: isolate; overflow: hidden; background: #000; transition: background-color 2s ease, box-shadow .3s ease; }
        /* Card-level UI (top bar, warnings, toolbar, sheets): pinned to the card corners, not to the picture */
        .ui { position: absolute; inset: 0; pointer-events: none; z-index: 6; }
        .ui > * { pointer-events: auto; }
        /* Marker scale follows the size of the house on screen (set from JS as --k) */
        .ico, .cov, .wpin, .tmp, .croom, .mot, .ent { scale: var(--k, 1); }
        .tmp, .croom, .mot { transform-origin: 0 0; }
        /* Tap feedback, as the platforms do it: the button gives a little under the finger, a ripple spreads from where it was
           touched, and a done action gets a short green edge - the button and its label stay readable the whole time */
        /* pressed: a little smaller. The markers drawn at the picture's scale (--k) shrink from that; anything else from its own size -
           a press must never shrink a thing to the picture's scale, the finger would end beside it and the tap go nowhere */
        .it.gone { display: none !important; } /* unavailable, and may leave the house while it is: _gone() */
        .press { filter: brightness(1.12); scale: .95 !important; transition: scale .1s ease, filter .1s ease; }
        :is(.ico, .cov, .wpin, .tmp, .croom, .mot, .ent).press { scale: calc(var(--k, 1) * .95) !important; }
        .ui .press, .sheet .press { scale: .96 !important; }
        .ripw { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
        .rip { position: absolute; border-radius: 50%; background: #ffffff; opacity: 0; transform: scale(0); animation: rip .55s ease-out; pointer-events: none; }
        @keyframes rip { 0% { opacity: .22; transform: scale(0); } 100% { opacity: 0; transform: scale(1); } }
        .ok { animation: okedge .8s ease-out; }
        @keyframes okedge { 0% { box-shadow: inset 0 0 0 2px #4ade80, 0 0 0 0 #4ade8066; } 100% { box-shadow: inset 0 0 0 2px #4ade8000, 0 0 0 6px #4ade8000; } }
        @media (prefers-reduced-motion: reduce) { .rip { animation: none; } .ok { animation: none; } }
        /* overlays also darken the letterbox bars beside the house (same tint as the overlay itself) */
        ha-card.dim-cam { box-shadow: inset 0 0 0 100vmax #05080cad; }
        /* sheets live in the card-level .ui layer, so their own backdrop already covers the letterbox bars (a card-wide inset shadow under a blurred box broke painting) */
        ha-card.fit { height: ${cfg.ui.height || 'calc(100dvh - var(--header-height, 56px))'}; container-type: size; display: flex; align-items: center; justify-content: center; border-radius: 0; border: 0; }
        ha-card.fit .stage { flex: none; width: min(100cqw, calc(100cqh * var(--aw) / var(--ah))); }
        .world { position: absolute; container-type: inline-size; } /* cqw: a size on the picture (the battery painted on a car roof) */
        .stage { position: relative; width: 100%; aspect-ratio: var(--aw) / var(--ah); overflow: hidden; background: #000; touch-action: none; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
        img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; user-select: none; -webkit-user-drag: none; pointer-events: none; }
        .day { transition: opacity 2s ease; }
        /* rooms: the floor is the button on the plan; an open room hides the plan's tab layers, warnings and corner buttons */
        .rhit { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
        .rhit polygon { fill: #ffffff00; stroke: none; stroke-width: 0; pointer-events: fill; cursor: pointer; transition: fill .2s; } /* fill only: in a 0..1 viewBox the default stroke would be the whole picture wide */ .rhit polygon:active { fill: #ffffff1a; }
        .roomview .rhit { display: none; }
        .postool { position: absolute; left: 12px; bottom: 12px; z-index: 50; display: flex; gap: 6px; align-items: center; padding: 6px; border-radius: 14px; background: rgba(28,30,34,.92); box-shadow: 0 4px 16px #0006; pointer-events: auto; max-width: calc(100% - 24px); }
        .postool button { border: 0; border-radius: 10px; padding: 8px 12px; background: #ffffff14; color: #e8eaed; font-family: inherit; font-size: 13px; font-weight: 500; line-height: 1; cursor: pointer; white-space: nowrap; }
        .postool .ppick[aria-pressed=true] { background: #f2b45c; color: #1c1300; }
        .postool button:disabled { opacity: .4; cursor: default; }
        .postool .pv { min-width: 0; width: 22em; border: 0; border-radius: 10px; padding: 8px 10px; background: #0006; color: #e8eaed; font: 12px/1.2 ui-monospace, monospace; }
        .pospin { position: absolute; z-index: 49; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; border: 2px solid #f2b45c; box-shadow: 0 0 0 2px #0008; pointer-events: none; }
        .pospin::after { content: ''; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px; border-radius: 50%; background: #f2b45c; }
        .rimg { position: absolute; isolation: isolate; display: none; } .rimg.on { display: block; }
        .roomtop .world > img, .roomtop .glow { visibility: hidden; }
        ha-card.roomview, ha-card.padded { box-sizing: border-box; }
        .roomview .warn, .roomview .cfab, .roomview .wpin, .roomview .croom { display: none !important; }
        .rpanel { position: absolute; top: 0; right: 0; width: var(--rpw, 360px); height: var(--rph, 100%); box-sizing: border-box; display: flex; flex-direction: column; background: #0b0f15e6; border-left: 1px solid #ffffff22;
          color: #e9edf2; font: 500 14px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
        /* the room's panel slides in from the screen edge with the room growing out of the plan, and back out when it shrinks */
        .rpanel { animation: rpin .5s cubic-bezier(.2, .7, .2, 1) both; } .rpanel.out { animation: rpout .45s cubic-bezier(.4, 0, .6, 1) both; pointer-events: none; }
        .rbottom .rpanel { animation-name: rpinb; } .rbottom .rpanel.out { animation-name: rpoutb; }
        @keyframes rpin { from { translate: 100% 0; } } @keyframes rpout { to { translate: 100% 0; } }
        @keyframes rpinb { from { translate: 0 100%; } } @keyframes rpoutb { to { translate: 0 100%; } }
        .stage { will-change: transform; }
        .rbottom .rpanel { top: auto; bottom: 0; border-left: 0; border-top: 1px solid #ffffff22; }
        .rpanel .rh { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 14px 14px 8px 18px; font-size: 18px; font-weight: 600; }
        /* hide / show the room's panel: the picture gets the whole screen; the button to bring it back sits where the panel's button was */
        .rpanel .rtog, .rshow { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 1px solid #ffffff2e; background: #ffffff12; color: #e9edf2; cursor: pointer; flex: none; display: grid; place-items: center; }
        .rpanel .rtog svg, .rshow svg { width: 28px; height: 28px; display: block; transition: rotate .2s; } .rbottom .rpanel .rtog svg, .rbottom .rshow svg { rotate: 90deg; }
        .rshow { position: absolute; top: 14px; right: 14px; z-index: 5; background: #0b0f15a6; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); box-shadow: 0 2px 10px #0006; animation: rsin .3s ease both; }
        .rbottom .rshow { top: auto; bottom: 14px; }
        @keyframes rsin { from { opacity: 0; scale: .6; } }
        .rpanel .rb { overflow: auto; padding: 0 14px 16px; }
        .rpanel .rn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .rpanel .rall { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: #ffffff12; border: 1px solid #ffffff1c; flex: none; }
        .rpanel .rall[hidden] { display: none; }
        .rpanel .rall button { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #9aa6b5; background: none; border: 0; border-radius: 999px; padding: 9px 13px; cursor: pointer; }
        .rpanel .rall button.cur { background: #ffffff24; color: #e9edf2; }
        .rpanel h4 { margin: 14px 4px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; }
        .rpanel .hint { color: #ffcf5c; margin: 8px 4px; }
        .rpanel .rsc { display: flex; flex-wrap: wrap; gap: 8px; } .rpanel .rsc button.all { background: none; border-style: dashed; color: #c9d1db; }
        .sheet .scq { width: 100%; box-sizing: border-box; min-height: 44px; margin-bottom: 10px; padding: 0 14px; border-radius: 22px; border: 1px solid #ffffff2a; background: #ffffff0d; color: inherit; font: inherit; }
        .sheet .scl { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
        .sheet .scl button { min-height: 44px; text-align: left; padding: 8px 12px; border-radius: 12px; border: 1px solid #ffffff1f; background: #ffffff10; color: #e9edf2; font: inherit; cursor: pointer; overflow-wrap: anywhere; }
        .sheet .scl button[hidden] { display: none; }
        .rpanel .rsc button { font: inherit; color: #e9edf2; background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 999px; padding: 10px 14px; cursor: pointer; position: relative; overflow: hidden; }
        .rpanel .rrow { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
        .rpanel .ri { width: 42px; height: 42px; flex: none; border-radius: 50%; border: 1.5px solid #ffffff33; background: #ffffff10; color: #c9d1dc; display: grid; place-items: center; cursor: pointer; padding: 0; position: relative; overflow: hidden; }
        .rpanel .ri ha-icon, .rpanel .ri ha-state-icon { --mdc-icon-size: 22px; display: flex; } .rpanel .ri svg { width: 20px; height: 20px; }
        .rpanel .ri.on { background: #f2b45c; color: #2a1a05; border-color: #f2b45c; } .rpanel .ri.unavailable { opacity: .4; }
        .rpanel .rt { flex: 1; min-width: 0; display: grid; text-align: left; font: inherit; color: inherit; background: none; border: 0; padding: 6px 0; cursor: pointer; }
        .rpanel .rt span, .rpanel .rt small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rpanel .rt small { color: #9aa6b5; font-size: 12px; }
        .layer { mix-blend-mode: screen; opacity: 0; visibility: hidden; transition: opacity .45s ease, visibility 0s linear .45s; } .layer.lit { visibility: visible; transition: opacity .45s ease, visibility 0s; will-change: opacity; } /* only a lit layer gets its own GPU layer */ /* screen: overlapping lights compress instead of clipping to white */
        .ico { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; border: 1.5px solid #ffffff40;
          background: #0b0f15cc; color: #8d99aa; display: grid; place-items: center; cursor: pointer; padding: 0; touch-action: manipulation;
          transition: background .25s, color .25s, box-shadow .25s; -webkit-tap-highlight-color: transparent; }
        .ico svg { width: 16px; height: 16px; }
        .ico ha-icon, .ico ha-state-icon { --mdc-icon-size: 17px; display: flex; color: inherit; }
        .ico { box-shadow: 0 1px 4px #000a; }
        .ico.on { background: var(--tint, #f2b45c); color: #2a1a05; border: 2px solid #1a1206; box-shadow: 0 0 0 2px #fffc, 0 2px 8px #000c; }
        .ico.unavailable { opacity: .35; }
        .ico:focus-visible { outline: 2px solid var(--primary-color, #f2b45c); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .layer, .day, .ico { transition: none; } }
        /* Layer switch (Lights / Climate). Only the chosen layer's markers are shown; the light rendering stays. */
        .modes { position: absolute; display: flex; flex-wrap: wrap; max-width: calc(100% - 24px); gap: 6px; padding: 5px; border-radius: 999px; background: #0b0f15a6; border: 1px solid #ffffff2e; z-index: 5; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); }
        .modes button { font: 500 15px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 50%; width: 58px; height: 58px; padding: 0;
          display: grid; place-items: center; cursor: pointer; touch-action: manipulation; }
        .modes button ha-icon { --mdc-icon-size: 30px; display: flex; pointer-events: none; }
        .modes button[aria-pressed="true"] { background: #f2b45c; color: #2a1a05; }
        .modes.collapsed button:not([aria-pressed="true"]) { display: none; }
        .modes.inroom button:not([aria-pressed="true"]) { display: none !important; } .modes.inroom button::after { content: none !important; } /* in a room: only the tab it was opened from - the way back to it */
        .modes.collapsed button[aria-pressed="true"]::after { content: ''; position: absolute; right: 3px; bottom: 3px; width: 9px; height: 9px; border-radius: 50%; background: #2a1a05; box-shadow: 0 0 0 2px #f2b45c; }
        .modes button { position: relative; transition: scale .08s ease; flex: none; } /* round, never squeezed: the bar wraps instead */
        .compact .modes button { width: 46px; height: 46px; }
        .compact .modes button ha-icon { --mdc-icon-size: 24px; }
        .tmp { position: absolute; transform: translate(-50%, -50%); display: grid; justify-items: start; gap: 2px; padding: 5px 7px; border-radius: 10px; cursor: pointer;
          font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; color: #e9edf2; background: #0b0f15e0;
          border: 1px solid #ffffff2e; box-shadow: 0 2px 8px #000b; -webkit-tap-highlight-color: transparent; white-space: nowrap; }
        .tmp .main { display: inline-flex; align-items: center; gap: 3px; font-size: 15px; font-weight: 600; line-height: 1; margin-bottom: 1px; }
        .tmp .sub { display: grid; gap: 2px; font-size: 10px; font-weight: 500; line-height: 1; color: #9aa6b5; }
        .tmp .sub span { display: inline-flex; align-items: center; gap: 3px; }
        .tmp .sub b { font-weight: 500; }
        .tmp .sub svg { width: 9px; height: 9px; opacity: .8; flex: none; }
        .tmp .sub i { font-style: normal; font-size: 8px; font-weight: 600; opacity: .8; } .tmp .co2r.hi b { color: #ffcf5c; } .tmp .co2r.vhi b { color: #ff6b5c; }
        .tmp .fl { display: none; color: #ff8a3d; width: 15px; height: 15px; }
        .tmp.heating { border-color: #ff8a3d99; }
        .tmp.app .ai { display: inline-flex; } .tmp.app .ai ha-icon { --mdc-icon-size: 17px; color: #9aa6b5; }
        .tmp.app.running { border-color: #5cc8ff99; } .tmp.app.running .ai ha-icon { color: #5cc8ff; }
        .tmp.app.done { border-color: #7ddc8a99; } .tmp.app.done .ai ha-icon { color: #7ddc8a; }
        .tmp.heating .fl { display: inline-flex; }
        .tmp.unavailable { opacity: .4; }
        .compact .tmp .sub { display: none; }
        .compact .tmp { padding: 4px 6px; }
        /* Covers layer */
        .tmp.ev .main { font-size: 14px; }
        .sheet .box.evx { width: min(560px, 92%); max-width: 92%; }
        .sheet .box { overscroll-behavior: contain; } .sheet { overscroll-behavior: contain; } /* a window scrolled to its end must not carry on scrolling the page behind it */
        .narrow .sheet { padding: 8px; box-sizing: border-box; } .narrow .sheet .box { box-sizing: border-box; max-width: 100%; max-height: 100%; } .narrow .sheet .box.evx { width: 100%; } .evx [hidden] { display: none !important; }
        .evprice { padding: 12px 14px 8px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; margin-top: 10px; }
        .evprice .ph { display: flex; align-items: flex-start; gap: 18px; } .evprice .ph > div { display: grid; gap: 2px; } .evprice .ph small { color: #9aa6b5; font-size: 11px; }
        .evprice .now { font-size: 26px; font-variant-numeric: tabular-nums; } .evprice .now small { font-size: 12px; font-weight: 500; color: #9aa6b5; } .evprice .now.lo { color: #4ade80; } .evprice .now.mid { color: #ffcf5c; } .evprice .now.hi { color: #ff6b5c; }
        .evprice .cheap b { font-size: 15px; } .evprice .cheap span { color: #9aa6b5; font-size: 12px; }
        .pchart { width: 100%; height: 120px; display: block; margin-top: 6px; overflow: visible; }
        .pchart .ra { fill: url(#pg); } .pchart .rl { fill: none; stroke: #f2b45c; stroke-width: 1.6; vector-effect: non-scaling-stroke; }
        .pchart .fa { fill: #9aa6b522; } .pchart .fl2 { fill: none; stroke: #9aa6b5; stroke-width: 1.4; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; }
        .pchart .day { stroke: #ffffff1c; stroke-width: 1; vector-effect: non-scaling-stroke; } .pchart .dl { fill: #6f7b88; font-size: 10px; }
        .pchart .win { fill: #4ade8026; stroke: #4ade80; stroke-width: 1; vector-effect: non-scaling-stroke; } .pchart .nowl { stroke: #e9edf2; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
        .pleg { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; color: #9aa6b5; font-size: 11px; margin-top: 4px; } .pleg i { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
        .pleg .d { background: repeating-linear-gradient(90deg, #5cc8ff 0 4px, transparent 4px 7px); } .pchart .yg { stroke: #ffffff12; stroke-width: 1; } .pchart .yz { stroke: #ffffff30; stroke-width: 1; }
        .pchart .yl { fill: #9aa6b5; font-size: 10px; text-anchor: end; font-variant-numeric: tabular-nums; }
        .pleg .r { background: #f2b45c; } .pleg .f { background: repeating-linear-gradient(90deg, #9aa6b5 0 3px, transparent 3px 6px); } .pleg .c { background: #4ade80; } .pleg .hint { margin-left: auto; color: #6f7b88; font-size: 11px; }
        .pleg .fct { display: inline-flex; align-items: center; gap: 7px; font: inherit; font-size: 12px; color: #9aa6b5; background: #ffffff0d; border: 1px solid #ffffff1c; border-radius: 999px; padding: 5px 10px 5px 6px; cursor: pointer; }
        .pleg .fct::before { content: ''; flex: none; width: 24px; height: 14px; border-radius: 7px; background: #ffffff26 radial-gradient(circle at 7px 7px, #c9d1dc 4.5px, #0000 5px); transition: background .2s; }
        .pleg .fct.on { color: #e9edf2; } .pleg .fct.on::before { background: #f2b45c radial-gradient(circle at 17px 7px, #241703 4.5px, #0000 5px); } .pleg .fct i { display: none; }
        .pwrap { position: relative; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none; }
        .scrub { position: absolute; inset: 0; pointer-events: none; } .scrub i { position: absolute; top: 2px; bottom: 16px; width: 1.5px; margin-left: -.75px; background: #e9edf2; }
        .scrub span { position: absolute; top: -6px; display: grid; gap: 2px; padding: 5px 9px; border-radius: 9px; background: #0b0f15f2; border: 1px solid #ffffff33; white-space: nowrap; font-size: 12px; color: #c9d1dc; box-shadow: 0 2px 8px #000a; }
        .scrub span b { font-size: 15px; color: #e9edf2; } .scrub span small { color: #9aa6b5; font-size: 11px; }
        .pcar { display: flex; align-items: center; gap: 10px; margin-top: 10px; } .pcar small { color: #9aa6b5; font-size: 11px; } .pcar .cs { display: flex; gap: 6px; flex-wrap: wrap; }
        .pcar button { font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: #ffffff10; border: 1px solid #ffffff22; border-radius: 999px; padding: 7px 11px; cursor: pointer; } .pcar button.cur { color: #0b0f15; background: #e9edf2; border-color: #e9edf2; }
        /* charge mode: the choice and its value are one card; the panel under the buttons points at the chosen one. Blue like the
           Ready by line in the price chart (green there is the cheapest window) */
        .evmc { margin-top: 2px; } .evmc .card { --nx: 12%; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; padding: 4px; }
        .evmc .seg { display: flex; gap: 4px; } .evmc .seg button { flex: 1 1 0; min-width: 0; font: 600 14px/1.15 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 12px; padding: 11px 6px 10px; cursor: pointer; display: grid; gap: 4px; justify-items: center; align-content: center; position: relative; overflow: hidden; text-align: center; }
        .evmc .seg button small { font-size: 12px; font-weight: 500; color: #9aa6b5; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .evmc .seg button.cur { background: #5cc8ff22; color: #e9edf2; box-shadow: inset 0 0 0 1px #5cc8ff88; } .evmc .seg button.cur small { color: #a9e2ff; } .evmc .seg button:disabled { opacity: .45; cursor: default; }
        .evmc .opt { position: relative; display: grid; gap: 6px; margin-top: 9px; padding: 12px 14px; border-radius: 12px; background: #5cc8ff12; border: 1px solid #5cc8ff55; }
        .evmc .opt::before { content: ''; position: absolute; top: -7px; left: var(--nx); width: 12px; height: 12px; margin-left: -6px; transform: rotate(45deg); background: #172a38; border-left: 1px solid #5cc8ff55; border-top: 1px solid #5cc8ff55; }
        .evmc .opt label { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .evmc .rrow { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; } .evmc .rto { display: flex; align-items: center; gap: 6px; } .evmc .rto[hidden] { display: none; }
        .evmc .opt .rto > span { color: #e9edf2; font-size: inherit; margin-right: 4px; } .evset .evsetb { padding: 8px 2px 4px; } .evset .evtop { margin-top: 12px; padding: 0 2px; min-height: 56px; } .evset .evtop[hidden], .evset .rrow[hidden], .evset .rhint[hidden] { display: none; }
        .evset .evprl, .evset .evday { margin-top: 12px; } .evset :is(.evprl, .evday) > span:first-child { display: grid; gap: 2px; } .evset :is(.evprl, .evday) small { color: #9aa6b5; font-size: 12px; font-weight: 400; }
        .evset .evpin { display: flex; align-items: center; gap: 8px; color: #9aa6b5; } .evset .evpin i { font-style: normal; min-width: 64px; } /* the inputs line up, whatever their unit */
        .evset input:is(.mp2, .rp2) { font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #0b0f1566; border: 1px solid #ffffff2a; border-radius: 10px; padding: 9px 10px; width: 90px; }
        .evset .evtop .crl { display: grid; gap: 2px; white-space: normal; flex: 1 1 auto; min-width: 0; } .evset .evtop .tg { flex: none; } .evset .evtop small { color: #9aa6b5; font-size: 12px; font-weight: 400; } .evset .rrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; color: #e9edf2; }
        .evset .rto { display: flex; align-items: center; gap: 6px; } .evset .rto b { min-width: 3.4em; text-align: center; font-size: 16px; font-variant-numeric: tabular-nums; } .evset .rhint { display: block; margin-top: 8px; color: #9aa6b5; font-size: 12px; }
        .evset .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; }
        .evset .rclr { width: 32px; height: 32px; border-radius: 50%; border: 0; background: none; color: #9aa6b5; font: 400 20px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 0; } .evset .rclr[hidden], .evset[hidden] { display: none; }
        .evmc .c7st:disabled { opacity: .35; cursor: default; }
        .evmc .rgo > span { display: grid; line-height: 1.15; } .evmc .rga, .evmc .rgo2 { display: flex; align-items: center; gap: 6px; } .evmc .rga[hidden], .evmc .rgo2[hidden] { display: none; }
        .evmc .rga b { min-width: 0; margin-right: 4px; } .evmc .rset:disabled { opacity: .4; cursor: default; } .evmc .rset { font: 600 14px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #ffffff14; border: 1px solid #ffffff26; border-radius: 999px; padding: 10px 16px; cursor: pointer; }
        .evmc .rgo.ovr .rgo2 { padding: 3px; border-radius: 26px; box-shadow: inset 0 0 0 1.5px #f2b45c; background: #f2b45c14; } .evmc .rgo.ovr .rgv { color: #f2b45c; } .evmc .rgo.ovr small { color: #f2b45c; } .evmc .rgo > span small { color: #9aa6b5; font-size: 11.5px; font-weight: 500; }
        .evmc .rinfo { display: block; margin-top: 4px; }
        .rbar { position: relative; height: 10px; margin: 10px 0 22px; border-radius: 5px; background: #ffffff14; }
        .rbar > i:not(.rk) { position: absolute; top: 0; bottom: 0; } .rbar .r0 { left: 0; border-radius: 5px 0 0 5px; background: #c3ccd7; } .rbar .r1 { background: #4ade80; }
        .rbar .r2 { background: repeating-linear-gradient(135deg, #f2b45c66 0 4px, #f2b45c22 4px 8px); border-radius: 0 5px 5px 0; }
        .rbar .rk { position: absolute; top: -3px; height: 16px; width: 2px; margin-left: -1px; background: #e9edf2; border-radius: 1px; } .rbar .rk.now { background: none; }
        .rbar .rk span { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); font: 600 11.5px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #9aa6b5; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .rbar .rk.to span { color: #4ade80; top: -17px; } .rbar { margin-top: 22px !important; } .rbar .rk.lim span { color: #f2b45c; } .rbar .rk.now span { left: 0; transform: none; }
        .rsum { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: #9aa6b5; font-size: 12.5px; font-variant-numeric: tabular-nums; } .evmc .rsum .rc { color: #f2b45c; }
        .evmc .rclr { width: 32px; height: 32px; border-radius: 50%; border: 0; background: none; color: #9aa6b5; font: 400 20px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 0; } .evmc .rclr[hidden] { display: none; }
        .evmc .rto b { min-width: 3.4em; text-align: center; font-size: 16px; font-variant-numeric: tabular-nums; }
        .evmc .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; } .evmc .opt span { color: #9aa6b5; font-size: 12px; }
        .evmc .opt input { font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #0b0f1566; border: 1px solid #ffffff2a; border-radius: 10px; padding: 9px 10px; width: 110px; color-scheme: dark; }
        .evmc .seg button b { white-space: nowrap; } @media (max-width: 520px) { .evmc .seg button { font-size: 13px; padding: 10px 2px 9px; } .evmc .seg button small { font-size: 11px; } }
        .evmc.over .card { opacity: .5; } .evmc.off, .evovr.off { opacity: .4; pointer-events: none; }
        /* override: Normal follows the charge mode, Force charges now, Pause stops - always one tap away */
        .evovr { margin-top: 12px; display: grid; gap: 8px; } .evovr .seg3 { display: flex; gap: 4px; padding: 3px; border-radius: 12px; background: #0b0f1555; }
        .evovr .seg3 button { flex: 1; font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 9px; padding: 10px 6px; cursor: pointer; position: relative; overflow: hidden; }
        .evovr .seg3 button.cur { background: #ffffff1f; color: #e9edf2; } .evovr.on .seg3 button.cur { background: #4ade80; color: #0b0f15; } .evovr.pause .seg3 button.cur { background: #ffcf5c; color: #0b0f15; }
        .evovr .ovn { color: #c9d1dc; font-size: 12px; } .evovr .ovn:empty { display: none; } .evovr.on .ovn { color: #a7f3c0; } .evovr.pause .ovn { color: #ffe08a; }
        .evtop { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        /* "More about ...": grouped lists, a phase table */
        .evlist h5 { margin: 14px 4px 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; }
        .evlist .grp { border-radius: 12px; background: #ffffff0a; border: 1px solid #ffffff12; overflow: hidden; }
        .evlist .r { display: flex; justify-content: space-between; align-items: baseline; gap: 14px; padding: 10px 12px; cursor: pointer; } .evlist .r + .r { border-top: 1px solid #ffffff10; }
        .evlist .r span { color: #c9d1dc; } .evlist .r b { font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; } .evlist .r.w b { color: #ffcf5c; } .evlist .r:hover { background: #ffffff08; }
        .evph { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; } .evph th, .evph td { padding: 9px 10px; text-align: right; } .evph th { color: #9aa6b5; font-weight: 500; font-size: 12px; }
        .evph tr > th:first-child { text-align: left; color: #c9d1dc; font-size: 14px; } .evph tr + tr { border-top: 1px solid #ffffff10; } .evph td { cursor: pointer; font-weight: 600; }
        .evlist .rest { margin-top: 14px; } .evlist .rest summary { cursor: pointer; color: #9aa6b5; font-size: 13px; padding: 6px 4px; } .evlist .rest .grp { margin-top: 6px; } .evlist .rest .r span { font-size: 13px; }
        .pchart .dll { stroke: #5cc8ff; stroke-width: 1.5; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
        .evx .dot { width: 8px; height: 8px; border-radius: 50%; background: #5f6b78; flex: none; } .evx .dot.on { background: #4ade80; box-shadow: 0 0 8px #4ade80; } .evx .dot.mid { background: #5cc8ff; }
        .evx h4 { margin: 14px 2px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; }
        .evhero { display: grid; gap: 0; padding: 14px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; }
        .evhero.on { border-color: #4ade8099; background: #4ade8014; } .evhero.mid { border-color: #5cc8ff66; }
        .evbig { display: flex; align-items: center; gap: 12px; min-width: 0; } .evbig > div { display: grid; gap: 3px; min-width: 0; } .evbig b { font-size: 20px; text-transform: capitalize; } .evbig small { color: #9aa6b5; }
        .evico ha-icon, .evico2 ha-icon { --mdc-icon-size: 30px; display: flex; color: #9aa6b5; } .evico .pic { position: static; display: block; height: 30px; width: auto; max-width: 88px; object-fit: contain; } .evico .pic.tint { color: #9aa6b5; } .evhero.on .evico .pic.tint { color: #4ade80; } .evhero.on .evico ha-icon { color: #4ade80; }
        .evkw { display: grid; justify-items: end; gap: 3px; } .evkw b { font-size: 26px; font-variant-numeric: tabular-nums; white-space: nowrap; } .evkw small { color: #9aa6b5; }
        .evgrid.cost { grid-template-columns: repeat(2, 1fr); }
        .evsess, .evgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; } .evsess { margin-top: 8px; }
        .evt { display: grid; gap: 3px; text-align: left; font: inherit; color: #e9edf2; background: #ffffff0d; border: 1px solid #ffffff14; border-radius: 12px; padding: 10px 12px; cursor: pointer; }
        .evt small { color: #9aa6b5; font-size: 11px; } .evt b { font-size: 17px; font-variant-numeric: tabular-nums; } .evt span { color: #9aa6b5; font-size: 12px; min-height: 1em; white-space: pre-line; }
        .evt.evwarn { border-color: #ffcf5c99; } .evt.evwarn b { color: #ffcf5c; }
        .everr { margin-top: 8px; padding: 10px 12px; border-radius: 12px; background: #ff6b5c22; border: 1px solid #ff6b5c66; color: #ffb4a8; }
        .evcar { padding: 14px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; }
        .evbat { position: relative; height: 54px; border-radius: 14px; background: #ffffff12; overflow: hidden; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; }
        .evbat .fill { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #2f9e5e, #4ade80); transition: width .6s ease; }
        .evbat.low .fill { background: linear-gradient(90deg, #b45309, #f59e0b); } .evbat.on .fill { background-size: 200% 100%; background-image: linear-gradient(90deg, #2f9e5e, #4ade80, #2f9e5e); animation: evflow 2.4s linear infinite; }
        @keyframes evflow { to { background-position: -200% 0; } }
        .evbat .tgt { position: absolute; top: 0; bottom: 0; width: 28px; margin-left: -14px; padding: 0; border: 0; background: none; cursor: pointer; z-index: 1; }
        .evbat .tgt::before { content: ''; position: absolute; left: 13px; top: 6px; bottom: 6px; width: 2px; background: #e9edf2d9; border-radius: 1px; }
        .evbat .tgt span { position: absolute; right: 18px; top: 50%; transform: translateY(-50%); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; white-space: nowrap; text-shadow: 0 1px 3px #000b; }
        .evbat b, .evbat span { position: relative; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px #0009; } .evbat span { font-size: 12px; font-weight: 600; color: #c9d1dc; margin-right: 6px; }
        .evline { font-size: 15px; }
        .evline { margin-top: 10px; color: #c9d1dc; } .evcar + .evgrid { margin-top: 10px; }
        .evpills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } .evpills .pl { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: #ffffff10; border: 1px solid #ffffff1c; border-radius: 999px; padding: 8px 12px; cursor: pointer; }
        .evpills .pl.warn2 { color: #ffcf5c; border-color: #ffcf5c88; background: #ffcf5c14; }
        .evmore { margin-top: 10px; } .evcost { margin-top: 14px; } .evcost + .evmore { margin-top: 2px; } .evmore summary { cursor: pointer; color: #9aa6b5; font-size: 13px; padding: 6px 2px; list-style: none; } .evmore summary::before { content: '▸ '; } .evmore[open] summary::before { content: '▾ '; } .evmore .evgrid { margin-top: 6px; }
        .evupd { display: block; margin-top: 10px; color: #6f7b88; font-size: 11px; text-align: right; }
        /* the car */
        .car3 { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; color: #eef2f6; } /* one column as wide as the window, never as wide as what is in it */
        .car3 .c3name { margin: 6px 0 0; font-size: 20px; font-weight: 600; letter-spacing: .01em; text-align: center; }
        .c3none { --mdc-icon-size: 120px; color: #2c3644; position: relative; z-index: 1; }
        .c3list { border-radius: 16px; background: #ffffff0a; overflow: hidden; }
        .cr { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 0 12px 0 16px; font: inherit; font-size: 15px; color: #eef2f6; background: none; border: 0; text-align: left; cursor: pointer; box-sizing: border-box; }
        .cr[hidden] { display: none; } .c3list > * + * { border-top: 1px solid #ffffff10; }
        .crl { flex: 1 0 auto; white-space: nowrap; } .crv { flex: 0 1 auto; min-width: 0; color: #8d99a8; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cr .cv { width: 20px; height: 20px; color: #5d6876; flex: none; transition: transform .2s; }
        .c3more { margin: 0; } .car3 .c3more > summary.cr { list-style: none; font-size: 15px; color: #eef2f6; padding: 0 12px 0 16px; } .c3more summary::-webkit-details-marker { display: none; } .c3more summary::before { content: none !important; }
        .c3more[open] summary .cv { transform: rotate(90deg); } .c3more .evlist { padding: 4px 12px 12px; }
        .cr .cri { --mdc-icon-size: 20px; display: flex; color: #8d99a8; flex: none; }
        .c7head { position: relative; z-index: 2; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 0 12px; padding: 4px 4px 0; pointer-events: none; } .c7head .c7sum { pointer-events: auto; } .c7head > * { min-width: 0; } /* a narrow phone: "Updated" goes under the name, never wider than the window */
        .car7 .c7car { margin-top: calc(6px - var(--lift, 0px)); } .car7.lifted .c7head { text-shadow: 0 1px 6px #000c; } /* image_lift: the picture slides up under the name */
        .c7t { min-width: 0; } .car7 .c3name { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -.01em; text-align: left; }
        .c7upd { color: #6f7b88; font-size: 12.5px; white-space: nowrap; margin-top: 8px; }
        .c7sum { display: flex; align-items: center; gap: 8px; margin-top: 6px; font: inherit; color: #eef2f6; background: none; border: 0; padding: 0; cursor: pointer; }
        .c7sum b { font-size: 19px; font-weight: 600; font-variant-numeric: tabular-nums; } .car7.on .c7sum b, .car7.on .c7bolt { color: #30d158; }
        .c7cell { position: relative; width: 30px; height: 15px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #8d99a8; margin-right: 3px; }
        .c7cell::after { content: ''; position: absolute; right: -4px; top: 4px; width: 2.5px; height: 7px; border-radius: 0 2px 2px 0; background: #8d99a8; }
        .c7cell i { position: absolute; left: 3px; top: 3px; bottom: 3px; width: calc((100% - 6px) * var(--bat, 0)); min-width: 2px; border-radius: 2px; background: #eef2f6; }
        .car7.on .c7cell i { background: #30d158; } .car7.low:not(.on) .c7cell i { background: #ffcf5c; }
        .c7bolt { --mdc-icon-size: 18px; display: flex; } .c7bolt[hidden] { display: none; }
        .c7say { margin: 4px 0 0; font-size: 14.5px; color: #8d99a8; }
        .c7car { position: relative; height: 250px; display: grid; place-items: center; background: none; border: 0; padding: 0; margin: 6px 0 2px; cursor: pointer; }
        .c7car::after { content: ''; position: absolute; left: 18%; right: 18%; bottom: 10px; height: 26px; border-radius: 50%; background: radial-gradient(closest-side, #000000a6, #0000); }
        .c7pic { position: relative; z-index: 1; max-width: 100%; max-height: 240px; object-fit: contain; } .c7pic[hidden] { display: none; }
        .c7bar { position: relative; display: block; width: calc(100% - 8px); height: 8px; margin: 4px 4px 30px; padding: 0; border: 0; border-radius: 4px; background: #ffffff1a; cursor: pointer; }
        .c7bar .f { position: absolute; left: 0; top: 0; bottom: 0; width: calc(100% * var(--bat, 0)); border-radius: 4px; background: #eef2f6; transition: width .6s ease; }
        .car7.on .c7bar .f { background: linear-gradient(90deg, #1f9d55, #30d158 60%, #8af0ac 80%, #30d158); background-size: 300% 100%; animation: c7flow 2.6s linear infinite; }
        .car7.low:not(.on) .c7bar .f { background: #ffcf5c; }
        @keyframes c7flow { from { background-position: 100% 0; } to { background-position: -200% 0; } }
        @media (prefers-reduced-motion: reduce) { .car7.on .c7bar .f { animation: none; background: #30d158; } }
        .c7bar .k { position: absolute; top: 50%; left: calc(100% * var(--lim, 1)); width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: #c3ccd7; box-shadow: 0 0 0 3px #1c2129; }
        .c7bar .k[hidden] { display: none; }
        .c7bar { margin-bottom: 40px; touch-action: none; outline: none; } .c7bar:focus-visible .k { box-shadow: 0 0 0 3px #1c2129, 0 0 0 5px #f2b45c; }
        .c7bar .k { width: 22px; height: 22px; margin: -11px 0 0 -11px; cursor: grab; } .c7bar.drag .k { cursor: grabbing; transform: scale(1.15); background: #fff; }
        .c7bar .kt { position: absolute; top: 18px; left: calc(100% * var(--lim, 1)); transform: translateX(-50%); font-size: 14px; font-weight: 600; color: #c3ccd7; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
        .c7bar .kt[hidden] { display: none; } .c7bar.drag .kt { color: #fff; }
        .c9adv { margin-bottom: 18px; border-radius: 16px; background: #ffffff0a; min-width: 0; max-width: 100%; contain: inline-size; } /* its width is the window's, never what it holds (WebKit sized it by its folded content) */ .c9adv > summary { list-style: none; } .c9adv > summary::-webkit-details-marker { display: none; }
        .c9adv[open] > summary .cv { transform: rotate(90deg); } .c9advb { padding: 6px 12px 4px; } .c9advb .c9tog { margin-bottom: 14px; }
        .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; }
        .c7st:disabled { opacity: .35; cursor: default; }
        .c7ctl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin: 0 0 18px; }
        .qs { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 0 16px; border-radius: 32px; border: 0; background: #ffffff12; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; min-width: 0; transition: background .2s, color .2s; }
        .qs ha-icon { --mdc-icon-size: 24px; display: flex; flex: none; color: #c3ccd7; } .qs span { display: grid; min-width: 0; }
        .qs b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .qs small { font-size: 13px; color: #8d99a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qs.on { background: #f2b45c; color: #241703; } .qs.on ha-icon, .qs.on small { color: #241703; } .qs.on small { opacity: .75; }
        .qs:disabled { opacity: .4; cursor: default; }
        .c7sec h5 { margin: 0 8px 8px; font-size: 13px; font-weight: 600; color: #8d99a8; }
        .c7sw .tg { position: relative; flex: none; width: 44px; height: 26px; border-radius: 13px; background: #ffffff26; transition: background .2s; }
        .c7sw .tg::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #eef2f6; box-shadow: 0 1px 3px #0006; transition: transform .2s; }
        .c7sw.on .tg { background: #f2b45c; } .c7sw.on .tg::after { transform: translateX(18px); }
        .c7sw.na, .c7tmp.na { opacity: .45; } .c7sw .crv:empty { display: none; }
        .c7tmp { cursor: default; gap: 4px; }
        .c7looks { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 4px; margin: 0 0 18px; padding: 4px; border-radius: 22px; background: #ffffff08; }
        .c7l[aria-selected="true"] { background: #ffffff17; box-shadow: inset 0 0 0 1px #ffffff14; }
        .c7li { position: relative; display: flex; } .c7l.oppend .c7li::after { content: ''; position: absolute; left: -9px; top: -3px; width: 7px; height: 7px; border-radius: 50%; background: #f2b45c; animation: oppulse 1.2s ease-in-out infinite; }
        .qs.opgo { box-shadow: inset 0 0 0 1.5px #f2b45c99; } .qs.opgo small, .c9dial.opgo .out, .c7bar.opgo .kt, .c7upd.opgo { color: #f2b45c; } .qs.opok small { color: #4ade80; } .qs.opbad small, .c7upd.opbad { color: #ff6b6b; }
        .qs.opgo small::before, .c7upd.opgo::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 6px; vertical-align: -1px; border: 2px solid #f2b45c44; border-top-color: #f2b45c; border-radius: 50%; animation: opspin .9s linear infinite; }
        .c9t.opgo { box-shadow: 0 0 0 2px #f2b45c; animation: oppulse 1.2s ease-in-out infinite; } .c7bar.opgo .k { background: #f2b45c; animation: oppulse 1.2s ease-in-out infinite; }
        .qs.on.opgo, .qs.on.opok, .qs.on.opbad { box-shadow: none; } .qs.on.opgo small, .qs.on.opok small, .qs.on.opbad small { color: #241703; opacity: 1; font-weight: 600; } .qs.on.opgo small::before { border-color: #24170333; border-top-color: #241703; }
        @keyframes opspin { to { transform: rotate(360deg); } } @keyframes oppulse { 50% { opacity: .45; } }
        @media (prefers-reduced-motion: reduce) { .qs.opgo small::before, .c7upd.opgo::before, .c7l.oppend .c7li::after, .c9t.opgo, .c7bar.opgo .k { animation: none; } }
        .c7li em { position: absolute; top: -4px; right: -10px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 9px; background: #ffcf5c; color: #2a1f00; font: 700 11.5px/18px var(--ha-font-family-body, Roboto, Noto, sans-serif); font-style: normal; text-align: center; } .c7li em[hidden] { display: none; }
        .c9stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-bottom: 18px; }
        .c9s[hidden] { display: none; } .c9s { display: grid; justify-items: start; gap: 2px; padding: 12px 14px; border: 0; border-radius: 18px; background: #ffffff0b; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; min-width: 0; }
        .c9s ha-icon { --mdc-icon-size: 20px; display: flex; color: #8d99a8; margin-bottom: 6px; }
        .c9s b { font-size: 24px; font-weight: 600; letter-spacing: -.01em; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-variant-numeric: tabular-nums; }
        .c9s b span { font-size: 14px; font-weight: 500; color: #8d99a8; margin-left: 4px; } .c9s small { font-size: 12.5px; color: #8d99a8; }
        .c9tog { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 12px 6px; margin-bottom: 20px; }
        .c9t { display: grid; justify-items: center; gap: 7px; padding: 0; border: 0; background: none; color: #c3ccd7; font: inherit; cursor: pointer; min-width: 0; }
        .c9t > span { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: #ffffff12; transition: background .2s, color .2s; }
        .c9t ha-icon { --mdc-icon-size: 26px; display: flex; } .c9t small { font-size: 12.5px; line-height: 1.2; text-align: center; color: #8d99a8; }
        .c9t.on > span { background: #f2b45c; color: #241703; } .c9t.on small { color: #f2b45c; } .c9t.na { opacity: .35; cursor: default; }
        .c9dial { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; margin: 4px 4px 18px; text-align: center; container-type: inline-size; }
        .c9dial b { display: block; font-size: min(56px, 17cqw); font-weight: 300; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; } .c9dial.on b { color: #f2b45c; }
        .c9dial small { display: block; margin-top: 6px; font-size: 13.5px; color: #8d99a8; } .c7st.c9big { width: 56px; height: 56px; font-size: 28px; }
        .c9car { position: relative; width: 190px; margin: 0 auto 6px; } .c9car.spic { width: auto; height: 300px; display: grid; place-items: center; }
        .c9car.spic img.c9stat { position: static; inset: auto; width: auto; height: auto; max-height: 300px; max-width: 100%; object-fit: contain; cursor: pointer; pointer-events: auto; } /* not the card's full-size picture rule */ .c9car.spic .c9lock { left: auto; right: 4px; top: 6px; transform: none; } .c9top { display: block; width: 100%; height: auto; overflow: visible; }
        .c9top .body { fill: #ffffff0d; stroke: #8d99a8; stroke-width: 1.5; } .c9top .wh { fill: #2c3644; } .c9top .glass { fill: #ffffff14; }
        .c9top .pt { cursor: pointer; transition: transform .35s ease, fill .2s, stroke .2s; } .c9top .pt.none { display: none; }
        .c9top .hood, .c9top .boot { fill: #ffffff08; stroke: #5d6876; stroke-width: 1; } .c9top .roof { fill: #ffffff12; stroke: #5d6876; stroke-width: 1; }
        .c9top .hood.open, .c9top .boot.open, .c9top .roof.open { fill: #ffcf5c40; stroke: #ffcf5c; stroke-width: 2; }
        .c9top .door { stroke: #c3ccd7; stroke-width: 5; stroke-linecap: round; } .c9top .door.open { stroke: #ffcf5c; }
        .c9top .door.open[data-p$="left"] { transform: rotate(32deg); } .c9top .door.open[data-p$="right"] { transform: rotate(-32deg); }
        .c9top .win { stroke: #5d6876; stroke-width: 3; stroke-linecap: round; } .c9top .win.open { stroke: #ffcf5c; stroke-dasharray: 4 4; }
        .c9top .lamp { fill: #3a4452; } .c9top .lamp.open { fill: #f2b45c; filter: drop-shadow(0 0 4px #f2b45c); }
        .c9lock { position: absolute; left: 50%; top: 56%; transform: translate(-50%, -50%); width: 46px; height: 46px; border-radius: 50%; border: 0; display: grid; place-items: center; background: #1c2129; color: #c3ccd7; box-shadow: 0 0 0 1.5px #5d6876; cursor: pointer; z-index: 1; }
        .c9lock[hidden] { display: none; } .c9lock ha-icon { --mdc-icon-size: 22px; display: flex; } .c9lock.c3alert { color: #ffcf5c; box-shadow: 0 0 0 2px #ffcf5c; }
        .c9say { margin: 6px 0 18px; text-align: center; font-size: 15px; color: #c3ccd7; } .c9say.c3alert { color: #ffcf5c; }
        .c9hint { margin: -10px 6px 18px; font-size: 12.5px; line-height: 1.35; color: #8d99a8; }
        .c9foot { margin: -6px 4px 14px; font-size: 12.5px; color: #6f7b88; } .c9foot:empty { display: none; }
        .c7sec[hidden] { display: none; } .c7sec > * + * { margin-top: 0; } .c7sec .c3list { margin-bottom: 18px; } .c7vals .cr.c3alert .crv { color: #ffcf5c; }
        .c7l { display: grid; justify-items: center; align-content: start; gap: 3px; padding: 10px 2px 8px; font: inherit; color: #eef2f6; background: none; border: 0; border-radius: 14px; cursor: pointer; min-width: 0; } .c7l[hidden] { display: none; }
        .c7l ha-icon { --mdc-icon-size: 28px; display: flex; color: #c3ccd7; } .c7li { margin-bottom: 6px; }
        .c7l b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .c7l small { font-size: 13px; color: #8d99a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; min-height: 1.25em; }
        .c7l.c3on ha-icon, .c7l.c3on b { color: #f2b45c; } .c7l.c3alert ha-icon, .c7l.c3alert b, .c7l.c3alert small { color: #ffcf5c; } .c7l.c7go ha-icon, .c7l.c7go small { color: #30d158; }
        .c7l:focus-visible { outline: 2px solid #f2b45c; outline-offset: 2px; }
        .compact .c7car { height: 190px; } .compact .c7pic { max-height: 182px; } .compact .car7 .c7car { margin-top: calc(6px - var(--lift, 0px) * .76); } .compact .car7 .c3name { font-size: 22px; } .compact .c7l ha-icon { --mdc-icon-size: 26px; }
        .door { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 1; }
        .door polygon { pointer-events: all; cursor: pointer; vector-effect: non-scaling-stroke; stroke-linejoin: round; transition: fill-opacity .4s ease, stroke-opacity .4s ease; }
        .door.shut polygon { fill: #4a515b; fill-opacity: 1; stroke: #14181e; stroke-opacity: 1; stroke-width: 1.5; } /* closed: a solid door, no light rim (that read as an opening) */
        .door.open polygon { fill: #4a515b; fill-opacity: calc(var(--o, 0) * .9); stroke: #ffffff; stroke-opacity: 1; stroke-width: 2.5; } /* open: a bright white rim round the opening - not to be missed */
        .door.moving polygon { fill: #23272d; fill-opacity: .55; stroke: #ffcf5c; stroke-width: 2; stroke-dasharray: 5 4; animation: doorpulse 1.2s ease-in-out infinite; }
        @keyframes doorpulse { 50% { fill-opacity: .2; } }
        .door.unavailable polygon { fill: #23272d; fill-opacity: .4; stroke: #ff6b5c; stroke-width: 1.5; stroke-dasharray: 2 3; }
        .cov.hasdoor { opacity: 0; pointer-events: none; }
        .cov { position: absolute; width: 44px; height: 48px; margin: -24px 0 0 -22px; border: 0; border-radius: 10px; background: none; display: grid; place-items: center; padding: 0;
          cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cov svg { width: 28px; height: 36px; overflow: visible; filter: drop-shadow(0 0 1.5px #000) drop-shadow(0 2px 3px #000c); }
        .cov { transition: opacity .2s; } .cov.hl { background: #f2b45c33; outline: 2.5px solid #f2b45c; outline-offset: 1px; } .cov.dim, .door.dim { opacity: .28; } /* the curtains the chosen side moves */
        .compact .cov svg { scale: .55 .8; } /* small screens: slimmer shades so neighbours don't overlap; the tap area stays full size */
        .croom { position: absolute; transform: translate(-50%, -50%); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2;
          background: #0b0f15e6; border: 1px solid #9fd3ff88; border-radius: 999px; padding: 6px 10px; cursor: pointer; white-space: nowrap; box-shadow: 0 2px 6px #000a; }
        /* Curtain shortcuts: one button in the corner -> panel (house + compass ring, open/close, scenes) */
        .cfab[hidden] { display: none; }
        .cfab { position: absolute; width: 60px; height: 60px; border-radius: 50%; border: 1px solid #ffffff33; background: #0b0f15a6; color: #e9edf2; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5);
          display: grid; place-items: center; padding: 0; cursor: pointer; pointer-events: auto; box-shadow: 0 3px 12px #000b; touch-action: manipulation; -webkit-tap-highlight-color: transparent; z-index: 7; }
        .cfab svg { width: 40px; height: 40px; }
        .compact .cfab.on { display: none; } /* phone: the panel sits in the bar; tap outside closes it */
        .cfab.on { background: #f2b45c; border-color: #f2b45c; } .cfab.on svg g:first-child { stroke: #2a1a05; }
        .compact .cfab { width: 48px; height: 48px; } .compact .cfab svg { width: 32px; height: 32px; }
        .cpanel { position: absolute; pointer-events: auto; z-index: 8; background: #10161fb8; border: 1px solid #ffffff2e; box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); color: #e9edf2;
          font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); display: grid; gap: 12px; padding: 14px; box-sizing: border-box; --mini: 250px;
          }
        .cpanel.pop { width: 560px; grid-template-columns: auto 1fr; align-items: center; column-gap: 18px; border-radius: 22px; transform-origin: 30px 100%; animation: cpop .18s ease-out; }
        .cpanel.bottom { left: 0; right: 0; bottom: 0; border-radius: 22px 22px 0 0; padding-bottom: 18px; --mini: min(46vw, 220px); grid-template-columns: auto 1fr; align-items: center; animation: cup .2s ease-out; }
        .cpanel.bottom .mini, .cpanel.pop .mini { grid-row: span 2; } .cpanel.pop .tgt { align-self: end; } .cpanel.pop .big { align-self: start; }
        .cpanel.side { left: 0; top: 0; bottom: 0; width: 200px; border-radius: 0 22px 22px 0; --mini: 168px; align-content: center; gap: 8px; padding: 10px 14px; animation: cside .2s ease-out; }
        @keyframes cpop { from { opacity: 0; scale: .85; } } @keyframes cup { from { translate: 0 100%; } } @keyframes cside { from { translate: -100% 0; } }
        .cpanel .mini { position: relative; width: var(--mini); height: var(--mini); justify-self: center; }
        .cpanel .ring { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
        .cpanel .mh { position: absolute; left: 50%; top: 50%; width: 66%; translate: -50% -50%; overflow: hidden; border-radius: 8px; cursor: pointer; border: 0; padding: 0; background: none;
          transition: filter .2s; filter: brightness(.75) saturate(.8); }
        .cpanel .mh.sel { filter: none; outline: 2.5px solid #f2b45c; outline-offset: 3px; }
        .cpanel .mh .mw { position: absolute; } .cpanel .mh img { width: 100%; height: 100%; display: block; }
        .cpanel .dir { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 2px solid #c9d1dc; background: #0b0f15; color: #e9edf2;
          font: 800 17px/1 Roboto, Noto, sans-serif; display: grid; place-items: center; padding: 0; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cpanel .dir.sel { background: #f2b45c; border-color: #f2b45c; color: #2a1a05; box-shadow: 0 0 0 5px #f2b45c40; }
        .cpanel .sun { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; pointer-events: none; }
        .cpanel .tgt { text-align: center; font-size: 13px; font-weight: 600; color: #f2b45c; letter-spacing: .02em; }
        .cpanel .big { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .cpanel .big button { position: relative; height: 76px; border-radius: 18px; border: 1px solid #ffffff14; background: #ffffff1c; color: #e9edf2; display: grid; place-items: center; align-content: center; gap: 4px;
          font: 600 12px/1 Roboto, Noto, sans-serif; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cpanel .big button:disabled { opacity: .3; cursor: default; }
        .cpanel.plain { grid-template-columns: 1fr; width: auto; min-width: 280px; } .cpanel .big button ha-icon { --mdc-icon-size: 30px; }
        .cpanel .big button svg { width: 32px; height: 40px; overflow: visible; }
        .cpanel .scn { display: flex; justify-content: center; gap: 10px; border-top: 1px solid #ffffff1a; padding-top: 10px; }
        .cpanel .scn button { position: relative; display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px 0 10px; border-radius: 999px; border: 1px solid #ffffff26;
          background: #ffffff0d; color: #e9edf2; font: 600 13px/1 Roboto, Noto, sans-serif; cursor: pointer; }
        .cpanel .scn button.last { border-color: #9fd3ff; background: #9fd3ff1f; }
        .cpanel .scn svg { width: 24px; height: 24px; }
        .cpanel.side .big button { height: 54px; font-size: 11px; } .cpanel.side .big button svg { width: 22px; height: 28px; } .cpanel.side .big { gap: 6px; } .cpanel.side .scn { padding-top: 6px; } .cpanel.side .tgt { display: none; }
        /* Cameras layer */
        .stage:not(.camopen) .camdim { display: none; } /* dim the house only while one camera is maximised */
        .camdot { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px #000a; pointer-events: none; }
        .camdim { position: absolute; inset: 0; background: #05080cad; pointer-events: none; }
        .camlines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
        .cam { position: absolute; width: 17%; aspect-ratio: 16 / 9; transform: translate(-50%, -50%); border-radius: 10px; overflow: hidden; background: #0b0f15;
          border: 1.5px solid #ffffffcc; box-shadow: 0 4px 14px #000c; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
          z-index: 4; } /* a picture is on top of everything on the plan: the garage doors (1), the charger's label (3) */
        .cam .v, .camfull .v { position: absolute; inset: 0; pointer-events: none; }
        .cam .v > *, .camfull .v > * { width: 100%; height: 100%; display: block; --ha-card-border-radius: 0; --ha-card-border-width: 0; }
        .cam img, .camfull img { width: 100%; height: 100%; object-fit: cover; }
        .cam .n, .camfull .n { position: absolute; left: 6px; bottom: 6px; font: 600 11px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #fff;
          background: #000a; padding: 4px 7px; border-radius: 999px; }
        .cam .off { position: absolute; inset: 0; display: none; place-items: center; align-content: center; gap: 6px; background: repeating-linear-gradient(135deg, #151b24 0 10px, #10151c 10px 20px);
          color: #ff8a80; font: 600 12px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; }
        .cam.unavailable .off { display: grid; }
        .cam.unavailable { border-color: #ff8a8099; cursor: default; }
        .camfull { position: absolute; inset: 4% 3%; border-radius: 14px; overflow: hidden; background: #000; z-index: 11; box-shadow: 0 10px 40px #000; cursor: pointer; }
        .camfull .n { font-size: 14px; left: 12px; bottom: 12px; padding: 6px 10px; }
        .camfull .x { position: absolute; right: 10px; top: 10px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: #000a; color: #fff; font-size: 22px; cursor: pointer; }
        /* Motion layer */
        .mot { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer;
          touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .mot .d { width: 16px; height: 16px; border-radius: 50%; border: 2px solid #ffffffaa; background: #0b0f15cc; box-shadow: 0 1px 4px #000c; position: relative; }
        .mot.occ .d { background: #3fc1c9; border-color: #e6fbfc; }
        .mot.mov .d::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 3px solid #f2b45c; animation: mpulse 1.4s ease-out infinite; }
        @keyframes mpulse { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
        .mot .t { font: 600 10px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #0b0f15cc; padding: 3px 6px; border-radius: 999px; white-space: nowrap; }
        .mot .t:empty { display: none; }
        .mot.unavailable .d { background: #0b0f15cc; border: 2px dashed #ff8a80; }
        .mot.unavailable .t { color: #ff8a80; }
        /* Warnings pinned on the house (rule.place -> manifest.places) */
        .wpin { position: absolute; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; border: 2px solid #fff; background: #ffcf5c; color: #2a1a05;
          display: grid; place-items: center; padding: 0; cursor: pointer; box-shadow: 0 2px 8px #000c; z-index: 4; }
        .wpin.crit { background: #ff6b5c; color: #fff; } .wpin.off { background: #b8c4d2; color: #14202e; }
        .wpin .pcnt { position: absolute; top: -7px; right: -7px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; border-radius: 9px; background: #fff; color: #14202e;
          font: 700 11px/18px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .wpin::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 3px solid currentColor; opacity: 0; animation: wpulse 2s ease-out infinite; }
        .wpin.crit::after { border-color: #ff6b5c; } .wpin:not(.crit)::after { border-color: #ffcf5c; } .wpin.off::after { border-color: #b8c4d2; }
        @keyframes wpulse { from { transform: scale(.8); opacity: .9; } to { transform: scale(1.8); opacity: 0; } }
        .wpin ha-icon { --mdc-icon-size: 20px; display: flex; }
        /* a pin that only shows is a bare symbol on the picture, like a sign on a map: no disc, no rim, no shadow box, no pulse -
           nothing that looks like a button. Offline is always the same grey "disconnected" symbol. Sized like the other markers. */
        .wpin.ind { width: 30px; height: 30px; margin: -15px 0 0 -15px; border: 0; border-radius: 0; background: none; box-shadow: none; color: #ffcf5c;
          cursor: default; pointer-events: none; z-index: 3; }
        .wpin.ind::after { display: none; } .wpin.ind.crit { color: #ff6b5c; background: none; } .wpin.ind.off { color: #d5dce5; background: none; }
        .wpin.ind ha-icon { --mdc-icon-size: 26px; filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 3px #000d); }
        /* the count in the icon's lower right corner, under an "-alert" icon's exclamation mark: by the symbol, not beside it */
        .wpin.ind .pcnt { top: 21px; right: auto; left: 20px; min-width: 0; height: auto; padding: 0; background: none; box-shadow: none; color: inherit;
          font: 700 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-shadow: 0 0 2px #000, 0 0 4px #000; }
        .it.ind { pointer-events: none !important; cursor: default; }
        /* the car's battery painted on its roof (style: roof): a decal in the roof's plane; amber under 40 %, red under 20 %, green while charging */
        .evroof { position: absolute; transform-origin: 0 0; white-space: nowrap; pointer-events: none; font: 700 1em/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          color: #e9edf2; background: #0b0f15b8; padding: .14em .4em .12em; border-radius: .35em; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
        .evroof.lo { color: #ffcf5c; } .evroof.vlo { color: #ff6b5c; } .evroof.chg { color: #4ade80; } .evroof.na { opacity: .5; }
        .warnall { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
        .warnall button { position: static; }
        .sheet { position: absolute; inset: 0; background: #0005; display: flex; align-items: center; justify-content: center; z-index: 10; } /* flex, not grid: Safari takes the box's max-height in % from a grid's content-sized row, so a long window ran past the card */
        .sheet > .box { flex: 0 1 auto; min-height: 0; }
        .sheet .box { background: #131a23c4; border: 1px solid #ffffff2e; box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); border-radius: 16px; padding: 14px; min-width: 260px; max-width: 80%; max-height: 85%; overflow: auto;
          color: #e9edf2; font: 500 13px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); box-shadow: 0 10px 30px #000c; }
        .devl { display: grid; gap: 6px; min-width: min(340px, 80vw); }
        .devl .devh { margin: 10px 4px 0; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; } .devl .devh:first-child { margin-top: 0; }
        .devl .devg summary { cursor: pointer; margin: 10px 4px 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; } .devl .devg { display: grid; gap: 6px; } .devl .devg[open] { display: grid; } .devl .devg > .devr { width: 100%; box-sizing: border-box; margin-top: 6px; }
        .devr.na { cursor: default; } .devr.na.na b { color: #8d99a8 !important; background: none !important; border-color: transparent !important; font-weight: 500; } .devr.na > span { color: #c4ccd6; } .devr.ro { cursor: default; opacity: 1; } .devr.ro:disabled { color: #e9edf2; } .devr.risky b { color: #ffcf5c; border-color: #ffcf5c66 !important; } .devr.act b { color: #e9edf2; background: #ffffff14; border: 1px solid #ffffff22; border-radius: 999px; padding: 4px 10px; font-size: 12px; }
        .devr { display: flex; align-items: center; gap: 10px; font: inherit; color: #e9edf2; background: #ffffff0d; border: 1px solid #ffffff1a; border-radius: 12px; padding: 10px 12px; cursor: pointer; text-align: left; }
        .devr ha-state-icon, .devr ha-icon { --mdc-icon-size: 22px; display: flex; color: #9aa6b5; } .devr svg { width: 20px; height: 20px; color: #9aa6b5; }
        .devr span { flex: 1; } .devr b { font-weight: 600; }
        .sn { display: block; font-size: 11.5px; font-weight: 500; color: #8d99a8; margin-top: 1px; font-variant-numeric: tabular-nums; } .sn:empty { display: none; } .sky .tile > .sn { margin: -4px 0 8px 30px; } .wn .sn { margin-top: 2px; }
        .sheet .box.media { width: min(560px, 92%); max-width: 92%; } .media [hidden] { display: none !important; }
        .media .mx-off { color: #ffcf5c; margin: 0 0 10px; } .media .body.down .mx-src, .media .down .mx-vol { opacity: .45; }
        .media .mx-now { display: grid; grid-template-columns: 72px 1fr auto; gap: 12px; align-items: center; padding: 10px; border-radius: 14px; background: #ffffff0d; margin-bottom: 6px; }
        .media .mx-now .art { width: 72px; height: 72px; border-radius: 10px; background: #ffffff14 center / cover no-repeat; display: grid; place-items: center; color: #e9edf2; --mdc-icon-size: 40px; }
        .media .mx-now .art > svg, .media .mx-now .art > img { width: 40px; height: 40px; object-fit: contain; }
        .media .mx-src button.ic { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding-top: 12px; padding-bottom: 10px; }
        .media .mx-src button.ic > i { display: grid; place-items: center; font-style: normal; --mdc-icon-size: 30px; line-height: 0; }
        .media .mx-src button.ic > i > svg, .media .mx-src button.ic > i > img { width: 30px; height: 30px; object-fit: contain; }
        .media .mx-now .tx { display: grid; gap: 2px; min-width: 0; } .media .mx-now b { font-size: 16px; } .media .mx-now span, .media .mx-now small { color: #9aa6b5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .media .mx-now .tr { display: flex; gap: 4px; } .media .mx-now .tr button, .media .mx-vol button { width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ffffff2a; background: #ffffff12; color: #e9edf2; font-size: 22px; line-height: 1; display: grid; place-items: center; cursor: pointer; padding: 0; }
        .media h4 { margin: 12px 2px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9aa6b5; }
        .media .mx-src { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }
        .media .mx-src button { font: 600 14px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #ffffff12; border: 1px solid #ffffff22; border-radius: 12px; padding: 14px 8px; cursor: pointer; position: relative; overflow: hidden; }
        .media .mx-src button.cur { background: #f2b45c; color: #2a1a05; border-color: #f2b45c; } .media .mx-src button.pend { border-color: #f2b45c; color: #f2b45c; animation: srcpend 1s ease-in-out infinite; } @keyframes srcpend { 50% { background: #f2b45c33; } }
        .media .mx-vol { display: flex; align-items: center; gap: 8px; margin: 16px 0 6px; } .media .mx-vol input { flex: 1; accent-color: #f2b45c; height: 28px; }
        .media .mx-vol .vv { width: 44px; text-align: right; } .media .mx-vol .mute.on { background: #f2b45c; border-color: #f2b45c; color: #2a1a05; }
        .media .mx-row { margin-top: 10px; } .media .mx-row label { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #9aa6b5; }
        .media .mx-row select { font: inherit; color: #e9edf2; background: #ffffff12; border: 1px solid #ffffff2a; border-radius: 10px; padding: 10px; min-width: 200px; }
        .media .mx-pow { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; } /* power first: the first thing you reach for */
        .media .mx-pow button { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #ffffff12; border: 1px solid #ffffff2a; border-radius: 999px; padding: 10px 14px; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; position: relative; overflow: hidden; }
        .media .mx-pow button.on { border-color: #4ade80; } .media .mx-pow .alloff { margin-left: auto; }
        .media ha-icon { --mdc-icon-size: 20px; display: flex; }
        .sheet h3 { margin: 0 0 10px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
        .sheet h3 .evtt { display: inline-flex; align-items: center; } .evtpic { display: inline-flex; margin-right: 10px; } .evtpic .pic { width: 30px; height: 30px; border-radius: 6px; } .evtpic ha-icon { --mdc-icon-size: 26px; display: flex; color: #c3ccd7; }
        .sheet .x { background: none; border: 0; color: #9aa6b5; font-size: 20px; cursor: pointer; }
        .sheet h3 .bk { display: flex; margin: -6px 4px -6px -8px; padding: 6px; border: 0; background: none; color: #c3ccd7; cursor: pointer; } .sheet h3 .bk svg { width: 22px; height: 22px; fill: currentColor; } .sheet h3 .bk + span { margin-right: auto; }
        .sheet .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 6px; }
        .sheet .grid button, .sheet .row button { font: inherit; color: #e9edf2; background: #ffffff12; border: 1px solid #ffffff1f; border-radius: 10px; padding: 10px; cursor: pointer; text-align: left; }
        .sheet .wins { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; align-items: flex-start; } /* the sheet's content is centred: scenes, curtains, roof block */
        .sheet .win { display: grid; justify-items: center; gap: 6px; }
        /* a window, after Apple Home and Material 3 (2025): the whole window is the control (drag anywhere, the nearest edge
           follows), the curtain fill is where it is now, a soft shadow is where it is going. The edge has a slim bar with a gap
           around it (Material 3's handle: thin, high contrast, never covering the value), and the value shows while dragging. */
        .sheet .frame { position: relative; width: 84px; height: 164px; border-radius: 18px; background: linear-gradient(#6f93b3, #45627c); box-shadow: inset 0 0 0 1.5px #c9d1dc; touch-action: none; overflow: hidden; cursor: ns-resize; }
        .sheet .fab { position: absolute; left: 0; right: 0; background: repeating-linear-gradient(#b9c1cb 0 7px, #a5aeb9 7px 8px); transition: top .35s ease, height .35s ease; }
        .sheet .ghost { position: absolute; left: 0; right: 0; background: #0b0f158c; box-shadow: inset 0 0 0 1px #ffffff2e; pointer-events: none; opacity: 0; transition: opacity .2s ease; }
        .sheet .win.moving .ghost, .sheet .win.dragging .ghost { opacity: 1; } .sheet .win.dragging .fab { transition: none; }
        .sheet .h { position: absolute; left: 0; right: 0; height: 0; pointer-events: none; }
        .sheet .h i { position: absolute; left: 50%; top: 0; width: 16px; height: 3px; margin: -1.5px 0 0 -8px; border-radius: 2px; background: #1f2733; box-shadow: 0 0 0 2px #c9d1dc; transition: width .15s ease, margin .15s ease; }
        .sheet .h i svg { display: none; } .sheet .win.dragging .h.on i { width: 24px; margin-left: -12px; }
        .sheet .wpane { cursor: default; } .sheet .wpane .mull { position: absolute; inset: 0; background: linear-gradient(#c9d1dc, #c9d1dc) center / 1.5px 100% no-repeat, linear-gradient(#c9d1dc, #c9d1dc) center / 100% 1.5px no-repeat; }
        .sheet .wpane .sash { position: absolute; inset: 10px 10px 18px; border-radius: 6px; background: #b9c1cbe6; transform: perspective(160px) rotateX(24deg); transform-origin: 50% 100%; opacity: 0; transition: opacity .3s ease; }
        .sheet .wpane.open .sash { opacity: 1; } .sheet .wpane.open .mull { opacity: .35; }
        .sheet .wn { font-size: 11px; color: #9aa6b5; } .sheet .wins.selecting .wn { cursor: pointer; color: #c9d1dc; }
        .sheet .chk { display: none; position: absolute; top: 6px; right: 6px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #ffffffb3; background: #0b0f1566; z-index: 2; cursor: pointer; }
        .sheet .wins.selecting .chk { display: block; } .sheet .win.picked .chk { background: #5cc8ff; border-color: #5cc8ff; }
        .sheet .win.picked .chk::after { content: ''; position: absolute; left: 5px; top: 1px; width: 5px; height: 10px; border: solid #0b0f15; border-width: 0 2px 2px 0; rotate: 45deg; }
        .sheet .win.picked .frame { box-shadow: inset 0 0 0 1px #ffffff33, 0 0 0 2px #5cc8ff; }
        /* while selecting, the room's scenes are out of play (they set every curtain, not the chosen ones) */
        .selmode .favs, .selmode details.more { opacity: .3; pointer-events: none; filter: saturate(.4); transition: opacity .2s ease; }
        .sheet .wsel { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; min-height: 34px; } .sheet .wsel [hidden] { display: none !important; }
        .sheet .wsel small { flex: 1; color: #9aa6b5; font-size: 12px; } .sheet .wsel .go { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          color: #9aa6b5; background: none; border: 0; border-radius: 999px; padding: 8px 10px; cursor: pointer; } .sheet .wsel .go svg { width: 18px; height: 18px; } .sheet .wsel .go:hover { color: #e9edf2; }
        .sheet .wsel .go.on { color: #0b0f15; background: #5cc8ff; padding: 8px 14px; } .sheet .wsel .go.on svg { display: none; }
        .sheet .wsel .pick { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; background: #ffffff12; border: 1px solid #ffffff1c; }
        .sheet .wsel .pick button { font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #9aa6b5; background: none; border: 0; border-radius: 999px; padding: 7px 12px; cursor: pointer; }
.sheet .wsel .pick button.cur { background: #5cc8ff; color: #0b0f15; }
        /* groups side by side on one line (wrapping when there is no room), each framed, with its title and a selector */
        .sheet .wins.grouped { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-items: stretch; }
        .sheet .wgrp { display: grid; align-content: start; gap: 10px; padding: 10px 12px 12px; border-radius: 18px; border: 1px solid #ffffff1f; background: #ffffff08; transition: border-color .2s ease, background .2s ease; }
        .sheet .wgrp.picked { border-color: #5cc8ff99; background: #5cc8ff0f; }
        .sheet .wgh { display: flex; align-items: center; justify-content: space-between; gap: 10px; } .sheet .wgh span { font-size: 12px; font-weight: 600; color: #c9d1dc; }
        .sheet .gpick { position: relative; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #ffffff66; background: none; padding: 0; cursor: pointer; flex: none; }
        .sheet .gpick::before { content: ''; position: absolute; inset: -11px; } /* a bigger area to tap */
        .sheet .gpick.some::after { content: ''; position: absolute; left: 4px; right: 4px; top: 8px; height: 2px; border-radius: 1px; background: #5cc8ff; }
        .sheet .gpick.on { background: #5cc8ff; border-color: #5cc8ff; } .sheet .gpick.on::after { content: ''; position: absolute; left: 6px; top: 2px; width: 5px; height: 10px; border: solid #0b0f15; border-width: 0 2px 2px 0; rotate: 45deg; }
        .sheet .wrow { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; align-items: flex-start; } .compact .sheet .wrow { gap: 10px; }
        .sheet .h b { position: absolute; left: 50%; top: -14px; translate: -50% -100%; padding: 4px 8px; border-radius: 8px; background: #f8fafc; color: #1f2733; font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          white-space: nowrap; box-shadow: 0 2px 8px #0008; opacity: 0; transition: opacity .15s ease; font-variant-numeric: tabular-nums; } .sheet .win.dragging .h.on b { opacity: 1; }
        .sheet .frame { overflow: visible; } .sheet .frame .clip { position: absolute; inset: 0; border-radius: 18px; overflow: hidden; }
        .sheet .row { display: flex; gap: 6px; }
        .sheet .donebtn { position: relative; width: 100%; min-width: 240px; height: 64px; border-radius: 16px; border: 1px solid #ffffff1f; background: #22c55e2e; color: #e9edf2; display: flex; align-items: center; justify-content: center; gap: 10px;
          font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; } .sheet .donebtn.on { background: #ffffff12; } .sheet .donebtn ha-icon { --mdc-icon-size: 26px; }
        /* room sheet: favourite scenes as big icon buttons, the rest folded away */
        .sheet .favs { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 14px; } .sheet .favs button { min-width: 86px; padding: 6px 14px; white-space: nowrap; } .compact .sheet .favs button { min-width: 74px; height: 66px; padding: 6px 10px; }
        .compact .sheet .frame { height: 110px; } .compact .sheet .wins { gap: 10px; } /* low screens: the whole room fits without scrolling */
        .sheet .favs button { position: relative; height: 74px; border-radius: 16px; border: 1px solid #ffffff14; background: #ffffff1c; color: #e9edf2; display: grid; place-items: center; align-content: center; gap: 5px;
          font: 600 12px/1.1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 6px; }
        .sheet .favs button.cur { border-color: #9fd3ff; background: #9fd3ff24; }
        .sheet .favs button svg { width: 26px; height: 32px; overflow: visible; } .sheet .favs ha-icon { --mdc-icon-size: 28px; }
        .sheet details.more { margin-top: 14px; border-top: 1px solid #ffffff1f; padding-top: 10px; }
        .sheet details.more summary { cursor: pointer; color: #9aa6b5; font-size: 12px; list-style: none; text-align: center; } .sheet details.more summary::-webkit-details-marker { display: none; }
        .sheet details.more summary::before { content: '▸ '; } .sheet details.more[open] summary::before { content: '▾ '; } .sheet details.more .grid { margin-top: 8px; }
        .sheet .sub { color: #9aa6b5; font-size: 12px; margin-left: 8px; font-weight: 500; }
        .sheet .room { margin-top: 12px; width: 100%; font: inherit; color: #e9edf2; background: #ffffff12; border: 1px solid #ffffff1f; border-radius: 10px; padding: 10px; cursor: pointer; text-align: left; }
        /* curtain while it travels: the handles stay on the target, a dashed line shows where it is now */
        .sheet .frame .now { position: absolute; left: -3px; right: -3px; height: 0; border-top: 2px dashed #ffffffcc; pointer-events: none; display: none; }
        /* handles and the shadow: where it is going; the fabric: where it is */
        /* roof shade / roof window: own block, opening needs a long press (no accidental taps) */
        .sheet .sky { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
        .sheet .wins + .sky, .sheet .sky.sep { margin-top: 14px; border-top: 1px solid #ffffff1f; padding-top: 12px; }
        .sheet .sky .tile { background: #ffffff0d; border: 1px solid #ffffff1f; border-radius: 12px; padding: 10px 12px; display: grid; gap: 8px; min-width: 200px; flex: 1; }
        .sheet .sky .hd { display: flex; align-items: center; gap: 8px; font-weight: 600; } .sheet .sky .hd svg { width: 22px; height: 22px; flex: none; }
        .sheet .sky .st { color: #9aa6b5; font-size: 12px; font-weight: 500; margin-left: auto; }
        .sheet .sky .row button { flex: 1; text-align: center; position: relative; overflow: hidden; }
        .sheet .sky button.hold .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: #f2b45c66; pointer-events: none; }
        .sheet .sky button.hold.holding .fill { width: 100%; transition: width 1.2s linear; }
        .sheet .sky button.hold small { display: block; font-size: 10px; color: #9aa6b5; font-weight: 500; }
        /* Attention list: only shown when something needs action (low battery, filter, ...) */
        .warn { position: absolute; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; z-index: 5; max-width: min(var(--warn-w, 260px), 45%); }
        .warn button { max-width: 100%; min-width: 0; } .warn button .txt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } /* long texts are cut; the full list shows them whole */
        .warn button, .warnall button { display: inline-flex; align-items: center; gap: 6px; font: 500 13px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #2a1a05;
          background: #ffcf5c; border: 0; border-radius: 999px; padding: 6px 12px 6px 8px; box-shadow: 0 2px 8px #000a; cursor: pointer; text-align: left; }
        .warn button.crit, .warnall button.crit { background: #ff6b5c; color: #fff; }
        .warn button.off, .warnall button.off { background: #b8c4d2; color: #14202e; }
        .warn ha-icon, .warnall ha-icon { --mdc-icon-size: 16px; display: flex; }
        /* Small screens: one badge with the count; tap = list of all warnings */
        /* same size and centre as the folded tab button: its size plus an invisible 6 px ring (the tab bar's padding + border) */
        .warn .wbadge { display: grid; place-items: center; position: relative; width: 58px; height: 58px; margin: 6px; padding: 0; border-radius: 50%; }
        .compact .warn .wbadge { width: 46px; height: 46px; }
        .wbadge ha-icon { --mdc-icon-size: 30px !important; } .compact .wbadge ha-icon { --mdc-icon-size: 24px !important; }
        .wbadge .cnt { z-index: 1; position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box; border-radius: 10px;
          background: #fff; color: #14202e; font: 700 12px/20px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .wbadge.crit::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 3px solid #ff6b5c; animation: wpulse 2s ease-out infinite; pointer-events: none; }
        .sheet .warnall { align-items: stretch; min-width: min(320px, 70vw); }
        .sheet .warnall button { justify-content: flex-start; padding: 10px 14px 10px 10px; font-size: 14px; }
              /* every item belongs to a tab and is only shown while that tab is open */
        .it:not(.vis), .wpin:not(.vis) { display: none !important; }
        .warn.left { align-items: flex-start; }
        .warn .wfold { width: 30px; height: 30px; padding: 0; justify-content: center; background: #0b0f15a6; color: #e9edf2; border: 1px solid #ffffff2e; -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
        .modes.txt button { width: auto; min-width: 58px; padding: 0 16px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
        .modes.txt button .lbl { font: 600 14px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); white-space: nowrap; }
        .compact .modes.txt button { min-width: 46px; padding: 0 12px; } .compact .modes.txt button .lbl { font-size: 12px; }
        .modes[hidden] { display: none; }
        /* the Music link beside the tab bar: the same glass; on a phone a round button with a count, like the warnings */
        .navrow { position: absolute; display: flex; align-items: flex-start; gap: 10px; z-index: 5; max-width: calc(100% - 24px); }
        .navrow .modes { position: relative; z-index: auto; max-width: none; } /* the row limits the width; a share of the row squeezed the house button in a room */
        .mlink { position: relative; display: flex; align-items: center; gap: 12px; height: 70px; padding: 0 14px 0 6px; border-radius: 999px; background: #0b0f15a6; border: 1px solid #ffffff2e; color: #e9edf2;
          -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; touch-action: manipulation; flex: none; }
        .mlink .mi { width: 58px; height: 58px; display: grid; place-items: center; color: #c9d1dc; } .mlink svg { display: block; }
        .mlink .mtx { display: grid; gap: 2px; text-align: left; } .mlink .mtx b { font-size: 18px; font-weight: 500; } .mlink .mtx small { display: flex; align-items: center; gap: 4px; font-size: 16px; color: #b6c0cc; white-space: nowrap; }
        .mlink .mtx small svg { color: #f2b45c; }
        .mlink .mav { display: flex; } .mlink .mav:empty { display: none; }
        .mlink .mav > * { width: 40px; height: 40px; border-radius: 50%; margin-left: -10px; border: 2px solid #1b2026; background: #3a424c; color: #e9edf2; display: grid; place-items: center; font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); object-fit: cover; }
        .mlink .mav > :first-child { margin-left: 0; } .mlink .mch { color: #9aa5b3; }
        .mlink .mcnt { display: none; }
        .roomview .mlink { display: none; }
        .compact .mlink { width: 58px; height: 58px; padding: 0; justify-content: center; border-radius: 50%; }
        .compact .mlink .mi { width: 46px; height: 46px; } .compact .mlink .mi svg { width: 24px; height: 24px; }
        .compact .mlink .mtx, .compact .mlink .mav, .compact .mlink .mch { display: none; }
        .compact .mlink:not(.none) .mcnt { display: block; position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #fff; color: #14202e; font: 700 12px/20px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .compact .navrow .modes:not(.collapsed) ~ .mlink { display: none; } /* the open tab bar needs the room on a phone */
        /* generic entity: icon, icon + state, or only the state */
        .ent { position: absolute; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 5px; min-width: 30px; height: 30px; padding: 0 7px; box-sizing: border-box; border-radius: 999px;
          border: 1.5px solid #ffffff40; background: #0b0f15cc; color: #c9d1dc; cursor: pointer; justify-content: center; box-shadow: 0 1px 4px #000a; transform-origin: 0 0;
          font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
        .ent.d-icon { width: 30px; padding: 0; border-radius: 50%; }
        /* bins by the road: the bins of the next collection; dim until the day before, then yellow, red from red_from; a check when out */
        .waste { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 4px 6px 3px; translate: -50% -50%; border-radius: 12px; border: 1.5px solid #ffffff40; text-align: center;
          background: #0b0f15b8; color: #e9edf2; font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); box-shadow: 0 2px 8px #0008; }
        .waste { --bs: clamp(26px, 2.3cqw, 40px); } .compact .waste { --bs: 18px; padding: 3px 4px 2px; border-radius: 9px; } /* bin pictures hold several small drawings; they need room on a tablet */
        .waste .icons { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 5px; max-width: calc(var(--bs) * 2 + 5px); } /* at most two bins side by side */
        .waste .days { font-size: clamp(12px, 1cqw, 17px); font-weight: 600; line-height: 1.1; white-space: nowrap; text-shadow: 0 1px 2px #000a; } .compact .waste .days { font-size: 10px; }
        .waste .bin { width: var(--bs); height: var(--bs); } .sheet .bins .bin { width: 26px; height: 26px; }
        .waste .bin, .sheet .bins .bin { position: relative; display: grid; place-items: center; }
        .waste .bin img, .sheet .bins .bin img { position: static; inset: auto; } /* not the full-size picture layers */
        .waste .bin ha-state-icon, .waste .bin ha-icon { --mdc-icon-size: calc(var(--bs) - 2px); display: flex; } .waste .bin img { width: calc(var(--bs) - 2px); height: calc(var(--bs) - 2px); object-fit: contain; }
        .waste .bin.out::after { content: '✓'; position: absolute; right: -3px; bottom: -3px; width: 13px; height: 13px; border-radius: 50%; background: #22c55e; color: #fff; font: 700 9px/13px system-ui; text-align: center; }
        .waste.later { opacity: .55; } .waste.soon { border-color: #ffcf5c; background: #3a2e0ccc; } .waste.now { border-color: #ff6b5c; background: #4a1610d9; animation: wnow 1.6s ease-in-out infinite; }
        .waste.done { border-color: #22c55e; } @keyframes wnow { 50% { box-shadow: 0 0 0 6px #ff6b5c55; } }
        .sheet .bins { display: grid; gap: 8px; min-width: min(360px, 78vw); }
        .sheet .bins .row2 { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; }
        .sheet .bins .row2 .bin { width: 34px; height: 34px; display: grid; place-items: center; } .sheet .bins .row2 ha-state-icon { --mdc-icon-size: 28px; } .sheet .bins .row2 img { width: 30px; height: 30px; }
        .sheet .bins .nm { flex: 1; display: grid; gap: 2px; } .sheet .bins .nm small { color: #9aa6b5; font-weight: 500; }
        .sheet .bins .row2.next .nm small { color: #ffcf5c; } .sheet .bins button.tg { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 10px; padding: 10px 12px; cursor: pointer; min-width: 112px; position: relative; }
        .sheet .bins button.tg.on { background: #22c55e33; border-color: #22c55e; }
        .notap { cursor: default; }
        .pic { display: block; position: static; inset: auto; object-fit: contain; border-radius: 3px; } .pic.tint { background: currentColor; border-radius: 0; aspect-ratio: 1; -webkit-mask-position: center; mask-position: center; -webkit-mask-size: contain; mask-size: contain; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; } .picent { display: inline-flex; } .picent ha-icon { display: flex; }
        .ent .pic, .tmp .pic, .ico .pic { width: 18px; height: 18px; } .ico .pic { width: 20px; height: 20px; border-radius: 50%; } .rpanel .ri .pic { width: 24px; height: 24px; }
        .ent svg { width: 16px; height: 16px; } .ent ha-icon, .ent ha-state-icon { --mdc-icon-size: 17px; display: flex; color: inherit; }
        .ent.on { background: #f2b45c; color: #2a1a05; border-color: #1a1206; }
        .ent.unavailable { opacity: .4; } .ent.quietok { display: none !important; }
        /* a marker whose device has a warning: yellow, red when it is critical (the same rules as the warnings list) */
        :is(.ent, .ico, .tmp).wy { border-color: #ffcf5c; color: #ffcf5c; background: #3a2e0ccc; } :is(.ent, .ico, .tmp).wr { border-color: #ff6b5c; color: #ffb4a8; background: #4a1610d9; animation: wnow 1.6s ease-in-out infinite; }
        .tmp.wy .ai ha-icon { color: #ffcf5c; } .tmp.wr .ai ha-icon { color: #ff8a7a; } :is(.ent, .ico, .tmp):is(.wy, .wr) { opacity: 1; }
        @media (prefers-reduced-motion: reduce) { :is(.ent, .ico, .tmp).wr { animation: none; } }
        .mot.wy .d { border-color: #ffcf5c; } .mot.wr .d { border-color: #ff6b5c; }
        .mot:is(.wy, .wr) .d::before { content: ''; position: absolute; top: -6px; right: -6px; width: 9px; height: 9px; border-radius: 50%; background: #ffcf5c; box-shadow: 0 0 0 1.5px #0b0f15; } .mot.wr .d::before { background: #ff6b5c; }
        .cov.wy:not(.hl) { background: #ffcf5c1f; outline: 2px solid #ffcf5c; outline-offset: 1px; } .cov.wr:not(.hl) { background: #ff6b5c26; outline: 2px solid #ff6b5c; outline-offset: 1px; }
        .rpanel .rwarn:empty { display: none; } .rpanel .rwarn { flex: none; max-height: 45%; overflow: auto; padding: 0 14px 6px; border-bottom: 1px solid #ffffff14; } .rpanel .rwarn .warnall { align-items: stretch; } .rpanel .rwarn .warnall button { justify-content: flex-start; padding: 10px 12px; font-size: 14px; }
        .rpanel .rwarn .warnall .txt { white-space: normal; text-align: left; }
        /* the charger: its status light as a ring, the meaning in a label up on the wall */
        .evc { z-index: 3; } /* above the garage doors: its label may lie over them, and a tap on it is the charger's, not the door's */ .evc { --c: #9aa6b5; border: 2.5px solid var(--c); color: var(--c); background: #0b0f15e0; }
        .evc::before { content: ''; position: absolute; inset: -6px; border-radius: 50%; border: 2.5px solid transparent; pointer-events: none; }
        .evc.s-chg { --c: #5cc8ff; border-color: #5cc8ff40; } .evc.s-chg::before { border-top-color: #5cc8ff; border-right-color: #5cc8ff; animation: evspin 1.1s linear infinite; }
        .evc.s-wait { --c: #ffcf5c; } .evc.s-done { --c: #4ade80; } .evc.s-err { --c: #ff6b5c; } .evc.s-err::before { border-color: #ff6b5c66; animation: evpulse 1.4s ease-in-out infinite; } .evc.s-off { opacity: .45; border-style: dashed; }
        @keyframes evspin { to { transform: rotate(360deg); } } @keyframes evpulse { 50% { transform: scale(1.18); opacity: 0; } }
        .evlab { position: absolute; display: flex; align-items: center; gap: 5px; padding: 5px 9px 5px 8px; border-radius: 9px; white-space: nowrap; background: #0b0f15e6; border: 1px solid #ffffff2a;
          box-shadow: 0 2px 6px #0009; color: #e9edf2; font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); pointer-events: none; }
        .evlab i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: none; } .evlab small { color: #9aa6b5; font-weight: 500; } .evlab small[hidden] { display: none; }
        .evlab::after { content: ''; position: absolute; background: #ffffff59; }
        .evlab.up { bottom: calc(100% + 22px); left: 50%; translate: -50% 0; } .evlab.up::after { top: 100%; left: 50%; width: 1px; height: 23px; }
        .evlab.down, .evlab.was-up { top: calc(100% + 22px); left: 50%; translate: -50% 0; } .evlab.down::after, .evlab.was-up::after { bottom: 100%; left: 50%; width: 1px; height: 23px; }
        .evlab.right { left: calc(100% + 22px); top: 50%; translate: 0 -50%; } .evlab.right::after { right: 100%; top: 50%; height: 1px; width: 23px; }
        .evlab.left { right: calc(100% + 22px); top: 50%; translate: 0 -50%; } .evlab.left::after { left: 100%; top: 50%; height: 1px; width: 23px; }
        .evlab.spark i, .evlab.spark b, .evlab.spark small { display: none; } .evlab.spark { padding: 6px 8px; }
        .evspk { position: relative; flex: none; padding-bottom: 13px; } .evwin { position: absolute; bottom: 0; width: 30px; text-align: center; font: 600 10px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #4ade80; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .evspark { display: block; flex: none; } .evspark rect { fill: #9aa6b58c; } .evspark rect.f { fill: #9aa6b54d; } .evspark rect.w { fill: #4ade80; } .evspark rect.n { fill: #e9edf2; }
        .evc.quiet { display: none !important; }
        .evc.nolab .evlab { display: none; }
        .compact .evlab { font-size: 10px; padding: 3px 6px; } .compact .evlab small { display: none; }
        .ent .st { white-space: nowrap; color: inherit; }
        /* soft glow for lights without a rendered layer (flat floor plans) */
        .glow { position: absolute; width: var(--gs, 16%); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; pointer-events: none; mix-blend-mode: screen; opacity: 0; transition: opacity .45s ease;
          background: radial-gradient(circle, rgba(var(--gc, 255,196,128), .95) 0%, rgba(var(--gc, 255,196,128), .45) 30%, rgba(var(--gc, 255,196,128), 0) 70%); }
      </style>
      <ha-card class="${cfg.ui.fit ? 'fit' : ''}">
        <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs id="defs"></defs></svg>
        <div class="stage" id="stage"><div class="world" id="world">
          <img id="night" src="${this._img(nightImg)}" alt="">
          <img id="dayimg" class="day" src="${this._img(m.day)}" alt="" style="opacity:0">
        </div></div>
        <div class="ui" id="ui"></div>
      </ha-card>`;
    const stage = root.getElementById('stage'), world = root.getElementById('world'), defs = root.getElementById('defs');
    this._stage = stage; this._world = world; this._ui = root.getElementById('ui');
    this._dayimg = root.getElementById('dayimg'); root.getElementById('night').style.filter = nightFilter;
    this._card = root.querySelector('ha-card');
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    this._bg = m.background?.night && m.background?.day ? { night: hex(m.background.night), day: hex(m.background.day) } : { night: [17, 20, 26], day: [70, 76, 84] };
    this._els = []; // every element that belongs to a tab: [{ tab, el }]
    const own = (tab, el) => { el.classList.add('it'); this._els.push({ tab, el }); return el; };
    // 1. light: rendered layers from the manifest (always on, whatever the tab)
    const items = cfg.tabs.flatMap((t) => t.items);
    this._glows = m.lights.map((l, i) => {
      const parts = [].concat(l.image).map((image, j) => {
        const img = document.createElement('img'); img.className = 'layer'; img.src = this._img(this._layerAt(img, image, [m.width, m.height])); img.alt = ''; img.decoding = 'async';
        if (l.neutral) defs.insertAdjacentHTML('beforeend', `<filter id="t${i}_${j}" color-interpolation-filters="sRGB"><feColorMatrix id="cm${i}_${j}" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter>`);
        world.appendChild(img);
        return { img, fid: l.neutral ? `t${i}_${j}` : null, cm: l.neutral ? root.getElementById(`cm${i}_${j}`) : null };
      });
      return { l, parts };
    });
    // ...and a soft glow for lights placed on the plan that have no rendered layer (flat floor plans)
    const rendered = new Set(m.lights.map((l) => l.entity)), glowDone = new Set();
    this._softGlows = items.filter((it) => it.type === 'light' && it.glow !== false && !rendered.has(it.entity) && !glowDone.has(it.entity) && glowDone.add(it.entity)).map((it) => {
      const g = document.createElement('div'); g.className = 'glow'; g.style.left = it.at[0] * 100 + '%'; g.style.top = it.at[1] * 100 + '%';
      if (it.glow_size) g.style.setProperty('--gs', it.glow_size + '%'); world.appendChild(g); return { it, g };
    });
    this._buildRooms(nightFilter); this._preloadRooms(); // under the markers
    // 2. tab items
    this._lights = []; this._climates = []; this._coverEls = []; this._roomItems = []; this._motEls = []; this._camTiles = []; this._ents = []; this._wastes = []; this._apps = []; this._evs = []; this._pinTabs = new Set();
    const dim = document.createElement('div'); dim.className = 'camdim'; stage.appendChild(dim);
    for (const t of cfg.tabs) for (const it of t.items) {
      if (it.type === 'warning_pins') { this._pinTabs.add(t.id); continue; }
      const fn = { light: '_buildLight', climate: '_buildClimate', cover: '_buildCover', motion: '_buildMot', camera: '_buildCam', entity: '_buildEntity', waste: '_buildWaste', appliance: '_buildApp', ev: '_buildEv' }[it.type];
      // indicators: true (the overview) - its markers only show; a tap goes through to the room under them. The bins stay
      // tappable: marking them out is something to do
      if (fn) this[fn](it, (el) => { el._hv = it; if (t.indicators && it.type !== 'waste') el.classList.add('ind'); return own(t.id, el); });
    }
    for (const r of cfg.rooms) for (const it of r.items) { // a room's own items: only in its picture
      const fn = { light: '_buildLight', climate: '_buildClimate', cover: '_buildCover', motion: '_buildMot', entity: '_buildEntity', appliance: '_buildApp', ev: '_buildEv' }[it.type];
      if (fn) this[fn](it, (el) => { el._hv = it; el._roomItem = r.id; return own('room:' + r.id, el); });
    }
    this._coverList = items.filter((it) => it.type === 'cover');
    for (const t of cfg.tabs) for (const it of t.items) if (it.type === 'cover_room') this._buildRoomChip(it, (el) => own(t.id, el));
    this._setupCrop();
    // 3. card-level UI: tabs, warnings, controls
    this._warn = document.createElement('div'); this._warn.className = 'warn';
    this._buildTabs();
    this._buildMusicLink();
    this._place(this._warn, cfg.ui.warnings.position);
    this._warn.classList.toggle('left', cfg.ui.warnings.position.endsWith('left'));
    { const w = cfg.ui.warnings.width; this._warn.style.setProperty('--warn-w', typeof w === 'number' ? `${w}px` : String(w)); }
    this._ui.append(this._nav || this._modes, this._warn);
    this._buildControls();
    clearInterval(this._motTimer); this._motTimer = setInterval(() => this._tabHas('motion') && this._renderMotion(), 30000);
    this._card.addEventListener('pointerdown', () => this._armIdle());
    // press feedback for anything tappable
    this._card.addEventListener('pointerdown', (e) => { this._pdown = { x: e.clientX, y: e.clientY, t: Date.now() }; const el = e.composedPath().find((n) => n.matches?.('button, .croom, .tmp, .cam, .ent')); if (el) { this._pressed = el; el.classList.add('press'); } }, true);
    const unpress = () => { this._pressed?.classList.remove('press'); this._pressed = null; };
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this._card.addEventListener(ev, unpress, true);
    // while a finger is down HA's updates wait; they are drawn once it lifts, after its tap has been handled
    this._card.addEventListener('pointerdown', () => { this._down = true; }, true);
    const lift = this._lift ||= () => setTimeout(() => { this._down = false; const o = this._held; this._held = null; if (o && this._hass) this._update(o === true ? null : o, this._hass); }, 60);
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, lift, true); // also when it lifts off the card
    this._ro?.disconnect(); this._ro = new ResizeObserver(() => this._layout()); this._ro.observe(this._card);
    // fit: the card is exactly as tall as what is left of the screen below HA's header (also with tabs, notches and the iPhone toolbar), so the page never scrolls
    this._onVp = () => this._fitHeight(); window.addEventListener('resize', this._onVp); window.visualViewport?.addEventListener('resize', this._onVp);
    requestAnimationFrame(() => this._fitHeight()); setTimeout(() => this._fitHeight(), 400);
    // touch: a tap that opens an overlay must not let the trailing synthetic click hit the overlay (it closed it at once)
    this._card.addEventListener('click', (e) => { const g = this._ghost;
      if (g && Date.now() - g.t < 450 && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 30) { this._ghost = null; e.stopPropagation(); e.preventDefault(); } }, true);
    if (cfg.ui.debug_taps && !this._tapLog) import(new URL(`./diag.js?v=${CARD_VERSION}`, import.meta.url).href).then((m) => { this._tapLog = new m.TapLog(this); }); // why a tap did or did not take
    if (cfg.ui.show_position) this._posTool();
    this._setMode(cfg.tabs[0].id);
  }
  // ui.show_position: true - for writing the YAML: while Pick is on, a tap on the house shows the at: of that spot (and, in a room
  // with its own picture, its room_at:), or a marker's own; the tap does nothing else then
  _posTool() {
    const box = document.createElement('div'); box.className = 'postool';
    box.innerHTML = `<button type="button" class="ppick" aria-pressed="false">Pick a position</button><input class="pv" readonly placeholder="Tap the house" aria-label="Position"><button type="button" class="pcopy" disabled>Copy</button>`;
    const pin = document.createElement('div'); pin.className = 'pospin'; pin.hidden = true; this._ui.append(box, pin);
    const pick = box.querySelector('.ppick'), pv = box.querySelector('.pv'), copy = box.querySelector('.pcopy'); let on = false;
    pick.addEventListener('click', () => { on = !on; pick.setAttribute('aria-pressed', on); pick.textContent = on ? 'Picking - tap the house' : 'Pick a position'; if (!on) pin.hidden = true; });
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(pv.value); this._ok(copy); } catch { pv.focus(); pv.select(); } }); // no clipboard over plain http: selected to copy by hand
    const f = (v) => Math.round(v * 1000) / 1000, xy = (a) => `[${f(a[0])}, ${f(a[1])}]`;
    const show = (e) => {
      const cr = this._card.getBoundingClientRect(), wr = this._world.getBoundingClientRect(), u = (e.clientX - wr.left) / wr.width, v = (e.clientY - wr.top) / wr.height;
      const mk = e.composedPath().find((n) => n?._hv), r = this._roomOpen, own = r?.pack?.room;
      let t;
      if (mk) { const it = mk._hv; t = `${it.entity || it.name || it.type}: at: ${xy(it.at)}${it.room_at ? `, room_at: ${xy(it.room_at)}` : ''}`; }
      else if (own) { const at = this._roomToPlan(r, [u, v], 1); t = `at: ${xy(at)}, room_at: ${xy([u, v])}`; } // at: for a marker 1 m up, as markers are placed
      else t = `at: ${xy([u, v])}`;
      pv.value = t; copy.disabled = false; pin.hidden = false; pin.style.left = `${e.clientX - cr.left}px`; pin.style.top = `${e.clientY - cr.top}px`;
    };
    for (const ty of ['pointerdown', 'pointerup', 'click']) this._card.addEventListener(ty, (e) => {
      if (!on || !e.composedPath().includes(this._stage)) return;
      e.stopPropagation(); e.preventDefault(); if (ty === 'pointerup') show(e);
    }, true);
  }
  // a spot in the room's own picture back to the plan, at height z: the room's projection at that height, turned round
  _roomToPlan(r, [u, v], z) {
    const R = r.pack.room, row = (i) => [R[i][0], R[i][1], R[i][2] * z + R[i][3]], [p0, p1, p2] = [row(0), row(1), row(2)];
    const a1 = p0[0] - u * p2[0], b1 = p0[1] - u * p2[1], c1 = u * p2[2] - p0[2], a2 = p1[0] - v * p2[0], b2 = p1[1] - v * p2[1], c2 = v * p2[2] - p1[2], det = a1 * b2 - b1 * a2;
    const x = (c1 * b2 - b1 * c2) / det, y = (a1 * c2 - c1 * a2) / det, [[a, b, c, d], [e, f, g, h]] = r.pack.plan;
    return [a * x + b * y + c * z + d, e * x + f * y + g * z + h];
  }
  // pin a card-level element to one of the six positions
  _fitHeight() {
    if (!this._card || !this._config.ui.fit || this._config.ui.height) return;
    (this._sf ||= new FIT.ScreenFit(this._card, 240)).fit();
  }
  _place(el, pos) {
    const [v, h] = pos.includes('-') ? pos.split('-') : [pos, 'center'], st = el.style;
    st.top = st.bottom = st.left = st.right = st.translate = '';
    st[v] = '12px'; if (h === 'center') { st.left = '50%'; st.translate = '-50% 0'; } else st[h] = '12px';
  }
  _tabHas(type, tab = this._mode) { return this._config.tabs.find((t) => t.id === tab)?.items.some((it) => it.type === type); }

  // ---------- tabs bar ----------
  _buildTabs() {
    const u = this._config.ui.tabs, modes = document.createElement('div');
    modes.className = 'modes' + (u.display !== 'icon' ? ' txt' : '');
    this._place(modes, u.position);
    this._modeBtns = this._config.tabs.map((t) => {
      const mb = document.createElement('button'); mb.type = 'button'; mb.setAttribute('aria-label', t.name); mb.title = t.name;
      if (u.display !== 'text' && t.icon && customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', t.icon); mb.appendChild(i); }
      if (u.display !== 'icon' || !t.icon || !customElements.get('ha-icon')) { const s = document.createElement('span'); s.className = 'lbl'; s.textContent = t.name; mb.appendChild(s); }
      if (t.id === (this._config.ui.idle.tab || this._config.tabs[0].id)) mb.classList.add('home');
      mb.addEventListener('pointerup', (e) => { e.preventDefault(); this._ghost = { t: Date.now(), x: e.clientX, y: e.clientY }; this._pickMode(t.id); });
      mb.addEventListener('click', () => this._pickMode(t.id)); // keyboard
      modes.appendChild(mb); return [t.id, mb];
    });
    if (this._modeBtns.length < 2) modes.hidden = true;
    this._modes = modes;
  }
  // the Music link beside the tab bar: what plays and who; a tap opens the Music page (music.path, its own sub-view)
  _buildMusicLink() {
    const mu = this._config.music; if (!mu?.path || !this._mu) return;
    const nav = document.createElement('div'); nav.className = 'navrow'; this._place(nav, this._config.ui.tabs.position);
    const st = this._modes.style; st.top = st.bottom = st.left = st.right = st.translate = ''; // the tab bar sits in the row now
    const a = document.createElement('button'); a.type = 'button'; a.className = 'mlink';
    a.innerHTML = `<span class="mi">${this._mu.icon('music', 30)}</span><span class="mtx"><b>Music</b><small></small></span><span class="mav"></span><span class="mch">${this._mu.icon('chevron', 24)}</span><span class="mcnt"></span>`;
    a.addEventListener('click', () => { history.pushState(null, '', this._mu.musicPath(mu.path)); window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } })); });
    nav.append(this._modes, a); this._nav = nav; this._mlink = a; this._muMem = {};
  }
  _renderMusicLink() {
    const a = this._mlink; if (!a || !this._hass) return;
    const M = this._mu, md = M.musicModel(this._hass, this._config.music, this._muMem), n = md.count, ppl = md.avatars;
    const key = JSON.stringify([n, ppl.map((p) => [p.name, p.pic])]); if (key === a._k) return; a._k = key;
    a.querySelector('small').innerHTML = n ? `${M.icon('eq', 16)}${n} playing` : 'Nothing playing';
    a.querySelector('.mav').innerHTML = ppl.slice(0, 3).map((p) => (p.pic ? `<img src="${M.esc(p.pic)}" alt="">` : `<span>${M.esc(p.ini)}</span>`)).join('');
    a.querySelector('.mcnt').textContent = n || ''; a.classList.toggle('none', !n);
    const names = ppl.map((p) => p.name), who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
    a.setAttribute('aria-label', `Music, ${n ? `${n} playing` : 'nothing playing'}${who ? `: ${who}` : ''}. Opens the Music page`); a.title = 'Music';
  }
  // tapping the active tab folds the bar to just that tab (or opens it again); picking another tab folds it on small screens
  _pickMode(k) {
    if (this._roomOpen) { if (k !== this._mode) { this._closeRoom(); this._setMode(k); } else this._leaveRoom(); return; } // the tab's own button leads back to the plan on it
    if (k === this._mode) { this._modes.classList.toggle('collapsed'); this._userFold = this._modes.classList.contains('collapsed'); return; }
    this._setMode(k);
    if (this._compact && this._config.ui.tabs.collapse !== 'open') this._modes.classList.add('collapsed');
  }
  _layout() {
    const r = this._card.getBoundingClientRect(), u = this._config.ui;
    const compact = r.width < 760 || r.height < 520;
    this._card.classList.toggle('narrow', r.width < 600); // a phone held upright: windows take the card's whole height
    if (compact !== this._compact) {
      this._compact = compact; this._card.classList.toggle('compact', compact);
      const fold = u.tabs.collapse === 'closed' || (u.tabs.collapse === 'auto' && compact);
      this._modes.classList.toggle('collapsed', this._userFold ?? fold);
      this._warnKey = undefined; this._wt = 0; this._renderWarnings();
      for (const e of this._world?.querySelectorAll('*') || []) if (e._hvAt && !e._plan) this._at(e, ...e._hvAt); // in a room: placed in the room
    }
    let cw = r.width, ch = r.height;
    if (this._roomOpen) {
      const side = !compact || r.width > r.height, pw = Math.round(Math.min(380, r.width * 0.36)), ph = Math.round(r.height * 0.42);
      // safe zone: when a marker would sit under the home button (or the warnings), the room's picture moves down just enough
      const sk = `${Math.round(r.width)}x${Math.round(r.height)}:${this._roomOpen.id}`; if (sk !== this._safeKey) { this._safeKey = sk; this._safeTop = 0; }
      const top = this._safeTop || 0; ch -= top;
      this._card.classList.toggle('rbottom', !side);
      if (!this._rpanel) this._card.style.padding = `${top}px 0 0 0`; // the panel is hidden: the whole screen for the picture
      else { this._card.style.padding = side ? `${top}px ${pw}px 0 0` : `${top}px 0 ${ph}px 0`; this._card.style.setProperty('--rpw', side ? pw + 'px' : '100%'); this._card.style.setProperty('--rph', side ? '100%' : ph + 'px'); if (side) cw -= pw; else ch -= ph; }
    }
    else if (this._uiPad || this._uiPadOn) { // an action panel or the heating history: the house moves aside, so nothing it picks out is under it
      const p = this._uiPad; this._uiPadOn = !!p; this._card.classList.toggle('padded', !!p);
      this._card.style.padding = p ? `0 0 ${p.bottom}px ${p.left}px` : '';
      if (p) { cw -= p.left; ch -= p.bottom; }
    }
    this._applyCrop(cw, ch); this._fitCamFull?.(); if (this._cpanel && !this._cpanel.heat) requestAnimationFrame(() => this._panFor());
    // markers follow the size of the house on screen; in a room (a much smaller area shown much larger) they go by its area on screen
    // its size without transforms: a room opens with the stage scaled down to its floor on the plan, and measured then, the markers came out too small
    // in a room, one size for as long as it stays open at this screen size: moving the picture down clear of the bars (more
    // markers with All can need that) makes it a little smaller, and the markers would change size with it
    const sr = { width: this._stage.offsetWidth, height: this._stage.offsetHeight }, kRoom = () => Math.max(compact ? 0.8 : 1.15, Math.min(1.5, Math.sqrt(sr.width * sr.height) / 700));
    const kKey = this._roomOpen ? this._safeKey : null; if (kKey && (!this._kRoom || this._kRoom.key !== kKey || !(this._safeTop > 0))) this._kRoom = { key: kKey, k: kRoom() };
    const k = this._roomOpen ? this._kRoom.k : Math.max(0.55, Math.min(1, sr.width / 1350));
    this._stage.style.setProperty('--k', k.toFixed(3));
    if (this._roomOpen) requestAnimationFrame(() => this._safeZone()); else this._declutter(); // out of a room: every marker back on its own place
  }
  // a phone: markers placed close together would cover each other at this size; push the ones that touch apart, just enough
  // (their places in the configuration stay as they are - only the drawing moves, and only on a small screen)
  _declutter() {
    const els = [...this._world.querySelectorAll('.it.vis')];
    for (const e of els) e.style.translate = '';
    if (!this._compact || !this._roomOpen) return;
    const box = els.map((e) => { const b = e.getBoundingClientRect(); return { e, x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width / 2 + 2, h: b.height / 2 + 2, dx: 0, dy: 0, big: e.classList.contains('tmp') } }).filter((b) => b.w > 3);
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {
        const a = box[i], b = box[j], ax = a.x + a.dx, ay = a.y + a.dy, bx = b.x + b.dx, by = b.y + b.dy;
        const ox = a.w + b.w - Math.abs(ax - bx), oy = a.h + b.h - Math.abs(ay - by); if (ox <= 0 || oy <= 0) continue;
        moved = true; const wa = a.big && !b.big ? 1 : b.big && !a.big ? 0 : 0.5; // an icon on a wall or a lamp stays exactly where it is put: the temperature tile (a label) gives way
        const row = Math.abs(ay - by) < Math.min(a.h, b.h) * 0.8; // side by side (a row on a desk): apart sideways, never up or down
        if (row || ox < oy) { const s = ax < bx || (ax === bx && i < j) ? -1 : 1; a.dx += s * ox * wa; b.dx -= s * ox * (1 - wa); }
        else { const s = ay < by || (ay === by && i < j) ? -1 : 1; a.dy += s * oy * wa; b.dy -= s * oy * (1 - wa); }
      }
      if (!moved) break;
    }
    for (const b of box) if (b.dx || b.dy) b.e.style.translate = `${b.dx.toFixed(1)}px ${b.dy.toFixed(1)}px`;
  }
  _safeZone() {
    if (!this._roomOpen || (this._safeTop || 0) > 240) return;
    // mid-animation the room is still small on its floor of the plan: measured then, the markers seem clear of the bars. Once it is in place
    if (this._stage.style.transform) { clearTimeout(this._szT); this._szT = setTimeout(() => this._safeZone(), 120); return; }
    const zones = [this._nav || this._modes, this._warn, this._card.classList.contains('rbottom') ? null : this._rshow].map((e) => e?.getBoundingClientRect()).filter((b) => b && b.width && b.height), m = 12;
    let need = 0;
    for (const el of this._world.querySelectorAll('.it.vis')) {
      const b = el.getBoundingClientRect(); if (!b.width) continue;
      for (const z of zones) if (b.left < z.right + m && b.right > z.left - m && b.top < z.bottom + m && b.bottom > z.top - m) need = Math.max(need, z.bottom + m - b.top);
    }
    if (need > 0.5) { this._safeTop = (this._safeTop || 0) + Math.ceil(need); this._layout(); return; }
    this._declutter(); this._labFlip();
  }
  // a label that would be cut off at the top of the picture goes below its marker instead. Measured again once the room
  // has grown into place (mid-animation the picture is still small, so nothing looks cut off) and when a label changes.
  _labFlip() {
    if (!this._roomOpen || this._stage.style.transform) return;
    const st = this._stage.getBoundingClientRect();
    for (const lab of this._world.querySelectorAll('.it.vis .evlab.up, .it.vis .evlab.was-up')) {
      lab.classList.replace('was-up', 'up'); const b = lab.getBoundingClientRect();
      if (b.height && b.top < st.top) lab.classList.replace('up', 'was-up');
    }
  }
  // Adaptive crop: the part of the picture shown follows the screen's shape.
  //   min = everything placed on the plan (+ margin) and background.crop.min (the house outline) - never cut;  max = the whole picture (or background.crop.max).
  //   The smallest crop with the screen's shape that holds min is used, so the house is as large as possible; bars only when max runs out.
  _setupCrop() {
    const m = this._m, c = this._config.background.crop || {}, items = this._config.tabs.flatMap((t) => t.items);
    const max = c.max || [0, 0, 1, 1], mg = c.margin ?? 0.03; // spare room on the screen shows more of the picture rather than bars
    // camera tiles count with their whole box (centred on tile.at, width in % of the picture), not just the centre
    const tile = (it) => { if (it.type !== 'camera') return []; const at = it.tile?.at || it.at, tw = (it.tile?.width ?? 17) / 100, th = tw * m.width / (this._camAspect(it) * m.height);
      return [[at[0] - tw / 2, at[1] - th / 2], [at[0] + tw / 2, at[1] + th / 2]]; };
    const pts = items.flatMap((it) => [this._compact && it.phone_at || it.at, it.tile?.at, ...tile(it)]).concat(this._config.warnings.rules.map((w) => w.at)).filter(Array.isArray);
    // everything placed (+ margin), joined with crop.min (e.g. the outline of the house itself)
    const boxes = (pts.length ? [[Math.min(...pts.map((p) => p[0])) - mg, Math.min(...pts.map((p) => p[1])) - mg, Math.max(...pts.map((p) => p[0])) + mg, Math.max(...pts.map((p) => p[1])) + mg]] : []).concat(c.min ? [c.min] : []);
    let min = boxes.length ? [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[i]))) : max;
    min = [Math.max(min[0], max[0]), Math.max(min[1], max[1]), Math.min(min[2], max[2]), Math.min(min[3], max[3])];
    this._crop = { min, max }; this._applyCrop(0, 0);
  }
  _applyCrop(cw, ch) {
    const { min, max } = this._crop, W = (this._view || this._m).width, H = (this._view || this._m).height;
    let x0 = max[0], y0 = max[1], w = max[2] - max[0], h = max[3] - max[1];
    if (cw > 0 && ch > 0 && this._config.ui.fit && this._config.background.crop?.adaptive !== false) {
      const A = cw / ch, mw = (min[2] - min[0]) * W, mh = (min[3] - min[1]) * H;
      let pw = mw / mh < A ? mh * A : mw, ph = mw / mh < A ? mh : mw / A;
      pw = Math.min(pw, (max[2] - max[0]) * W); ph = Math.min(ph, (max[3] - max[1]) * H);
      w = pw / W; h = ph / H;
      const cx = (min[0] + min[2]) / 2, cy = (min[1] + min[3]) / 2;
      x0 = Math.min(Math.max(cx - w / 2, max[0]), max[2] - w); y0 = Math.min(Math.max(cy - h / 2, max[1]), max[3] - h);
    }
    const key = [x0, y0, w, h].map((v) => v.toFixed(4)).join();
    if (key === this._cropKey) return; this._cropKey = key;
    this._stage.style.setProperty('--aw', Math.round(W * w)); this._stage.style.setProperty('--ah', Math.round(H * h));
    const st = this._world.style; st.left = -x0 / w * 100 + '%'; st.top = -y0 / h * 100 + '%'; st.width = 100 / w + '%'; st.height = 100 / h + '%';
  }
  _setMode(k) {
    const prev = this._mode; this._mode = k;
    if (k !== prev) { if (this._tabHas('camera', k)) this._startCams(); else if (prev && this._tabHas('camera', prev)) this._stopCams(); }
    this._card.dataset.mode = k; this._stage.dataset.tab = k;
    if (this._roomOpen) this._closeRoom(); else this._applyVis();
    for (const [n, mb] of this._modeBtns) mb.setAttribute('aria-pressed', n === k);
    for (const p of this._wpins || []) p.classList.toggle('vis', this._pinTabs.has(k));
    this._closeCPanel?.(); this._placeControls?.(); this._closeSheet?.();
    if (this._tabHas('motion', k)) this._renderMotion?.();
    this._armIdle();
  }
  _armIdle() {
    clearTimeout(this._idle);
    const u = this._config.ui.idle, home = u.tab || this._config.tabs[0].id, sec = this._camFull ? u.camera_seconds : u.seconds;
    if (sec > 0 && (this._mode !== home || this._roomOpen)) this._idle = setTimeout(() => this._setMode(home), sec * 1000);
  }
  connectedCallback() { this._musicPage?.resume(); if (this._sf) requestAnimationFrame(() => this._fitHeight()); this._page = location.pathname; window.addEventListener('popstate', this._onPop); window.addEventListener('location-changed', this._onNavigate); if (this._rooms) this._fromUrl(true); }
  disconnectedCallback() { this._sf?.stop(); this._musicPage?.pause(); clearInterval(this._brandIv); clearTimeout(this._wtT); this._brandAsk = false; window.removeEventListener('popstate', this._onPop); window.removeEventListener('location-changed', this._onNavigate); window.removeEventListener('resize', this._onVp); window.visualViewport?.removeEventListener('resize', this._onVp); this._ro?.disconnect(); clearTimeout(this._idle); clearInterval(this._motTimer); this._stopCams?.(); }

  // ---------- items ----------
  // phone: where the marker sits on a phone-size card instead (phone_at: in the YAML), where the house is small and a tile may cover it
  _at(el, at, phone) { if (Array.isArray(phone)) el._hvAt = [at, phone]; const p = this._compact && Array.isArray(phone) ? phone : at; el.style.left = p[0] * 100 + '%'; el.style.top = p[1] * 100 + '%'; }
  _ic(name) { return this._config?.ui?.icons?.[name] || DEFAULT_ICONS[name]; } // one of the card's own icons, as ui.icons sets it
  _iconEl(host, icon, fallback) { // ceiling | lamp | outdoor (built-in), mdi:..., or the entity's own HA icon
    if (ICONS[icon]) { host.insertAdjacentHTML('beforeend', ICONS[icon]); return null; }
    if (icon && this._picOf(icon) !== 'icon' && this._picImg(host, icon)) return null; // an image or an entity's picture
    if (String(icon).startsWith('mdi:') && customElements.get('ha-icon')) { const hi = document.createElement('ha-icon'); hi.setAttribute('icon', icon); host.appendChild(hi); return null; }
    if (customElements.get('ha-state-icon')) { const si = document.createElement('ha-state-icon'); host.appendChild(si); return si; }
    host.insertAdjacentHTML('beforeend', ICONS[fallback] || ICONS.ceiling); return null;
  }
  _buildLight(it, own) {
    const b = own(document.createElement('button')); b.className += ' ico'; b.type = 'button'; this._at(b, it.at, it.phone_at);
    const si = this._iconEl(b, it.icon, 'ceiling');
    this._bindTap(b, it.entity, it); this._world.appendChild(b);
    this._lights.push({ it, b, si, layer: this._m.lights.find((l) => l.entity === it.entity) });
  }
  // a generic entity on the plan: icon, icon + state, or only the state (display: icon | icon_state | state)
  _buildEntity(it, own) {
    const b = own(document.createElement('button')); b.className += ' ent'; b.type = 'button'; this._at(b, it.at, it.phone_at);
    const disp = it.display || 'icon';
    b.classList.add('d-' + disp);
    const si = disp !== 'state' ? this._iconEl(b, it.icon, 'lamp') : null;
    const lb = document.createElement('span'); lb.className = 'st'; if (disp !== 'icon') b.appendChild(lb);
    this._bindTap(b, it.entity, it); this._world.appendChild(b);
    this._ents.push({ it, b, si, lb });
  }
  _buildClimate(it, own) {
    const IC = {
      target: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12m0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4"/></svg>',
      drop: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11"/></svg>',
      floor: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 19h16v2H4zM7 3c1 1.5 1 3 0 4.5S6 10.5 7 12s1 3 0 4.5H9c1-1.5 1-3 0-4.5S8 9 9 7.5 10 4.5 9 3zm5 0c1 1.5 1 3 0 4.5s-1 3 0 4.5 1 3 0 4.5h2c1-1.5 1-3 0-4.5s-1-3 0-4.5 1-3 0-4.5zm5 0c1 1.5 1 3 0 4.5s-1 3 0 4.5 1 3 0 4.5h2c1-1.5 1-3 0-4.5s-1-3 0-4.5 1-3 0-4.5z"/></svg>',
    };
    const FLAME = '<svg class="fl" viewBox="0 0 24 24" fill="currentColor"><path d="M17.66 11.2c-.23-.3-.51-.56-.77-.82-.67-.6-1.43-1.03-2.07-1.66C13.33 7.26 13 4.85 13.95 3c-.95.23-1.78.75-2.49 1.32-2.59 2.08-3.61 5.75-2.39 8.9.04.1.08.2.08.33 0 .22-.15.42-.35.5-.23.1-.47.04-.66-.12a.58.58 0 0 1-.14-.17c-1.13-1.43-1.31-3.48-.55-5.12C5.78 10 4.87 12.3 5 14.47c.06.5.12 1 .29 1.5.14.6.41 1.2.71 1.73 1.08 1.73 2.95 2.97 4.96 3.22 2.14.27 4.43-.12 6.07-1.6 1.83-1.66 2.47-4.32 1.53-6.6l-.13-.26c-.21-.46-.77-1.26-.77-1.26z"/></svg>';
    const t = own(document.createElement('div')); t.className += ' tmp'; t.setAttribute('role', 'button'); t.tabIndex = 0; this._at(t, it.at, it.phone_at);
    t.innerHTML = `<div class="main">${FLAME}<span class="v">–</span></div><div class="sub">`
      + (it.climate.length ? `<span title="Target">${IC.target}<b class="tg">–</b></span>` : '')
      + (it.humidity.length ? `<span title="Humidity">${IC.drop}<b class="hu">–</b></span>` : '')
      + (it.floor.length ? `<span title="Floor">${IC.floor}<b class="fo">–</b></span>` : '')
      + (it.co2.length ? `<span title="CO2" class="co2r"><i>CO₂</i><b class="co">–</b></span>` : '') + '</div>';
    if (!t.querySelector('.sub').children.length) t.querySelector('.sub').remove();
    const open = () => (it.tap === 'more-info' ? this._moreInfo(it.climate[0] || it.temperature[0]) : this._openClimate(it)); // tap: more-info for HA's own dialog
    t.addEventListener('click', open); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    this._world.appendChild(t);
    this._climates.push({ it, t, v: t.querySelector('.v'), tg: t.querySelector('.tg'), hu: t.querySelector('.hu'), fo: t.querySelector('.fo'), co: t.querySelector('.co') });
  }
  // a climate marker's window: window: <name> on the item for one of your own; else a dial for each of its climate entities (a
  // tab each when it has several) or its sensor, the last day as a chart, what the item's blocks: add (a list, or a list for each
  // climate entity), and every value of its device. Everything from the item's own entities
  _climateWindow(it) {
    const n = Math.max(it.climate.length, it.temperature.length, 1), per = (v, i) => (Array.isArray(v) && v.length && Array.isArray(v[0]) ? v[i] || [] : n === 1 ? [].concat(v || []) : i === 0 ? [].concat(v || []) : []);
    const tab = (i) => {
      const cl = it.climate[i] || null, h = (Array.isArray(it.heating) ? it.heating[i] : n === 1 ? it.heating : null) || {}, air = cl ? h.air || null : it.temperature[i] || null;
      const co2 = it.co2[i] ?? (it.co2.length === 1 ? it.co2[0] : null), lines = [];
      if (air) lines.push({ entity: air, label: cl ? 'Air' : 'Temperature', color: '#eef2f6' }); if (it.floor[i]) lines.push({ entity: it.floor[i], label: 'Floor', color: '#ff9f6b' });
      if (h.target) lines.push({ entity: h.target, label: 'Set to', step: true, color: '#8d99a8' }); if (it.humidity[i]) lines.push({ entity: it.humidity[i], label: 'Humidity', color: '#5cc8ff' });
      const shade = h.state && typeof h.state === 'object' ? { entity: h.state.entity, is: h.state.is, label: 'Heating' } : h.state ? { entity: h.state, label: 'Heating' } : null;
      return { title: cl ? this._st(cl)?.attributes?.friendly_name || cl : this._itemName(it), signal: [].concat(it.signal || [])[n === 1 ? 0 : i] || null,
        hero: { type: 'thermostat', entity: cl, temperature: air, humidity: it.humidity[i] || null, floor: it.floor[i] || null, co2, dew_point: [].concat(it.dew_point || [])[i] || null, heating: h.state || null, limited: h.limited || null, co2_high: it.co2_high, co2_very_high: it.co2_very_high, comfort: it.comfort, alerts: per(it.alerts, i) },
        blocks: [...(lines.length ? [{ type: 'history', entities: lines, shade }] : []), ...per(it.blocks, i), { type: 'device', entity: cl || air, label: 'All values' }] };
    };
    const tabs = Array.from({ length: n }, (_, i) => tab(i)), title = this._itemName(it) || tabs[0].title;
    return n === 1 ? { title, picture: it.picture, ...tabs[0] } : { title, picture: it.picture, tabs: tabs.map((t, i) => ({ ...t, key: String(i) })) };
  }
  // a motion sensor's window, built of its roles in the YAML: occupied or clear (by occupancy:, else while any sensor sees someone),
  // each of its sensors by its type or name, its automations to switch on and off (automation:), its own blocks, and all its values
  _motionWindow(mo) {
    const id = mo.occupancy || mo.sensors[0]?.entity;
    const sensors = mo.sensors.map((x) => ({ entity: x.entity, label: x.name || MOTION_TYPES[x.type].label, kind: x.type }));
    const autos = mo.automation.map((a) => (typeof a === 'string' ? { entity: a } : a)).filter((a) => a?.entity);
    return { title: this._itemName(mo) || this._st(id)?.attributes?.friendly_name || id, picture: mo.picture,
      hero: { type: 'presence', occupancy: mo.occupancy || null, sensors, icon: mo.icon },
      blocks: [...(autos.length ? [{ type: 'group', title: autos.length > 1 ? 'Automations' : 'Automation', items: autos }] : []), ...[].concat(mo.blocks || []), { type: 'device', entity: id, label: 'All values' }] };
  }
  async _openMotion(mo) {
    const id = mo.occupancy || mo.sensors[0]?.entity; if (!id) return;
    if (mo.window) return this._openWindow(mo.window, id);
    (await this._win()).openWindow(this, id, this._motionWindow(mo), id, { key: () => `motion:${id}` });
  }
  async _openClimate(it, tab) {
    if (it.window) return this._openWindow(it.window, it.climate[0] || it.temperature[0]);
    const id = it.climate[0] || it.temperature[0]; (await this._win()).openWindow(this, id, this._climateWindow(it), id, { tab, key: (k) => `climate:${id}${k != null && it.climate.length > 1 ? ':' + k : ''}` });
  }
  // a washer / dryer: a small card with what it is doing and when it is done; tap = all its values (device sheet).
  // Its machine state, phase and finish time are the ones its entities: in the YAML names.
  _buildApp(it, own) {
    const t = own(document.createElement('div')); t.className += ' tmp app'; t.setAttribute('role', 'button'); t.tabIndex = 0; this._at(t, it.at, it.phone_at);
    t.innerHTML = '<div class="main"><span class="ai"></span><span class="v">–</span></div><div class="sub"><span class="ph"></span><span class="tl"></span></div>';
    this._icon(t.querySelector('.ai'), it.icon || this._ic(it.kind === 'dryer' ? 'dryer' : 'washer'));
    const open = () => (it.window ? this._openWindow(it.window, it.entity) : this._openDevice(it.entity)); // its window from the YAML, else the device's values
    t.addEventListener('click', open); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    this._world.appendChild(t); this._apps.push({ it, t, v: t.querySelector('.v'), ph: t.querySelector('.ph'), tl: t.querySelector('.tl') });
  }
  _appIds(it) { // its machine state, job phase and finish time, as the YAML names them (entities:)
    const e = it.entities || {};
    return { state: e.machine_state || it.entity, job: e.job_state || null, done: e.completion_time || null };
  }
  _drawApps() {
    const h = this._hass, fmtS = (st) => (st ? (h.formatEntityState ? h.formatEntityState(st) : st.state) : '');
    for (const { it, t, v, ph, tl } of this._apps) {
      const ids = this._appIds(it), st = h.states[ids.state], job = ids.job && h.states[ids.job], done = ids.done && h.states[ids.done];
      const down = !st || st.state === 'unavailable', run = [].concat(it.states?.run || ['run']).includes(st?.state), pause = [].concat(it.states?.pause || ['pause']).includes(st?.state);
      const fin = done && Date.parse(done.state), left = Number.isFinite(fin) ? Math.round((fin - Date.now()) / 60000) : NaN;
      const jobDone = job && ['finish', 'finished', 'none', 'off'].includes(job.state);
      v.textContent = down ? 'Unavailable' : run ? (Number.isFinite(left) && left > 0 ? (left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${left} min`) : 'Running') : pause ? 'Paused' : jobDone && Number.isFinite(fin) && Date.now() - fin < 3 * 3600e3 ? 'Done' : 'Off';
      ph.textContent = (run || pause) && job && !jobDone ? fmtS(job) : it.name || '';
      tl.textContent = run && Number.isFinite(fin) && left > 0 ? `Ready ${new Date(fin).toLocaleTimeString(h.locale?.language || [], { hour: '2-digit', minute: '2-digit' })}` : '';
      tl.hidden = !tl.textContent; ph.hidden = !ph.textContent;
      t.classList.toggle('running', !!run || pause); t.classList.toggle('done', v.textContent === 'Done'); t.classList.toggle('unavailable', down);
      t.title = [it.name || this._itemName(it), v.textContent, ph.textContent].filter(Boolean).join(' · ');
    }
  }
  // ---------- EV: the charger and the cars, one window with a tab for each ----------
  _evCar(i) { const cars = this._config.ev?.cars || []; return typeof i === 'number' ? cars[i] : cars.find((c) => c.name === i) || cars[0]; }
  _st(id) { return id ? this._hass?.states[id] : undefined; }
  _num(id) { const v = parseFloat(this._st(id)?.state); return Number.isFinite(v) ? v : NaN; }
  _fmt(id) { const s = this._st(id); if (!s || ['unknown', 'unavailable'].includes(s.state)) return ''; return this._hass.formatEntityState ? this._hass.formatEntityState(s) : s.state + (s.attributes.unit_of_measurement ? ' ' + s.attributes.unit_of_measurement : ''); }
  _carNow(c) { // what a car is doing: charging / plugged / away ...
    const cs = this._st(c.charging_state)?.state || '', pw = this._num(c.charging_power), plug = this._st(c.plugged)?.state === 'on';
    const charging = this._evIn(c.states?.charging, cs, /^charging$/) || pw > 0.05, left = this._minLeft(c.remaining);
    return { charging, plug: plug || charging, pw, left, bat: this._num(c.battery), range: this._num(c.range), target: this._num(c.target), cs };
  }
  _watts(id) { const v = this._num(id); return (this._st(id)?.attributes?.unit_of_measurement || 'W').toLowerCase() === 'kw' ? v * 1000 : v; } // a power, W or kW as its unit says
  _chgNow() { // what the charger is doing
    const g = this._config.ev?.charger || {}, w = this._watts(g.power), st = this._st(g.status)?.state || '';
    const k = this._evKind(g, st), charging = k === 'charging' || w > 50, connected = this._st(g.connected)?.state === 'on' || ['wait', 'done', 'charging'].includes(k);
    return { g, w, st, k, charging, connected };
  }
  _words(v) { const t = String(v).replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); } // waiting_for_car: Waiting for car
  // a status value against a list from the YAML (states: { charging: [...] }), or a default word when none is given
  _evIn(list, v, re) { const n = (x) => String(x ?? '').toLowerCase().replace(/[\s_-]/g, ''); return list != null ? [].concat(list).some((x) => n(x) === n(v)) : re.test(n(v)); }
  _evKind(g, st) { // which of the charger's states the status is: error / charging / wait / done / idle ('' = some other word)
    const S = g.states || {};
    for (const [k, re] of [['error', /error/], ['charging', /charging/], ['wait', /wait/], ['done', /complete/], ['idle', /idle/]]) if (this._evIn(S[k], st, re)) return k;
    return '';
  }
  // times and amounts the charger keeps, in whatever form its entity has: a time / input_datetime ("07:30:00"), or a number
  // in minutes, seconds or hours after midnight (its unit says which); energy in Wh or kWh as its unit says
  _evMin(id) {
    const s = this._st(id); if (!s) return NaN; const v = s.state;
    if (/^\d{1,2}:\d{2}/.test(v)) { const [h, m] = v.split(':').map(Number); return h * 60 + m; }
    const n = parseFloat(v), u = (s.attributes.unit_of_measurement || 'min').toLowerCase();
    return !Number.isFinite(n) ? NaN : u === 's' ? n / 60 : u === 'h' ? n * 60 : n;
  }
  _evSetMin(id, min) {
    if (!id) return; const d = id.split('.')[0], hm = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`;
    if (d === 'time') return this._svc('time', 'set_value', { entity_id: id, time: hm });
    if (d === 'input_datetime') return this._svc('input_datetime', 'set_datetime', { entity_id: id, time: hm });
    const u = (this._st(id)?.attributes.unit_of_measurement || 'min').toLowerCase();
    this._svc(d, 'set_value', { entity_id: id, value: u === 's' ? min * 60 : u === 'h' ? min / 60 : min });
  }
  _evKwh(id) { const v = this._num(id), u = (this._st(id)?.attributes.unit_of_measurement || 'Wh').toLowerCase(); return Number.isFinite(v) ? (u === 'kwh' ? v : v / 1000) : NaN; }
  _evSetKwh(id, kwh) {
    if (!id) return; const u = (this._st(id)?.attributes.unit_of_measurement || 'Wh').toLowerCase();
    this._svc(id.split('.')[0], 'set_value', { entity_id: id, value: u === 'kwh' ? Math.round(kwh * 10) / 10 : Math.round(kwh * 100) * 10 });
  }
  // what charging needs right now (until a planner such as charge-smarter provides its own schedule): the car's missing kWh
  // up to its limit, how long that takes at the charger's current, and - in Ready by mode - by when
  _evPlanCar() { // the car the plan is for: the one chosen in the window, else the one plugged in, else the one with the least charge
    const cars = this._config.ev?.cars || []; if (!cars.length) return -1;
    if (Number.isInteger(this._evPC) && cars[this._evPC]) return this._evPC;
    const pl = cars.findIndex((x) => this._carNow(x).plug); if (pl >= 0) return pl;
    let best = 0; cars.forEach((c, i) => { const b = this._carNow(c).bat, bb = this._carNow(cars[best]).bat; if (Number.isFinite(b) && !(bb <= b)) best = i; }); return best;
  }
  _evCap(c, n = this._carNow(c)) { // the battery's usable size: capacity (kWh or an entity), else battery_kwh at the % it is at
    const v = typeof c.capacity === 'string' ? this._num(c.capacity) : Number(c.capacity), kwh = this._num(c.battery_kwh);
    return v > 0 ? v : Number.isFinite(kwh) && n.bat > 0 ? kwh / (n.bat / 100) : NaN;
  }
  _evTarget(c, n = this._carNow(c)) { // what Ready by charges a car to: the override when it is set, else ready_percent, else (that
    // at 0, or none) the car's own limit; never above that limit, where the car stops. Not known without any of them
    const g = this._config.ev?.charger || {}, ov = this._num(g.ready_override), rp = this._num(g.ready_percent), lim = n.target;
    const t = ov > 0 ? ov : rp > 0 ? rp : lim;
    return t > 0 ? (Number.isFinite(lim) ? Math.min(t, lim) : t) : NaN;
  }
  // what the car needs, from its own battery: to Ready by's target while the charger is in Ready by (or the one given: just
  // chosen, before HA has it), else to the car's own limit. Never from the charger's energy, which an automation may keep as a
  // snapshot of an earlier charge. Above the target is room for cheap power (Below price and Now charge to the car's limit)
  _evPlan(target) {
    const ev = this._config.ev, g = ev?.charger || {}, cars = ev?.cars || [];
    const c = cars[this._evPlanCar()]; if (!c) return null;
    const n = this._carNow(c), lim = n.target, mode = this._st(g.mode)?.state, inReady = mode === String((g.modes || {}).ready ?? '5');
    const aim = Number.isFinite(target) && target > 0 ? (Number.isFinite(lim) ? Math.min(target, lim) : target) : inReady ? this._evTarget(c, n) : lim;
    const cap = this._evCap(c, n), miss = this._num(c.missing_kwh);
    const need = Number.isFinite(miss) && Number.isFinite(lim) && aim >= lim ? miss : Number.isFinite(cap) && Number.isFinite(aim) && Number.isFinite(n.bat) ? Math.max(0, cap * (aim - n.bat) / 100) : NaN;
    const amp = this._num(g.current), kw = Math.min(c.max_kw || 11, Number.isFinite(amp) ? amp * (g.phases || 3) * (g.voltage || 230) / 1000 : (g.max_kw || 11)); // the car's own limit, or the charger's current x phases x voltage
    const att = this._evMin(g.ready_time);
    let deadline = null;
    if (inReady && Number.isFinite(att)) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setMinutes(att); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); deadline = d.getTime(); }
    const room = Number.isFinite(cap) && Number.isFinite(lim) && aim < lim ? Math.max(0, cap * (lim - Math.max(aim, n.bat)) / 100) : 0; // left for cheap power
    return { car: c, cap, need, gross: need, kw, hours: Number.isFinite(need) && kw > 0 ? need / kw : NaN, deadline, mode, to: aim, bat: n.bat, lim, room };
  }
  // the minutes left that an entity gives: a number (its unit says minutes, seconds or hours), or the moment it ends (a timestamp)
  _minLeft(id) {
    const s = this._st(id); if (!s || ['unknown', 'unavailable'].includes(s.state)) return NaN;
    if (s.attributes.device_class === 'timestamp' || /^\d{4}-\d{2}-\d{2}T/.test(s.state)) { const t = Date.parse(s.state); return Number.isFinite(t) ? Math.max(0, (t - Date.now()) / 60e3) : NaN; }
    const n = parseFloat(s.state), u = String(s.attributes.unit_of_measurement || 'min').toLowerCase();
    return !Number.isFinite(n) ? NaN : u === 's' ? n / 60 : u === 'h' ? n * 60 : n;
  }
  _dur(min) { const t = Math.round(min); if (!(t > 0)) return ''; const h = Math.floor(t / 60), m = t % 60; return h ? `${h} h ${m} min` : `${m} min`; }
  _buildEv(it, own) {
    const open = () => this._evSheet(it.show === 'car' ? it.car : 'charger');
    if (it.show === 'charger') { // the charger: its status light as a ring at the charger, what the light means in a label up on the wall
      const t = own(document.createElement('div')); t.className += ' ent d-icon evc'; t.setAttribute('role', 'button'); t.tabIndex = 0; this._at(t, it.at, it.phone_at);
      t.innerHTML = `<span class="ai"></span><div class="evlab ${['left', 'right', 'down'].includes(it.label) ? it.label : 'up'}"><i></i><b></b><small></small></div>`;
      this._icon(t.querySelector('.ai'), it.icon || this._ic('charger'));
      t.addEventListener('click', open); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
      this._world.appendChild(t); this._evs.push({ it, t, v: t.querySelector('.evlab b'), ph: t.querySelector('.evlab small') }); return;
    }
    if (it.style === 'roof') { // the battery painted on the car's roof: lying in the roof's plane, along the car (heading: its direction in the house, degrees from +x)
      const t = own(document.createElement('div')); t.className += ' evroof'; this._at(t, it.at, it.phone_at);
      const P = this._m.projection || { ux: 1, uy: 0, vx: 0, vy: -1 }, W = this._m.width, H = this._m.height, h = (it.heading || 0) * Math.PI / 180;
      const scr = (dx, dy) => [(P.ux * dx + P.uy * dy) * W, (P.vx * dx + P.vy * dy) * H]; // a metre in the house -> picture pixels
      let ex = scr(Math.cos(h), Math.sin(h)), ey = scr(Math.sin(h), -Math.cos(h));
      if (ex[0] < 0) { ex = ex.map((v) => -v); ey = ey.map((v) => -v); } // reads left to right
      const L = Math.hypot(...ex), m = [ex[0] / L, ex[1] / L, ey[0] / L, ey[1] / L].map((v) => v.toFixed(4));
      t.style.transform = `matrix(${m.join(', ')}, 0, 0) translate(-50%, -50%)`; // centred on at, then laid on the roof
      t.style.fontSize = `max(9px, ${((it.size || 0.55) * L / W * 100).toFixed(3)}cqw)`; // size in metres on the roof, but never too small to read (a phone)
      t.innerHTML = '<span class="v">–</span>';
      this._world.appendChild(t); this._evs.push({ it, t, v: t.querySelector('.v'), ph: null }); return;
    }
    const t = own(document.createElement('div')); t.className += ' tmp app ev'; t.setAttribute('role', 'button'); t.tabIndex = 0; this._at(t, it.at, it.phone_at);
    t.innerHTML = '<div class="main"><span class="ai"></span><span class="v">–</span></div><div class="sub"><span class="ph"></span></div>';
    this._icon(t.querySelector('.ai'), it.icon || this._ic('car'));
    t.addEventListener('click', open); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    this._world.appendChild(t); this._evs.push({ it, t, v: t.querySelector('.v'), ph: t.querySelector('.ph') });
  }
  // go-e's car state, as its LED ring shows it: idle grey, waiting for the car yellow, charging blue, done green, error red
  _evLight() {
    const n = this._chgNow(), st = (n.st || '').toLowerCase().replace(/[\s_-]/g, ''), k = n.k;
    const err = this._st(n.g.error)?.state, hasErr = err && !/^-?none-?$/i.test(err) && !['unavailable', 'unknown'].includes(err);
    if (!n.st || st === 'unavailable' || st === 'unknown') return { n, k: 'off', text: 'Unavailable', sub: '' };
    if (k === 'error' || hasErr) return { n, k: 'err', text: 'Error', sub: hasErr ? this._fmt(n.g.error) : '' };
    if (n.charging) return { n, k: 'chg', text: 'Charging', sub: Number.isFinite(n.w) ? (n.w / 1000).toFixed(1) + ' kW' : '' };
    if (k === 'wait') return { n, k: 'wait', text: /^wait(ing)?(for)?(car)?$/.test(st) ? 'Waiting for car' : this._words(n.st), sub: '' }; // or what it waits for: cheaper power, a schedule ...
    if (k === 'done') return { n, k: 'done', text: 'Done', sub: this._fmt(n.g.session_energy) };
    return { n, k: 'idle', text: k === 'idle' ? 'Idle' : this._words(n.st), sub: '' };
  }
  _drawEvs() {
    if (!this._config.ev) return;
    for (const { it, t, v, ph } of this._evs) {
      if (it.show === 'car') {
        const c = this._evCar(it.car); if (!c) continue; const n = this._carNow(c);
        v.textContent = Number.isFinite(n.bat) ? Math.round(n.bat) + ' %' : '–';
        if (it.style === 'roof') { const b = n.bat; t.className = t.className.replace(/\s*\b(lo|vlo|chg|na)\b/g, '') + (!Number.isFinite(b) ? ' na' : n.charging ? ' chg' : b < 20 ? ' vlo' : b < 40 ? ' lo' : ''); t.title = [c.name, v.textContent].join(' · '); continue; }
        ph.textContent = n.charging ? `⚡ ${Number.isFinite(n.pw) ? n.pw.toFixed(1) + ' kW' : 'Charging'}` : Number.isFinite(n.range) ? Math.round(n.range) + ' km' : '';
        t.classList.toggle('running', n.charging); t.classList.toggle('done', !n.charging && n.plug); t.classList.toggle('unavailable', !Number.isFinite(n.bat));
        t.title = [c.name, v.textContent, ph.textContent].filter(Boolean).join(' · ');
      } else {
        const L = this._evLight(); v.textContent = L.text; ph.textContent = L.sub; ph.hidden = !L.sub;
        t.className = t.className.replace(/\s*\bs-\w+/g, '') + ' s-' + L.k;
        if (it.idle) { // idle: none = no words (the ring says it), prices = the next 24 hours' prices as tiny bars instead of the word
          const sp = L.k === 'idle' && it.idle === 'prices' ? this._evSpark() : '', lab = t.querySelector('.evlab'), old = lab.querySelector('.evspk');
          if (sp) { if (!old || old.outerHTML !== sp) { old?.remove(); lab.insertAdjacentHTML('beforeend', sp); } } else old?.remove();
          lab.classList.toggle('spark', !!sp); t.classList.toggle('nolab', L.k === 'idle' && !sp); if (this._roomOpen) requestAnimationFrame(() => this._labFlip());
        }
        if (it.only_active) { // the overview: only while something goes on at the charger itself (the car's card speaks only for the car)
          const bad = L.k === 'err' || L.k === 'off';
          t.classList.toggle('quiet', !bad && (L.k === 'idle' || L.k === 'done'));
          t.classList.toggle('nolab', !bad); // the ring says it; words only for a fault
        }
        t.title = [it.name || this._config.ev.charger?.name || 'Charger', v.textContent, ph.textContent].filter(Boolean).join(' · ');
      }
    }
  }
  // the charging window: ev.window names one of windows: (tabs of the charger's and the car's parts, put together as you like);
  // without it, the charger's tab and one for each car, in the order this card has always shown them
  _evWindow() {
    const ev = this._config.ev, named = ev.window && this._config.windows?.[ev.window], cars = ev.cars || [];
    // a car's tab is known by the car's number (ev:0), whether the YAML names the car or numbers it
    if (named) return { ...named, tabs: (named.tabs || []).map((t) => (t?.car == null || t.key != null ? t : { ...t, key: String(/^\d+$/.test(String(t.car)) ? +t.car : cars.findIndex((k) => k.name === t.car)) })) };
    const g = ev.charger;
    return { title: ev.title || 'Charging', picture: ev.picture, tabs: [
      ...(g ? [{ key: 'charger', title: g.name || 'Charger', badge: 'charger', hero: { type: 'charger' },
        blocks: [{ type: 'charger_session' }, ...(ev.prices ? [{ type: 'prices' }] : []), { type: 'charge_mode' }, { type: 'charging_cost' }, { type: 'charger_settings' }, { type: 'charger_more' }] }] : []),
      ...(ev.cars || []).map((c, i) => ({ key: String(i), car: i, title: c.name || 'Car', badge: 'car', blocks: [{ type: 'car', car: i }] }))] };
  }
  async _win() { // the windows module, with the charger's and the car's parts added to it
    if (!this._winMod) { this._winMod = await import(new URL(`./windows.js?v=${CARD_VERSION}`, import.meta.url).href); this._winMod.registerParts(this._evParts()); }
    return this._winMod;
  }
  async _evSheet(start) {
    const ev = this._config.ev; if (!ev) return; const w = this._evWindow(), m = await this._win();
    m.openWindow(this, 'charging', w, null, { tab: start, key: (k) => `ev:${k}`, cls: 'evx' });
  }
  // the parts the charging window is built of, for any window: hero charger and car; blocks charger_session, prices,
  // charge_mode, charging_cost, charger_settings, charger_more, car; badges charger and car (beside a tab's title)
  _evParts() {
    const P = (f) => (c, el, x) => (this._config.ev || f === '_evPartPrices' ? this[f](c, el, x || {}) : null);
    const car = (x) => { const cars = this._config.ev?.cars || []; return typeof x === 'number' || /^\d+$/.test(String(x)) ? [cars[+x], +x] : [cars.find((k) => k.name === x), cars.findIndex((k) => k.name === x)]; };
    const partCar = (c, el, x) => { const [k, i] = car(x.car ?? 0); return k ? this._evCarPane(el, k, i) : null; };
    return {
      heroes: { charger: P('_evPartCharger'), car: partCar },
      blocks: { charger_session: P('_evPartSession'), prices: P('_evPartPrices'), charge_mode: P('_evPartMode'), charging_cost: P('_evPartCost'), charger_settings: P('_evPartSettings'), charger_more: P('_evPartMore'), car: partCar },
      badges: {
        charger: () => { const n = this._chgNow(); return [n.charging ? 'on' : n.connected ? 'mid' : '', n.charging ? (n.w / 1000).toFixed(1) + ' kW' : '']; },
        car: (c, t) => { const [k] = car(t.car ?? 0); if (!k) return null; const n = this._carNow(k); return [n.charging ? 'on' : n.plug ? 'mid' : '', Number.isFinite(n.bat) ? Math.round(n.bat) + ' %' : '']; },
      },
    };
  }
  // electricity price: hour by hour, today and tomorrow as published, then the forecast (Energi Data Service: raw_today,
  // raw_tomorrow, forecast - entries { hour | start, price | value }; 15-minute prices are averaged per hour)
  _priceSeries(st) {
    const a = st?.attributes || {}, pts = (list, fc) => (Array.isArray(list) ? list : []).map((e) => ({ t: Date.parse(e.hour || e.start || e.time), p: parseFloat(e.price ?? e.value), fc })).filter((e) => Number.isFinite(e.t) && Number.isFinite(e.p));
    const real = [...pts(a.raw_today), ...pts(a.raw_tomorrow)], last = real.length ? Math.max(...real.map((e) => e.t)) : -Infinity;
    const all = [...real, ...pts(a.forecast, true).filter((e) => e.t > last)], hours = new Map();
    for (const e of all) { const h = Math.floor(e.t / 3600e3) * 3600e3, x = hours.get(h) || { t: h, s: 0, n: 0, fc: e.fc }; x.s += e.p; x.n++; hours.set(h, x); }
    return [...hours.values()].sort((x, y) => x.t - y.t).map((x) => ({ t: x.t, p: x.s / x.n, fc: x.fc }));
  }
  _pref(k, v) { // small per-browser choices (forecast shown or not); private windows may refuse storage
    try { if (v === undefined) return localStorage.getItem('house-view-card.' + k); localStorage.setItem('house-view-card.' + k, v); } catch (e) { /* not kept */ }
    return v;
  }
  // a price as people say it: 1,40 kr / 85 øre / 0,12 € - the sensor's unit before "/kWh", currency codes as their sign;
  // prices.unit in the YAML names it when the sensor's own unit says something else
  _priceTxt(v, cfg = this._config.ev?.prices || {}) {
    if (!Number.isFinite(v)) return '';
    const st = this._st(cfg.entity), lang = this._hass?.locale?.language || [];
    const u = cfg.unit || (() => { const a = String(st?.attributes?.unit_of_measurement || '').split('/')[0].trim(); return { DKK: 'kr', SEK: 'kr', NOK: 'kr', EUR: '€', USD: '$', GBP: '£' }[a.toUpperCase()] ?? a; })();
    return `${v.toLocaleString(lang, { minimumFractionDigits: Math.abs(v) < 10 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 })} ${u}`.trim();
  }
  // the cheapest hours in a row for what the car needs, before the ready time; published prices first (the forecast only when nothing better is known)
  _evCheapest(all, fcOn = true) {
    const now = Date.now(), plan = this._evPlan(), L = Number.isFinite(plan?.hours) && plan.hours > 0.05 ? Math.max(1, Math.ceil(plan.hours)) : 0, dl = plan?.deadline || Infinity; // what the car needs not known: no window
    const fut = all.filter((e) => e.t + 3600e3 > now && e.t + 3600e3 <= dl), win = (list) => { let best = null; for (let i = 0; i + L <= list.length; i++) { const w = list.slice(i, i + L); if (w[L - 1].t - w[0].t !== (L - 1) * 3600e3) continue; const m = w.reduce((s2, e) => s2 + e.p, 0) / L; if (!best || m < best.m) best = { t: w[0].t, m, fc: w.some((e) => e.fc) }; } return best; };
    return { plan, L, dl, best: !L ? null : win(fut.filter((e) => !e.fc)) || (fcOn ? win(fut) : null) };
  }
  // the next 24 hours as tiny bars (the cheapest window green, this hour white): what the charger's label shows while it is idle
  _evSpark() {
    const st = this._st(this._config.ev?.prices?.entity); if (!st) return '';
    const h0 = Math.floor(Date.now() / 3600e3) * 3600e3, all = this._priceSeries(st), next = all.filter((e) => e.t >= h0 && e.t < h0 + 24 * 3600e3);
    if (next.length < 6) return '';
    const { L, best } = this._evCheapest(all), ps = next.map((e) => e.p), lo = Math.min(0, ...ps), hi = Math.max(...ps) || 1, bw = 3, gap = 1, Hh = 16;
    const W = next.length * (bw + gap) - gap, hh = (t) => String(new Date(t).getHours()).padStart(2, '0');
    const svg = `<svg class="evspark" viewBox="0 0 ${W} ${Hh}" style="width:${W}px;height:${Hh}px">${next.map((e, i) => {
      const h = Math.max(2, ((e.p - lo) / (hi - lo || 1)) * Hh), cls = best && e.t >= best.t && e.t < best.t + L * 3600e3 ? 'w' : i === 0 ? 'n' : e.fc ? 'f' : '';
      return `<rect x="${i * (bw + gap)}" y="${(Hh - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx=".8" class="${cls}"/>`; }).join('')}</svg>`;
    // the cheapest window's hours, 24 h clock, right under its green bars ("22–00"): today, tonight or tomorrow at a glance
    // and its average price with the unit (kr or øre), so the level is plain to see
    let tag = '';
    if (best) { const i0 = Math.round((best.t - h0) / 3600e3), txt = `${hh(best.t)}–${hh(best.t + L * 3600e3)} · ${this._priceTxt(best.m)}`, cx = (i0 + L / 2) * (bw + gap) - gap / 2, tw = Math.min(W, txt.length * 5.6), x = Math.max(0, Math.min(W - tw, cx - tw / 2));
      if (i0 >= 0 && i0 < next.length) tag = `<span class="evwin" style="left:${x.toFixed(0)}px;width:${tw.toFixed(0)}px">${txt}</span>`; }
    return `<div class="evspk" style="width:${W}px">${svg}${tag}</div>`;
  }
  _evPrices(host, onCar, cfg = this._config.ev?.prices || {}, cheapest = true) {
    const cars = cheapest ? this._config.ev?.cars || [] : [], el = document.createElement('div'); el.className = 'evprice'; host.appendChild(el);
    el.innerHTML = `<div class="ph"><div><small>Electricity now</small><b class="now"></b></div><div class="cheap"></div></div>
      <div class="pcar" hidden><small>Plan for</small><div class="cs"></div></div>
      <div class="pwrap"><svg class="pchart" viewBox="0 0 520 120"></svg><div class="scrub" hidden><i></i><span></span></div></div>
      <div class="pleg"><span><i class="r"></i>Price</span><button type="button" class="fct"><i class="f"></i>Forecast</button><span class="clg"><i class="c"></i>Cheapest window</span><span class="dlg" hidden><i class="d"></i>Ready by</span><small class="hint">Drag across the chart to read a price</small></div>`;
    el.querySelector('.clg').hidden = !cheapest; if (!cheapest) el.querySelector('.cheap').hidden = true;
    const svg = el.querySelector('svg'), wrap = el.querySelector('.pwrap'), scrub = el.querySelector('.scrub'), fct = el.querySelector('.fct'), cs = el.querySelector('.cs');
    let key = '', geo = null, fcOn = this._pref('forecast') !== '0', hideT = 0;
    const lang = () => this._hass.locale?.language || [];
    const redraw = () => { key = ''; draw(); };
    fct.addEventListener('click', () => { fcOn = !fcOn; this._pref('forecast', fcOn ? '1' : '0'); redraw(); });
    // which car the cheapest window is for: only asked when there is more than one
    if (cars.length > 1) { el.querySelector('.pcar').hidden = false; cars.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = c.name || `Car ${i + 1}`; b.addEventListener('click', () => { this._evPC = i; redraw(); onCar?.(); }); cs.appendChild(b); }); }
    // drag (or hover) across the chart: the hour under the finger, its price
    const at = (e) => {
      if (!geo) return; const r = wrap.getBoundingClientRect(), x = Math.min(Math.max(e.clientX - r.left, 0), r.width), t = geo.t0 + ((x - geo.G) / (r.width - geo.G)) * (geo.t1 - geo.t0);
      const p = geo.ser.find((s) => t >= s.t && t < s.t + 3600e3); if (!p) return;
      const cx = geo.G + ((p.t + 1800e3 - geo.t0) / (geo.t1 - geo.t0)) * (r.width - geo.G), d = new Date(p.t);
      scrub.hidden = false; scrub.style.setProperty('--x', cx + 'px'); scrub.querySelector('i').style.left = cx + 'px';
      const tip = scrub.querySelector('span'); tip.innerHTML = `<div><b>${p.p.toFixed(2)}</b> ${geo.unit}</div><small>${d.toLocaleDateString(lang(), { weekday: 'short' })} ${d.toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' })}–${new Date(p.t + 3600e3).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' })}${p.fc ? ' · forecast' : ''}</small>`;
      const w = tip.offsetWidth; tip.style.left = Math.min(Math.max(cx - w / 2, 0), r.width - w) + 'px';
    };
    wrap.addEventListener('pointerdown', (e) => { clearTimeout(hideT); if (e.pointerType !== 'mouse') wrap.setPointerCapture?.(e.pointerId); at(e); });
    wrap.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || wrap.hasPointerCapture?.(e.pointerId)) at(e); });
    const end = (e) => { if (e.pointerType === 'mouse') scrub.hidden = true; else hideT = setTimeout(() => { scrub.hidden = true; }, 1800); };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end); wrap.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') scrub.hidden = true; });
    const draw = () => {
      const st = this._st(cfg.entity), unit = st?.attributes?.unit_of_measurement || 'DKK/kWh', now = Date.now();
      const all = this._priceSeries(st).filter((e) => e.t >= new Date(new Date().setHours(0, 0, 0, 0)).getTime()), hasFc = all.some((e) => e.fc);
      const ser = fcOn ? all : all.filter((e) => !e.fc);
      fct.hidden = !hasFc; fct.classList.toggle('on', fcOn);
      const cur = parseFloat(st?.state), ps = ser.map((e) => e.p).sort((a, b) => a - b), q = (f) => ps[Math.min(ps.length - 1, Math.floor(ps.length * f))];
      const lvl = (p) => (!ps.length ? '' : p <= q(0.33) ? 'lo' : p >= q(0.66) ? 'hi' : 'mid');
      el.hidden = !st || !Number.isFinite(cur);
      el.querySelector('.now').innerHTML = Number.isFinite(cur) ? `${cur.toFixed(2)}<small> ${unit}</small>` : '–'; el.querySelector('.now').className = 'now ' + lvl(cur);
      const pi = this._evPlanCar(); cs.querySelectorAll('button').forEach((b) => b.classList.toggle('cur', +b.dataset.i === pi));
      // cheapest hours in a row for what the car needs, before the ready time; published prices first (the forecast only when nothing better is known)
      const { plan, L, dl, best } = cheapest ? this._evCheapest(all, fcOn) : {};
      const hh = (t) => new Date(t).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' }), day = (t) => { const d = new Date(t), td = new Date(); const dd = Math.round((new Date(d).setHours(0, 0, 0, 0) - td.setHours(0, 0, 0, 0)) / 864e5); return dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : d.toLocaleDateString(lang(), { weekday: 'short' }); };
      const who = cars.length > 1 && plan?.car ? `${plan.car.name || 'the car'}: ` : '';
      const need = Number.isFinite(plan?.need) && plan.need > 0.05 ? `${plan.gross.toFixed(1)} kWh · ${L} h` : `${L} h`;
      // what it is worked out from: the car's battery and where it charges to
      const basis = plan && Number.isFinite(plan.bat) && Number.isFinite(plan.to) && plan.to > plan.bat ? ` · ${plan.car.name || 'the car'} ${Math.round(plan.bat)}\u00a0→\u00a0${Math.round(plan.to)}\u00a0%` : '';
      el.querySelector('.cheap').innerHTML = best ? `<small>Cheapest for ${who}${need}${plan?.deadline ? ' before ' + hh(plan.deadline) : ''}${best.fc ? ' (forecast)' : ''}</small><b>${day(best.t)} ${hh(best.t)}–${hh(best.t + L * 3600e3)}</b><span>${this._priceTxt(best.m, cfg)} avg${basis}</span>`
        : Number.isFinite(plan?.need) && plan.need <= 0.05 ? `<small>Cheapest window</small><b>${plan.car.name || 'The car'} is at its limit</b>` : '';
      const k = ser.map((e) => e.t + ':' + e.p.toFixed(3)).join(',') + '|' + Math.floor(now / 600e3) + '|' + L + '|' + dl + '|' + (best?.t || 0) + '|' + Math.round(svg.getBoundingClientRect().width); if (k === key || !ser.length) return; key = k; scrub.hidden = true;
      const W = Math.max(240, Math.round(svg.getBoundingClientRect().width) || 520), H = 120, top = 8, bot = 18;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const t0 = ser[0].t, t1 = ser[ser.length - 1].t + 3600e3, pmax = Math.max(...ps) * 1.05, pmin = Math.min(0, ps[0]);
      const G = 30; geo = { t0, t1, ser, unit, G }; // G: room on the left for the price scale
      const X = (t) => G + ((t - t0) / (t1 - t0)) * (W - G), Y = (p) => top + (1 - (p - pmin) / (pmax - pmin || 1)) * (H - top - bot), y0 = Y(Math.max(0, pmin));
      const step = (list) => list.map((e, i) => `${i ? 'L' : 'M'}${X(e.t).toFixed(1)},${Y(e.p).toFixed(1)}H${X(e.t + 3600e3).toFixed(1)}`).join('');
      const real = ser.filter((e) => !e.fc), fc = ser.filter((e) => e.fc);
      let g = '', yt = '';
      { // price scale: a few round levels, so øre, kroner or tens of kroner are plain to see
        const span = pmax - pmin, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw || 1)), stp = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || 10 * mag;
        const dec = stp >= 1 ? 0 : stp >= 0.1 ? 1 : 2, ticks = []; for (let v = Math.ceil(pmin / stp) * stp; v <= pmax + 1e-9; v += stp) ticks.push(v);
        ticks.forEach((v, i) => { const y = Y(v); g += `<path d="M${G},${y.toFixed(1)}H${W}" class="${Math.abs(v) < 1e-9 ? 'yz' : 'yg'}"/>`; yt += `<text x="${G - 6}" y="${(y + 3.5).toFixed(1)}" class="yl">${v.toFixed(dec)}</text>`; });
      }
      for (let d = new Date(t0); d.getTime() < t1; d.setDate(d.getDate() + 1)) { d.setHours(0, 0, 0, 0); const x = X(d.getTime()); if (x < 0) continue; g += `<path d="M${x.toFixed(1)},${top}V${H - bot}" class="day"/><text x="${(x + 3).toFixed(1)}" y="${H - 5}" class="dl">${d.toLocaleDateString(lang(), { weekday: 'short' })}</text>`; }
      if (best) g += `<rect x="${X(best.t).toFixed(1)}" y="${top}" width="${(X(best.t + L * 3600e3) - X(best.t)).toFixed(1)}" height="${H - top - bot}" class="win"/>`;
      el.querySelector('.dlg').hidden = !(plan?.deadline && plan.deadline < t1);
      if (plan?.deadline && plan.deadline < t1) g += `<path d="M${X(plan.deadline).toFixed(1)},${top - 4}V${H - bot}" class="dll"/>`;
      if (real.length) g += `<path d="${step(real)}V${y0}H${X(real[0].t)}Z" class="ra"/><path d="${step(real)}" class="rl"/>`;
      if (fc.length) g += `<path d="${step(fc)}V${y0}H${X(fc[0].t)}Z" class="fa"/><path d="${step(fc)}" class="fl2"/>`;
      if (now > t0 && now < t1) g += `<path d="M${X(now).toFixed(1)},${top - 4}V${H - bot}" class="nowl"/>`;
      g += yt;
      svg.innerHTML = '<defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b" stop-opacity=".55"/><stop offset="1" stop-color="#4ade80" stop-opacity=".12"/></linearGradient></defs>' + g;
    };
    return draw;
  }
  _evTile(host, label, value, sub, id, cls) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'evt' + (cls ? ' ' + cls : '');
    b.innerHTML = '<small></small><b></b><span></span>'; b.querySelector('small').textContent = label;
    if (id) b.addEventListener('click', () => this._moreInfo(id)); host.appendChild(b);
    const set = (v, s, c) => { b.querySelector('b').textContent = v || '–'; b.querySelector('span').textContent = s || ''; if (c !== undefined) b.className = 'evt' + (c ? ' ' + c : ''); };
    set(value, sub); return set;
  }
  // ---- "More about ...": the groups the YAML names, then every other value of the device ----
  _unlocked(id) { // a lock: a lock entity, or a binary sensor of class lock (HA: on = unlocked); null when not known
    const s = this._st(id); if (!s || ['unknown', 'unavailable'].includes(s.state)) return null;
    return id.startsWith('lock.') ? s.state !== 'locked' : s.state === 'on';
  }
  _evVal(id, kind) { // a value as a person reads it
    const s = this._st(id); if (!s) return null; const v = s.state;
    if (/^(unknown|unavailable)\b/.test(v) || v === '' || v === 'null') return v === 'unavailable' ? 'Unavailable' : '–';
    if (/^-?none-?$/i.test(v)) return 'None';
    const on = v === 'on', lang = this._hass.locale?.language || [], n = parseFloat(v);
    switch (kind) {
      case 'lock': return this._unlocked(id) ? 'Unlocked' : 'Locked';
      case 'cable': return this._unlocked(id) ? 'Unlocked, can be unplugged' : 'Locked in the car';
      case 'open': return on ? 'Open' : 'Closed';
      case 'onoff': return on ? 'On' : 'Off';
      case 'yes': return on ? 'Yes' : 'No';
      case 'plug': return on ? 'Connected' : 'Not connected';
      case 'online': return on ? 'Online' : 'Offline';
      case 'time': { const d = new Date(v); return isNaN(d) ? v : d.toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
      case 'min': { const m = this._minLeft(id); return Number.isFinite(m) ? this._dur(m) || '0 min' : v; }
      case 'clock': return Number.isFinite(n) ? `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` : v;
      case 'kwh': return Number.isFinite(n) ? (n / 1000).toFixed(1) + ' kWh' : v;
      case 'days': return Number.isFinite(n) ? `in ${Math.round(n)} days` : v;
      case 'uptime': return Number.isFinite(n) ? (n >= 48 ? `${Math.floor(n / 24)} days ${Math.round(n % 24)} h` : `${Math.round(n)} h`) : v;
      case 'kw': return Number.isFinite(n) ? (this._watts(id) / 1000).toFixed(2) + ' kW' : v;
      case 'pct': return Number.isFinite(n) ? Math.round(n) + ' %' : v;
      default:
        if (typeof kind === 'function') return kind(v);
        if (kind && typeof kind === 'object') return kind[v] ?? v;
        if (id.startsWith('device_tracker.')) return v === 'home' ? 'Home' : v === 'not_home' ? 'Away' : v;
        if (id.startsWith('climate.')) { const t = s.attributes.temperature; return (v === 'off' ? 'Off' : v[0].toUpperCase() + v.slice(1)) + (Number.isFinite(t) && v !== 'off' ? ` · ${t} °` : ''); }
        if (Number.isFinite(n) && s.attributes.unit_of_measurement && !this._hass.formatEntityState) return (Math.round(n * 100) / 100).toLocaleString(lang) + ' ' + s.attributes.unit_of_measurement;
        { const f = this._fmt(id) || v; return /^[a-z][a-z_]*$/.test(f) ? (f[0].toUpperCase() + f.slice(1)).replace(/_/g, ' ') : f; }
    }
  }
  // "More about ...": the groups come from the YAML (more:): { title, rows: [entity | { entity, label, kind, map }] } or
  // { title, phases: { cols, rows: [{ label, entities, kind }] } }, every entity by its whole id. Under them every other value of
  // the device (the device of device:, as HA's device page lists it).
  _evGroups(more) {
    const out = [];
    for (const x of more ? [].concat(more) : []) {
      if (!x || typeof x !== 'object') { console.warn('house-view-card: more: a group is { title, rows } or { title, phases }', x); continue; }
      if (x.phases) { out.push([x.title || '', { phases: { cols: x.phases.cols || [], rows: (x.phases.rows || []).map((r) => [r.label || '', r.entities || [], r.kind]) } }]); continue; }
      out.push([x.title || '', (x.rows || []).map((r) => (typeof r === 'string' ? [r, null] : [r.entity, r.label, r.map || r.kind]))]);
    }
    return out;
  }
  _evMore(det, device, groups, own) {
    const list = det.querySelector('.evlist'); let sig = '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    list.addEventListener('click', (e) => { const r = e.target.closest('[data-id]'); if (r) this._moreInfo(r.dataset.id); });
    return () => {
      if (!det.open) return;
      const st = this._hass.states, id = (k) => k, seen = new Set(own.filter(Boolean));
      const warn = (kind, sid) => (['lock', 'cable'].includes(kind) && this._unlocked(sid)) || (kind === 'open' && st[sid]?.state === 'on');
      let h = '';
      for (const [title, rows] of groups) {
        let body = '';
        if (rows.phases) { // a small table, phase by phase
          const P = rows.phases, cell = (k, kind) => { const sid = k && id(k); if (!sid || !st[sid]) return '<td></td>'; seen.add(sid); return `<td data-id="${sid}">${esc(this._evVal(sid, kind))}</td>`; };
          if (!P.rows.some(([, ks]) => ks.some((k) => k && st[id(k)]))) continue;
          body = `<table class="evph"><tr><th></th>${P.cols.map((c) => `<th>${c}</th>`).join('')}</tr>${P.rows.map(([lab, ks, kind]) => `<tr><th>${lab}</th>${ks.map((k) => cell(k, kind)).join('')}</tr>`).join('')}</table>`;
        } else for (const [k, label, kind] of rows) {
          const sid = id(k); if (!st[sid]) continue; seen.add(sid); const v = this._evVal(sid, kind);
          if (kind === 'pairs') { // "Cable: 32, Max charging Current: 16, ..." -> one row each
            const parts = String(st[sid].state).split(/,\s*/).map((p) => p.split(/:\s*/)).filter((p) => p.length === 2);
            if (parts.length) { body += parts.map(([a, b]) => `<div class="r" data-id="${sid}"><span>${esc(label)} · ${esc(a.replace(/^current-limit\s*/i, '').trim())}</span><b>${esc(b)}${/^\d+$/.test(b) ? ' A' : ''}</b></div>`).join(''); continue; }
          }
          const sn = ['lock', 'cable', 'open', 'onoff', 'yes', 'plug', 'online'].includes(kind) || sid.startsWith('lock.') ? this._sinceText(st[sid]) : ''; // a state: since when
          body += `<div class="r${warn(kind, sid) ? ' w' : ''}" data-id="${sid}"><span>${esc(label || st[sid].attributes.friendly_name || sid)}${sn ? `<small class="sn">${esc(sn)}</small>` : ''}</span><b>${esc(v)}</b></div>`;
        }
        if (body) h += `<h5>${esc(title)}</h5><div class="grp">${body}</div>`;
      }
      const dev = device && this._hass.entities?.[device]?.device_id, ents = this._hass.entities || {};
      const rest = !dev ? [] : Object.keys(ents).filter((x) => ents[x].device_id === dev && st[x] && !seen.has(x) && !/^(button|update|image|automation|event|scene)\./.test(x)).sort();
      if (rest.length) {
        const dn = (x) => st[x].attributes.friendly_name || x;
        h += `<details class="rest"${this._evRestOpen ? ' open' : ''}><summary>All other values (${rest.length})</summary><div class="grp">${rest.map((x) => `<div class="r" data-id="${x}"><span>${esc(dn(x))}</span><b>${esc(this._evVal(x))}</b></div>`).join('')}</div></details>`;
      }
      if (h !== sig) { const ro = list.querySelector('details.rest'); if (ro) this._evRestOpen = ro.open; sig = h; list.innerHTML = h; list.querySelector('details.rest')?.addEventListener('toggle', (e) => { this._evRestOpen = e.target.open; }); }
    };
  }
  // what the charger's parts in one window share: the modes, what was just chosen (shown at once; the charger confirms it a
  // moment later, or the old value comes back after 15 s), Charge to
  _evShared(c) {
    if (c.shared.ev) return c.shared.ev;
    const g = this._config.ev.charger || {}, M = { now: '3', price: '4', ready: '5', ...(g.modes || {}) }, F = { neutral: '0', off: '1', on: '2', ...(g.force_states || {}) };
    for (const k in M) if (M[k] != null && M[k] !== false) M[k] = String(M[k]); for (const k in F) F[k] = String(F[k]);
    const sel = (id, option) => id && this._svc(id.split('.')[0], 'select_option', { entity_id: id, option: String(option) }), num = (id, value) => id && this._svc(id.split('.')[0], 'set_value', { entity_id: id, value });
    const pend = {}, eff = (k, id) => { const p = pend[k], s = this._st(id)?.state; if (p && Date.now() - p.t < 15000 && s !== p.v) return p.v; delete pend[k]; return s; };
    const setP = (k, v) => { pend[k] = { v: String(v), t: Date.now() }; };
    // Ready by without an automation of your own: the card gives the charger what the car is missing to its target, when Ready
    // by is chosen, the time is set or the target moves (ready_energy_write: false leaves that to your automation)
    const readyEnergy = (tgt) => { if (g.ready_energy_write === false) return; const r = Number.isFinite(tgt) ? tgt : this._num(g.ready_override || g.ready_target), p = this._evPlan(r > 0 ? r : NaN); if (!(Number.isFinite(p?.need) && p.need > 0)) return;
      const k = p.gross.toFixed(2), la = this._lastAte; if (la && la.k === k && Date.now() - la.t < 5000) return; this._lastAte = { k, t: Date.now() }; this._evSetKwh(g.ready_energy, p.gross); }; // once, not again on the redraw it causes
    const down = () => { const n = this._chgNow(); return !n.st || n.st === 'unavailable'; }; // nothing to steer: the controls grey
    const pu = () => g.max_price_unit || (this._st(g.max_price)?.attributes?.unit_of_measurement || '¢') + '/kWh';
    return (c.shared.ev = { g, M, F, sel, num, pend, eff, setP, readyEnergy, down, pu });
  }
  // hero charger: its state and why, the power, and Normal / Force / Pause over the charge mode; an error under it
  _evPartCharger(c, el) {
    const S = this._evShared(c), { g, F, sel, eff, setP } = S;
    el.innerHTML = `<div class="evhero"><div class="evtop"><div class="evbig"><span class="evico"></span><div><b class="st"></b><small class="why"></small></div></div><div class="evkw"><b></b></div></div>
        <div class="evovr" hidden><div class="seg3"><button type="button" data-f="neutral">Normal</button><button type="button" data-f="on">⚡ Force</button><button type="button" data-f="off">⏸ Pause</button></div><small class="ovn"></small></div></div>
      <div class="everr" hidden></div>`;
    this._icon(el.querySelector('.evico'), g.icon || this._ic('charger')); // an icon, or a picture: a logo, an entity's picture
    const ovr = el.querySelector('.evovr'); ovr.hidden = !g.force;
    ovr.querySelectorAll('button[data-f]').forEach((b) => b.addEventListener('click', () => { const v = F[b.dataset.f]; this._ok(b); sel(g.force, v); setP('force', v); c.redraw(); }));
    return () => {
      const n = this._chgNow(), st = n.st || 'unavailable', down = S.down();
      el.querySelector('.st').textContent = this._words(st);
      el.querySelector('.why').textContent = down ? 'The charger cannot be reached' : this._fmt(g.reason) && !/^-?none-?$/i.test(this._st(g.reason)?.state) ? this._fmt(g.reason) : '';
      el.querySelector('.evhero').className = 'evhero' + (n.charging ? ' on' : n.connected ? ' mid' : '');
      el.querySelector('.evkw b').textContent = Number.isFinite(n.w) ? (n.w / 1000).toFixed(1) + ' kW' : '–';
      const fs = eff('force', g.force);
      ovr.classList.toggle('off', down); ovr.querySelectorAll('button[data-f]').forEach((b) => b.classList.toggle('cur', F[b.dataset.f] === (fs || F.neutral)));
      ovr.className = 'evovr' + (fs === F.on ? ' on' : fs === F.off ? ' pause' : '') + (down ? ' off' : '');
      ovr.querySelector('.ovn').textContent = fs === F.on ? 'Charging now, whatever the charge mode says. Tap Normal to follow it again.' : fs === F.off ? 'No charging until you tap Normal (or Force).' : '';
      const err = this._st(g.error)?.state, eb = el.querySelector('.everr'); eb.hidden = !err || /^-?none-?$/i.test(err) || err === 'unavailable'; eb.textContent = eb.hidden ? '' : '⚠ ' + this._fmt(g.error);
    };
  }
  // block charger_session: this session's energy, cost and start, while a car is connected
  _evPartSession(c, el) {
    const g = this._config.ev.charger || {}, sess = document.createElement('div'); sess.className = 'evsess'; el.appendChild(sess);
    const sE = this._evTile(sess, 'This session', '', '', g.session_energy), sC = this._evTile(sess, 'Session cost', '', '', g.cost_total), sT = this._evTile(sess, 'Started', '', '', g.session_start);
    return () => {
      const n = this._chgNow(); sess.hidden = !n.connected; if (!n.connected) return;
      sE(this._fmt(g.session_energy));
      const c0 = this._num(g.session_start_cost), ct = this._num(g.cost_total); sC(Number.isFinite(c0) && Number.isFinite(ct) ? (ct - c0).toFixed(2) + ' ' + (this._st(g.cost_total)?.attributes?.unit_of_measurement || '') : '');
      const t0 = this._st(g.session_start)?.state, d = t0 && new Date(t0.replace(' ', 'T'));
      sT(d && !isNaN(d) ? d.toLocaleTimeString(this._hass.locale?.language || [], { hour: '2-digit', minute: '2-digit' }) : '', d && !isNaN(d) ? d.toLocaleDateString(this._hass.locale?.language || [], { weekday: 'short', day: 'numeric', month: 'short' }) : '');
    };
  }
  // block prices: the price chart, and the cheapest window for the car's plan (cheapest: false leaves it out); entity: another
  // price sensor than ev.prices
  _evPartPrices(c, el, x) {
    const cfg = { ...(this._config.ev?.prices || {}), ...(x.entity ? { entity: x.entity } : {}), ...(x.unit ? { unit: x.unit } : {}) }; if (!cfg.entity) return null;
    return this._evPrices(el, () => c.redraw(), cfg, x.cheapest !== false && !!this._config.ev?.cars?.length);
  }
  // block charge_mode: Now / Ready by / Below price (/ Auto), and the chosen one's own settings - Ready by's time and Charge to,
  // Below price's limit. Written to the charger, which keeps them itself (go-e: logic mode, next-trip time and energy, max price)
  _evPartMode(c, el) {
    const S = this._evShared(c), { g, M, F, sel, num, eff, setP, readyEnergy } = S;
    el.innerHTML = `<div class="evmc" hidden><h4>Charge mode</h4><div class="card">
        <div class="seg"><button type="button" data-m="now"><b>Now</b><small>Full power</small></button><button type="button" data-m="ready"><b>Ready by</b><small class="vr">–</small></button><button type="button" data-m="price"><b>Below price</b><small class="vp">–</small></button><button type="button" data-m="auto"><b>Auto</b><small>Coming soon</small></button></div>
        <div class="opt now"><span>Charges at full power as soon as a car is connected.</span></div>
        <div class="opt ready"><div class="rrow"><label>Ready at <input type="time" class="rt"></label><div class="rto rgo"><span>Charge to<small class="rgs"></small></span><div class="rga"><b class="rgav"></b><button type="button" class="rset">Change</button></div><div class="rgo2"><button type="button" class="c7st" data-d="-1" aria-label="Less">−</button><b class="rgv"></b><button type="button" class="c7st" data-d="1" aria-label="More">+</button><button type="button" class="rclr" aria-label="Back to automatic">×</button></div></div></div><span class="rinfo"></span></div>
        <div class="opt price"><label>Charge while the spot price is below <input type="number" class="mp" step="0.5"> <i class="mpu"></i></label><span>Compared with the charger's own price, not the chart above</span></div>
      </div></div>`;
    const mc = el.querySelector('.evmc'); mc.hidden = !g.mode;
    // a mode the charger does not have (modes: { price: null }) or cannot be set (no ready_time / max_price) is left out; Auto only when given
    const can = { ready: !!g.ready_time, price: !!g.max_price };
    mc.querySelectorAll('.seg button[data-m]').forEach((b) => { const m = b.dataset.m, v = M[m]; b.hidden = v == null || v === false || can[m] === false; b.disabled = v === 'soon'; });
    const plan = () => this._evPlan();
    // Charge to: the % this charge aims at. With ready_percent (a helper your automation charges by) the card only shows and sets
    // that %. Without it the card works it out from the charger's energy and writes the energy for 5 % less / more itself
    const goNow = () => { const p = plan(), k = p?.car, bat = this._num(k?.battery), cap = p?.cap, gp = this._goPend, kwh = this._evKwh(g.ready_energy);
      const fromKwh = Number.isFinite(kwh) && cap > 0 && Number.isFinite(bat) ? bat + kwh / cap * 100 : NaN, rp = g.ready_percent ? +eff('rp', g.ready_percent) : NaN;
      // with ready_percent: that %, or (0) the car's limit, and the energy from the car's battery - the charger's own energy is not
      // read then; without it, what the charger's energy takes the battery to
      const lim = this._num(k?.target);
      if (g.ready_percent) return { bat, cap, kwh: p?.gross, pct: rp > 0 ? (Number.isFinite(lim) ? Math.min(rp, lim) : rp) : lim, lim, kw: p?.kw };
      const pct = gp && Date.now() - gp.t < 15000 && Math.abs(kwh - gp.kwh) > 0.05 ? bat + gp.kwh / cap * 100 : fromKwh;
      return { bat, cap, kwh, pct, lim, kw: p?.kw }; };
    // Charge to: automatic (your automation's own target), or overridden - Change sets the override to what it aims at now,
    // − / + move it, × goes back to automatic (the override helper to 0). Without an override helper the card steps the target
    const ovId = g.ready_override, ov = () => { const a = this._st(ovId)?.attributes || {}; return { v: +eff('ov', ovId), step: +a.step || 5, lo: Math.max(+a.min || 0, 5), hi: Math.min(+a.max || 100, 100) }; };
    const ovOk = () => !!(ovId && this._st(ovId) && this._st(ovId).state !== 'unavailable');
    mc.querySelector('.rgo').addEventListener('click', (e) => { const n = goNow();
      if (ovOk()) { // set at any time: how long it holds is your automation's (ready_override_until shows when it ends)
        const t = ov(), setOv = (v, b) => { num(ovId, v); setP('ov', v); this._ok(b); c.redraw(); };
        if (e.target.closest('.rset')) { if (!Number.isFinite(n.pct)) return; const from = Math.round(n.pct / t.step) * t.step; return setOv(Math.max(t.lo, Math.min(t.hi, from)), e.target.closest('.rset')); }
        if (e.target.closest('.rclr')) return t.v > 0 ? setOv(0, e.target.closest('.rclr')) : undefined;
        const b = e.target.closest('.c7st'); if (!b || !(t.v > 0)) return; const v = Math.max(t.lo, Math.min(t.hi, t.v + t.step * +b.dataset.d)); if (v !== t.v) setOv(v, b); return; }
      const b = e.target.closest('.c7st'); if (!b || !Number.isFinite(n.pct)) return;
      const to = Math.max(Math.ceil((n.bat || 0) / 5) * 5, Math.min(100, Math.round(n.pct / 5) * 5 + 5 * +b.dataset.d)); if (to === Math.round(n.pct)) return;
      if (g.ready_percent) { num(g.ready_percent, to); setP('rp', to); } // your automation turns it into the charger's energy
      else { const kwh = Math.max(0, n.cap * (to - n.bat) / 100); this._goPend = { kwh, t: Date.now() }; this._evSetKwh(g.ready_energy, kwh); }
      this._ok(b); c.redraw(); });
    mc.querySelectorAll('.seg button[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m; if (!M[m] || M[m] === 'soon') return; this._ok(b);
      if (m === 'ready') readyEnergy();
      sel(g.mode, M[m]); setP('mode', M[m]);
      if (eff('force', g.force) !== F.neutral) { sel(g.force, F.neutral); setP('force', F.neutral); } // a mode chosen ends Force / Pause
      c.redraw();
    }));
    const rt = mc.querySelector('.rt'), mp = mc.querySelector('.mp'), pu = S.pu();
    mc.querySelector('.mpu').textContent = pu;
    rt.addEventListener('change', () => { const [h, mi] = rt.value.split(':').map(Number); if (Number.isFinite(h)) { this._evSetMin(g.ready_time, h * 60 + (mi || 0)); setP('att', h * 60 + (mi || 0)); readyEnergy(); c.redraw(); } });
    mp.addEventListener('change', () => { const v = parseFloat(mp.value); if (Number.isFinite(v)) { num(g.max_price, v); setP('awp', v); c.redraw(); } });
    return () => {
      if (mc.hidden) return;
      const mode = eff('mode', g.mode), fs = eff('force', g.force), key = Object.keys(M).find((k) => M[k] === mode), over = !!fs && fs !== F.neutral;
      mc.classList.toggle('off', S.down());
      mc.querySelectorAll('.seg button[data-m]').forEach((b) => b.classList.toggle('cur', b.dataset.m === key));
      mc.querySelectorAll('.opt').forEach((o) => { o.hidden = !o.classList.contains(key); });
      const cb = mc.querySelector('.seg button.cur'), card = mc.querySelector('.card'); // the panel's notch points at the chosen mode
      const op = mc.querySelector('.opt:not([hidden])');
      if (cb && op) { const a = cb.getBoundingClientRect(), o = op.getBoundingClientRect(); if (o.width) card.style.setProperty('--nx', (a.left + a.width / 2 - o.left - op.clientLeft) + 'px'); }
      card.classList.toggle('none', !cb); mc.classList.toggle('over', over);
      const att = +(S.pend.att && Date.now() - S.pend.att.t < 15000 && String(this._evMin(g.ready_time)) !== S.pend.att.v ? S.pend.att.v : (delete S.pend.att, this._evMin(g.ready_time))); if (this.shadowRoot.activeElement !== rt && Number.isFinite(att)) rt.value = `${String(Math.floor(att / 60)).padStart(2, '0')}:${String(att % 60).padStart(2, '0')}`;
      mc.querySelector('.vr').textContent = Number.isFinite(att) ? rt.value : '–';
      const awp = +eff('awp', g.max_price); if (this.shadowRoot.activeElement !== mp && Number.isFinite(awp)) mp.value = awp;
      mc.querySelector('.vp').textContent = Number.isFinite(awp) ? `< ${awp} ${pu.split('/')[0]}` : '–';
      // Charge to: where this charge takes the battery; under it the energy, and what is left for cheap power
      const n0 = goNow(), go = mc.querySelector('.rgo'), hasOv = ovOk(), tv = hasOv ? ov() : null, isOv = !!(tv && tv.v > 0);
      const n = isOv ? { ...n0, pct: tv.v } : n0; // overridden: the bar shows the override at once, before the charger has it
      go.hidden = !(g.ready_percent || g.ready_energy || hasOv) || !Number.isFinite(n.pct); go.classList.toggle('ovr', isOv);
      // overridden: until the first of ready_override_until's timers ends, when one runs (your automation then goes back to automatic)
      const ends = [].concat(g.ready_override_until || []).map((id) => this._st(id)).filter((t) => t?.state === 'active').map((t) => Date.parse(t.attributes.finishes_at)).filter(Number.isFinite);
      const until = isOv && ends.length ? (() => { const t = Math.min(...ends), d = new Date(t), td = new Date(), dd = Math.round((new Date(t).setHours(0, 0, 0, 0) - td.setHours(0, 0, 0, 0)) / 864e5);
        return ` until ${dd === 0 ? '' : dd === 1 ? 'tomorrow ' : d.toLocaleDateString(this._hass.locale?.language || [], { weekday: 'short' }) + ' '}${d.toLocaleTimeString(this._hass.locale?.language || [], { hour: '2-digit', minute: '2-digit' })}`; })() : '';
      go.querySelector('.rgs').textContent = !hasOv ? '' : isOv ? `override${until}` : 'automatic';
      go.querySelector('.rset').disabled = !Number.isFinite(n0.pct);
      go.querySelector('.rga').hidden = !hasOv || isOv; go.querySelector('.rgo2').hidden = hasOv && !isOv; go.querySelector('.rclr').hidden = !isOv;
      go.querySelector('.rgav').textContent = Number.isFinite(n0.pct) ? `${Math.min(100, Math.round(n0.pct))} %` : '–';
      go.querySelector('.rgv').textContent = Number.isFinite(n.pct) ? `${Math.min(100, Math.round(n.pct))} %` : '–';
      go.querySelector('[data-d="1"]').disabled = isOv ? tv.v >= tv.hi : !(n.pct < 99.5); go.querySelector('[data-d="-1"]').disabled = isOv ? tv.v <= tv.lo : !(n.pct > (n.bat || 0) + 0.5);
      const stops = Number.isFinite(n.lim) && n.pct > n.lim + 0.5, room = this._st(g.cheap_topup)?.state === 'on' && Number.isFinite(n.lim) && n.cap > 0 && n.pct < n.lim ? n.cap * (n.lim - Math.max(n.pct, n.bat)) / 100 : 0; // above the target: for cheap power, when topping up cheaply is on (cheap_topup)
      // one bar instead of sentences: the battery now, what this charge adds, the room above it for cheap power, the car's limit
      const pc = (v) => Math.max(0, Math.min(100, v)), b0 = pc(n.bat), b1 = pc(Math.min(n.pct, Number.isFinite(n.lim) ? n.lim : 100)), b2 = pc(Number.isFinite(n.lim) ? n.lim : b1);
      const tick = (v, t, cls) => `<i class="rk ${cls}" style="left:${v}%"><span>${t}</span></i>`;
      mc.querySelector('.rinfo').innerHTML = !Number.isFinite(n.pct) || !Number.isFinite(n.bat) ? '' : `<div class="rbar"><i class="r0" style="width:${b0}%"></i><i class="r1" style="left:${b0}%;width:${b1 - b0}%"></i><i class="r2" style="left:${b1}%;width:${room > 0.05 ? b2 - b1 : 0}%"></i>
          ${tick(b0, `${Math.round(n.bat)} %`, 'now')}${b1 - b0 >= 1 ? tick(b1, `${Math.round(b1)} %`, 'to') : ''}${b2 - b1 >= 4 ? tick(b2, `${Math.round(b2)} %`, 'lim') : ''}</div>
        <div class="rsum"><span>${Number.isFinite(n.kwh) ? `${n.kwh.toFixed(1)} kWh${n.kw > 0 && n.kwh > 0.05 ? ` · ${this._dur(n.kwh / n.kw * 60)}` : ''}` : ''}${stops ? ' · the car stops at its limit' : ''}</span>${room > 0.05 ? `<span class="rc">+${room.toFixed(1)} kWh ${Number.isFinite(awp) ? `below ${awp} ${pu.split('/')[0]}` : 'when cheap'}</span>` : ''}</div>`;
      // without an automation of your own: the target moved elsewhere, the charger's energy follows
      { const p = plan(), aim = `${key}|${p?.to}`, was = this._lastAim; this._lastAim = aim; if (key === 'ready' && Number.isFinite(p?.to) && was !== undefined && was !== aim) readyEnergy(p.to); }
    };
  }
  // block charging_cost: each of costs: (name, cost, energy, price; last_year: the same month a year ago, from HA's statistics),
  // folded away unless opened (the card keeps which)
  _evPartCost(c, el) {
    const g = this._config.ev.charger || {}; if (!(g.costs || []).length) return null;
    el.innerHTML = '<details class="evmore evcost"><summary>Charging cost</summary><div class="evgrid cost"></div></details>';
    const cd = el.querySelector('.evcost'), cg = el.querySelector('.cost'), cost = g.costs.map((x) => [x, this._evTile(cg, x.name, '', '', x.cost)]);
    // the same month last year, from HA's long-term statistics (kept for good when the sensor has a state class); nothing shown without it
    const lastYear = {}, fetchLY = async () => {
      for (const x of g.costs) {
        if (!x.last_year || !x.price || lastYear[x.price] !== undefined || !this._hass.callWS) continue; lastYear[x.price] = null;
        const now = new Date(), a = new Date(now.getFullYear() - 1, now.getMonth(), 1), b = new Date(now.getFullYear() - 1, now.getMonth() + 1, 1);
        try {
          const r = await this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: a.toISOString(), end_time: b.toISOString(), statistic_ids: [x.price], period: 'day', types: ['state', 'mean'] });
          const rows = (r && r[x.price]) || [], last = rows[rows.length - 1], v = last ? (Number.isFinite(last.state) ? last.state : last.mean) : NaN;
          if (Number.isFinite(v)) { lastYear[x.price] = { v, u: this._st(x.price)?.attributes?.unit_of_measurement || '', label: a.toLocaleDateString(this._hass.locale?.language || [], { month: 'short', year: 'numeric' }) }; c.redraw(); }
        } catch (e) { /* no statistics: nothing to compare with */ }
      }
    };
    cd.open = this._pref('cost') === '1'; cd.addEventListener('toggle', () => { this._pref('cost', cd.open ? '1' : '0'); if (cd.open) fetchLY(); }); if (cd.open) setTimeout(fetchLY);
    return () => { for (const [x, set] of cost) { const e = this._num(x.energy), ly = lastYear[x.price];
      set(this._fmt(x.cost), [e > 0 ? [this._fmt(x.energy), this._fmt(x.price) ? this._fmt(x.price) + '/kWh' : ''].filter(Boolean).join(' · ') : '', ly ? `${ly.label}: ${ly.v.toFixed(2)} ${ly.u}/kWh` : ''].filter(Boolean).join('\n')); } };
  }
  // block charger_settings: topping up cheaply after Ready by (cheap_topup), and the price limit (max_price), whatever the mode
  _evPartSettings(c, el) {
    const S = this._evShared(c), { g, num, eff, setP } = S;
    el.innerHTML = `<details class="evmore evset" hidden><summary>Settings</summary><div class="evsetb">
        <button type="button" class="cr c7sw evtop" role="switch"><span class="crl">Top up below price after Ready by<small>Charges on to the car's limit while the price is below the price limit</small></span><i class="tg"></i></button>
        <label class="rrow evprl"><span>Price limit<small>For Below price, and the top-up after Ready by</small></span><span class="evpin"><input type="number" class="mp2" step="0.5"> <i class="mpu2"></i></span></label>
        <label class="rrow evday"><span>Charge to every day<small class="evdays"></small></span><span class="evpin"><input type="number" class="rp2" min="0" max="100"> <i>%</i></span></label></div></details>`;
    const set = el.querySelector('.evset'), mp2 = el.querySelector('.mp2'), rp2 = el.querySelector('.rp2');
    // the daily target (ready_percent) - Charge to sets an override for this charge when there is an override helper
    rp2.addEventListener('change', () => { const a = this._st(g.ready_percent)?.attributes || {}, v = Math.round(parseFloat(rp2.value)); if (!Number.isFinite(v)) return;
      const to = Math.max(+a.min || 0, Math.min(+a.max || 100, v)); num(g.ready_percent, to); setP('rp', to); c.redraw(); });
    mp2.addEventListener('change', () => { const v = parseFloat(mp2.value); if (Number.isFinite(v)) { num(g.max_price, v); setP('awp', v); c.redraw(); } });
    set.querySelector('.evtop').addEventListener('click', (e) => { const st = this._st(g.cheap_topup); if (!st || st.state === 'unavailable') return;
      this._svc('homeassistant', st.state === 'on' ? 'turn_off' : 'turn_on', { entity_id: g.cheap_topup }); this._ok(e.currentTarget); });
    return () => {
      const tu = this._st(g.cheap_topup), mx = this._st(g.max_price), awp = +eff('awp', g.max_price), rp = g.ready_override && this._st(g.ready_percent); set.hidden = !tu && !mx && !rp;
      { const r = set.querySelector('.evday'); r.hidden = !rp; if (rp) { const a = rp.attributes || {}, v = +eff('rp', g.ready_percent), car = this._config.ev?.cars?.[this._evPlanCar()], lim = car ? this._carNow(car).target : NaN;
        rp2.step = +a.step || 5; set.querySelector('.evdays').textContent = `0 = the car's limit${Number.isFinite(lim) ? ` (${Math.round(lim)} %)` : ''}`; if (this.shadowRoot.activeElement !== rp2 && Number.isFinite(v)) rp2.value = v; } }
      { const b = set.querySelector('.evtop'), on = tu?.state === 'on'; b.hidden = !tu; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
      { const r = set.querySelector('.evprl'); r.hidden = !mx; if (mx) { set.querySelector('.mpu2').textContent = S.pu(); if (this.shadowRoot.activeElement !== mp2 && Number.isFinite(awp)) mp2.value = awp; } }
    };
  }
  // block charger_more: the groups more: names, then every other value of the charger's device
  _evPartMore(c, el) {
    const g = this._config.ev.charger || {};
    el.innerHTML = '<details class="evmore"><summary>More about the charger</summary><div class="evlist"></div></details>';
    const more = el.querySelector('.evmore'), draw = this._evMore(more, g.device || g.status, this._evGroups(g.more), []);
    more.addEventListener('toggle', () => draw()); return draw;
  }
  // the car: its picture (image: in the YAML - an image entity or a URL), what it can drive and
  // holds, the charge limit on the battery, and the few things worth a look - big and calm, like the car makers' own apps
  _carImage(c) {
    // image: an image entity (or any entity with a picture), a URL / path, or an icon (shown large instead); nothing is looked for
    if (!c.image || this._picOf(c.image) === 'icon') return null;
    return this._picOf(c.image) === 'url' ? c.image : this._picOf(c.image) === 'brand' ? this._brandSrc(c.image) || null : this._st(c.image)?.attributes?.entity_picture || null;
  }
  _fmtState(id) { const s = this._st(id); if (!s || ['unknown', 'unavailable'].includes(s.state)) return '–'; try { if (this._hass.formatEntityState) return this._hass.formatEntityState(s); } catch (e) { /* older HA */ }
    const u = s.attributes.unit_of_measurement; return u ? `${s.state} ${u}` : s.state; }
  // the car: its name and charge on top, its own picture large, the charge as a bar with its limit - then four tabs that each
  // say how that part of the car is (Charging, Climate, Doors, Car), and under them only what the chosen one is about, shown
  // rather than written: numbers with an icon, switches as round icons, the climate as a dial, the doors on a drawing of the
  // car from above. Grey is information, green charging, amber on, yellow needs you. controls: and settings: in the YAML
  // name their own (tab: charging | climate | doors | car, icon:, label:); by default MySkoda's names on the car's device.
  _evCarPane(pane, c, i, show) {
    const L = this._hass.locale?.language || [], nf = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString(L, { maximumFractionDigits: d, minimumFractionDigits: d }) : '–');
    const hm = (t) => new Date(t).toLocaleTimeString(L, { hour: '2-digit', minute: '2-digit' });
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    const CHEV = '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>';
    const h = this._hass, pid = (k) => (k && h.states[k] ? k : null); // an entity the YAML names, when HA has it
    const where = c.location || null, clim = c.climate || null;
    const TAB_NAMES = { charging: 'Charging', climate: 'Climate', doors: 'Doors', car: 'Car' }; // tabs: their order, the first shown first
    const TABS = [...new Set([...[].concat(c.tabs || []).map(String).filter((t) => TAB_NAMES[t]), ...Object.keys(TAB_NAMES)])].map((t) => [t, TAB_NAMES[t]]);
    // controls: big switches that act at once
    // kind: charging | climate | defrost says what a control is (its icon, word and tab); a climate entity is climate
    const CTL = (c.controls || []).map((x) => (typeof x === 'string' ? { entity: x } : x)).map((x) => ({ ...x, id: pid(x.entity) })).filter((x) => x.id);
    const KIND = new Map(CTL.map((x) => [x.id, x.kind === 'defrost' ? 'window_heating' : x.kind || (x.id.startsWith('climate.') ? 'climate' : '')]));
    const kindOf = (id) => KIND.get(id) || '';
    const CI = { climate: ['car_climate', 'car_climate_off', 'Climate', 'climate'], window_heating: ['car_defrost', 'car_defrost_off', 'Defrost', 'climate'], charging: ['car_charge_stop', 'car_charge_start', 'Charging', 'charging'] }; // icons by name: on, off
    for (const x of CTL) x.tab = x.tab || CI[kindOf(x.id)]?.[3] || 'car';
    // settings: round icon switches, in small groups
    const SET = (Array.isArray(c.settings) ? c.settings : [])
      .map((g) => ({ title: g.title || '', tab: g.tab || 'car', rows: (g.rows || []).map((r) => (typeof r === 'string' ? { entity: r } : r)).map((r) => ({ ...r, id: pid(r.entity) })).filter((r) => r.id && !r.id.startsWith('climate.')) })).filter((g) => g.rows.length);
    const nameOf = (r) => r.label || (this._st(r.id)?.attributes?.friendly_name || r.id).replace(new RegExp(c.name || '^$', 'i'), '').trim();
    // A command to the car takes minutes. What was pressed says it is on its way until the car's last operation (operation:)
    // reports it done or failed - the oldest waiting first, as one report comes for each - and the top says so while the car is
    // busy, with a command sent from anywhere. Kept on the card, so it outlives the window
    const OP = c.operation ? (typeof c.operation === 'string' ? { entity: c.operation } : c.operation) : null, list = (v, d) => [].concat(v ?? d).map(String);
    const opS = OP && { busy: list(OP.busy, 'in_progress'), done: list(OP.done, ['completed_success', 'completed_warning']), failed: list(OP.failed, 'error') };
    const ops = ((this._carOps ||= {})[i] ||= { pend: [], seen: null, flash: [] });
    // throttle: seconds the integration ignores a second command to the same control (MySkoda: 30) - a tap then waits, said so
    // want: whether what it sets has become what was asked - then it is done, whatever the car's own report says (or never says)
    const sent = (key, want) => { if (!OP) return true; const now = Date.now(), th = (+OP.throttle || 0) * 1000, last = (ops.last ||= {})[key];
      if (th && last && now - last < th) { ops.flash = ops.flash.filter((f) => f.key !== key).concat({ key, res: 'wait', left: Math.ceil((th - (now - last)) / 1000), until: now + 2500 }); opTick(); draw(); return false; }
      ops.last[key] = now; delete (ops.got ||= {})[key]; ops.pend = ops.pend.filter((p) => p.key !== key).concat({ key, t: now, want }); opTick(); draw(); return true; };
    const isOn = (id) => { const s = this._st(id)?.state; return !s || ['unavailable', 'unknown'].includes(s) ? null : id.startsWith('climate.') ? s !== 'off' : s === 'on'; }, flip = (id) => { const was = isOn(id); return () => was !== null && isOn(id) === !was; };
    const opTick = () => { if (ops.iv || !OP) return; ops.iv = setInterval(() => { if (!pane.isConnected || (!ops.pend.length && !ops.flash.length && !opBusy())) { clearInterval(ops.iv); ops.iv = null; } if (pane.isConnected) draw(); }, 1000); };
    const opBusy = () => { const s = OP?.entity && this._st(OP.entity), now = Date.now(), quiet = !ops.pend.length && Object.values(ops.got || {}).some((t) => now - t < 600e3); // what was asked is there: not waiting for a report that does not come
      return (!!s && !quiet && (opS.busy.includes(s.state) || entries(s).some((e) => opS.busy.includes(e.status)))) || !!ops.busyKeys?.length; };
    // while_unavailable: the integration makes a control unavailable while its command is on its way (MySkoda) - so a control
    // that goes unavailable while the car itself is not (its `battery` still has a value) is busy, and done when it is back;
    // one that has been unavailable since the card saw it first is not taken as a command
    const allKeys = () => [...CTL.map((x, k) => [`q:${k}`, x.id]), ...SET.flatMap((g, gi) => g.rows.map((r, ri) => [`set:${gi}:${ri}`, r.id])), ['temp', clim], ['lim', c.target]].filter(([, id]) => id);
    // which control sends which operation (operation.entities: { <its entity>: [operation names] }): then each one is known by
    // name - the right control shows it, after a reload too, and each answer goes to its own control
    const OPN = Object.fromEntries(Object.entries(OP?.entities || {}).map(([e, l]) => [e, list(l)]));
    const keysFor = (name) => { const ks = [], has = (id) => id && (OPN[id] || []).includes(String(name)); CTL.forEach((x, k) => { if (has(x.id)) ks.push(`q:${k}`); });
      SET.forEach((g, gi) => g.rows.forEach((r, ri) => { if (has(r.id)) ks.push(`set:${gi}:${ri}`); })); if (has(clim)) ks.push('temp'); if (has(c.target)) ks.push('lim'); return ks; };
    const entries = (s) => { const a = s.attributes || {}, seen = new Set(); // the last operation and the ones before it, each by its request, newest first
      return [{ request_id: a.request_id, operation: a.operation, status: a.status ?? s.state, error_code: a.error_code }, ...[].concat(a.history || [])]
        .map((e) => ({ ...e, status: String(e?.status ?? '').toLowerCase() })).filter((e) => e.request_id && !seen.has(e.request_id) && seen.add(e.request_id)); };
    const opRun = () => {
      if (!OP) return; const s = OP.entity ? this._st(OP.entity) : null, now = Date.now(); ops.busyKeys = [];
      const answer = (res, keys, err) => { const ks = keys.length ? keys : [ops.pend[0]?.key || null]; // by name, else the oldest waiting
        for (const k of ks) { ops.pend = ops.pend.filter((p) => p.key !== k); ops.flash.push({ key: k, res, err, until: now + (res === 'ok' ? 2500 : 8000) }); } };
      const es = s ? entries(s) : [];
      if (s && es.length) { // by request: each one's status, and what it was before
        ops.req ||= null; const first = ops.req === null; if (first) ops.req = {};
        for (const e of es) { const was = ops.req[e.request_id]; ops.req[e.request_id] = e.status;
          if (opS.busy.includes(e.status)) ops.busyKeys.push(...keysFor(e.operation));
          const res = opS.done.includes(e.status) ? 'ok' : opS.failed.includes(e.status) ? 'bad' : null;
          if (!first && res && was !== e.status) answer(res, keysFor(e.operation), e.error_code ? String(e.error_code) : ''); } }
      else if (s) { const a = s.attributes || {}, key = `${s.state}|${a.timestamp || s.last_changed}`; // no requests to tell apart: each new report answers the oldest
        if (ops.seen === null) ops.seen = key;
        else if (key !== ops.seen) { ops.seen = key; const res = opS.done.includes(s.state) ? 'ok' : opS.failed.includes(s.state) ? 'bad' : null; if (res) answer(res, [], a.error_code ? String(a.error_code) : ''); } }
      if (OP.while_unavailable) { const bs = c.battery && this._st(c.battery), carOk = !c.battery || (!!bs && !['unavailable', 'unknown'].includes(bs.state)), was = (ops.un ||= {});
        for (const [k, id] of allKeys()) { const st = this._st(id)?.state, un = st === 'unavailable' && carOk && (was[k] === 'ok' || was[k] === 'go' || ops.pend.some((p) => p.key === k));
          if (un) ops.busyKeys.push(k); else if (was[k] === 'go' && st && st !== 'unavailable') answer('ok', [k], '');
          was[k] = un ? 'go' : st && st !== 'unavailable' ? 'ok' : was[k] === 'go' ? 'go' : 'off'; } }
      for (const p of ops.pend.filter((q) => q.want?.())) { (ops.got ||= {})[p.key] = now; answer('ok', [p.key], ''); }
      ops.busyKeys = ops.busyKeys.filter((k) => !ops.got?.[k]);
      ops.pend = ops.pend.filter((p) => !ops.busyKeys.includes(p.key)); // once the car reports it on its way, its report is followed
      ops.flash = ops.flash.filter((f) => f.until > now);
      if (ops.pend.length || ops.flash.length || opBusy()) opTick();
    };
    const opTab = (key) => { const [k, a, b] = String(key).split(':'); return k === 'q' ? CTL[+a]?.tab : k === 'set' ? SET[+a]?.tab : k === 'temp' ? 'climate' : null; };
    const opEl = (key) => { const [k, a, b] = String(key).split(':'); return k === 'q' ? pane.querySelector(`.qs[data-k="${a}"]`) : k === 'set' ? pane.querySelector(`.c9t[data-g="${a}"][data-r="${b}"]`) : k === 'temp' ? pane.querySelector('.c9dial') : k === 'lim' ? pane.querySelector('.c7bar') : null; };
    const opDraw = () => {
      if (!OP) return; const mmss = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
      for (const e of pane.querySelectorAll('.opgo, .opok, .opbad')) e.classList.remove('opgo', 'opok', 'opbad');
      for (const e of pane.querySelectorAll('.c7l.oppend')) e.classList.remove('oppend');
      const say = (e, t) => { const sm = e?.querySelector('small, .out, .kt'); if (sm) set(sm, t); };
      for (const p of [...ops.pend, ...ops.busyKeys.filter((k) => !ops.pend.some((p) => p.key === k)).map((key) => ({ key }))]) { const e = opEl(p.key); if (e) { e.classList.add('opgo'); say(e, p.key === 'lim' ? `${e.querySelector('.kt')?.textContent.replace(/ ·.*/, '') || ''} · sending` : 'Sending to car…'); }
        const t = opTab(p.key); if (t) pane.querySelector(`.c7l[data-t="${t}"]`)?.classList.add('oppend'); }
      for (const f of ops.flash) { const e = f.key && opEl(f.key); if (e) { e.classList.add(f.res === 'ok' ? 'opok' : f.res === 'wait' ? 'opgo' : 'opbad'); say(e, f.res === 'ok' ? 'Done' : f.res === 'wait' ? `Wait ${f.left} s, then again` : 'Failed'); } }
      const s = OP.entity ? this._st(OP.entity) : null, up = pane.querySelector('.c7upd'), bad = ops.flash.find((f) => f.res === 'bad');
      const busySince = (ops.busyKeys || []).map((k) => Date.parse(this._st(allKeys().find(([kk]) => kk === k)?.[1])?.last_changed)).filter(Number.isFinite);
      const since = Math.min(...ops.pend.map((p) => p.t), ...busySince, s && opBusy() ? Date.parse(s.last_changed) || Infinity : Infinity);
      up.classList.toggle('opgo', Number.isFinite(since)); up.classList.toggle('opbad', !Number.isFinite(since) && !!bad);
      if (Number.isFinite(since)) set(up, `Sending to car · ${mmss(Date.now() - since)}`);
      else if (bad) set(up, `The car could not do it${bad.err ? ` (${bad.err})` : ''}`);
    };
    // numbers: an icon, the number, one word
    const STAT = {
      charging: [[c.charging_power, 'Power', 'car_power', 'live'], [c.remaining, 'To the limit', 'car_time_to_limit', 'min'], [c.battery_kwh, 'In the battery', 'car_battery_energy'], [c.charging_rate, 'Speed', 'car_charge_speed', 'live']],
      climate: [[c.climate_ready, 'Ready in', 'car_climate_ready', 'min']],
      car: [[where, 'Where', 'car_location', 'where'], [c.mileage, 'Odometer', 'car_odometer'], [c.mileage_yearly, 'Per year', 'car_per_year'], ['svc', 'Service', 'car_service', 'svc'], [c.inspection_km, 'Service in', 'car_service_in']],
    };
    for (const t in STAT) STAT[t] = STAT[t].map(([k, label, ic, kind]) => ({ id: k === 'svc' ? (c.inspection ? 'svc' : null) : pid(k), label, ic: this._ic(ic), kind })).filter((r) => r.id);
    // the doors, from above: which sensor is which part of the drawing
    const sides = ['front_left', 'front_right', 'rear_left', 'rear_right'];
    const D = c.doors || {}, PART = { bonnet: pid(D.bonnet), trunk: pid(D.trunk), sunroof: pid(D.sunroof), lights: pid(D.lights),
      ...Object.fromEntries(sides.flatMap((x) => [['door_' + x, pid(D['door_' + x])], ['window_' + x, pid(D['window_' + x])]])) };
    // MySkoda's status picture (the car from above, what is open drawn open) when it is there; else the drawing
    const statusPic = pid(c.status_image);
    const drawn = sides.some((x) => PART['door_' + x]), WORD = { bonnet: 'Bonnet', trunk: 'Boot', sunroof: 'Sunroof', ...Object.fromEntries(sides.flatMap((x) => [['door_' + x, `${x.replace('_', ' ')} door`], ['window_' + x, `${x.replace('_', ' ')} window`]])) };
    const openList = drawn ? Object.keys(WORD).filter((k) => PART[k]) : [];
    const listRows = drawn ? [] : (c.open || []).filter((id) => h.states[id]);
    const tabs = TABS.filter(([t]) => CTL.some((x) => x.tab === t) || SET.some((g) => g.tab === t) || STAT[t]?.length || (t === 'charging' && c.target) || (t === 'climate' && clim) || (t === 'doors' && (statusPic || drawn || listRows.length || c.locked)) || (t === 'car' && c.more));
    let cur = this._carTab?.[i] && tabs.some(([t]) => t === this._carTab[i]) ? this._carTab[i] : tabs[0]?.[0];
    const ctlHtml = (t) => (CTL.some((x) => x.tab === t) ? `<div class="c7ctl">${CTL.map((x, k) => (x.tab === t ? `<button type="button" class="qs" data-k="${k}"><ha-icon></ha-icon><span><b></b><small></small></span></button>` : '')).join('')}</div>`
      + (CTL.some((x) => x.tab === t && kindOf(x.id) === 'charging') ? '<p class="c9hint">Normally the car and the charger start and stop charging by themselves. Use this only to control the car directly.</p>' : '') : '');
    const statHtml = (t) => (STAT[t]?.length ? `<div class="c9stats">${STAT[t].map((r, k) => `<button type="button" class="c9s" data-t="${t}" data-v="${k}"><ha-icon icon="${r.ic}"></ha-icon><b></b><small>${esc(r.label)}</small></button>`).join('')}</div>` : '');
    // settings change how the car behaves, not what it does now: folded away under Settings at the bottom of the tab
    const setHtml = (t) => (!SET.some((g) => g.tab === t) ? '' : `<details class="c9adv"><summary class="cr"><ha-icon class="cri" icon="${this._ic('settings')}"></ha-icon><span class="crl">Settings</span><span class="crv"></span>${CHEV}</summary><div class="c9advb">${SET.map((g, gi) => (g.tab !== t ? '' : `${g.title ? `<h5>${esc(g.title)}</h5>` : ''}<div class="c9tog">${g.rows.map((r, ri) => `<button type="button" class="c9t" role="switch" data-g="${gi}" data-r="${ri}"><span><ha-icon icon="${esc(r.icon || this._ic('car_setting'))}"></ha-icon></span><small>${esc(nameOf(r))}</small></button>`).join('')}</div>`)).join('')}</div></details>`);
    const DOOR = (x, y, side) => `<line class="pt door" data-p="door_${x}" x1="${side * 62 + 100}" y1="${y}" x2="${side * 62 + 100}" y2="${y + 62}" style="transform-origin:${side * 62 + 100}px ${y}px"/>`;
    const WIN = (x, y, side) => `<line class="pt win" data-p="window_${x}" x1="${side * 52 + 100}" y1="${y + 8}" x2="${side * 52 + 100}" y2="${y + 46}"/>`;
    const carTop = `<svg class="c9top" viewBox="0 0 200 330" aria-hidden="true">
        <rect class="wh" x="30" y="58" width="10" height="40" rx="4"/><rect class="wh" x="160" y="58" width="10" height="40" rx="4"/><rect class="wh" x="30" y="232" width="10" height="40" rx="4"/><rect class="wh" x="160" y="232" width="10" height="40" rx="4"/>
        <path class="body" d="M70 14 Q100 6 130 14 Q160 22 162 60 L162 280 Q160 316 130 320 L70 320 Q40 316 38 280 L38 60 Q40 22 70 14Z"/>
        <path class="pt hood" data-p="bonnet" d="M48 70 Q52 26 100 22 Q148 26 152 70 Z"/>
        <path class="glass" d="M52 96 Q100 82 148 96 L140 128 Q100 120 60 128 Z"/><path class="glass" d="M60 254 Q100 262 140 254 L146 276 Q100 286 54 276 Z"/>
        <rect class="pt roof" data-p="sunroof" x="70" y="146" width="60" height="78" rx="10"/>
        <path class="pt boot" data-p="trunk" d="M50 286 Q100 296 150 286 L152 302 Q148 314 100 314 Q52 314 48 302 Z"/>
        <rect class="pt lamp" data-p="lights" x="52" y="18" width="18" height="6" rx="3"/><rect class="pt lamp" data-p="lights" x="130" y="18" width="18" height="6" rx="3"/>
        <rect class="pt lamp rear" data-p="lights" x="50" y="312" width="18" height="5" rx="2.5"/><rect class="pt lamp rear" data-p="lights" x="132" y="312" width="18" height="5" rx="2.5"/>
        ${WIN('front_left', 120, -1)}${WIN('front_right', 120, 1)}${WIN('rear_left', 186, -1)}${WIN('rear_right', 186, 1)}
        ${DOOR('front_left', 120, -1)}${DOOR('front_right', 120, 1)}${DOOR('rear_left', 186, -1)}${DOOR('rear_right', 186, 1)}
      </svg>`;
    const sec = (t) => `<section class="c7sec" data-t="${t}" role="tabpanel"${t === cur ? '' : ' hidden'}>
        ${t === 'charging' ? `${ctlHtml(t)}${statHtml(t)}${setHtml(t)}` : ''}
        ${t === 'climate' ? `${clim ? `<div class="c9dial"><button type="button" class="c7st c9big" data-d="-1" aria-label="Colder">−</button><div><b class="tv"></b><small class="out"></small></div><button type="button" class="c7st c9big" data-d="1" aria-label="Warmer">+</button></div>` : ''}${ctlHtml(t)}${statHtml(t)}${setHtml(t)}` : ''}
        ${t === 'doors' ? `${statusPic ? `<div class="c9car spic"><button type="button" class="c9lock"><ha-icon></ha-icon></button><img class="c9stat" alt="The car from above"></div>` : drawn ? `<div class="c9car"><button type="button" class="c9lock"><ha-icon></ha-icon></button>${carTop}</div>` : ''}<p class="c9say"></p>${listRows.length ? `<div class="c3list c7vals">${listRows.map((id, k) => `<button type="button" class="cr" data-o="${k}"><span class="crl">${esc((h.states[id].attributes.friendly_name || id).replace(new RegExp(c.name || '^$', 'i'), '').trim())}</span><span class="crv"></span>${CHEV}</button>`).join('')}</div>` : ''}${ctlHtml(t)}${setHtml(t)}` : ''}
        ${t === 'car' ? `${statHtml(t)}${ctlHtml(t)}${setHtml(t)}<p class="c9foot"></p><div class="c3list"><details class="evmore c3more"><summary class="cr"><span class="crl">More about the car</span><span class="crv"></span>${CHEV}</summary><div class="evlist"></div></details></div>` : ''}
      </section>`;
    pane.innerHTML = `<div class="car3 car7">
        <div class="c7head"><div class="c7t"><h3 class="c3name"></h3>
            <button type="button" class="c7sum"><span class="c7cell"><i></i></span><b></b><ha-icon class="c7bolt" icon="${this._ic('car_battery')}"></ha-icon></button>
            <p class="c7say"></p></div><span class="c7upd"></span></div>
        <button type="button" class="c7car" aria-label="The car"><img class="c7pic" alt=""><ha-icon class="c3none" icon="${this._ic('car_picture')}" hidden></ha-icon></button>
        <div class="c7bar" role="slider" aria-label="Charge limit" tabindex="0"><i class="f"></i><i class="k"></i><span class="kt"></span></div>
        <div class="c7looks" role="tablist">${tabs.map(([t, n]) => `<button type="button" class="c7l" role="tab" data-t="${t}" aria-selected="${t === cur}"><span class="c7li"><ha-icon></ha-icon><em data-badge hidden></em></span><b>${n}</b><small></small></button>`).join('')}</div>
        ${tabs.map(([t]) => sec(t)).join('')}
      </div>`;
    const q = (x) => pane.querySelector(x), set = (sel, t) => { const e = typeof sel === 'string' ? q(sel) : sel; if (e && e.textContent !== t) e.textContent = t; };
    const lift = Math.max(0, +c.image_lift || 0); if (lift) { q('.car7').style.setProperty('--lift', `${lift}px`); q('.car7').classList.add('lifted'); }
    const icon = (e, ic) => { if (e && e.getAttribute('icon') !== ic) e.setAttribute('icon', ic); };
    const tap = (sel, id) => q(sel)?.addEventListener('click', () => { const e = typeof id === 'function' ? id() : id; if (e) this._moreInfo(e); });
    tap('.c7sum', c.range); tap('.c7car', c.battery); tap('.c9lock', c.locked);
    // the charge limit: the knob on the bar, dragged (or the arrow keys); it snaps to the steps the car takes, and is set when let go
    { const bar = q('.c7bar'); let drag = null;
      const lims = () => { const a = this._st(c.target)?.attributes || {}; return { lo: +a.min || 50, hi: +a.max || 100, step: +a.step || 10 }; };
      const at = (x) => { const r = bar.getBoundingClientRect(), { lo, hi, step } = lims(); return Math.max(lo, Math.min(hi, Math.round((((x - r.left) / r.width) * 100) / step) * step)); };
      const show = (v) => { bar.style.setProperty('--lim', v / 100); bar.querySelector('.kt').textContent = `${v} %`; bar.setAttribute('aria-valuenow', v); };
      const put = (v) => { if (!/^(number|input_number)\./.test(c.target || '') || v === Math.round(this._num(c.target))) return; if (!sent('lim', () => Math.round(this._num(c.target)) === v)) return draw(); this._svc(c.target.split('.')[0], 'set_value', { entity_id: c.target, value: v }); this._ok(bar.querySelector('.k')); };
      bar.addEventListener('pointerdown', (e) => { const k = bar.querySelector('.k'); if (k.hidden || !/^(number|input_number)\./.test(c.target || '')) return; const kr = k.getBoundingClientRect();
        if (Math.abs(e.clientX - (kr.left + kr.width / 2)) > 36) return; drag = { v: Math.round(this._num(c.target)) }; bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); e.preventDefault(); });
      bar.addEventListener('pointermove', (e) => { if (drag) show((drag.v = at(e.clientX))); });
      const end = (e) => { if (!drag) return; const v = drag.v; drag = null; bar.classList.remove('drag'); this._noTap = Date.now(); put(v); };
      bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', () => { drag = null; bar.classList.remove('drag'); draw(); });
      bar.addEventListener('click', () => { if (Date.now() - (this._noTap || 0) > 400) this._moreInfo(c.battery); });
      bar.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0; if (!d) return; e.preventDefault();
        const { lo, hi, step } = lims(); const v = Math.max(lo, Math.min(hi, Math.round(this._num(c.target)) + d * step)); show(v); put(v); }); }
    // the tabs: the one chosen is kept for the car while the card lives
    q('.c7looks').addEventListener('click', (e) => { const b = e.target.closest('.c7l'); if (!b) return; cur = b.dataset.t; (this._carTab ||= {})[i] = cur;
      for (const x of pane.querySelectorAll('.c7l')) x.setAttribute('aria-selected', x.dataset.t === cur); for (const x of pane.querySelectorAll('.c7sec')) x.hidden = x.dataset.t !== cur; draw(); });
    const turn = (id, el) => { const st = this._st(id); if (!st || st.state === 'unavailable') return; const d = id.split('.')[0], on = d === 'climate' ? !['off', 'unknown'].includes(st.state) : st.state === 'on';
      this._svc(d === 'climate' ? 'climate' : 'homeassistant', on ? 'turn_off' : 'turn_on', { entity_id: id }); this._ok(el); };
    pane.addEventListener('click', (e) => {
      const qs = e.target.closest('.qs'), tg = e.target.closest('.c9t'), stp = e.target.closest('.c7st'), st9 = e.target.closest('.c9s'), pt = e.target.closest('.pt'), ol = e.target.closest('[data-o]');
      if (qs && !qs.disabled) { const x = CTL[+qs.dataset.k]; // charging: stop it while it charges, whatever the switch says
        if (!sent(`q:${qs.dataset.k}`, kindOf(x.id) === 'charging' && this._carNow(c).charging && this._st(x.id)?.state !== 'on' ? () => !this._carNow(c).charging : flip(x.id))) return;
        if (kindOf(x.id) === 'charging' && this._carNow(c).charging && this._st(x.id)?.state !== 'on') { this._svc('homeassistant', 'turn_off', { entity_id: x.id }); return this._ok(qs); } return turn(x.id, qs); }
      if (tg) { if (!sent(`set:${tg.dataset.g}:${tg.dataset.r}`, flip(SET[+tg.dataset.g].rows[+tg.dataset.r].id))) return; return turn(SET[+tg.dataset.g].rows[+tg.dataset.r].id, tg); }
      if (stp && stp.closest('.c9dial')) { const st = this._st(clim); if (!st || st.state === 'unavailable') return; const a = st.attributes, step = +a.target_temp_step || 0.5, t = (+a.temperature || 21) + step * +stp.dataset.d;
        const to = Math.max(+a.min_temp || 16, Math.min(+a.max_temp || 29.5, Math.round(t / step) * step)); if (!sent('temp', () => Math.abs(+this._st(clim)?.attributes?.temperature - to) < 1e-6)) return;
        this._svc('climate', 'set_temperature', { entity_id: clim, temperature: to }); this._ok(stp); return; }
      if (st9) { const r = STAT[st9.dataset.t][+st9.dataset.v], id = r.id === 'svc' ? c.inspection : r.id; if (id) this._moreInfo(id); return; }
      if (pt && PART[pt.dataset.p]) return this._moreInfo(PART[pt.dataset.p]);
      if (e.target.closest('.c9stat')) { const o = openList.find((k) => this._st(PART[k])?.state === 'on'); return this._moreInfo(o ? PART[o] : c.locked || statusPic); }
      if (ol) this._moreInfo(listRows[+ol.dataset.o]);
    });
    const more = q('.evmore'), moreDraw = more ? this._evMore(more, c.device || c.battery, this._evGroups(c.more), []) : () => {}; more?.addEventListener('toggle', () => moreDraw());
    const ago = (t) => { const m = (Date.now() - t) / 60000; return m < 1.5 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 24 * 60 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(L, { day: 'numeric', month: 'short' }); };
    const zone = () => { const ws = this._st(where); return !ws || ['unknown', 'unavailable'].includes(ws.state) ? '–' : ws.state === 'home' ? (h.states['zone.home']?.attributes?.friendly_name || 'Home') : ws.state === 'not_home' ? 'Away' : (h.states['zone.' + ws.state]?.attributes?.friendly_name || this._fmtState(where)); };
    // a number as [value, unit]: minutes as hours and minutes, the next inspection as days (or the date it gives)
    const stat = (r) => {
      if (r.kind === 'where') return [zone(), ''];
      if (r.kind === 'svc') { const ins = this._st(c.inspection), sd = ins?.state, du = String(ins?.attributes?.unit_of_measurement || '').toLowerCase(), nd = parseFloat(sd);
        if (Number.isFinite(nd) && /^(d|days?)$/.test(du)) return [nf(nd), nd === 1 ? 'day' : 'days'];
        const dd = /^\d{4}-\d{2}-\d{2}/.test(sd || '') ? new Date(sd.length === 10 ? sd + 'T12:00:00' : sd) : null; return dd && !isNaN(dd) ? [dd.toLocaleDateString(L, { day: 'numeric', month: 'short' }), String(dd.getFullYear())] : [this._fmtState(c.inspection), '']; }
      const st = this._st(r.id); if (!st || ['unknown', 'unavailable'].includes(st.state)) return ['–', ''];
      const n = parseFloat(st.state), u = st.attributes.unit_of_measurement || '';
      if (r.kind === 'min') { const t = Math.round(this._minLeft(r.id)); if (!(t > 0)) return ['–', '']; const hh = Math.floor(t / 60), mm = t % 60; return hh ? [`${hh}:${String(mm).padStart(2, '0')}`, 'h'] : [String(mm), 'min']; }
      return Number.isFinite(n) && /^-?[\d.]+$/.test(st.state) ? [nf(n, Math.abs(n) < 100 && n % 1 ? 1 : 0), u] : [this._fmtState(r.id), ''];
    };
    const img = q('.c7pic');
    const draw = () => { draw0(); opRun(); opDraw(); };
    const draw0 = () => {
      moreDraw();
      const n = this._carNow(c), bat = Number.isFinite(n.bat) ? Math.max(0, Math.min(100, n.bat)) : 0, lim = Number.isFinite(n.target) ? n.target : null, root = q('.car7');
      root.className = 'car3 car7' + (n.charging ? ' on' : n.plug ? ' mid' : '') + (Number.isFinite(n.bat) && n.bat < 20 ? ' low' : '');
      set('.c3name', c.name || 'Car');
      const up = this._st(c.updated)?.state, d = up && new Date(up); set('.c7upd', d && !isNaN(d) ? `Updated ${ago(d)}` : '');
      // the charge, in one line: how full, how far; then what it is doing
      root.style.setProperty('--bat', bat / 100); if (!q('.c7bar').classList.contains('drag')) q('.c7bar').style.setProperty('--lim', (lim ?? 100) / 100);
      set('.c7sum b', `${Number.isFinite(n.bat) ? nf(n.bat) + ' %' : '–'} · ${Number.isFinite(n.range) ? nf(n.range) + ' km' : '–'}`); q('.c7bolt').hidden = !n.charging;
      const end = n.charging && n.left > 0 ? hm(Date.now() + n.left * 60000) : '', to = lim != null ? `${Math.round(lim)} %` : 'full', cu = this._unlocked(c.cable_lock);
      set('.c7say', n.charging ? `Charging at ${nf(n.pw, 1)} kW${end ? `, ${to} at ${end}` : ''}` : n.plug ? `Plugged in, not charging${cu ? ' - the cable is not locked' : ''}` : 'Not plugged in');
      const pic = this._carImage(c), none = q('.c3none'); img.hidden = !pic; none.hidden = !!pic; if (pic && img.getAttribute('src') !== pic) img.src = pic;
      const ic = c.image && this._picOf(c.image) === 'icon' ? c.image : this._ic('car_picture'); if (none.getAttribute('icon') !== ic) none.setAttribute('icon', ic);
      { const bar = q('.c7bar'); if (!bar.classList.contains('drag')) { q('.c7bar .k').hidden = q('.c7bar .kt').hidden = lim == null; set('.c7bar .kt', lim != null ? `${Math.round(lim)} %` : ''); bar.setAttribute('aria-valuenow', lim ?? ''); } }
      // the tabs say how each part is: its icon, a word, a count of what is open on Doors
      const un = this._unlocked(c.locked), opn = drawn ? openList.filter((k) => this._st(PART[k])?.state === 'on') : listRows.filter((id) => this._st(id)?.state === 'on');
      const cl = this._st(clim), clOn = cl && !['off', 'unavailable', 'unknown'].includes(cl.state), tt = +cl?.attributes?.temperature;
      const TS = {
        charging: [this._ic(n.charging ? 'car_charging' : n.plug ? 'car_plugged_in' : 'car_unplugged'), n.charging ? `${nf(n.pw, 1)} kW` : n.plug ? 'Plugged in' : 'Unplugged', n.charging ? 'c7go' : cu ? 'c3alert' : ''],
        climate: [this._ic(clOn ? 'car_climate' : 'car_climate_off'), !cl ? '–' : clOn ? `${nf(tt, 1)}°` : 'Off', clOn ? 'c3on' : ''],
        doors: [this._ic(un ? 'car_unlocked' : 'car_locked'), un ? 'Unlocked' : opn.length ? 'Open' : un === null ? 'Closed' : 'Locked', un || opn.length ? 'c3alert' : ''],
        car: [this._ic(this._st(where)?.state === 'home' ? 'car_home' : 'car_away'), where ? zone() : c.mileage ? this._fmtState(c.mileage) : '', ''],
      };
      for (const b of pane.querySelectorAll('.c7l')) { const [ic, sub, cls] = TS[b.dataset.t]; icon(b.querySelector('ha-icon'), ic); set(b.querySelector('small'), sub); for (const x of ['c3on', 'c3alert', 'c7go']) b.classList.toggle(x, cls === x);
        const em = b.querySelector('em'), cnt = b.dataset.t === 'doors' ? opn.length + (un ? 1 : 0) : 0; em.hidden = !cnt; set(em, String(cnt)); }
      // only the chosen tab is filled
      const sc = q(`.c7sec[data-t="${cur}"]`); if (!sc) return;
      if (sc.querySelector('.c9dial')) { const out = this._num(c.outside_temperature); set(sc.querySelector('.c9dial .tv'), Number.isFinite(tt) ? `${nf(tt, 1)}°` : '–');
        set(sc.querySelector('.c9dial .out'), Number.isFinite(out) ? `${nf(out, 1)}° outside` : ''); sc.querySelector('.c9dial').classList.toggle('on', !!clOn); }
      for (const b of sc.querySelectorAll('.qs')) { const x = CTL[+b.dataset.k], st = this._st(x.id), k = kindOf(x.id), na = !st || st.state === 'unavailable';
        const on = !na && (x.id.startsWith('climate.') ? !['off', 'unknown'].includes(st.state) : st.state === 'on' || (k === 'charging' && n.charging)), [icOn, icOff, word] = CI[k] || ['control', 'control_off', ''], ic = [x.icon || this._ic(icOn), x.icon_off || x.icon || this._ic(icOff), word];
        if (k === 'charging') { // an action, said as one: Stop / Start charging; grey while no cable is in
          const off = na || (!n.plug && !on); icon(b.querySelector('ha-icon'), on ? ic[0] : ic[1]); set(b.querySelector('b'), on ? 'Stop charging' : 'Start charging');
          set(b.querySelector('small'), na ? 'Unavailable' : !n.plug && !on ? 'Not plugged in' : 'Overrides the car'); b.classList.remove('on'); b.disabled = off; b.setAttribute('aria-pressed', on); continue; }
        const sub = na ? 'Unavailable' : on ? 'On' : 'Off';
        icon(b.querySelector('ha-icon'), on ? ic[0] : ic[1]); set(b.querySelector('b'), x.label || ic[2] || nameOf(x)); set(b.querySelector('small'), sub); b.classList.toggle('on', on); b.disabled = na; b.setAttribute('aria-pressed', on); }
      for (const b of sc.querySelectorAll('.c9s')) { const r = STAT[cur][+b.dataset.v], [v, u] = stat(r), ws = r.kind === 'where' && this._st(where);
        b.hidden = v === '–' && (r.kind === 'min' || r.kind === 'live') || (r.kind === 'live' && !n.charging); // what only means something while it charges
        b.querySelector('b').innerHTML = `${esc(v)}${u ? `<span>${esc(u)}</span>` : ''}`; set(b.querySelector('small'), ws?.last_changed ? `Since ${hm(ws.last_changed)}` : r.label); }
      for (const b of sc.querySelectorAll('.c9t')) { const st = this._st(SET[+b.dataset.g].rows[+b.dataset.r].id), na = !st || st.state === 'unavailable', on = !na && st.state === 'on';
        b.classList.toggle('on', on); b.classList.toggle('na', na); b.disabled = na; b.setAttribute('aria-checked', on); }
      if (cur === 'doors') {
        const sp = sc.querySelector('.c9stat'), ss = sp && this._st(statusPic); // a new picture each time the car reports
        if (sp && ss?.attributes?.entity_picture) { const u = ss.attributes.entity_picture + (ss.attributes.entity_picture.includes('?') ? '&' : '?') + 's=' + encodeURIComponent(ss.state); if (sp.getAttribute('src') !== u) sp.src = u; }
        for (const el of sc.querySelectorAll('.pt')) { const id = PART[el.dataset.p]; el.classList.toggle('none', !id); el.classList.toggle('open', !!id && this._st(id)?.state === 'on'); }
        const lb = sc.querySelector('.c9lock'); if (lb) { lb.hidden = un === null; lb.classList.toggle('c3alert', !!un); icon(lb.querySelector('ha-icon'), this._ic(un ? 'car_unlocked' : 'car_locked')); }
        const words = drawn ? opn.map((k) => WORD[k]) : opn.map((id) => (this._st(id).attributes.friendly_name || id).replace(new RegExp(c.name || '^$', 'i'), '').replace(/\s*open$/i, '').trim().toLowerCase());
        const say = [un === null ? '' : un ? 'Unlocked' : 'Locked', words.length ? `${words.join(', ').replace(/^./, (ch) => (un === null ? ch.toUpperCase() : ch))} open` : 'all closed'].filter(Boolean).join(' · ');
        set(sc.querySelector('.c9say'), say.replace(/^./, (ch) => ch.toUpperCase())); sc.querySelector('.c9say').classList.toggle('c3alert', !!un || !!opn.length);
        for (const r of sc.querySelectorAll('[data-o]')) { const id = listRows[+r.dataset.o], o = this._st(id)?.state === 'on'; set(r.querySelector('.crv'), o ? 'Open' : 'Closed'); r.classList.toggle('c3alert', o); }
      }
      if (cur === 'car') set(sc.querySelector('.c9foot'), [pid(c.software) && `Software ${this._fmtState(pid(c.software))}`, pid(c.reachable) && (this._st(pid(c.reachable)).state === 'on' ? 'Online' : 'Offline')].filter(Boolean).join(' · '));
    };
    return draw;
  }
  _buildCover(c, own) {
    const b = own(document.createElement('button')); b.type = 'button'; b.className += ' cov' + (c.kind === 'window' ? ' win' : ''); this._at(b, c.at);
    // protected (a window): a tap only opens the sheet, opening needs a long press there
    this._hold(b, () => { if (c.protect) return this._coverSheet(c, this._room(c.room)); this._ok(b); this._toggleCover(c); }, () => this._coverSheet(c, this._room(c.room)));
    let door = null;
    if (c.door || c.room_door) { // a garage door drawn over the picture: solid when closed, a faint outline when open
      const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'door'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
      const pg = document.createElementNS(SVGNS, 'polygon'); svg.appendChild(pg); b.classList.add('hasdoor');
      pg.addEventListener('click', () => this._coverSheet(c, this._room(c.room)));
      this._world.appendChild(svg); door = { svg, pg };
    }
    this._world.appendChild(b); this._coverEls.push({ c, b, door });
  }
  // a garage door's shape: on the plan, or in its room's own picture
  _syncDoors() {
    const r = this._roomOpen;
    for (const { c, b, door } of this._coverEls || []) {
      if (!door) continue;
      // the door itself is always drawn as it really is (closed, open, moving) - on every tab, not only where it can be steered;
      // a tap on it only where its button is
      const pts = r ? (r.id === (c.door_room || 'garage') ? c.room_door : null) : c.door, show = !!pts;
      door.svg.style.display = show ? '' : 'none'; door.pg.style.pointerEvents = b.classList.contains('vis') ? '' : 'none';
      if (show) door.pg.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
    }
  }
  // a thing's name: name: in the configuration when written, otherwise HA's own name - the room's area for climate,
  // the device's name (as renamed in HA) for the rest, the entity's name when there is no device
  _itemName(it) {
    if (it.name) return it.name;
    const h = this._hass, ids = [it.entity, it.top, it.occupancy, ...[].concat(it.climate || [], (it.sensors || []).map((x) => x.entity), it.temperature || [], it.humidity || [], it.floor || [])].filter((x) => typeof x === 'string');
    const id = ids[0]; if (!id || !h) return '';
    const e = h.entities?.[id], d = e?.device_id ? h.devices?.[e.device_id] : null;
    if (it.type === 'climate') { const a = h.areas?.[e?.area_id || d?.area_id]; if (a?.name) return a.name; }
    // a device behind several things on the plan (e.g. the four inputs of one Shelly i4) is named by each thing's entity
    if (d && this._devUses(e.device_id) < 2) return d.name_by_user || d.name;
    return h.states[id]?.attributes?.friendly_name || id;
  }
  _devUses(dev) { // how many things on the plan use this device (counted once per hass entity registry)
    const h = this._hass;
    if (this._devUseFor !== h.entities) {
      this._devUseFor = h.entities; this._devUse = new Map();
      const seen = new Set();
      for (const t of this._config.tabs) for (const it of t.items) {
        if (!it.at) continue; const first = [it.entity, it.top, it.occupancy, ...[].concat(it.climate || [], (it.sensors || []).map((x) => x.entity), it.temperature || [])].find((x) => typeof x === 'string');
        if (!first || seen.has(first)) continue; seen.add(first);
        const d = h.entities?.[first]?.device_id; if (d) this._devUse.set(d, (this._devUse.get(d) || 0) + 1);
      }
    }
    return this._devUse.get(dev) || 0;
  }
  _room(id) { return id ? this._roomItems.find((r) => r.id === id) || { id, name: id, scenes: [] } : null; }
  // room chip: the last scene run in the room ("Custom" when a curtain moved afterwards); tap = scenes + every curtain in the room
  _buildRoomChip(r, own) {
    const cs = this._coverList.filter((c) => c.room === r.id && c.tab === r.tab && c.kind !== 'window');
    let at = r.at;
    if (!at) { if (!cs.length) { console.warn(`house-view-card: cover_room ${r.id} has no at and no curtains in its tab`); return; }
      at = [cs.reduce((a, c) => a + c.at[0], 0) / cs.length + 0.035, cs.reduce((a, c) => a + c.at[1], 0) / cs.length]; }
    const ch = own(document.createElement('div')); ch.className += ' croom'; this._at(ch, at);
    this._hold(ch, () => this._sceneSheet(r), () => this._sceneSheet(r));
    this._world.appendChild(ch); this._roomItems.push(r); r.ch = ch;
  }
  // ---------- bins (type: waste): one chip by the road with the bins of the next collection; tap = every bin, each marked out on its own ----------
  _buildWaste(it, own) {
    const el = own(document.createElement('div')); el.className += ' waste'; el.setAttribute('role', 'button'); el.tabIndex = 0; this._at(el, it.at, it.phone_at);
    el.addEventListener('click', () => this._wasteSheet(it)); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') this._wasteSheet(it); });
    this._world.appendChild(el); (this._wastes ||= []).push({ it, el });
  }
  // each bin: days to collection (the sensor), out (its input_boolean) and its name without the words all bins' names start with
  // the collection date: the sensor's date attribute when it has one, otherwise today + its days
  _ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  _wasteBins(it) {
    const h = this._hass, names = it.bins.map((b) => h.states[b.entity]?.attributes?.friendly_name || b.entity), ws = names.map((n) => n.split(/\s+/)); let p = 0;
    while (ws.length > 1 && ws.every((x) => x.length > p + 1 && x[p].toLowerCase() === ws[0][p].toLowerCase())) p++;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return it.bins.map((b, i) => {
      const s = h.states[b.entity], a = s?.attributes || {}, n = parseFloat(s?.state);
      let date = null, days = Number.isFinite(n) ? n : null;
      const raw = a.date ?? a.next_date ?? a.collection_date;
      if (raw) { const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(raw);
        if (!isNaN(d)) { d.setHours(0, 0, 0, 0); date = this._ymd(d); days = Math.round((d - today) / 86400000); } }
      if (!date && days != null) { const d = new Date(today); d.setDate(d.getDate() + days); date = this._ymd(d); }
      // out: an input_datetime holds the collection date the bin was put out for - out while that is still its next collection,
      // so nothing has to be reset (an outage or restart cannot leave it wrong); an input_boolean is simply on/off
      const fs = b.out ? h.states[b.out] : null, dom = b.out?.split('.')[0];
      const out = !fs ? false : dom === 'input_datetime' ? String(fs.state).slice(0, 10) === date : fs.state === 'on';
      return { entity: b.entity, flag: b.out, dom, s, date, days, out, icon: b.icon, color: b.color, name: b.name || a.name || ws[i].slice(p).join(' ') };
    });
  }
  _markBin(b, out) {
    if (b.dom === 'input_datetime') return this._svc('input_datetime', 'set_datetime', { entity_id: b.flag, date: out ? b.date : '2000-01-01' });
    this._svc('input_boolean', out ? 'turn_on' : 'turn_off', { entity_id: b.flag });
  }
  // the next collection and how urgent it is: later (dim), soon (the day before), now (the day before from red_from), done (all of them out)
  _wasteState(it) {
    // a bin collected today (0 days) was collected early in the morning: it is not the next collection any more
    const bins = this._wasteBins(it), known = bins.filter((b) => b.days != null && b.days >= 1), min = known.length ? Math.min(...known.map((b) => b.days)) : null;
    const next = known.filter((b) => b.days === min), [hh, mm] = String(it.red_from).split(':').map(Number), now = new Date();
    const late = now.getHours() * 60 + now.getMinutes() >= (hh || 0) * 60 + (mm || 0);
    const due = min === 1, waiting = next.filter((b) => !b.out);
    const level = min == null || !due ? 'later' : !waiting.length ? 'done' : late ? 'now' : 'soon';
    return { bins, next, min, level, waiting };
  }
  // the chip on the map is small: a bin's own icon/color (when written) reads better there than the integration's picture
  _binIcon(host, b, chip) {
    const pic = b.s?.attributes?.entity_picture;
    if (b.icon && (chip || !pic) && customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', b.icon); if (b.color) i.style.color = b.color; host.appendChild(i); return; }
    if (pic) { const im = document.createElement('img'); im.src = pic; im.alt = ''; host.appendChild(im); return; }
    if (customElements.get('ha-state-icon')) { const si = document.createElement('ha-state-icon'); si.hass = this._hass; si.stateObj = b.s; host.appendChild(si); return; }
    host.textContent = '🗑';
  }
  _renderWaste() {
    for (const { it, el } of this._wastes || []) {
      const st = this._wasteState(it), key = JSON.stringify([st.level, st.min, st.next.map((b) => [b.entity, b.out])]);
      if (el.dataset.k === key) continue; el.dataset.k = key;
      el.className = el.className.replace(/ (later|soon|now|done)\b/g, '') + ' ' + st.level; el.textContent = '';
      const ic = document.createElement('div'); ic.className = 'icons'; el.appendChild(ic);
      for (const b of st.next) { const d = document.createElement('span'); d.className = 'bin' + (b.out ? ' out' : ''); this._binIcon(d, b, true); ic.appendChild(d); }
      const t = document.createElement('span'); t.className = 'days'; t.textContent = st.min == null ? '–' : st.min === 1 ? 'tomorrow' : `${st.min} days`; el.appendChild(t);
      el.title = st.next.map((b) => b.name).join(', ');
    }
  }
  _wasteSheet(it) {
    const body = this._sheet(this._itemName(it) || 'Bins'), g = document.createElement('div'); g.className = 'bins'; body.appendChild(g);
    let last = '';
    const draw = () => {
      const st = this._wasteState(it), key = JSON.stringify(st.bins.map((b) => [b.days, b.out, b.date])); if (key === last) return; last = key; g.textContent = '';
      const ord = (b) => (b.days == null ? 999 : b.days === 0 ? 998 : b.days); // collected today: last
      for (const b of [...st.bins].sort((x, y) => ord(x) - ord(y))) {
        const r = document.createElement('div'); r.className = 'row2' + (b.days === 1 ? ' next' : '');
        const ic = document.createElement('span'); ic.className = 'bin'; this._binIcon(ic, b);
        const nm = document.createElement('span'); nm.className = 'nm'; nm.innerHTML = '<span></span><small></small>'; nm.firstChild.textContent = b.name;
        nm.lastChild.textContent = b.days == null ? 'unknown' : b.days === 0 ? 'today' : b.days === 1 ? 'tomorrow' : `in ${b.days} days`;
        r.append(ic, nm);
        if (b.flag && b.days !== 0) { // each bin is marked out on its own; not on its collection day (already collected)
          const tg = document.createElement('button'); tg.type = 'button'; tg.className = 'tg' + (b.out ? ' on' : '');
          tg.textContent = b.out ? 'Out ✓' : 'Mark as out'; tg.addEventListener('click', () => { this._ok(tg); this._markBin(b, !b.out); });
          r.appendChild(tg);
        }
        g.appendChild(r);
      }
    };
    draw(); this._sheetRenders.push(draw);
  }
  _buildMot(mo, own) {
    const el = own(document.createElement('div')); el.className += ' mot'; this._at(el, mo.at);
    el.innerHTML = '<div class="d"></div><span class="t"></span>';
    const id = mo.occupancy || mo.sensors[0]?.entity;
    this._hold(el, () => (mo.tap === 'more-info' ? this._moreInfo(id) : this._openMotion(mo)), () => this._moreInfo(id)); // tap: its window; hold: HA's dialog
    this._world.appendChild(el); this._motEls.push({ mo, el, t: el.querySelector('.t') });
  }
  // camera: a dot where it hangs, a line, and a live tile where you want it (tile: { at, width: % of the picture, aspect: auto | 16/9 })
  _buildCam(c, own) {
    const tileAt = c.tile?.at || c.at, dotAt = c.tile?.at ? c.at : null;
    if (dotAt) {
      const svg = own(document.createElementNS('http://www.w3.org/2000/svg', 'svg')); svg.setAttribute('class', 'camlines it'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
      svg.innerHTML = `<line x1="${dotAt[0]}" y1="${dotAt[1]}" x2="${tileAt[0]}" y2="${tileAt[1]}" stroke="#ffffffcc" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
      const dot = own(document.createElement('div')); dot.className += ' camdot'; this._at(dot, dotAt);
      this._world.append(svg, dot);
    }
    const t = own(document.createElement('div')); t.className += ' cam'; this._at(t, tileAt);
    if (c.tile?.width) t.style.width = c.tile.width + '%';
    t.style.aspectRatio = String(this._camAspect(c));
    t.innerHTML = '<div class="v"></div><div class="off"><svg viewBox="0 0 24 24" width="28" height="28"><path fill="currentColor" d="M3.27 2 2 3.27 4.73 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.82L21 17.18z"/></svg>Unavailable</div><span class="n"></span>';
    t.querySelector('.n').textContent = c.name || c.entity;
    if (c.show_name === false) t.querySelector('.n').remove();
    this._hold(t, () => { if (!this._camDown(c.entity)) this._camMax(c); }, () => this._moreInfo(c.entity));
    this._world.appendChild(t); this._camTiles.push({ c, t });
  }

  // ---------- tap ----------
  _bindTap(el, entityId, it = {}) {
    if (it.tap === 'none') { el.classList.add('notap'); el.tabIndex = -1; el.setAttribute('aria-disabled', 'true'); return; } // only shown: no tap, no hold (its dialog could turn it off)
    if (it.tap === 'turn-on') { // off, a tap turns it on; on, a tap or a hold shows its values - nothing here can turn it off, so never HA's own dialog
      const look = () => (it.window ? this._openWindow(it.window, entityId) : it.history ? this._openHistory(entityId, it, true) : this._openDevice(entityId, { readOnly: true }));
      const go = () => { const st = this._hass?.states[entityId]; if (st?.state === 'off') { this._svc('homeassistant', 'turn_on', { entity_id: entityId }); this._ok(el); } else if (st) look(); };
      this._hold(el, go, look); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); return; }
    let timer = null, held = false, down = false;
    const tap = () => (it.tap === 'device-page' ? this._devicePage(entityId) : it.tap === 'device' ? (it.history ? this._openHistory(entityId, it, false) : this._openDevice(entityId)) : it.tap === 'window' ? this._openWindow(it.window, entityId) : it.tap === 'media' ? this._mediaSheet(this._config.rooms.find((r) => r.id === it._room)?.media) : it.tap === 'more-info' ? this._moreInfo(entityId) : this._toggle(entityId));
    el.addEventListener('pointerdown', () => { down = true; held = false; timer = setTimeout(() => { held = true; if (it.history) this._openHistory(entityId, it, false); else this._moreInfo(entityId); }, 500); });
    el.addEventListener('pointerup', (e) => { clearTimeout(timer); if (down && !held) tap(); down = false; e.preventDefault(); });
    el.addEventListener('pointerleave', () => { clearTimeout(timer); down = false; });
    el.addEventListener('pointercancel', () => { clearTimeout(timer); down = false; });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  _toggle(id) {
    const dom = id.split('.')[0];
    if (['light', 'switch', 'fan', 'input_boolean', 'media_player', 'cover', 'lock', 'siren', 'humidifier', 'climate', 'automation'].includes(dom)) {
      if (dom === 'lock') return this._svc('lock', this._hass.states[id]?.state === 'locked' ? 'unlock' : 'lock', { entity_id: id });
      if (dom === 'media_player') return this._svc('media_player', 'media_play_pause', { entity_id: id });
      return this._svc(dom === 'light' ? 'light' : 'homeassistant', 'toggle', { entity_id: id });
    }
    if (dom === 'scene' || dom === 'script') return this._svc(dom, 'turn_on', { entity_id: id });
    if (dom === 'button' || dom === 'input_button') return this._svc(dom, 'press', { entity_id: id });
    return this._moreInfo(id);
  }

  // ---------- rooms ----------
  // A room is opened by tapping its floor on the plan. The house pack (manifest rooms) may hold the room's own render:
  // the same camera cropped to the room at a higher resolution, so every position on the plan is still right in it.
  _buildRooms(nightFilter) {
    const m = this._m, packs = new Map((m.rooms || []).map((r) => [r.id, r]));
    this._rooms = this._config.rooms.map((r) => { const pk = packs.get(r.id) || {}; return { ...r, outline: r.outline || pk.outline, crop: r.crop || pk.crop, pack: pk }; })
      .filter((r) => { const ok = Array.isArray(r.outline) && r.outline.length >= 3; if (!ok) console.warn(`house-view-card: room ${r.id} has no outline (house pack or outline:)`); return ok; });
    if (!this._rooms.length) return;
    for (const r of this._rooms) {
      const pk = r.pack; if (!pk.day && !pk.night) continue;
      const c = pk.room ? [0, 0, 1, 1] : r.crop || this._polyBox(r.outline), box = document.createElement('div'); box.className = 'rimg' + (pk.room ? ' top' : '');
      Object.assign(box.style, { left: c[0] * 100 + '%', top: c[1] * 100 + '%', width: (c[2] - c[0]) * 100 + '%', height: (c[3] - c[1]) * 100 + '%' });
      const ni = document.createElement('img'), di = document.createElement('img'); ni.alt = di.alt = ''; ni.style.filter = pk.night ? nightFilter : 'brightness(.38) saturate(.75)'; di.className = 'day'; di.style.opacity = this._day ?? 0;
      box.append(ni, di); r.imgs = { box, di, srcs: [[ni, pk.night || pk.day], [di, pk.day]] };
      for (const rl of pk.lights || []) { // the room's own light layers join the plan's: same light, same brightness and colour
        const g = this._glows.find((x) => x.l.entity === rl.entity); if (!g) continue;
        for (const image of [].concat(rl.image)) { const img = document.createElement('img'); img.className = 'layer'; img.alt = ''; box.appendChild(img); r.imgs.srcs.push([img, this._layerAt(img, image, pk.size)]); g.parts.push({ img, fid: g.parts[0]?.fid || null, cm: null }); }
      }
      this._world.appendChild(box);
    }
    const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'rhit'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
    for (const r of this._rooms) {
      const p = document.createElementNS(SVGNS, 'polygon'); p.setAttribute('points', r.outline.map((q) => q.join(',')).join(' '));
      p.addEventListener('pointerdown', () => this._roomPrep(r)); p.addEventListener('click', () => this._roomTap(r)); svg.appendChild(p);
    }
    this._world.appendChild(svg);
    // load the room pictures quietly after start, so a room opens (and grows out of the plan) with its picture ready
    setTimeout(() => { for (const r of this._rooms) if (r.imgs && !r.imgs.loaded) { for (const [img, src] of r.imgs.srcs) img.src = this._img(src); r.imgs.loaded = true; } }, 4000);
  }
  _polyBox(pts) { return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]; }
  // a point on the room's floor - or within tol of its outline (lamps on the walls, a marker that sits on a wall)
  _inRoom(pt, poly, tol = 0.005) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l));
      if (Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy) < tol) return true;
    }
    return false;
  }
  // plan position -> the room picture: back to the house (the plan is an orthographic view, so a height z picks the point),
  // then through the room camera. Lights use where their lamps are (house pack); a curtain or window near a wall sits on
  // that wall; room_at: [x, y] on an item wins.
  _planToWorld(r, at, z) {
    const [[a, b, c, d], [e, f, g, h]] = r.pack.plan, u = at[0] - c * z - d, v = at[1] - g * z - h, det = a * f - b * e;
    return [(u * f - b * v) / det, (a * v - u * e) / det, z];
  }
  _worldToRoom(r, w) { const q = r.pack.room.map((row) => row[0] * w[0] + row[1] * w[1] + row[2] * w[2] + row[3]); return [q[0] / q[2], q[1] / q[2]]; }
  _onWall(r, w, max = 1.2) {
    const F = r.pack.floor; if (!F) return null; let best = null;
    for (let i = 0, j = F.length - 1; i < F.length; j = i++) {
      const [ax, ay] = F[j], [bx, by] = F[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((w[0] - ax) * dx + (w[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
      const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(w[0] - px, w[1] - py), l = Math.hypot(dx, dy) || 1;
      if (d < max && (!best || d < best.d)) best = { d, p: [px, py], n: [-dy / l, dx / l] };
    }
    if (!best) return null;
    const cx = F.reduce((a, q) => a + q[0], 0) / F.length, cy = F.reduce((a, q) => a + q[1], 0) / F.length; // normal pointing into the room
    if (best.n[0] * (cx - best.p[0]) + best.n[1] * (cy - best.p[1]) < 0) best.n = [-best.n[0], -best.n[1]];
    return best;
  }
  _placeInRoom(r) {
    const lit = new Map((r.pack.lights || []).map((l) => [l.entity, l]));
    for (const { el } of this._els) {
      if (!el.classList.contains('vis') || el._roomItem) continue; const it = el._hv, l = it.type === 'light' && lit.get(it.entity);
      if (l && l.inside === false) { el.classList.remove('vis'); continue; } // its lamps are in the next room
      if (el._plan) { this._at(el, el._ra); continue; } // already placed (Simple / All again)
      const plan = el._hvAt?.[0] || [parseFloat(el.style.left) / 100, parseFloat(el.style.top) / 100]; // its point on the plan, not where a phone shows it
      let ra = it.room_at || (l && l.at);
      if (!ra) {
        const w = this._planToWorld(r, plan, it.z ?? 1), wall = it.type === 'cover' && it.z == null && this._onWall(r, w);
        // a curtain stands on the floor just inside its wall, so it reads as hanging in front of the window, not in the wall
        ra = this._worldToRoom(r, wall ? [wall.p[0] + wall.n[0] * 0.2, wall.p[1] + wall.n[1] * 0.2, r.pack.floor_z ?? 0] : w);
      }
      el._plan = [el.style.left, el.style.top]; el._ra = ra; this._at(el, ra);
    }
  }
  // markers never cover each other: push overlapping ones apart a little (on screen size, after layout)
  _spreadRoom() {
    const r = this._roomOpen; if (!r) return;
    const wr = this._world.getBoundingClientRect(); if (!wr.width) return;
    const ms = this._els.map(({ el }) => el).filter((el) => el.classList.contains('vis') && el.style.left).map((el) => {
      const b = el.getBoundingClientRect(), a = el._ra || [parseFloat(el.style.left) / 100, parseFloat(el.style.top) / 100];
      return { el, x: a[0] * wr.width, y: a[1] * wr.height, w: b.width / 2 + 3, h: b.height / 2 + 3, fixed: !!(el._hv?.room_at || el._roomItem) };   // placed by hand: stays put
    });
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
        const a = ms[i], b = ms[j], dx = b.x - a.x, dy = b.y - a.y, ox = a.w + b.w - Math.abs(dx), oy = a.h + b.h - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue; moved = true; // boxes overlap: move apart along the shorter way out
        if (a.fixed && b.fixed) continue; // both where they were put: leave them
        const fa = a.fixed ? 0 : b.fixed ? 1 : 0.5, fb = 1 - fa; // only what was placed automatically moves out of the way
        if (ox < oy) { const s = (dx >= 0 ? 1 : -1) * ox; a.x -= s * fa; b.x += s * fb; } else { const s = (dy >= 0 ? 1 : -1) * oy; a.y -= s * fa; b.y += s * fb; }
      }
      if (!moved) break;
    }
    for (const m of ms) this._at(m.el, [m.x / wr.width, m.y / wr.height]);
  }
  _areaOf(id) { const h = this._hass, e = h?.entities?.[id]; return e ? e.area_id || h.devices?.[e.device_id]?.area_id : null; }
  _itemKey(it) { return it.entity || it.top || it.climate?.[0] || it.sensors?.[0]?.entity || it.occupancy || it.id || ''; }
  _itemIds(it) {
    // the charger or a car: everything its window shows (its costs, its session, the car's values) is on the picture with it
    const ev = it.type === 'ev' && this._config.ev, part = ev && (it.show === 'charger' ? ev.charger : it.show === 'car' ? ev.cars?.[+it.car || 0] : null);
    const walk = (v, out) => { if (typeof v === 'string') { if (/^[a-z_]+\.[a-z0-9_]+$/.test(v) && this._hass?.states[v]) out.push(v); } else if (Array.isArray(v)) v.forEach((x) => walk(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => walk(x, out)); return out; };
    return [it.entity, it.top, it.bottom, it.occupancy, ...(it.climate || []), ...(it.temperature || []), ...(it.humidity || []), ...(it.floor || []), ...(it.co2 || []), ...((it.sensors || []).map((x) => x.entity)), ...(part ? walk(part, []) : [])].filter(Boolean); }
  // A room's pictures (day, night, its light layers) are fetched quietly after the house is shown, one room at a time, and
  // decoded when a finger touches its floor - so the room grows in smoothly instead of stuttering while pictures arrive.
  _roomLoad(r) { if (r.imgs && !r.imgs.loaded) { for (const [img, src] of r.imgs.srcs) { img.decoding = 'async'; img.src = this._img(src); } r.imgs.loaded = true; } }
  _roomPrep(r) {
    this._roomLoad(r); if (!r.imgs) return Promise.resolve();
    const want = r.imgs.srcs.map(([img]) => img).filter((img) => !img.classList.contains('layer') || img.classList.contains('lit'));
    return Promise.all(want.map((img) => img.decode().catch(() => {})));
  }
  _preloadRooms() {
    const list = (this._rooms || []).filter((r) => r.imgs && !r.imgs.loaded); let i = 0;
    const next = () => { const r = list[i++]; if (!r || !this.isConnected) return; this._roomLoad(r); setTimeout(next, 700); };
    setTimeout(next, 4000);
  }
  // a tap on a room: on a phone, in a tab with lamps in it, the room's lamps as big tiles (the lamps on the plan are too small to hit
  // and the room took the tap); else the room
  _roomTap(r) { const l = this._compact ? this._roomLamps(r) : []; if (l.length) this._openLights(r); else this._openRoomSoon(r); }
  // what may leave the house while it is unavailable (a plug taken out of the wall: the Christmas tree, an ice maker): its entity
  // carries the label ui.hide_unavailable_label in HA, or the item says hide_unavailable: true. Anything else unavailable stays
  // in sight - that is a fault to see
  _gone(it) {
    const id = it.entity || this._itemIds(it)[0]; if (!id) return false;
    const s = this._hass?.states[id]; if (s && s.state !== 'unavailable') return false;
    return it.hide_unavailable === true || this._seasonal(id);
  }
  _seasonal(id) { const lb = this._config.ui.hide_unavailable_label; return !!lb && this._labels(id).includes(lb); }
  // an entity's labels and its device's, as HA's frontend has them (hass.entities, hass.devices) - as the warnings' exclude_label
  _labels(id) { const h = this._hass, e = h?.entities?.[id], d = e?.device_id ? h?.devices?.[e.device_id] : null; return [...(e?.labels || []), ...(d?.labels || [])]; }
  // a room's name: its HA area's (areas': joined), else its name: in the YAML, else its id
  _roomName(r) { return [].concat(r.area || []).map((a) => this._hass?.areas?.[a]?.name).filter(Boolean).join(' · ') || r.name || r.id; }
  _roomLamps(r) { const t = this._config.tabs.find((x) => x.id === this._mode); return (t?.items || []).filter((it) => it.type === 'light' && it.entity && !this._gone(it) && this._inRoom(this._compact && it.phone_at || it.at, r.outline)); }
  async _openLights(r) {
    const l = this._roomLamps(r); if (!l.length) return;
    (await this._win()).openWindow(this, r.id, { title: this._roomName(r), blocks: [{ type: 'lamps', room: r.id, items: l.map((it) => ({ entity: it.entity, name: this._itemName(it), icon: it.icon })) }] }, l[0].entity, { key: () => `lights:${r.id}` });
  }
  _openRoomSoon(r) { // wait for the pictures (at most a third of a second), then open
    if (this._opening) return; this._opening = true;
    Promise.race([this._roomPrep(r), new Promise((ok) => setTimeout(ok, 350))]).then(() => { this._opening = false; this._openRoom(r); });
  }
  // Where one is - the open room and the open window - is part of the address (#room=<id>&sheet=<what>): the back button
  // steps out of them, and coming back to the dashboard from another page (a device's, say) opens them again, as the
  // dashboard may be built anew meanwhile. A window that can be opened again by name has a key: window:<name>, ev:<tab>,
  // device:<entity>, scenes:<room>, warnings; any other window closes on the way back.
  _navParse() { const p = new URLSearchParams(location.hash.slice(1)); return { room: p.get('room'), sheet: p.get('sheet') }; }
  _navSoon() { if (this._navQ) return; this._navQ = true; queueMicrotask(() => { this._navQ = false; this._syncNav(); }); } // the steps of one tap become one
  _syncNav() {
    if (!this._card || !this.isConnected) return;
    // history.go() lands later: one more step meanwhile would count from where it starts, and the two together could go back past
    // what this card added - out of the dashboard. So it waits until the first has landed, then sets the history right
    if (this._navGoing) { this._navAgain = true; return; }
    const room = this._roomOpen?.id || null, sheet = this._sheetEl ? this._sheetKey || null : null, p = new URLSearchParams();
    if (room) p.set('room', room); if (sheet) p.set('sheet', sheet);
    const want = p.toString(), now = location.hash.slice(1); if (want === now) return;
    const url = location.href.split('#')[0] + (want ? `#${want}` : ''), hs = history.state, ours = !!hs?.hv, d = ours ? hs.hvN || 0 : 0, d2 = (room ? 1 : 0) + (sheet ? 1 + (this._sheetStack?.length || 0) : 0);
    if (ours && d2 < d) { this._popSkip = url; this._navGoing = true; history.go(d2 - d); return; } // out of what this card opened: take back the steps it added
    if (d2 > d) { history.pushState({ hv: 1, hvN: d2 }, '', url); return; } // one step in: one step back leaves it
    history.replaceState(ours ? { hv: 1, hvN: d2 } : hs, '', url); // another room or window at the same depth, or under a dialog of HA's
  }
  _onPop = () => {
    const u = this._popSkip; if (u) { this._popSkip = null; this._navGoing = false; if (location.href !== u) history.replaceState(history.state, '', u);
      if (this._navAgain) { this._navAgain = false; this._syncNav(); } return; }
    this._fromUrl(false);
  };
  // Home Assistant's own navigation (a link, a notification's tap) sets a new address and says so, with no popstate: on this
  // dashboard's own page, the room and window in it open
  _onNavigate = () => { if (location.pathname === this._page && !this._navGoing) this._fromUrl(false); };
  _fromUrl(quiet) {
    if (!this._rooms || !this._card) return;
    const { room: id, sheet } = this._navParse(), r = id ? this._rooms.find((x) => x.id === id) : null;
    if (r && this._roomOpen !== r) { this._closeSheet(); this._closeCPanel?.(); if (this._roomOpen) this._closeRoom(true); this._openRoom(r, quiet); }
    else if (!r && this._roomOpen) { this._closeSheet(); this._leaveRoom(true); }
    if (sheet && sheet !== (this._sheetEl && this._sheetKey)) this._openKey(sheet);
    else if (!sheet && this._sheetEl && this._sheetKey) this._closeSheet();
  }
  _openKey(k) {
    const i = k.indexOf(':'), t = i < 0 ? k : k.slice(0, i), a = i < 0 ? '' : k.slice(i + 1);
    if (t === 'window') { const j = a.indexOf(':'), w = j < 0 ? a : a.slice(0, j); if (this._config.windows?.[w]) return this._openWindow(w, null, j < 0 ? undefined : a.slice(j + 1)); } // window:<name>[:<tab>]
    if (t === 'ev' && this._config.ev) return this._evSheet(a === 'charger' ? a : +a);
    if (t === 'device' && this._hass?.states[a]) return this._openDevice(a);
    if (t === 'history' && this._hass?.states[a]) { const it = this._itemOf(a); return it?.history ? this._openHistory(a, it, it.tap === 'turn-on') : this._openDevice(a); } // history:<entity>
    if (t === 'motion') { const m = this._motEls?.find((x) => [x.mo.occupancy, ...x.mo.sensors.map((y) => y.entity)].includes(a)); if (m) return this._openMotion(m.mo); } // motion:<its first entity>
    if (t === 'climate') { const [id, tb] = a.split(':'), m = this._climates?.find((x) => x.it.climate[0] === id || x.it.temperature[0] === id); if (m) return this._openClimate(m.it, tb); } // climate:<its first entity>[:<tab>]
    if (t === 'scenes') { const r = this._roomItems.find((x) => x.id === a); if (r) return this._sceneSheet(r); } // scenes:<cover_room>
    if (t === 'lights') { const r = this._rooms.find((x) => x.id === a); if (r) return this._openLights(r); } // lights:<room>
    if (t === 'warnings' && this._warnList?.length) return this._warnSheet();
  }
  _openRoom(r, quiet) {
    if (this._cpanel) return this._closeCPanel(); // a tap beside an open panel only closes it
    if (this._sheetEl) return;
    const anim = !quiet && this._animOk(r), wr0 = anim && this._world.getBoundingClientRect();
    const planPts = anim && this._planPts(r, wr0); // the room on the plan, on screen
    this._roomAll = false; // every room opens simple
    this._roomOpen = r; this._card.classList.add('roomview'); this._modes.classList.add('inroom'); this._card.classList.toggle('roomtop', !!r.pack.room);
    if (r.imgs) { this._roomLoad(r); r.imgs.box.classList.add('on'); }
    if (r.pack.room) { // its own camera straight above the room: the whole picture, every marker moved to where it is in it
      this._view = { width: r.pack.size[0], height: r.pack.size[1] }; this._crop = { min: [0, 0, 1, 1], max: [0, 0, 1, 1] };
    } else { // no render of its own: zoom into the plan
      const b = this._polyBox(r.outline), mg = 0.01, max = r.crop || [Math.max(0, b[0] - 0.04), Math.max(0, b[1] - 0.04), Math.min(1, b[2] + 0.04), Math.min(1, b[3] + 0.04)];
      this._crop = { min: [Math.max(b[0] - mg, max[0]), Math.max(b[1] - mg, max[1]), Math.min(b[2] + mg, max[2]), Math.min(b[3] + mg, max[3])], max };
    }
    this._applyVis(); if (r.pack.room) this._placeInRoom(r);
    this._buildRoomPanel(r); this._layout(); this._render(); this._armIdle();
    this._spreadRoom();
    if (anim) { r._planPts = planPts; const rp = this._roomPts(r); this._morph(this._fit(rp, planPts), null, null, this._clipPolys(this._stage, rp)); for (const ms of [560, 1200]) setTimeout(() => this._labFlip(), ms); } // grow out of its floor on the plan
    this._navSoon();
  }
  // ---------- room transition ----------
  // The room picture grows out of the room's floor on the plan, turning as it goes (and back on the way out). One CSS
  // transform on the stage - the browser moves a finished layer, so it costs next to nothing on the tablet.
  _animOk(r) { return !!r.pack.room && !!r.pack.floor && !!r.pack.plan && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; }
  // the room's outline at the top of its walls in the room picture, on screen - the same line as its tap zone on the plan
  _roomPts(r) {
    const wr = this._world.getBoundingClientRect(), z = (r.pack.floor_z ?? 0) + 2.84;
    return r.pack.floor.map(([x, y]) => { const q = this._worldToRoom(r, [x, y, z]); return [wr.x + q[0] * wr.width, wr.y + q[1] * wr.height]; });
  }
  // the same points on the plan, through the plan's own camera: point for point the same outline, whatever its tap zone looks like
  _planPts(r, wr) {
    const z = (r.pack.floor_z ?? 0) + 2.84, [P, Q] = r.pack.plan;
    return r.pack.floor.map(([x, y]) => [wr.x + (P[0] * x + P[1] * y + P[2] * z + P[3]) * wr.width, wr.y + (Q[0] * x + Q[1] * y + Q[2] * z + Q[3]) * wr.height]);
  }
  // clip the picture to the room itself (its outline, then grown far past the edges) - CSS animates a polygon with the same points
  _clipPolys(el, pts) {
    const b = el.getBoundingClientRect(), loc = pts.map(([x, y]) => [x - b.x, y - b.y]);
    const cx = loc.reduce((a, p) => a + p[0], 0) / loc.length, cy = loc.reduce((a, p) => a + p[1], 0) / loc.length;
    const poly = (ps) => `polygon(${ps.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
    return [poly(loc), poly(loc.map(([x, y]) => [cx + (x - cx) * 12, cy + (y - cy) * 12]))];
  }
  // the affine map (turn, scale, the plan's tilt, move) that best puts points a onto points b: b = A a + t. Both are the
  // same flat outline at the top of the walls, seen straight down in the room and at an angle on the plan, so it fits exactly
  _fit(a, b) {
    const n = a.length, ma = [0, 1].map((i) => a.reduce((s, p) => s + p[i], 0) / n), mb = [0, 1].map((i) => b.reduce((s, p) => s + p[i], 0) / n);
    let sxx = 0, sxy = 0, syy = 0, ux = 0, uy = 0, vx = 0, vy = 0;
    for (let i = 0; i < n; i++) {
      const x = a[i][0] - ma[0], y = a[i][1] - ma[1], u = b[i][0] - mb[0], v = b[i][1] - mb[1];
      sxx += x * x; sxy += x * y; syy += y * y; ux += u * x; uy += u * y; vx += v * x; vy += v * y;
    }
    const det = sxx * syy - sxy * sxy || 1;
    const A = (ux * syy - uy * sxy) / det, C = (uy * sxx - ux * sxy) / det, B = (vx * syy - vy * sxy) / det, D = (vy * sxx - vx * sxy) / det;
    return { a: A, b: B, c: C, d: D, tx: mb[0] - A * ma[0] - C * ma[1], ty: mb[1] - B * ma[0] - D * ma[1] };
  }
  // CSS transform for an element at screen rect s (origin at its top-left) that maps screen point p to A p + t
  _xf(f, s) { return `matrix(${f.a}, ${f.b}, ${f.c}, ${f.d}, ${f.a * s.x + f.c * s.y + f.tx - s.x}, ${f.b * s.x + f.d * s.y + f.ty - s.y})`; }
  _stageXf(f) { return this._xf(f, this._stage.getBoundingClientRect()); }
  _morph(from, to, done, clip) {
    const st = this._stage.style; clearTimeout(this._morphT);
    st.transformOrigin = '0 0'; st.willChange = 'transform, clip-path'; st.transition = 'none'; // its own layer while it moves: drawn once, then only scaled
    st.transform = from ? this._stageXf(from) : ''; st.clipPath = clip ? clip[0] : '';
    void this._stage.offsetWidth; // start from there
    st.transition = 'transform .5s cubic-bezier(.2, .7, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1)'; st.transform = to ? this._stageXf(to) : ''; if (clip) st.clipPath = clip[1];
    this._morphT = setTimeout(() => { st.transition = ''; st.clipPath = ''; st.willChange = ''; if (!done) st.transform = ''; done?.(); if (done) { st.transition = 'none'; st.transform = ''; } }, 520);
  }
  // back to the plan: the plan is put back at once under a copy of the room picture, and the copy shrinks into the
  // room's floor on the plan, turning, and fades out as it lands - no wait and no flash at the end
  _leaveRoom(fromUrl) {
    const r = this._roomOpen; if (!r) return;
    if (!this._animOk(r)) return this._closeRoom(fromUrl);
    const from = this._roomPts(r), sr = this._stage.getBoundingClientRect(), cr = this._card.getBoundingClientRect();
    const ghost = this._stage.cloneNode(true);
    Object.assign(ghost.style, { position: 'absolute', left: sr.left - cr.left + 'px', top: sr.top - cr.top + 'px', width: sr.width + 'px', height: sr.height + 'px',
      margin: '0', background: 'transparent', transform: 'none', transformOrigin: '0 0', zIndex: 4, pointerEvents: 'none', willChange: 'transform, opacity' });
    this._card.appendChild(ghost);
    this._closeRoom(fromUrl);
    const to = this._planPts(r, this._world.getBoundingClientRect());
    const f = this._fit(from, to);
    const loc = from.map(([x, y]) => [x - sr.x, y - sr.y]), cx = loc.reduce((a, p) => a + p[0], 0) / loc.length, cy = loc.reduce((a, p) => a + p[1], 0) / loc.length;
    const poly = (ps) => `polygon(${ps.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
    ghost.style.clipPath = poly(loc.map(([x, y]) => [cx + (x - cx) * 12, cy + (y - cy) * 12]));
    void ghost.offsetWidth;
    ghost.style.clipPath = poly(loc); // ends as exactly the room, on its tap zone
    ghost.style.transition = 'transform .5s cubic-bezier(.3, .1, .2, 1), clip-path .5s cubic-bezier(.5, 0, .5, 1), opacity .2s ease-in .32s';
    ghost.style.transform = this._xf(f, sr); ghost.style.opacity = '0';
    setTimeout(() => ghost.remove(), 560);
  }

  _closeRoom(fromUrl) {
    const r = this._roomOpen; if (!r) return;
    this._roomOpen = null; this._card.classList.remove('roomview', 'roomtop'); this._modes.classList.remove('inroom'); r.imgs?.box.classList.remove('on'); this._view = null;
    for (const { el } of this._els) if (el._plan) { el.style.left = el._plan[0]; el.style.top = el._plan[1]; el._plan = null; el._ra = null; if (el._hvAt) this._at(el, ...el._hvAt); }
    const pn = this._rpanel; this._rpanel = null; this._roomShown = null; this._card.style.padding = ''; this._rshow?.remove(); this._rshow = null;
    if (pn && this._animOk(r)) { pn.classList.add('out'); setTimeout(() => pn.remove(), 460); } else pn?.remove(); // slides out as the room shrinks back
    this._setupCrop(); this._applyVis(); this._layout();
    this._navSoon();
  }
  // which markers show: the tab's - or, in a room, everything placed on its floor, each thing once (the first tab that has it)
  _applyVis() { this._applyVis0(); this._syncDoors?.(); }
  _applyVis0() {
    const r = this._roomOpen;
    if (!r) { for (const { tab, el } of this._els) el.classList.toggle('vis', tab === this._mode); return; }
    const seen = new Map(); this._roomShown = new Set(); const areas = [].concat(r.area || []); let extra = false;
    for (const { el } of this._els) {
      const it = el._hv, pl = el._hvAt ? el._hvAt[0].map((v) => v * 100 + '%') : el._plan || [el.style.left, el.style.top], x = parseFloat(pl[0]), y = parseFloat(pl[1]); // its place on the plan (in a room it is drawn elsewhere)
      if (el._roomItem) { const mine = el._roomItem === r.id; if (mine) { this._itemIds(it).forEach((id) => this._roomShown.add(id)); if (this._roomExtra(it)) extra = true; } el.classList.toggle('vis', mine && (this._roomAll || !this._roomExtra(it))); continue; }
      // belonging to the room's HA area (also a curtain drawn just outside the wall on the plan), or on its floor on the
      // plan - unless HA puts it in another area (the pantry's sensor right behind the kitchen wall)
      const ar = it ? this._itemIds(it).map((id) => this._areaOf(id)).filter(Boolean) : [];
      // room: <room id> on an item puts it in that room's view only (a sensor above a door, on the plan inside the next room)
      const rv = it?.room_view || it?.room, own = rv && this._rooms.some((x) => x.id === rv) ? rv === r.id : null; // room_view: when room: names something else (a curtain's scene group)
      let on = !!it && !['camera', 'waste', 'ev'].includes(it.type) && Number.isFinite(x) && Number.isFinite(y)
        && (own ?? (ar.some((a) => areas.includes(a)) || (this._inRoom([x / 100, y / 100], r.outline) && (!ar.length || !areas.length))));
      const k = on && this._itemKey(it); if (k) { if (seen.has(k) && seen.get(k) !== it) on = false; else seen.set(k, it); }
      if (on) { this._itemIds(it).forEach((id) => this._roomShown.add(id)); if (this._roomExtra(it)) extra = true; }
      el.classList.toggle('vis', on && (this._roomAll || !this._roomExtra(it)));
    }
    this._roomHasExtra = extra;
  }
  // a room shows the essentials by default (simpler for the children); "All" adds what is seldom used there: items with
  // room_extra: true, and motion (looked at on the overview) unless rooms_hide_motion: false or the item says room_extra: false
  _roomExtra(it) { if (!it) return false; if (it.room_extra != null) return !!it.room_extra; const u = this._config.ui;
    return (it.type === 'motion' && u.room_hide_motion !== false) || (it.type === 'climate' && u.room_hide_climate !== false); } // temperatures are read on the overview
  // the room's panel can be hidden (the picture gets the whole screen); kept per browser, ui.room_panel: closed starts hidden
  _rpHidden() { const v = this._pref('room_panel'); return (v || this._config.ui.room_panel) === 'closed'; }
  _roomPanel(show) {
    const r = this._roomOpen; if (!r) return;
    this._pref('room_panel', show ? 'open' : 'closed');
    const pn = this._rpanel;
    if (!show && pn) { this._rpanel = null; if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) pn.remove(); else { pn.classList.add('out'); setTimeout(() => pn.remove(), 460); } }
    this._buildRoomPanel(r); this._safeTop = 0; this._safeKey = null; this._layout();
    (show ? this._rpanel?.querySelector('.rtog') : this._rshow)?.focus({ preventScroll: true }); // the keyboard stays on the button that was pressed
  }
  _buildRoomPanel(r) {
    this._rshow?.remove(); this._rshow = null;
    if (this._rpHidden()) {
      this._rpanel?.remove(); this._rpanel = null;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rshow'; b.innerHTML = CHEV_L;
      b.setAttribute('aria-label', 'Show the panel'); b.setAttribute('aria-expanded', 'false'); b.title = 'Show the panel';
      b.addEventListener('click', () => this._roomPanel(true));
      this._ui.appendChild(b); this._rshow = b; return;
    }
    this._rpanel?.remove();
    const p = document.createElement('div'); p.className = 'rpanel';
    p.innerHTML = `<div class="rh"><span class="rn"></span><div class="rall" hidden><button type="button" data-a="0">Simple</button><button type="button" data-a="1">All</button></div><button class="rtog" type="button" aria-label="Hide the panel" aria-expanded="true" title="Hide the panel">${CHEV_R}</button></div><div class="rwarn"></div><div class="rb"></div>`;
    p.querySelector('.rtog').addEventListener('click', () => this._roomPanel(false));
    const ra = p.querySelector('.rall'); ra.hidden = !this._roomHasExtra;
    const paintA = () => ra.querySelectorAll('button').forEach((b) => b.classList.toggle('cur', (b.dataset.a === '1') === !!this._roomAll)); paintA();
    ra.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { this._roomAll = b.dataset.a === '1'; paintA(); this._applyVis(); if (r.pack.room) this._placeInRoom(r); this._spreadRoom(); this._safeTop = 0; this._safeKey = null; this._layout(); this._rpKey = null; this._renderRoomPanel(); }));
    this._ui.appendChild(p); this._rpanel = p; this._rpKey = null; this._rwKey = null; this._renderRoomPanel(); this._renderRoomWarn();
  }
  // everything of the room's HA area(s) that has no place on the picture, one row per device, and the area's scenes
  _roomThings(r) {
    const h = this._hass, ents = h.entities || {}, devs = h.devices || {}, areas = [].concat(r.area || []);
    const shown = this._roomShown || new Set(), placedDev = new Set([...shown].map((id) => ents[id]?.device_id).filter(Boolean));
    const scenes = [], rows = new Map();
    for (const [id, e] of Object.entries(ents)) {
      const dom = id.split('.')[0], area = e.area_id || devs[e.device_id]?.area_id;
      if (!areas.includes(area) || e.hidden || e.entity_category || !h.states[id] || ROOM_SKIP.has(dom)) continue;
      if (dom === 'scene' || dom === 'script') { scenes.push(id); continue; }
      if (shown.has(id) || (e.device_id && placedDev.has(e.device_id))) continue;
      const k = e.device_id || id; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(id);
    }
    const rank = (id) => { const i = ROOM_RANK.indexOf(id.split('.')[0]); return i < 0 ? 99 : i; };
    const nm = (id) => h.states[id]?.attributes?.friendly_name || id;
    const list = [...rows.entries()].map(([k, ids]) => { ids.sort((a, b) => rank(a) - rank(b)); const d = devs[k]; return { id: ids[0], n: ids.length, name: d ? d.name_by_user || d.name || nm(ids[0]) : nm(ids[0]) }; })
      .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
    scenes.sort((a, b) => nm(a).localeCompare(nm(b)));
    return { scenes, list, name: this._roomName(r) };
  }
  // scenes and scripts, the one turned on last first (a scene's state is when; a script's, its last run), never used ones after, by name
  _recentScenes(ids) {
    const h = this._hass, when = (id) => Date.parse(id.startsWith('script.') ? h.states[id]?.attributes?.last_triggered : h.states[id]?.state) || 0;
    return [...ids].sort((a, b) => when(b) - when(a) || 0);
  }
  // every scene of a room in a window: a search field and a compact list, by name
  _allScenes(ids, room) {
    const body = this._sheet(`Scenes · ${room}`, null), nm = (id) => this._sceneName(id, { name: room });
    const q = document.createElement('input'); q.type = 'search'; q.className = 'scq'; q.placeholder = 'Search scenes'; q.setAttribute('aria-label', 'Search scenes'); body.appendChild(q);
    const g = document.createElement('div'); g.className = 'scl'; body.appendChild(g);
    const bs = [...ids].sort((a, b) => nm(a).localeCompare(nm(b), undefined, { numeric: true })).map((id) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = nm(id);
      b.addEventListener('click', () => { this._ok(b); this._toggle(id); }); g.appendChild(b); return b; });
    q.addEventListener('input', () => { const w = q.value.trim().toLowerCase(); for (const b of bs) b.hidden = !!w && !b.textContent.toLowerCase().includes(w); });
    this._sheetRender();
  }
  _renderRoomPanel() { const k = FIT.keepPlace(() => this._rpanel?.querySelector('.rb')); this._renderRoomPanel0(); k(); }
  _renderRoomPanel0() {
    const r = this._roomOpen, p = this._rpanel; if (!r || !p || !this._hass) return;
    const h = this._hass, t = this._roomThings(r);
    const SHOW = 8, rec = this._recentScenes(t.scenes), few = rec.slice(0, SHOW), nm = (id) => this._sceneName(id, { name: t.name });
    const key = JSON.stringify([t.name, t.scenes, few, t.list.map((x) => x.id)]);
    if (key !== this._rpKey) {
      this._rpKey = key; p.querySelector('.rn').textContent = t.name;
      const body = p.querySelector('.rb'); body.textContent = ''; this._rpRows = [];
      if (!r.area) body.insertAdjacentHTML('beforeend', '<p class="hint">Add <b>area:</b> (the HA area id) to this room to list its devices and scenes.</p>');
      if (t.scenes.length) {
        body.insertAdjacentHTML('beforeend', '<h4>Scenes</h4>'); const g = document.createElement('div'); g.className = 'rsc';
        // many scenes (a main room may have sixty): the ones used last, and the way to all of them
        for (const id of few) { const b = document.createElement('button'); b.type = 'button'; b.textContent = nm(id); b.addEventListener('click', () => { this._ok(b); this._toggle(id); }); g.appendChild(b); }
        if (t.scenes.length > SHOW) { const b = document.createElement('button'); b.type = 'button'; b.className = 'all'; b.textContent = `All scenes (${t.scenes.length})`; b.addEventListener('click', () => this._allScenes(t.scenes, t.name)); g.appendChild(b); }
        body.appendChild(g);
      }
      if (t.list.length) body.insertAdjacentHTML('beforeend', '<h4>Not on the picture</h4>'); // nothing left over: no heading, no empty state
      for (const x of t.list) {
        const row = document.createElement('div'); row.className = 'rrow';
        const ib = document.createElement('button'); ib.type = 'button'; ib.className = 'ri'; const si = this._iconEl(ib, null, 'lamp'); this._bindTap(ib, x.id);
        const tx = document.createElement('button'); tx.type = 'button'; tx.className = 'rt'; tx.innerHTML = '<span></span><small></small>'; tx.firstChild.textContent = x.name;
        tx.addEventListener('click', () => this._moreInfo(x.id));
        row.append(ib, tx); body.appendChild(row); this._rpRows.push({ x, ib, si, st: tx.lastChild });
      }
    }
    for (const { x, ib, si, st } of this._rpRows) {
      const s = h.states[x.id]; if (si) { si.hass = h; si.stateObj = s; }
      ib.classList.toggle('on', ['on', 'open', 'playing', 'unlocked', 'heat', 'cool'].includes(s?.state)); ib.classList.toggle('unavailable', !s || s.state === 'unavailable');
      const v = s ? (h.formatEntityState ? h.formatEntityState(s) : s.state) : 'unavailable'; if (st.textContent !== v) st.textContent = v;
    }
  }

  // ---------- media (receiver + TV) ----------
  // One panel for a room's TV and receiver, opened from either icon: the receiver's own inputs (as it names them), what is
  // playing, volume, sound mode and power. Nothing powers on by accident: only a tap on an input or a power button does.
  _mediaSheet(m) {
    if (!m?.receiver) return;
    const h = () => this._hass, st = (id) => h().states[id], body = this._sheet('');
    this._sheetEl.querySelector('.box').classList.add('media');
    const title = this._sheetEl.querySelector('h3 span');
    body.innerHTML = `<div class="mx-pow"></div><div class="mx-off"></div>
      <div class="mx-now"><div class="art"></div><div class="tx"><b></b><span></span><small></small></div><div class="tr"></div></div>
      <h4 class="mx-h">Input</h4><div class="mx-src"></div>
      <div class="mx-vol"><button type="button" class="mute" aria-label="Mute"></button><button type="button" class="dn" aria-label="Volume down">−</button>
        <input type="range" min="0" max="100" step="1" aria-label="Volume"><button type="button" class="up" aria-label="Volume up">+</button><b class="vv"></b></div>
      <div class="mx-row"><label>Sound<select class="snd"></select></label></div>`;
    const q = (s) => body.querySelector(s), R = m.receiver;
    const svc = (d, s, data) => this._svc(d, s, data);
    // power first when needed, then the input: the receiver ignores commands while it is starting
    const on = (id) => st(id) && st(id).state === 'off' && svc('media_player', 'turn_on', { entity_id: id });
    // the chosen input pulses until the receiver has switched to it (a receiver that was off takes a few seconds to wake)
    let pend = null;
    const pick = (src, el) => { this._ok(el); const off = st(R)?.state === 'off'; on(R); if (m.tv) on(m.tv); pend = { src, t: Date.now() }; key = ''; draw();
      setTimeout(() => svc('media_player', 'select_source', { entity_id: R, source: src }), off ? 4000 : 0); };
    // volume: the slider sends while dragging (at most every 300 ms) and once more on release
    const sl = q('input'); let vt = 0, dragging = false;
    const setVol = (v) => svc('media_player', 'volume_set', { entity_id: R, volume_level: Math.max(0, Math.min(1, v)) });
    sl.addEventListener('input', () => { dragging = true; q('.vv').textContent = sl.value + '%'; if (Date.now() - vt > 300) { vt = Date.now(); setVol(sl.value / 100); } });
    sl.addEventListener('change', () => { dragging = false; setVol(sl.value / 100); });
    q('.dn').addEventListener('click', () => svc('media_player', 'volume_down', { entity_id: R }));
    q('.up').addEventListener('click', () => svc('media_player', 'volume_up', { entity_id: R }));
    q('.mute').addEventListener('click', () => svc('media_player', 'volume_mute', { entity_id: R, is_volume_muted: !st(R)?.attributes?.is_volume_muted }));
    q('.snd').addEventListener('change', (e) => svc('media_player', 'select_sound_mode', { entity_id: R, sound_mode: e.target.value }));
    const icon = (n) => { const i = document.createElement('ha-icon'); i.setAttribute('icon', n); return customElements.get('ha-icon') ? i : document.createTextNode(''); };
    q('.mute').appendChild(icon(this._ic('volume')));
    let key = '';
    const draw = () => {
      const r = st(R), a = r?.attributes || {}, down = !r || r.state === 'unavailable', off = r?.state === 'off';
      title.textContent = m.name || (this._roomOpen ? this._roomThings(this._roomOpen).name : '') || a.friendly_name || 'Media';
      q('.mx-off').textContent = down ? 'The receiver is not reachable. Wake it with its remote, then try again.' : '';
      q('.mx-off').hidden = !down; body.classList.toggle('down', down);
      // inputs: the receiver's own list, each name once, minus hide:
      // sources: renamed = only the physical inputs that were given a name on the receiver (an input still called AV3 is not in use)
      const factory = /^(AV|AUDIO|HDMI|PHONO|OPTICAL|COAXIAL)\s?\d*$|^(V-AUX|MULTI CH|PHONO)$/i;
      const hide = new Set([].concat(m.hide_sources || [])), srcs = [...new Set(a.source_list || [])].filter((s) => !hide.has(s) && !(m.sources === 'renamed' && factory.test(s)));
      if (pend && ((!off && a.source === pend.src) || Date.now() - pend.t > 20000)) pend = null;
      const k = JSON.stringify([srcs, a.source, off, a.sound_mode_list, a.sound_mode, a.is_volume_muted, st(m.tv)?.state, pend?.src]);
      if (k !== key) {
        key = k;
        const g = q('.mx-src'); g.textContent = ''; q('.mx-h').hidden = !srcs.length;
        // an input with an icon (source_icons: - the receiver has none of its own) shows it above its name
        for (const s of srcs) { const b = document.createElement('button'); b.type = 'button'; const ic = (m.source_icons || {})[s];
          if (ic) { b.classList.add('ic'); const i = document.createElement('i'); this._iconEl(i, ic); const t = document.createElement('span'); t.textContent = s; b.append(i, t); } else b.textContent = s;
          b.classList.add(...(pend?.src === s ? ['pend'] : !pend && !off && s === a.source ? ['cur'] : []));
          b.disabled = down; b.addEventListener('click', () => pick(s, b)); g.appendChild(b); }
        const sel = q('.snd'); sel.textContent = ''; for (const s of a.sound_mode_list || []) { const o = document.createElement('option'); o.value = o.textContent = s; o.selected = s === a.sound_mode; sel.appendChild(o); }
        sel.disabled = down || off; q('.mx-row').hidden = !(a.sound_mode_list || []).length;
        q('.mute').classList.toggle('on', !!a.is_volume_muted); q('.mute').setAttribute('aria-pressed', !!a.is_volume_muted);
        q('.mute ha-icon')?.setAttribute('icon', this._ic(a.is_volume_muted ? 'muted' : 'volume'));
        const p = q('.mx-pow'); p.textContent = '';
        const pw = (id, label) => { const s = st(id); if (!s) return; const b = document.createElement('button'); b.type = 'button'; const isOn = !['off', 'standby', 'unavailable'].includes(s.state);
          b.className = isOn ? 'on' : ''; b.disabled = s.state === 'unavailable'; b.append(icon(this._ic('power')), ` ${label}`);
          b.addEventListener('click', () => { this._ok(b); svc('media_player', isOn ? 'turn_off' : 'turn_on', { entity_id: id }); }); p.appendChild(b); };
        if (m.tv) pw(m.tv, 'TV'); pw(R, 'Receiver');
        const all = document.createElement('button'); all.type = 'button'; all.className = 'alloff'; all.textContent = 'All off';
        all.addEventListener('click', () => { this._ok(all); svc('media_player', 'turn_off', { entity_id: [R, m.tv].filter(Boolean) }); }); p.appendChild(all);
      }
      if (!dragging) { const v = Math.round((a.volume_level ?? 0) * 100); sl.value = v; q('.vv').textContent = a.volume_level != null ? v + '%' : '–'; }
      sl.disabled = q('.dn').disabled = q('.up').disabled = q('.mute').disabled = down || off;
      // what is playing: the player behind the current input (now_playing), else just the input
      const pid = (m.now_playing || {})[a.source], p = !off && pid ? st(pid) : null, pa = p?.attributes || {};
      const now = q('.mx-now'), art = now.querySelector('.art'), pic = pa.entity_picture;
      now.hidden = off || down;
      now.querySelector('b').textContent = pa.media_title || a.source || '';
      now.querySelector('span').textContent = [pa.media_artist, pa.media_album_name].filter(Boolean).join(' · ') || (pa.app_name && pa.app_name !== pa.media_title ? pa.app_name : '');
      now.querySelector('small').textContent = p ? (p.state === 'playing' ? 'Playing' : p.state === 'paused' ? 'Paused' : '') : '';
      // no picture of what plays: the input's own icon, where it has one
      const aic = pic ? '' : (m.source_icons || {})[a.source] || '';
      if (art.dataset.src !== (pic || '') || art.dataset.ic !== aic) { art.dataset.src = pic || ''; art.dataset.ic = aic; art.style.backgroundImage = pic ? `url("${pic}")` : ''; art.textContent = ''; if (aic) this._iconEl(art, aic); }
      const tr = now.querySelector('.tr'), tk = p ? p.state : '';
      if (tr.dataset.k !== tk) { tr.dataset.k = tk; tr.textContent = '';
        if (p && ['playing', 'paused'].includes(p.state)) for (const [ic, s] of [[this._ic('previous'), 'media_previous_track'], [this._ic(p.state === 'playing' ? 'pause' : 'play'), 'media_play_pause'], [this._ic('next'), 'media_next_track']]) {
          const b = document.createElement('button'); b.type = 'button'; b.appendChild(icon(ic)); b.addEventListener('click', () => svc('media_player', s, { entity_id: pid })); tr.appendChild(b); } }
    };
    this._sheetRenders.push(draw); draw();
  }

  // ---------- covers ----------
  // cover_room scenes: the list the YAML gives, in its order (nothing is found by its name)
  _roomScenes(r, h = this._hass) {
    if (!h) return [];
    if (Array.isArray(r.scenes)) return r.scenes.filter((id) => h.states[id]);
    if (r.scenes) console.warn(`house-view-card: ${r.id}: scenes: is a list of scene entities`, r.scenes);
    return [];
  }
  _sceneName(id, r) {
    let n = (this._hass.states[id]?.attributes?.friendly_name || id).replace(/\s+/g, ' ');
    for (const s of [].concat(r?.strip || [])) if (n.toLowerCase().startsWith(s.toLowerCase() + ' ')) n = n.slice(s.length + 1);
    if (r?.name && n.toLowerCase().startsWith(r.name.toLowerCase() + ' ')) n = n.slice(r.name.length + 1);
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  _roomState(r) {
    let best = null, bt = 0;
    for (const id of this._roomScenes(r)) { const t = Date.parse(this._hass.states[id]?.state); if (t > bt) { bt = t; best = id; } }
    if (!best) return r.name;
    const ct = Math.max(0, ...this._coverList.filter((c) => c.room === r.id && c.kind !== 'window')
      .flatMap((c) => [c.entity, c.top, c.bottom]).filter(Boolean).map((id) => Date.parse(this._hass.states[id]?.last_updated) || 0));
    return ct > bt + 180000 ? 'Custom' : this._sceneName(best, r);
  }
  // tap on a curtain: its own open:/close: lists when given (e.g. the room's scenes), otherwise open fully / close fully
  _toggleCover(c) {
    const covered = this._covered(c), list = covered ? c.open : c.close;
    if (list) return this._runItems([].concat(list).map((x) => (typeof x === 'string' ? { entity: x, do: covered ? 'open' : 'close' } : x)));
    if (c.kind === 'window') return this._svc('cover', covered ? 'open_cover' : 'close_cover', { entity_id: c.entity });
    if (covered) this._setFabric(c, 0, 0); else this._setFabric(c, 0, 1);
  }
  // room sheet: favourite scenes (icons), every curtain in the room, protected ones in their own block, all scenes folded away
  _sceneSheet(r) {
    const body = this._sheet(r.name, `scenes:${r.id}`), sub = document.createElement('span'); sub.className = 'sub'; body.parentElement.querySelector('h3 span').appendChild(sub);
    const favs = this._favs(r);
    if (favs.length) {
      const g = document.createElement('div'); g.className = 'favs'; body.appendChild(g);
      const btns = favs.map((fv) => {
        const b = document.createElement('button'); b.type = 'button'; this._icon(b, fv.icon || this._ic('favourite'));
        const l = document.createElement('span'); l.textContent = fv.name || (fv.scene ? this._sceneName(fv.scene, r) : 'Scene'); b.appendChild(l);
        b.addEventListener('click', () => { this._ok(b); if (fv.scene) this._scene(fv.scene); if (fv.items) this._runItems(this._ctlItems({}, null, { items: fv.items, do: fv.do })); });
        g.appendChild(b); return { fv, b };
      });
      this._sheetRenders.push(() => { const cur = this._roomLast(r); for (const { fv, b } of btns) b.classList.toggle('cur', !!fv.scene && fv.scene === cur); });
    }
    const seen = new Set(), key = (c) => c.entity || c.top, cs = this._coverList.filter((c) => c.room === r.id && !seen.has(key(c)) && seen.add(key(c)));
    // groups: [{ name, covers: [ids] }] on the cover_room - the curtains in that order and grouping (a group may take a curtain of
    // another room, such as the small hall's); curtains in no group follow in their own order
    const byId = (id) => this._coverList.find((c) => key(c) === id || c.bottom === id);
    const groups = [].concat(r.groups || []).map((g) => ({ name: g.name || '', list: [].concat(g.covers || []).map(byId).filter((c) => c && !c.protect) })).filter((g) => g.list.length);
    const inG = new Set(groups.flatMap((g) => g.list.map(key)));
    const rest = cs.filter((c) => !c.protect && !inG.has(key(c))); if (groups.length && rest.length) groups.push({ name: '', list: rest });
    const plain = groups.length ? groups.flatMap((g) => g.list) : cs.filter((c) => !c.protect), prot = cs.filter((c) => c.protect);
    if (plain.length) this._winControls(body, plain, groups.length ? groups : null);
    if (prot.length) this._skyControls(body, prot);
    const all = this._roomScenes(r).filter((id) => !favs.some((fv) => fv.scene === id));
    if (all.length) {
      const d = document.createElement('details'); d.className = 'more'; d.innerHTML = `<summary>${favs.length ? 'More scenes' : 'Scenes'} (${all.length})</summary>`;
      const g = document.createElement('div'); g.className = 'grid'; d.appendChild(g);
      for (const id of all) { const b = document.createElement('button'); b.type = 'button'; b.textContent = this._sceneName(id, r); b.addEventListener('click', () => { this._ok(b); this._scene(id); }); g.appendChild(b); }
      body.appendChild(d);
    }
    this._sheetRenders.push(() => { const t = this._roomState(r); sub.textContent = t && t !== r.name ? '· ' + t : ''; });
    this._sheetRender();
  }
  // favourites: [scene id | { scene, name, icon } | { items: [...], name, icon }] on the cover_room
  _favs(r) { return [].concat(r.favorites || []).map((x) => (typeof x === 'string' ? { scene: x } : x)).filter((x) => x.items || this._hass.states[x.scene]); }
  _roomLast(r) { let best = null, bt = 0; for (const id of this._roomScenes(r)) { const t = Date.parse(this._hass.states[id]?.state); if (t > bt) { bt = t; best = id; } } return best; }
  // long press on one curtain: just that curtain (+ a way to the room)
  _coverSheet(c, r) {
    if (c.kind === 'garage') { // every garage door of the group in one window, each with its state and controls
      const list = (this._coverList || []).filter((x) => x.kind === 'garage' && (x.group || '') === (c.group || ''));
      this._skyControls(this._sheet(c.group_name || 'Garage doors'), list); this._sheetRender(); return;
    }
    const name = c.name || ((n) => n.charAt(0).toUpperCase() + n.slice(1))((this._hass.states[c.entity || c.top]?.attributes?.friendly_name || c.entity || c.top).replace(/ (curtain top|top|curtain)$/i, ''));
    const body = this._sheet(name);
    if (c.protect) this._skyControls(body, [c]); else this._winControls(body, [c]);
    if (r && this._roomItems.includes(r)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'room'; b.textContent = `${r.name}: scenes and all curtains ›`; b.addEventListener('click', () => this._sceneSheet(r)); body.appendChild(b); }
    this._sheetRender();
  }
  // roof shade / roof window: state, Close = tap, Open = hold 1.2 s, Stop while moving
  _skyControls(host, list) {
    const wrap = document.createElement('div'); wrap.className = 'sky' + (host.querySelector('.wins, .favs') ? ' sep' : ''); host.appendChild(wrap);
    const WIN = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v16H3zm2 2v5h6V6zm8 0v5h6V6zm-8 7v5h6v-5zm8 0v5h6v-5z"/></svg>';
    const SHADE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v2H3zm1 3h16v11H4zm-1 12h18v2H3z" opacity=".9"/></svg>';
    const parts = list.map((c) => {
      const t = document.createElement('div'); t.className = 'tile';
      const nm = c.name || ((n) => n.charAt(0).toUpperCase() + n.slice(1))(this._hass.states[c.entity]?.attributes?.friendly_name || c.entity);
      const GAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 2 9v12h3v-9h14v9h3V9zM7 14h10v2H7zm0 3h10v2H7z"/></svg>';
      t.innerHTML = `<div class="hd">${c.kind === 'window' ? WIN : c.kind === 'garage' ? GAR : SHADE}<span></span><span class="st"></span></div><div class="sn"></div><div class="row"></div>`;
      t.querySelector('.hd span').textContent = nm;
      const row = t.querySelector('.row'), st = t.querySelector('.st');
      const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close';
      close.addEventListener('click', () => { this._ok(close); this._svc('cover', 'close_cover', { entity_id: c.entity }); });
      const stop = document.createElement('button'); stop.type = 'button'; stop.textContent = 'Stop';
      stop.addEventListener('click', () => { this._ok(stop); this._svc('cover', 'stop_cover', { entity_id: c.entity }); });
      const open = document.createElement('button'); open.type = 'button'; open.className = 'hold'; open.innerHTML = '<span class="fill"></span>Open<small>hold</small>';
      let tm = null; const end = () => { clearTimeout(tm); open.classList.remove('holding'); };
      open.addEventListener('pointerdown', (e) => { e.preventDefault(); open.classList.add('holding'); tm = setTimeout(() => { end(); this._ok(open); this._svc('cover', 'open_cover', { entity_id: c.entity }); }, 1200); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) open.addEventListener(ev, end);
      open.addEventListener('contextmenu', (e) => e.preventDefault());
      row.append(close, stop, open); wrap.appendChild(t);
      return () => {
        const s = this._hass.states[c.entity], p = parseFloat(s?.attributes?.current_position), moving = s?.state === 'opening' || s?.state === 'closing';
        stop.hidden = !moving;
        st.textContent = !s ? 'Unavailable' : moving ? (s.state === 'opening' ? 'Opening…' : 'Closing…')
          : s.state === 'closed' ? 'Closed' : Number.isFinite(p) && p < 100 ? `Open ${Math.round(p)}%` : 'Open';
        const sn = moving ? '' : this._sinceText(s); if (t.querySelector('.sn').textContent !== sn) t.querySelector('.sn').textContent = sn;
      };
    });
    this._sheetRenders.push(() => parts.forEach((p) => p()));
  }
  _ok(el) { // the button that did something: a ripple from where it was touched, then a short green edge
    if (!el?.isConnected) return; const r = el.getBoundingClientRect(), p = this._pdown;
    const at = p && Date.now() - p.t < 1500 && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom ? [p.x - r.left, p.y - r.top] : [r.width / 2, r.height / 2];
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const w = document.createElement('span'); w.className = 'ripw'; const d = document.createElement('span'); d.className = 'rip';
    const R = Math.hypot(Math.max(at[0], r.width - at[0]), Math.max(at[1], r.height - at[1]));
    Object.assign(d.style, { left: at[0] - R + 'px', top: at[1] - R + 'px', width: 2 * R + 'px', height: 2 * R + 'px' }); w.appendChild(d); el.appendChild(w);
    el.classList.remove('ok'); void el.offsetWidth; el.classList.add('ok');
    setTimeout(() => { w.remove(); el.classList.remove('ok'); }, 800);
  }
  _pos(id) { const v = parseFloat(this._hass?.states[id]?.attributes?.current_position); return Number.isFinite(v) ? v : 0; }
  _fabricNow(c) { return c.kind === 'tdbu' ? [this._pos(c.top) / 100, 1 - this._pos(c.bottom) / 100] : [0, 1 - this._pos(c.entity) / 100]; }
  // fabric as [from, to] fractions of the window height, 0 = top: target_position when the cover has it, otherwise current_position
  // (missing / null / 'None' / '' = not set; 0 is a real target). The dashed line in the sheet shows current_position.
  _fabric(c) {
    const tg = (id) => { const v = this._hass?.states[id]?.attributes?.target_position; const n = v === '' || v == null ? NaN : Number(v); return Number.isFinite(n) ? n : this._pos(id); };
    return c.kind === 'tdbu' ? [tg(c.top) / 100, 1 - tg(c.bottom) / 100] : [0, 1 - tg(c.entity) / 100];
  }
  _svc(domain, service, data) { this._hass.callService(domain, service, data); }
  _scene(id) { if (id) this._svc('scene', 'turn_on', { entity_id: id }); }
  _setFabric(c, a, b) {
    a = Math.max(0, Math.min(1, a)); b = Math.max(a, Math.min(1, b));
    if (c.kind !== 'tdbu') return this._svc('cover', 'set_cover_position', { entity_id: c.entity, position: Math.round((1 - b) * 100) });
    const T = Math.round(a * 100), B = Math.round((1 - b) * 100);
    const mvTop = Math.abs(this._pos(c.top) - T) > 1, mvBot = Math.abs(this._pos(c.bottom) - B) > 1;
    if (mvTop) this._svc('cover', 'set_cover_position', { entity_id: c.top, position: T });
    // both rails going up: the bottom rail would stop against the top rail, so it waits until the top rail has moved away
    const later = mvTop && T < this._pos(c.top) && B > this._pos(c.bottom);
    if (mvBot) setTimeout(() => this._svc('cover', 'set_cover_position', { entity_id: c.bottom, position: B }), later ? (this._config.background.tdbu_delay ?? 1) * 1000 : 0);
  }
  _coveredNow(c) { if (c.kind === 'window') return this._hass.states[c.entity]?.state !== 'open'; const [a, b] = this._fabricNow(c); return b - a > 0.05; }
  _covered(c) { if (c.kind === 'window') return this._hass.states[c.entity]?.state !== 'open'; const [a, b] = this._fabric(c); return b - a > 0.05; }
  _hold(el, tap, hold) {
    let t = null, held = false, down = false;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = true; held = false; t = setTimeout(() => { held = true; hold(); }, 500);
      // a finger that lifts anywhere ends the press: also when what it went down on was drawn anew under it, which would otherwise
      // turn the tap into a hold half a second later
      const end = () => { clearTimeout(t); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true); };
      window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true); });
    el.addEventListener('pointerup', (e) => { clearTimeout(t); if (down && !held) { this._ghost = { t: Date.now(), x: e.clientX, y: e.clientY }; tap(); } down = false; e.preventDefault(); });
    el.addEventListener('pointerleave', () => { clearTimeout(t); down = false; });
    el.addEventListener('pointercancel', () => { clearTimeout(t); down = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // a window opened from another (_drill) keeps the way back: a back arrow in its title bar, and one more step in the browser's
  // history, so the phone's back goes there too
  _drill() { this._drillFrom = this._sheetEl ? this._sheetKey : null; }
  _sheet(title, key) {
    const from = this._drillFrom, st = this._sheetStack || []; this._drillFrom = null;
    const stack = from && from !== key ? [...st, from] : st.length && st[st.length - 1] === key ? st.slice(0, -1) : key && key === this._sheetKey ? st : []; // a second tap reopens it in place
    this._closeSheet(); this._sheetStack = stack; this._sheetKey = key || null; this._navSoon();
    const sh = document.createElement('div'); sh.className = 'sheet';
    sh.innerHTML = `<div class="box"><h3>${stack.length ? '<button class="bk" type="button" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg></button>' : ''}<span></span><button class="x" type="button" aria-label="Close">×</button></h3><div class="body"></div></div>`;
    sh.querySelector('h3 > span').textContent = title;
    sh.querySelector('.bk')?.addEventListener('click', () => (history.state?.hv ? history.back() : this._openKey(stack[stack.length - 1])));
    sh.addEventListener('pointerdown', (e) => { if (e.target === sh) this._closeSheet(); });
    sh.querySelector('.x').addEventListener('click', () => this._closeSheet());
    this._sheetRenders = []; this._sheetRender = () => { const keep = this._keepPlace(sh.querySelector('.box')); this._sheetRenders.forEach((f) => f()); keep(); };
    this._ui.appendChild(sh); this._sheetEl = sh; this._armIdle();
    return sh.querySelector('.body');
  }
  _keepPlace(box) { return FIT.keepPlace(() => box); }
  _closeSheet() { if (this._sheetEl) this._navSoon(); this._sheetEl?.remove(); this._sheetEl = null; this._sheetKey = null; this._sheetStack = []; this._sheetRender = null; this._sheetRenders = []; this._card?.classList.remove('dim-sheet'); }
  _winControls(host, list, groups) {
    const wrap = document.createElement('div'); wrap.className = 'wins' + (groups ? ' grouped' : ''); host.appendChild(wrap);
    const rowOf = new Map(); // a curtain's row: its group's, or the one row
    const gsel = []; // each group: a framed box with its title and a round selector that picks the whole group
    if (groups) for (const g of groups) { const gd = document.createElement('div'); gd.className = 'wgrp'; const hd = document.createElement('div'); hd.className = 'wgh';
      hd.innerHTML = '<span></span><button type="button" class="gpick" aria-label="Select the group"></button>'; hd.querySelector('span').textContent = g.name || 'Other';
      const row = document.createElement('div'); row.className = 'wrow'; gd.append(hd, row); wrap.appendChild(gd); for (const c of g.list) rowOf.set(c, row); gsel.push({ g, gd, b: hd.querySelector('.gpick') }); }
    const dest = (c) => rowOf.get(c) || wrap;
    // several curtains at once: Select, tap the names, then drag (or Open / Close) one of them - the others follow
    const mov = () => parts.filter((p) => p.edge); // what can move together (a window cannot)
    const sel = new Set(), fabrics = list.filter((x) => x.kind !== 'window').length;
    let tools = null;
    if (fabrics > 1) {
      tools = document.createElement('div'); tools.className = 'wsel';
      const gnamed = (groups || []).filter((g) => g.name);
      const CHK = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z"/></svg>';
      tools.innerHTML = `<span class="pick" hidden><button type="button" data-s="all">All</button></span>`
        + `<small hidden></small><button type="button" class="go">${CHK}<span>Select</span></button>`;
      host.insertBefore(tools, wrap);
      const go = tools.querySelector('.go'), pickRow = tools.querySelector('.pick'), info = tools.querySelector('small');
      const kinds = { all: () => true };
      const exact = (k) => mov().every((p) => sel.has(p) === kinds[k](p));
      pickRow.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.s; const was = exact(k); sel.clear(); if (!was) mov().filter(kinds[k]).forEach((p) => sel.add(p)); paintSel(); }));
      const paintSel = () => { const on = wrap.classList.contains('selecting'); go.querySelector('span').textContent = on ? 'Done' : 'Select'; go.classList.toggle('on', on); host.classList.toggle('selmode', on); pickRow.hidden = !on || gsel.length > 0; info.hidden = !on; // with groups, their own selectors pick (two groups = all)
        pickRow.querySelectorAll('button').forEach((b) => b.classList.toggle('cur', sel.size > 0 && exact(b.dataset.s)));
        for (const x of gsel) { const ps = mov().filter((p) => x.g.list.includes(p.c)), n = ps.filter((p) => sel.has(p)).length; x.b.className = 'gpick' + (n && n === ps.length ? ' on' : n ? ' some' : ''); x.gd.classList.toggle('picked', !!n && n === ps.length); }
        const mixed = [...sel].some((p) => p.c.kind === 'tdbu') && [...sel].some((p) => p.c.kind !== 'tdbu');
        info.textContent = !sel.size ? 'Tap curtains to move them together' : `${sel.size} selected · move one, the others follow${mixed ? ' · a top edge moves only the TDBU ones' : ''}`;
        for (const p of mov()) p.w.classList.toggle('picked', sel.has(p)); };
      go.addEventListener('click', () => { const on = !wrap.classList.contains('selecting'); wrap.classList.toggle('selecting', on); if (!on) sel.clear(); paintSel(); });
      for (const x of gsel) x.b.addEventListener('click', () => { // the group's selector: the whole group on or off (and selecting starts)
        const ps = mov().filter((p) => x.g.list.includes(p.c)), all = ps.every((p) => sel.has(p)); if (!wrap.classList.contains('selecting')) { wrap.classList.add('selecting'); sel.clear(); }
        for (const p of ps) { if (all) sel.delete(p); else sel.add(p); } paintSel(); });
      this._paintSel = paintSel; this._selOn = (me) => { if (!wrap.classList.contains('selecting')) { wrap.classList.add('selecting'); sel.clear(); } sel.add(me); paintSel(); };
    }
    const pick = (me) => { if (!wrap.classList.contains('selecting')) return false; if (sel.has(me)) sel.delete(me); else sel.add(me); this._paintSel?.(); return true; };
    const group = (me) => (sel.has(me) ? [...sel] : [me]);
    const parts = list.map((c) => {
      const w = document.createElement('div'); w.className = 'win';
      if (c.kind === 'window') {
        // a window in the room window: the same glass and frame as its curtains, the sash tilted out when it is open
        const pane = document.createElement('div'); pane.className = 'frame wpane'; pane.innerHTML = '<i class="mull"></i><i class="sash"></i>';
        const label = document.createElement('div'); label.className = 'wn'; label.textContent = this._hass.states[c.entity]?.attributes?.friendly_name || c.entity;
        const row = document.createElement('div'); row.className = 'row';
        for (const [t, sv] of [['Open', 'open_cover'], ['Close', 'close_cover']]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => this._svc('cover', sv, { entity_id: c.entity })); row.appendChild(b); }
        const wsn = document.createElement('small'); wsn.className = 'sn'; label.appendChild(wsn);
        w.append(pane, label, row); dest(c).appendChild(w);
        return { c, w, sync: () => { const op = this._hass.states[c.entity]?.state === 'open'; pane.classList.toggle('open', op); const t = this._sinceText(c.entity); if (wsn.textContent !== t) wsn.textContent = t; } };
      }
      const fr = document.createElement('div'); fr.className = 'frame';
      const clip = document.createElement('div'); clip.className = 'clip'; const fab = document.createElement('div'); fab.className = 'fab'; const ghost = document.createElement('div'); ghost.className = 'ghost';
      clip.append(ghost, fab); fr.append(clip); // the shadow under the curtain: only where it goes beyond it, it shows
      const nows = (c.kind === 'tdbu' ? [0, 1] : [1]).map((i) => { const n = document.createElement('div'); n.className = 'now'; n.dataset.i = i; fr.appendChild(n); return n; });
      const hs = (c.kind === 'tdbu' ? ['a', 'b'] : ['b']).map((k) => { const h = document.createElement('div'); h.className = 'h'; h.dataset.k = k;
        h.innerHTML = '<i></i><b></b>'; fr.appendChild(h); return h; });
      // the fabric is where the curtain is now (what you would see in the room); only the handles show where it is going.
      // While dragging, the fabric follows the finger as a preview.
      let cur = this._fabric(c), nowF = this._fabricNow(c), drag = null; const me = { c, w };
      const draw = () => { fab.style.top = nowF[0] * 100 + '%'; fab.style.height = (nowF[1] - nowF[0]) * 100 + '%'; // the curtain: where it is
        ghost.style.top = cur[0] * 100 + '%'; ghost.style.height = Math.max(0, cur[1] - cur[0]) * 100 + '%'; // its shadow: where it is going
        w.classList.toggle('dragging', !!drag); for (const h of hs) { h.classList.toggle('on', h.dataset.k === drag); h.querySelector('b').textContent = `${Math.round((1 - (cur[1] - cur[0])) * 100)} % open`; }
        for (const h of hs) h.style.top = (h.dataset.k === 'a' ? cur[0] : cur[1]) * 100 + '%'; };
      let lp = null, lpY = 0, before = null;
      fr.addEventListener('pointerdown', (e) => {
        // a long press without moving picks this curtain and starts selecting (as in Photos, Files ...)
        if (fabrics > 1) { lpY = e.clientY; before = [...cur]; clearTimeout(lp); lp = setTimeout(() => { lp = null; drag = null; cur = before; try { navigator.vibrate?.(15); } catch (x) { /* no haptics */ } this._selOn?.(me); draw(); }, 480); }
        const rect = fr.getBoundingClientRect(), y = (e.clientY - rect.top) / rect.height;
        drag = c.kind === 'tdbu' ? (Math.abs(y - cur[0]) < Math.abs(y - cur[1]) ? 'a' : 'b') : 'b';
        fr.setPointerCapture(e.pointerId); e.preventDefault(); try { navigator.vibrate?.(8); } catch (x) { /* no haptics */ } draw();
      });
      fr.addEventListener('pointermove', (e) => {
        if (lp && Math.abs(e.clientY - lpY) > 6) { clearTimeout(lp); lp = null; }
        if (!drag) return; const rect = fr.getBoundingClientRect(); let y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        if (drag === 'a') cur = [Math.min(y, cur[1]), cur[1]]; else cur = [cur[0], Math.max(y, cur[0])]; draw();
        for (const p of group(me)) if (p !== me) p.edge(drag, drag === 'a' ? cur[0] : cur[1]); // the others' shadows follow live
      });
      fr.addEventListener('pointerup', () => { clearTimeout(lp); lp = null; if (drag) { for (const p of group(me)) { if (p !== me) p.edge(drag, drag === 'a' ? cur[0] : cur[1]); if (p === me || p.moved) { this._setFabric(p.c, p.cur()[0], p.cur()[1]); p.moved = false; } } drag = null; draw(); } });
      const label = document.createElement('div'); label.className = 'wn'; label.addEventListener('click', () => pick(me));
      const chk = document.createElement('i'); chk.className = 'chk'; chk.addEventListener('pointerdown', (e) => { e.stopPropagation(); pick(me); }); fr.appendChild(chk);
      label.textContent = ((n) => n.charAt(0).toUpperCase() + n.slice(1))((this._hass.states[c.top || c.entity]?.attributes?.friendly_name || c.entity || c.top).replace(/ (curtain top|top|curtain)$/i, ''));
      const row = document.createElement('div'); row.className = 'row';
      for (const [t, f] of [['Open', [0, 0]], ['Close', [0, 1]]]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => { for (const p of group(me)) { p.show(f); this._setFabric(p.c, f[0], f[1]); } }); row.appendChild(b); }
      const fsn = document.createElement('small'); fsn.className = 'sn'; label.appendChild(fsn);
      w.append(fr, label, row); dest(c).appendChild(w); draw();
      // like HA's own position slider: redraw only when this cover's own state object changes (not on every update in HA),
      // so after a drag the handles keep the new value until the cover reports something
      const ids = [c.entity, c.top, c.bottom].filter(Boolean); let refs = null;
      me.show = (f) => { cur = [...f]; w.classList.add('moving'); draw(); };
      // a mixed selection: the edge being moved is moved on every curtain that has it - the bottom on all of them, the top only
      // on top-down/bottom-up curtains (a plain one has no top rail); each keeps its other edge
      me.edge = (k, y) => { if (k === 'a' && c.kind !== 'tdbu') return; cur = k === 'a' ? [Math.min(y, cur[1]), cur[1]] : [cur[0], Math.max(y, cur[0])]; me.moved = true; w.classList.add('moving'); draw(); };
      me.cur = () => cur;
      return Object.assign(me, { sync: () => {
        const now0 = ids.map((id) => this._hass.states[id]), changed = !refs || now0.some((o, i) => o !== refs[i]);
        if (!drag && changed) { refs = now0; cur = this._fabric(c); }
        const now = this._fabricNow(c), away = Math.abs(now[0] - cur[0]) > 0.03 || Math.abs(now[1] - cur[1]) > 0.03;
        const sn = this._sinceOf(ids); if (fsn.textContent !== sn) fsn.textContent = sn;
        nowF = now; draw(); w.classList.toggle('moving', !drag && away); for (const n of nows) { n.style.top = now[+n.dataset.i] * 100 + '%'; n.hidden = true; } // the fabric itself shows it now
      } });
    }).filter(Boolean);
    this._sheetRenders.push(() => parts.forEach((p) => p.sync()));
  }

  // ---- Controls: corner buttons that open an action panel (controls: in the configuration) ----
  _buildControls() {
    this._ctls = [];
    for (const ctl of this._config.controls) {
      const hist = ctl.type === 'history'; // heating history (heat.js): no actions of its own
      if (!hist && (!Array.isArray(ctl.actions) || !ctl.actions.length)) { console.warn('house-view-card: control without actions', ctl); continue; }
      if ((ctl.type || 'compass') === 'compass' && !ctl.targets) { console.warn('house-view-card: compass control without targets', ctl); continue; }
      const fab = document.createElement('button'); fab.type = 'button'; fab.className = 'cfab'; fab.setAttribute('aria-label', ctl.name || 'Actions'); fab.title = ctl.name || '';
      this._icon(fab, ctl.icon || this._ic('button'));
      const c = { ctl, fab }; fab.addEventListener('click', () => (this._cpanel?.c === c ? this._closeCPanel() : hist ? this._openHeat(c) : this._openCPanel(c)));
      this._ui.appendChild(fab); this._ctls.push(c);
    }
    this._card.addEventListener('pointerdown', (e) => { if (!this._cpanel) return; const p = e.composedPath(); if (!p.includes(this._cpanel.el) && !p.includes(this._cpanel.c.fab) && !(this._cpanel.heat && p.some((n) => n.classList?.contains('hlab') || n.tagName === 'polygon' && n.closest?.('.hmap')))) this._closeCPanel(); }, true);
  }
  _placeControls() {
    const used = {};
    for (const c of this._ctls || []) {
      const tabs = c.ctl.tab ?? c.ctl.layer, show = !tabs || [].concat(tabs).includes(this._mode); c.fab.hidden = !show; if (!show) continue;
      const pos = c.ctl.position || 'bottom-left', [v, h] = pos.includes('-') ? pos.split('-') : [pos, 'center'], n = used[pos] = (used[pos] ?? -1) + 1;
      const st = c.fab.style; st.top = st.bottom = st.left = st.right = st.translate = '';
      st[v === 'top' ? 'top' : 'bottom'] = '12px';
      if (h === 'center') { st.left = '50%'; st.translate = `calc(-50% + ${n} * (100% + 10px)) 0`; } else st[h] = `calc(12px + ${n} * (100% + 10px))`;
      c.pos = [v, h];
    }
  }
  // An icon name HA does not know (a typo, or one MDI never had) draws nothing at all, so a warning or a marker would be
  // blank. Every ha-icon is looked at once it has had time to load: one that still has no picture gets a red
  // broken-picture icon, with the missing name in its tooltip and in the browser console.
  _iconCheckSoon() { clearTimeout(this._icT); this._icT = setTimeout(() => this._iconCheck(), 3000); }
  _iconCheck() {
    const seen = this._icSeen || (this._icSeen = new WeakMap()), now = Date.now(); let again = false;
    for (const hi of this.shadowRoot?.querySelectorAll('ha-icon') || []) {
      const name = hi.getAttribute('icon') || hi.icon; if (!name || !name.includes(':') || hi.dataset.miss || !('_path' in hi)) continue; // only HA's own ha-icon tells
      const p = hi._path || hi.shadowRoot?.querySelector('ha-svg-icon')?.path; if (p || hi._legacy) { seen.delete(hi); continue; }
      const t = seen.get(hi); if (!t) { seen.set(hi, now); again = true; continue; }
      if (now - t < 5000) { again = true; continue; }
      hi.dataset.miss = name; hi.setAttribute('icon', this._ic('icon_missing')); hi.classList.add('icmiss'); hi.title = `Icon not found: ${name}`;
      console.warn(`${CARD_TAG}: icon ${name} does not exist - check the name at pictogrammers.com/library/mdi`);
    }
    if (again) { clearTimeout(this._icT); this._icT = setTimeout(() => this._iconCheck(), 5500); }
  }
  // a picture wherever an icon or image is set: an icon (mdi:x), an image (/local/x.png, https://...) or an entity - its picture
  // (an image entity, a person) else its own icon; an entity's is filled in on every update
  _picOf(v) { const x = String(v || ''); return /^(\/|https?:\/\/|data:image\/)/.test(x) ? 'url' : /^tint:./.test(x) ? 'tint' : /^brand:/.test(x) ? 'brand' : /^[a-z_]+\.[a-z0-9_]+$/.test(x) ? 'entity' : 'icon'; }
  // brand:<domain>: an integration's own icon, as HA shows it - through HA's brands API, which
  // also serves the pictures a custom integration ships itself and wants a token that lasts an hour; on a Home Assistant
  // without it (before 2026.3), from the public brands site. The dark-background icon first, else the plain one
  _brandSrc(v) {
    const m = String(v).match(/^brand:([a-z0-9_]+)$/); if (!m) return '';
    const img = `${m[1]}/dark_icon.png`;
    if (this._brandTok === false) return `https://brands.home-assistant.io/${img}`;
    if (!this._brandTok) { this._brandToken(); return ''; }
    return `/api/brands/integration/${img}?token=${encodeURIComponent(this._brandTok)}`;
  }
  _brandToken() {
    if (this._brandAsk || !this._hass?.connection) return; this._brandAsk = true;
    const get = () => this._hass.connection.sendMessagePromise({ type: 'brands/access_token' })
      .then((r) => { if (r?.token && r.token !== this._brandTok) { this._brandTok = r.token; this._fillBrands(); } }, () => { if (!this._brandTok) { this._brandTok = false; this._fillBrands(); } });
    get(); this._brandIv = setInterval(get, 30 * 60 * 1000); // as HA's own frontend: a new token every half hour
  }
  _brandImg(img) { // fills (and refills) a brand picture; a missing dark one falls back to the plain one, a missing plain one hides
    const src = this._brandSrc(img.dataset.brand); if (!src) return;
    const want = img.dataset.plain ? src.replace('/dark_', '/') : src; if (img.getAttribute('src') === want) return;
    img.onerror = () => { if (!img.dataset.plain) { img.dataset.plain = '1'; this._brandImg(img); } else img.hidden = true; };
    img.hidden = false; img.src = want;
  }
  _fillBrands() { for (const img of this.shadowRoot?.querySelectorAll('img[data-brand]') || []) this._brandImg(img); for (const sp of this.shadowRoot?.querySelectorAll('[data-tint^="brand:"]') || []) this._tint(sp); }
  // tint:<picture>: the picture as a shape in the colour of what is around it, as an icon is - a one-colour logo (an SVG,
  // say) then follows the card's colours (grey, green while charging) instead of its own, and keeps its proportions
  _tint(sp) {
    const v = sp.dataset.tint, brand = /^brand:/.test(v), src = brand ? this._brandSrc(v) : v; if (!src || sp.dataset.src === src) return; sp.dataset.src = src;
    const use = (u) => { const m = `url("${u.replace(/"/g, '%22')}")`; sp.style.webkitMaskImage = m; sp.style.maskImage = m; };
    const im = new Image(); // loaded first: its proportions, and for a brand the plain picture when there is no dark one
    im.onload = () => { if (sp.dataset.src !== src) return; if (im.naturalWidth && im.naturalHeight) sp.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`; use(im.src); };
    im.onerror = () => { if (brand && im.src.includes('/dark_')) im.src = im.src.replace('/dark_', '/'); };
    im.src = src;
  }
  _picImg(host, v) {
    const k = this._picOf(v), img = document.createElement('img'); img.className = 'pic'; img.alt = '';
    if (k === 'brand') { img.dataset.brand = v; host.appendChild(img); this._brandImg(img); return true; }
    if (k === 'tint') { const sp = document.createElement('span'); sp.className = 'pic tint'; sp.dataset.tint = String(v).slice(5); host.appendChild(sp); this._tint(sp); return true; }
    if (k === 'url') { img.src = v; host.appendChild(img); return true; }
    if (k !== 'entity') return false;
    const sp = document.createElement('span'); sp.className = 'picent'; sp.dataset.pe = v; host.appendChild(sp); (this._picEls ||= new Set()).add(sp); this._fillPics(); return true;
  }
  _fillPics() {
    if (!this._picEls?.size || !this._hass) return;
    for (const sp of [...this._picEls]) { if (!sp.isConnected && sp._seen) { this._picEls.delete(sp); continue; } sp._seen = sp._seen || sp.isConnected;
      const a = this._hass.states[sp.dataset.pe]?.attributes || {}, key = a.entity_picture || a.icon || '';
      if (sp.dataset.k === key) continue; sp.dataset.k = key;
      sp.innerHTML = a.entity_picture ? `<img class="pic" src="${String(a.entity_picture).replace(/"/g, '&quot;')}" alt="">` : `<ha-icon icon="${String(a.icon || this._ic('no_icon')).replace(/"/g, '&quot;')}"></ha-icon>`; }
  }
  _icon(host, n, color) {
    const svg = { shades: SHADES_ALL, 'shade-open': SHADE_OPEN, 'shade-closed': SHADE_CLOSED, 'shade-floor': SHADE_FLOOR, 'shade-privacy': SHADE_PRIVACY }[n];
    if (svg) { host.insertAdjacentHTML('beforeend', svg); return; }
    if (this._picImg(host, n)) return;
    if (customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', n); if (color) i.style.color = color; host.appendChild(i); }
  }
  _ctlItems(ctl, side, act, depth = 0) {
    if (depth > 5) return [];
    const v = side ? ctl.targets?.[side]?.[act.id] : act.items;
    if (v == null) return [];
    if (!Array.isArray(v) && typeof v === 'object' && v.same_as) { const a = ctl.actions.find((x) => x.id === v.same_as); return a ? this._ctlItems(ctl, side, a, depth + 1) : []; }
    if (!Array.isArray(v) && typeof v === 'object' && v.same_list_as) { const a = ctl.actions.find((x) => x.id === v.same_list_as); return a ? this._ctlItems(ctl, side, { ...a, do: act.do }, depth + 1) : []; }
    if (!Array.isArray(v) && typeof v === 'object' && v.from) return [].concat(v.from).flatMap((sd) => this._ctlItems(ctl, sd, act, depth + 1));
    return [].concat(v).map((it) => (typeof it === 'string' ? { entity: it, do: act.do } : it.entity && !it.do ? { ...it, do: act.do } : it));
  }
  async _runItems(items) {
    let calls = new Map();
    const flush = () => { for (const c of calls.values()) this._svc(c.d, c.sv, { ...c.data, entity_id: c.ids.length === 1 ? c.ids[0] : c.ids }); calls = new Map(); };
    const add = (d, sv, data, id) => { const k = `${d}.${sv}${JSON.stringify(data)}`, c = calls.get(k) || { d, sv, data, ids: [] }; c.ids.push(id); calls.set(k, c); };
    for (const it of items) {
      if (it && typeof it === 'object' && 'wait' in it) { flush(); await new Promise((r) => setTimeout(r, (+it.wait || 0) * 1000)); continue; }
      if (it && typeof it === 'object' && it.action) { flush(); const [d, sv] = it.action.split('.'); this._svc(d, sv, { ...(it.data || {}), ...(it.target || {}) }); continue; }
      const id = typeof it === 'string' ? it : it?.entity; if (!id) continue;
      const dom = id.split('.')[0], v = it.do, o = v && typeof v === 'object' ? v : { [v]: true };
      if (dom === 'scene' || dom === 'script') { add(dom, 'turn_on', {}, id); continue; }
      if (dom === 'automation') { add(dom, 'trigger', {}, id); continue; }
      if (!v) { console.warn(`house-view-card: no do: for ${id}`); continue; }
      if (dom === 'cover') {
        if ('position' in o) add('cover', 'set_cover_position', { position: o.position }, id);
        else if (o.open || o.on) add('cover', 'open_cover', {}, id); else if (o.close || o.off) add('cover', 'close_cover', {}, id);
        else if (o.toggle) add('cover', 'toggle', {}, id); else if (o.stop) add('cover', 'stop_cover', {}, id);
        continue;
      }
      if ('brightness' in o) { if (dom === 'light') add('light', 'turn_on', { brightness_pct: o.brightness }, id); continue; }
      if (o.on || o.open) add('homeassistant', 'turn_on', {}, id); else if (o.off || o.close) add('homeassistant', 'turn_off', {}, id); else if (o.toggle) add('homeassistant', 'toggle', {}, id);
    }
    flush();
  }
  _closeCPanel() { if (this._cpanel?.heat) { const c = this._cpanel.c; this._cpanel = null; c.fab.classList.remove('on'); this._heat?.close(true); return; }
    this._cpanel?.el.remove(); this._cpanel?.c.fab.classList.remove('on'); this._cpanel = null; this._ctlHl(null); this._panFor(); }
  // room beside (or above) a panel for the house: a panel across the bottom takes the bottom, any other the left side up to its edge
  // the heating history is a column at the side: the house moves into what is left of the screen, gliding there
  _padFor(el) {
    const before = JSON.stringify(this._uiPad || null);
    if (!el || !el.isConnected) this._uiPad = null;
    else { const c = this._card.getBoundingClientRect(), r = el.getBoundingClientRect(), full = r.width > c.width * 0.8;
      this._uiPad = full ? { left: 0, bottom: Math.max(0, Math.round(c.bottom - r.top + 8)) } : { left: Math.max(0, Math.round(r.right - c.left + 8)), bottom: 0 }; }
    if (JSON.stringify(this._uiPad || null) === before) return;
    const st = this._stage, a = st.getBoundingClientRect(); this._layout(); const b = st.getBoundingClientRect();
    if (a.width && b.width && !this._roomOpen && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      st.animate([{ transformOrigin: '0 0', translate: `${a.left - b.left}px ${a.top - b.top}px`, scale: `${a.width / b.width}` }, { transformOrigin: '0 0', translate: '0 0', scale: '1' }], { duration: 350, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  }
  // an action panel lies over the house. Only when something it picks out (a curtain) would be under it does the house slide - not
  // shrink - just far enough: the shortest way that keeps all it picks out on the card
  _panFor() {
    const st = this._stage, pn = this._cpanel && !this._cpanel.heat ? this._cpanel.el : null; if (!st) return;
    let to = [0, 0];
    if (pn?.isConnected && !this._roomOpen) {
      // where things are with the house in its own place (a slide may be on its way), and the panel as laid out (it pops in scaled)
      const now = (getComputedStyle(st).translate || 'none').split(' ').map(parseFloat), x0 = now[0] || 0, y0 = now[1] || 0;
      const o = pn.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 }, m = 12, c = this._card.getBoundingClientRect();
      const p = { l: o.left + pn.offsetLeft - m, r: o.left + pn.offsetLeft + pn.offsetWidth + m, t: o.top + pn.offsetTop - m, b: o.top + pn.offsetTop + pn.offsetHeight + m };
      const hl = (this._coverEls || []).filter((x) => x.b.classList.contains('hl')).map((x) => x.b.getBoundingClientRect()).filter((r) => r.width)
        .map((r) => ({ l: r.left - x0, r: r.right - x0, t: r.top - y0, b: r.bottom - y0 }));
      const under = (dx, dy) => hl.filter((r) => r.r + dx > p.l && r.l + dx < p.r && r.b + dy > p.t && r.t + dy < p.b);
      if (under(0, 0).length) {
        const ways = [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([ux, uy]) => {
          let s = 0;
          for (let i = 0; i < 12; i++) { const u = under(ux * s, uy * s); if (!u.length) break;
            s += Math.max(...u.map((r) => (ux > 0 ? p.r - r.l - s : ux < 0 ? r.r - s - p.l : uy < 0 ? r.b - s - p.t : p.b - r.t - s))) + 1; }
          const fits = !under(ux * s, uy * s).length && hl.every((r) => r.l + ux * s >= c.left && r.r + ux * s <= c.right && r.t + uy * s >= c.top && r.b + uy * s <= c.bottom);
          return { d: [ux * s, uy * s], s, fits };
        }).sort((a, b) => b.fits - a.fits || a.s - b.s);
        to = ways[0].d;
      }
    }
    const v = to[0] || to[1] ? `${Math.round(to[0])}px ${Math.round(to[1])}px` : '';
    if (st.style.translate === v) return;
    if (!st.style.transform) st.style.transition = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? '' : 'translate .35s cubic-bezier(.2, .7, .2, 1)';
    st.style.translate = v;
  }
  async _openHeat(c) { // heating history: its panel and the heat map over the house (heat.js, loaded the first time)
    this._closeCPanel();
    if (!this._heatMod) this._heatMod = await import(new URL(`./heat.js?v=${CARD_VERSION}`, import.meta.url).href);
    if (!this._heat) { this._heat = new this._heatMod.HeatHistory(this); this._heat.onclose = () => { if (this._cpanel?.heat) { this._cpanel.c.fab.classList.remove('on'); this._cpanel = null; } }; }
    this._heat.open(c.ctl); this._cpanel = { el: this._heat.el, c, heat: true }; c.fab.classList.add('on');
  }
  // the curtains a side's actions move, picked out on the plan: those named in its targets, and those an HA scene there sets (a
  // gateway's own scene doesn't tell HA which it moves - those sides show what their other actions name); All = every side's
  _ctlCovers(ctl, sd) {
    const ids = new Set(), sides = sd === 'all' ? Object.keys(ctl.targets || {}) : [sd];
    for (const d of sides) for (const a of ctl.actions) for (const it of this._ctlItems(ctl, d, a)) {
      const id = typeof it === 'string' ? it : it?.entity; if (!id) continue;
      if (id.startsWith('cover.')) ids.add(id);
      else if (id.startsWith('scene.')) for (const x of [].concat(this._hass?.states[id]?.attributes?.entity_id || [])) if (String(x).startsWith('cover.')) ids.add(x);
    }
    return ids;
  }
  _ctlHl(set) {
    for (const { c, b, door } of this._coverEls || []) {
      const on = !!set && [c.entity, c.top, c.bottom].some((id) => id && set.has(id));
      b.classList.toggle('hl', on); b.classList.toggle('dim', !!set && set.size > 0 && !on); if (door) door.svg.classList.toggle('dim', b.classList.contains('dim'));
    }
  }
  _openCPanel(c) {
    this._closeCPanel();
    const m = this._m, ctl = c.ctl, compass = (ctl.type || 'compass') === 'compass', sides = compass ? Object.keys(ctl.targets).filter((k) => k !== 'all') : [];
    const cr = this._card.getBoundingClientRect(), sr = this._stage.getBoundingClientRect();
    const kind = !this._compact ? 'pop' : (cr.width - sr.width) > (cr.height - sr.height) ? 'side' : 'bottom';
    const pn = document.createElement('div'); pn.className = `cpanel ${kind}${compass ? '' : ' plain'}`;
    if (kind === 'pop') { const [v, h] = c.pos || ['bottom', 'left'], fr = c.fab.getBoundingClientRect();
      pn.style[v === 'top' ? 'top' : 'bottom'] = (v === 'top' ? fr.bottom - cr.top : cr.bottom - fr.top) + 12 + 'px';
      if (h === 'right') pn.style.right = cr.right - fr.right + 'px'; else pn.style.left = Math.max(12, fr.left - cr.left) + 'px'; }
    const tgt = document.createElement('div'); tgt.className = 'tgt';
    const big = document.createElement('div'); big.className = 'big';
    let side = null;
    const abtn = ctl.actions.map((a) => { const b = document.createElement('button'); b.type = 'button'; this._icon(b, a.icon || this._ic('action'), a.color);
      const l = document.createElement('span'); l.textContent = a.name || a.id; b.appendChild(l);
      b.addEventListener('click', () => { const items = this._ctlItems(ctl, side, a); if (!items.length) return;
        this._ok(b); setTimeout(() => this._closeCPanel(), 900); this._runItems(items); });
      big.appendChild(b); return [a, b]; });
    if (compass) {
      const ang = (v) => this._screenAngle(v);
      const VEC = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
      const [vx0, vy0, vx1, vy1] = m.view || [0, 0, 1, 1], vw = vx1 - vx0, vh = vy1 - vy0;
      const mini = document.createElement('div'); mini.className = 'mini';
      const R = 39, at = (a, r = R) => [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
      const sun = this._hass?.states['sun.sun'], az = +sun?.attributes?.azimuth, up = sun?.state === 'above_horizon';
      mini.innerHTML = `<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" fill="none" stroke="#ffffff30" stroke-width=".8" stroke-dasharray="1.5 2.5"/><path class="arc" d="" fill="none" stroke="#f2b45c" stroke-width="2.4" stroke-linecap="round"/></svg>`;
      const mh = document.createElement('button'); mh.type = 'button'; mh.className = 'mh'; mh.setAttribute('aria-label', 'All'); mh.style.aspectRatio = `${m.width * vw} / ${m.height * vh}`;
      mh.innerHTML = `<div class="mw" style="left:${-vx0 / vw * 100}%;top:${-vy0 / vh * 100}%;width:${100 / vw}%;height:${100 / vh}%"><img src="${this._img(m.day)}" alt=""></div>`;
      mini.appendChild(mh);
      if (Number.isFinite(az)) { const a = ang([Math.sin(az * Math.PI / 180), Math.cos(az * Math.PI / 180)]), [x, y] = at(a, R + 8), s2 = document.createElement('div'); s2.className = 'sun';
        s2.style.left = x + '%'; s2.style.top = y + '%';
        s2.innerHTML = up ? '<svg viewBox="0 0 30 30"><g stroke="#ffd166" stroke-width="2.2" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map((d) => `<line x1="15" y1="2.5" x2="15" y2="6" transform="rotate(${d} 15 15)"/>`).join('') + '</g><circle cx="15" cy="15" r="6.5" fill="#ffd166"/></svg>'
          : '<svg viewBox="0 0 30 30"><path d="M19 5a10 10 0 1 0 6 16A8 8 0 0 1 19 5z" fill="#c9d6ff"/></svg>';
        mini.appendChild(s2); }
      const dbtn = [];
      const select = (sd) => { side = sd;
        mh.classList.toggle('sel', sd === 'all'); for (const [d, b] of dbtn) b.classList.toggle('sel', d === sd);
        const arc = mini.querySelector('.arc');
        if (sd !== 'all') { const cc = ang(VEC[sd]), [x1, y1] = at(cc - 0.6, R), [x2, y2] = at(cc + 0.6, R); arc.setAttribute('d', `M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`); }
        else arc.setAttribute('d', `M${50 - R} 50 A${R} ${R} 0 1 1 ${50 + R} 50 A${R} ${R} 0 1 1 ${50 - R} 50`);
        const hl = this._ctlCovers(ctl, sd), n = (this._coverEls || []).filter(({ c }) => [c.entity, c.top, c.bottom].some((id) => id && hl.has(id))).length;
        const what = (ctl.name || 'items').toLowerCase(), cnt = n ? ` · ${n} ${n === 1 ? what.replace(/s$/, '') : what}` : '';
        tgt.textContent = sd === 'all' ? `All ${n > 1 ? n + ' ' : ''}${(ctl.name || '').toLowerCase()}`.trim() : `${sd[0].toUpperCase() + sd.slice(1)} side${cnt}`;
        this._ctlHl(hl); if (this._cpanel?.el === pn) this._panFor();
        for (const [a, b] of abtn) b.disabled = !this._ctlItems(ctl, sd, a).length; };
      for (const d of sides) { if (!VEC[d]) { console.warn(`house-view-card: unknown direction ${d}`); continue; } const [x, y] = at(ang(VEC[d]));
        const b = document.createElement('button'); b.type = 'button'; b.className = 'dir'; b.textContent = d[0].toUpperCase(); b.setAttribute('aria-label', `${d} side`);
        b.style.left = x + '%'; b.style.top = y + '%'; b.addEventListener('click', () => select(d)); mini.appendChild(b); dbtn.push([d, b]); }
      if (ctl.targets.all) mh.addEventListener('click', () => select('all')); else mh.disabled = true;
      pn.append(mini, tgt, big);
      select(ctl.targets.all ? 'all' : sides[0]);
    } else {
      tgt.textContent = ctl.name || ''; pn.append(tgt, big);
      for (const [a, b] of abtn) b.disabled = !this._ctlItems(ctl, null, a).length;
    }
    this._ui.appendChild(pn); this._cpanel = { el: pn, c }; c.fab.classList.add('on'); this._panFor();
  }
  _renderCovers() {
    for (const r of this._roomItems || []) { const t = this._roomState(r) + ' ▾'; if (r.ch.textContent !== t) r.ch.textContent = t; }
    for (const { c, b, door } of this._coverEls || []) {
      const covered = this._coveredNow(c);
      if (door) {
        const s = this._hass.states[c.entity], p = parseFloat(s?.attributes?.current_position), st = s?.state;
        const shut = st === 'closed' || (Number.isFinite(p) && p <= 2), moving = st === 'opening' || st === 'closing';
        door.svg.setAttribute('class', 'door' + (shut ? ' shut' : moving ? ' moving' : ' open') + (!s || st === 'unavailable' ? ' unavailable' : '') + (b.classList.contains('dim') ? ' dim' : ''));
        if (Number.isFinite(p) && !shut) door.pg.style.setProperty('--o', String(Math.max(0, 1 - p / 100)));
        else door.pg.style.removeProperty('--o');
      }
      if (c.kind === 'garage') {
        const g = `<svg viewBox="0 0 28 36"><path d="M2 14 14 4l12 10v20H2z" fill="#0b0f15c0" stroke="#f4f7fb" stroke-width="2"/>${covered ? '<path d="M6 17h16v15H6z" fill="#f4f7fb"/><path d="M6 21h16M6 25h16M6 29h16" stroke="#0b0f15" stroke-width="1.2"/>' : '<path d="M6 17h16v3H6z" fill="#f4f7fb"/>'}</svg>`;
        if (b.dataset.g !== g) { b.dataset.g = g; b.innerHTML = g; }
      } else if (c.kind === 'window') {
        // a window: the same glass and frame as the curtains; open = the sash tilted out
        const g = '<svg viewBox="0 0 28 36"><defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f93b3"/><stop offset="1" stop-color="#45627c"/></linearGradient></defs>'
          + `<rect x="2.2" y="2.2" width="23.6" height="31.6" rx="3" fill="${covered ? '#2a3a4b' : 'url(#gl)'}" stroke="${HV.frame}" stroke-width="1.8"/>`
          // the same window open or closed: closed = the panes flat in the frame, open = the sash tilted out (wider at the bottom), still with its cross
          + (covered ? `<path d="M14 3v30M3 18h22" stroke="${HV.frame}" stroke-width="1.4"/>`
                     : `<path d="M5.5 5.5h17l2.5 26h-22z" fill="#8fb7d9" stroke="${HV.frame}" stroke-width="1.4" stroke-linejoin="round"/><path d="M14 5.5v26M4.3 18.8h19.4" stroke="${HV.frame}" stroke-width="1.2"/>`) + '</svg>';
        if (b.dataset.g !== g) { b.dataset.g = g; b.innerHTML = g; }
      } else {
        // a curtain: the same look as in its window - the glass, the curtain where it is now, a shadow where it is going
        const [a, f] = this._fabricNow(c), [ta, tf] = this._fabric(c), y0 = 6 + a * 27, h = Math.max(0, (f - a) * 27);
        let g = `<svg viewBox="0 0 28 36"><defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f93b3"/><stop offset="1" stop-color="#45627c"/></linearGradient></defs>`
          + `<rect x="2.2" y="2.2" width="23.6" height="31.6" rx="3" fill="url(#gl)" stroke="${HV.frame}" stroke-width="1.8"/>`;
        if (Math.abs(ta - a) > 0.03 || Math.abs(tf - f) > 0.03) { const ty = 6 + ta * 27, th = Math.max(0, (tf - ta) * 27); if (th > 0.5) g += `<rect x="3.1" y="${ty}" width="21.8" height="${th}" fill="#0b0f15" opacity=".55"/>`; } // on its way: the shadow, under the curtain
        if (h > 0.5) {
          g += `<rect x="3.1" y="${y0}" width="21.8" height="${h}" fill="${HV.fabric}"/>`;
          for (let y = y0 + 3; y < y0 + h - 0.5; y += 3) g += `<path d="M3.1 ${y}h21.8" stroke="${HV.stripe}" stroke-width=".8"/>`;
        }
        g += `<rect x="1" y="1" width="26" height="4" rx="1.6" fill="${HV.frame}"/>`; // the rail
        if (b.dataset.g !== g) { b.dataset.g = g; b.innerHTML = g + '</svg>'; }
      }
      b.title = this._itemName(c);
    }
    this._sheetRender?.();
  }

  // ---------- warnings ----------
  // rules (explicit, in order), offline devices, low batteries, and entities the configuration refers to that HA doesn't have
  _warnCfg() {
    const w = this._config.warnings;
    return { rules: w.rules, un: { enabled: !!w.offline, ...(w.offline || {}) }, bat: { enabled: !!w.battery, threshold: w.battery?.below ?? 20, ...(w.battery || {}) }, missing: w.missing, placed: w.placed };
  }
  _referenced() { // every entity id written in the configuration (scene prefixes excluded)
    if (this._refs) return this._refs;
    const ids = new Set(this._ids);
    const walk = (v) => { if (typeof v === 'string') { if (/^[a-z_]+\.[a-z0-9_]+$/.test(v) && !v.includes('/')) ids.add(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'prefix' && k !== 'icon' && k !== 'id') walk(x); };
    for (const c of this._config.controls) walk(c.targets), (c.actions || []).forEach((a) => walk(a.items));
    for (const t of this._config.tabs) for (const it of t.items) walk([it.open, it.close, it.scenes, it.entities]);
    for (const r of this._config.rooms) for (const it of r.items) walk([it.entity, it.open, it.close, it.scenes, it.entities]);
    walk(Object.values(this._config.windows || {})); // every entity a window names
    const known = new Set(['sun.sun']); for (const id of known) ids.delete(id);
    return (this._refs = [...ids].filter((id) => /^(light|cover|scene|script|switch|sensor|binary_sensor|climate|camera|media_player|fan|lock|input_boolean|button|input_button|automation|siren|humidifier|valve|lawn_mower|vacuum|device_tracker|weather|water_heater|alarm_control_panel|update|number|select|input_number|input_select)\./.test(id)));
  }
  _excluded(id, o) {
    const e = this._hass.entities?.[id], d = e?.device_id ? this._hass.devices?.[e.device_id] : null;
    if ((o.exclude || []).includes(id)) return true;
    if (e?.hidden) return true; // hidden in HA (visibility off): no warnings about it either
    if (o.exclude_label && ((e?.labels || []).includes(o.exclude_label) || (d?.labels || []).includes(o.exclude_label))) return true;
    if ((o.exclude_integrations || []).includes(e?.platform)) return true;
    if (d && (o.exclude_models || []).some((m) => `${d.model || ''} ${d.model_id || ''}`.toLowerCase().includes(String(m).toLowerCase()))) return true;
    return false;
  }
  _warnings() {
    const h = this._hass, cfg = this._warnCfg(), out = [], name = (s, id) => s?.attributes?.friendly_name || id;
    // order: red rules, yellow rules, red batteries (< half the threshold), offline, other batteries
    // 1. explicit rules, in the order given
    // names of several entities without the words they all start with ("Outdoor affald pap papir", "Outdoor affald rest ..." -> "pap papir", "rest ...")
    const shortNames = (ns) => { if (ns.length < 2) return ns; const ws = ns.map((n) => n.split(/\s+/)); let p = 0;
      while (ws.every((x) => x.length > p + 1 && x[p].toLowerCase() === ws[0][p].toLowerCase())) p++; return ws.map((x) => x.slice(p).join(' ')); };
    cfg.rules.forEach((w, k) => {
      // entity: one entity, entities: several - one line for all that match (e.g. the bins collected tomorrow)
      const ids = [].concat(w.entities || w.entity || []), all = ids.map((id) => [id, h.states[id]]).filter(([, s]) => s);
      const match = (s) => { const v = parseFloat(s.state);
        // below / above a number (both = a band), not_state: anything but these (unavailable/unknown never count), otherwise state (default 'on')
        return w.below != null || w.above != null ? Number.isFinite(v) && (w.below == null || v < w.below) && (w.above == null || v > w.above)
          : w.not_state != null ? !['unavailable', 'unknown'].includes(s.state) && ![].concat(w.not_state).map(String).includes(s.state)
          : [].concat(w.state ?? 'on').map(String).includes(s.state); };
      // for: N = the condition must have held for N minutes, e.g. a short drop-out is no warning. A state counts from the
      // entity's last change; a number (below/above) changes all the time, so the card notes when it first crossed the line
      // (after a reload it starts counting again)
      const num = w.below != null || w.above != null, since = (this._since ||= new Map());
      const due = (t0) => { const t = t0 + w.for * 60000; this._wDue?.push(t); return Date.now() >= t; }; // not yet: a timer for when it is
      const held = (id, s) => { if (!w.for) return true; if (!num) return due(Date.parse(s.last_changed));
        const key = k + '|' + id; if (!since.has(key)) since.set(key, Date.now()); return due(since.get(key)); };
      for (const [id, s] of all) if (num && !match(s)) since.delete(k + '|' + id);
      const hits = all.filter(([id, s]) => match(s) && held(id, s));
      if (!hits.length) return;
      const s = hits[0][1], label = w.name || name(s, hits[0][0]);
      // text: state = the name plus the state as HA shows it (translated), e.g. "Nilan: Supply fan error";
      // text: names = the name plus the names of the entities that match, e.g. "Bins tomorrow: pap papir, glas metal"
      const st = w.text === 'state' ? hits.map(([, x]) => (h.formatEntityState ? h.formatEntityState(x) : x.state)).join(', ')
        : w.text === 'names' ? shortNames(hits.map(([id, x]) => name(x, id))).join(', ') : null;
      const text = st ? `${label}: ${st}` : label;
      // done: input_boolean.x = it can be marked as done on the screen (shared, so everyone sees it); done = grey "... ✓" instead
      const done = w.done && h.states[w.done]?.state === 'on';
      // every rule comes before the batteries: red rules first, then yellow rules, then red batteries, offline, other batteries
      // grey after colour: info: true (information, not a fault, e.g. the wall tablet is off its charger) and a rule that
      // fires because its entity is unavailable come after the yellow rules
      const grey = !!w.info || s.state === 'unavailable';
      out.push({ id: hits[0][0], at: w.at, rank: (done ? 2500 : w.critical && !grey ? 0 : grey ? 2000 : 1000) + k, crit: !!w.critical && !w.info && !done,
        off: done || !!w.info || s.state === 'unavailable', icon: done ? (w.done_icon || this._ic('warning_done')) : w.icon || this._ic('warning'),
        text: done ? `${text} ✓` : text, done: w.done, doneState: done, label: w.done_name, tap: w.tap, window: w.window });
    });
    const ruled = new Set(cfg.rules.flatMap((w) => [].concat(w.entities || w.entity || [])));
    const ruledDev = new Set([...ruled].map((id) => h.entities?.[id]?.device_id).filter(Boolean));
    // 1a. bins: the day before collection, the bins not yet out - yellow from the start of the day, red from red_from
    for (const t of this._config.tabs) for (const it of t.items) if (it.type === 'waste' && !out.some((w) => w.wasteOf === it)) {
      const st = this._wasteState(it); if (st.level !== 'soon' && st.level !== 'now') continue;
      if (st.level === 'soon') { const [hh, mm] = String(it.red_from).split(':').map(Number), d = new Date(); d.setHours(hh || 0, mm || 0, 0, 0); this._wDue?.push(+d); } // red from then
      // no pin on the map: the bins chip itself already shows it there; the line in the list stays
      out.push({ id: st.waiting[0].entity, rank: st.level === 'now' ? -1 : 999, crit: st.level === 'now', icon: this._ic('waste'),
        text: `Bins tomorrow: ${st.waiting.map((b) => b.name).join(', ')}`, waste: it, wasteOf: it });
    }
    // key entities: a device that has them is unavailable only when they are (the rest of it is ignored)
    const keys = new Map(); for (const id of this._config.warnings.key_entities || []) { const d = h.entities?.[id]?.device_id; if (d) { if (!keys.has(d)) keys.set(d, []); keys.get(d).push(id); } }
    const isDown = (id, lim) => { const s = h.states[id]; if (!s || s.state !== 'unavailable') return false; const t = Date.parse(s.last_changed); if (t > lim) this._wDue?.push(t + (Date.now() - lim)); return t <= lim; };
    const keyDown = (id, lim) => { const k = keys.get(h.entities?.[id]?.device_id); return k ? k.every((x) => isDown(x, lim)) : isDown(id, lim); };
    // 1b. placed: everything on the plan that is unavailable is shown where it is (grey pin), not in the general offline list
    if (cfg.placed) {
      const lim = Date.now() - cfg.placed.after_minutes * 60000, seen = new Set();
      const ids = (it) => [it.entity, it.top, it.bottom, it.occupancy, ...[].concat((it.sensors || []).map((x) => x.entity), it.climate || [], it.temperature || [], it.humidity || [], it.floor || [], it.co2 || [])].filter((x) => typeof x === 'string');
      // one warning per thing on the plan (a motion sensor's occupancy + PIR, a TDBU's two rails, a room's sensors), not per entity
      for (const t of this._config.tabs) for (const it of t.items) {
        if (!it.at || it.type === 'cover_room' || it.type === 'warning_pins') continue;
        const down = ids(it).filter((id) => {
          if (seen.has(id) || ruled.has(id)) return false; seen.add(id);
          if (this._excluded(id, { ...(cfg.un || {}), ...cfg.placed })) return false; // the offline list's exclusions, plus placed's own
          if (it.hide_unavailable === true || this._seasonal(id)) return false; // may be taken out of the wall: no fault
          return keyDown(id, lim);
        });
        if (!down.length) continue;
        // one line per device: a sensor's occupancy + PIR are one, two different sensors in one room are two
        const byDev = new Map();
        for (const id of down) { ruled.add(id); const d = h.entities?.[id]?.device_id; if (d) ruledDev.add(d); const k = d || id; if (!byDev.has(k)) byDev.set(k, []); byDev.get(k).push(id); }
        const devName = (k, list) => { const d = h.devices?.[k]; return d ? d.name_by_user || d.name : name(h.states[list[0]], list[0]); };
        // the whole device: all its main entities down = unavailable, some = partly unavailable (how many of how many)
        const devState = (k) => { if (!h.devices?.[k]) return 'unavailable'; const main = Object.entries(h.entities || {}).filter(([eid, e]) => e.device_id === k && !e.hidden && !e.entity_category && h.states[eid]);
          if (keys.has(k)) return 'unavailable'; // its key entities are down: that is the whole story
          const dn = main.filter(([eid]) => h.states[eid].state === 'unavailable').length; return !main.length || dn === main.length ? 'unavailable' : `partly unavailable (${dn} of ${main.length})`; };
        for (const [k, list] of byDev) {
          const shared = this._devUses(k) > 1, own = it.name || (it.type === 'climate' || shared ? this._itemName(it) : ''); // name:, a room's area, or the entity of a shared device
          const label = byDev.size === 1 ? own || devName(k, list)
            : `${own ? own + ': ' : ''}${devName(k, list)}`;
          out.push({ id: list[0], at: it.at, rank: 19000, crit: false, off: true, un: true, icon: this._ic('offline'), text: `${label} ${devState(k)}` });
        }
      }
    }
    // 2. offline devices (one line per device, only when all its main entities are down)
    if (cfg.un.enabled && h.entities) {
      const lim = Date.now() - cfg.un.after_minutes * 60000, byDev = new Map();
      for (const [id, e] of Object.entries(h.entities)) {
        const s = h.states[id]; if (!s || e.hidden || e.entity_category || ruled.has(id) || this._excluded(id, cfg.un) || this._seasonal(id)) continue;
        if (keys.has(e.device_id) && !keys.get(e.device_id).includes(id)) continue; // only its key entities count
        if (e.device_id && ruledDev.has(e.device_id)) continue; // a device with rules: its own rule says it is offline, at its place
        const k = e.device_id || id; if (!byDev.has(k)) byDev.set(k, []); byDev.get(k).push([id, s]);
      }
      for (const [k, list] of byDev) {
        for (const [, s] of list) if (s.state === 'unavailable' && Date.parse(s.last_changed) >= lim) this._wDue?.push(Date.parse(s.last_changed) + (Date.now() - lim));
        if (!list.every(([, s]) => s.state === 'unavailable' && Date.parse(s.last_changed) < lim)) continue;
        const d = h.devices?.[k];
        out.push({ id: list[0][0], at: cfg.un.at, rank: 20000, crit: false, off: true, un: true, icon: this._ic('offline'), text: `${d ? d.name_by_user || d.name : name(list[0][1], list[0][0])} unavailable` }); // HA's own word, as everywhere else
      }
    }
    // 3. low batteries
    if (cfg.bat.enabled) {
      const lim = cfg.bat.threshold;
      for (const [id, s] of Object.entries(h.states)) {
        if (s.attributes?.device_class !== 'battery' || ruled.has(id) || this._excluded(id, cfg.bat)) continue;
        const v = parseFloat(s.state);
        if (id.startsWith('sensor.') && Number.isFinite(v) && v < lim)
          out.push({ id, at: cfg.bat.at, rank: (v < lim / 2 ? 5000 : 30000) + v, crit: v < lim / 2, icon: this._ic('battery_low'), text: `${name(s, id).replace(/ battery( level)?$/i, '')} ${Math.round(v)}%` });
        else if (id.startsWith('binary_sensor.') && s.state === 'on')
          out.push({ id, at: cfg.bat.at, rank: 30000, crit: false, icon: this._ic('battery_low'), text: name(s, id) });
      }
    }
    // 4. the configuration refers to an entity HA doesn't have (renamed, removed, or a scene not created yet)
    if (cfg.missing) for (const id of this._referenced()) if (!h.states[id]) out.push({ id, rank: 25000, crit: false, off: true, icon: this._ic('unknown_entity'), text: `Unknown: ${id}` });
    return out.sort((a, b) => a.rank - b.rank);
  }
  _warnBtn(w) {
    const b = document.createElement('button'); b.type = 'button'; b.className = w.crit ? 'crit' : w.off ? 'off' : '';
    if (customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', w.icon); b.appendChild(i); }
    const t = document.createElement('span'); t.className = 'txt'; t.textContent = w.text; b.append(t); b.title = w.text;
    b.addEventListener('click', () => {
      if (b.parentElement === this._warn && t.scrollWidth > t.clientWidth + 1) return this._warnSheet(); // cut text: the list of all shows it whole
      return w.waste ? this._wasteSheet(w.waste) : w.done ? this._doneSheet(w) : this._warnOpen(w);
    }); return b;
  }
  // a warning opens its device - all its values, so the whole thing can be judged (one sensor of fifteen being down says
  // little) - unless the rule says tap: entity, or the entity has no device
  _warnOpen(w) {
    const dev = this._hass.entities?.[w.id]?.device_id;
    if (w.window) { this._drill(); return this._openWindow(w.window, w.id); } // the rule's window: in the YAML
    if (!(w.tap === 'entity' || !dev)) this._drill(); return w.tap === 'entity' || !dev ? this._moreInfo(w.id) : this._openDevice(w.id);
  }
  // a warning that can be marked as done: one big button, shared through the input_boolean (the next cycle resets it in HA)
  _doneSheet(w) {
    const body = this._sheet(w.text.replace(/ ✓$/, '')), on = w.doneState;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'donebtn' + (on ? ' on' : '');
    this._icon(b, this._ic(on ? 'undo' : 'mark_done')); const l = document.createElement('span'); l.textContent = on ? 'Not done after all' : 'Mark as done'; b.appendChild(l);
    b.addEventListener('click', () => { this._ok(b); this._svc('input_boolean', on ? 'turn_off' : 'turn_on', { entity_id: w.done }); setTimeout(() => this._closeSheet(), 700); });
    const more = document.createElement('button'); more.type = 'button'; more.className = 'room'; more.textContent = 'Details ›'; more.addEventListener('click', () => this._warnOpen(w));
    body.append(b, more);
  }
  // the markers of a device with a warning take its colour: yellow, red when critical; grey ones (information, unavailable) don't,
  // as the marker shows unavailable itself. A warning counts for every marker of its entity or of its device.
  _markWarn(list) {
    const h = this._hass, dev = (id) => h.entities?.[id]?.device_id, lvl = new Map();
    for (const w of list) { if (w.off || !w.id) continue; const v = w.crit ? 2 : 1; for (const k of [w.id, dev(w.id) && 'd:' + dev(w.id)]) if (k) lvl.set(k, Math.max(lvl.get(k) || 0, v)); }
    for (const { el } of this._els || []) { const it = el._hv; let v = 0;
      if (it && lvl.size) for (const id of this._itemIds(it)) v = Math.max(v, lvl.get(id) || 0, lvl.get('d:' + dev(id)) || 0);
      el.classList.toggle('wr', v === 2); el.classList.toggle('wy', v === 1); }
  }
  // the warnings of the open room at the top of its panel: those of an entity or device in its HA area(s), or of the device of
  // something on its picture - the battery of a door sensor no marker shows, too
  _renderRoomWarn(all) { const k = FIT.keepPlace(() => this._rpanel?.querySelector('.rwarn')); this._renderRoomWarn0(all); k(); }
  _renderRoomWarn0(all = this._warnList) {
    const r = this._roomOpen, box = this._rpanel?.querySelector('.rwarn'); if (!r || !box) return;
    const h = this._hass, ents = h?.entities || {}, devs = h?.devices || {}, areas = [].concat(r.area || []), dev = (id) => ents[id]?.device_id;
    const shownDev = new Set([...(this._roomShown || [])].map(dev).filter(Boolean));
    const list = (all || []).filter((w) => w.id && (areas.includes(ents[w.id]?.area_id || devs[dev(w.id)]?.area_id) || this._roomShown?.has(w.id) || shownDev.has(dev(w.id))));
    const lv = (w) => (w.crit ? 0 : w.off ? 2 : 1); list.sort((a, b) => lv(a) - lv(b)); // red, then yellow, then grey
    const key = JSON.stringify(list.map((w) => [w.text, w.crit, w.off])); if (key === this._rwKey) return; this._rwKey = key;
    box.textContent = ''; if (!list.length) return;
    box.insertAdjacentHTML('beforeend', `<h4>${list.length === 1 ? 'Warning' : `Warnings (${list.length})`}</h4>`);
    const g = document.createElement('div'); g.className = 'warnall'; g.append(...list.map((w) => this._warnBtn(w))); box.appendChild(g);
  }
  _renderWarnings() {
    if (!this._warn) return;
    // Only on a change. HA gives a new state object only to an entity that changed, so those not the same object as at the
    // last look are the changes; the warnings are worked out again when one of them can matter: an entity the card uses, a
    // battery, something going unavailable or back, an entity added or removed. What turns with time alone (for:, offline
    // after N minutes, a bin's red_from) sets a timer for the moment it turns
    const st = this._hass?.states || {}, prev = this._wPrev; if (this._wIdsOf !== this._ids) { this._wIdsOf = this._ids; this._wUsed = new Set(this._ids || []); } const used = this._wUsed;
    const counts = (id, a, b) => used.has(id) || !a || !b || a.state === 'unavailable' || b.state === 'unavailable' || a.attributes?.device_class === 'battery' || b.attributes?.device_class === 'battery';
    let go = !prev || this._warnKey === undefined || this._wDueHit;
    if (!go) for (const id in st) if (st[id] !== prev[id] && counts(id, st[id], prev[id])) { go = true; break; }
    if (!go) for (const id in prev) if (!(id in st)) { go = true; break; }
    this._wPrev = st; this._wDueHit = false; if (!go) return;
    this._wDue = []; const list = this._warnings(), key = JSON.stringify(list), u = this._config.ui.warnings;
    this._markWarn(list); this._renderRoomWarn(list);
    clearTimeout(this._wtT); const now = Date.now(), next = Math.min(...this._wDue.filter((t) => t > now));
    if (Number.isFinite(next)) this._wtT = setTimeout(() => { this._wDueHit = true; this._renderWarnings(); }, Math.min(next - now + 50, 2 ** 31 - 1));
    if (key === this._warnKey) return;
    // a warning that wasn't there before opens a folded list again
    const before = new Set((this._warnList || []).map((w) => w.text));
    if (this._warnList && list.some((w) => !before.has(w.text))) this._warnFold = null;
    this._warnKey = key; this._warnList = list;
    const folded = this._compact || (this._warnFold ?? u.collapse === 'closed');
    this._warn.classList.toggle('folded', folded);
    const max = u.max;
    this._warn.replaceChildren(...(folded ? [] : list.slice(0, max).map((w) => this._warnBtn(w))));
    if (list.length && folded) { // one badge (worst severity colour + count); phone: tap = list of all, tablet: tap = unfold
      const b = document.createElement('button'); b.type = 'button'; b.className = 'wbadge ' + (list.some((w) => w.crit) ? 'crit' : list.every((w) => w.off) ? 'off' : '');
      b.setAttribute('aria-label', `${list.length} warnings`); b.title = list.map((w) => w.text).join('\n');
      if (customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', this._ic('warnings')); b.appendChild(i); } else b.append('!');
      const c = document.createElement('span'); c.className = 'cnt'; c.textContent = list.length; b.appendChild(c);
      b.addEventListener('click', () => { if (this._compact) this._warnSheet(); else { this._warnFold = false; this._warnKey = undefined; this._wt = 0; this._renderWarnings(); } });
      this._warn.appendChild(b);
    }
    if (!folded && list.length > max) {
      const more = document.createElement('button'); more.type = 'button'; more.textContent = `+${list.length - max} more`;
      more.addEventListener('click', () => this._warnSheet()); this._warn.appendChild(more);
    }
    if (!folded && list.length) { // fold the list away (e.g. to show the house off); a new warning unfolds it again
      const f = document.createElement('button'); f.type = 'button'; f.className = 'wfold'; f.setAttribute('aria-label', 'Fold warnings'); f.title = 'Fold';
      f.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M7.4 15.4 12 10.8l4.6 4.6L18 14l-6-6-6 6z"/></svg>';
      f.addEventListener('click', () => { this._warnFold = true; this._warnKey = undefined; this._wt = 0; this._renderWarnings(); }); this._warn.appendChild(f);
    }
    // pins on the house (at: [x, y] on a rule, battery or offline): one pin per place. Several warnings at one place
    // share the pin: red when any is red, the most important one's icon, a count, and a tap lists them all.
    for (const p of this._wpins || []) p.remove();
    const groups = new Map();
    for (const w of list) if (w.at) { const k = w.at.map((v) => (+v).toFixed(3)).join(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(w); }
    this._wpins = [...groups.values()].map((ws) => { const at = ws[0].at;
      const w = ws[0], crit = ws.some((x) => x.crit), off = ws.every((x) => x.off), un = ws.every((x) => x.un); // un: the device does not answer
      // only a pin that asks for something (mark as done, bins out) is a button, and it pulses; the rest only show where a
      // problem is - small, flat, and a tap goes through to the room (the list at the side has them all)
      const act = ws.some((x) => x.done || x.waste);
      const b = document.createElement(act ? 'button' : 'div'); if (act) b.type = 'button';
      b.className = 'wpin' + (crit ? ' crit' : off ? ' off' : '') + (act ? '' : ' ind') + (this._pinTabs.has(this._mode) ? ' vis' : '');
      this._at(b, at); b.title = ws.map((x) => x.text).join('\n');
      if (customElements.get('ha-icon')) { const i = document.createElement('ha-icon'); i.setAttribute('icon', !act && un ? this._ic('offline') : w.icon); b.appendChild(i); } else b.textContent = '!';
      if (ws.length > 1) { const n = document.createElement('span'); n.className = 'pcnt'; n.textContent = ws.length; b.appendChild(n); }
      if (act) b.addEventListener('click', () => { if (ws.length === 1) return w.waste ? this._wasteSheet(w.waste) : w.done ? this._doneSheet(w) : this._warnOpen(w);
        const body = this._sheet(`Here (${ws.length})`), g = document.createElement('div'); g.className = 'warnall'; g.append(...ws.map((x) => this._warnBtn(x))); body.appendChild(g); });
      this._world.appendChild(b); return b;
    });
  }
  _warnSheet() {
    const body = this._sheet(`Warnings (${this._warnList.length})`, 'warnings'), g = document.createElement('div'); g.className = 'warnall';
    g.append(...this._warnList.map((w) => this._warnBtn(w))); body.appendChild(g);
  }

  // ---------- motion ----------
  _renderMotion() {
    const ago = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
    for (const { mo, el, t } of this._motEls || []) {
      const ss = mo.sensors.map((x) => x.entity), st = [mo.occupancy].concat(ss).filter(Boolean).map((id) => [id, this._hass.states[id]]);
      const on = (id) => this._hass.states[id]?.state === 'on';
      const occ = mo.occupancy ? on(mo.occupancy) : ss.some(on), act = mo.sensors.filter((x) => MOTION_TYPES[x.type].moves && on(x.entity));
      el.classList.toggle('occ', !!occ); el.classList.toggle('mov', act.length > 0);
      el.classList.toggle('unavailable', st.every(([, x]) => !x || x.state === 'unavailable' || x.state === 'unknown'));
      let txt = '';
      if (el.classList.contains('unavailable')) txt = 'Offline';
      else if (act.some((x) => x.name)) txt = act.find((x) => x.name).name; // a sensor with a name of its own says what it saw (Person, Ring)
      else if (!occ && !act.length) {
        const last = Math.max(0, ...st.map(([, x]) => (x && x.state === 'off' ? Date.parse(x.last_changed) : 0)));
        if (last) txt = ago(Date.now() - last);
      }
      if (t.textContent !== txt) t.textContent = txt;
      el.title = this._itemName(mo);
    }
  }

  // ---------- cameras: live only while a tab with cameras is open; tap = maximise, hold = more-info ----------
  async _camView(id, host, ratio) {
    host.textContent = '';
    const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
    if (helpers) { // HA's own picture-entity card: picks WebRTC/HLS/MJPEG itself
      const el = helpers.createCardElement({ type: 'picture-entity', entity: id, camera_view: 'live', ...(ratio ? { aspect_ratio: `${Math.round(ratio * 1000)}:1000` } : {}), show_name: false, show_state: false, tap_action: { action: 'none' }, hold_action: { action: 'none' } });
      el.hass = this._hass; host.appendChild(el); this._camViews.push(el); return;
    }
    const img = document.createElement('img'); host.appendChild(img); // fallback outside HA: refreshed snapshot
    const tick = () => { const p = this._hass?.states[id]?.attributes?.entity_picture; if (p) img.src = p + (p.includes('?') ? '&' : '?') + 't=' + Date.now(); };
    tick(); const iv = setInterval(tick, 2000); this._camTimers.push(iv);
  }
  // tile format: tile.aspect when given (16/9, 4:3, 1.33), otherwise the camera's own format, read once from its snapshot
  _fixedAspect(v) { if (v == null || v === 'auto') return null; const [a, b] = String(v).split(/[\/:x]/).map(Number); const r = b ? a / b : a; return r > 0 ? r : null; }
  _camAspect(c) { return this._fixedAspect(c.tile?.aspect) || this._camR?.[c.entity] || 16 / 9; }
  _camRatio(id) {
    this._camR ||= {}; this._camRq ||= {}; this._camFail ||= {};
    if (this._camR[id] || this._camRq[id]) return this._camRq[id] || Promise.resolve(this._camR[id]);
    if (Date.now() - (this._camFail[id] || 0) < 600000) return Promise.resolve(null); // a snapshot that failed is not asked for again for 10 minutes
    const p = this._hass?.states[id]?.attributes?.entity_picture; if (!p) return Promise.resolve(null);
    return (this._camRq[id] = new Promise((res) => {
      const im = new Image(); im.onload = () => { const r = im.naturalWidth / im.naturalHeight; if (r > 0) this._camR[id] = r; res(this._camR[id] || null); };
      im.onerror = () => { delete this._camRq[id]; this._camFail[id] = Date.now(); res(null); }; im.src = p + (p.includes('?') ? '&' : '?') + 't=' + Date.now();
    }));
  }
  _learnAspects() { // ask a camera without a fixed aspect for its format (one snapshot), only while its tab is open - a snapshot can make a
    // camera start its stream - then re-fit the tiles and the crop
    for (const { c, t } of this._camTiles || []) {
      if (c.tab !== this._mode || this._roomOpen) continue;
      if (this._fixedAspect(c.tile?.aspect) || this._camR?.[c.entity] || this._camRq?.[c.entity] || this._camDown(c.entity)) continue;
      this._camRatio(c.entity).then((r) => { if (!r) return; t.style.aspectRatio = String(r); this._setupCrop(); this._cropKey = undefined; if (this._card) this._layout();
        // a picture already playing was started in the format guessed before: start it again in the camera's own
        if (c.tab === this._mode && t.dataset.down === 'false') this._camView(c.entity, t.querySelector('.v'), r); });
    }
  }
  _camDown(id) { const st = this._hass?.states[id]; return !st || st.state === 'unavailable' || st.state === 'unknown'; }
  _startCams() {
    this._stopCams();
    for (const { c, t } of this._camTiles || []) if (c.tab === this._mode) { t.dataset.down = this._camDown(c.entity); if (t.dataset.down === 'false') this._camView(c.entity, t.querySelector('.v'), this._camAspect(c)); }
  }
  _renderCams() {
    this._learnAspects();
    for (const { c, t } of this._camTiles || []) {
      const down = this._camDown(c.entity);
      t.classList.toggle('unavailable', down);
      if (c.tab === this._mode && String(down) !== t.dataset.down) {
        t.dataset.down = down; const v = t.querySelector('.v');
        if (down) v.textContent = ''; else this._camView(c.entity, v, this._camAspect(c));
      }
    }
  }
  _stopCams() {
    for (const iv of this._camTimers || []) clearInterval(iv);
    this._camTimers = []; this._camViews = [];
    for (const { t } of this._camTiles || []) t.querySelector('.v').textContent = ''; // removing the elements ends the streams
    this._camClose();
  }
  _camMax(c) {
    this._camClose();
    const f = document.createElement('div'); f.className = 'camfull';
    f.innerHTML = '<div class="v"></div><span class="n"></span><button class="x" type="button" aria-label="Close">×</button>';
    f.querySelector('.n').textContent = c.name || c.entity;
    f.addEventListener('click', () => this._camClose());
    const full = c.full && this._hass.states[c.full] ? c.full : c.entity;
    const r = (full === c.entity ? this._camAspect(c) : this._fixedAspect(c.tile?.aspect) || this._camR?.[full] || this._camAspect(c));
    this._camView(full, f.querySelector('.v'), r);
    this._ui.appendChild(f); this._camFull = f; this._camFullR = r; this._fitCamFull();
    if (full !== c.entity && !this._camR?.[full]) this._camRatio(full).then((x) => { if (x && this._camFull === f && !this._fixedAspect(c.tile?.aspect)) { this._camFullR = x; this._fitCamFull(); } }); this._stage.classList.add('camopen'); this._card?.classList.add('dim-cam'); this._armIdle();
  }
  _fitCamFull() { // contain: the whole picture, as large as the card allows
    const f = this._camFull, r = this._camFullR; if (!f || !r) return;
    const b = this._ui.getBoundingClientRect(), w = Math.min(b.width * 0.94, b.height * 0.92 * r), h = w / r;
    Object.assign(f.style, { inset: 'auto', left: (b.width - w) / 2 + 'px', top: (b.height - h) / 2 + 'px', width: w + 'px', height: h + 'px' });
  }
  _camClose() { this._stage?.classList.remove('camopen'); this._card?.classList.remove('dim-cam'); if (this._camFull) { this._camFull.remove(); this._camFull = null; this._armIdle(); } }

  // a window put together in the YAML (windows: <name>), drawn by windows.js (loaded the first time)
  async _openWindow(name, entityId, tab) { (await this._win()).openWindow(this, name, this._config.windows?.[name], entityId, { tab }); }
  // a device in a window of its own (no navigation away from the dashboard): every value it has, tap one for its details
  // the device's values; readOnly: only what it reports opens its details (history, statistics) - nothing can be switched, set or run
  // since when a thing has had its state - HA's last change (a restart of HA starts it again, as everywhere in HA): today the time,
  // yesterday, the weekday within a week, else the date. Nothing for what is unavailable or not known
  _sinceText(s) {
    if (typeof s === 'string') s = this._hass?.states[s];
    const t = Date.parse(s?.last_changed); if (!Number.isFinite(t) || ['unavailable', 'unknown'].includes(s.state)) return '';
    const lang = this._hass?.locale?.language || [], f = this._hass?.locale?.time_format, h12 = f === '12' ? true : f === '24' ? false : undefined;
    const d = new Date(t), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(new Date()) - day(d)) / 864e5);
    const hm = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hour12: h12 });
    return n <= 0 ? `since ${hm}` : n === 1 ? `since yesterday ${hm}` : n < 7 ? `since ${d.toLocaleDateString(lang, { weekday: 'short' })} ${hm}` : `since ${d.toLocaleDateString(lang, { day: 'numeric', month: 'short' })}`;
  }
  _sinceOf(ids) { const l = ids.map((id) => this._hass?.states[id]).filter(Boolean).sort((a, b) => Date.parse(b.last_changed) - Date.parse(a.last_changed)); return this._sinceText(l[0]); } // the latest of them
  _itemOf(entityId) { return this._els?.find(({ el }) => el._hv?.entity === entityId)?.el._hv; } // the marker of an entity, from the YAML
  _openDevice(entityId, { readOnly = false } = {}) {
    if (this._itemOf(entityId)?.tap === 'turn-on') readOnly = true; // what must stay on, however its values are opened (a warning, a reload)
    const h = this._hass, ents = h.entities || {}, dev = ents[entityId]?.device_id, d = dev && h.devices?.[dev];
    if (!d) return readOnly ? undefined : this._moreInfo(entityId);
    const dn = d.name_by_user || d.name || '', body = this._sheet(dn || entityId, `device:${entityId}`), g = document.createElement('div'); g.className = 'devl'; body.appendChild(g);
    const ids = Object.entries(ents).filter(([id, e]) => e.device_id === dev && !e.hidden && h.states[id] && !(readOnly && /^(input_)?button\./.test(id))).map(([id]) => id);
    // grouped: what you switch, what you command, what it reports, then its settings and diagnostics (folded)
    const grp = (id) => { const dom = id.split('.')[0], cat = ents[id]?.entity_category;
      if (['switch', 'light', 'fan', 'input_boolean', 'number', 'select', 'media_player', 'climate', 'cover', 'lock'].includes(dom) && !cat) return 0;
      if (['button', 'input_button'].includes(dom) && cat !== 'diagnostic') return 1; if (!cat) return 2; return 3; };
    const order = (id) => (/_screen$/.test(id) ? -1 : 0) + ({ switch: 0, light: 0, fan: 0, number: 1, select: 1, sensor: 2, binary_sensor: 3 }[id.split('.')[0]] ?? 4); // a screen's own switch on top
    ids.sort((a, b) => grp(a) - grp(b) || order(a) - order(b) || a.localeCompare(b));
    const GN = [readOnly ? 'Switches' : 'Controls', 'Commands', 'Status', 'Settings and diagnostics']; let last = -1, host = g;
    const rows = ids.map((id) => {
      const gi = grp(id); if (gi !== last) { last = gi; if (gi === 3 && ids.length > 8) { const d = document.createElement('details'); d.className = 'devg'; d.innerHTML = `<summary>${GN[gi]}</summary>`; g.appendChild(d); host = d; } else { const h4 = document.createElement('h5'); h4.className = 'devh'; h4.textContent = GN[gi]; g.appendChild(h4); host = g; } }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'devr';
      const si = this._iconEl(b, null, 'lamp'); const nm = document.createElement('span'); const v = document.createElement('b'); b.append(nm, v);
      const sn = document.createElement('small'); sn.className = 'sn'; nm.append(document.createTextNode(''), sn);
      // switches and lights switch right here (the tablet's screen, a plug), a button is pressed; anything else opens its details
      const dom = id.split('.')[0], act = ['switch', 'light', 'input_boolean', 'fan'].includes(dom) ? 'toggle' : ['button', 'input_button'].includes(dom) ? 'press' : null;
      if (readOnly) { if (['sensor', 'binary_sensor'].includes(dom)) this._hold(b, () => this._moreInfo(id), () => this._moreInfo(id)); else { b.classList.add('ro'); b.disabled = true; } host.appendChild(b); return { id, b, si, nm, v, sn }; }
      if (act) b.classList.add('act');
      const risky = act === 'press' && new RegExp(this._config.ui?.hold_to_press || 'restart|reboot|reset|shutdown|power_?off|clear|factory', 'i').test(id); // restarting the wall tablet: only with a hold
      const run = () => { if (this._hass.states[id]?.state === 'unavailable') return; this._ok(b); this._svc(act === 'toggle' ? 'homeassistant' : dom, act === 'toggle' ? 'toggle' : 'press', { entity_id: id }); }; // HA cannot reach it: nothing to run
      if (risky) b.classList.add('risky');
      this._hold(b, () => (!act || risky ? this._moreInfo(id) : run()), () => (risky ? run() : this._moreInfo(id)));
      host.appendChild(b); return { id, b, si, nm, v, sn };
    });
    const b2 = (id) => /restart|reboot|reset|shutdown|power_?off|clear|factory/.test(id);
    const draw = () => { for (const { id, b, si, nm, v, sn } of rows) { const st = this._hass.states[id]; if (si) { si.hass = this._hass; si.stateObj = st; }
      const n = st?.attributes?.friendly_name || id, nt = dn && n.startsWith(dn) ? n.slice(dn.length).trim() || n : n; if (nm.firstChild.nodeValue !== nt) nm.firstChild.nodeValue = nt;
      // since when, for a state - not a number, a time or a command, which change all the time or say their own time
      const word = st && !/^(button|input_button|scene|script)\./.test(id) && !Number.isFinite(parseFloat(st.state)) && st.attributes?.device_class !== 'timestamp' && !Number.isFinite(Date.parse(st.state));
      const since = word ? this._sinceText(st) : ''; if (sn.textContent !== since) sn.textContent = since;
      const na = st?.state === 'unavailable'; b.classList.toggle('na', na);
      const t = na ? 'Unavailable' : /^(button|input_button)\./.test(id) ? (b2(id) ? 'Hold' : 'Run') : st ? (this._hass.formatEntityState ? this._hass.formatEntityState(st) : st.state) : '–'; if (v.textContent !== t) v.textContent = t; } }; // a command shows what a tap does, not when it last ran
    this._sheetRenders.push(draw); draw();
  }
  // history: on a marker - its on/off (not for what must not be turned off), its readings over the last day shaded while it was
  // on, then all its device's values (read only for what must not be turned off)
  async _openHistory(entityId, it, readOnly) {
    const name = it.name || this._hass?.states[entityId]?.attributes?.friendly_name || entityId, h = it.history;
    const o = h && typeof h === 'object' && !Array.isArray(h) ? h : { entities: h };
    // what must stay on: when it was off, in red, listed; else when it was on
    const shade = readOnly ? { entity: entityId, is: 'off', label: 'Off', color: '#ff8a7a59', list: true } : { entity: entityId, is: 'on', label: 'On' };
    const w = { title: name, blocks: [...(readOnly ? [] : [{ type: 'switches', items: [{ entity: entityId, label: 'On' }] }]),
      { type: 'history', entities: [].concat(o.entities || []), hours: o.hours, periods: o.periods, shade }, { type: 'device', entity: entityId, read_only: readOnly }] };
    (await this._win()).openWindow(this, `history:${entityId}`, w, entityId, { key: () => `history:${entityId}` });
  }
  _devicePage(entityId) { // HA's own page for the device (Settings > Devices), as if navigated to in HA
    const dev = this._hass.entities?.[entityId]?.device_id; if (!dev) return this._moreInfo(entityId);
    history.pushState(null, '', `/config/devices/device/${dev}`); window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }
  _moreInfo(entityId) {
    this._drillFrom = null; // HA's own dialog: no window of ours is opened from here
    if (entityId) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  // ---------- day / night ----------
  _dayFactor() {
    const h = this._hass, c = this._config.background, clamp = (v) => Math.min(1, Math.max(0, v));
    const lux = c.lux_entity ? parseFloat(h.states[c.lux_entity]?.state) : NaN;
    if (Number.isFinite(lux)) {
      const lo = Math.max(0.1, c.lux_threshold), hi = Math.max(lo * 1.5, c.lux_day);
      return clamp(Math.log(Math.max(lux, 0.01) / lo) / Math.log(hi / lo));
    }
    if (c.night === 'sun') {
      const sun = h.states['sun.sun'], el = parseFloat(sun?.attributes?.elevation);
      if (Number.isFinite(el)) return clamp((el + 6) / 10);
      return sun?.state === 'below_horizon' ? 0 : 1;
    }
    return h.states[c.night]?.state === 'on' ? 0 : 1;
  }
  _applyBg() {
    const n = this._bg?.night, d = this._bg?.day; if (!this._card || !n || !d) return;
    const t = this._day ?? 0, c = n.map((v, i) => Math.round(v + (d[i] - v) * t));
    this._card.style.backgroundColor = `rgb(${c.join(',')})`;
  }

  _render() {
    if (!this._glows || !this._hass) return;
    for (const { el } of this._els || []) if (el._hv) el.classList.toggle('gone', this._gone(el._hv));
    const h = this._hass, day = Math.round(this._dayFactor() * 50) / 50;
    if (day !== this._day) { this._day = day; this._dayimg.style.opacity = day; for (const r of this._rooms || []) if (r.imgs) r.imgs.di.style.opacity = day; this._applyBg(); }
    const floor = 0.55 + 0.25 * day, boost = (1 + 0.6 * day).toFixed(2);
    const lit = (st) => { const bri = st?.attributes?.brightness != null ? st.attributes.brightness / 255 : 1; return floor + (1 - floor) * Math.sqrt(Math.min(1, bri / 0.5)); };
    for (const { l, parts } of this._glows) {
      const s = h.states[l.entity], on = s?.state === 'on', rgb = l.neutral ? s?.attributes?.rgb_color : null;
      const c = rgb ? rgb.map((v) => v / 255) : WARM, mx = (k) => `${0.3 * k} ${0.59 * k} ${0.11 * k} 0 0`;
      for (const { img, fid, cm } of parts) {
        img.style.opacity = on ? lit(s) * (l.gain ?? 1) : 0; img.classList.toggle('lit', on);
        const f = (fid ? `url(#${fid}) ` : '') + (day > 0 ? `brightness(${boost})` : '');
        if (img.style.filter !== f) img.style.filter = f;
        if (cm) cm.setAttribute('values', `${mx(c[0])} ${mx(c[1])} ${mx(c[2])} 0 0 0 1 0`);
      }
    }
    for (const { it, g } of this._softGlows) {
      const s = h.states[it.entity], on = s?.state === 'on', rgb = s?.attributes?.rgb_color || [255, 196, 128];
      g.style.setProperty('--gc', rgb.join(',')); g.style.opacity = on ? lit(s) * (it.gain ?? 0.9) : 0;
    }
    for (const { it, b, si, layer } of this._lights) {
      const s = h.states[it.entity], on = s?.state === 'on', rgb = (!layer || layer.neutral) ? s?.attributes?.rgb_color : null;
      if (si) { si.hass = h; si.stateObj = s; }
      b.classList.toggle('on', on); b.classList.toggle('unavailable', !s || s.state === 'unavailable');
      if (it.show === 'problem') b.classList.toggle('quietok', !!s && !['unavailable', 'unknown'].includes(s.state)); // only when something is wrong
      const name = it.name || s?.attributes?.friendly_name || it.entity;
      b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', on);
      b.style.setProperty('--tint', rgb ? `rgb(${rgb.join(',')})` : '#f2b45c');
    }
    for (const { it, b, si, lb } of this._ents) {
      const s = h.states[it.entity], on = ['on', 'open', 'playing', 'unlocked', 'home', 'heat', 'cool'].includes(s?.state);
      if (si) { si.hass = h; si.stateObj = s; }
      b.classList.toggle('on', on); b.classList.toggle('unavailable', !s || s.state === 'unavailable');
      if (it.show === 'problem') b.classList.toggle('quietok', !!s && !['unavailable', 'unknown'].includes(s.state)); // only when something is wrong
      const name = it.name || s?.attributes?.friendly_name || it.entity; b.title = name; b.setAttribute('aria-label', name);
      if (lb && s) { const u = s.attributes?.unit_of_measurement; const v = Number.isFinite(parseFloat(s.state)) && u ? `${(+s.state).toFixed(it.decimals ?? (Math.abs(+s.state) < 10 ? 1 : 0))}${u === '%' ? '%' : ' ' + u}` : (h.formatEntityState ? h.formatEntityState(s) : s.state);
        if (lb.textContent !== v) lb.textContent = v; }
    }
    this._renderWarnings();
    this._renderMusicLink();
    if (this._roomOpen) this._renderRoomPanel();
    this._renderCovers();
    if (this._tabHas('motion')) this._renderMotion();
    this._renderWaste();
    this._renderCams();
    for (const v of this._camViews || []) if (v.hass !== undefined) v.hass = h;
    const num = (id) => parseFloat(h.states[id]?.state);
    const avg = (xs) => { xs = xs.filter(Number.isFinite); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
    const fmt = (x, d, u) => (Number.isFinite(x) ? x.toFixed(d) + u : '–');
    this._drawApps(); this._drawEvs();
    for (const { it, t, v, tg, hu, fo, co } of this._climates) {
      const st = it.climate.map((e) => h.states[e]).filter((x) => x && x.state !== 'unavailable');
      const temps = st.map((x) => parseFloat(x.attributes.current_temperature)).concat(it.temperature.map(num));
      v.textContent = fmt(avg(temps), 1, '°');
      if (tg) tg.textContent = fmt(avg(st.map((x) => parseFloat(x.attributes.temperature))), 1, '°');
      if (hu) hu.textContent = fmt(avg(it.humidity.map(num)), 0, '%');
      if (fo) fo.textContent = fmt(avg(it.floor.map(num)), 1, '°');
      if (co) { const c = avg(it.co2.map(num)); co.textContent = fmt(c, 0, ' ppm'); co.parentElement.classList.toggle('hi', c >= (it.co2_high ?? 1000)); co.parentElement.classList.toggle('vhi', c >= (it.co2_very_high ?? 1400)); }
      const heating = st.some((x) => x.attributes.hvac_action === 'heating');
      t.classList.toggle('heating', heating);
      t.classList.toggle('unavailable', !Number.isFinite(avg(temps)));
      t.title = `${this._itemName(it)}${heating ? ' · heating' : ''}`;
    }
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, HouseViewCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: CARD_TAG, name: 'House view', description: 'A picture of your house with live, configurable layers' });
  console.info(`%c ${CARD_TAG} %c ${CARD_VERSION} `, 'background:#f2b45c;color:#2a1a05', 'background:#222;color:#ddd');
}

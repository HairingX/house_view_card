// Heating history (a control with type: history on the climate tab): for a day, a week, a month or a year - how long each room's
// underfloor heating ran, how long the floor temperature limit held it back, and its air, target and floor temperatures. The house
// shows it as a heat map (each room coloured by its share, its numbers where its temperature usually is); the panel lists the rooms
// and, for one room, its course over the period. It only shows data: what to make of it is left to the reader.
//
// Where the numbers come from - for each climate entity on the tab, what heating: on its item names (nothing is looked up):
//   hours      a counter in hours (time:, limited_time:; long-term statistics, kept for good) where it has data, else the recorder's
//              history (10 days by default) of a state (state:, limited:) - a sensor's value, a binary sensor's on, or an attribute;
//              without state: the climate's own hvac_action (heating). Floor-limited only where limited: or limited_time: says.
//   temps      long-term statistics of the air, target and floor sensors (air:, target:, floor: on the item).

const HOUR = 3600000, DAY = 24 * HOUR;
const PERIODS = [['day', '24 h'], ['week', '7 days'], ['month', '30 days'], ['year', 'Year']];
const METRICS = [['heat', 'Heating'], ['limited', 'Floor-limited'], ['floor', 'Floor temp']];
// what the rooms are measured by, in a line under the choice
const HINT = { heat: 'How many hours each room\u2019s floor heating ran', limited: 'Hours a room wanted heat, but its floor was already as warm as it may get', floor: 'Each room\u2019s average floor temperature' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sod = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const addMonths = (t, n) => { const d = new Date(t); d.setMonth(d.getMonth() + n); return d.getTime(); };
const hrs = (h) => (h == null ? '–' : h < 0.05 ? '0 h' : h < 10 ? `${h.toFixed(1)} h` : `${Math.round(h)} h`);
const deg = (v) => (v == null || !Number.isFinite(v) ? '–' : `${v.toFixed(1)}°`);
const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)} %`);
const avg = (xs) => { const v = xs.filter((x) => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

const STYLE = `
.hpanel { box-sizing: border-box; position: absolute; z-index: 8; pointer-events: auto; display: flex; flex-direction: column; gap: 10px; color: #e9edf2; background: #10161fd9; border: 1px solid #ffffff2e;
  box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); padding: 14px 16px; font: 500 14px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); }
/* a column at the side, from under the tabs to above its button: the house takes the rest of the screen */
.hpanel.pop { left: 12px; top: var(--htop, 84px); bottom: 84px; width: 470px; border-radius: 22px; animation: hpop .18s ease-out; }
.hpanel.hsheet { left: 0; right: 0; bottom: 0; border-radius: 22px 22px 0 0; animation: hup .2s ease-out; }
@keyframes hpop { from { opacity: 0; transform: translateY(8px); } } @keyframes hup { from { transform: translateY(40%); opacity: 0; } }
.hpanel .hhead { display: flex; flex-direction: column; gap: 10px; }
.hpanel .hh { display: flex; align-items: center; gap: 6px; } .hpanel .hh b { font-size: 17px; font-weight: 600; } .hpanel .hh .hr { color: #9aa6b5; margin-left: 4px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpanel button { font: inherit; color: inherit; cursor: pointer; }
.hpanel .ib { width: 48px; height: 48px; flex: none; border-radius: 50%; border: 1px solid #ffffff24; background: #ffffff12; display: grid; place-items: center; padding: 0; }
.hpanel .ib:disabled { opacity: .35; cursor: default; } .hpanel .ib svg { width: 24px; height: 24px; }
.hpanel .seg { display: flex; gap: 4px; padding: 4px; border-radius: 28px; border: 1px solid #ffffff24; background: #ffffff0d; }
.hpanel .seg button { flex: 1 1 0; min-width: 0; height: 44px; border: 0; border-radius: 22px; background: transparent; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 8px; }
.hpanel .seg button.on { background: #f2b45c; color: #1b1205; }
.hpanel .hs { color: #9aa6b5; font-size: 13px; } .hpanel .hs.hm { color: #c7d0db; margin-top: -2px; } .hpanel .hs:empty { display: none; }
.hpanel .hl { overflow-y: auto; display: flex; flex-direction: column; gap: 6px; min-height: 0; margin: 0 -4px; padding: 0 4px; }
.hpanel .hrow { flex: none; display: grid; grid-template-columns: minmax(0, 9em) 1fr auto; align-items: center; column-gap: 10px; row-gap: 3px; text-align: left; min-height: 56px; padding: 8px 12px; border-radius: 14px; border: 1px solid #ffffff1a; background: #ffffff0d; }
.hpanel .hrow .hn { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hpanel .hrow .hv { font-weight: 600; font-variant-numeric: tabular-nums; }
.hpanel .hrow .hb { height: 10px; border-radius: 5px; background: #ffffff14; overflow: hidden; } .hpanel .hrow .hb i { display: block; height: 100%; background: #f2b45c; border-radius: 5px; }
.hpanel .hrow small { grid-column: 1 / -1; color: #9aa6b5; font-size: 12.5px; font-variant-numeric: tabular-nums; }
.hpanel .hrow.na .hv, .hpanel .hrow.na .hn { color: #9aa6b5; }
.hpanel .hd { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; min-height: 0; }
.hpanel .hch svg { width: 100%; height: 190px; display: block; } .hpanel .hch text { fill: #9aa6b5; font-size: 11px; font-family: inherit; }
.hpanel .hlg { display: flex; flex-wrap: wrap; gap: 4px 14px; color: #9aa6b5; font-size: 12.5px; } .hpanel .hlg i { display: inline-block; width: 14px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 6px; }
.hpanel .hnums { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.hpanel .hnums div { border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; padding: 8px 10px; } .hpanel .hnums b { display: block; font-size: 18px; font-variant-numeric: tabular-nums; } .hpanel .hnums small { color: #9aa6b5; }
.hpanel .hmsg { color: #9aa6b5; padding: 10px 2px; }
.heatmap .tmp { visibility: hidden; }
.hmap { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
.hmap polygon { vector-effect: non-scaling-stroke; stroke: #f2b45c; stroke-opacity: .5; stroke-width: 1; pointer-events: fill; cursor: pointer; transition: fill-opacity .3s; }
.hmap polygon.cur { stroke-width: 3; stroke-opacity: 1; }
.hlabs { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
.hlab { position: absolute; transform: translate(-50%, -50%); z-index: 4; display: flex; flex-direction: column; gap: 2px; }
.hlab button { pointer-events: auto; cursor: pointer; border: 0; border-radius: 10px; padding: 4px 8px; background: #0b0f15d0; color: #fff; margin: 0;
  font: 700 14px/1.15 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; white-space: nowrap; box-shadow: 0 1px 4px #000a; font-variant-numeric: tabular-nums; }
.hlab small { display: block; font-weight: 500; font-size: 11px; color: #c9d1db; } .hlab button.cur { outline: 2.5px solid #f2b45c; }
.compact .hlab button { font-size: 12px; padding: 3px 6px; } .compact .hlab small { font-size: 10px; }
`;
const ICON = { close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z', prev: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z', next: 'M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z' };
const svgI = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ICON[k]}"/></svg>`;

export class HeatHistory {
  constructor(card) { this.card = card; this.per = 'week'; this.off = 0; this.metric = 'heat'; this.unit = null; this.cache = new Map(); }
  get hass() { return this.card._hass; }

  // ---------- the rooms: one per climate entity, with the sensors next to it ----------
  _units() {
    const c = this.card, out = [];
    for (const m of c._climates || []) {
      // the rooms on the plan it heats: rooms: on the item (one heating circuit for several rooms), else the room it stands in
      const it = m.it, rooms = it.rooms ? [].concat(it.rooms).map((id) => (c._rooms || []).find((r) => r.id === id)).filter(Boolean)
        : [(c._rooms || []).find((r) => c._inRoom(it.at, r.outline))].filter(Boolean);
      it.climate.forEach((cl, i) => {
        // heating: on the item (a list in the order of climate: when it has several) - else what the climate's device has, else hvac_action
        const h = it.heating, sp = (Array.isArray(h) ? h[i] : it.climate.length === 1 ? h : null) || {};
        const src = (v, is) => (v == null ? null : typeof v === 'string' ? { entity: v, is: v.startsWith('binary_sensor.') ? 'on' : is }
          : v.entity ? { entity: v.entity, attr: v.attribute || null, is: v.is ?? (v.entity.startsWith('binary_sensor.') ? 'on' : is) } : null);
        const ids = {
          time: sp.time ?? null, limited: sp.limited_time ?? null, air: sp.air ?? null, target: sp.target ?? null,
          floor: it.floor[i] ?? sp.floor ?? null, // the floor sensor the plan shows for it
          state: src(sp.state, 'heating') || { entity: cl, attr: 'hvac_action', is: 'heating' },
          block: src(sp.limited, 'floor_temp'),
        };
        const many = it.climate.length > 1, name = many ? (this.hass.states[cl]?.attributes?.friendly_name || cl) : (c._itemName(it) || this.hass.states[cl]?.attributes?.friendly_name || cl);
        out.push({ id: cl, name, it, rooms, ids });
      });
    }
    return out;
  }

  // ---------- the period ----------
  _range() {
    const now = Date.now(); let start, end, bucket, step;
    if (this.per === 'day') { end = addDays(sod(now), 1 - this.off); start = addDays(end, -1); bucket = 'hour'; }
    else if (this.per === 'week') { end = addDays(sod(now), 1 - 7 * this.off); start = addDays(end, -7); bucket = 'hour'; }
    else if (this.per === 'month') { end = addDays(sod(now), 1 - 30 * this.off); start = addDays(end, -30); bucket = 'day'; }
    else { const m = new Date(now); m.setHours(0, 0, 0, 0); m.setDate(1); end = addMonths(m.getTime(), 1 - 12 * this.off); start = addMonths(end, -12); bucket = 'month'; }
    const b = []; for (let t = start; t < end; ) { const n = bucket === 'hour' ? t + HOUR : bucket === 'day' ? addDays(t, 1) : addMonths(t, 1); b.push([t, n]); t = n; }
    step = bucket;
    return { start, end, now, stop: Math.min(end, now), buckets: b, bucket: step };
  }
  _label(r) {
    const L = this.hass?.locale?.language || undefined, f = (t, o) => new Date(t).toLocaleDateString(L, o);
    if (this.per === 'day') return this.off ? f(r.start, { weekday: 'short', day: 'numeric', month: 'short' }) : `Today, ${f(r.start, { day: 'numeric', month: 'short' })}`;
    if (this.per === 'year') return `${f(r.start, { month: 'short', year: 'numeric' })} – ${f(r.end - 1, { month: 'short', year: 'numeric' })}`;
    return `${f(r.start, { day: 'numeric', month: 'short' })} – ${f(r.end - 1, { day: 'numeric', month: 'short' })}`;
  }

  // ---------- loading ----------
  async _load() {
    const units = this._units(), r = this._range(), key = `${this.per}|${this.off}`, hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 300000) return hit;
    const ws = (m) => this.hass.connection.sendMessagePromise(m), iso = (t) => new Date(t).toISOString();
    const outdoor = this.ctl?.outdoor && this.hass.states[this.ctl.outdoor] ? this.ctl.outdoor : null;
    const stIds = [...new Set(units.flatMap((u) => [u.ids.time, u.ids.limited, u.ids.air, u.ids.target, u.ids.floor]).concat(outdoor).filter(Boolean))];
    const srcs = units.flatMap((u) => [u.ids.state, u.ids.block]).filter(Boolean);
    const hiIds = [...new Set(srcs.filter((x) => !x.attr).map((x) => x.entity))], hiAttr = [...new Set(srcs.filter((x) => x.attr).map((x) => x.entity))].filter((id) => !hiIds.includes(id));
    const hiFrom = Math.max(r.start, r.now - 11 * DAY); // older than the recorder keeps: nothing to ask for
    const hreq = (ids, attrs) => (ids.length && hiFrom < r.stop ? ws({ type: 'history/history_during_period', start_time: iso(hiFrom), end_time: iso(r.stop), entity_ids: ids, minimal_response: !attrs, no_attributes: !attrs, significant_changes_only: false })
      .catch((e) => { console.warn('house-view-card heat: history', e); return {}; }) : {}); // an attribute (hvac_action) needs every state with its attributes
    const [stats, h1, h2] = await Promise.all([
      stIds.length ? ws({ type: 'recorder/statistics_during_period', start_time: iso(r.start), end_time: iso(r.end), statistic_ids: stIds, period: r.bucket, types: ['change', 'mean', 'max'] }).catch((e) => { console.warn('house-view-card heat: statistics', e); return {}; }) : {},
      hreq(hiIds, false), hreq(hiAttr, true),
    ]);
    const hist = { ...(h1 || {}), ...(h2 || {}) };
    const B = r.buckets, idx = (t) => { const ms = typeof t === 'number' ? (t < 1e12 ? t * 1000 : t) : Date.parse(t); return B.findIndex(([a, b]) => ms >= a - 60000 && ms < b - 60000); };
    const series = (id, f) => { const out = B.map(() => null); for (const row of stats?.[id] || []) { const i = idx(row.start); if (i >= 0 && row[f] != null) out[i] = row[f]; } return out; };
    // the time a state held in each bucket, from the recorder's history (and how much of each bucket the history covers)
    const fromHist = (sc) => {
      const rows = hist?.[sc.entity]; if (!rows?.length) return null; let attrs = {};
      const t = (x) => (x.lu ?? x.lc ?? (x.last_updated ? Date.parse(x.last_updated) / 1000 : x.last_changed ? Date.parse(x.last_changed) / 1000 : 0)) * 1000;
      const on = B.map(() => 0), cov = B.map(() => 0);
      rows.forEach((x, i) => { const a = Math.max(t(x), hiFrom), z = Math.min(i + 1 < rows.length ? t(rows[i + 1]) : r.stop, r.stop); if (z <= a) return;
        const s = x.s ?? x.state, ok = s !== 'unavailable' && s !== 'unknown'; attrs = x.a ?? x.attributes ?? attrs;
        const v = sc.attr ? attrs?.[sc.attr] : s;
        B.forEach(([b0, b1], k) => { const o = Math.min(z, b1) - Math.max(a, b0); if (o > 0 && ok) { cov[k] += o; if (v === sc.is) on[k] += o; } }); });
      return { on: on.map((x) => x / HOUR), cov: cov.map((x) => x / HOUR) };
    };
    const hours = (cnt, sc) => { // counter where it has a row for the bucket, else the history; null where neither knows
      const c = cnt ? series(cnt, 'change') : B.map(() => null), hh = sc ? fromHist(sc) : null;
      return B.map(([b0, b1], k) => { if (c[k] != null) return { v: Math.max(0, c[k]), len: (Math.min(b1, r.stop) - b0) / HOUR };
        if (hh && hh.cov[k] > 0.01) return { v: hh.on[k], len: hh.cov[k] }; return null; });
    };
    const data = units.map((u) => {
      const heat = hours(u.ids.time, u.ids.state), lim = u.ids.limited || u.ids.block ? hours(u.ids.limited, u.ids.block) : B.map(() => null);
      const air = u.ids.air ? series(u.ids.air, 'mean') : B.map(() => null), tgt = u.ids.target ? series(u.ids.target, 'mean') : B.map(() => null);
      const fl = u.ids.floor ? series(u.ids.floor, 'mean') : B.map(() => null), flMax = u.ids.floor ? series(u.ids.floor, 'max') : B.map(() => null);
      const known = heat.filter(Boolean), hsum = known.length ? known.reduce((a, x) => a + x.v, 0) : null, len = known.reduce((a, x) => a + x.len, 0);
      const lk = lim.filter(Boolean), lsum = lk.length ? lk.reduce((a, x) => a + x.v, 0) : null;
      const first = heat.findIndex(Boolean);
      return { u, heat, lim, air, tgt, fl, flMax, hours: hsum, share: hsum != null && len > 0 ? Math.min(1, hsum / len) : null, limited: lsum, cover: len,
        from: first >= 0 ? B[first][0] : null, airAvg: avg(air), tgtAvg: avg(tgt), flAvg: avg(fl), flMax: flMax.some((x) => x != null) ? Math.max(...flMax.filter((x) => x != null)) : null };
    });
    const out = outdoor ? series(outdoor, 'mean') : null;
    const hdd = out ? out.reduce((a, v, k) => (v == null ? a : a + Math.max(0, 17 - v) * (B[k][1] - B[k][0]) / DAY), 0) : null; // degree days, base 17 °C
    const res = { at: Date.now(), r, data, outdoor: out ? { avg: avg(out), hdd } : null };
    this.cache.set(key, res); return res;
  }

  // ---------- the panel ----------
  open(ctl) {
    this.ctl = ctl; this.close(true);
    const c = this.card, root = c.shadowRoot;
    if (!root.getElementById('heatstyle')) { const st = document.createElement('style'); st.id = 'heatstyle'; st.textContent = STYLE; root.appendChild(st); }
    const pn = this.el = document.createElement('div'); pn.className = `hpanel ${c._compact ? 'hsheet' : 'pop'}`; pn.setAttribute('role', 'dialog'); pn.setAttribute('aria-label', 'Heating history');
    pn.innerHTML = '<div class="hhead"></div><div class="hbody"></div>';
    pn.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) this._act(b.dataset); });
    if (c._compact) pn.style.height = Math.round(c._card.getBoundingClientRect().height * 0.58) + 'px'; // the house stays in sight above it
    else { const bar = c.shadowRoot.querySelector('.modes'), cr = c._card.getBoundingClientRect(); if (bar?.offsetHeight) pn.style.setProperty('--htop', Math.round(bar.getBoundingClientRect().bottom - cr.top + 12) + 'px'); }
    c._ui.appendChild(pn);
    const svg = this.map = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'hmap'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
    c._world.appendChild(svg); this.labs = document.createElement('div'); this.labs.className = 'hlabs'; c._world.appendChild(this.labs);
    c._card.classList.add('heatmap'); c._padFor(pn); this.unit = null; this.draw(true);
  }
  close(quiet) {
    const c = this.card, was = !!this.el; this.el?.remove(); this.map?.remove(); this.labs?.remove(); this.el = this.map = this.labs = null; c._card?.classList.remove('heatmap');
    if (was) c._padFor(null);
    if (!quiet) this.onclose?.();
  }
  get isOpen() { return !!this.el; }
  _act(d) {
    if (d.a === 'close') return this.close();
    if (d.a === 'per') { this.per = d.v; this.off = 0; }
    else if (d.a === 'prev') this.off += 1;
    else if (d.a === 'next') this.off = Math.max(0, this.off - 1);
    else if (d.a === 'metric') this.metric = d.v;
    else if (d.a === 'unit') this.unit = d.v;
    else if (d.a === 'back') this.unit = null;
    this.draw(true);
  }
  async draw(load) {
    if (!this.el) return;
    const r = this._range(), seq = (this.seq = (this.seq || 0) + 1);
    this._head(r, null);
    if (load) { this.el.querySelector('.hbody').innerHTML = '<p class="hmsg">Getting the history…</p>'; }
    let res; try { res = await this._load(); } catch (e) { console.warn('house-view-card heat', e); if (this.el) this.el.querySelector('.hbody').innerHTML = `<p class="hmsg">Couldn't get the history.</p>`; return; }
    if (!this.el || seq !== this.seq) return;
    this.res = res; this._head(r, res); this._map(res); this._body(res);
  }
  _head(r, res) {
    const seg = (a, list, cur) => `<div class="seg" role="radiogroup">${list.map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}" data-a="${a}" data-v="${v}">${n}</button>`).join('')}</div>`;
    const u = this.unit && res ? res.data.find((x) => x.u.id === this.unit) : null;
    let note = '';
    if (res) {
      const parts = [];
      if (res.outdoor?.avg != null) parts.push(`Outdoor ${deg(res.outdoor.avg)}C average · ${Math.round(res.outdoor.hdd)} degree days`);
      const froms = res.data.map((x) => x.from).filter((x) => x != null), first = froms.length ? Math.min(...froms) : null;
      const L = this.hass?.locale?.language || undefined;
      if (!froms.length) parts.push('No heating data in this period');
      else if (first > r.start + (r.bucket === 'hour' ? HOUR : DAY)) parts.push(`Heating data from ${new Date(first).toLocaleDateString(L, { day: 'numeric', month: 'short' })}`);
      note = parts.join(' · ');
    }
    const head = `<div class="hh">${u ? `<button type="button" class="ib" data-a="back" aria-label="All rooms">${svgI('prev')}</button><b>${esc(u.u.name)}</b>` : '<b>Heating</b>'}<span class="hr">${esc(this._label(r))}</span>
      <button type="button" class="ib" data-a="prev" aria-label="Earlier">${svgI('prev')}</button><button type="button" class="ib" data-a="next" aria-label="Later"${this.off ? '' : ' disabled'}>${svgI('next')}</button>
      <button type="button" class="ib" data-a="close" aria-label="Close">${svgI('close')}</button></div>
      ${seg('per', PERIODS, this.per)}${u ? '' : seg('metric', METRICS.filter(([k]) => k !== 'limited' || !res || res.data.some((x) => x.u.ids.limited || x.u.ids.block)), this.metric)}${u ? '' : `<div class="hs hm">${esc(HINT[this.metric])}</div>`}<div class="hs">${esc(note)}</div>`;
    this.el.querySelector('.hhead').innerHTML = head;
  }
  _val(x) { if (this.metric === 'limited' && !this.res?.data.some((d) => d.u.ids.limited || d.u.ids.block)) this.metric = 'heat'; return this.metric === 'heat' ? x.hours : this.metric === 'limited' ? x.limited : x.flAvg; }
  _fmt(v) { return this.metric === 'floor' ? (v == null ? '–' : `${v.toFixed(1)} °C`) : hrs(v); }
  _scale(res) { // 0..1 for each room: heating and floor-limited hours from none to the most; floor temperature from the coolest to the warmest
    const vs = res.data.map((x) => this._val(x)).filter((v) => v != null), hi = vs.length ? Math.max(...vs) : 0, lo = this.metric === 'floor' && vs.length ? Math.min(...vs) : 0;
    return (v) => (v == null ? null : hi - lo > 1e-9 ? (v - lo) / (hi - lo) : vs.length ? 1 : 0);
  }
  _body(res) {
    const b = this.el.querySelector('.hbody'); if (!b) return;
    if (this.unit) { const x = res.data.find((d) => d.u.id === this.unit); if (x) { b.className = 'hbody hd'; b.innerHTML = this._detail(res, x); return; } this.unit = null; }
    const sc = this._scale(res), rows = [...res.data].sort((p, q) => (this._val(q) ?? -1) - (this._val(p) ?? -1));
    b.className = 'hbody hl';
    b.innerHTML = rows.length ? rows.map((x) => { const v = this._val(x), s = sc(v);
      const sub = [x.share != null ? `${pct(x.share)} of the time` : null, this.metric !== 'limited' && x.limited != null ? `floor-limited ${hrs(x.limited)}` : null, this.metric !== 'heat' && x.hours != null ? `heating ${hrs(x.hours)}` : null,
        x.airAvg != null ? `air ${deg(x.airAvg)}${x.tgtAvg != null ? ` / ${deg(x.tgtAvg)}` : ''}` : null, this.metric !== 'floor' && x.flAvg != null ? `floor ${deg(x.flAvg)}${x.flMax != null ? ` (max ${deg(x.flMax)})` : ''}` : this.metric === 'floor' && x.flMax != null ? `floor max ${deg(x.flMax)}` : null].filter(Boolean).join(' · ');
      return `<button type="button" class="hrow${v == null ? ' na' : ''}" data-a="unit" data-v="${esc(x.u.id)}"><span class="hn">${esc(x.u.name)}</span><span class="hb"><i style="width:${s == null ? 0 : Math.max(2, s * 100)}%"></i></span><span class="hv">${this._fmt(v)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`; }).join('')
      : '<p class="hmsg">No climate entities on this tab.</p>';
  }
  _detail(res, x) {
    const B = res.r.buckets, n = B.length, W0 = 600, G = 52, W = W0 - G, H = 190, top = 10, lineH = 104, barT = 124, barH = 52; // the scales in a margin on the right, clear of the data
    const temps = [...x.air, ...x.tgt, ...x.fl].filter((v) => v != null), lo = temps.length ? Math.floor(Math.min(...temps) - 0.5) : 18, hi = temps.length ? Math.ceil(Math.max(...temps) + 0.5) : 26;
    const X = (k) => ((k + 0.5) / n) * W, Y = (v) => top + (1 - (v - lo) / (hi - lo || 1)) * lineH;
    const line = (s, col, dash) => { let d = '', pen = false; s.forEach((v, k) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
      return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"${dash ? ' stroke-dasharray="5 4"' : ''}/>` : ''; };
    const L = this.hass?.locale?.language || undefined, tick = (k) => { const t = B[k][0], d = new Date(t);
      return this.per === 'day' ? d.toLocaleTimeString(L, { hour: '2-digit', minute: '2-digit' }) : this.per === 'year' ? d.toLocaleDateString(L, { month: 'short' }) : d.toLocaleDateString(L, { day: 'numeric', month: 'short' }); };
    // a bar's height is the share of its hour (day, month) the floor heated: the band behind them is a full one, the lines a full and half
    const unit = this.per === 'month' ? 'day' : this.per === 'year' ? 'month' : 'hour', full = unit === 'hour' ? ['60 min', '30 min'] : unit === 'day' ? ['24 h', '12 h'] : ['100 %', '50 %'];
    const howMuch = (f) => (unit === 'hour' ? `${Math.round(f * 60)} min` : unit === 'day' ? `${(f * 24).toFixed(1)} h` : `${Math.round(f * 100)} %`);
    const scale = `<rect x="0" y="${barT}" width="${W}" height="${barH}" fill="#ffffff08"/>` + [[0, full[0]], [0.5, full[1]]].map(([y, t]) => `<path d="M0 ${barT + barH * y}H${W}" stroke="#ffffff${y ? '14' : '26'}" stroke-dasharray="${y ? '3 4' : 'none'}" vector-effect="non-scaling-stroke"/>`).join('');
    const scaleT = [[0, full[0]], [0.5, full[1]]].map(([y, t]) => `<text x="${W0 - 2}" y="${barT + barH * y + (y ? 4 : 9)}" text-anchor="end">${t}</text>`).join('');
    const bw = W / n, bars = x.heat.map((h, k) => { if (!h || !(h.len > 0)) return ''; const f = Math.min(1, h.v / h.len), l = x.lim[k], fl = l && l.len > 0 ? Math.min(1, l.v / l.len) : 0;
      return `<rect x="${(k * bw + bw * 0.1).toFixed(1)}" y="${(barT + barH * (1 - f)).toFixed(1)}" width="${Math.max(0.6, bw * 0.8).toFixed(1)}" height="${(barH * f).toFixed(1)}" fill="#f2b45c"><title>${esc(tick(k))}: ${howMuch(f)}</title></rect>`
        + (fl > 0 ? `<rect x="${(k * bw + bw * 0.1).toFixed(1)}" y="${(barT + barH + 2).toFixed(1)}" width="${Math.max(0.6, bw * 0.8).toFixed(1)}" height="4" fill="#9aa6b5" opacity="${(0.3 + 0.7 * fl).toFixed(2)}"/>` : ''); }).join('');
    const ticks = [0, Math.floor(n / 2), n - 1].map((k, i) => `<text x="${i === 0 ? 2 : i === 2 ? W - 2 : W / 2}" y="${H - 1}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${esc(tick(k))}</text>`).join('');
    const grid = [lo, (lo + hi) / 2, hi].map((v) => `<path d="M0 ${Y(v).toFixed(1)}H${W}" stroke="#ffffff14"/><text x="${W0 - 2}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(v % 1 ? 1 : 0)}°</text>`).join('');
    const chart = `<div class="hch"><svg viewBox="0 0 ${W0} ${H}" preserveAspectRatio="none" role="img" aria-label="Temperatures and heating over the period">${grid}${scale}${bars}${line(x.tgt, '#ffffff80', true)}${line(x.fl, '#9fd3ff')}${line(x.air, '#ffffff')}${scaleT}${ticks}</svg></div>
      <div class="hlg"><span><i style="background:#fff"></i>Air</span><span><i style="background:#ffffff80"></i>Target</span><span><i style="background:#9fd3ff"></i>Floor</span><span><i style="background:#f2b45c;height:8px"></i>Heating, of each ${unit}</span><span><i style="background:#9aa6b5"></i>Floor-limited</span></div>`;
    const nums = [[hrs(x.hours), 'Heating'], [pct(x.share), 'Of the time'], [hrs(x.limited), 'Floor-limited'], [deg(x.airAvg), 'Air, average'], [deg(x.tgtAvg), 'Target, average'], [deg(x.flAvg), 'Floor, average'], [deg(x.flMax), 'Floor, highest']];
    return `${chart}<div class="hnums">${nums.map(([v, l]) => `<div><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join('')}</div>`;
  }
  // the heat map: each room's floor coloured by its value (amber, stronger = more), its numbers where its temperature usually shows
  _map(res) {
    const c = this.card, svg = this.map, labs = this.labs; if (!svg) return;
    svg.innerHTML = ''; labs.innerHTML = '';
    const sc = this._scale(res), byRoom = new Map(), byItem = new Map();
    for (const x of res.data) { for (const r of x.u.rooms) byRoom.set(r, [...(byRoom.get(r) || []), x]); byItem.set(x.u.it, [...(byItem.get(x.u.it) || []), x]); }
    for (const [room, xs] of byRoom) {
      const s = avg(xs.map((x) => sc(this._val(x)))), p = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      p.setAttribute('points', room.outline.map((q) => q.join(',')).join(' ')); p.setAttribute('fill', '#f2b45c'); p.setAttribute('fill-opacity', s == null ? '0' : String(0.08 + 0.62 * s));
      if (xs.some((x) => x.u.id === this.unit)) p.classList.add('cur');
      // a room two thermostats heat (an open kitchen and living room): tapped again, the next of them
      p.dataset.units = xs.map((x) => x.u.id).join(',');
      p.addEventListener('click', () => { const i = xs.findIndex((x) => x.u.id === this.unit); this.unit = xs[(i + 1) % xs.length].u.id; this.draw(false); }); svg.appendChild(p);
    }
    // each thermostat's numbers are a button of their own: where two share a place, one above the other, each picks its own
    for (const [it, xs] of byItem) {
      const g = document.createElement('div'); g.className = 'hlab' + (xs.length > 1 ? ' many' : '');
      g.style.left = it.at[0] * 100 + '%'; g.style.top = it.at[1] * 100 + '%';
      for (const x of xs) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.unit = x.u.id; b.className = x.u.id === this.unit ? 'cur' : '';
        b.innerHTML = `${esc(this._fmt(this._val(x)))}${xs.length > 1 ? `<small>${esc(x.u.name)}</small>` : x.share != null && this.metric === 'heat' ? `<small>${esc(pct(x.share))}</small>` : ''}`;
        b.setAttribute('aria-label', `${x.u.name}: ${this._fmt(this._val(x))}`);
        b.addEventListener('click', () => { this.unit = x.u.id; this.draw(false); }); g.appendChild(b);
      }
      labs.appendChild(g);
    }
  }
}

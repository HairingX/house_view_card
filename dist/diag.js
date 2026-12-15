// ui.debug_taps: true - why a tap did or did not take, seen on the wall tablet itself. Every touch on the card is kept (the last
// 200): what it hit, whether the browser took the touch over (a cancel), whether the card swallowed its click, whether what it hit
// was drawn anew under the finger, what it did (a service, HA's dialog, a window, a tab, a panel, a room), and how long the screen
// took to answer it; and each frame the screen was busy for long. A button in the corner lists them; Send to HA puts the list in a
// notification in HA, to copy on a computer.

const KEEP = 200, WAIT = 800; // a tap's effects are those within WAIT ms of its finger lifting
// what the card does, as the log names it
const EFFECTS = { _svc: 'service', _moreInfo: 'HA dialog', _sheet: 'window', _closeSheet: 'window closed', _pickMode: 'tab', _openCPanel: 'panel',
  _closeCPanel: 'panel closed', _openHeat: 'heating history', _openRoom: 'room', _closeRoom: 'room closed', _camMax: 'camera', _openMotion: 'motion window' };

const STYLE = `
.dgb { position: absolute; right: 12px; bottom: 12px; z-index: 40; width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ffffff2e; background: #0b0f15cc;
  color: #e9edf2; display: grid; place-items: center; padding: 0; cursor: pointer; pointer-events: auto; font: 600 13px/1 Roboto, Noto, sans-serif; }
.dgb.bad { background: #e5484d; border-color: #e5484d; }
.dgb svg { width: 22px; height: 22px; fill: currentColor; }
.dgs { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; margin-bottom: 12px; }
.dgs div { padding: 10px 12px; border-radius: 14px; background: #ffffff0d; border: 1px solid #ffffff1a; }
.dgs b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; } .dgs small { color: #9aa6b5; }
.dgs .bad b { color: #ff8a8a; }
.dgl { display: flex; flex-direction: column; gap: 6px; }
.dgl div { padding: 8px 12px; border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; font-size: 13px; line-height: 1.4; overflow-wrap: anywhere; }
.dgl div.bad { border-color: #e5484d88; } .dgl small { color: #9aa6b5; }
.dga { display: flex; gap: 8px; margin: 12px 0; } .dga button { flex: 1; min-height: 44px; border-radius: 22px; border: 1px solid #ffffff24; background: #ffffff12; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
`;

export class TapLog {
  constructor(card) {
    this.card = card; this.taps = []; this.frames = []; this.cur = null;
    const root = card.shadowRoot;
    if (!root.getElementById('dgstyle')) { const st = document.createElement('style'); st.id = 'dgstyle'; st.textContent = STYLE; root.appendChild(st); }
    // what the card does, noted on the tap it answers
    for (const [m, what] of Object.entries(EFFECTS)) {
      const f = card[m]; if (typeof f !== 'function') continue;
      card[m] = (...a) => { // only the outermost: opening a window closes the one before
        if (!this.depth) this.effect(what, m === '_svc' ? `${a[0]}.${a[1]} ${[].concat(a[2]?.entity_id || []).join(', ')}` : m === '_moreInfo' ? a[0] : m === '_sheet' ? a[0] : '');
        this.depth = (this.depth || 0) + 1; try { return f.apply(card, a); } finally { this.depth--; } };
    }
    const c = card._card;
    c.addEventListener('pointerdown', (e) => this.down(e), true);
    window.addEventListener('pointerup', (e) => this.up(e), true);
    window.addEventListener('pointercancel', (e) => this.cancel(e), true);
    c.addEventListener('click', (e) => this.click(e), true); // after the card's own: it may have swallowed the click
    // the screen: how long each tap took to be answered (Event Timing), and frames it was busy for long
    try { new PerformanceObserver((l) => { for (const x of l.getEntries()) this.timing(x); }).observe({ type: 'event', durationThreshold: 16, buffered: false }); } catch { /* not in this browser */ }
    try { new PerformanceObserver((l) => { for (const x of l.getEntries()) this.long(x); }).observe({ type: 'long-animation-frame', buffered: false }); }
    catch { try { new PerformanceObserver((l) => { for (const x of l.getEntries()) this.long(x); }).observe({ type: 'longtask', buffered: false }); } catch { /* none */ } }
    this.btn = document.createElement('button'); this.btn.type = 'button'; this.btn.className = 'dgb'; this.btn.setAttribute('aria-label', 'Tap log');
    this.btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 12h-4v-2h4m0 6h-4v-2h4m6-6h-2.81a6 6 0 0 0-1.82-1.96L17 4.41 15.59 3l-2.17 2.17a6 6 0 0 0-2.83 0L8.41 3 7 4.41l1.62 1.63C7.88 6.55 7.26 7.22 6.81 8H4v2h2.09c-.05.33-.09.66-.09 1v1H4v2h2v1c0 .34.04.67.09 1H4v2h2.81A6 6 0 0 0 12 21a6 6 0 0 0 5.19-3H20v-2h-2.09c.05-.33.09-.66.09-1v-1h2v-2h-2v-1c0-.34-.04-.67-.09-1H20z"/></svg>';
    this.btn.addEventListener('click', () => this.open());
    card._ui.appendChild(this.btn);
  }

  name(el) {
    const e = el?.closest?.('button, [role=button], .it, polygon, .sheet .box, .rpanel, .cpanel, .hpanel') || el; if (!e) return '?';
    const lab = e.getAttribute?.('aria-label') || e.title || (e.tagName === 'BUTTON' ? e.textContent.trim().slice(0, 30) : '');
    const cls = typeof e.className === 'string' ? e.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '';
    return `${e.tagName.toLowerCase()}${cls ? '.' + cls : ''}${lab ? ` "${lab}"` : ''}`;
  }
  down(e) {
    if (e.composedPath().includes(this.btn)) return;
    const t = e.composedPath()[0];
    this.cur = { at: Date.now(), t0: performance.now(), x: e.clientX, y: e.clientY, type: e.pointerType, el: t, what: this.name(t), effects: [], moved: 0, changed: 0 };
    // a tap that changes what its own control shows (a switch, a choice) did something too, though no service or window came of it
    const ctl = t.closest?.('button, [role=button], [role=switch], [role=tab], [role=radio], input, summary');
    if (ctl) {
      const c = this.cur, cls = (v) => (v || '').split(' ').filter((k) => k && k !== 'press').sort().join(' '); // the card's own press feedback is no effect
      c.mo = new MutationObserver((l) => { if (c.upAt && performance.now() - c.upAt <= WAIT) c.changed += l.filter((r) => r.attributeName !== 'class' || cls(r.oldValue) !== cls(r.target.getAttribute('class'))).length; });
      c.mo.observe(ctl, { attributes: true, attributeOldValue: true, childList: true, subtree: true, characterData: true });
    }
    this.taps.unshift(this.cur); this.taps.length = Math.min(this.taps.length, KEEP);
  }
  up(e) {
    const c = this.cur; if (!c || c.end) return;
    c.end = 'up'; c.held = Math.round(performance.now() - c.t0); c.moved = Math.round(Math.hypot(e.clientX - c.x, e.clientY - c.y));
    c.gone = !c.el.isConnected; // drawn anew under the finger: the element it went down on is no longer there
    c.upAt = performance.now(); setTimeout(() => this.settle(c), WAIT);
    // how long until the screen showed the next frame after the finger lifted
    requestAnimationFrame(() => setTimeout(() => { c.frame = Math.round(performance.now() - c.upAt); }, 0));
  }
  cancel() { const c = this.cur; if (!c || c.end) return; c.end = 'cancel'; c.held = Math.round(performance.now() - c.t0); c.upAt = performance.now(); setTimeout(() => this.settle(c), WAIT); }
  click(e) {
    const c = this.cur; if (!c || e.composedPath().includes(this.btn)) return;
    if (e.cancelBubble) c.swallowed = true;
  }
  effect(what, det) {
    const c = this.cur; if (!c || c.settled) return; if (c.upAt && performance.now() - c.upAt > WAIT) return;
    c.effects.push(det ? `${what}: ${det}` : what);
  }
  timing(x) {
    // the longest pointer or click event near the tap: input delay + processing + until the next frame is shown
    const c = this.taps.find((t) => Math.abs(t.t0 - x.startTime) < 1500); if (!c || !/pointer|click/.test(x.name)) return;
    c.answer = Math.max(c.answer || 0, Math.round(x.duration)); c.delay = Math.max(c.delay || 0, Math.round(x.processingStart - x.startTime));
  }
  long(x) {
    const f = { at: Date.now() - Math.round(performance.now() - x.startTime), ms: Math.round(x.duration), why: (x.scripts || []).map((s) => `${s.sourceFunctionName || s.invoker || ''} ${s.sourceURL?.split('/').pop() || ''}`.trim()).filter(Boolean).slice(0, 2).join(', ') };
    this.frames.unshift(f); this.frames.length = Math.min(this.frames.length, 50);
    const c = this.taps.find((t) => x.startTime < (t.upAt || t.t0) + WAIT && x.startTime + x.duration > t.t0); if (c) c.busy = Math.max(c.busy || 0, f.ms);
  }
  settle(c) {
    c.settled = true; c.mo?.disconnect(); c.mo = null;
    if (!c.effects.length && c.changed) c.effects.push('its control changed');
    c.bad = c.end === 'cancel' || !c.effects.length;
    this.btn.classList.toggle('bad', this.taps.slice(0, 20).some((t) => t.bad));
    this.render?.();
  }

  lines() {
    const t = (ms) => new Date(ms).toLocaleTimeString();
    return this.taps.map((c) => {
      const why = [];
      if (c.end === 'cancel') why.push('the browser took the touch over (cancel)');
      if (c.gone) why.push('what it hit was drawn anew under the finger');
      if (c.swallowed && !c.effects.length) why.push('its click was swallowed');
      if (c.end === 'up' && c.held >= 500) why.push(`held ${c.held} ms`);
      const did = c.effects.length ? c.effects.join('; ') : c.end ? (c.end === 'cancel' ? 'nothing' : 'nothing the log knows of') : 'finger still down';
      const slow = [c.answer != null ? `answered in ${c.answer} ms` : c.frame != null ? `next frame ${c.frame} ms` : '', c.busy ? `busy ${c.busy} ms` : ''].filter(Boolean).join(', ');
      return { bad: c.bad, text: `${t(c.at)} ${c.type || ''} ${c.what}: ${did}`, small: [why.join('; '), `${c.held ?? '-'} ms down, moved ${c.moved} px`, slow].filter(Boolean).join(' · ') };
    });
  }
  text() {
    const n = this.taps.length, bad = this.taps.filter((c) => c.bad).length;
    return [`house-view-card tap log, ${new Date().toLocaleString()}, ${navigator.userAgent}`, `${n} taps, ${bad} without effect; screen ${innerWidth}x${innerHeight} @${devicePixelRatio}`,
      ...this.lines().map((l) => `${l.bad ? '!! ' : ''}${l.text} (${l.small})`),
      'Long frames:', ...this.frames.map((f) => `${new Date(f.at).toLocaleTimeString()} ${f.ms} ms ${f.why}`)].join('\n');
  }
  open() {
    this.depth = 1; const body = this.card._sheet('Tap log', 'taplog'); this.depth = 0;
    this.render = () => {
      if (!body.isConnected) { this.render = null; return; }
      const done = this.taps.filter((c) => c.settled), bad = done.filter((c) => c.bad).length, slow = done.filter((c) => (c.answer ?? c.frame ?? 0) > 200).length;
      const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
      body.innerHTML = `<div class="dgs"><div><b>${done.length}</b><small>Taps</small></div><div class="${bad ? 'bad' : ''}"><b>${bad}</b><small>Without effect</small></div>
        <div class="${slow ? 'bad' : ''}"><b>${slow}</b><small>Slower than 200 ms</small></div><div><b>${this.frames.length}</b><small>Long frames</small></div></div>
        <div class="dga"><button type="button" data-a="send">Send to HA</button><button type="button" data-a="clear">Clear</button></div>
        <div class="dgl">${this.lines().filter((l, i) => this.taps[i].settled).slice(0, 60).map((l) => `<div class="${l.bad ? 'bad' : ''}">${esc(l.text)}<br><small>${esc(l.small)}</small></div>`).join('') || '<small>Tap around the card; each tap is listed here.</small>'}</div>`;
      body.querySelector('[data-a=send]').addEventListener('click', () => { this.card._hass?.callService('persistent_notification', 'create', { title: 'Tap log', message: '```\n' + this.text() + '\n```', notification_id: 'house_view_card_tap_log' }); this.card._ok?.(body.querySelector('[data-a=send]')); });
      body.querySelector('[data-a=clear]').addEventListener('click', () => { this.taps = []; this.frames = []; this.btn.classList.remove('bad'); this.render(); });
    };
    this.render();
  }
}

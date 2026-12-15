// How the card's pages and windows scroll: a page fits the screen below HA's header and scrolls inside, never the page around
// it; and HA's updates never move what is in sight in anything that scrolls.

/** The nearest ancestor that scrolls (through shadow roots), else the page. */
export function scrollerOf(node) {
  for (let n = node; n && n !== document; ) {
    n = n.assignedSlot || n.parentNode || n.host;
    if (n instanceof Element && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  }
  return document.scrollingElement;
}

/**
 * Keeps an element exactly the screen's height below where it starts. HA's view may scroll in an element of its own and add room
 * below the card (the iPhone's home indicator): the element is measured as if the view weren't scrolled, what the view would still
 * scroll is taken off (small amounts only, never a long page), and it fits again whenever the screen or the view moves.
 */
export class ScreenFit {
  constructor(el, min) {
    this.el = el; this.min = min; this.h = 0; this.q = 0;
    this.req = () => { if (!this.q) this.q = requestAnimationFrame(() => { this.q = 0; this.fit(); }); };
    window.addEventListener('resize', this.req); window.visualViewport?.addEventListener('resize', this.req);
  }
  fit() {
    const el = this.el; if (!el?.isConnected) return;
    const sc = scrollerOf(el);
    if (sc !== this.sc) {
      this.t?.removeEventListener('scroll', this.req);
      this.sc = sc; this.t = sc === document.scrollingElement ? window : sc; this.t?.addEventListener('scroll', this.req, { passive: true });
    }
    const vh = window.visualViewport?.height || window.innerHeight, top = el.getBoundingClientRect().top + (sc?.scrollTop || 0);
    this.set(Math.max(this.min, Math.floor(vh - Math.max(0, top))));
    requestAnimationFrame(() => {
      const over = sc ? Math.round(sc.scrollHeight - sc.clientHeight) : 0;
      if (over > 0 && over <= 120 && this.h - over >= this.min) this.set(this.h - over);
    });
  }
  set(h) { if (Math.abs(this.h - h) > 1) { this.h = h; this.el.style.height = h + 'px'; } }
  stop() {
    this.t?.removeEventListener('scroll', this.req); this.sc = this.t = null; cancelAnimationFrame(this.q); this.q = 0;
  }
  destroy() { this.stop(); window.removeEventListener('resize', this.req); window.visualViewport?.removeEventListener('resize', this.req); }
}

// the thing in sight that the view holds on to (not one stuck to the top): the path of child indices to it, sixteen levels at most.
// What is updated in place: as browsers do it, the first thing in sight, looked into while it begins above the top - what is
// at the top of the view stays there, whatever changes above or below it. What is drawn anew (redraw): the first whole thing that
// begins in sight - a row, not a line inside the row half in sight, which the new drawing may lay out otherwise
function firstInSight(box, top, redraw) {
  const walk = (el, d) => {
    let across = -1;
    for (let i = 0; i < el.children.length; i++) {
      const k = el.children[i], r = k.getBoundingClientRect(); if (!r.height || r.bottom <= top + 0.5 || /sticky|fixed/.test(getComputedStyle(k).position)) continue;
      if (r.top >= top - 0.5) return [i];
      if (!redraw) { const sub = d < 16 ? walk(k, d + 1) : null; if (sub) return [i, ...sub]; if (across < 0) across = i; continue; } // nothing of it begins in sight (its last line, its padding): what follows it
      if (across < 0) across = i;
    }
    if (!redraw) return d === 1 && across >= 0 ? [across] : null; // nothing begins in sight at all: the thing across the top
    const sub = across >= 0 && d < 16 ? walk(el.children[across], d + 1) : null; return sub ? [across, ...sub] : null;
  };
  return walk(box, 1);
}
const follow = (box, path) => { let e = box; for (const i of path) { e = e?.children[i]; if (!e) return null; } return e; };

/**
 * Call before an update of what a scroller shows; call what it returns after. Scrolled to its end, it stays at its end (a part above
 * that goes and comes back would otherwise leave it short of the end); else the first thing in sight stays where it is - Safari has
 * no scroll anchoring of its own. get() finds the scroller, also when the update draws it anew (redraw: true); the thing held on to
 * is then found again by its place among the new elements.
 */
export function keepPlace(get, { redraw = false } = {}) {
  const box = get(); if (!box || box.scrollHeight <= box.clientHeight + 1) return () => {};
  const top = box.getBoundingClientRect().top, y0 = box.scrollTop, atEnd = y0 > 0 && box.scrollHeight - box.clientHeight - y0 <= 2;
  const path = atEnd ? null : firstInSight(box, top, redraw), chain = [];
  if (path) for (let e = box, i = 0; i < path.length; i++) { e = e.children[path[i]]; chain.push([e, e.getBoundingClientRect().top]); }
  return () => {
    const b = get(); if (!b) return;
    if (b !== box) b.scrollTop = y0;
    if (atEnd) { const m = b.scrollHeight - b.clientHeight; if (b.scrollTop < m - 1) b.scrollTop = m; return; }
    if (!path) return;
    // the thing held on to; drawn anew, the one at its place; gone (a list redrawn with fewer in it), the nearest part around it
    let e = null, y = 0;
    if (b === box) { for (let i = chain.length - 1; i >= 0 && !e; i--) if (chain[i][0].isConnected) [e, y] = chain[i]; }
    if (!e && redraw) { e = follow(b, path); y = chain[chain.length - 1]?.[1]; }
    if (!e) return;
    const d = e.getBoundingClientRect().top - y; if (Math.abs(d) >= 1) b.scrollTop += d;
  };
}

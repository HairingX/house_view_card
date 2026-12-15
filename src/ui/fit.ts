/**
 * How the card's pages and windows scroll: a page fits the screen below Home Assistant's header and
 * scrolls inside, never the page around it; and Home Assistant's updates never move what is in sight
 * in anything that scrolls.
 *
 * @packageDocumentation
 */

function parentOf(n: Node): Node | null {
  const slot = n instanceof Element || n instanceof Text ? n.assignedSlot : null;
  return slot ?? n.parentNode ?? (n instanceof ShadowRoot ? n.host : null);
}

/** The nearest ancestor that scrolls, through shadow roots, else the page. */
export function scrollerOf(node: Node | null | undefined): Element | null {
  for (let n: Node | null = node ?? null; n && n !== document;) {
    n = parentOf(n);
    if (n instanceof Element && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  }
  return document.scrollingElement;
}

/**
 * Keeps an element exactly the screen's height below where it starts.
 *
 * Home Assistant's view may scroll in an element of its own and add room below the card (a phone's
 * home indicator): the element is measured as if the view were not scrolled, what the view would
 * still scroll is taken off (small amounts only, never a long page), and it fits again whenever the
 * screen or the view moves.
 */
export class ScreenFit {
  /** The element kept to the screen's height. */
  el: HTMLElement;
  /** The least height it is given. */
  min: number;
  /** The height it was given last. */
  h = 0;
  /** The animation frame of a fit asked for, or 0. */
  q = 0;
  /** The scroller the element is in, as last measured. */
  sc: Element | null | undefined;
  /** What the scroller's scrolling is heard on. */
  t: EventTarget | null | undefined;
  /** Asks for a fit in the next frame, once. */
  readonly req: () => void;

  constructor(el: HTMLElement, min: number) {
    this.el = el;
    this.min = min;
    this.req = () => {
      if (!this.q)
        this.q = requestAnimationFrame(() => {
          this.q = 0;
          this.fit();
        });
    };
    window.addEventListener("resize", this.req);
    window.visualViewport?.addEventListener("resize", this.req);
  }

  /** Fits the element to the screen now, and listens to the scroller it is in. */
  fit(): void {
    const el = this.el;
    if (!el.isConnected) return;
    const sc = scrollerOf(el);
    if (sc !== this.sc) {
      this.t?.removeEventListener("scroll", this.req);
      this.sc = sc;
      this.t = sc === document.scrollingElement ? window : sc;
      this.t?.addEventListener("scroll", this.req, { passive: true });
    }
    const vh = (window.visualViewport?.height ?? 0) || window.innerHeight;
    const top = el.getBoundingClientRect().top + (sc?.scrollTop ?? 0);
    this.set(Math.max(this.min, Math.floor(vh - Math.max(0, top))));
    requestAnimationFrame(() => {
      const over = sc ? Math.round(sc.scrollHeight - sc.clientHeight) : 0;
      if (over > 0 && over <= 120 && this.h - over >= this.min) this.set(this.h - over);
    });
  }

  /** Gives the element a height, unless it is within a pixel of the one it has. */
  set(h: number): void {
    if (Math.abs(this.h - h) > 1) {
      this.h = h;
      this.el.style.height = `${String(h)}px`;
    }
  }

  /** Stops listening to the scroller and drops a fit asked for. */
  stop(): void {
    this.t?.removeEventListener("scroll", this.req);
    this.sc = this.t = null;
    cancelAnimationFrame(this.q);
    this.q = 0;
  }

  /** Stops, and stops listening to the screen. */
  destroy(): void {
    this.stop();
    window.removeEventListener("resize", this.req);
    window.visualViewport?.removeEventListener("resize", this.req);
  }
}

/**
 * The thing in sight that the view holds on to (not one stuck to the top), as the path of child
 * indices to it, sixteen levels at most.
 *
 * Updated in place, it is as browsers do it: the first thing in sight, looked into while it begins
 * above the top. Drawn anew, it is the first whole thing that begins in sight - a row, not a line
 * inside a row half in sight, which the new drawing may lay out otherwise.
 */
function firstInSight(box: Element, top: number, redraw: boolean): number[] | null {
  const walk = (el: Element, d: number): number[] | null => {
    let across = -1;
    for (const [i, k] of Array.from(el.children).entries()) {
      const r = k.getBoundingClientRect();
      if (!r.height || r.bottom <= top + 0.5 || /sticky|fixed/.test(getComputedStyle(k).position))
        continue;
      if (r.top >= top - 0.5) return [i];
      if (!redraw) {
        // Nothing of it begins in sight (its last line, its padding): what follows it.
        const sub = d < 16 ? walk(k, d + 1) : null;
        if (sub) return [i, ...sub];
        if (across < 0) across = i;
        continue;
      }
      if (across < 0) across = i;
    }
    if (!redraw) return d === 1 && across >= 0 ? [across] : null;
    const next = across >= 0 ? el.children[across] : undefined;
    const sub = next && d < 16 ? walk(next, d + 1) : null;
    return sub ? [across, ...sub] : null;
  };
  return walk(box, 1);
}

function follow(box: Element, path: readonly number[]): Element | null {
  let e: Element | undefined = box;
  for (const i of path) {
    e = e.children[i];
    if (!e) return null;
  }
  return e;
}

/** Options of {@link keepPlace}. */
export interface KeepPlaceOptions {
  /** The update draws the scroller's content anew. */
  redraw?: boolean;
}

/**
 * Holds on to what a scroller shows across an update: call it before the update, and call what it
 * returns after.
 *
 * Scrolled to its end, it stays at its end; else the first thing in sight stays where it is, as
 * Safari has no scroll anchoring of its own. `get` finds the scroller, also when the update draws
 * it anew (`redraw`); the thing held on to is then found again by its place among the new elements.
 */
export function keepPlace(
  get: () => Element | null | undefined,
  { redraw = false }: KeepPlaceOptions = {},
): () => void {
  const box = get();
  if (!box || box.scrollHeight <= box.clientHeight + 1) return () => undefined;
  const top = box.getBoundingClientRect().top;
  const y0 = box.scrollTop;
  const atEnd = y0 > 0 && box.scrollHeight - box.clientHeight - y0 <= 2;
  const path = atEnd ? null : firstInSight(box, top, redraw);
  const chain: [Element, number][] = [];
  if (path) {
    let e: Element | undefined = box;
    for (const i of path) {
      e = e?.children[i];
      if (e) chain.push([e, e.getBoundingClientRect().top]);
    }
  }
  return () => {
    const b = get();
    if (!b) return;
    if (b !== box) b.scrollTop = y0;
    if (atEnd) {
      const m = b.scrollHeight - b.clientHeight;
      if (b.scrollTop < m - 1) b.scrollTop = m;
      return;
    }
    if (!path) return;
    // The thing held on to; drawn anew, the one at its place; gone (a list drawn again with fewer
    // in it), the nearest part around it.
    let e: Element | null = null;
    let y = 0;
    if (b === box) {
      for (let i = chain.length - 1; i >= 0 && !e; i--) {
        const link = chain[i];
        if (link?.[0].isConnected) [e, y] = link;
      }
    }
    if (!e && redraw) {
      e = follow(b, path);
      y = chain[chain.length - 1]?.[1] ?? Number.NaN;
    }
    if (!e) return;
    const d = e.getBoundingClientRect().top - y;
    if (Math.abs(d) >= 1) b.scrollTop += d;
  };
}

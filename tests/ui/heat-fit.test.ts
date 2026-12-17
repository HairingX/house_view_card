import { afterEach, describe, expect, it, vi } from "vitest";
import { ScreenFit, keepPlace, scrollerOf } from "../../src/ui/fit.ts";

/** An element of a given place and height on the screen. */
function at(el: Element, top: number, height: number): Element {
  vi.spyOn(el, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, top, 100, height));
  return el;
}

/** Gives an element the scroll sizes happy-dom does not lay out. */
function sizes(el: Element, scrollHeight: number, clientHeight: number): void {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
}

function div(parent?: Element, style = ""): HTMLDivElement {
  const d = document.createElement("div");
  d.setAttribute("style", style);
  parent?.appendChild(d);
  return d;
}

/** A scroller 100 high at the top of the screen, holding 1000 of rows 100 high each. */
function scroller(scrollTop = 250, rows = 10): HTMLDivElement {
  const box = div(document.body, "overflow-y: auto");
  sizes(box, rows * 100, 100);
  box.scrollTop = scrollTop;
  at(box, 0, 100);
  for (let i = 0; i < rows; i++) at(div(box), i * 100 - scrollTop, 100);
  return box;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "visualViewport");
  Reflect.deleteProperty(document, "scrollingElement");
  document.body.replaceChildren();
});

describe("the scroller of an element", () => {
  it("is the nearest ancestor that scrolls, through shadow roots and slots", () => {
    const outer = div(document.body, "overflow-y: scroll");
    const host = div(outer);
    const root = host.attachShadow({ mode: "open" });
    const inner = div();
    root.appendChild(inner);
    expect(scrollerOf(inner)).toBe(outer);
    const slotted = div(host);
    // happy-dom does not assign slots.
    const slot = document.createElement("slot");
    const pane = div(undefined, "overflow-y: auto");
    pane.appendChild(slot);
    root.appendChild(pane);
    Object.defineProperty(slotted, "assignedSlot", { value: slot });
    expect(scrollerOf(slotted)).toBe(pane);
    expect(scrollerOf(document.createTextNode("x"))).toBe(document.scrollingElement);
  });

  it("is the page when nothing around it scrolls, or nothing is given", () => {
    const free = div(div(document.body));
    expect(scrollerOf(free)).toBe(document.scrollingElement);
    expect(scrollerOf(null)).toBe(document.scrollingElement);
    expect(scrollerOf(undefined)).toBe(document.scrollingElement);
  });
});

describe("an element kept to the screen's height", () => {
  it("takes the screen below where it starts, less what the view would still scroll", () => {
    vi.useFakeTimers();
    const el = div(document.body);
    at(el, 100, 10);
    sizes(document.documentElement, 868, 768);
    const fit = new ScreenFit(el, 200);
    fit.fit();
    expect(el.style.height).toBe("668px");
    vi.advanceTimersToNextFrame();
    expect(el.style.height).toBe("568px");
    // Within a pixel: left alone.
    fit.set(569);
    expect(fit.h).toBe(568);
    fit.destroy();
  });

  it("never goes below its least height, nor takes off a long page", () => {
    vi.useFakeTimers();
    const el = div(document.body);
    at(el, 700, 10);
    sizes(document.documentElement, 2000, 768);
    const fit = new ScreenFit(el, 300);
    fit.fit();
    vi.advanceTimersToNextFrame();
    expect(el.style.height).toBe("300px");
    sizes(document.documentElement, 800, 768);
    fit.fit();
    vi.advanceTimersToNextFrame();
    expect(el.style.height).toBe("300px");
    fit.destroy();
  });

  it("measures from the view's top, not where the view is scrolled to, and fits again as it scrolls", () => {
    vi.useFakeTimers();
    const view = div(document.body, "overflow-y: auto");
    sizes(view, 500, 500);
    view.scrollTop = 40;
    const el = div(view);
    at(el, -60, 10);
    const vv = new EventTarget();
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: Object.assign(vv, { height: 600 }),
    });
    const fit = new ScreenFit(el, 100);
    const add = vi.spyOn(view, "addEventListener");
    fit.fit();
    expect(el.style.height).toBe("600px");
    expect(add).toHaveBeenCalledWith("scroll", fit.req, { passive: true });
    // The same scroller: listened to once.
    fit.fit();
    expect(add).toHaveBeenCalledTimes(1);
    const run = vi.spyOn(fit, "fit");
    vv.dispatchEvent(new Event("resize"));
    view.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersToNextFrame();
    expect(run).toHaveBeenCalledTimes(1);
    const remove = vi.spyOn(view, "removeEventListener");
    fit.destroy();
    expect(remove).toHaveBeenCalledWith("scroll", fit.req);
    expect(fit.sc).toBeNull();
    // Stopped: no more fits.
    window.dispatchEvent(new Event("resize"));
    vv.dispatchEvent(new Event("resize"));
    vi.advanceTimersToNextFrame();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("uses the window's height when the screen gives none", () => {
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: Object.assign(new EventTarget(), { height: 0 }),
    });
    const el = div(document.body);
    at(el, 68, 10);
    const fit = new ScreenFit(el, 100);
    fit.fit();
    expect(el.style.height).toBe("700px");
    fit.destroy();
  });

  it("fits without a page to scroll", () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "scrollingElement", { configurable: true, value: null });
    const el = div(document.body);
    at(el, 68, 10);
    const fit = new ScreenFit(el, 100);
    fit.fit();
    vi.advanceTimersToNextFrame();
    expect(el.style.height).toBe("700px");
    expect(fit.t).toBe(window);
    fit.stop();
    fit.destroy();
  });

  it("does nothing while it is not on the page", () => {
    const el = div();
    const fit = new ScreenFit(el, 100);
    fit.fit();
    expect(el.style.height).toBe("");
    fit.destroy();
  });
});

describe("a finger dragged on an element kept to the screen's height", () => {
  /** Sends a touch at `y` (and `x`) to `target`; true when the page was kept from scrolling. */
  function touch(target: Element, type: string, y: number, x = 0, fingers = 1): boolean {
    const e = new Event(type, { bubbles: true, composed: true, cancelable: true });
    const t = { clientX: x, clientY: y };
    Object.defineProperty(e, "touches", { value: Array.from({ length: fingers }, () => t) });
    target.dispatchEvent(e);
    return e.defaultPrevented;
  }

  it("never scrolls the page around it, only what can still scroll inside it that way", () => {
    const el = div(document.body);
    const fit = new ScreenFit(el, 200);
    const plain = div(el);
    touch(plain, "touchstart", 300);
    expect(touch(plain, "touchmove", 250)).toBe(true);
    expect(touch(plain, "touchmove", 300)).toBe(true);
    const box = div(el, "overflow-y: auto");
    sizes(box, 1000, 100);
    const row = div(box);
    box.scrollTop = 0;
    touch(row, "touchstart", 300);
    // down the list: it scrolls; back up past its top: the page would, so it is held
    expect(touch(row, "touchmove", 250)).toBe(false);
    expect(touch(row, "touchmove", 300)).toBe(true);
    box.scrollTop = 900;
    expect(touch(row, "touchmove", 350)).toBe(false);
    expect(touch(row, "touchmove", 300)).toBe(true);
    fit.destroy();
  });

  it("leaves a sideways drag, two fingers, a field and a drag with no touch alone", () => {
    const el = div(document.body);
    const fit = new ScreenFit(el, 200);
    const plain = div(el);
    touch(plain, "touchstart", 300, 0);
    expect(touch(plain, "touchmove", 290, 50)).toBe(false);
    expect(touch(plain, "touchmove", 200, 50, 2)).toBe(false);
    expect(touch(plain, "touchmove", 200, 50, 0)).toBe(false);
    touch(plain, "touchstart", 300, 0, 0);
    const field = document.createElement("input");
    el.appendChild(field);
    touch(field, "touchstart", 300);
    expect(touch(field, "touchmove", 200)).toBe(false);
    fit.destroy();
  });
});

describe("holding on to what a scroller shows", () => {
  it("does nothing for what does not scroll, or is not there", () => {
    expect(() => {
      keepPlace(() => null)();
    }).not.toThrow();
    const box = div(document.body);
    sizes(box, 101, 100);
    const restore = keepPlace(() => box);
    box.scrollTop = 9;
    restore();
    expect(box.scrollTop).toBe(9);
  });

  it("keeps the first thing in sight where it is when something above it grows", () => {
    const box = scroller(250);
    const restore = keepPlace(() => box);
    // Row 2 crosses the top; row 3, the first to begin in sight, moves down 30.
    at(box.children[3] ?? box, 80, 100);
    restore();
    expect(box.scrollTop).toBe(280);
  });

  it("leaves the scroller alone when nothing in sight moved", () => {
    const box = scroller(250);
    const restore = keepPlace(() => box);
    at(box.children[3] ?? box, 50.5, 100);
    restore();
    expect(box.scrollTop).toBe(250);
  });

  it("passes over what has no height, has passed, or sticks to the top", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    at(div(box), 0, 0);
    at(div(box), -100, 100);
    at(div(box, "position: sticky"), 0, 40);
    const row = at(div(box), 10, 100);
    const restore = keepPlace(() => box);
    at(row, 30, 100);
    restore();
    expect(box.scrollTop).toBe(20);
  });

  it("looks into what began above the top, and holds on to the line inside it in sight", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    const card = at(div(box), -50, 200);
    at(div(card), -50, 40);
    const line = at(div(card), 10, 40);
    const restore = keepPlace(() => box);
    at(line, 25, 40);
    restore();
    expect(box.scrollTop).toBe(15);
  });

  it("holds on to what holds the line when the line is gone", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    const card = at(div(box), -50, 200);
    const line = at(div(card), 10, 40);
    const restore = keepPlace(() => box);
    line.remove();
    at(card, -40, 200);
    restore();
    expect(box.scrollTop).toBe(10);
  });

  it("holds on to what crosses the top when nothing inside it begins in sight", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    const tall = at(div(box), -50, 400);
    at(div(tall), -50, 400);
    const restore = keepPlace(() => box);
    at(tall, -45, 400);
    restore();
    expect(box.scrollTop).toBe(5);
  });

  it("looks into the first of two things that both cross the top", () => {
    for (const redraw of [false, true]) {
      const box = scroller(0, 0);
      sizes(box, 1000, 100);
      const first = at(div(box), -50, 400);
      const inside = at(div(first), 10, 10);
      at(div(box), -40, 400);
      const restore = keepPlace(() => box, { redraw });
      at(inside, 13, 10);
      restore();
      expect(box.scrollTop).toBe(3);
      box.remove();
    }
  });

  it("drawn anew, holds on to nothing when all of it has passed", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    at(div(box), -100, 100);
    const restore = keepPlace(() => box, { redraw: true });
    box.scrollTop = 7;
    restore();
    expect(box.scrollTop).toBe(7);
  });

  it("looks no deeper than sixteen levels", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    let e: Element = box;
    const levels: Element[] = [];
    for (let i = 0; i < 18; i++) {
      e = at(div(e), -50, 400);
      levels.push(e);
    }
    at(div(e), 10, 10);
    const restore = keepPlace(() => box);
    const first = levels[0];
    if (!first) throw new Error("no levels");
    at(first, -48, 400);
    restore();
    expect(box.scrollTop).toBe(2);
  });

  it("holds on to nothing when all of it has passed", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    at(div(box), -100, 100);
    const restore = keepPlace(() => box);
    box.scrollTop = 7;
    restore();
    expect(box.scrollTop).toBe(7);
  });

  it("stays at its end", () => {
    const box = scroller(900);
    const restore = keepPlace(() => box);
    sizes(box, 1200, 100);
    restore();
    expect(box.scrollTop).toBe(1100);
    const again = keepPlace(() => box);
    again();
    expect(box.scrollTop).toBe(1100);
  });

  it("does nothing when the scroller is gone after the update", () => {
    const box = scroller(250);
    let cur: Element | null = box;
    const restore = keepPlace(() => cur);
    cur = null;
    restore();
    expect(box.scrollTop).toBe(250);
  });

  it("finds the thing again by its place in a scroller drawn anew", () => {
    const box = scroller(250);
    let cur: Element = box;
    const restore = keepPlace(() => cur, { redraw: true });
    box.remove();
    cur = scroller(0);
    // Row 3 began at 50: drawn anew at 60 once scrolled back to 250.
    at(cur.children[3] ?? cur, 60, 100);
    restore();
    expect(cur.scrollTop).toBe(260);
  });

  it("drawn anew, holds on to the first whole thing in sight, looking into what crosses the top", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    const tall = at(div(box), -50, 400);
    at(div(tall), -50, 30);
    const tallLine = at(div(tall), -20, 60);
    at(div(tallLine), -20, 10);
    at(div(tallLine), 10, 10);
    let cur: Element = box;
    const restore = keepPlace(() => cur, { redraw: true });
    const fresh = div(document.body);
    sizes(fresh, 1000, 100);
    at(fresh, 0, 100);
    const t2 = div(fresh);
    div(t2);
    const l2 = div(t2);
    div(l2);
    at(div(l2), 14, 10);
    cur = fresh;
    restore();
    expect(fresh.scrollTop).toBe(4);
  });

  it("drawn anew, holds on to nothing when nothing begins in sight down sixteen levels", () => {
    const box = scroller(0, 0);
    sizes(box, 1000, 100);
    let e: Element = box;
    for (let i = 0; i < 17; i++) e = at(div(e), -50, 400);
    const restore = keepPlace(() => box, { redraw: true });
    box.scrollTop = 3;
    restore();
    expect(box.scrollTop).toBe(3);
  });

  it("drawn anew with fewer in it, does nothing when the place is gone", () => {
    const box = scroller(250);
    let cur: Element = box;
    const restore = keepPlace(() => cur, { redraw: true });
    cur = scroller(0, 2);
    restore();
    expect(cur.scrollTop).toBe(250);
  });

  it("drawn anew in the same scroller, holds on to what is still there", () => {
    const box = scroller(250);
    const restore = keepPlace(() => box, { redraw: true });
    at(box.children[3] ?? box, 70, 100);
    restore();
    expect(box.scrollTop).toBe(270);
  });

  it("drawn anew in the same scroller, finds the place again when the thing is gone", () => {
    const box = scroller(250);
    const restore = keepPlace(() => box, { redraw: true });
    const old = box.children[3];
    if (!old) throw new Error("no row");
    const fresh = at(div(), 55, 100);
    old.replaceWith(fresh);
    restore();
    expect(box.scrollTop).toBe(255);
  });
});

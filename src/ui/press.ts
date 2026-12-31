/**
 * A press on a control of the card: the ripple that answers a tap, and a tap told from a hold.
 *
 * @packageDocumentation
 */

import type { HouseView } from "./card.ts";

/** How long a press lasts before it is a hold, in milliseconds. */
const HOLD_MS = 500;

/** Answers a tap on an element: a ripple from where the finger touched, then a short green edge. */
export function answer(house: HouseView, el: Element | null | undefined): void {
  if (!el?.isConnected) return;
  const r = el.getBoundingClientRect();
  const p = house._pdown;
  const at: [number, number] =
    p &&
    Date.now() - p.t < 1500 &&
    p.x >= r.left &&
    p.x <= r.right &&
    p.y >= r.top &&
    p.y <= r.bottom
      ? [p.x - r.left, p.y - r.top]
      : [r.width / 2, r.height / 2];
  if (
    (el instanceof HTMLElement || el instanceof SVGElement) &&
    getComputedStyle(el).position === "static"
  )
    el.style.position = "relative";
  const w = document.createElement("span");
  w.className = "ripw";
  const d = document.createElement("span");
  d.className = "rip";
  const R = Math.hypot(Math.max(at[0], r.width - at[0]), Math.max(at[1], r.height - at[1]));
  d.style.left = `${String(at[0] - R)}px`;
  d.style.top = `${String(at[1] - R)}px`;
  d.style.width = `${String(2 * R)}px`;
  d.style.height = `${String(2 * R)}px`;
  w.appendChild(d);
  el.appendChild(w);
  el.classList.remove("ok");
  // the browser must see the class gone before it comes back, or the edge does not light again
  el.getBoundingClientRect();
  el.classList.add("ok");
  setTimeout(() => {
    w.remove();
    el.classList.remove("ok");
  }, 800);
}

/** Makes an element tell a tap from a hold of half a second, and run `tap` or `hold`. */
export function press(house: HouseView, el: HTMLElement, tap: () => void, hold: () => void): void {
  let t: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  let down = false;
  el.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    down = true;
    held = false;
    t = setTimeout(() => {
      held = true;
      hold();
    }, HOLD_MS);
    // a finger that lifts anywhere ends the press: also when what it went down on was drawn anew
    // under it, which would otherwise turn the tap into a hold half a second later
    const end = (): void => {
      clearTimeout(t);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
    };
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  });
  el.addEventListener("pointerup", (e) => {
    clearTimeout(t);
    if (down && !held) {
      house._ghost = { t: Date.now(), x: e.clientX, y: e.clientY };
      tap();
    }
    down = false;
    e.preventDefault();
  });
  el.addEventListener("pointerleave", () => {
    clearTimeout(t);
    down = false;
  });
  el.addEventListener("pointercancel", () => {
    clearTimeout(t);
    down = false;
  });
  el.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });
}

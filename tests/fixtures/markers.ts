/**
 * Helpers for the markers' tests: a tap, a hold and a key on an element, and the card's parts.
 *
 * @packageDocumentation
 */

import { vi } from "vitest";
import type { HouseView } from "../../src/ui/card.ts";
import * as windows from "../../src/ui/windows.ts";

function pointer(el: EventTarget, type: string): void {
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true }));
}

/** A finger down and up again at once on the element. */
export function tap(el: EventTarget): void {
  pointer(el, "pointerdown");
  pointer(el, "pointerup");
}

/** A finger held down on the element for longer than a tap, then lifted. Needs fake timers. */
export function hold(el: EventTarget): void {
  pointer(el, "pointerdown");
  vi.advanceTimersByTime(600);
  pointer(el, "pointerup");
}

/** A finger down on the element that leaves it, or that the browser cancels. */
export function leave(el: EventTarget, type: "pointerleave" | "pointercancel"): void {
  pointer(el, "pointerdown");
  pointer(el, type);
}

/** A key pressed on the element. */
export function key(el: EventTarget, k: string): void {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
}

/** The element of the card's shadow root the selector finds; the test fails without one. */
export function find<E extends Element = HTMLElement>(
  card: HouseView,
  selector: string,
  type?: abstract new () => E,
): E {
  const el = card.shadowRoot?.querySelector<E>(selector);
  if (!el || (type && !(el instanceof type))) throw new Error(`no ${selector}`);
  return el;
}

/** Every element of the card's shadow root the selector finds. */
export function findAll(card: HouseView, selector: string): HTMLElement[] {
  return [...(card.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])];
}

/** A tab holding these items, the first of the card. */
export function tabOf(items: readonly unknown[], more: Readonly<Record<string, unknown>> = {}) {
  return { tabs: [{ id: "home", name: "Home", items, ...more }] };
}

/** The entity ids of every dialog of Home Assistant's the card asks for, from now on. */
export function moreInfos(card: HouseView): string[] {
  const ids: string[] = [];
  card.addEventListener("hass-more-info", (e) => {
    const d: unknown = e instanceof CustomEvent ? e.detail : null;
    if (typeof d === "object" && d !== null && "entityId" in d) ids.push(String(d.entityId));
  });
  return ids;
}

/** Puts a spy in place of the card's opening of a window, and gives it. */
export function fakeWin(card: HouseView) {
  const openWindow = vi.fn();
  vi.spyOn(card.windows, "content").mockResolvedValue({ ...windows, openWindow });
  return openWindow;
}

/**
 * A window of the card opened for a test: the card mounted with these windows, a made-up Home
 * Assistant whose states can change, and the window found in the card.
 *
 * @packageDocumentation
 */

import { vi } from "vitest";
import type { Hass } from "../../src/core/hass.ts";
import type { HouseViewCard } from "../../src/ui/card.ts";
import { mount, settle } from "./card.ts";
import { fakeHass, type Call, type StateSpec } from "./hass.ts";

/** How a window is opened for a test. */
export interface OpenOptions {
  /** The window to open; `w` by default. */
  readonly name?: string;
  /** The entity whose dialog opens when there is no such window. */
  readonly entity?: string;
  /** The tab to open on. */
  readonly tab?: string;
  /** More of Home Assistant than its states: its connection, locale, user. */
  readonly more?: Partial<Hass>;
  /** More of the card's configuration. */
  readonly config?: Readonly<Record<string, unknown>>;
}

/** An open window. */
export interface Opened {
  readonly card: HouseViewCard;
  /** The window. */
  readonly sheet: HTMLElement;
  /** Every service call made since the card was mounted. */
  readonly calls: readonly Call[];
  /**
   * Gives the card Home Assistant again, with these states changed (they stay changed); null takes
   * an entity away.
   */
  readonly set: (states: Readonly<Record<string, StateSpec | null>>, more?: Partial<Hass>) => void;
  /** The first element a selector finds in the window; the test fails when there is none. */
  readonly q: (sel: string) => HTMLElement;
  /** Every element a selector finds in the window. */
  readonly all: (sel: string) => HTMLElement[];
}

/** Mounts the card with these windows and states, and opens one. */
export async function open(
  windows: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
  o: OpenOptions = {},
): Promise<Opened> {
  const { card } = await mount({ tabs: [{ id: "a", items: [] }], windows, ...o.config }, states);
  const now: Record<string, StateSpec> = { ...states };
  let more: Partial<Hass> = o.more ?? {};
  const calls: Call[] = [];
  const give = (): void => {
    card.hass = fakeHass(now, {
      callService: (domain: string, service: string, data?: unknown) => {
        calls.push({ domain, service, data });
        return Promise.resolve();
      },
      ...more,
    });
  };
  give();
  const set = (changed: Readonly<Record<string, StateSpec | null>>, m2?: Partial<Hass>): void => {
    for (const [id, v] of Object.entries(changed))
      if (v === null) Reflect.deleteProperty(now, id);
      else now[id] = v;
    if (m2) more = m2;
    give();
  };
  await card._openWindow(o.name ?? "w", o.entity, o.tab);
  await settle();
  const root = card.shadowRoot;
  if (!root) throw new Error("the card has no shadow root");
  const sheet = root.querySelector<HTMLElement>(".sheet");
  if (!sheet) throw new Error("no window opened");
  const q = (sel: string): HTMLElement => {
    const el = sheet.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`nothing found by ${sel}`);
    return el;
  };
  const all = (sel: string): HTMLElement[] => [...sheet.querySelectorAll<HTMLElement>(sel)];
  return {
    card,
    sheet,
    calls,
    set,
    q,
    all,
  };
}

/** Clicks an element as a mouse does: pressed and let go, which a held button answers as a tap. */
export function press(el: Element): void {
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
  el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, composed: true }));
}

/** Holds an element down for longer than a tap, then lets go; the timers must be fake. */
export function hold(el: Element): void {
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
  vi.advanceTimersByTime(600);
  el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, composed: true }));
  // the card draws Home Assistant's updates again once the finger has lifted
  vi.advanceTimersByTime(100);
}

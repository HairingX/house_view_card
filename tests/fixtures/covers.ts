/**
 * A tab of curtains, windows, a garage door and a room, all made up, mounted on the card.
 *
 * @packageDocumentation
 */

import { mount } from "./card.ts";
import type { StateSpec } from "./hass.ts";

/** A pointer event that bubbles and can be cancelled. */
export function pointer(type: string, init: PointerEventInit = {}): PointerEvent {
  return new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
}

/** A garage door's outline. */
export const DOOR = [
  [0.1, 0.1],
  [0.2, 0.1],
  [0.2, 0.2],
];

/** The tab's items. */
export const ITEMS: readonly Record<string, unknown>[] = [
  { type: "cover", entity: "cover.roller", at: [0.2, 0.2], cover_room: "living" },
  {
    type: "cover",
    top: "cover.tdbu_top",
    bottom: "cover.tdbu_bottom",
    at: [0.3, 0.2],
    cover_room: "living",
  },
  { type: "cover", entity: "cover.pane", kind: "window", at: [0.4, 0.2], cover_room: "living" },
  {
    type: "cover",
    entity: "cover.garage",
    kind: "garage",
    at: [0.5, 0.5],
    door: DOOR,
    room_door: DOOR,
    door_room: "garage",
  },
  {
    type: "cover",
    entity: "cover.sliding",
    at: [0.6, 0.2],
    open: ["cover.sliding"],
    close: [{ entity: "cover.sliding", do: "stop" }, "cover.sliding"],
  },
  {
    type: "cover_room",
    id: "living",
    name: "Living room",
    scenes: ["scene.living_cosy", "scene.living_bright", "scene.gone"],
  },
];

/** Their states. */
export const STATES: Record<string, StateSpec> = {
  "cover.roller": ["open", { current_position: 100, friendly_name: "Roller curtain" }],
  "cover.tdbu_top": ["open", { current_position: 0, friendly_name: "Tdbu top" }],
  "cover.tdbu_bottom": ["open", { current_position: 100, friendly_name: "Tdbu bottom" }],
  "cover.pane": ["closed", { friendly_name: "Pane" }],
  "cover.garage": ["closed", { current_position: 0, friendly_name: "Garage" }],
  "cover.sliding": ["closed", { current_position: 0 }],
  "scene.living_cosy": ["2026-01-01T10:00:00+00:00", { friendly_name: "Living room cosy" }],
  "scene.living_bright": ["2026-01-01T09:00:00+00:00", { friendly_name: "Living room bright" }],
};

/** The card with a tab of these items, its markers, and the calls made so far. */
export async function house(
  items: readonly unknown[] = ITEMS,
  states: Record<string, StateSpec> = STATES,
) {
  const m = await mount({ tabs: [{ id: "covers", name: "Covers", items }] }, states);
  const shadow = m.card.shadowRoot;
  if (!shadow) throw new Error("no shadow root");
  const marker = (i: number): HTMLButtonElement => {
    const b = m.card.covers.markers[i]?.b;
    if (!(b instanceof HTMLButtonElement)) throw new Error(`no marker ${String(i)}`);
    return b;
  };
  return {
    card: m.card,
    set: m.set,
    calls: () => m.hass.calls,
    shadow,
    marker,
  };
}

/** A finger down and up on the element. */
export function tap(el: Element): void {
  el.dispatchEvent(pointer("pointerdown"));
  el.dispatchEvent(pointer("pointerup"));
}

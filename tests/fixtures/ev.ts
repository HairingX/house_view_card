/**
 * The charger and the cars for the tests: a card with `ev:` mounted, and a window's kit whose
 * redraws are counted.
 *
 * @packageDocumentation
 */

import { vi } from "vitest";
import type { HouseViewCard } from "../../src/ui/card.ts";
import { kit } from "../../src/ui/windows/kit.ts";
import type { Ctx } from "../../src/ui/windows.ts";
import { mount, type Mounted } from "./card.ts";
import type { StateSpec } from "./hass.ts";

/** A charger with every role named. */
export const CHARGER = {
  name: "Wallbox",
  status: "sensor.wb_status",
  power: "sensor.wb_power",
  connected: "binary_sensor.wb_connected",
  error: "sensor.wb_error",
  reason: "sensor.wb_reason",
  session_energy: "sensor.wb_session",
  session_start: "sensor.wb_start",
  session_start_cost: "sensor.wb_start_cost",
  cost_total: "sensor.wb_cost",
  mode: "select.wb_mode",
  force: "select.wb_force",
  ready_time: "time.wb_ready",
  ready_energy: "number.wb_energy",
  max_price: "number.wb_max_price",
};

/** A car with every role named. */
export const CAR = {
  name: "Zoe",
  battery: "sensor.zoe_battery",
  range: "sensor.zoe_range",
  charging_state: "sensor.zoe_charging",
  charging_power: "sensor.zoe_power",
  plugged: "binary_sensor.zoe_plugged",
  target: "number.zoe_target",
  capacity: 50,
};

/** Mounts a card with this `ev:`, these items on its one tab and these states. */
export function mountEv(
  ev: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
  items: readonly unknown[] = [],
  more: Readonly<Record<string, unknown>> = {},
): Promise<Mounted> {
  return mount({ tabs: [{ id: "a", name: "A", items }], ev, ...more }, states);
}

/** A window's kit on this card, whose redraws are counted. */
export function ctx(card: HouseViewCard): { c: Ctx; redraw: ReturnType<typeof vi.fn> } {
  const redraw = vi.fn();
  return { c: { ...kit(card), redraw }, redraw };
}

/** A fresh element for a part to draw in, in the card's shadow root. */
export function host(card: HouseViewCard): HTMLElement {
  const el = document.createElement("div");
  card.shadowRoot?.append(el);
  return el;
}

/** The element the selector finds, or a failed test. */
export function q<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
  type?: abstract new () => T,
): T {
  const el = root.querySelector<T>(selector);
  if (!el || (type && !(el instanceof type))) throw new Error(`no ${selector}`);
  return el;
}

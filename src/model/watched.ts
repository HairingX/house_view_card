/**
 * Every entity the house shows: a change to any of them draws it again.
 *
 * @packageDocumentation
 */

import { either, list } from "../core/values.ts";
import type { CardConfig } from "../config/card.ts";
import type { ManifestLight } from "../config/manifest.ts";

/**
 * The entities the house's markers, light layers, charger, warning rules and daylight read.
 *
 * @param more - More to watch, such as the players the Music link shows.
 */
export function watched(
  config: CardConfig,
  lights: readonly ManifestLight[],
  more: readonly string[] = [],
): string[] {
  const ids = new Set<string>();
  const add = (x: unknown): void => {
    if (typeof x === "string" && x) ids.add(x);
  };
  const bg = config.background;
  for (const t of [...config.tabs, ...config.rooms])
    for (const it of t.items) {
      for (const b of it.bins) [b.entity, b.out].forEach(add);
      [it.entity, it.top, it.bottom, it.occupancy, it.full].forEach(add);
      [...it.climate, ...it.temperature, ...it.humidity, ...it.floor, ...it.co2].forEach(add);
      it.sensors.forEach((x) => {
        add(x.entity);
      });
    }
  for (const l of lights) add(l.entity);
  const ev = config.ev;
  if (ev) {
    const g = ev.charger ?? {};
    [g.status, g.power, g.connected, g.error, g.session_energy].forEach(add);
    for (const c of ev.cars)
      [c.battery, c.range, c.charging_state, c.charging_power, c.plugged].forEach(add);
  }
  for (const w of config.warnings.rules)
    [...list(either(either(w.entities, w.entity), [])), ...list(either(w.done, []))].forEach(add);
  if (bg.lux_entity) add(bg.lux_entity);
  add(bg.night === "sun" ? "sun.sun" : bg.night);
  more.forEach(add);
  return [...ids];
}

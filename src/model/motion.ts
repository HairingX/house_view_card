/**
 * What a motion sensor's marker says: someone there, movement, offline, or how long ago it last
 * saw someone.
 *
 * @packageDocumentation
 */

import type { Hass, HassEntity } from "../core/hass.ts";
import { MOTION_TYPES, type MotionItem } from "../config/card.ts";
import { t } from "../core/i18n.ts";

/** A motion sensor's state, as its marker shows it. */
export interface MotionState {
  /** Someone is there. */
  readonly occ: boolean;
  /** A sensor that sees movement sees it now. */
  readonly mov: boolean;
  /** None of its sensors answers. */
  readonly unavailable: boolean;
  /** Its line: offline, what a sensor with a name of its own saw, or how long ago it saw anyone. */
  readonly text: string;
}

/** A time span the short way: now, minutes, hours or days. */
export function ago(ms: number): string {
  const m = Math.round(ms / 60000);
  return m < 1
    ? t("now")
    : m < 60
      ? t("shortMinutes", { n: m })
      : m < 1440
        ? t("shortHours", { n: Math.round(m / 60) })
        : t("shortDays", { n: Math.round(m / 1440) });
}

/** The motion sensor's state at the given time. */
export function motionState(mo: MotionItem, hass: Hass, now: number): MotionState {
  const ss = mo.sensors.map((x) => x.entity);
  const st = [mo.occupancy, ...ss]
    .filter((id): id is string => !!id)
    .map((id): HassEntity | undefined => hass.states[id]);
  const on = (id: string): boolean => hass.states[id]?.state === "on";
  const occ = mo.occupancy ? on(mo.occupancy) : ss.some(on);
  const act = mo.sensors.filter((x) => MOTION_TYPES[x.type].moves && on(x.entity));
  const unavailable = st.every((x) => !x || x.state === "unavailable" || x.state === "unknown");
  let text = "";
  const named = act.find((x) => x.name);
  if (unavailable) text = t("offline");
  else if (named?.name) text = named.name;
  else if (!occ && !act.length) {
    const last = Math.max(
      0,
      ...st.map((x) => (x?.state === "off" ? Date.parse(x.last_changed) : 0)),
    );
    if (last) text = ago(now - last);
  }
  return { occ, mov: act.length > 0, unavailable, text };
}

/**
 * A device's window: which of its entities it lists, in what order and under which heading, what a
 * tap on each does, and what each row says.
 *
 * @packageDocumentation
 */

import { domainOf, type Hass, type HassEntity } from "../core/hass.ts";
import { or } from "../core/values.ts";
import { t } from "../core/i18n.ts";

/** What a tap on a row does: switch it, press it, or open its details. */
export type DeviceAction = "toggle" | "press" | null;

const SWITCHED = [
  "switch",
  "light",
  "fan",
  "input_boolean",
  "number",
  "select",
  "media_player",
  "climate",
  "cover",
  "lock",
];

/** What a command does that must not run on a slip of the finger. */
export const RISKY = "restart|reboot|reset|shutdown|power_?off|clear|factory";

/**
 * The group a device's entity is listed in: what you switch (0), what you command (1), what it
 * reports (2), its settings and diagnostics (3). What `ui.device_first` names is in the first.
 */
export function deviceGroup(
  id: string,
  category: string | null | undefined,
  first: readonly string[] = [],
): number {
  if (first.includes(id)) return 0;
  const dom = domainOf(id);
  if (SWITCHED.includes(dom) && !category) return 0;
  if (["button", "input_button"].includes(dom) && category !== "diagnostic") return 1;
  if (!category) return 2;
  return 3;
}

const RANK: Readonly<Record<string, number>> = {
  switch: 0,
  light: 0,
  fan: 0,
  number: 1,
  select: 1,
  sensor: 2,
  binary_sensor: 3,
};

/** Where an entity goes within its group, by its domain. */
export function deviceOrder(id: string): number {
  return RANK[domainOf(id)] ?? 4;
}

/** The headings of the groups. */
export function groupNames(readOnly: boolean): readonly string[] {
  return [
    readOnly ? t("deviceSwitches") : t("deviceControls"),
    t("deviceCommands"),
    t("deviceStatus"),
    t("deviceSettings"),
  ];
}

/**
 * The entities of a device a window lists, in order: those shown, with a state; read-only, no
 * buttons. Those `first` names come first, in its order.
 */
export function deviceIds(
  hass: Hass,
  device: string,
  readOnly: boolean,
  first: readonly string[] = [],
): string[] {
  const ents = hass.entities ?? {};
  const ids = Object.entries(ents)
    .filter(
      ([id, e]) =>
        e.device_id === device &&
        !e.hidden &&
        hass.states[id] &&
        !(readOnly && /^(input_)?button\./.test(id)),
    )
    .map(([id]) => id);
  const group = (id: string): number => deviceGroup(id, ents[id]?.entity_category, first);
  // What is not named sorts after everything named.
  const named = (id: string): number => {
    const i = first.indexOf(id);
    return i < 0 ? first.length : i;
  };
  return ids.sort(
    (a, b) =>
      named(a) - named(b) ||
      group(a) - group(b) ||
      deviceOrder(a) - deviceOrder(b) ||
      a.localeCompare(b),
  );
}

/** What a tap on a row does: switches and lights switch, a button is pressed. */
export function deviceAction(id: string): DeviceAction {
  const dom = domainOf(id);
  return ["switch", "light", "input_boolean", "fan"].includes(dom)
    ? "toggle"
    : ["button", "input_button"].includes(dom)
      ? "press"
      : null;
}

/** Whether a command must be held to run, as `ui.hold_to_press` or the default says. */
export function isRisky(id: string, pattern: string | undefined): boolean {
  return new RegExp(or(pattern, RISKY), "i").test(id);
}

/** A row's name: the entity's, without the device's name it starts with. */
export function rowName(st: HassEntity | undefined, id: string, deviceName: string): string {
  const fn = st?.attributes.friendly_name;
  const n = typeof fn === "string" && fn ? fn : id;
  return deviceName && n.startsWith(deviceName) ? or(n.slice(deviceName.length).trim(), n) : n;
}

/**
 * Whether a row says since when: for a state, not for a number, a time or a command, which change
 * all the time or say their own time.
 */
export function showsSince(id: string, st: HassEntity | undefined): st is HassEntity {
  return (
    !!st &&
    !/^(button|input_button|scene|script)\./.test(id) &&
    !Number.isFinite(parseFloat(st.state)) &&
    st.attributes.device_class !== "timestamp" &&
    !Number.isFinite(Date.parse(st.state))
  );
}

/** What a row says: its state, or for a command what a tap does. */
export function rowValue(id: string, st: HassEntity | undefined, hass: Hass): string {
  if (st?.state === "unavailable") return t("unavailable");
  if (/^(button|input_button)\./.test(id)) return new RegExp(RISKY).test(id) ? t("hold") : t("run");
  if (!st) return "–";
  return hass.formatEntityState ? hass.formatEntityState(st) : st.state;
}

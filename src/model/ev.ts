/**
 * What the charger and the cars are doing, and what charging needs: worked out from Home
 * Assistant's states and the `ev:` configuration, without drawing anything.
 *
 * @packageDocumentation
 */

import type { HassEntity } from "../core/hass.ts";
import { domainOf } from "../core/hass.ts";
import type { Yaml } from "../core/values.ts";
import { isYaml, list, nonEmpty, or, str, yaml } from "../core/values.ts";
import type { Ev } from "../config/card.ts";
import { readWindow, type WindowConfig } from "../config/windows.ts";
import { warn } from "../core/log.ts";
import { t } from "../core/i18n.ts";

/** Home Assistant's states, by entity id. */
export type States = Readonly<Record<string, HassEntity>>;

/** What a car is doing now. */
export interface CarNow {
  readonly charging: boolean;
  /** Plugged in, or charging. */
  readonly plug: boolean;
  /** The charging power, kW. */
  readonly pw: number;
  /** Minutes until the charge ends. */
  readonly left: number;
  /** The battery, %. */
  readonly bat: number;
  /** The range, km. */
  readonly range: number;
  /** The car's own charge limit, %. */
  readonly target: number;
  /** The car's charging state as it words it. */
  readonly cs: string;
}

/** Which of the charger's states its status is; `""` is some other word. */
export type ChargerKind = "error" | "charging" | "wait" | "done" | "idle" | "";

/** What the charger is doing now. */
export interface ChargerNow {
  /** The charger's configuration. */
  readonly g: Yaml;
  /** The power, W. */
  readonly w: number;
  /** The status as the charger words it. */
  readonly st: string;
  readonly k: ChargerKind;
  readonly charging: boolean;
  readonly connected: boolean;
}

/** What charging needs now: the car's missing energy, how long it takes, and by when. */
export interface Plan {
  readonly car: Yaml;
  /** The battery's usable size, kWh. */
  readonly cap: number;
  /** The energy missing to the aim, kWh. */
  readonly need: number;
  readonly gross: number;
  /** The power it charges at, kW. */
  readonly kw: number;
  readonly hours: number;
  /** When the car must be ready, ms since the epoch; null outside Ready by. */
  readonly deadline: number | null;
  /** The charger's mode, as its entity says it. */
  readonly mode: string | undefined;
  /** The % this charge aims at. */
  readonly to: number;
  readonly bat: number;
  /** The car's own limit, %. */
  readonly lim: number;
  /** The energy left above the aim for cheap power, kWh. */
  readonly room: number;
}

/** The charger's status light, as its ring shows it. */
export interface Light {
  readonly n: ChargerNow;
  readonly k: "off" | "err" | "chg" | "wait" | "done" | "idle";
  readonly text: string;
  readonly sub: string;
}

/** A row of a group of "More about": the entity, its label, and how its value reads. */
export type GroupRow = readonly [entity: string | undefined, label: unknown, kind: unknown];

/** A small table, phase by phase: the columns, and per row its label, entities and kind. */
export interface Phases {
  readonly phases: {
    readonly cols: readonly unknown[];
    readonly rows: readonly (readonly [string, readonly unknown[], unknown])[];
  };
}

/** A group of "More about": its title, and its rows or its table. */
export type Group = readonly [title: string, rows: readonly GroupRow[] | Phases];

/** A service call: domain, service and data. */
export type Call = readonly [string, string, Yaml];

/** A value from the YAML or a state as text: a string as it is, a number or a boolean as written, anything else empty. */
export function scalar(v: unknown): string {
  return typeof v === "string"
    ? v
    : typeof v === "number" || typeof v === "boolean"
      ? String(v)
      : "";
}

/** A value as text when it is set (not empty, zero or false), else the fallback. */
export function shown(v: unknown, fallback = ""): string {
  return v ? scalar(v) : fallback;
}

/** The entity of an id the YAML gives, when Home Assistant has it. */
export function stateOf(states: States, id: unknown): HassEntity | undefined {
  const key = nonEmpty(id);
  return key === null ? undefined : states[key];
}

/** An entity's state as a number, NaN when it is none. */
export function numOf(states: States, id: unknown): number {
  const v = parseFloat(String(stateOf(states, id)?.state));
  return Number.isFinite(v) ? v : NaN;
}

function unit(s: HassEntity | undefined, fallback: string): string {
  const u = s?.attributes.unit_of_measurement;
  return shown(u, fallback).toLowerCase();
}

/** An entity's power in watts, read as W or kW by its unit. */
export function wattsOf(states: States, id: unknown): number {
  const v = numOf(states, id);
  return unit(stateOf(states, id), "w") === "kw" ? v * 1000 : v;
}

/** A state's word as a person reads it: `waiting_for_car` is "Waiting for car". */
export function words(state: string): string {
  return upper(state.replace(/_/g, " "));
}

function squash(x: unknown): string {
  return scalar(x)
    .toLowerCase()
    .replace(/[\s_-]/g, "");
}

/** Whether a status is one of a list from the YAML, or matches a default word when none is given. */
export function evIn(words: unknown, v: string, re: RegExp): boolean {
  return words !== undefined && words !== null
    ? list(words).some((x) => squash(x) === squash(v))
    : re.test(squash(v));
}

const KINDS: readonly (readonly [Exclude<ChargerKind, "">, RegExp])[] = [
  ["error", /error/],
  ["charging", /charging/],
  ["wait", /wait/],
  ["done", /complete/],
  ["idle", /idle/],
];

/** Which of the charger's states a status is, as its `states:` names them. */
export function chargerKind(g: Yaml, st: string): ChargerKind {
  const words = yaml(g.states);
  for (const [k, re] of KINDS) if (evIn(words[k], st, re)) return k;
  return "";
}

/**
 * The minutes an entity gives: a number in its unit (minutes, seconds or hours), or the moment
 * it ends (a timestamp), counted from now.
 */
export function minutesLeft(s: HassEntity | undefined, now: number): number {
  if (!s || s.state === "unknown" || s.state === "unavailable") return NaN;
  if (s.attributes.device_class === "timestamp" || /^\d{4}-\d{2}-\d{2}T/.test(s.state)) {
    const t = Date.parse(s.state);
    return Number.isFinite(t) ? Math.max(0, (t - now) / 60e3) : NaN;
  }
  const n = parseFloat(s.state);
  const u = unit(s, "min");
  return !Number.isFinite(n) ? NaN : u === "s" ? n / 60 : u === "h" ? n * 60 : n;
}

/**
 * A time of day the charger keeps, in minutes after midnight: a time ("07:30:00"), or a number
 * in minutes, seconds or hours as its unit says.
 */
export function minutesOf(s: HassEntity | undefined): number {
  if (!s) return NaN;
  const v = s.state;
  const hm = /^(\d{1,2}):(\d{2})/.exec(v);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const n = parseFloat(v);
  const u = unit(s, "min");
  return !Number.isFinite(n) ? NaN : u === "s" ? n / 60 : u === "h" ? n * 60 : n;
}

/** The call that sets a time of day, in whatever form the entity keeps it. */
export function minutesWrite(id: string, min: number, s: HassEntity | undefined): Call {
  const d = domainOf(id);
  const hm = `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}:00`;
  if (d === "time") return ["time", "set_value", { entity_id: id, time: hm }];
  if (d === "input_datetime")
    return ["input_datetime", "set_datetime", { entity_id: id, time: hm }];
  const u = unit(s, "min");
  return [
    d,
    "set_value",
    { entity_id: id, value: u === "s" ? min * 60 : u === "h" ? min / 60 : min },
  ];
}

/** An energy the charger keeps, in kWh: Wh or kWh as its unit says. */
export function kwhOf(states: States, id: unknown): number {
  const v = numOf(states, id);
  const u = unit(stateOf(states, id), "Wh");
  return Number.isFinite(v) ? (u === "kwh" ? v : v / 1000) : NaN;
}

/** The call that sets an energy, in the unit the entity keeps it in. */
export function kwhWrite(id: string, kwh: number, s: HassEntity | undefined): Call {
  const u = unit(s, "Wh");
  return [
    domainOf(id),
    "set_value",
    { entity_id: id, value: u === "kwh" ? Math.round(kwh * 10) / 10 : Math.round(kwh * 100) * 10 },
  ];
}

/** A duration as people say it: "1 h 5 min", "40 min"; empty for none. */
export function duration(min: number): string {
  const total = Math.round(min);
  if (!(total > 0)) return "";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? t("hoursMinutes", { h, m }) : t("minutes", { m });
}

/** What a car is doing now. */
export function carNow(states: States, c: Yaml, now: number): CarNow {
  const cs = stateOf(states, c.charging_state)?.state ?? "";
  const pw = numOf(states, c.charging_power);
  const plug = stateOf(states, c.plugged)?.state === "on";
  const charging = evIn(yaml(c.states).charging, cs, /^charging$/) || pw > 0.05;
  return {
    charging,
    plug: plug || charging,
    pw,
    left: minutesLeft(stateOf(states, c.remaining), now),
    bat: numOf(states, c.battery),
    range: numOf(states, c.range),
    target: numOf(states, c.target),
    cs,
  };
}

/** What the charger is doing now. */
export function chargerNow(states: States, g: Yaml): ChargerNow {
  const w = wattsOf(states, g.power);
  const st = stateOf(states, g.status)?.state ?? "";
  const k = chargerKind(g, st);
  const charging = k === "charging" || w > 50;
  const connected =
    stateOf(states, g.connected)?.state === "on" ||
    k === "wait" ||
    k === "done" ||
    k === "charging";
  return { g, w, st, k, charging, connected };
}

/** A car by its number in `ev.cars`, or by its name (the first when no car has it). */
export function carAt(cars: readonly Yaml[], i: unknown): Yaml | undefined {
  return typeof i === "number" ? cars[i] : (cars.find((c) => c.name === i) ?? cars[0]);
}

/** A car of a window's part, by its number or its name, and its number. */
export function carOf(cars: readonly Yaml[], x: unknown): readonly [Yaml | undefined, number] {
  if (typeof x === "number" || /^\d+$/.test(String(x))) return [cars[Number(x)], Number(x)];
  return [cars.find((k) => k.name === x), cars.findIndex((k) => k.name === x)];
}

/**
 * The car the plan is for: the one chosen, else the one plugged in, else the one with the least
 * charge; -1 without cars.
 */
export function planCar(
  states: States,
  cars: readonly Yaml[],
  chosen: number | undefined,
  now: number,
): number {
  if (!cars.length) return -1;
  if (chosen !== undefined && Number.isInteger(chosen) && cars[chosen]) return chosen;
  const pl = cars.findIndex((x) => carNow(states, x, now).plug);
  if (pl >= 0) return pl;
  let best = 0;
  let least = NaN;
  for (const [i, c] of cars.entries()) {
    const b = carNow(states, c, now).bat;
    if (Number.isFinite(b) && !(least <= b)) {
      best = i;
      least = b;
    }
  }
  return best;
}

/** The battery's usable size: `capacity` (kWh or an entity), else `battery_kwh` at the % it is at. */
export function capacity(states: States, c: Yaml, n: CarNow): number {
  const v = typeof c.capacity === "string" ? numOf(states, c.capacity) : Number(c.capacity);
  const kwh = numOf(states, c.battery_kwh);
  return v > 0 ? v : Number.isFinite(kwh) && n.bat > 0 ? kwh / (n.bat / 100) : NaN;
}

/**
 * What Ready by charges a car to: the override when set, else `ready_percent`, else the car's own
 * limit; never above that limit.
 */
export function readyTarget(states: States, g: Yaml, n: CarNow): number {
  const ov = numOf(states, g.ready_override);
  const rp = numOf(states, g.ready_percent);
  const lim = n.target;
  const t = ov > 0 ? ov : rp > 0 ? rp : lim;
  return t > 0 ? (Number.isFinite(lim) ? Math.min(t, lim) : t) : NaN;
}

function numOr(v: unknown, fallback: number): number {
  return v ? Number(v) : fallback;
}

/**
 * What charging needs now, for the plan's car: to Ready by's target in Ready by (or the target
 * given), else to the car's own limit; from the car's battery, never from the charger's energy.
 */
export function plan(
  states: States,
  ev: Ev | null,
  chosen: number | undefined,
  target: number | undefined,
  now: number,
): Plan | null {
  const g = ev?.charger ?? {};
  const cars = ev?.cars ?? [];
  const c = cars[planCar(states, cars, chosen, now)];
  if (!c) return null;
  const n = carNow(states, c, now);
  const lim = n.target;
  const mode = stateOf(states, g.mode)?.state;
  const ready = yaml(g.modes).ready;
  const inReady = mode === (ready === undefined || ready === null ? "5" : scalar(ready));
  const aim =
    target !== undefined && Number.isFinite(target) && target > 0
      ? Number.isFinite(lim)
        ? Math.min(target, lim)
        : target
      : inReady
        ? readyTarget(states, g, n)
        : lim;
  const cap = capacity(states, c, n);
  const miss = numOf(states, c.missing_kwh);
  const need =
    Number.isFinite(miss) && Number.isFinite(lim) && aim >= lim
      ? miss
      : Number.isFinite(cap) && Number.isFinite(aim) && Number.isFinite(n.bat)
        ? Math.max(0, (cap * (aim - n.bat)) / 100)
        : NaN;
  const amp = numOf(states, g.current);
  const kw = Math.min(
    numOr(c.max_kw, 11),
    Number.isFinite(amp)
      ? (amp * numOr(g.phases, 3) * numOr(g.voltage, 230)) / 1000
      : numOr(g.max_kw, 11),
  );
  const att = minutesOf(stateOf(states, g.ready_time));
  let deadline: number | null = null;
  if (inReady && Number.isFinite(att)) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setMinutes(att);
    if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    deadline = d.getTime();
  }
  const room =
    Number.isFinite(cap) && Number.isFinite(lim) && aim < lim
      ? Math.max(0, (cap * (lim - Math.max(aim, n.bat))) / 100)
      : 0;
  return {
    car: c,
    cap,
    need,
    gross: need,
    kw,
    hours: Number.isFinite(need) && kw > 0 ? need / kw : NaN,
    deadline,
    mode,
    to: aim,
    bat: n.bat,
    lim,
    room,
  };
}

function none(v: string): boolean {
  return /^-?none-?$/i.test(v);
}

/** The charger's status light: idle grey, waiting yellow, charging blue, done green, error red. */
export function chargerLight(
  n: ChargerNow,
  states: States,
  fmt: (id: string | null) => string,
): Light {
  const st = n.st.toLowerCase().replace(/[\s_-]/g, "");
  const k = n.k;
  const err = stateOf(states, n.g.error)?.state;
  const hasErr = !!err && !none(err) && err !== "unavailable" && err !== "unknown";
  if (!n.st || st === "unavailable" || st === "unknown")
    return { n, k: "off", text: t("unavailable"), sub: "" };
  if (k === "error" || hasErr)
    return { n, k: "err", text: t("chargerError"), sub: hasErr ? fmt(nonEmpty(n.g.error)) : "" };
  if (n.charging)
    return {
      n,
      k: "chg",
      text: t("chargerCharging"),
      sub: Number.isFinite(n.w) ? (n.w / 1000).toFixed(1) + " kW" : "",
    };
  if (k === "wait") {
    // Only a plain wait is for the car; any other says what it waits for.
    const forCar = /^wait(ing)?(for)?(car)?$/.test(st);
    return { n, k: "wait", text: forCar ? t("chargerWaiting") : words(n.st), sub: "" };
  }
  if (k === "done")
    return { n, k: "done", text: t("chargerDone"), sub: fmt(nonEmpty(n.g.session_energy)) };
  return { n, k: "idle", text: k === "idle" ? t("chargerIdle") : words(n.st), sub: "" };
}

/** Whether a lock is open: a lock entity, or a binary sensor of class lock; null when not known. */
export function unlocked(states: States, id: string): boolean | null {
  const s = states[id];
  if (!s || s.state === "unknown" || s.state === "unavailable") return null;
  return id.startsWith("lock.") ? s.state !== "locked" : s.state === "on";
}

/** What a value reads by: the locale, the frontend's formatting, and the time now. */
export interface ValueContext {
  readonly states: States;
  readonly lang: Intl.LocalesArgument;
  /** The frontend formats states itself. */
  readonly formats: boolean;
  readonly fmt: (id: string) => string;
  readonly now: number;
}

function upper(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A value as a person reads it, by its kind (`lock`, `min`, `kwh`, ... or a map of states). */
export function valueText(id: string, kind: unknown, x: ValueContext): string | null {
  const s = x.states[id];
  if (!s) return null;
  const v = s.state;
  if (/^(unknown|unavailable)\b/.test(v) || v === "" || v === "null")
    return v === "unavailable" ? t("unavailable") : "–";
  if (none(v)) return t("none");
  const on = v === "on";
  const lang = x.lang;
  const n = parseFloat(v);
  switch (kind) {
    case "lock":
      return unlocked(x.states, id) ? t("unlocked") : t("locked");
    case "cable":
      return unlocked(x.states, id) ? t("cableUnlocked") : t("cableLocked");
    case "open":
      return on ? t("open") : t("closed");
    case "onoff":
      return on ? t("on") : t("off");
    case "yes":
      return on ? t("yes") : t("no");
    case "plug":
      return on ? t("connected") : t("notConnected");
    case "online":
      return on ? t("online") : t("offline");
    case "time": {
      const d = new Date(v);
      return isNaN(d.getTime())
        ? v
        : d.toLocaleString(lang, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          });
    }
    case "min": {
      const m = minutesLeft(s, x.now);
      return Number.isFinite(m) ? duration(m) || t("minutes", { m: 0 }) : v;
    }
    case "clock":
      return Number.isFinite(n)
        ? `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`
        : v;
    case "kwh":
      return Number.isFinite(n) ? (n / 1000).toFixed(1) + " kWh" : v;
    case "days":
      return Number.isFinite(n) ? t("inDays", { n: Math.round(n) }) : v;
    case "uptime":
      return Number.isFinite(n)
        ? n >= 48
          ? t("daysHours", { d: Math.floor(n / 24), h: Math.round(n % 24) })
          : t("hours", { h: Math.round(n) })
        : v;
    case "kw":
      return Number.isFinite(n) ? (wattsOf(x.states, id) / 1000).toFixed(2) + " kW" : v;
    case "pct":
      return Number.isFinite(n) ? String(Math.round(n)) + " %" : v;
    default: {
      if (isYaml(kind)) {
        const mapped = kind[v];
        return mapped === undefined || mapped === null ? v : scalar(mapped);
      }
      if (id.startsWith("device_tracker."))
        return v === "home" ? t("home") : v === "not_home" ? t("away") : v;
      if (id.startsWith("climate.")) {
        const temp = s.attributes.temperature;
        return (
          (v === "off" ? t("off") : upper(v)) +
          (typeof temp === "number" && Number.isFinite(temp) && v !== "off"
            ? ` · ${String(temp)} °`
            : "")
        );
      }
      const u = s.attributes.unit_of_measurement;
      if (Number.isFinite(n) && u && !x.formats)
        return (Math.round(n * 100) / 100).toLocaleString(lang) + " " + scalar(u);
      const f = x.fmt(id) || v;
      return /^[a-z][a-z_]*$/.test(f) ? words(f) : f;
    }
  }
}

/**
 * The groups of "More about", as the YAML's `more:` gives them: `{ title, rows }` or
 * `{ title, phases }`; anything else is left out with a warning.
 */
export function groups(more: unknown): Group[] {
  const out: Group[] = [];
  for (const x of more ? list(more) : []) {
    if (!isYaml(x)) {
      warn("ev.more: a group is { title, rows } or { title, phases }", x);
      continue;
    }
    const title = str(x.title) ?? "";
    if (x.phases) {
      const p = yaml(x.phases);
      out.push([
        title,
        {
          phases: {
            cols: list(p.cols),
            rows: list(p.rows).map((r) => {
              const row = yaml(r);
              return [str(row.label) ?? "", list(row.entities), row.kind] as const;
            }),
          },
        },
      ]);
      continue;
    }
    out.push([
      title,
      list(x.rows).map((r): GroupRow => {
        if (typeof r === "string") return [r, null, undefined];
        const row = yaml(r);
        return [str(row.entity), row.label, or(row.map, row.kind)];
      }),
    ]);
  }
  return out;
}

/**
 * The charging window: the window `ev.window` names (its cars' tabs known by their numbers as it is
 * read); else the charger's tab and one for each car.
 */
export function chargingWindow(
  ev: Ev,
  windows: Readonly<Record<string, WindowConfig>>,
): WindowConfig {
  const cars = ev.cars;
  const named = ev.window && Object.hasOwn(windows, ev.window) ? windows[ev.window] : undefined;
  if (named) return named;
  const g = ev.charger;
  return readWindow({
    title: ev.title ?? t("evTitle"),
    picture: ev.picture,
    tabs: [
      ...(g
        ? [
            {
              key: "charger",
              title: shown(g.name, t("evCharger")),
              badge: "charger",
              hero: { type: "charger" },
              blocks: [
                { type: "charger_session" },
                ...(ev.prices ? [{ type: "prices" }] : []),
                { type: "charge_mode" },
                { type: "charging_cost" },
                { type: "charger_settings" },
                { type: "charger_more" },
              ],
            },
          ]
        : []),
      ...cars.map((c, i) => ({
        key: String(i),
        car: i,
        title: shown(c.name, t("carCar")),
        badge: "car",
        blocks: [{ type: "car", car: i }],
      })),
    ],
  });
}

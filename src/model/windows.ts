/**
 * What the parts of a window put together in the YAML decide, without drawing: whether Home
 * Assistant's conditions hold, the colour of a temperature, how a value and a time are worded, how a
 * humidity or a CO2 level is judged, and the geometry and scales of the pictures.
 *
 * @packageDocumentation
 */

import type { HassEntity } from "../core/hass.ts";
import { or, isYaml, list, type Yaml } from "../core/values.ts";
import { TEMP_COLORS } from "../config/windows.ts";
import { t } from "../core/i18n.ts";

/** What a condition is checked against. */
export interface ConditionEnv {
  readonly states: Readonly<Record<string, HassEntity>>;
  /** The id of the user who is logged in. */
  readonly user: string | undefined;
  /** The time now, in milliseconds. */
  readonly now: number;
  /** Whether a media query matches the screen. */
  media(query: string): boolean;
  /** Whether a template condition holds, as Home Assistant last worked it out. */
  template(template: string): boolean;
  /** Called for a condition of a kind not supported. */
  unsupported(type: string, q: Yaml): void;
}

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function stateOf(env: ConditionEnv, id: unknown): HassEntity | undefined {
  return typeof id === "string" && id ? env.states[id] : undefined;
}

/** The value as text, as `String` makes it. */
const text = (v: unknown): string => String(v);

const strs = (v: unknown): string[] => list(v).map(String);

function stateHolds(q: Yaml, env: ConditionEnv, id: unknown): boolean {
  const s = stateOf(env, id);
  if (!s) return false;
  const want = q.state ?? (q.state_not == null && !q.condition ? "on" : null);
  if (want != null && !strs(want).includes(s.state)) return false;
  return !(q.state_not != null && strs(q.state_not).includes(s.state));
}

function numericHolds(q: Yaml, env: ConditionEnv, id: unknown): boolean {
  const v = parseFloat(String(stateOf(env, id)?.state));
  if (!Number.isFinite(v)) return false;
  // a limit may be another entity, as in Home Assistant
  const lim = (x: unknown): number =>
    typeof x === "string" && ENTITY_ID.test(x)
      ? parseFloat(String(stateOf(env, x)?.state))
      : Number(x);
  if (q.above != null && !(v > lim(q.above))) return false;
  return !(q.below != null && !(v < lim(q.below)));
}

function locationHolds(q: Yaml, env: ConditionEnv): boolean {
  const me = Object.values(env.states).find(
    (x) => x.entity_id.startsWith("person.") && x.attributes.user_id === env.user,
  );
  if (!me) return false;
  const z = me.state.toLowerCase();
  const name = env.states[`zone.${me.state}`]?.attributes.friendly_name;
  const zn = text(or(name, "")).toLowerCase();
  return list(q.locations).some((l) => {
    const x = String(l).toLowerCase();
    return x === z || (zn !== "" && x === zn);
  });
}

function timeHolds(q: Yaml, env: ConditionEnv): boolean {
  const d = new Date(env.now);
  const mins = d.getHours() * 60 + d.getMinutes();
  const tm = (t: unknown): number => {
    const [hh = NaN, mm] = String(t).split(":").map(Number);
    return hh * 60 + (Number.isNaN(mm) || !mm ? 0 : mm);
  };
  if (q.weekdays && !list(q.weekdays).includes(WEEKDAYS[d.getDay()])) return false;
  const a = q.after != null ? tm(q.after) : null;
  const b = q.before != null ? tm(q.before) : null;
  if (a != null && b != null) return a <= b ? mins >= a && mins < b : mins >= a || mins < b;
  return (a == null || mins >= a) && (b == null || mins < b);
}

function zoneHolds(q: Yaml, env: ConditionEnv): boolean {
  // every entity in the zone: the home zone is 'home', another zone its name
  const z = q.zone;
  const zs = z === "zone.home" ? "home" : stateOf(env, z)?.attributes.friendly_name;
  if (!zs) return false;
  return list(q.entity_id ?? q.entity).every(
    (e) => String(stateOf(env, e)?.state).toLowerCase() === text(zs).toLowerCase(),
  );
}

/** An offset such as "-01:00" or "00:30:15" in milliseconds; 0 when there is none. */
export function offsetMs(o: unknown): number {
  if (!o) return 0;
  const m = /^(-)?(\d+):(\d+)(?::(\d+))?$/.exec(text(o));
  if (!m) return 0;
  return (m[1] ? -1 : 1) * ((Number(m[2]) * 60 + Number(m[3])) * 60 + Number(m[4] ?? 0)) * 1000;
}

function sunHolds(q: Yaml, env: ConditionEnv): boolean {
  const sun = env.states["sun.sun"]?.attributes;
  if (!sun) return false;
  const today = (k: unknown): number => {
    const t = Date.parse(String(sun[k === "sunrise" ? "next_rising" : "next_setting"]));
    if (!Number.isFinite(t)) return NaN;
    // already past today: tomorrow's, a day back (within minutes)
    return new Date(t).toDateString() === new Date(env.now).toDateString() ? t : t - 864e5;
  };
  if (q.after && !(env.now >= today(q.after) + offsetMs(q.after_offset))) return false;
  return !(q.before && !(env.now < today(q.before) + offsetMs(q.before_offset)));
}

/** Whether one condition holds, as Home Assistant's dashboards write it. */
export function holdsOne(q: unknown, env: ConditionEnv): boolean {
  if (!isYaml(q)) return false;
  const type = q.condition
    ? text(q.condition)
    : q.above != null || q.below != null
      ? "numeric_state"
      : "state";
  const id = q.entity ?? q.entity_id;
  switch (type) {
    case "and":
      return list(q.conditions).every((x) => holdsOne(x, env));
    case "or":
      return list(q.conditions).some((x) => holdsOne(x, env));
    case "not":
      return !list(q.conditions).some((x) => holdsOne(x, env));
    case "state":
      return stateHolds(q, env, id);
    case "numeric_state":
      return numericHolds(q, env, id);
    case "screen":
      return !!q.media_query && env.media(text(q.media_query));
    case "user":
      return list(q.users).includes(env.user);
    case "location":
      return locationHolds(q, env);
    case "time":
      return timeHolds(q, env);
    case "zone":
      return zoneHolds(q, env);
    case "sun":
      return sunHolds(q, env);
    case "template": {
      const tpl = q.value_template;
      return tpl ? env.template(text(tpl)) : false;
    }
    default:
      env.unsupported(type, q);
      return false;
  }
}

/**
 * Whether conditions hold: a list holds when every one does; none given is the default.
 * Without `condition:` a condition with above or below is a numeric state, else a state, which
 * defaults to on.
 */
export function holds(q: unknown, dflt: boolean, env: ConditionEnv): boolean {
  return q == null ? dflt : list(q).every((x) => holdsOne(x, env));
}

const NO_STATE = ["unavailable", "unknown", ""];

/** Whether one condition holds; null where that cannot be known, as what it asks of cannot be read. */
function knownOne(q: unknown, env: ConditionEnv): boolean | null {
  if (!isYaml(q)) return false;
  const of = list(q.conditions).map((x) => () => knownOne(x, env));
  switch (q.condition) {
    case "and":
      return every(of);
    case "or":
      return not(every(of.map((f) => () => not(f()))));
    case "not":
      return every(of.map((f) => () => not(f())));
  }
  // a condition that names such a state asks for just that
  const named = [...strs(q.state), ...strs(q.state_not)].some((s) => NO_STATE.includes(s));
  const limits = [q.above, q.below].filter((x) => ENTITY_ID.test(String(x)));
  const read = [...list(q.entity ?? q.entity_id), ...limits].every(
    (id) => !NO_STATE.includes(stateOf(env, id)?.state ?? ""),
  );
  return read || named ? holdsOne(q, env) : null;
}

const not = (v: boolean | null): boolean | null => (v === null ? null : !v);

function every(of: readonly (() => boolean | null)[]): boolean | null {
  const all = of.map((f) => f());
  return all.includes(false) ? false : all.includes(null) ? null : true;
}

/**
 * Whether conditions hold, as `holds`; null where that hangs on an entity that cannot be read,
 * unless the condition asks for just that. None given do not hold.
 */
export function holdsKnown(q: unknown, env: ConditionEnv): boolean | null {
  return q == null ? false : every(list(q).map((x) => () => knownOne(x, env)));
}

/** Whether a template's result counts as true, as Home Assistant renders it. */
export function truthy(v: unknown): boolean {
  return (
    v === true || /^(true|on|yes|1)$/i.test(String(v).trim()) || (typeof v === "number" && v !== 0)
  );
}

// ---------- a temperature as a colour ----------

function oklab(h: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((k) => {
    const c = parseInt(h.slice(k, k + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [l = 0, m = 0, s = 0] = [
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  ].map(Math.cbrt);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function srgb([L, a, b]: readonly [number, number, number]): string {
  const [l = 0, m = 0, s = 0] = [
    L + 0.3963377774 * a + 0.2158037573 * b,
    L - 0.1055613458 * a - 0.0638541728 * b,
    L - 0.0894841775 * a - 1.291485548 * b,
  ].map((v) => v ** 3);
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return (
    "#" +
    lin
      .map((c) => {
        const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, v)) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

/**
 * A temperature as a colour: cold blue, mild grey, warm amber, hot red, or along the scale the
 * YAML gives (`[[°C, colour], ...]`).
 */
export function tempColor(t: number, scale?: unknown): string {
  const given =
    Array.isArray(scale) && scale.length > 1 ? (scale as readonly unknown[]) : TEMP_COLORS;
  const sc = given.map((p): [number, string] => {
    const [a, col] = list(p);
    return [Number(a), String(col)];
  });
  if (!Number.isFinite(t)) return "#7f8fa3";
  type Stop = [number, string];
  const lowest = (m: Stop, p: Stop): Stop => (p[0] < m[0] ? p : m);
  const highest = (m: Stop, p: Stop): Stop => (p[0] >= m[0] ? p : m);
  const first = sc.reduce(lowest);
  const last = sc.reduce(highest);
  if (t <= first[0]) return first[1];
  if (t >= last[0]) return last[1];
  const [a0, c0] = sc.filter(([a]) => a < t).reduce(highest);
  const [a1, c1] = sc.filter(([a]) => a >= t).reduce(lowest);
  const f = (t - a0) / (a1 - a0);
  // mixed in OKLab, as CSS mixes by default: a mix in sRGB goes muddy between a grey and a colour
  const A = oklab(c0);
  const B = oklab(c1);
  return srgb([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]);
}

// ---------- words ----------

/** A state readable as a word: "rinse_hold" is "Rinse hold". */
export function readable(v: string): string {
  return v.replace(/_/g, " ").replace(/^./, (y) => y.toUpperCase());
}

/** A choice as Home Assistant words it, else readable; a whole number as it is. */
export function optionText(v: string, formatted: string | undefined): string {
  if (formatted && formatted !== v) return formatted;
  return /^\d+$/.test(v) ? v : readable(v);
}

/**
 * A value split into its number and unit for a tile ("135,750 L" is "135,750" and "L"). A
 * precision from the YAML wins over the entity's own in Home Assistant.
 */
export function splitValue(
  s: HassEntity | undefined,
  p: unknown,
  nf: (v: number, dg: number) => string,
  formatted: () => string,
): [string, string] {
  if (!s) return ["–", ""];
  const unit = s.attributes.unit_of_measurement;
  const u = unit ? text(unit) : "";
  const n = parseFloat(s.state);
  if (p != null && Number.isFinite(n) && /^-?[\d.]+$/.test(s.state)) return [nf(n, Number(p)), u];
  const t = formatted();
  return u && t.endsWith(u) ? [t.slice(0, -u.length).trim(), u] : [t, ""];
}

/** How many days of the calendar a time is ahead: 1 is tomorrow, -1 yesterday. */
function daysAhead(at: Date, now: number): number {
  const day = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((day(at) - day(new Date(now))) / 864e5);
}

/**
 * A time as how long ago it was ("29 h ago"), or its date. One ahead is its hour today, "tomorrow
 * 09:00", or its date.
 */
export function agoText(
  iso: unknown,
  now: number,
  lang: Intl.LocalesArgument,
  hour12?: boolean,
): string {
  const at = new Date(Date.parse(String(iso)));
  const m = (now - at.getTime()) / 60000;
  if (!Number.isFinite(m)) return "–";
  if (m < 0) {
    const days = daysAhead(at, now);
    if (days > 1) return dateText(at, now, lang);
    // "11:00 PM" never stands on two lines
    const time = at
      .toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12 })
      .replace(/\s/gu, "\u00a0");
    return days ? t("tomorrowAt", { time }) : time;
  }
  if (m < 60) return t("minutesAgo", { n: Math.max(1, Math.round(m)) });
  if (m < 36 * 60) return t("hoursAgo", { n: Math.round(m / 60) });
  return dateText(at, now, lang);
}

/** A date, with its year where that is not this one. */
function dateText(at: Date, now: number, lang: Intl.LocalesArgument): string {
  const other = at.getFullYear() !== new Date(now).getFullYear();
  return at.toLocaleDateString(lang, {
    day: "numeric",
    month: "short",
    ...(other && { year: "numeric" }),
  });
}

/**
 * A time by its day and hour: "today 04:43", "yesterday 04:42", "Dec 30 04:42"; one in another year
 * and more than a week away by its date alone: "Aug 6, 2025".
 */
export function dayText(
  iso: unknown,
  now: number,
  lang: Intl.LocalesArgument,
  hour12?: boolean,
): string {
  const at = new Date(Date.parse(String(iso)));
  if (!Number.isFinite(at.getTime())) return "–";
  const days = daysAhead(at, now);
  const time = at.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12 });
  if (Math.abs(days) > 7 && at.getFullYear() !== new Date(now).getFullYear())
    return dateText(at, now, lang);
  return days === 0
    ? t("todayAt", { time })
    : days === -1
      ? t("yesterdayAt", { time })
      : `${at.toLocaleDateString(lang, { day: "numeric", month: "short" })} ${time}`;
}

/** The marks of a timeline: round hours of the day, or midnights where it is longer than two days. */
export function dayTicks(t0: number, t1: number): number[] {
  const hours = (t1 - t0) / 3600e3;
  const step = hours <= 24 ? 6 : hours <= 48 ? 12 : 24 * Math.ceil(hours / 168);
  const d = new Date(t0);
  d.setHours(0, 0, 0, 0);
  const out: number[] = [];
  while (d.getTime() < t1) {
    if (d.getTime() >= t0) out.push(d.getTime());
    d.setHours(d.getHours() + step);
  }
  return out;
}

/** How long someone has been seen, or not ("less than a minute", "2 h 5 min", "3 days"). */
export function presenceDuration(ms: number): string {
  const m = Math.floor(ms / 60000);
  if (m < 1) return t("lessThanMinute");
  if (m < 60) return t("minutes", { m });
  if (m < 48 * 60)
    return m % 60
      ? t("hoursMinutes", { h: Math.floor(m / 60), m: m % 60 })
      : t("hours", { h: Math.floor(m / 60) });
  return t("days", { n: Math.floor(m / 1440) });
}

/** A machine's time left as on its door: "1:05" over an hour, else minutes. */
export function machineTimeLeft(left: number): string {
  return left >= 60
    ? `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, "0")}`
    : t("minutes", { m: Math.max(0, left) });
}

/** How long a state held, short: seconds, minutes or hours. */
export function spanText(ms: number, nf: (v: number, dg: number) => string): string {
  if (ms < 60e3) return t("seconds", { s: Math.max(1, Math.round(ms / 1e3)) });
  if (ms < 3600e3) return t("minutes", { m: Math.round(ms / 60e3) });
  return t("hours", { h: nf(ms / 3600e3, 1) });
}

// ---------- the status line ----------

/** The status line's colour for a level. */
const LEVELS: Readonly<Record<string, string>> = {
  critical: "bad",
  warning: "att",
  ok: "ok",
  info: "",
};

/** The status line: the rule that holds, its words, and the class for its level. */
export interface Status {
  readonly rule: Yaml | null;
  readonly text: string;
  readonly cls: string;
}

/**
 * The status line from its rules: the first rule that holds, else the default; rules with
 * `append: true` add their words to it ("Running · winter mode").
 */
export function statusOf(
  rules: unknown,
  hit: (r: Yaml) => boolean,
  line: (r: Yaml) => string,
): Status {
  const all = list(rules).filter(isYaml);
  const dflt = all.find((r) => r.default != null) ?? null;
  const rs = all.filter((r) => !!r.entity || !!r.conditions);
  const rule = rs.find((x) => !x.append && hit(x)) ?? null;
  const adds = rs
    .filter((x) => x.append && hit(x))
    .map(line)
    .filter(Boolean);
  const words = [rule ? line(rule) : dflt ? text(dflt.default) : "", ...adds]
    .filter(Boolean)
    .join(" · ");
  const level = rule ? or(rule.level, "warning") : or(dflt?.level, "ok");
  return { rule, text: words, cls: "pnst " + (LEVELS[text(level)] ?? "") };
}

// ---------- readings ----------

/** Humidity judged against the comfortable range: its word and its colour class. */
export function humidityLevel(hum: number, lo: number, hi: number): [string, string] | null {
  if (!Number.isFinite(hum)) return null;
  if (hum < lo - 10) return [t("veryDry"), "r"];
  if (hum < lo) return [t("dry"), "y"];
  if (hum <= hi) return [t("comfortable"), "g"];
  if (hum <= hi + 10) return [t("humid"), "y"];
  return [t("veryHumid"), "r"];
}

/** CO2 judged against its limits: its word and its colour class. */
export function co2Level(v: number, high: number, veryHigh: number): [string, string] | null {
  if (!Number.isFinite(v)) return null;
  if (v >= veryHigh) return [t("veryHigh"), "r"];
  if (v >= high) return [t("high"), "y"];
  if (v >= high - 200) return [t("fair"), ""];
  return [t("good"), "g"];
}

/** The dew point by Magnus' formula, from the temperature and the relative humidity. */
export function dewPoint(t: number, rh: number): number {
  const g = Math.log(rh / 100) + (17.62 * t) / (243.12 + t);
  return (243.12 * g) / (17.62 - g);
}

/** How many of five bars a signal shows: one when heard at all, none when unknown. */
export function signalBars(v: number, lo: number, hi: number): number {
  return Number.isFinite(v)
    ? 1 + Math.max(0, Math.min(4, Math.round(((v - lo) / (hi - lo || 1)) * 4)))
    : 0;
}

/** A value a step up or down, on the step's grid, within its limits. */
export function stepValue(v: number, step: number, dir: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round((v + step * dir) / step) * step));
}

/** The levels an entity offers: a select's options, a number's steps, a climate's fan modes. */
export function levelOptions(dom: string, a: Yaml, manual: string | null): string[] {
  if (dom.includes("select"))
    return list(a.options)
      .map(String)
      .filter((o) => manual == null || o !== manual);
  if (dom === "climate") return list(a.fan_modes).map(String);
  const min = Number(a.min);
  const max = Number(a.max);
  if (dom.includes("number") && Number.isFinite(min) && Number.isFinite(max)) {
    const o: string[] = [];
    const stp = Number(a.step) || 1;
    for (let v = min; v <= max + 1e-9 && o.length < 12; v += stp) o.push(String(+v.toFixed(3)));
    return o;
  }
  return [];
}

// ---------- the airflow picture ----------

/** A band with an arrowhead from x0 to x1 at y: its tail round, its head pointed. */
export function band(x0: number, x1: number, y: number, w = 6, hw = 11, hl = 20): string {
  const d = Math.sign(x1 - x0);
  const h = x1 - d * hl;
  return `M${String(x0)} ${String(y - w)} H${String(h)} V${String(y - hw)} L${String(x1)} ${String(y)} L${String(h)} ${String(y + hw)} V${String(y + w)} H${String(x0)} A${String(w)} ${String(w)} 0 0 ${d > 0 ? "1" : "0"} ${String(x0)} ${String(y - w)} Z`;
}

/** An arrow through a wall with a head at each end, from the outside end to the inside end. */
export function bothWays(xo: number, xi: number, y: number): string {
  const k = xi > xo ? 18 : -18;
  const s = (n: number): string => String(n);
  return `M${s(xo + k)} ${s(y - 6)} H${s(xi - k)} V${s(y - 11)} L${s(xi)} ${s(y)} L${s(xi - k)} ${s(y + 11)} V${s(y + 6)} H${s(xo + k)} V${s(y + 11)} L${s(xo)} ${s(y)} L${s(xo + k)} ${s(y - 11)} Z`;
}

/** The icon for a line under a mode: the time left, or the time run. */
export type ClockIcon = "time_left" | "time_run";

/** What a mode says of its time, and how much of the ring is still to go. */
export interface ModeClock {
  readonly row: readonly [ClockIcon, string, string] | null;
  readonly togo: number | null;
}

/** The inputs of a mode's clock, in minutes; NaN for what is not known. */
export interface ModeTimes {
  /** How long it has run. */
  readonly ran: number;
  /** How long it runs in all, or the longest it may. */
  readonly total: number;
  /** Whether the total is only the longest it may run. */
  readonly isMax: boolean;
  readonly left: number;
  /** Whether it waits for a value to come back past its limit. */
  readonly waits: boolean;
  /** Whether the device says the time left itself. */
  readonly remaining: boolean;
}

/** How long a mode has run, of how long, or how long is left; and the ring's part still to go. */
export function modeClock(o: ModeTimes): ModeClock {
  const { total, left, waits } = o;
  const ran = Number.isFinite(total) && Number.isFinite(left) ? total - left : o.ran;
  const frac =
    Number.isFinite(total) && total > 0 && Number.isFinite(ran) && !waits
      ? Math.max(0, Math.min(1, ran / total))
      : null;
  const togo = frac != null ? 1 - frac : waits && Number.isFinite(total) ? 1 : null;
  const n = (x: number): string => String(Math.max(0, Math.round(x)));
  const unit = (x: number): string =>
    x >= 120 ? t("hours", { h: Math.round(x / 60) }) : t("minutes", { m: n(x) });
  let row: [ClockIcon, string, string] | null = null;
  if (o.remaining && Number.isFinite(left))
    row = ["time_left", t("timeLeft", { time: unit(left) }), ""];
  else if (frac != null && o.isMax)
    row = ["time_run", unit(ran), t("atMost", { time: total >= 120 ? unit(total) : n(total) })];
  else if (frac != null)
    row = [
      "time_run",
      total >= 120
        ? `${unit(ran)} / ${unit(total)}`
        : t("minutes", { m: `${n(ran)} / ${n(total)}` }),
      "",
    ];
  else if (waits)
    row = [
      "time_run",
      Number.isFinite(o.ran) ? unit(o.ran) : "",
      Number.isFinite(total) ? `+${unit(total)}` : "",
    ];
  else if (Number.isFinite(left)) row = ["time_left", t("timeLeft", { time: unit(left) }), ""];
  else if (Number.isFinite(o.ran)) row = ["time_run", unit(o.ran), ""];
  return { row, togo };
}

// ---------- the thermostat's dial ----------

const A0 = 135;
const SW = 270;
const R = 86;

/** The dial's start angle and sweep, in degrees. */
export const DIAL = { start: A0, sweep: SW } as const;

/** A point on the dial at an angle. */
export function dialPoint(a: number): [number, number] {
  return [100 + R * Math.cos((a * Math.PI) / 180), 100 + R * Math.sin((a * Math.PI) / 180)];
}

/** The dial's arc from one angle to another; nothing for none. */
export function dialArc(a: number, b: number): string {
  if (b - a < 0.01) return "";
  const [x0, y0] = dialPoint(a);
  const [x1, y1] = dialPoint(b);
  return `M${x0.toFixed(2)},${y0.toFixed(2)}A${String(R)},${String(R)} 0 ${b - a > 180 ? "1" : "0"} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

// ---------- history charts ----------

/** A value at a time. */
export interface Sample {
  readonly t: number;
  readonly v: number;
}

/** Where the time labels go: their step and their times, some 64 px apart. */
export function timeTicks(
  t0: number,
  t1: number,
  width: number,
): { step: number; ticks: number[] } {
  const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 1440, 2880, 10080].map(
    (m) => m * 60e3,
  );
  const step = STEPS.find((m) => ((t1 - t0) / m) * 64 <= width) ?? 10080 * 60e3;
  const ticks: number[] = [];
  if (step >= 864e5) {
    const d = new Date(t0);
    d.setHours(24, 0, 0, 0);
    for (let t = d.getTime(); t < t1;) {
      ticks.push(t);
      const n = new Date(t);
      n.setDate(n.getDate() + step / 864e5);
      t = n.getTime();
    }
  } else for (let t = Math.ceil(t0 / step) * step; t < t1; t += step) ticks.push(t);
  return { step, ticks };
}

/** The step between a chart's value lines: some three of them, on a round number. */
export function valueStep(mn: number, mx: number): number {
  const raw = (mx - mn) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? 10 * mag;
}

/** The decimals a step needs for every line on it to be written as it is: 2.5 one, 0.25 two. */
export function stepDecimals(step: number): number {
  let d = 0;
  while (d < 6 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++;
  return d;
}

/** The clock on the wall in a time zone, as the milliseconds it would be in UTC. */
function wall(t: number, zone: string | undefined): number {
  // Swedish writes a time as ISO 8601 does
  const s = new Date(t).toLocaleString("sv-SE", { timeZone: zone });
  return Date.parse(`${s.replace(" ", "T")}Z`);
}

/**
 * When the day a time is in begins in a time zone, or one some days later; without a zone, in the
 * browser's own.
 */
export function dayStart(t: number, zone: string | undefined, later = 0): number {
  const midnight = (Math.floor(wall(t, zone) / 864e5) + later) * 864e5;
  const ahead = (x: number): number => wall(x, zone) - Math.floor(x / 1000) * 1000;
  // the clock may have been changed between the two
  return midnight - ahead(midnight - ahead(t));
}

/** A chart's range of values, at least 2 wide, with a little room above and below. */
export function valueRange(vs: readonly number[]): [number, number] {
  let mn = Math.min(...vs);
  let mx = Math.max(...vs);
  if (mx - mn < 2) {
    const m = (mx + mn) / 2;
    mn = m - 1;
    mx = m + 1;
  }
  const pad = (mx - mn) * 0.08;
  return [mn - pad, mx + pad];
}

/** A slot's mean and range of values, weighted by how long each held. */
export interface Bucket {
  s: number;
  w: number;
  lo: number;
  hi: number;
}

/**
 * Values held over time put in slots of `per` milliseconds: each slot's mean, weighted by how long
 * each value held in it, and its range.
 */
export function buckets(
  a: readonly Sample[],
  t0: number,
  t1: number,
  per: number,
): Map<number, Bucket> {
  const bk = new Map<number, Bucket>();
  a.forEach((p, n) => {
    const z = a[n + 1]?.t ?? t1;
    const k = Math.floor((p.t - t0) / per);
    for (let q = k; q <= Math.floor((Math.min(z, t1) - 1 - t0) / per); q++) {
      const e = bk.get(q) ?? { s: 0, w: 0, lo: Infinity, hi: -Infinity };
      const w = Math.min(z, t0 + (q + 1) * per) - Math.max(p.t, t0 + q * per);
      if (w <= 0) continue;
      e.s += p.v * w;
      e.w += w;
      e.lo = Math.min(e.lo, p.v);
      e.hi = Math.max(e.hi, p.v);
      bk.set(q, e);
    }
  });
  return bk;
}

/** The spans of time a state held, from its history, within the chart's time. */
export function shadeSpans(
  a: readonly { readonly t: number; readonly v: unknown }[],
  ok: (v: unknown) => boolean,
  t0: number,
  t1: number,
): [number, number][] {
  const out: [number, number][] = [];
  a.forEach((p, i) => {
    const end = a[i + 1]?.t ?? t1;
    if (ok(p.v) && end > t0) out.push([Math.max(p.t, t0), end]);
  });
  return out;
}

/** The words for a span of hours: "6 h", or "2 d" for whole days over one. */
export function periodName(h: number): string {
  return h > 24 && h % 24 === 0 ? t("days2", { n: h / 24 }) : t("hours", { h });
}

/** The title for a span of hours: "Last hour", "Last 24 hours", "Last 7 days". */
export function periodTitle(h: number): string {
  if (h === 1) return t("lastHour");
  return h % 24 === 0 && h > 24 ? t("lastDays", { n: h / 24 }) : t("lastHours", { n: h });
}

/** A span of hours in a sentence: "the last hour", "the last 24 hours", "the last 7 days". */
export function periodPhrase(h: number): string {
  if (h === 1) return t("theLastHour");
  return h % 24 === 0 && h > 24 ? t("theLastDays", { n: h / 24 }) : t("theLastHours", { n: h });
}

/** How many minutes one of a duration's unit is: an hour 60, a second 1/60, else 1. */
export function minutesPer(unit: unknown): number {
  return unit === "h" ? 60 : unit === "s" ? 1 / 60 : 1;
}

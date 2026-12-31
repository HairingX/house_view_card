/**
 * What a car's pane in the charging window decides: its tabs, its controls and settings, its
 * numbers, its doors, the words it says, and the commands on their way to the car.
 *
 * @packageDocumentation
 */

import { attr, attrStr, isLive, type HassEntity } from "../core/hass.ts";
import { list, nonEmpty, or, str, yaml, type Yaml } from "../core/values.ts";
import type { IconName } from "../config/icons.ts";
import { t, type TextKey } from "../core/i18n.ts";

/** A language for numbers and times, as `toLocaleString` takes it. */
export type Locale = string | string[];

/** A number in the user's language with `d` decimals, or a dash when it is none. */
export function nf(v: number, L: Locale, d = 0): string {
  return Number.isFinite(v)
    ? v.toLocaleString(L, { maximumFractionDigits: d, minimumFractionDigits: d })
    : "–";
}

/** A moment as hours and minutes in the user's language. */
export function clock(t: number | string, L: Locale): string {
  return new Date(t).toLocaleTimeString(L, { hour: "2-digit", minute: "2-digit" });
}

/** How long ago a moment was, as a person says it. */
export function ago(at: number, now: number, L: Locale): string {
  const m = (now - at) / 60000;
  if (m < 1.5) return t("justNow");
  if (m < 60) return t("minutesAgo", { n: Math.round(m) });
  if (m < 24 * 60) return t("hoursAgo", { n: Math.round(m / 60) });
  return new Date(at).toLocaleDateString(L, { day: "numeric", month: "short" });
}

/** A span of milliseconds as minutes and seconds. */
export function mmss(ms: number): string {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(t / 60))}:${String(t % 60).padStart(2, "0")}`;
}

/** The tabs of a car's pane. */
export type CarTab = "charging" | "climate" | "doors" | "car";

/** Every tab, by its key, with its name's text: the order they come in when the YAML names none. */
export const CAR_TAB_NAMES: Readonly<Record<CarTab, TextKey>> = {
  charging: "carCharging",
  climate: "carClimate",
  doors: "carDoors",
  car: "carCar",
};

const TAB_KEYS: readonly CarTab[] = ["charging", "climate", "doors", "car"];

function isTab(t: string): t is CarTab {
  return Object.hasOwn(CAR_TAB_NAMES, t);
}

/** A value from Home Assistant or the YAML as text; what is no scalar reads as empty. */
function scalar(v: unknown): string {
  return typeof v === "string"
    ? v
    : typeof v === "number" || typeof v === "boolean"
      ? String(v)
      : "";
}

/** The value as a list when it is one, else an empty one. */
function items(v: unknown): readonly unknown[] {
  return Array.isArray(v) ? (v as readonly unknown[]) : [];
}

/** The tabs in their order: those `tabs:` names first, then the rest. */
export function carTabs(tabs: unknown): [CarTab, string][] {
  const first = list(tabs).map((x) => String(x));
  const keys = [...new Set([...first.filter(isTab), ...TAB_KEYS])];
  return keys.map((k) => [k, t(CAR_TAB_NAMES[k])]);
}

/** What a control's kind looks like: its icon on, its icon off, its word's text and its tab. */
export const CONTROL_LOOKS: Readonly<
  Record<string, readonly [IconName, IconName, TextKey, CarTab] | undefined>
> = {
  climate: ["car_climate", "car_climate_off", "carClimate", "climate"],
  defrost: ["car_defrost", "car_defrost_off", "carDefrost", "climate"],
  charging: ["car_charge_stop", "car_charge_start", "carCharging", "charging"],
};

/** A big switch on the car that acts at once. */
export interface CarControl {
  /** The entity, known to Home Assistant. */
  readonly id: string;
  /** charging, climate, defrost or empty. */
  readonly kind: string;
  readonly tab: string;
  readonly label: string | undefined;
  readonly icon: string | undefined;
  readonly icon_off: string | undefined;
}

/** A row as the YAML gives it: an entity, or a mapping with one. */
function entry(x: unknown): Yaml {
  return typeof x === "string" ? { entity: x } : yaml(x);
}

/**
 * The car's controls whose entities Home Assistant has. A climate entity is a climate control;
 * `kind: defrost` heats the windows. Controls that share an entity take the last one's kind.
 */
export function carControls(raw: unknown, pid: (id: unknown) => string | null): CarControl[] {
  const all = items(raw)
    .map(entry)
    .flatMap((x) => {
      const id = pid(x.entity);
      return id ? [{ x, id }] : [];
    });
  const own = all.map(({ x, id }) => {
    const kind = str(x.kind);
    return {
      id,
      kind: or(kind, id.startsWith("climate.") ? "climate" : ""),
    };
  });
  return all.map(({ x, id }) => {
    const kind = own.reduce((k, o) => (o.id === id ? o.kind : k), "");
    return {
      id,
      kind,
      tab: or(str(x.tab), CONTROL_LOOKS[kind]?.[3] ?? "car"),
      label: str(x.label),
      icon: str(x.icon),
      icon_off: str(x.icon_off),
    };
  });
}

/** A round switch among the car's settings. */
export interface CarSetting {
  readonly id: string;
  readonly label: string | undefined;
  readonly icon: string | undefined;
}

/** A small group of settings, under its title, on its tab. */
export interface SettingGroup {
  readonly title: string;
  readonly tab: string;
  readonly rows: readonly CarSetting[];
}

/** The car's settings: groups of switches Home Assistant has; a climate entity is no setting. */
export function carSettings(raw: unknown, pid: (id: unknown) => string | null): SettingGroup[] {
  return items(raw)
    .map((g0) => {
      const g = yaml(g0);
      const rows = items(g.rows)
        .map(entry)
        .flatMap((r) => {
          const id = pid(r.entity);
          return id && !id.startsWith("climate.")
            ? [{ id, label: str(r.label), icon: str(r.icon) }]
            : [];
        });
      return { title: str(g.title) ?? "", tab: or(str(g.tab), "car"), rows };
    })
    .filter((g) => g.rows.length);
}

/** An entity's name without the car's name in it. */
export function bareName(name: string, carName: string): string {
  return name.replace(new RegExp(carName || "^$", "i"), "").trim();
}

/** What an open part is called in a sentence: its name without the car's, nor "open". */
export function openWord(name: string, carName: string): string {
  return name
    .replace(new RegExp(carName || "^$", "i"), "")
    .replace(/\s*open$/i, "")
    .trim()
    .toLowerCase();
}

/** How the car reports its commands (`operation:`). */
export interface CarOperation {
  /** The entity with the car's last operation. */
  readonly entity: string | undefined;
  readonly busy: readonly string[];
  readonly done: readonly string[];
  readonly failed: readonly string[];
  /** Seconds the integration ignores a second command to the same control. */
  readonly throttle: number;
  /** A control is busy while it is unavailable and the car is not. */
  readonly whileUnavailable: boolean;
  /** The operations each control's entity sends, by its entity. */
  readonly byEntity: Readonly<Record<string, readonly string[]>>;
}

function words(v: unknown, d: string | readonly string[]): string[] {
  return list(v ?? d).map((x) => String(x));
}

/** The car's `operation:`, an entity or a mapping, or null when it has none. */
export function carOperation(raw: unknown): CarOperation | null {
  if (!raw) return null;
  const op = typeof raw === "string" ? { entity: raw } : yaml(raw);
  return {
    entity: str(op.entity),
    busy: words(op.busy, "in_progress"),
    done: words(op.done, ["completed_success", "completed_warning"]),
    failed: words(op.failed, "error"),
    throttle: Number(op.throttle) || 0,
    whileUnavailable: !!op.while_unavailable,
    byEntity: Object.fromEntries(
      Object.entries(yaml(op.entities)).map(([e, l]) => [e, words(l, [])]),
    ),
  };
}

/** One operation the car reports. */
export interface OpEntry {
  readonly request_id: unknown;
  readonly operation: unknown;
  /** Its status, in lower case. */
  readonly status: string;
  readonly error_code: unknown;
}

/** The car's last operation and the ones before it, each by its request, newest first. */
export function opEntries(s: HassEntity): OpEntry[] {
  const a = s.attributes;
  const seen = new Set<unknown>();
  return [
    {
      request_id: a.request_id,
      operation: a.operation,
      status: a.status ?? s.state,
      error_code: a.error_code,
    },
    ...list(a.history).map(yaml),
  ]
    .map((e) => ({
      request_id: e.request_id,
      operation: e.operation,
      status: scalar(e.status).toLowerCase(),
      error_code: e.error_code,
    }))
    .filter((e) => {
      if (!e.request_id || seen.has(e.request_id)) return false;
      seen.add(e.request_id);
      return true;
    });
}

/** A command on its way. */
export interface OpPending {
  readonly key: string;
  /** When it was sent. */
  readonly t: number;
  /** Whether what it sets has become what was asked. */
  readonly want: (() => boolean) | undefined;
}

/** What a control says for a while: done, failed, or wait. */
export interface OpFlash {
  readonly key: string | null;
  readonly res: "ok" | "bad" | "wait";
  readonly err?: string;
  /** Seconds to wait, for `wait`. */
  readonly left?: number;
  readonly until: number;
}

/** The commands sent to one car, kept on the card so that they outlive the window. */
export interface CarOps {
  pend: OpPending[];
  /** The last report seen, when the car tells its requests not apart. */
  seen: string | null;
  flash: OpFlash[];
  /** When each control last sent. */
  last?: Map<string, number>;
  /** When each control got what was asked. */
  got?: Map<string, number>;
  /** The controls the car reports busy. */
  busyKeys: string[];
  /** Each request's last status. */
  req?: Map<string, string> | null;
  /** Each control's availability, as last seen. */
  un?: Map<string, "ok" | "go" | "off">;
  iv?: ReturnType<typeof setInterval> | null;
}

/** A car's commands, before any is sent. */
export function newOps(): CarOps {
  return { pend: [], seen: null, flash: [], busyKeys: [] };
}

/**
 * Records a command to a control: false, with a wait shown, when the integration would ignore it
 * because the same control sent one too recently.
 */
export function sendOp(
  ops: CarOps,
  op: CarOperation,
  key: string,
  want: (() => boolean) | undefined,
  now: number,
): boolean {
  const th = op.throttle * 1000;
  ops.last ??= new Map();
  const last = ops.last.get(key);
  if (th && last && now - last < th) {
    ops.flash = ops.flash
      .filter((f) => f.key !== key)
      .concat({ key, res: "wait", left: Math.ceil((th - (now - last)) / 1000), until: now + 2500 });
    return false;
  }
  ops.last.set(key, now);
  (ops.got ??= new Map()).delete(key);
  ops.pend = ops.pend.filter((p) => p.key !== key).concat({ key, t: now, want });
  return true;
}

/**
 * Whether the car is busy with a command: it reports one on its way, unless what was asked has
 * just arrived and nothing waits, or a control is busy.
 */
export function opsBusy(
  ops: CarOps,
  op: CarOperation,
  s: HassEntity | undefined,
  now: number,
): boolean {
  const quiet = !ops.pend.length && [...(ops.got?.values() ?? [])].some((t) => now - t < 600e3);
  return (
    (!!s &&
      !quiet &&
      (op.busy.includes(s.state) || opEntries(s).some((e) => op.busy.includes(e.status)))) ||
    !!ops.busyKeys.length
  );
}

/** What a car's commands are followed by. */
export interface OpsInput {
  readonly op: CarOperation;
  readonly st: (id: string | null | undefined) => HassEntity | undefined;
  readonly now: number;
  /** The car's battery: while it has a value, the car itself is there. */
  readonly battery: string | undefined;
  /** Every control, by its key, with its entity. */
  readonly keys: readonly (readonly [string, string])[];
  /** The controls that send an operation, by its name. */
  readonly keysFor: (name: unknown) => string[];
}

/**
 * Follows the car's reports: each command is answered by name when the car tells which, else
 * the oldest waiting; one whose value became what was asked is done. Returns whether anything
 * is still to follow.
 */
export function runOps(ops: CarOps, x: OpsInput): boolean {
  const { op, st, now } = x;
  const s = op.entity ? st(op.entity) : undefined;
  const busyKeys: string[] = [];
  ops.busyKeys = busyKeys;
  const answer = (res: "ok" | "bad", keys: readonly string[], err: string): void => {
    const ks = keys.length ? keys : [ops.pend[0]?.key ?? null];
    for (const k of ks) {
      ops.pend = ops.pend.filter((p) => p.key !== k);
      ops.flash.push({ key: k, res, err, until: now + (res === "ok" ? 2500 : 8000) });
    }
  };
  const result = (status: string): "ok" | "bad" | null =>
    op.done.includes(status) ? "ok" : op.failed.includes(status) ? "bad" : null;
  const es = s ? opEntries(s) : [];
  if (s && es.length) {
    const first = !ops.req;
    const req = ops.req ?? new Map<string, string>();
    ops.req = req;
    for (const e of es) {
      const id = String(e.request_id);
      const was = req.get(id);
      req.set(id, e.status);
      if (op.busy.includes(e.status)) busyKeys.push(...x.keysFor(e.operation));
      const res = result(e.status);
      if (!first && res && was !== e.status)
        answer(res, x.keysFor(e.operation), e.error_code ? scalar(e.error_code) : "");
    }
  } else if (s) {
    const a = s.attributes;
    const key = `${s.state}|${a.timestamp ? scalar(a.timestamp) : s.last_changed}`;
    if (ops.seen === null) ops.seen = key;
    else if (key !== ops.seen) {
      ops.seen = key;
      const res = result(s.state);
      if (res) answer(res, [], a.error_code ? scalar(a.error_code) : "");
    }
  }
  if (op.whileUnavailable) {
    const carOk = !x.battery || isLive(st(x.battery));
    const was = (ops.un ??= new Map());
    for (const [k, id] of x.keys) {
      const state = st(id)?.state;
      const before = was.get(k);
      const un =
        state === "unavailable" &&
        carOk &&
        (before === "ok" || before === "go" || ops.pend.some((p) => p.key === k));
      if (un) busyKeys.push(k);
      else if (before === "go" && state && state !== "unavailable") answer("ok", [k], "");
      was.set(
        k,
        un ? "go" : state && state !== "unavailable" ? "ok" : before === "go" ? "go" : "off",
      );
    }
  }
  for (const p of ops.pend.filter((q) => q.want?.())) {
    (ops.got ??= new Map()).set(p.key, now);
    answer("ok", [p.key], "");
  }
  const busy = busyKeys.filter((k) => !ops.got?.get(k));
  ops.busyKeys = busy;
  ops.pend = ops.pend.filter((p) => !busy.includes(p.key));
  ops.flash = ops.flash.filter((f) => f.until > now);
  return !!ops.pend.length || !!ops.flash.length || opsBusy(ops, op, s, now);
}

/**
 * Whether a switch is on: a climate entity whenever it is not off, anything else when it is on;
 * null when it is not known.
 */
export function switchOn(id: string, state: string | undefined): boolean | null {
  if (!state || state === "unavailable" || state === "unknown") return null;
  return id.startsWith("climate.") ? state !== "off" : state === "on";
}

/** The temperature one step warmer (1) or colder (-1) on a climate entity, within its range. */
export function dialTarget(a: Readonly<Record<string, unknown>>, d: number): number {
  const step = Number(a.target_temp_step) || 0.5;
  const t = (Number(a.temperature) || 21) + step * d;
  return Math.max(
    Number(a.min_temp) || 16,
    Math.min(Number(a.max_temp) || 29.5, Math.round(t / step) * step),
  );
}

/** The range and step of a charge limit, from its number entity. */
export interface LimitRange {
  readonly lo: number;
  readonly hi: number;
  readonly step: number;
}

/** A charge limit's range, from its entity's attributes. */
export function limitRange(a: Readonly<Record<string, unknown>>): LimitRange {
  return { lo: Number(a.min) || 50, hi: Number(a.max) || 100, step: Number(a.step) || 10 };
}

/** A limit in percent snapped to the steps the car takes, within its range. */
export function snapLimit(pct: number, r: LimitRange): number {
  return Math.max(r.lo, Math.min(r.hi, Math.round(pct / r.step) * r.step));
}

/** How a number on a tab is read: live while charging, minutes left, where, the service. */
export type StatKind = "live" | "min" | "where" | "svc" | undefined;

/** A number on a tab: its entity (or `svc`, the next service), its word and its icon. */
export interface CarStat {
  readonly id: string;
  readonly label: string;
  readonly ic: IconName;
  readonly kind: StatKind;
}

/** The numbers each tab shows, those Home Assistant has. */
export function carStats(
  c: Yaml,
  pid: (id: unknown) => string | null,
): Record<"charging" | "climate" | "car", CarStat[]> {
  const rows = (defs: readonly (readonly [unknown, TextKey, IconName, StatKind])[]): CarStat[] =>
    defs.flatMap(([k, label, ic, kind]) => {
      const id = k === "svc" ? (c.inspection ? "svc" : null) : pid(k);
      return id ? [{ id, label: t(label), ic, kind }] : [];
    });
  return {
    charging: rows([
      [c.charging_power, "carPower", "car_power", "live"],
      [c.remaining, "carToLimit", "car_time_to_limit", "min"],
      [c.battery_kwh, "carInBattery", "car_battery_energy", undefined],
      [c.charging_rate, "carSpeed", "car_charge_speed", "live"],
    ]),
    climate: rows([[c.climate_ready, "carReadyIn", "car_climate_ready", "min"]]),
    car: rows([
      [or(c.location, null), "carWhere", "car_location", "where"],
      [c.mileage, "carOdometer", "car_odometer", undefined],
      [c.mileage_yearly, "carPerYear", "car_per_year", undefined],
      ["svc", "carService", "car_service", "svc"],
      [c.inspection_km, "carServiceIn", "car_service_in", undefined],
    ]),
  };
}

/** A number as [value, unit], for the next service: days, or the date it gives. */
export function inspectionStat(
  ins: HassEntity | undefined,
  fmt: string,
  L: Locale,
): [string, string] {
  const sd = ins?.state;
  const du = scalar(attr(ins, "unit_of_measurement")).toLowerCase();
  const nd = parseFloat(String(sd));
  if (Number.isFinite(nd) && /^(d|days?)$/.test(du)) return [nf(nd, L), t("unitDays", { n: nd })];
  const dd =
    sd && /^\d{4}-\d{2}-\d{2}/.test(sd) ? new Date(sd.length === 10 ? sd + "T12:00:00" : sd) : null;
  return dd && !isNaN(dd.getTime())
    ? [dd.toLocaleDateString(L, { day: "numeric", month: "short" }), String(dd.getFullYear())]
    : [fmt, ""];
}

/** Minutes as [value, unit]: hours and minutes, or minutes; a dash when there are none. */
export function minutesStat(min: number): [string, string] {
  const total = Math.round(min);
  if (!(total > 0)) return ["–", ""];
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return hh
    ? [`${String(hh)}:${String(mm).padStart(2, "0")}`, t("unitHours")]
    : [String(mm), t("unitMinutes")];
}

/** A number as [value, unit]: a plain number in the user's language, else as Home Assistant says it. */
export function numberStat(st: HassEntity, fmt: string, L: Locale): [string, string] {
  const n = parseFloat(st.state);
  const u = attr(st, "unit_of_measurement") ? scalar(attr(st, "unit_of_measurement")) : "";
  return Number.isFinite(n) && /^-?[\d.]+$/.test(st.state)
    ? [nf(n, L, Math.abs(n) < 100 && n % 1 ? 1 : 0), u]
    : [fmt, ""];
}

/** Where the car is: its zone's name, Away, or a dash when it is not known. */
export function zoneName(
  ws: HassEntity | undefined,
  states: Readonly<Record<string, HassEntity | undefined>>,
  fmt: string,
): string {
  if (!isLive(ws)) return "–";
  if (ws.state === "home") return nonEmpty(attr(states["zone.home"], "friendly_name")) ?? t("home");
  if (ws.state === "not_home") return t("away");
  return nonEmpty(attr(states["zone." + ws.state], "friendly_name")) ?? fmt;
}

/** The parts of the car on the drawing from above. */
export type CarPart =
  "bonnet" | "trunk" | "sunroof" | "lights" | `door_${CarSide}` | `window_${CarSide}`;

/** A corner of the car. */
export type CarSide = "front_left" | "front_right" | "rear_left" | "rear_right";

/** The corners of the car, in the order the drawing names them. */
export const CAR_SIDES: readonly CarSide[] = [
  "front_left",
  "front_right",
  "rear_left",
  "rear_right",
];

/** The text of what each part that can be open is called, in the order they are said. */
export const PART_WORDS: Readonly<Record<string, TextKey | undefined>> = {
  bonnet: "carBonnet",
  trunk: "carBoot",
  sunroof: "carSunroof",
  door_front_left: "carDoorFrontLeft",
  window_front_left: "carWindowFrontLeft",
  door_front_right: "carDoorFrontRight",
  window_front_right: "carWindowFrontRight",
  door_rear_left: "carDoorRearLeft",
  window_rear_left: "carWindowRearLeft",
  door_rear_right: "carDoorRearRight",
  window_rear_right: "carWindowRearRight",
};

/** What a part that can be open is called; its key when it has no word. */
export function partWord(k: string): string {
  const key = PART_WORDS[k];
  return key ? t(key) : k;
}

/** Which sensor is which part of the drawing (`doors:`); null for a part with none. */
export function carParts(
  doors: unknown,
  pid: (id: unknown) => string | null,
): Readonly<Record<string, string | null>> {
  const D = yaml(doors);
  return {
    bonnet: pid(D.bonnet),
    trunk: pid(D.trunk),
    sunroof: pid(D.sunroof),
    lights: pid(D.lights),
    ...Object.fromEntries(
      CAR_SIDES.flatMap((x) => [
        ["door_" + x, pid(D["door_" + x])],
        ["window_" + x, pid(D["window_" + x])],
      ]),
    ),
  };
}

/** What the Doors tab says: locked or not, and what is open. */
export function doorsSay(un: boolean | null, open: readonly string[]): string {
  const say = [
    un === null ? "" : un ? t("unlocked") : t("locked"),
    open.length
      ? t("carPartsOpen", {
          n: open.length,
          parts: open.join(", ").replace(/^./, (ch) => (un === null ? ch.toUpperCase() : ch)),
        })
      : t("carAllClosed"),
  ]
    .filter(Boolean)
    .join(" · ");
  return say.replace(/^./, (ch) => ch.toUpperCase());
}

/** What the car is doing, as far as its pane tells it. */
export interface CarState {
  readonly charging: boolean;
  readonly plug: boolean;
  /** Charging power, kW. */
  readonly pw: number;
  /** Minutes until the limit. */
  readonly left: number;
  /** Battery, percent. */
  readonly bat: number;
  /** Range, km. */
  readonly range: number;
}

/** The charge in one line: how full, how far. */
export function sumLine(n: CarState, L: Locale): string {
  return `${Number.isFinite(n.bat) ? nf(n.bat, L) + " %" : "–"} · ${
    Number.isFinite(n.range) ? nf(n.range, L) + " km" : "–"
  }`;
}

/** What the car is doing with its charge, in one line. */
export function sayLine(
  n: CarState,
  lim: number | null,
  cableUnlocked: boolean | null,
  now: number,
  L: Locale,
): string {
  const end = n.charging && n.left > 0 ? clock(now + n.left * 60000, L) : "";
  const to = lim != null ? `${String(Math.round(lim))} %` : t("carFull");
  if (n.charging)
    return end
      ? t("carChargingUntil", { kw: nf(n.pw, L, 1), to, end })
      : t("carChargingAt", { kw: nf(n.pw, L, 1) });
  if (n.plug) return cableUnlocked ? t("carPluggedCableUnlocked") : t("carPluggedNotCharging");
  return t("carNotPluggedIn");
}

/** What a tab says of its part: its icon, a word, and its class. */
export interface TabLook {
  readonly icon: IconName;
  readonly sub: string;
  readonly cls: "" | "c3on" | "c3alert" | "c7go";
}

/** What the tabs say. */
export interface TabLookInput {
  readonly n: CarState;
  readonly cableUnlocked: boolean | null;
  /** The climate entity's state, when it has one. */
  readonly climate: HassEntity | undefined;
  readonly unlocked: boolean | null;
  readonly openCount: number;
  readonly home: boolean;
  /** What the Car tab says: where it is, or its odometer. */
  readonly carSub: string;
}

/** Whether a climate entity is on. */
export function climateOn(cl: HassEntity | undefined): boolean {
  return !!cl && !["off", "unavailable", "unknown"].includes(cl.state);
}

/** How each tab says how its part of the car is. */
export function tabLook(tab: CarTab, x: TabLookInput, L: Locale): TabLook {
  const { n } = x;
  if (tab === "charging")
    return {
      icon: n.charging ? "car_charging" : n.plug ? "car_plugged_in" : "car_unplugged",
      sub: n.charging ? `${nf(n.pw, L, 1)} kW` : n.plug ? t("pluggedIn") : t("unplugged"),
      cls: n.charging ? "c7go" : x.cableUnlocked ? "c3alert" : "",
    };
  if (tab === "climate") {
    const on = climateOn(x.climate);
    return {
      icon: on ? "car_climate" : "car_climate_off",
      sub: !x.climate
        ? "–"
        : on
          ? `${nf(Number(attr(x.climate, "temperature")), L, 1)}°`
          : t("off"),
      cls: on ? "c3on" : "",
    };
  }
  if (tab === "doors")
    return {
      icon: x.unlocked ? "car_unlocked" : "car_locked",
      sub: x.unlocked
        ? t("unlocked")
        : x.openCount
          ? t("open")
          : x.unlocked === null
            ? t("closed")
            : t("locked"),
      cls: x.unlocked || x.openCount ? "c3alert" : "",
    };
  return { icon: x.home ? "car_home" : "car_away", sub: x.carSub, cls: "" };
}

/** The picture of what is open, new each time the car reports. */
export function statusPicture(ss: HassEntity | undefined): string | null {
  const p = attrStr(ss, "entity_picture");
  if (!ss || !p) return null;
  return p + (p.includes("?") ? "&" : "?") + "s=" + encodeURIComponent(ss.state);
}

/**
 * Which warnings there are: the rules written in the YAML, the bins, what is placed on the plan and
 * does not answer, devices offline, low batteries and entities the configuration names that Home
 * Assistant does not have; and which of them concern a room, a marker or a place on the house.
 *
 * @packageDocumentation
 */

import { attr, type Hass, type HassEntity } from "../core/hass.ts";
import { isYaml, list, nonEmpty, point, str, strings, yaml } from "../core/values.ts";
import type { Point, Yaml } from "../core/values.ts";
import type { CardConfig, Item, WasteItem } from "../config/card.ts";
import type { IconName } from "../config/icons.ts";
import { readAction, type ActionConfig } from "../config/actions.ts";

/** A warning, as the card shows it. */
export interface Warning {
  /** The entity it is about. */
  readonly id?: string | undefined;
  /** Where its pin is on the house. */
  readonly at?: Point | undefined;
  /** Its place in the list: the lower, the higher up. */
  readonly rank: number;
  /** Red. */
  readonly crit: boolean;
  /** Grey: information, done, or something that does not answer. */
  readonly off?: boolean | undefined;
  readonly icon: string;
  readonly text: string;
  /** The `input_boolean` that marks it as done. */
  readonly done?: string | undefined;
  /** Whether it is marked as done. */
  readonly doneState?: boolean | undefined;
  readonly label?: string | undefined;
  /** What a tap does instead of opening its window or device. */
  readonly tap_action?: ActionConfig | undefined;
  /** The window a tap opens. */
  readonly window?: string | undefined;
  /** The bins it asks to put out. */
  readonly waste?: WasteItem | undefined;
  readonly wasteOf?: WasteItem | undefined;
  /** The device does not answer. */
  readonly un?: boolean | undefined;
}

/** The bins' next collection, as far as the warnings need it. */
export interface WasteLevel {
  /** `later`, `soon`, `now` or `done`. */
  readonly level: string;
  /** The bins of the next collection not yet out. */
  readonly waiting: readonly {
    readonly entity?: string | null | undefined;
    readonly name?: string | null | undefined;
  }[];
}

/** What working out the warnings needs besides the configuration and Home Assistant's state. */
export interface WarningContext {
  readonly hass: Hass;
  readonly config: CardConfig;
  readonly now: number;
  /** Every entity id the configuration names. */
  readonly referenced: () => readonly string[];
  readonly icon: (name: IconName) => string;
  readonly wasteState: (it: WasteItem) => WasteLevel;
  /** Whether the entity may be taken away for a season, and so is no fault when unavailable. */
  readonly seasonal: (id: string) => boolean;
  /** How many things on the plan use the device. */
  readonly devUses: (device: string) => number;
  readonly itemName: (it: Item) => string;
  /** When a number first crossed a rule's line, by rule and entity; kept from one call to the next. */
  readonly since: Map<string, number>;
  /** Collects the moments at which the warnings change with time alone. */
  readonly due: number[];
}

const DOMAINS =
  /^(light|cover|scene|script|switch|sensor|binary_sensor|climate|camera|media_player|fan|lock|input_boolean|button|input_button|automation|siren|humidifier|valve|lawn_mower|vacuum|device_tracker|weather|water_heater|alarm_control_panel|update|number|select|input_number|input_select)\./;

/** Every entity id written in the configuration, besides those given: scene prefixes, icons and ids aside. */
export function referenced(config: CardConfig, ids: readonly string[]): string[] {
  const found = new Set(ids);
  const walk = (v: unknown): void => {
    if (typeof v === "string") {
      if (/^[a-z_]+\.[a-z0-9_]+$/.test(v)) found.add(v);
    } else if (Array.isArray(v)) (v as readonly unknown[]).forEach(walk);
    else if (isYaml(v))
      for (const [k, x] of Object.entries(v))
        if (k !== "prefix" && k !== "icon" && k !== "id") walk(x);
  };
  for (const c of config.controls) {
    walk(c.targets);
    list(c.actions).forEach((a) => {
      walk(yaml(a).items);
    });
  }
  for (const t of config.tabs)
    for (const it of t.items) walk([it.open, it.close, it.scenes, it.entities]);
  for (const r of config.rooms)
    for (const it of r.items) walk([it.entity, it.open, it.close, it.scenes, it.entities]);
  walk(Object.values(config.windows));
  // The sun is always there.
  found.delete("sun.sun");
  return [...found].filter((id) => DOMAINS.test(id));
}

/** Whether a source's exclusions (`exclude`, `exclude_label`, `exclude_integrations`, `exclude_models`) leave the entity out. */
export function excluded(hass: Hass, id: string, o: Yaml): boolean {
  const e = hass.entities?.[id];
  const d = e?.device_id ? hass.devices?.[e.device_id] : undefined;
  if (strings(o.exclude).includes(id)) return true;
  if (e?.hidden) return true;
  const label = str(o.exclude_label);
  if (label && ((e?.labels ?? []).includes(label) || (d?.labels ?? []).includes(label)))
    return true;
  if (e?.platform !== undefined && strings(o.exclude_integrations).includes(e.platform))
    return true;
  if (d) {
    const model = `${d.model ?? ""} ${d.model_id ?? ""}`.toLowerCase();
    if (list(o.exclude_models).some((m) => model.includes(String(m).toLowerCase()))) return true;
  }
  return false;
}

/** The names without the words they all start with: "Bin paper", "Bin glass" are "paper", "glass". */
export function shortNames(names: readonly string[]): string[] {
  if (names.length < 2) return [...names];
  const ws = names.map((n) => n.split(/\s+/));
  let p = 0;
  while (
    ws.every((x) => x.length > p + 1) &&
    new Set(ws.map((x) => String(x[p]).toLowerCase())).size === 1
  )
    p++;
  return ws.map((x) => x.slice(p).join(" "));
}

function given(v: unknown): boolean {
  return v !== undefined && v !== null;
}

function nameOf(s: HassEntity | undefined, id: string): string {
  return nonEmpty(attr(s, "friendly_name")) ?? id;
}

/** A list with at least one in it. */
export type Some<V> = [V, ...V[]];

function push<K, V>(map: Map<K, Some<V>>, key: K, value: V): void {
  const at = map.get(key);
  if (at) at.push(value);
  else map.set(key, [value]);
}

function ruleWarning(ctx: WarningContext, w: Yaml, k: number): Warning | undefined {
  const { hass: h, now } = ctx;
  const ids = strings([w.entities, w.entity].find(Boolean) ?? []);
  const all = ids
    .map((id): [string, HassEntity | undefined] => [id, h.states[id]])
    .filter((x): x is [string, HassEntity] => x[1] !== undefined);
  const num = given(w.below) || given(w.above);
  const match = (s: HassEntity): boolean => {
    const v = parseFloat(s.state);
    if (num)
      return (
        Number.isFinite(v) &&
        (!given(w.below) || v < Number(w.below)) &&
        (!given(w.above) || v > Number(w.above))
      );
    if (given(w.not_state))
      return (
        !["unavailable", "unknown"].includes(s.state) &&
        !list(w.not_state).map(String).includes(s.state)
      );
    return list(w.state ?? "on")
      .map(String)
      .includes(s.state);
  };
  // A state counts from the entity's last change; a number changes all the time, so the time it
  // first crossed the line is noted (and counted again after a reload).
  const forMin = w.for ? Number(w.for) : 0;
  const due = (t0: number): boolean => {
    const t = t0 + forMin * 60000;
    ctx.due.push(t);
    return now >= t;
  };
  const held = (id: string, s: HassEntity): boolean => {
    if (!forMin) return true;
    if (!num) return due(Date.parse(s.last_changed));
    const key = `${String(k)}|${id}`;
    const at = ctx.since.get(key) ?? now;
    ctx.since.set(key, at);
    return due(at);
  };
  for (const [id, s] of all) if (num && !match(s)) ctx.since.delete(`${String(k)}|${id}`);
  const hits = all.filter(([id, s]) => match(s) && held(id, s));
  const hit = hits[0];
  if (!hit) return undefined;
  const [hitId, s] = hit;
  const label = nonEmpty(w.name) ?? nameOf(s, hitId);
  const st =
    w.text === "state"
      ? hits.map(([, x]) => (h.formatEntityState ? h.formatEntityState(x) : x.state)).join(", ")
      : w.text === "names"
        ? shortNames(hits.map(([id, x]) => nameOf(x, id))).join(", ")
        : null;
  const text = st ? `${label}: ${st}` : label;
  const doneId = str(w.done);
  const done = !!doneId && h.states[doneId]?.state === "on";
  // Grey after colour: information, and a rule that fires because its entity is unavailable.
  const grey = !!w.info || s.state === "unavailable";
  return {
    id: hitId,
    at: point(w.at),
    rank: (done ? 2500 : w.critical && !grey ? 0 : grey ? 2000 : 1000) + k,
    crit: !!w.critical && !w.info && !done,
    off: done || !!w.info || s.state === "unavailable",
    icon: done
      ? (nonEmpty(w.done_icon) ?? ctx.icon("warning_done"))
      : (nonEmpty(w.icon) ?? ctx.icon("warning")),
    text: done ? `${text} ✓` : text,
    done: doneId,
    doneState: done,
    label: str(w.done_name),
    tap_action: readAction(w.tap_action),
    window: str(w.window),
  };
}

function placedIds(it: Item): string[] {
  return [
    it.entity,
    it.top,
    it.bottom,
    it.occupancy,
    ...it.sensors.map((x) => x.entity),
    ...it.climate,
    ...it.temperature,
    ...it.humidity,
    ...it.floor,
    ...it.co2,
  ].filter((x): x is string => typeof x === "string");
}

/**
 * Every warning, most important first: red rules and the bins to put out now, yellow rules, grey
 * rules, red batteries, what is on the plan and does not answer, offline devices, unknown
 * entities, other batteries.
 */
export function warnings(ctx: WarningContext): Warning[] {
  const { hass: h, config, now } = ctx;
  const cfg = config.warnings;
  const out: Warning[] = [];
  cfg.rules.forEach((w, k) => {
    const found = ruleWarning(ctx, w, k);
    if (found) out.push(found);
  });
  const ruled = new Set(
    cfg.rules.flatMap((w) => strings([w.entities, w.entity].find(Boolean) ?? [])),
  );
  const ruledDev = new Set<string>();
  for (const id of ruled) {
    const d = h.entities?.[id]?.device_id;
    if (d) ruledDev.add(d);
  }
  // The bins: the day before collection, those not yet out; red from red_from.
  for (const t of config.tabs)
    for (const it of t.items) {
      if (it.type !== "waste" || out.some((w) => w.wasteOf === it)) continue;
      const st = ctx.wasteState(it);
      if (st.level !== "soon" && st.level !== "now") continue;
      if (st.level === "soon") {
        const [hh, mm] = it.red_from.split(":").map(Number);
        const d = new Date(now);
        d.setHours(Number(hh) || 0, Number(mm) || 0, 0, 0);
        ctx.due.push(+d);
      }
      out.push({
        id: st.waiting.map((b) => b.entity)[0] ?? undefined,
        rank: st.level === "now" ? -1 : 999,
        crit: st.level === "now",
        icon: ctx.icon("waste"),
        text: `Bins tomorrow: ${st.waiting.map((b) => b.name).join(", ")}`,
        waste: it,
        wasteOf: it,
      });
    }
  // A device with key entities is unavailable only when they are.
  const keys = new Map<string, Some<string>>();
  for (const id of cfg.key_entities) {
    const d = h.entities?.[id]?.device_id;
    if (d) push(keys, d, id);
  }
  const isDown = (id: string, lim: number): boolean => {
    const s = h.states[id];
    if (s?.state !== "unavailable") return false;
    const t = Date.parse(s.last_changed);
    if (t > lim) ctx.due.push(t + (now - lim));
    return t <= lim;
  };
  const keyDown = (id: string, lim: number): boolean => {
    const d = h.entities?.[id]?.device_id;
    const k = d ? keys.get(d) : undefined;
    return k ? k.every((x) => isDown(x, lim)) : isDown(id, lim);
  };
  const devName = (k: string, ids: Some<string>): string => {
    const d = h.devices?.[k];
    return d ? (nonEmpty(d.name_by_user) ?? String(d.name)) : nameOf(h.states[ids[0]], ids[0]);
  };
  // What is on the plan and does not answer shows where it is, one line per device.
  if (cfg.placed) {
    const lim = now - cfg.placed.after_minutes * 60000;
    const seen = new Set<string>();
    const exclusions: Yaml = { ...(cfg.offline || {}), ...cfg.placed };
    for (const t of config.tabs)
      for (const it of t.items) {
        if (!it.at || it.type === "cover_room" || it.type === "warning_pins") continue;
        const down = placedIds(it).filter((id) => {
          if (seen.has(id) || ruled.has(id)) return false;
          seen.add(id);
          if (excluded(h, id, exclusions)) return false;
          if (it.hide_unavailable === true || ctx.seasonal(id)) return false;
          return keyDown(id, lim);
        });
        if (!down.length) continue;
        const byDev = new Map<string, Some<string>>();
        for (const id of down) {
          ruled.add(id);
          const d = h.entities?.[id]?.device_id;
          if (d) ruledDev.add(d);
          push(byDev, nonEmpty(d) ?? id, id);
        }
        const devState = (k: string): string => {
          if (!h.devices?.[k]) return "unavailable";
          const main = Object.entries(h.entities ?? {}).flatMap(([eid, e]) => {
            const s = h.states[eid];
            return e.device_id === k && !e.hidden && !e.entity_category && s ? [s] : [];
          });
          if (keys.has(k)) return "unavailable";
          const dn = main.filter((s) => s.state === "unavailable").length;
          return !main.length || dn === main.length
            ? "unavailable"
            : `partly unavailable (${String(dn)} of ${String(main.length)})`;
        };
        for (const [k, ids] of byDev) {
          const shared = ctx.devUses(k) > 1;
          const own =
            nonEmpty(it.name) ?? (it.type === "climate" || shared ? ctx.itemName(it) : "");
          const label =
            byDev.size === 1
              ? (nonEmpty(own) ?? devName(k, ids))
              : `${own ? own + ": " : ""}${devName(k, ids)}`;
          out.push({
            id: ids[0],
            at: it.at,
            rank: 19000,
            crit: false,
            off: true,
            un: true,
            icon: ctx.icon("offline"),
            text: `${label} ${devState(k)}`,
          });
        }
      }
  }
  // Offline devices: one line per device, only when all its main entities are down.
  const offline = cfg.offline;
  if (offline && h.entities) {
    const lim = now - offline.after_minutes * 60000;
    const byDev = new Map<string, Some<[string, HassEntity]>>();
    for (const [id, e] of Object.entries(h.entities)) {
      const s = h.states[id];
      if (
        !s ||
        e.hidden ||
        e.entity_category ||
        ruled.has(id) ||
        excluded(h, id, offline) ||
        ctx.seasonal(id)
      )
        continue;
      const devKeys = e.device_id ? keys.get(e.device_id) : undefined;
      if (devKeys && !devKeys.includes(id)) continue;
      if (e.device_id && ruledDev.has(e.device_id)) continue;
      push(byDev, nonEmpty(e.device_id) ?? id, [id, s]);
    }
    for (const [k, ents] of byDev) {
      for (const [, s] of ents)
        if (s.state === "unavailable" && Date.parse(s.last_changed) >= lim)
          ctx.due.push(Date.parse(s.last_changed) + (now - lim));
      if (!ents.every(([, s]) => s.state === "unavailable" && Date.parse(s.last_changed) < lim))
        continue;
      const [first] = ents;
      const d = h.devices?.[k];
      out.push({
        id: first[0],
        at: point(offline.at),
        rank: 20000,
        crit: false,
        off: true,
        un: true,
        icon: ctx.icon("offline"),
        text: `${d ? (nonEmpty(d.name_by_user) ?? String(d.name)) : nameOf(first[1], first[0])} unavailable`,
      });
    }
  }
  const battery = cfg.battery;
  if (battery) {
    const lim = battery.below;
    for (const [id, s] of Object.entries(h.states)) {
      if (attr(s, "device_class") !== "battery" || ruled.has(id) || excluded(h, id, battery))
        continue;
      const v = parseFloat(s.state);
      if (id.startsWith("sensor.") && Number.isFinite(v) && v < lim)
        out.push({
          id,
          at: point(battery.at),
          rank: (v < lim / 2 ? 5000 : 30000) + v,
          crit: v < lim / 2,
          icon: ctx.icon("battery_low"),
          text: `${nameOf(s, id).replace(/ battery( level)?$/i, "")} ${String(Math.round(v))}%`,
        });
      else if (id.startsWith("binary_sensor.") && s.state === "on")
        out.push({
          id,
          at: point(battery.at),
          rank: 30000,
          crit: false,
          icon: ctx.icon("battery_low"),
          text: nameOf(s, id),
        });
    }
  }
  // The configuration names an entity Home Assistant does not have.
  if (cfg.missing)
    for (const id of ctx.referenced())
      if (!h.states[id])
        out.push({
          id,
          rank: 25000,
          crit: false,
          off: true,
          icon: ctx.icon("unknown_entity"),
          text: `Unknown: ${id}`,
        });
  return out.sort((a, b) => a.rank - b.rank);
}

/** How severe a warning is in a list: red, then yellow, then grey. */
export function severity(w: Warning): number {
  return w.crit ? 0 : w.off ? 2 : 1;
}

/**
 * The warnings of a room, red first: those of an entity or device in its areas, or of something
 * the room shows, or of that thing's device.
 */
export function roomWarnings(
  hass: Hass | undefined,
  all: readonly Warning[],
  areas: readonly string[],
  shown: ReadonlySet<string> | null,
): Warning[] {
  const ents = hass?.entities ?? {};
  const devs = hass?.devices ?? {};
  const dev = (id: string): string | null | undefined => ents[id]?.device_id;
  const shownDev = new Set<string>();
  for (const id of shown ?? []) {
    const d = dev(id);
    if (d) shownDev.add(d);
  }
  const list = all.filter((w) => {
    if (!w.id) return false;
    const d = dev(w.id);
    const area = nonEmpty(ents[w.id]?.area_id) ?? (d ? devs[d]?.area_id : undefined);
    return (
      (typeof area === "string" && areas.includes(area)) ||
      !!shown?.has(w.id) ||
      (!!d && shownDev.has(d))
    );
  });
  return list.sort((a, b) => severity(a) - severity(b));
}

/**
 * How each entity and device is warned about: 2 red, 1 yellow; devices are keyed `d:<id>`. Grey
 * warnings leave the markers as they are.
 */
export function warnLevels(hass: Hass | undefined, all: readonly Warning[]): Map<string, number> {
  const lvl = new Map<string, number>();
  for (const w of all) {
    if (w.off || !w.id) continue;
    const v = w.crit ? 2 : 1;
    const d = hass?.entities?.[w.id]?.device_id;
    for (const k of [w.id, d ? `d:${d}` : null]) if (k) lvl.set(k, Math.max(lvl.get(k) ?? 0, v));
  }
  return lvl;
}

/** The highest level of the given entities, or of their devices. */
export function levelOf(
  hass: Hass | undefined,
  levels: ReadonlyMap<string, number>,
  ids: readonly string[],
): number {
  let v = 0;
  if (!levels.size) return v;
  for (const id of ids) {
    const d = hass?.entities?.[id]?.device_id;
    v = Math.max(v, levels.get(id) ?? 0, levels.get(`d:${String(d)}`) ?? 0);
  }
  return v;
}

/** The warnings at one place on the house. */
export interface Pin {
  /** The place, as the first of them gives it. */
  readonly at: Point;
  readonly ws: Some<Warning>;
}

/** The warnings with a place on the house, those at one place together, in the order they come. */
export function pinGroups(all: readonly Warning[]): Pin[] {
  const groups = new Map<string, Pin>();
  for (const w of all) {
    if (!w.at) continue;
    const k = w.at.map((v) => v.toFixed(3)).join();
    const pin = groups.get(k);
    if (pin) pin.ws.push(w);
    else groups.set(k, { at: w.at, ws: [w] });
  }
  return [...groups.values()];
}

/** Whether the warnings need working out again: one of the changed entities can make a difference. */
export function warningsChanged(
  now: Hass["states"],
  prev: Hass["states"],
  used: ReadonlySet<string>,
): boolean {
  const counts = (id: string, a: HassEntity, b: HassEntity | undefined): boolean =>
    used.has(id) ||
    !b ||
    a.state === "unavailable" ||
    b.state === "unavailable" ||
    attr(a, "device_class") === "battery" ||
    attr(b, "device_class") === "battery";
  for (const [id, a] of Object.entries(now))
    if (a !== prev[id] && counts(id, a, prev[id])) return true;
  for (const id in prev) if (!(id in now)) return true;
  return false;
}

/** The moment, of those given, that comes next after now; Infinity when none does. */
export function nextDue(due: readonly number[], now: number): number {
  return Math.min(...due.filter((t) => t > now));
}

/**
 * What the markers on the house say: a thing's name, since when it has had its state, what a
 * washer or a dryer is doing, what a tap on a thing does, and the windows of a room's climate and
 * of a motion sensor.
 *
 * @packageDocumentation
 */

import {
  attrStr,
  domainOf,
  isLive,
  type Hass,
  type HassEntity,
  type HassLocale,
} from "../core/hass.ts";
import { isYaml, listOf, or, str, yaml, type Yaml } from "../core/values.ts";
import {
  MOTION_TYPES,
  type ApplianceItem,
  type ClimateItem,
  type Item,
  type MotionItem,
  type Tab,
} from "../config/card.ts";
import { t } from "../core/i18n.ts";

/** The entities of a washer or a dryer: its machine state, its job's phase and its finish time. */
export interface ApplianceIds {
  readonly state: string;
  readonly job: string | null;
  readonly done: string | null;
}

/** What a washer's or a dryer's tile says. */
export interface ApplianceView {
  /** Its time left, or what it is doing. */
  readonly value: string;
  /** Its job's phase while it runs, else its name. */
  readonly phase: string;
  /** When it is ready, while it runs. */
  readonly ready: string;
  readonly running: boolean;
  readonly done: boolean;
  readonly down: boolean;
}

/** A Home Assistant service, by domain and name. */
export interface Service {
  readonly domain: string;
  readonly service: string;
}

/** The entities of a washer or a dryer, as the YAML names them. */
export function appIds(it: ApplianceItem): ApplianceIds {
  const e = yaml(it.entities);
  return {
    state: or(str(e.machine_state), it.entity),
    job: or(str(e.job_state), null),
    done: or(str(e.completion_time), null),
  };
}

/** The state as the frontend words it, or as it is. */
export function stateText(hass: Hass, st: HassEntity | undefined): string {
  return st ? (hass.formatEntityState ? hass.formatEntityState(st) : st.state) : "";
}

function states(value: unknown, fallback: string): unknown[] {
  return listOf(or(value, [fallback]));
}

/** What a washer or a dryer is doing, and when it is done. */
export function applianceView(it: ApplianceItem, hass: Hass, now: number): ApplianceView {
  const ids = appIds(it);
  const st = hass.states[ids.state];
  const job = ids.job ? hass.states[ids.job] : undefined;
  const done = ids.done ? hass.states[ids.done] : undefined;
  const cfg = yaml(it.states);
  const down = !st || st.state === "unavailable";
  const run = states(cfg.run, "run").includes(st?.state);
  const pause = states(cfg.pause, "pause").includes(st?.state);
  const fin = done ? Date.parse(done.state) : NaN;
  const left = Number.isFinite(fin) ? Math.round((fin - now) / 60000) : NaN;
  const jobDone = !!job && ["finish", "finished", "none", "off"].includes(job.state);
  const isDone =
    !down && !run && !pause && jobDone && Number.isFinite(fin) && now - fin < 3 * 3600e3;
  const value = down
    ? t("unavailable")
    : run
      ? Number.isFinite(left) && left > 0
        ? left >= 60
          ? `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, "0")}`
          : t("minutes", { m: left })
        : t("running")
      : pause
        ? t("paused")
        : isDone
          ? t("done")
          : t("off");
  const phase = (run || pause) && job && !jobDone ? stateText(hass, job) : or(it.name, "");
  const ready =
    run && Number.isFinite(fin) && left > 0
      ? t("readyAt", {
          time: new Date(fin).toLocaleTimeString(or(hass.locale?.language, []), {
            hour: "2-digit",
            minute: "2-digit",
          }),
        })
      : "";
  return { value, phase, ready, running: run || pause, done: isDone, down };
}

/** The entities an item shows, its main one first. */
function itemEntities(it: Item, more: boolean): string[] {
  return [
    it.entity,
    it.top,
    it.occupancy,
    ...it.climate,
    ...it.sensors.map((x) => x.entity),
    ...it.temperature,
    ...(more ? [...it.humidity, ...it.floor] : []),
  ].filter((x): x is string => typeof x === "string");
}

/** How many things on the plan use each device, each thing counted by its main entity once. */
export function deviceUses(tabs: readonly Tab[], hass: Hass): Map<string, number> {
  const uses = new Map<string, number>();
  const seen = new Set<string>();
  for (const t of tabs)
    for (const it of t.items) {
      if (!it.at) continue;
      const first = itemEntities(it, false)[0];
      if (!first || seen.has(first)) continue;
      seen.add(first);
      const d = hass.entities?.[first]?.device_id;
      if (d) uses.set(d, (uses.get(d) ?? 0) + 1);
    }
  return uses;
}

/**
 * A thing's name: its own, else its room's area for a climate, else its device's - unless the
 * device is behind several things on the plan, each then named by its entity.
 */
export function itemName(
  it: Item,
  hass: Hass | undefined,
  devUses: (device: string) => number,
): string {
  if (it.name) return it.name;
  const id = itemEntities(it, true)[0];
  if (!id || !hass) return "";
  const e = hass.entities?.[id];
  const d = e?.device_id ? hass.devices?.[e.device_id] : undefined;
  if (it.type === "climate") {
    const area = or(e?.area_id, d?.area_id);
    const a = area ? hass.areas?.[area] : undefined;
    if (a?.name) return a.name;
  }
  if (d && e?.device_id && devUses(e.device_id) < 2) return or(or(d.name_by_user, d.name), "");
  return or(attrStr(hass.states[id], "friendly_name"), id);
}

/**
 * Since when a thing has had its state, as Home Assistant last saw it change: today the time,
 * yesterday, the weekday within a week, else the date. Empty for what is unavailable or unknown.
 */
export function sinceText(
  s: HassEntity | undefined,
  locale: HassLocale | undefined,
  now: number,
): string {
  const at = Date.parse(String(s?.last_changed));
  if (!Number.isFinite(at) || !isLive(s)) return "";
  const lang = or(locale?.language, []);
  const f = locale?.time_format;
  const h12 = f === "12" ? true : f === "24" ? false : undefined;
  const d = new Date(at);
  const day = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((day(new Date(now)) - day(d)) / 864e5);
  const hm = d.toLocaleTimeString(lang, {
    hour: "2-digit",
    minute: "2-digit",
    ...(h12 === undefined ? {} : { hour12: h12 }),
  });
  return n <= 0
    ? t("since", { when: hm })
    : n === 1
      ? t("sinceYesterday", { time: hm })
      : n < 7
        ? t("since", { when: `${d.toLocaleDateString(lang, { weekday: "short" })} ${hm}` })
        : t("since", { when: d.toLocaleDateString(lang, { day: "numeric", month: "short" }) });
}

/** The entity of these that changed last. */
export function latestOf(ids: readonly string[], hass: Hass | undefined): HassEntity | undefined {
  return ids
    .map((id) => hass?.states[id])
    .filter((s): s is HassEntity => !!s)
    .sort((a, b) => Date.parse(b.last_changed) - Date.parse(a.last_changed))[0];
}

const TOGGLED = [
  "light",
  "switch",
  "fan",
  "input_boolean",
  "media_player",
  "cover",
  "lock",
  "siren",
  "humidifier",
  "climate",
  "automation",
];

/** What a tap on a thing does to it, or null when it can only be looked at. */
export function toggleService(id: string, hass: Hass | undefined): Service | null {
  const dom = domainOf(id);
  if (TOGGLED.includes(dom)) {
    if (dom === "lock")
      return {
        domain: "lock",
        service: hass?.states[id]?.state === "locked" ? "unlock" : "lock",
      };
    if (dom === "media_player") return { domain: "media_player", service: "media_play_pause" };
    return { domain: dom === "light" ? "light" : "homeassistant", service: "toggle" };
  }
  if (dom === "scene" || dom === "script") return { domain: dom, service: "turn_on" };
  if (dom === "button" || dom === "input_button") return { domain: dom, service: "press" };
  return null;
}

/**
 * A room's climate as a window: a dial for each of its climate entities (a tab each when it has
 * several) or its sensor, the last day as a chart, the item's own blocks, and every value of its
 * device.
 */
export function climateWindow(it: ClimateItem, hass: Hass | undefined, name: string): Yaml {
  const n = Math.max(it.climate.length, it.temperature.length, 1);
  const per = (v: unknown, i: number): unknown => {
    if (Array.isArray(v) && v.length && Array.isArray(v[0])) {
      const all = v as readonly unknown[];
      return or(all[i], []);
    }
    return n === 1 || i === 0 ? listOf(v) : [];
  };
  const tab = (i: number): Yaml => {
    const cl = or(it.climate[i], null);
    const hv: unknown = Array.isArray(it.heating)
      ? (it.heating as readonly unknown[])[i]
      : n === 1
        ? it.heating
        : null;
    const h = yaml(hv);
    const air: unknown = cl ? or(h.air, null) : or(it.temperature[i], null);
    const co2 = it.co2[i] ?? (it.co2.length === 1 ? it.co2[0] : null);
    const lines: Yaml[] = [];
    if (air) lines.push({ entity: air, label: cl ? t("air") : t("temperature"), color: "#eef2f6" });
    if (it.floor[i]) lines.push({ entity: it.floor[i], label: t("floor"), color: "#ff9f6b" });
    if (h.target) lines.push({ entity: h.target, label: t("setTo"), step: true, color: "#8d99a8" });
    if (it.humidity[i])
      lines.push({ entity: it.humidity[i], label: t("humidity"), color: "#5cc8ff" });
    const hs = h.state;
    const shade =
      hs && typeof hs === "object"
        ? { entity: yaml(hs).entity, is: yaml(hs).is, label: t("heating") }
        : hs
          ? { entity: hs, label: t("heating") }
          : null;
    return {
      title: cl ? or(attrStr(hass?.states[cl], "friendly_name"), cl) : name,
      signal: or(listOf(it.signal)[n === 1 ? 0 : i], null),
      hero: {
        type: "thermostat",
        entity: cl,
        temperature: air,
        humidity: or(it.humidity[i], null),
        floor: or(it.floor[i], null),
        co2,
        dew_point: or(listOf(it.dew_point)[i], null),
        heating: or(h.state, null),
        limited: or(h.limited, null),
        co2_high: it.co2_high,
        co2_very_high: it.co2_very_high,
        comfort: it.comfort,
        alerts: per(it.alerts, i),
      },
      blocks: [
        ...(lines.length ? [{ type: "history", entities: lines, shade }] : []),
        ...listOf(per(it.blocks, i)),
        { type: "device", entity: or(cl, air), label: t("allValues") },
      ],
    };
  };
  const tabs = Array.from({ length: n }, (_, i) => tab(i));
  const title = or(name, tabs[0]?.title);
  return n === 1
    ? { title, picture: it.picture, ...tabs[0] }
    : { title, picture: it.picture, tabs: tabs.map((t, i) => ({ ...t, key: String(i) })) };
}

/** The entity a motion sensor is opened by: its occupancy, else its first sensor. */
export function motionId(mo: MotionItem): string | undefined {
  return or(mo.occupancy, mo.sensors[0]?.entity);
}

/**
 * A motion sensor as a window: occupied or clear, each of its sensors by its type or name, its
 * automations to switch on and off, its own blocks, and all its values.
 */
export function motionWindow(mo: MotionItem, hass: Hass | undefined, name: string): Yaml {
  const id = motionId(mo);
  const sensors = mo.sensors.map((x) => ({
    entity: x.entity,
    label: or(x.name, t(MOTION_TYPES[x.type].label)),
    kind: x.type,
  }));
  const autos = mo.automation
    .map((a) => (typeof a === "string" ? { entity: a } : a))
    .filter((a) => isYaml(a) && !!a.entity);
  return {
    title: or(or(name, id ? attrStr(hass?.states[id], "friendly_name") : undefined), id),
    picture: mo.picture,
    hero: { type: "presence", occupancy: or(mo.occupancy, null), sensors, icon: mo.icon },
    blocks: [
      ...(autos.length
        ? [{ type: "group", title: t("automations", { n: autos.length }), items: autos }]
        : []),
      ...listOf(mo.blocks),
      { type: "device", entity: id, label: t("allValues") },
    ],
  };
}

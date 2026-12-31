/**
 * The bins: when each is collected next, whether it is out, and how urgent the next collection is.
 *
 * @packageDocumentation
 */

import { attrStr, domainOf, type Hass, type HassEntity } from "../core/hass.ts";
import { or, str } from "../core/values.ts";
import type { WasteItem } from "../config/card.ts";
import { t } from "../core/i18n.ts";

/** One bin as it is now. */
export interface BinState {
  /** The sensor of its collection. */
  readonly entity: string | undefined;
  /** The entity that says it is out: an input_boolean, or an input_datetime of the date it is out for. */
  readonly flag: string | undefined;
  /** The domain of that entity. */
  readonly dom: string | undefined;
  readonly s: HassEntity | undefined;
  /** The next collection, YYYY-MM-DD. */
  readonly date: string | null;
  /** Days to the next collection: 0 is today. */
  readonly days: number | null;
  readonly out: boolean;
  readonly icon: string | undefined;
  readonly color: string | undefined;
  readonly name: string;
}

/** How urgent the next collection is: later, soon (the day before), now (from red_from), done. */
export type WasteLevel = "later" | "soon" | "now" | "done";

/** Every bin, the next collection, and how urgent it is. */
export interface WasteState {
  readonly bins: readonly BinState[];
  /** The bins of the next collection. */
  readonly next: readonly BinState[];
  /** Days to the next collection, from tomorrow on. */
  readonly min: number | null;
  readonly level: WasteLevel;
  /** The bins of the next collection not out yet. */
  readonly waiting: readonly BinState[];
}

/** A Home Assistant service call. */
export interface ServiceCall {
  readonly domain: string;
  readonly service: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** The local date, YYYY-MM-DD. */
export function ymd(d: Date): string {
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateOf(raw: unknown): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw));
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(
    typeof raw === "boolean" ? Number(raw) : typeof raw === "number" ? raw : String(raw),
  );
}

/**
 * Each bin: its next collection - the sensor's date attribute when it has one, else today and its
 * days - whether it is out, and its name without the words every bin's name starts with.
 */
export function wasteBins(it: WasteItem, hass: Hass, now: Date): BinState[] {
  const ws = it.bins.map((b) => {
    const s = b.entity === undefined ? undefined : hass.states[b.entity];
    return or(attrStr(s, "friendly_name"), b.entity ?? "").split(/\s+/);
  });
  let p = 0;
  while (
    ws.length > 1 &&
    ws.every((x) => x.length > p + 1 && x[p]?.toLowerCase() === ws[0]?.[p]?.toLowerCase())
  )
    p++;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return it.bins.map((b, i) => {
    const words = ws[i]?.slice(p).join(" ");
    const s = b.entity === undefined ? undefined : hass.states[b.entity];
    const a = s?.attributes ?? {};
    const n = parseFloat(String(s?.state));
    let date: string | null = null;
    let days = Number.isFinite(n) ? n : null;
    const raw = a.date ?? a.next_date ?? a.collection_date;
    if (raw) {
      const d = dateOf(raw);
      if (!isNaN(d.getTime())) {
        d.setHours(0, 0, 0, 0);
        date = ymd(d);
        days = Math.round((d.getTime() - today.getTime()) / 86400000);
      }
    }
    if (!date && days != null) {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      date = ymd(d);
    }
    // An input_datetime holds the date the bin was put out for: out while that is still its next
    // collection, so nothing has to be reset and a restart cannot leave it wrong.
    const fs = b.out ? hass.states[b.out] : undefined;
    const dom = b.out === undefined ? undefined : domainOf(b.out);
    const out = !fs
      ? false
      : dom === "input_datetime"
        ? fs.state.slice(0, 10) === date
        : fs.state === "on";
    return {
      entity: b.entity,
      flag: b.out,
      dom,
      s,
      date,
      days,
      out,
      icon: b.icon,
      color: b.color,
      name: or(or(b.name, str(a.name)), String(words)),
    };
  });
}

/** The next collection of the bins and how urgent it is. */
export function wasteState(it: WasteItem, bins: readonly BinState[], now: Date): WasteState {
  // A bin collected today was collected early in the morning: it is not the next collection.
  const known = bins.filter((b): b is BinState & { days: number } => b.days != null && b.days >= 1);
  const min = known.length ? Math.min(...known.map((b) => b.days)) : null;
  const next = known.filter((b) => b.days === min);
  const [hh, mm] = it.red_from.split(":").map(Number);
  const late = now.getHours() * 60 + now.getMinutes() >= or(hh, 0) * 60 + or(mm, 0);
  const due = min === 1;
  const waiting = next.filter((b) => !b.out);
  const level: WasteLevel =
    min == null || !due ? "later" : !waiting.length ? "done" : late ? "now" : "soon";
  return { bins, next, min, level, waiting };
}

/** The call that marks a bin out, or in. */
export function markBinCall(b: BinState, out: boolean): ServiceCall {
  if (b.dom === "input_datetime")
    return {
      domain: "input_datetime",
      service: "set_datetime",
      data: { entity_id: b.flag, date: out ? b.date : "2000-01-01" },
    };
  return {
    domain: "input_boolean",
    service: out ? "turn_on" : "turn_off",
    data: { entity_id: b.flag },
  };
}

/** When a bin is collected, as its row says it. */
export function binWhen(days: number | null): string {
  return days == null
    ? t("unknown")
    : days === 0
      ? t("today")
      : days === 1
        ? t("tomorrow")
        : t("inDays", { n: days });
}

/** The days to the next collection, as the chip says it. */
export function chipDays(min: number | null): string {
  return min == null ? "–" : min === 1 ? t("tomorrow") : t("days", { n: min });
}

/** The bins in the order the window lists them: soonest first, those collected today last. */
export function binsByDate(bins: readonly BinState[]): BinState[] {
  const ord = (b: BinState): number => (b.days == null ? 999 : b.days === 0 ? 998 : b.days);
  return [...bins].sort((x, y) => ord(x) - ord(y));
}

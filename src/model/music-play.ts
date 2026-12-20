/**
 * Playing music from the Music page: what Play music is set to, what was started from here and
 * whether it has started, and what a refused command says.
 *
 * @packageDocumentation
 */

import { isYaml, num, str, text, yaml, type Yaml } from "../core/values.ts";
import { and, type Group, type MusicModel, type States, type Unit } from "./music.ts";
import { t } from "../core/i18n.ts";

/** A folder of the Spotify library, opened. */
export interface SpPath {
  readonly id: string;
  readonly type: string;
  readonly n: string;
  readonly play?: boolean;
}

/** What Play music is set to: where, whose, and what. */
export interface Plan {
  /** Where Play music was opened from on a phone: the bar, or Now playing. */
  from: string | null;
  /** The room or group it was opened for. */
  g: string | null;
  rooms: Set<string>;
  spk: string | null;
  last: unknown[];
  /** sonos, speaker or stereo. */
  target: string;
  person: string;
  tab: string;
  path: SpPath[];
  /** Which of the phone's summary rows are open. */
  open: Record<string, boolean>;
}

/** What was started from here in a room: its name, until other music is queued there. */
export interface CtxEntry {
  readonly n: string | undefined;
  readonly key: string | undefined;
  /** The size of the room's queue once it played, or null before. */
  qs: number | null;
  readonly ma?: boolean;
  /** Whose it is, when Music Assistant plays it. */
  readonly p?: string;
}

/** The last music started from here: the control that started it, where, and its name. */
export interface Started {
  readonly key: string;
  readonly coord: string;
  readonly what: string | null | undefined;
}

/** The stereo on its way: starting, or failed with a way to try again. */
export interface StereoTry {
  phase: "starting" | "failed";
  readonly t0: number;
  readonly run: () => Promise<void>;
}

/** What a player plays at one moment. */
export interface Snap {
  readonly title: unknown;
  readonly cid: unknown;
  readonly playing: boolean;
}

/** A room before music is started there, and its Music Assistant player's. */
export type StartSnap = Snap & {
  readonly ma: (Snap & { readonly id: string }) | null;
  readonly t: number;
};

/** What was started here, as kept between visits: anything else in it is left out. */
export function parseCtx(v: unknown): Record<string, CtxEntry> {
  const out: Record<string, CtxEntry> = {};
  for (const [k, e] of Object.entries(yaml(v))) {
    if (!isYaml(e)) continue;
    const qs = num(e.qs);
    const p = str(e.p);
    out[k] = {
      n: str(e.n),
      key: str(e.key),
      qs: qs ?? null,
      ...(e.ma === true ? { ma: true } : {}),
      ...(p !== undefined ? { p } : {}),
    };
  }
  return out;
}

/** The sleep timers, as kept between visits: when each room's music stops. */
export function parseSleep(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, t] of Object.entries(yaml(v))) if (typeof t === "number") out[k] = t;
  return out;
}

/**
 * Forgets what was started here where other music is queued since; `held` says whether a start
 * is still on its way. True when `ctx` changed.
 */
export function settleCtx(
  md: MusicModel,
  ctx: Record<string, CtxEntry>,
  held: (key: string) => boolean,
): boolean {
  let ch = false;
  for (const [c, v] of Object.entries(ctx)) {
    const g = md.unit(c);
    const kept = v.key !== undefined && held(v.key);
    if (!g?.listed) {
      if (!kept) {
        Reflect.deleteProperty(ctx, c);
        ch = true;
      }
      continue;
    }
    if (v.ma) {
      // through Music Assistant: while it plays its queue there
      if (!g.ma && !kept) {
        Reflect.deleteProperty(ctx, c);
        ch = true;
      }
      continue;
    }
    if (v.qs === null) {
      if (!kept && g.playing) {
        v.qs = g.qsize ?? -1;
        ch = true;
      }
    } else if ((g.qsize ?? -1) !== v.qs) {
      Reflect.deleteProperty(ctx, c);
      ch = true;
    }
  }
  return ch;
}

/** Music started here through Music Assistant: whose it is, which Music Assistant does not say. */
export function maWho(md: MusicModel, ctx: Readonly<Record<string, CtxEntry>>): void {
  for (const u of [...md.groups, ...md.spk])
    if (u.ma) {
      const c = ctx[u.coord];
      const p = c?.ma && c.p ? md.people.find((x) => x.person === c.p) : null;
      if (p) u.who = { p, status: "known", why: "ma" };
    }
}

/** The question before music is taken from rooms in use: whose it is and what stops. */
export function busyText(rs: readonly { readonly name: string; readonly busy: Unit | null }[]): {
  title: string;
  text: string;
} {
  const ws = [...new Set(rs.map((r) => r.busy?.who.p?.name).filter((x): x is string => !!x))];
  const titles = [...new Set(rs.map((r) => r.busy?.title).filter((x): x is string => !!x))];
  return {
    title: ws.length
      ? t("takeFrom", { rooms: and(rs.map((r) => r.name)), who: and(ws) })
      : t("take", { rooms: and(rs.map((r) => r.name)) }),
    text: titles.length ? t("stopsPlayingThere", { titles: and(titles) }) : t("whatPlaysStops"),
  };
}

/** A favorite that plays now: what Sonos says (its playlist or radio), or what started here. */
export function favNow(md: MusicModel, name: string, started: Started | undefined): Group | null {
  return (
    md.listed.find(
      (g) =>
        g.playing &&
        ([g.st?.attributes.media_playlist, g.st?.attributes.media_channel].includes(name) ||
          (started?.key === `fav:${name}` && started.coord === g.id)),
    ) ?? null
  );
}

/** Where a Spotify item started here plays now, or null. */
export function spNow(
  md: MusicModel,
  uri: string,
  started: Started | undefined,
): { readonly names: readonly string[] } | null {
  if (started?.key !== `sp:${uri}`) return null;
  if (started.coord === "stereo") return md.stereo?.playing ? { names: [md.stereo.name] } : null;
  const g = md.unit(started.coord);
  return g?.playing ? g : null;
}

/** What a room, and its Music Assistant player when given, play at `now`. */
export function snapshot(
  states: States,
  coord: string,
  ma: string | null | undefined,
  now: number,
): StartSnap {
  const one = (id: string): Snap => {
    const s = states?.[id];
    const a: Yaml = s?.attributes ?? {};
    return { title: a.media_title, cid: a.media_content_id, playing: s?.state === "playing" };
  };
  return { ...one(coord), ma: ma ? { id: ma, ...one(ma) } : null, t: now };
}

/** The room plays something new, or it was not playing, or a few seconds went by. */
export function isStarted(states: States, coord: string, before: StartSnap, now: number): boolean {
  const t = (id: string, b: Snap): boolean => {
    const s = states?.[id];
    if (s?.state !== "playing") return false;
    const a = s.attributes;
    return (
      a.media_content_id !== b.cid ||
      a.media_title !== b.title ||
      !b.playing ||
      now - before.t > 6000
    );
  };
  // through Music Assistant: its player says
  return before.ma
    ? t(before.ma.id, before.ma) && states?.[before.ma.id]?.attributes.app_id === "music_assistant"
    : t(coord, before);
}

/** What the snackbar says when Home Assistant refuses a command to `name`. */
export function failText(e: unknown, name: string): string {
  const msg = isYaml(e) && e.message ? text(e.message) : e ? text(e) : "";
  return /unavailable|timed? ?out|timeout|connect|refused|unreachable/i.test(msg) || !msg
    ? t("couldNotReach", { name })
    : `${name}: ${msg.split("\n", 1).join("").slice(0, 120)}`;
}

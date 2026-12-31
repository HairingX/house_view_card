/**
 * The chosen room's music as the Music page's bar and Now playing show it: what plays, its volume,
 * the stereo's state in words, a time of day, and the names of rooms and players.
 *
 * @packageDocumentation
 */

import type { HassLocale } from "../core/hass.ts";
import { list, nonEmpty, num, or, text, type Yaml } from "../core/values.ts";
import type { MusicConfig } from "../config/music.ts";
import {
  and,
  orBlank,
  type MusicModel,
  type MusicPerson,
  type States,
  type Stereo,
  type Unit,
} from "./music.ts";
import type { CtxEntry } from "./music-play.ts";
import { t } from "../core/i18n.ts";

/** A volume control: one room's (`r`), or a group's (`g`), which moves its rooms together. */
export interface Volume {
  readonly kind: "g" | "r";
  readonly key: string;
  readonly v: number | null;
  readonly muted: boolean;
  readonly name: string;
}

/** The chosen room's music, for the bar. */
export interface SelInfo {
  readonly id: string;
  readonly name: string;
  readonly names: readonly string[];
  readonly icons: readonly (string | null)[];
  title: string;
  by: string;
  from: string | null;
  readonly radio: boolean;
  who: MusicPerson | null;
  readonly pic: string | null;
  readonly playing: boolean;
  readonly paused: boolean;
  /** Whether it has a play/pause button. */
  pp: boolean;
  /** Whether it has previous and next. */
  skip: boolean;
  readonly vol: Volume | null;
  starting?: boolean;
}

/** A player's attributes, or none. */
export function attrsOf(states: States, id: string | null | undefined): Yaml {
  return (id ? states?.[id]?.attributes : undefined) ?? {};
}

/** The Sonos group or speaker an id names; the stereo is none. */
export function unitAt(md: MusicModel, id: string | undefined): Unit | null {
  return id === "stereo" ? null : md.unit(id);
}

/** The stereo's name, or a group's rooms. */
export function unitName(md: MusicModel | undefined, id: string): string {
  if (id === "stereo") return md?.stereo?.name ?? t("theStereo");
  const g = md?.unit(id);
  return g ? and(g.names) : t("theGroup");
}

/** Players' names, for a message: a room's, a speaker's, Home Assistant's, else the id. */
export function playerName(
  md: MusicModel | undefined,
  m: MusicConfig,
  states: States,
  id: unknown,
): string {
  const ids = list(id).map(text);
  return and(
    ids.map(
      (x) =>
        md?.rooms.find((r) => r.id === x)?.name ??
        nonEmpty(m.speakers.find((s) => s.entity === x)?.name) ??
        nonEmpty(states?.[x]?.attributes.friendly_name) ??
        x,
    ),
  );
}

/** The stereo's state in words. */
export function stereoState(st: Stereo): string {
  return !st.ok
    ? t("unavailable")
    : st.idle
      ? t("stereoIdle")
      : st.tv
        ? t("stereoTv")
        : st.on
          ? t("on")
          : t("off");
}

/** The playlist or station, else what was started here. */
export function fromOf(g: Unit, ctx: Readonly<Record<string, CtxEntry>>): string | null {
  return g.list ?? g.station ?? ctx[g.coord]?.n ?? null;
}

/** A group's volume: the average of its rooms', and whether every room is muted. */
export function groupVolume(
  states: States,
  members: readonly string[],
): { readonly v: number; readonly muted: boolean } {
  const vols = members.map((id) => num(attrsOf(states, id).volume_level) ?? 0);
  return {
    v: vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length),
    muted: members.every((id) => !!attrsOf(states, id).is_volume_muted),
  };
}

/** Each room's volume for a group's `target`: every room moves by the same share, so their balance stays. */
export function volumeTargets(
  states: States,
  members: readonly string[],
  target: number,
): { readonly id: string; readonly v: number }[] {
  const vols = members.map((id) => ({ id, v: num(attrsOf(states, id).volume_level) ?? 0 }));
  const avg = vols.reduce((a, x) => a + x.v, 0) / Math.max(1, vols.length);
  return vols.map((x) => ({ id: x.id, v: avg > 0.01 ? (x.v * target) / avg : target }));
}

/** Repeat's next setting: off, all, one, off. */
export function nextRepeat(r: string): string {
  return r === "off" ? "all" : r === "all" ? "one" : "off";
}

/** A time of day in Home Assistant's language and 12/24 hour setting. */
export function clockTime(t: number, locale: HassLocale | null): string {
  const l = locale ?? {};
  const h12 = l.time_format === "12" ? true : l.time_format === "24" ? false : undefined;
  return new Date(t).toLocaleTimeString(or(l.language, []), {
    hour: "2-digit",
    minute: "2-digit",
    ...(h12 !== undefined ? { hour12: h12 } : {}),
  });
}

/** The chosen room's music (`sel`), for the bar; null when it is gone. */
export function selInfo(
  md: MusicModel,
  sel: string | null,
  states: States,
  ctx: Readonly<Record<string, CtxEntry>>,
): SelInfo | null {
  if (sel === "stereo") {
    const st = md.stereo;
    if (!st) return null;
    const w = st.active && st.who.status === "known" && st.who.p ? st.who.p : null;
    return {
      id: "stereo",
      name: st.name,
      names: [st.name],
      icons: [st.icon],
      title: st.active ? st.title : stereoState(st),
      by: st.active ? st.by : "",
      from: st.active ? st.list : null,
      radio: false,
      who: w,
      pic: st.active ? st.pic : null,
      playing: st.playing,
      paused: st.paused,
      pp: st.active,
      skip: st.active && !!st.sp,
      vol: st.on
        ? { kind: "r", key: st.c.entity, v: st.vol, muted: st.muted, name: st.name }
        : null,
    };
  }
  const g = md.unit(sel);
  if (!g) return null;
  const A = (id: string): Yaml => attrsOf(states, id);
  const gv = groupVolume(states, g.members);
  const w = g.listed && g.who.status === "known" && g.who.p ? g.who.p : null;
  return {
    id: g.id,
    name: and(g.names),
    names: g.names,
    icons: g.icons,
    title: g.listed ? g.title : t("notPlaying"),
    by: g.listed ? g.by : "",
    from: g.listed ? fromOf(g, ctx) : null,
    radio: g.radio,
    who: w,
    pic: g.listed ? g.pic : null,
    playing: g.playing,
    paused: g.paused,
    pp: g.listed,
    skip: g.listed && !g.radio && !g.line,
    vol:
      g.members.length > 1
        ? { kind: "g", key: g.id, v: gv.v, muted: gv.muted, name: t("theGroup") }
        : {
            kind: "r",
            key: g.id,
            v: num(A(g.id).volume_level) ?? null,
            muted: !!A(g.id).is_volume_muted,
            name: orBlank(g.names[0]),
          },
  };
}

/**
 * What plays where, and whose music it is: the Music page's model of the Sonos rooms, the Google
 * speakers, the stereo and the people, from Home Assistant's state and `music:`.
 *
 * @packageDocumentation
 */

import type { AreaEntry, Hass, HassEntity } from "../core/hass.ts";
import { isLive } from "../core/hass.ts";
import { list, nonEmpty, num, or, str, strings, text, type Yaml } from "../core/values.ts";
import type { MusicConfig, MusicPersonConfig, MusicPlayer, MusicStereo } from "../config/music.ts";
import { t, type TextKey } from "../core/i18n.ts";

/** Home Assistant's states, before it has given any. */
export type States = Readonly<Record<string, HassEntity>> | undefined;

/** What the model remembers between two looks: when each stream was first seen. */
export interface MusicMemory {
  first?: Record<string, number>;
}

/** A person, with what Home Assistant knows of them. */
export type MusicPerson = MusicPersonConfig & {
  readonly name: string;
  /** Their picture, or null. */
  readonly pic: string | null;
  /** Their Home Assistant user, or null. */
  readonly user: string | null;
  /** The first letter of their name, for an avatar without a picture. */
  readonly ini: string;
};

/** Whose music plays, as far as it can be known. */
export interface Who {
  readonly p?: MusicPerson;
  readonly status: "known" | "checking" | "unknown" | "none";
  /** How it is known, or why not: connect, radio, spotify, sonos, line, other, ma. */
  readonly why?: string;
  /** When "Checking" turns into "Unknown". */
  readonly until?: number;
}

/** What a Sonos group or a speaker plays: the fields both have. */
interface UnitBase {
  /** The unit's id: its coordinator's media player. */
  readonly id: string;
  readonly coord: string;
  /** The media player that controls what plays: Music Assistant's while it plays its own queue. */
  ctl: string;
  readonly members: readonly string[];
  readonly names: readonly string[];
  readonly icons: readonly (string | null)[];
  readonly st: HassEntity | undefined;
  playing: boolean;
  paused: boolean;
  /** It plays, or is paused with something to play. */
  listed: boolean;
  /** It plays, or was paused a moment ago: in use. */
  active: boolean;
  title: string;
  artist: string;
  by: string;
  list: string | null;
  station: string | null;
  pic: string | null;
  radio: boolean;
  connect: boolean;
  line: boolean;
  dur: number;
  pos: number | null;
  posAt: number | null;
  shuffle: boolean;
  repeat: string;
  qpos: number | null;
  qsize: number | null;
  who: Who;
  /** Music Assistant's player for it, or null. */
  readonly maId: string | null;
  /** Music Assistant's player while it plays its own queue there. */
  ma?: string;
}

/** A Sonos group: its rooms and what its coordinator plays. */
export interface Group extends UnitBase {
  readonly spk?: undefined;
}

/** A Google or Cast speaker, a unit of its own. */
export interface Speaker extends UnitBase {
  readonly spk: true;
  readonly c: MusicPlayer;
  readonly name: string;
  readonly icon: string | null;
  readonly ok: boolean;
  sub: string;
}

/** A Sonos group or a speaker. */
export type Unit = Group | Speaker;

/** A room as the configuration lists it, with the group it is in. */
export interface MusicRoom {
  readonly id: string;
  readonly name: string;
  readonly icon: string | null;
  readonly ok: boolean;
  readonly st: HassEntity | undefined;
  /** Its group, while that has music. */
  readonly g: Unit | null;
  /** Its group, while that is in use. */
  readonly busy: Unit | null;
}

/** The stereo: on or off, what plays, and whose Spotify can play there. */
export interface Stereo {
  readonly id: "stereo";
  readonly c: MusicStereo;
  readonly name: string;
  readonly icon: string | null;
  readonly st: HassEntity | undefined;
  readonly ok: boolean;
  readonly on: boolean;
  readonly music: boolean;
  /** On, on an input that is no music: the TV uses it. */
  readonly tv: boolean;
  readonly playing: boolean;
  readonly paused: boolean;
  readonly active: boolean;
  readonly idle: boolean;
  readonly title: string;
  readonly artist: string;
  readonly by: string;
  readonly list: string | null;
  readonly pic: string | null;
  /** The Spotify player that plays there, or null. */
  readonly sp: string | null;
  readonly src: unknown;
  readonly who: Who;
  readonly vol: number | null;
  readonly muted: boolean;
  /** For each person with Spotify, the stereo's name in their Spotify's devices, or null. */
  readonly reach: Readonly<Record<string, string | null>>;
}

/** Everything the Music page shows, at one moment. */
export interface MusicModel {
  readonly now: number;
  readonly people: readonly MusicPerson[];
  readonly groups: readonly Group[];
  readonly listed: readonly Group[];
  readonly active: readonly Group[];
  readonly groupOf: Readonly<Record<string, Unit>>;
  readonly rooms: readonly MusicRoom[];
  /** The speakers that play now. */
  readonly speakers: readonly Speaker[];
  /** Every speaker. */
  readonly spk: readonly Speaker[];
  /** A Sonos group or a speaker, by its id. */
  unit(id: string | null | undefined): Unit | null;
  readonly stereo: Stereo | null;
  /** How many places play. */
  readonly count: number;
  /** The people whose music plays. */
  readonly avatars: readonly MusicPerson[];
  readonly stereoName: string;
}

/** Sonos streams with no account behind them: no seek, skip or queue. */
const RADIO = /^(x-sonosapi-(stream|radio|hls)|x-rincon-mp3radio|aac:|hls-radio|x-sonosprog-http)/;

/** States of a receiver that is off. */
export const OFF = ["off", "standby", "unavailable", "unknown"];

/** The Spotify library's folders offered: id, name, icon. */
export const SP_CATS = [
  ["current_user_playlists", "spPlaylists", "tile"],
  ["current_user_saved_tracks", "spLiked", "heart"],
  ["current_user_recently_played", "spRecent", "history"],
  ["current_user_saved_albums", "spAlbums", "album"],
  ["current_user_top_tracks", "spTop", "star"],
] as const;

/** The Spotify folder of liked songs. */
export const LIKED = "current_user_saved_tracks";

/** A name and its possessive: Alex' Spotify, Sam's Spotify. */
export function poss(n: string): string {
  return new RegExp(`[${t("possessiveBare")}]$`, "i").test(n)
    ? t("possessiveApostrophe", { name: n })
    : t("possessive", { name: n });
}

/** Names as a sentence lists them: a, b and c. */
export function and(xs: readonly string[]): string {
  return xs.length < 2
    ? xs.join("")
    : t("and", { list: xs.slice(0, -1).join(", "), last: xs.slice(-1).join("") });
}

/** Names joined with a plus. */
export function plus(xs: readonly string[]): string {
  return xs.join(" + ");
}

/** A string that may be missing, as a string: joining takes no branch for a missing one. */
export function orBlank(v: string | undefined): string {
  return [v].join("");
}

/** Seconds as m:ss, or h:mm:ss. */
export function mmss(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(or(seconds, 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const x = String(s % 60).padStart(2, "0");
  return h ? `${String(h)}:${String(m).padStart(2, "0")}:${x}` : `${String(m)}:${x}`;
}

/** A Spotify URI from Home Assistant's media browser id (spotify://<account>/spotify:playlist:x). */
export function spUri(id: unknown): string {
  return text(or(id, "")).replace(/^spotify:\/\/[^/]*\//, "");
}

/** What a Spotify item is: track, playlist, album, artist, or a folder. */
export function spType(it: { readonly media_content_type?: unknown } | null | undefined): string {
  return text(or(it?.media_content_type, "")).replace("spotify://", "");
}

const SP_TYPES: Readonly<Record<string, TextKey | undefined>> = {
  playlist: "spPlaylist",
  album: "spAlbum",
  track: "spTrack",
  artist: "spArtist",
};

/** The kind of a Spotify item in words, capitalised: Spotify's own word for a kind not known. */
export function spTypeName(
  it: { readonly media_content_type?: unknown } | null | undefined,
): string {
  const type = spType(it);
  const key = SP_TYPES[type];
  return key ? t(key) : type.replace(/^./, (x) => x.toUpperCase());
}

/** A Spotify URI as a share link, which Sonos and Music Assistant both play. */
export function spLink(uri: string): string {
  return uri.replace(/^spotify:(\w+):(\w+)$/, "https://open.spotify.com/$1/$2");
}

/**
 * A path from `music:` (path, back): one that starts with a slash as it is, else relative to the
 * dashboard the address is on (`pathname`): music is /<dashboard>/music, nothing its first view.
 */
export function musicPath(p: string, pathname: string): string {
  if (p.startsWith("/")) return p;
  const d = or(pathname.split("/")[1], "lovelace");
  return `/${d}${p ? "/" + p : ""}`;
}

const resolved = new WeakMap<MusicConfig, { key: unknown; res: MusicConfig }>();

/**
 * The rooms and speakers in use: exactly those listed, in their order, less any excluded and any
 * Home Assistant has deleted; one that is only offline stays. Music Assistant's player for each is
 * the one its `assistant:` names. The same configuration and registry give the same object.
 */
export function resolveMusic(h: Hass | null | undefined, m: MusicConfig): MusicConfig {
  if (!h) return m;
  const reg = h.entities ?? null;
  const cached = resolved.get(m);
  if (cached?.key === reg) return cached.res;
  const ex = new Set(m.exclude);
  const known = reg && Object.keys(reg).length ? reg : null;
  const there = (id: string): boolean => !known || !!known[id] || !!h.states[id];
  const pick = (players: readonly MusicPlayer[]): MusicPlayer[] =>
    players.filter((r) => !ex.has(r.entity) && there(r.entity));
  const rooms = pick(m.rooms);
  const speakers = pick(m.speakers);
  const ma: Record<string, string> = {};
  if (m.assistant)
    for (const r of [...rooms, ...speakers])
      if (typeof r.assistant === "string") ma[r.entity] = r.assistant;
  const res: MusicConfig = { ...m, rooms, speakers, ma };
  resolved.set(m, { key: reg, res });
  return res;
}

/** Every entity the Music page and the Music link read. */
export function musicEntities(m: MusicConfig | null): string[] {
  if (!m) return [];
  return [
    ...m.rooms.map((r) => r.entity),
    ...m.speakers.map((s) => s.entity),
    ...Object.values(m.ma ?? {}),
    m.stereo?.entity,
    m.stereo?.tv,
    ...m.people.flatMap((p) => [p.person, p.spotify]),
  ].filter((x): x is string => typeof x === "string" && x !== "");
}

/** An attribute as a string that is not empty, or null. */
function s(a: Yaml, key: string): string | null {
  return nonEmpty(a[key]);
}

/** The artist and the album, each when it is no repeat of the title. */
function artistLine(a: Yaml): string {
  return [a.media_artist, a.media_album_name]
    .filter((x) => x && x !== a.media_title)
    .map(String)
    .join(" · ");
}

function posAt(a: Yaml): number | null {
  return a.media_position_updated_at ? Date.parse(text(a.media_position_updated_at)) : null;
}

/** What plays where and whose it is, now. `mem` keeps what must outlive one look. */
export function musicModel(h: Hass, m0: MusicConfig, mem: MusicMemory = {}): MusicModel {
  const m = resolveMusic(h, m0);
  const S = h.states;
  const now = Date.now();
  const A = (id: string | null | undefined): Yaml => S[text(id)]?.attributes ?? {};
  mem.first = mem.first ?? {};
  if (Object.keys(mem.first).length > 300) mem.first = {};
  const first = mem.first;
  const people: MusicPerson[] = m.people.map((p) => {
    const a = A(p.person);
    const name = nonEmpty(p.name) ?? s(a, "friendly_name") ?? p.person.split(".")[1] ?? "";
    return {
      ...p,
      name,
      pic: s(a, "entity_picture"),
      user: s(a, "user_id"),
      ini: name.slice(0, 1).toUpperCase(),
    };
  });
  const byAcc = new Map(people.filter((p) => p.account).map((p) => [p.account, p] as const));
  const rc = new Map(m.rooms.map((r) => [r.entity, r] as const));
  const nm = (id: string): string => nonEmpty(rc.get(id)?.name) ?? s(A(id), "friendly_name") ?? id;
  // where it plays: the icon of the room's area (the entity's own, else its device's), or icon:
  const areaOf = (id: string): AreaEntry | null => {
    const e = h.entities?.[id];
    const a = or(e?.area_id, e?.device_id ? h.devices?.[e.device_id]?.area_id : undefined);
    return a ? (h.areas?.[a] ?? null) : null;
  };
  const iconOf = (c: Yaml & { readonly entity: string }): string | null =>
    nonEmpty(c.icon) ?? nonEmpty(areaOf(c.entity)?.icon) ?? null;
  const sc = m.stereo;
  const stA = sc ? A(sc.entity) : {};
  const stereoName = sc ? (nonEmpty(sc.name) ?? s(stA, "friendly_name") ?? t("stereo")) : "";
  // the stereo's name in Spotify's devices: spotify_name, or one with the first word of its name
  const isStereo = (sc: MusicStereo, name: unknown): boolean => {
    if (!name) return false;
    const n = text(name).toLowerCase();
    if (sc.spotify_name) return n === text(sc.spotify_name).toLowerCase();
    const k = (str(stA.friendly_name) ?? "").split(/\s+/)[0]?.toLowerCase();
    return !!k && k.length > 2 && n.includes(k);
  };
  const spOn = (match: (source: unknown) => boolean): MusicPerson | undefined =>
    people.find((p) => {
      const st = p.spotify ? S[p.spotify] : undefined;
      return (
        !!st && (st.state === "playing" || st.state === "paused") && match(st.attributes.source)
      );
    });
  const whoOf = (
    key: string,
    id: string,
    src: unknown,
    names: readonly unknown[],
    radio: boolean,
    fresh: boolean,
  ): Who => {
    if (src === "Spotify Connect" || id.startsWith("x-sonos-vli:")) {
      // started from a phone: only that person's Spotify knows, and it polls every 30 s
      const p = spOn((x) => names.includes(x));
      if (p) return { p, status: "known", why: "connect" };
      if (!fresh) return { status: "unknown", why: "connect" };
      const k = `${key}|${id}`;
      const t = first[k] ?? now;
      first[k] = t;
      return now - t < m.checking_seconds * 1000
        ? { status: "checking", why: "connect", until: t + m.checking_seconds * 1000 }
        : { status: "unknown", why: "connect" };
    }
    if (radio) return { status: "unknown", why: "radio" };
    // a Sonos favorite or the Sonos app: the account number is in what plays
    const sn = /[?&]sn=(\d+)/.exec(id)?.[1];
    const p = sn ? byAcc.get(sn) : undefined;
    if (p) return { p, status: "known", why: /spotify/i.test(id) ? "spotify" : "sonos" };
    if (src === "TV" || src === "Line-in") return { status: "none", why: "line" };
    return { status: "unknown", why: "other" };
  };
  // Music Assistant playing its own queue on a player: what plays, and the controls, come from it
  const maOn = (id: string): HassEntity | null => {
    const x = m.ma?.[id];
    const st = x ? S[x] : undefined;
    return st &&
      ["playing", "paused", "buffering"].includes(st.state) &&
      st.attributes.app_id === "music_assistant"
      ? st
      : null;
  };
  const fromMa = (g: UnitBase, ms: HassEntity): void => {
    const b = ms.attributes;
    Object.assign(g, {
      ma: ms.entity_id,
      ctl: ms.entity_id,
      title: s(b, "media_title") ?? g.title,
      by: s(b, "media_artist") ?? "",
      artist: artistLine(b),
      list: null,
      station: null,
      radio: false,
      connect: false,
      line: false,
      pic: s(b, "entity_picture") ?? g.pic,
      dur: Number(b.media_duration) || 0,
      pos: num(b.media_position) ?? null,
      posAt: posAt(b),
      shuffle: !!b.shuffle,
      repeat: s(b, "repeat") ?? "off",
      who: { status: "unknown", why: "ma" },
    });
    if (ms.state === "playing" || ms.state === "buffering") {
      g.playing = true;
      g.paused = false;
    } else if (!g.playing) g.paused = true;
    g.listed = g.playing || g.paused;
    g.active = g.active || g.listed;
  };
  const groups: Group[] = [];
  const groupOf: Record<string, Unit> = {};
  const seen = new Set<string>();
  for (const r of m.rooms) {
    if (seen.has(r.entity)) continue;
    const st = S[r.entity];
    if (!isLive(st)) continue;
    const gm = strings(st.attributes.group_members);
    // the coordinator, the first of group_members, holds what the group plays
    const coord = gm[0] ?? r.entity;
    const coordSt = S[coord];
    const cs = isLive(coordSt) ? coordSt : st;
    const a = cs.attributes;
    // in the order of the configuration, and the room itself whatever group_members says
    const players = m.rooms.filter(
      (q) => (q === r || gm.includes(q.entity)) && isLive(S[q.entity]),
    );
    const members = players.map((q) => q.entity);
    members.forEach((id) => seen.add(id));
    const id = s(a, "media_content_id") ?? "";
    const radio = RADIO.test(id) || !!a.media_channel;
    const playing = cs.state === "playing";
    const paused = cs.state === "paused" && !!a.media_title;
    const since = now - Date.parse(cs.last_changed || "0");
    const names = members.map(nm);
    const g: Group = {
      id: coord,
      coord,
      ctl: coord,
      members,
      names,
      icons: players.map(iconOf),
      st: cs,
      playing,
      paused,
      listed: playing || paused,
      active: playing || (paused && since < m.paused_minutes * 60000),
      title: s(a, "media_title") ?? s(a, "media_channel") ?? s(a, "source") ?? "",
      artist: artistLine(a),
      by: s(a, "media_artist") ?? "",
      list: s(a, "media_playlist"),
      station:
        radio && a.media_channel && a.media_channel !== a.media_title
          ? text(a.media_channel)
          : null,
      pic: s(a, "entity_picture"),
      radio,
      connect: a.source === "Spotify Connect" || id.startsWith("x-sonos-vli:"),
      line: a.source === "TV" || a.source === "Line-in",
      dur: Number(a.media_duration) || 0,
      pos: num(a.media_position) ?? null,
      posAt: posAt(a),
      shuffle: !!a.shuffle,
      repeat: s(a, "repeat") ?? "off",
      qpos: num(a.queue_position) ?? null,
      qsize: num(a.queue_size) ?? null,
      who: { status: "none" },
      maId: m.ma?.[coord] ?? null,
    };
    if (g.listed)
      g.who = whoOf(
        coord,
        id,
        a.source,
        members.map((x) => A(x).friendly_name).concat(names),
        radio,
        g.active,
      );
    // Spotify Connect: the person's Spotify knows the playlist
    if (!g.list && g.connect && g.who.p?.spotify) g.list = s(A(g.who.p.spotify), "media_playlist");
    const ms = maOn(coord);
    if (ms) fromMa(g, ms);
    groups.push(g);
    for (const x of members) groupOf[x] = g;
  }
  const rooms: MusicRoom[] = m.rooms.map((r) => {
    const st = S[r.entity];
    const g = groupOf[r.entity];
    return {
      id: r.entity,
      name: nm(r.entity),
      icon: iconOf(r),
      ok: isLive(st),
      st,
      g: g?.listed ? g : null,
      busy: g?.active ? g : null,
    };
  });
  // speakers: each like a room of its own. One with a Music Assistant player is a place to play
  // music; one without shows only while it plays (or is paused), to stop it.
  const spkAll: Speaker[] = m.speakers.map((c) => {
    const st = S[c.entity];
    const a: Yaml = st?.attributes ?? {};
    const name = nonEmpty(c.name) ?? s(a, "friendly_name") ?? c.entity;
    const icon = iconOf(c);
    const playing = st?.state === "playing";
    const paused = st?.state === "paused";
    const u: Speaker = {
      id: c.entity,
      coord: c.entity,
      ctl: c.entity,
      c,
      spk: true,
      maId: m.ma?.[c.entity] ?? null,
      members: [c.entity],
      names: [name],
      icons: [icon],
      name,
      icon,
      st,
      ok: isLive(st),
      playing,
      paused,
      listed: playing || paused,
      active: playing || paused,
      title: s(a, "media_title") ?? s(a, "app_name") ?? t("playing"),
      by: s(a, "media_artist") ?? "",
      artist: artistLine(a),
      sub: s(a, "media_artist") ?? "",
      list: null,
      station: null,
      pic: s(a, "entity_picture"),
      radio: false,
      connect: false,
      line: false,
      dur: Number(a.media_duration) || 0,
      pos: num(a.media_position) ?? null,
      posAt: posAt(a),
      shuffle: !!a.shuffle,
      repeat: s(a, "repeat") ?? "off",
      qpos: null,
      qsize: null,
      who: { status: "none" },
    };
    const ms = maOn(c.entity);
    if (ms) {
      fromMa(u, ms);
      u.sub = u.by;
    }
    groupOf[c.entity] = u;
    return u;
  });
  const spk = spkAll.filter((x) => x.playing || x.paused);
  // a Cast group plays: its members report the same thing, and one row is enough
  const castGroups = spk.filter((x) => x.c.group);
  const speakers = spk.filter((x) => !!x.c.group || !castGroups.some((g) => g.title === x.title));
  let stereo: Stereo | null = null;
  if (sc) {
    const st = S[sc.entity];
    const a: Yaml = st?.attributes ?? {};
    const on = !!st && !OFF.includes(st.state);
    const music = on && sc.music_sources.includes(a.source);
    const sp = spOn((x) => isStereo(sc, x));
    const spa: Yaml = sp ? A(sp.spotify) : {};
    const spSt = sp?.spotify ? S[sp.spotify]?.state : null;
    const playing = music && (st.state === "playing" || spSt === "playing");
    const paused = music && !playing && (st.state === "paused" || spSt === "paused");
    const src = a.source;
    stereo = {
      id: "stereo",
      c: sc,
      name: stereoName,
      icon: iconOf(sc),
      st,
      ok: isLive(st),
      on,
      music,
      tv: on && !music,
      playing,
      paused,
      active: playing || paused,
      idle: music && !playing && !paused,
      title: s(spa, "media_title") ?? s(a, "media_title") ?? s(a, "source") ?? "",
      artist: [
        s(spa, "media_artist") ?? a.media_artist,
        s(spa, "media_album_name") ?? a.media_album_name,
      ]
        .filter(Boolean)
        .map(String)
        .join(" · "),
      by: s(spa, "media_artist") ?? s(a, "media_artist") ?? "",
      list: s(spa, "media_playlist"),
      pic: s(spa, "entity_picture") ?? s(a, "entity_picture"),
      sp: sp?.spotify ?? null,
      src,
      who: sp
        ? { p: sp, status: "known", why: "connect" }
        : music
          ? { status: "unknown", why: src === sc.spotify_source ? "connect" : "radio" }
          : { status: "none" },
      vol: num(a.volume_level) ?? null,
      muted: !!a.is_volume_muted,
      // whose Spotify can play there now: Spotify starts music only on a device the account sees
      reach: Object.fromEntries(
        people
          .filter((p) => p.spotify)
          .map((p) => [
            p.person,
            list(A(p.spotify).source_list)
              .filter((x): x is string => typeof x === "string")
              .find((x) => isStereo(sc, x)) ?? null,
          ]),
      ),
    };
  }
  const count =
    groups.filter((g) => g.playing).length +
    speakers.filter((x) => x.playing).length +
    (stereo?.playing ? 1 : 0);
  const avatars: MusicPerson[] = [];
  for (const w of [
    ...groups.filter((g) => g.playing).map((g) => g.who),
    stereo?.playing ? stereo.who : null,
  ])
    if (w?.p && !avatars.includes(w.p)) avatars.push(w.p);
  const unit = (id: string | null | undefined): Unit | null =>
    groups.find((g) => g.id === id) ?? spkAll.find((u) => u.id === id) ?? null;
  return {
    now,
    people,
    groups,
    listed: groups.filter((g) => g.listed),
    active: groups.filter((g) => g.active),
    groupOf,
    rooms,
    speakers,
    spk: spkAll,
    unit,
    stereo,
    count,
    avatars,
    stereoName,
  };
}

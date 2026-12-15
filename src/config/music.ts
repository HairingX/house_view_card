/**
 * The Music page's configuration, `music:` in the YAML: its rooms, speakers, stereo and people,
 * read, checked and given their defaults.
 *
 * @packageDocumentation
 */

import {
  isYaml,
  list,
  nonEmpty,
  num,
  or,
  str,
  strings,
  text,
  yaml,
  type Yaml,
} from "../core/values.ts";

/** A Sonos room or a Google speaker, as `rooms:` and `speakers:` list them. */
export type MusicPlayer = Yaml & {
  /** Its media player. */
  readonly entity: string;
};

/** The AV receiver, `stereo:`. */
export type MusicStereo = Yaml & {
  /** Its media player. */
  readonly entity: string;
  /** The receiver's inputs that play music; any other input means the TV is using it. */
  readonly music_sources: readonly unknown[];
  /** The input that plays Spotify Connect. */
  readonly spotify_source: unknown;
};

/** A person whose music can play: `people:`. */
export type MusicPersonConfig = Yaml & {
  /** Their person entity. */
  readonly person: string;
  /** Their own Spotify player, or null. */
  readonly spotify: string | null;
  /** Their Sonos account number, as a string, or null. */
  readonly account: string | null;
};

/** What Spotify may play through. */
export type PlayThrough = "assistant" | "sonos";

/** The Music page's configuration. */
export interface MusicConfig {
  /** Where the Music page is: a path, or relative to the dashboard the card is on. */
  readonly path: string | null;
  /** Where the Music page goes back to. */
  readonly back: string | null;
  readonly rooms: readonly MusicPlayer[];
  readonly speakers: readonly MusicPlayer[];
  /** Players to leave out. */
  readonly exclude: readonly string[];
  /** What Spotify may play through; the first is the default. */
  readonly play_through: readonly PlayThrough[];
  /** Whether Music Assistant is used at all. */
  readonly assistant: boolean;
  readonly stereo: MusicStereo | null;
  readonly people: readonly MusicPersonConfig[];
  /** Whose account each Sonos favourite plays from, by the favourite's name. */
  readonly favourites: Yaml;
  /** The person whose Spotify Sonos plays links with. */
  readonly link_account: string | null;
  /** What Stop all music stops: rooms, speakers, stereo. */
  readonly stop_all: readonly string[];
  /** How long a paused room still counts as in use. */
  readonly paused_minutes: number;
  /** The sleep timer's choices. */
  readonly sleep_minutes: readonly number[];
  /** How long "Checking" shows before "Unknown", for Spotify Connect. */
  readonly checking_seconds: number;
  /** Music Assistant's player for each room and speaker that has one, once resolved. */
  readonly ma?: Readonly<Record<string, string>>;
}

/** The receiver's inputs that play music, unless the YAML says otherwise. */
const MUSIC_SOURCES = ["Spotify", "NET RADIO", "AirPlay", "SERVER", "USB", "Bluetooth"];

function players(value: unknown): MusicPlayer[] {
  return list(value)
    .map((r) => (typeof r === "string" ? { entity: r } : r))
    .filter((r): r is MusicPlayer => isYaml(r) && typeof r.entity === "string" && r.entity !== "");
}

/**
 * What Spotify may play through: Music Assistant and Sonos itself, both by default with Music
 * Assistant first; `assistant: false` means Sonos only.
 */
function playThrough(c: Yaml): { play_through: PlayThrough[]; assistant: boolean } {
  const key = (x: unknown): string => {
    const k = text(or(x, ""))
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    return k === "musicassistant" || k === "ma" ? "assistant" : k;
  };
  const given = or(c.play_through, c.assistant === false ? ["sonos"] : ["assistant", "sonos"]);
  const pt = [
    ...new Set(
      list(given)
        .map(key)
        .filter((x): x is PlayThrough => x === "assistant" || x === "sonos"),
    ),
  ];
  const through: PlayThrough[] = pt.length ? pt : ["assistant", "sonos"];
  return { play_through: through, assistant: through.includes("assistant") };
}

function stereo(value: unknown): MusicStereo | null {
  const st = typeof value === "string" ? { entity: value } : value;
  if (!isYaml(st) || typeof st.entity !== "string" || st.entity === "") return null;
  const { music_sources, spotify_source } = st;
  return {
    ...st,
    entity: st.entity,
    music_sources: music_sources === undefined ? MUSIC_SOURCES : list(music_sources),
    spotify_source: spotify_source === undefined ? "Spotify" : spotify_source,
  };
}

/** The Music page's configuration read from `music:`, or null when there is none. */
export function normMusic(value: unknown): MusicConfig | null {
  if (!isYaml(value)) return null;
  const c = value;
  return {
    path: nonEmpty(c.path),
    back: nonEmpty(c.back),
    rooms: players(c.rooms),
    speakers: players(c.speakers),
    exclude: strings(c.exclude),
    ...playThrough(c),
    stereo: stereo(c.stereo),
    people: list(c.people)
      .filter(isYaml)
      .filter((p) => typeof p.person === "string" && p.person !== "")
      .map((p) => ({
        ...p,
        person: String(p.person),
        spotify: nonEmpty(p.spotify),
        account:
          p.sonos_account === undefined || p.sonos_account === null ? null : text(p.sonos_account),
      })),
    favourites: yaml(c.favourites),
    link_account: nonEmpty(c.link_account),
    stop_all: c.stop_all ? strings(c.stop_all) : ["rooms", "speakers"],
    paused_minutes: num(c.paused_minutes) ?? 30,
    sleep_minutes: c.sleep_minutes
      ? list(c.sleep_minutes).filter((m): m is number => typeof m === "number")
      : [15, 30, 45, 60, 120],
    checking_seconds: num(c.checking_seconds) ?? 45,
  };
}

/** The name the YAML gives a player, a person or the stereo, or null. */
export function nameOf(c: Yaml | null | undefined): string | null {
  return nonEmpty(c?.name);
}

/** The icon the YAML gives a player or the stereo, or null. */
export function iconOf(c: Yaml | null | undefined): string | null {
  return nonEmpty(c?.icon);
}

/** A string field of a player, a person or the stereo, or undefined. */
export function field(c: Yaml | null | undefined, key: string): string | undefined {
  return str(c?.[key]);
}

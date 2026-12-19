/**
 * A person's Spotify library on the Music page: its folders and items as Home Assistant's media
 * browser gives them, what a tap plays, and where Play next and Add to queue add to.
 *
 * @packageDocumentation
 */

import type { Hass, HassMessage } from "../core/hass.ts";
import { isYaml, nonEmpty, or, str, text, type Yaml } from "../core/values.ts";
import type { MusicPersonConfig } from "../config/music.ts";
import { LIKED, orBlank, spType, spUri, type MusicModel, type MusicPerson } from "./music.ts";
import type { Plan, SpPath } from "./music-play.ts";
import { unitName } from "./music-now.ts";

/** An item of Home Assistant's media browser. */
export interface BrowseItem {
  readonly title: string;
  readonly media_content_id: string;
  readonly media_content_type: string;
  readonly media_class: string;
  readonly can_play: boolean;
  readonly can_expand: boolean;
  readonly thumbnail: string | null;
}

/** A folder of the library as it was read: loading, failed with a message, or its items. */
export interface SpCache {
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly msg?: string;
  readonly items: readonly BrowseItem[];
  readonly at: number;
}

/** A selection of Spotify music to play or add. */
export interface SpSel {
  /** The control that plays it, for its spinner. */
  readonly key: string;
  readonly title: string;
  readonly uris: readonly string[];
  readonly type: string;
  readonly it?: BrowseItem;
  /** The whole list that is open. */
  readonly all?: boolean;
  /** The Spotify context that plays it as one: the liked songs. */
  readonly ctx?: string | null;
  /** Music Assistant's playlist of it: the person's liked songs. */
  readonly ma?: string | null;
}

/** Where Play next and Add to queue add to. */
export interface QueueTarget {
  readonly kind: "spotify" | "ma" | "sonos";
  readonly ent: string;
  readonly name: string;
}

/** An item of the media browser's answer. */
export function browseItem(v: Yaml): BrowseItem {
  return {
    title: str(v.title) ?? "",
    media_content_id: str(v.media_content_id) ?? "",
    media_content_type: str(v.media_content_type) ?? "",
    media_class: str(v.media_class) ?? "",
    can_play: v.can_play === true,
    can_expand: v.can_expand === true,
    thumbnail: nonEmpty(v.thumbnail),
  };
}

/**
 * What a tap, Play or a menu plays from the folder `top` holding `items`. One item: a song,
 * playlist, album or artist. `list`: a song in a list of songs and the songs after it, as Spotify
 * plays a list from the song tapped. `whole`: the list itself, for Play and Shuffle; an opened
 * playlist or album is itself.
 */
export function spSelection(
  top: SpPath,
  items: readonly BrowseItem[],
  person: MusicPersonConfig | undefined,
  i: number,
  list?: boolean,
  whole?: boolean,
): SpSel | null {
  const it = items[i];
  if (!list)
    return it?.can_play
      ? {
          key: spUri(it.media_content_id),
          title: it.title,
          uris: [spUri(it.media_content_id)],
          type: spType(it),
          it,
        }
      : null;
  if (whole && top.play)
    return {
      key: top.id,
      title: top.n,
      uris: [spUri(top.id)],
      type: spType({ media_content_type: top.type }),
      all: true,
    };
  const songs = items.slice(i).filter((x) => x.can_play && spType(x) === "track");
  if (!songs.length) return null;
  // liked songs: Spotify plays them all as one; Music Assistant from the person's liked_songs
  const liked = whole && top.id === LIKED;
  return {
    key: whole ? top.id : spUri(it?.media_content_id),
    title: whole ? top.n : orBlank(it?.title),
    uris: songs.map((x) => spUri(x.media_content_id)),
    type: "track",
    all: !!whole,
    ctx: liked ? LIKED : null,
    ma: liked ? nonEmpty(person?.liked_songs) : null,
  };
}

/**
 * What Play next and Add to queue add to: what plays (or is paused) where `pl` plays now, through
 * what plays it: Music Assistant's queue, Sonos's queue (Spotify links, when `sonosLink` says the
 * person's links play there), or a person's Spotify (Spotify Connect: songs only, at the end).
 */
export function queueTarget(md: MusicModel, pl: Plan, sonosLink: boolean): QueueTarget | null {
  if (pl.target === "stereo") {
    const st = md.stereo;
    return st?.active && st.sp ? { kind: "spotify", ent: st.sp, name: st.name } : null;
  }
  const u =
    pl.target === "speaker"
      ? md.unit(pl.spk)
      : [...pl.rooms].map((id) => md.groupOf[id]).find((g) => g?.listed);
  if (!u?.listed || u.radio || u.line) return null;
  const name = unitName(md, u.id);
  if (u.ma) return { kind: "ma", ent: u.ma, name };
  if (u.connect) return u.who.p?.spotify ? { kind: "spotify", ent: u.who.p.spotify, name } : null;
  return !u.spk && sonosLink ? { kind: "sonos", ent: u.coord, name } : null;
}

/** The person's Spotify account in Home Assistant; spotify_entry: in the YAML wins. */
export function spEntry(h: Hass | undefined, person: MusicPerson): string | null {
  const e = person.spotify ? h?.entities?.[person.spotify] : undefined;
  const d = e?.device_id ? h?.devices?.[e.device_id] : null;
  return (
    nonEmpty(person.spotify_entry) ??
    nonEmpty(d?.primary_config_entry) ??
    nonEmpty(d?.config_entries?.[0]) ??
    null
  );
}

/**
 * The message that browses the folder `top` of `spotify`'s library: through a Sonos room (`via`)
 * with the account's `entry` when both are known, else through the person's Spotify player.
 */
export function spBrowse(
  spotify: string,
  top: SpPath,
  entry: string | null,
  via: string | undefined,
): HassMessage {
  // Home Assistant's Spotify player browses only while that account plays something; a Sonos
  // room browses every Spotify account at any time, so the library goes through one
  return entry && via
    ? {
        type: "media_player/browse_media",
        entity_id: via,
        media_content_type: top.type,
        media_content_id: top.id.startsWith("spotify://") ? top.id : `spotify://${entry}/${top.id}`,
      }
    : {
        type: "media_player/browse_media",
        entity_id: spotify,
        media_content_id: top.id,
        media_content_type: top.type,
      };
}

/** What a failed browse says, on one line. */
export function spError(e: unknown): string {
  const why = isYaml(e) ? or(e.message, e.code) : e;
  return text(or(why, "")).split("\n", 1).join("").slice(0, 160);
}

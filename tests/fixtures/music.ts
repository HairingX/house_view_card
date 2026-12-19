/**
 * A made-up house with music for the Music page's tests: Sonos rooms, Google speakers, a stereo and
 * two people with Spotify, and a Home Assistant that plays along: a service call changes the
 * states as the players would, and the page is given Home Assistant anew.
 *
 * @packageDocumentation
 */

import { idleUi } from "../../src/config/card.ts";
import { vi } from "vitest";
import type { Hass, HassEntity, HassMessage } from "../../src/core/hass.ts";
import { normMusic, type MusicConfig } from "../../src/config/music.ts";
import { musicModel, type MusicModel } from "../../src/model/music.ts";
import { MusicPage } from "../../src/ui/music/page.ts";
import { entity } from "./hass.ts";

/** The Sonos rooms, in the order the configuration lists them. */
export const KITCHEN = "media_player.kitchen";
export const LOUNGE = "media_player.lounge";
export const PORCH = "media_player.porch";
export const STUDY = "media_player.study";
/** Music Assistant's player for the kitchen. */
export const KITCHEN_MA = "media_player.kitchen_ma";
/** A Google speaker with a Music Assistant player, and one without. */
export const DEN = "media_player.den_speaker";
export const DEN_MA = "media_player.den_speaker_ma";
export const HALL = "media_player.hall_display";
/** The AV receiver. */
export const RECEIVER = "media_player.receiver";
export const ALEX = "person.alex";
export const SAM = "person.sam";
export const SP_ALEX = "media_player.spotify_alex";
export const SP_SAM = "media_player.spotify_sam";

/** The Sonos favorites every room lists. */
export const FAVOURITES = ["Morning Mix", "Jazz FM", "Sam Hits", "Line-in"];

/** `music:` for the house. */
export const MUSIC: Record<string, unknown> = {
  back: "house",
  rooms: [
    { entity: KITCHEN, assistant: KITCHEN_MA },
    LOUNGE,
    PORCH,
    { entity: STUDY, name: "Study" },
  ],
  speakers: [{ entity: DEN, assistant: DEN_MA }, HALL],
  stereo: { entity: RECEIVER },
  people: [
    { person: ALEX, spotify: SP_ALEX, sonos_account: 3 },
    { person: SAM, spotify: SP_SAM, sonos_account: "5" },
  ],
  favorites: { "Morning Mix": ALEX, "Sam Hits": SAM, "Jazz FM": "shared" },
  link_account: ALEX,
  stop_all: ["rooms", "speakers", "stereo"],
};

/** A Sonos room with nothing playing. */
export function room(name: string, more: Readonly<Record<string, unknown>> = {}): StateEntry {
  return [
    "idle",
    {
      friendly_name: name,
      source_list: FAVOURITES,
      volume_level: 0.3,
      is_volume_muted: false,
      shuffle: false,
      repeat: "off",
      ...more,
    },
  ];
}

/** A Spotify song on a Sonos room, from account `sn`. */
export function song(
  title: string,
  sn = "3",
  more: Readonly<Record<string, unknown>> = {},
): Readonly<Record<string, unknown>> {
  return {
    media_title: title,
    media_artist: "The Band",
    media_album_name: "An Album",
    media_content_id: `x-sonos-spotify:spotify%3atrack%3a${title.replace(/\W/g, "")}?sid=12&flags=8224&sn=${sn}`,
    media_duration: 200,
    media_position: 20,
    media_position_updated_at: "2026-01-01T00:09:50Z",
    queue_position: 2,
    queue_size: 5,
    media_playlist: "Road Trip",
    ...more,
  };
}

/** A state and its attributes. */
export type StateEntry = readonly [string, Readonly<Record<string, unknown>>];

/** The house with nothing playing. */
export function house(): Record<string, StateEntry> {
  return {
    [KITCHEN]: room("Kitchen", { group_members: [KITCHEN] }),
    [LOUNGE]: room("Lounge", { group_members: [LOUNGE] }),
    [PORCH]: room("Porch", { group_members: [PORCH] }),
    [STUDY]: room("Study speaker", { group_members: [STUDY] }),
    [KITCHEN_MA]: ["idle", { friendly_name: "Kitchen (MA)", mass_player_type: "player" }],
    [DEN]: ["off", { friendly_name: "Den speaker" }],
    [DEN_MA]: ["idle", { friendly_name: "Den speaker (MA)", mass_player_type: "player" }],
    [HALL]: ["off", { friendly_name: "Hall display" }],
    [RECEIVER]: [
      "off",
      { friendly_name: "Receiver", source_list: ["Spotify", "TV", "NET RADIO"], volume_level: 0.4 },
    ],
    [ALEX]: ["home", { friendly_name: "Alex", user_id: "u-alex" }],
    [SAM]: ["home", { friendly_name: "Sam", user_id: "u-sam", entity_picture: "/sam.png" }],
    [SP_ALEX]: [
      "idle",
      { friendly_name: "Spotify Alex", source_list: ["Phone", "Receiver Living"] },
    ],
    [SP_SAM]: ["idle", { friendly_name: "Spotify Sam", source_list: ["Phone"] }],
  };
}

/** `music:` for the house, read. */
export function musicConfig(music: Readonly<Record<string, unknown>> = MUSIC): MusicConfig {
  const cfg = normMusic(music);
  if (!cfg) throw new Error("no music");
  return cfg;
}

/** The Music page's model of these states and this `music:`, and the states. */
export function modelOf(
  states: Readonly<Record<string, StateEntry>> = house(),
  music: Readonly<Record<string, unknown>> = MUSIC,
): {
  readonly md: MusicModel;
  readonly states: Record<string, HassEntity>;
} {
  const all = Object.fromEntries(
    Object.entries(states).map(([id, [s, a]]) => [id, entity(id, s, a)] as const),
  );
  return {
    md: musicModel({ states: all, callService: () => undefined }, musicConfig(music)),
    states: all,
  };
}

/** A service call made. */
export interface Call {
  readonly domain: string;
  readonly service: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Home Assistant for the page, and what it was asked. */
export class Sim {
  states: Record<string, HassEntity> = {};
  calls: Call[] = [];
  ws: HassMessage[] = [];
  /** Services that fail, `domain.service`, with the error they fail with. */
  fail = new Map<string, unknown>();
  /** Whether a call changes the states as the players would. */
  act = true;
  connected: boolean | undefined = true;
  more: Partial<Hass> = {};
  /** What the websocket answers; throw to fail. */
  answer: (msg: HassMessage) => unknown = (msg) => defaultAnswer(msg);
  hass!: Hass;
  /** Gives the page Home Assistant anew. */
  onPush: (h: Hass) => void = () => undefined;

  constructor(states: Readonly<Record<string, StateEntry>>) {
    for (const [id, [s, a]] of Object.entries(states)) this.states[id] = entity(id, s, a);
    this.hass = this.build();
  }

  build(): Hass {
    return {
      states: { ...this.states },
      ...(this.connected === undefined ? {} : { connected: this.connected }),
      user: { id: "u-alex" },
      locale: { language: "en-GB", time_format: "24" },
      callService: (domain, service, data) => this.call(domain, service, data ?? {}),
      connection: {
        sendMessagePromise: (msg) => {
          this.ws.push(msg);
          try {
            return Promise.resolve(this.answer(msg));
          } catch (e) {
            return Promise.reject(e instanceof Error ? e : new Error(String(e)));
          }
        },
        subscribeMessage: () => Promise.resolve(() => undefined),
      },
      ...this.more,
    };
  }

  /** Sets a state, keeping the attributes not given; null removes the entity. */
  set(id: string, state: string | null, attrs: Readonly<Record<string, unknown>> = {}): void {
    if (state === null) {
      Reflect.deleteProperty(this.states, id);
      return;
    }
    const old = this.states[id];
    const changed = old?.state === state ? old.last_changed : new Date().toISOString();
    this.states[id] = entity(id, state, { ...old?.attributes, ...attrs }, changed);
  }

  /** Gives the page Home Assistant anew. */
  push(): void {
    this.hass = this.build();
    this.onPush(this.hass);
  }

  call(domain: string, service: string, data: Readonly<Record<string, unknown>>): Promise<unknown> {
    this.calls.push({ domain, service, data });
    const f = this.fail.get(`${domain}.${service}`);
    if (f !== undefined) return Promise.reject(rejection(f));
    if (this.act) {
      play(this, domain, service, data);
      this.push();
    }
    return Promise.resolve();
  }

  /** The calls of a service, `domain.service`. */
  of(name: string): Readonly<Record<string, unknown>>[] {
    return this.calls.filter((c) => `${c.domain}.${c.service}` === name).map((c) => c.data);
  }
}

function ids(v: unknown): string[] {
  return (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string");
}

/** What the players do when they are asked. */
function play(
  sim: Sim,
  domain: string,
  service: string,
  data: Readonly<Record<string, unknown>>,
): void {
  const A = (id: string): Readonly<Record<string, unknown>> => sim.states[id]?.attributes ?? {};
  const st = (id: string): string => sim.states[id]?.state ?? "";
  for (const id of ids(data.entity_id)) {
    if (domain === "media_player")
      switch (service) {
        case "media_play_pause":
          sim.set(id, st(id) === "playing" ? "paused" : "playing");
          break;
        case "media_pause":
          sim.set(id, "paused");
          break;
        case "media_play":
          sim.set(id, "playing");
          break;
        case "media_stop":
          sim.set(id, "idle", { media_title: undefined });
          break;
        case "volume_set":
          sim.set(id, st(id), { volume_level: data.volume_level });
          break;
        case "volume_mute":
          sim.set(id, st(id), { is_volume_muted: data.is_volume_muted });
          break;
        case "shuffle_set":
          sim.set(id, st(id), { shuffle: data.shuffle });
          break;
        case "repeat_set":
          sim.set(id, st(id), { repeat: data.repeat });
          break;
        case "media_next_track":
        case "media_previous_track":
          sim.set(id, st(id), { media_title: `${String(A(id).media_title)}+` });
          break;
        case "turn_on":
          sim.set(id, "on");
          break;
        case "turn_off":
          sim.set(id, "off");
          break;
        case "clear_playlist":
          sim.set(id, st(id), { queue_size: 0 });
          break;
        case "media_seek":
          sim.set(id, st(id), { media_position: data.seek_position });
          break;
        case "select_source":
          if (id.startsWith("media_player.spotify_"))
            sim.set(id, st(id) === "idle" ? "paused" : st(id), { source: data.source });
          else if (id === RECEIVER) sim.set(id, st(id), { source: data.source });
          else
            sim.set(id, "playing", {
              ...song(String(data.source)),
              media_playlist: data.source,
            });
          break;
        case "play_media":
          if (id.startsWith("media_player.spotify_"))
            sim.set(id, "playing", { media_title: "Spotify song", media_playlist: "From Spotify" });
          else if (data.enqueue === undefined) sim.set(id, "playing", song("Linked song"));
          break;
        case "join": {
          const gm = [id, ...ids(data.group_members)];
          for (const x of gm) sim.set(x, st(x), { group_members: gm });
          break;
        }
        case "unjoin": {
          const gm = ids(A(id).group_members).filter((x) => x !== id);
          for (const x of gm) sim.set(x, st(x), { group_members: gm });
          sim.set(id, "idle", { group_members: [id], media_title: undefined });
          break;
        }
        default:
          break;
      }
    if (domain === "music_assistant" && service === "play_media")
      sim.set(id, "playing", {
        app_id: "music_assistant",
        media_title: "Assistant song",
        media_artist: "MA Band",
      });
  }
}

/** The websocket's answers: the Sonos favorites, the Spotify library, a queue, signed paths. */
function defaultAnswer(msg: HassMessage): unknown {
  if (msg.type === "auth/sign_path") return { path: `${String(msg.path)}?authSig=x` };
  if (msg.type === "call_service")
    return {
      response: {
        [ids(yaml(msg.target).entity_id)[0] ?? ""]: [
          { media_title: "One", media_artist: "A" },
          { media_title: "Two", media_artist: "B" },
          { media_title: "Three" },
          {},
          { media_title: "Five", media_artist: "E" },
        ],
      },
    };
  if (msg.media_content_type === "favorites")
    return {
      children: [
        {
          title: "Playlists",
          can_expand: true,
          media_content_id: "FV:2",
          media_content_type: "favorites_folder",
        },
        {
          title: "Radio",
          can_expand: true,
          media_content_id: "x-audioBroadcast",
          media_content_type: "favorites_folder",
        },
        { title: "Sam Hits", can_expand: false, thumbnail: "https://example.com/sam.jpg" },
      ],
    };
  if (msg.media_content_id === "FV:2")
    return { children: [{ title: "Morning Mix", thumbnail: "/api/media_proxy/mix.jpg" }, "junk"] };
  if (msg.media_content_id === "x-audioBroadcast")
    return { children: [{ title: "Jazz FM", media_class: "channel" }] };
  return { children: spotifyItems(String(msg.media_content_id)) };
}

/** The failure as the service rejects with it: whatever the test gave, not always an Error. */
function rejection(failure: unknown): Error {
  return failure as Error;
}

function yaml(v: unknown): Readonly<Record<string, unknown>> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

/** What a Spotify folder holds. */
export function spotifyItems(id: string): Record<string, unknown>[] {
  if (id.endsWith("playlists"))
    return [
      {
        title: "Road Trip",
        media_content_id: "spotify://acc/spotify:playlist:road",
        media_content_type: "spotify://playlist",
        can_play: true,
        can_expand: true,
        thumbnail: "https://example.com/road.jpg",
      },
      {
        title: "A folder",
        media_content_id: "spotify://acc/folder1",
        media_content_type: "spotify://directory",
        can_play: false,
        can_expand: true,
      },
    ];
  return [
    {
      title: "Song A",
      media_content_id: "spotify:track:a",
      media_content_type: "spotify://track",
      can_play: true,
    },
    {
      title: "Song B",
      media_content_id: "spotify:track:b",
      media_content_type: "spotify://track",
      can_play: true,
    },
    {
      title: "An album",
      media_content_id: "spotify:album:c",
      media_content_type: "spotify://album",
      can_play: true,
      can_expand: true,
    },
  ];
}

/** The page opened on a screen of this size. */
export interface Opened {
  readonly page: MusicPage;
  readonly sim: Sim;
  readonly host: HTMLElement;
  /** The element the selector finds in the page, or a failure. */
  readonly $: (sel: string) => HTMLElement;
  /** Every element the selector finds. */
  readonly all: (sel: string) => HTMLElement[];
  /** Taps what the selector finds. */
  readonly tap: (sel: string) => Promise<void>;
  /** The text of what the selector finds. */
  readonly text: (sel: string) => string;
}

/** Lets promises and timers of zero run. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) await vi.advanceTimersByTimeAsync(0);
}

let size = { width: 1280, height: 800 };

/** The size every element reports; the page lays out by its own. */
export function screen(width: number, height: number): void {
  size = { width, height };
}

/**
 * Opens the Music page with this `music:` and these states, on a screen of this size (a tablet
 * unless it says otherwise); Home Assistant pushes its state to the page.
 */
export async function openMusic(
  music: Readonly<Record<string, unknown>> = MUSIC,
  states: Readonly<Record<string, StateEntry>> = house(),
  {
    width = 1280,
    height = 800,
    idle = 300,
    before,
  }: {
    width?: number;
    height?: number;
    idle?: number;
    before?: (sim: Sim) => void;
  } = {},
): Promise<Opened> {
  screen(width, height);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: size.width,
    bottom: size.height,
    ...size,
    toJSON: () => ({}),
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      cb: () => void;
      constructor(cb: () => void) {
        this.cb = cb;
      }
      observe(): void {
        this.cb();
      }
      disconnect(): void {
        return undefined;
      }
    },
  );
  const cfg = normMusic(music);
  if (!cfg) throw new Error("no music");
  const sim = new Sim(states);
  before?.(sim);
  sim.hass = sim.build();
  const host = document.createElement("div");
  document.body.append(host);
  const page = new MusicPage(host, { music: cfg, idle: idleUi({ seconds: idle }) });
  sim.onPush = (h) => {
    page.hass = h;
  };
  page.hass = sim.hass;
  await flush();
  const root = (): ShadowRoot => {
    if (!host.shadowRoot) throw new Error("no shadow root");
    return host.shadowRoot;
  };
  const $ = (sel: string): HTMLElement => {
    const e = root().querySelector<HTMLElement>(sel);
    if (!e) throw new Error(`nothing at ${sel}`);
    return e;
  };
  const all = (sel: string): HTMLElement[] => [...root().querySelectorAll<HTMLElement>(sel)];
  return {
    page,
    sim,
    host,
    $,
    all,
    tap: async (sel) => {
      $(sel).click();
      await flush();
    },
    text: (sel) => $(sel).textContent.replace(/\s+/g, " ").trim(),
  };
}

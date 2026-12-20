import { afterEach, describe, expect, it, vi } from "vitest";
import type { Hass, HassEntity } from "../../src/core/hass.ts";
import { useLanguage } from "../../src/core/i18n.ts";
import { normMusic, type MusicConfig } from "../../src/config/music.ts";
import {
  and,
  mmss,
  musicEntities,
  musicModel,
  musicPath,
  orBlank,
  plus,
  poss,
  resolveMusic,
  spLink,
  spType,
  spTypeName,
  spUri,
} from "../../src/model/music.ts";

const NOW = Date.parse("2026-03-01T12:00:00Z");

function ent(
  id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  ago = 0,
): HassEntity {
  const t = new Date(NOW - ago).toISOString();
  return { entity_id: id, state, attributes, last_changed: t, last_updated: t };
}

function hass(list: HassEntity[], extra: Partial<Hass> = {}): Hass {
  return {
    states: Object.fromEntries(list.map((e) => [e.entity_id, e])),
    callService: () => undefined,
    ...extra,
  };
}

function cfg(c: Record<string, unknown>): MusicConfig {
  const m = normMusic(c);
  if (!m) throw new Error("no music");
  return m;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("words", () => {
  it("joins names as a sentence and with a plus", () => {
    expect(and([])).toBe("");
    expect(and(["A"])).toBe("A");
    expect(and(["A", "B", "C"])).toBe("A, B and C");
    expect(plus(["A", "B"])).toBe("A + B");
  });

  it("takes a missing string as an empty one", () => {
    expect(orBlank(undefined)).toBe("");
    expect(orBlank("A")).toBe("A");
  });

  it("puts a name in the possessive", () => {
    expect(poss("Sam")).toBe("Sam's");
    expect(poss("Alex Jones")).toBe("Alex Jones'");
  });

  it("writes seconds as a clock", () => {
    expect(mmss(null)).toBe("0:00");
    expect(mmss(-3)).toBe("0:00");
    expect(mmss(75)).toBe("1:15");
    expect(mmss(3725)).toBe("1:02:05");
  });

  it("reads Spotify's ids and types, and links them", () => {
    expect(spUri("spotify://acc/spotify:playlist:x")).toBe("spotify:playlist:x");
    expect(spUri(undefined)).toBe("");
    expect(spType({ media_content_type: "spotify://track" })).toBe("track");
    expect(spType(null)).toBe("");
    expect(spTypeName({ media_content_type: "spotify://album" })).toBe("Album");
    expect(spTypeName({ media_content_type: "spotify://show" })).toBe("Show");
    useLanguage({ language: "da" });
    expect(spTypeName({ media_content_type: "spotify://track" })).toBe("Nummer");
    expect(spTypeName({ media_content_type: "spotify://artist" })).toBe("Kunstner");
    expect(spLink("spotify:track:abc")).toBe("https://open.spotify.com/track/abc");
    expect(spLink("x-sonos:1")).toBe("x-sonos:1");
  });

  it("finds a path relative to the dashboard it is on", () => {
    expect(musicPath("/a/b", "/home/0")).toBe("/a/b");
    expect(musicPath("music", "/home/0")).toBe("/home/music");
    expect(musicPath("", "/home/0")).toBe("/home");
    expect(musicPath("music", "/")).toBe("/lovelace/music");
  });
});

describe("resolveMusic", () => {
  const m = cfg({
    rooms: [{ entity: "media_player.a", assistant: "media_player.a_ma" }, "media_player.gone"],
    speakers: [{ entity: "media_player.s", assistant: "media_player.s_ma" }, "media_player.x"],
    exclude: ["media_player.x"],
  });

  it("is the configuration as it is without Home Assistant", () => {
    expect(resolveMusic(undefined, m)).toBe(m);
  });

  it("keeps every player while there is no registry", () => {
    const r = resolveMusic(hass([]), m);
    expect(r.rooms.map((x) => x.entity)).toEqual(["media_player.a", "media_player.gone"]);
    expect(r.speakers.map((x) => x.entity)).toEqual(["media_player.s"]);
    expect(r.ma).toEqual({
      "media_player.a": "media_player.a_ma",
      "media_player.s": "media_player.s_ma",
    });
  });

  it("leaves out what the registry no longer has, and gives the same object for the same registry", () => {
    const entities = { "media_player.a": {} };
    const h = hass([ent("media_player.s", "idle")], { entities });
    const r = resolveMusic(h, m);
    expect(r.rooms.map((x) => x.entity)).toEqual(["media_player.a"]);
    expect(r.speakers.map((x) => x.entity)).toEqual(["media_player.s"]);
    expect(resolveMusic(h, m)).toBe(r);
    expect(resolveMusic(hass([], { entities: {} }), m)).not.toBe(r);
  });

  it("finds no Music Assistant players when it is not used", () => {
    expect(resolveMusic(hass([]), cfg({ rooms: m.rooms, play_through: "sonos" })).ma).toEqual({});
  });
});

describe("musicEntities", () => {
  it("lists every entity the page reads", () => {
    expect(musicEntities(null)).toEqual([]);
    expect(musicEntities(cfg({ rooms: ["media_player.a"] }))).toEqual(["media_player.a"]);
    const m = resolveMusic(
      hass([]),
      cfg({
        rooms: [{ entity: "media_player.a", assistant: "media_player.a_ma" }],
        speakers: ["media_player.s"],
        stereo: { entity: "media_player.r", tv: "media_player.tv" },
        people: [{ person: "person.p", spotify: "media_player.sp" }, { person: "person.q" }],
      }),
    );
    expect(musicEntities(m)).toEqual([
      "media_player.a",
      "media_player.s",
      "media_player.a_ma",
      "media_player.r",
      "media_player.tv",
      "person.p",
      "media_player.sp",
      "person.q",
    ]);
  });
});

describe("musicModel", () => {
  it("groups rooms under their coordinator, in the order of the configuration", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({
      rooms: [
        { entity: "media_player.b", name: "Bee" },
        "media_player.a",
        "media_player.off",
        "media_player.c",
      ],
      people: [{ person: "person.p", sonos_account: 7 }],
    });
    const h = hass([
      ent("media_player.a", "playing", {
        group_members: ["media_player.a", "media_player.b", "media_player.zz"],
        media_title: "Song",
        media_artist: "Singer",
        media_album_name: "Album",
        media_content_id: "x-sonos-spotify:abc?sn=7",
        media_playlist: "List",
        entity_picture: "/pic",
        media_duration: 200,
        media_position: 10,
        media_position_updated_at: new Date(NOW).toISOString(),
        shuffle: true,
        repeat: "all",
        queue_position: 2,
        queue_size: 9,
        friendly_name: "Room A",
      }),
      ent("media_player.b", "playing", { group_members: ["media_player.a", "media_player.b"] }),
      ent("media_player.off", "unavailable"),
      ent("media_player.c", "idle", { friendly_name: "Room C" }),
      ent("person.p", "home", { friendly_name: "Pat", entity_picture: "/p.png", user_id: "u1" }),
    ]);
    const md = musicModel(h, m);
    expect(md.groups.map((g) => g.members)).toEqual([
      ["media_player.b", "media_player.a"],
      ["media_player.c"],
    ]);
    const g = md.groups[0];
    expect(g).toMatchObject({
      id: "media_player.a",
      names: ["Bee", "Room A"],
      playing: true,
      listed: true,
      active: true,
      title: "Song",
      artist: "Singer · Album",
      by: "Singer",
      list: "List",
      pic: "/pic",
      radio: false,
      dur: 200,
      pos: 10,
      posAt: NOW,
      shuffle: true,
      repeat: "all",
      qpos: 2,
      qsize: 9,
      maId: null,
    });
    expect(g?.who).toMatchObject({ status: "known", why: "spotify", p: { name: "Pat", ini: "P" } });
    expect(md.count).toBe(1);
    expect(md.avatars.map((p) => p.user)).toEqual(["u1"]);
    expect(md.rooms.map((r) => [r.id, r.ok, !!r.g, !!r.busy])).toEqual([
      ["media_player.b", true, true, true],
      ["media_player.a", true, true, true],
      ["media_player.off", false, false, false],
      ["media_player.c", true, false, false],
    ]);
    expect(md.groups[1]).toMatchObject({ title: "", repeat: "off", who: { status: "none" } });
    expect(md.unit("media_player.c")?.id).toBe("media_player.c");
    expect(md.unit("nothing")).toBeNull();
    expect(md.stereo).toBeNull();
    expect(md.stereoName).toBe("");
  });

  it("knows a Sonos account, a radio station and the TV", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({
      rooms: ["media_player.a", "media_player.b", "media_player.c", "media_player.d"],
      people: [{ person: "person.p", sonos_account: "3" }],
    });
    const h = hass([
      ent("media_player.a", "playing", { media_title: "T", media_content_id: "x-file:1?sn=3" }),
      ent("media_player.b", "playing", {
        media_title: "News",
        media_channel: "Radio One",
        media_content_id: "x-sonosapi-stream:1",
      }),
      ent("media_player.c", "playing", { source: "TV", media_title: "TV" }),
      ent(
        "media_player.d",
        "paused",
        { media_title: "Old", media_content_id: "x-file:1?sn=9" },
        3600000,
      ),
      ent("person.p", "home"),
    ]);
    const md = musicModel(h, m);
    const [a, b, c, d] = md.groups;
    expect(a?.who).toMatchObject({ status: "known", why: "sonos" });
    expect(a?.who.p?.name).toBe("p");
    expect(b).toMatchObject({
      radio: true,
      station: "Radio One",
      who: { status: "unknown", why: "radio" },
    });
    expect(c).toMatchObject({ line: true, who: { status: "none", why: "line" } });
    expect(d).toMatchObject({
      paused: true,
      listed: true,
      active: false,
      who: { status: "unknown", why: "other" },
    });
    expect(md.listed).toHaveLength(4);
    expect(md.active).toHaveLength(3);
  });

  it("is checking whose Spotify Connect plays a while, then does not know", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({
      rooms: ["media_player.a", "media_player.b"],
      people: [{ person: "person.p", spotify: "media_player.sp" }],
      checking_seconds: 10,
    });
    const states = [
      ent("media_player.a", "playing", {
        media_title: "Song",
        source: "Spotify Connect",
        friendly_name: "Kitchen",
      }),
      ent(
        "media_player.b",
        "paused",
        {
          media_title: "Old",
          media_content_id: "x-sonos-vli:1",
        },
        7200000,
      ),
      ent("person.p", "home"),
      ent("media_player.sp", "idle"),
    ];
    const mem = {};
    const md = musicModel(hass(states), m, mem);
    expect(md.groups[0]?.who).toEqual({ status: "checking", why: "connect", until: NOW + 10000 });
    expect(md.groups[1]?.who).toEqual({ status: "unknown", why: "connect" });
    vi.setSystemTime(NOW + 11000);
    expect(musicModel(hass(states), m, mem).groups[0]?.who).toEqual({
      status: "unknown",
      why: "connect",
    });
    // the person's Spotify plays on the room: it is theirs, with their playlist
    const playing = [
      ...states.slice(0, 3),
      ent("media_player.sp", "playing", { source: "Kitchen", media_playlist: "Mine" }),
    ];
    const g = musicModel(hass(playing), m, mem).groups[0];
    expect(g?.who).toMatchObject({ status: "known", why: "connect" });
    expect(g?.list).toBe("Mine");
    // a full memory starts again
    const full: { first?: Record<string, number> } = {
      first: Object.fromEntries(Array.from({ length: 301 }, (_, i) => [String(i), 1])),
    };
    musicModel(hass(states), m, full);
    expect(Object.keys(full.first ?? {})).toEqual(["media_player.a|"]);
    musicModel(hass(states), m);
  });

  it("takes what plays from Music Assistant while it plays its own queue", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({
      rooms: [
        { entity: "media_player.a", assistant: "media_player.a_ma" },
        { entity: "media_player.b", assistant: "media_player.b_ma" },
        { entity: "media_player.c", assistant: "media_player.c_ma" },
      ],
    });
    const h = hass([
      ent("media_player.a", "idle", { media_title: "Old" }),
      ent("media_player.a_ma", "playing", {
        app_id: "music_assistant",
        media_title: "New",
        media_artist: "Band",
        entity_picture: "/ma",
        media_duration: "120",
        media_position: 5,
        media_position_updated_at: new Date(NOW).toISOString(),
        shuffle: true,
        repeat: "one",
      }),
      ent("media_player.b", "playing", { media_title: "B" }),
      ent("media_player.b_ma", "paused", { app_id: "music_assistant" }),
      ent("media_player.c", "idle"),
      ent("media_player.c_ma", "paused", { app_id: "music_assistant" }),
    ]);
    const [a, b, c] = musicModel(h, m).groups;
    expect(a).toMatchObject({
      ma: "media_player.a_ma",
      ctl: "media_player.a_ma",
      title: "New",
      by: "Band",
      pic: "/ma",
      dur: 120,
      playing: true,
      paused: false,
      listed: true,
      active: true,
      repeat: "one",
      who: { status: "unknown", why: "ma" },
      maId: "media_player.a_ma",
    });
    expect(b).toMatchObject({ playing: true, paused: false, title: "B" });
    expect(c).toMatchObject({
      playing: false,
      paused: true,
      listed: true,
      active: true,
      title: "",
    });
  });

  it("finds a room's icon from the YAML, its area or its device's area", () => {
    const m = cfg({
      rooms: [
        { entity: "media_player.a", icon: "mdi:a" },
        "media_player.b",
        "media_player.c",
        "media_player.d",
      ],
    });
    const h = hass(
      ["a", "b", "c", "d"].map((x) => ent(`media_player.${x}`, "idle")),
      {
        entities: {
          "media_player.a": {},
          "media_player.b": { area_id: "kitchen" },
          "media_player.c": { device_id: "dev" },
          "media_player.d": { area_id: "nowhere" },
        },
        devices: { dev: { area_id: "living" } },
        areas: { kitchen: { icon: "mdi:k" }, living: { icon: "mdi:l" } },
      },
    );
    expect(musicModel(h, m).rooms.map((r) => r.icon)).toEqual(["mdi:a", "mdi:k", "mdi:l", null]);
  });

  it("shows speakers while they play, one row for a Cast group", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({
      speakers: [
        { entity: "media_player.g", group: true, name: "All" },
        "media_player.s1",
        "media_player.s2",
        { entity: "media_player.s3", assistant: "media_player.s3_ma" },
        "media_player.s4",
      ],
    });
    const h = hass([
      ent("media_player.g", "playing", { media_title: "Same" }),
      ent("media_player.s1", "playing", {
        media_title: "Same",
        media_artist: "X",
        friendly_name: "One",
      }),
      ent("media_player.s2", "paused", { app_name: "App" }),
      ent("media_player.s3", "idle"),
      ent("media_player.s3_ma", "playing", { app_id: "music_assistant", media_artist: "MA" }),
    ]);
    const md = musicModel(h, m);
    expect(md.spk.map((u) => [u.id, u.name, u.ok, u.playing])).toEqual([
      ["media_player.g", "All", true, true],
      ["media_player.s1", "One", true, true],
      ["media_player.s2", "media_player.s2", true, false],
      ["media_player.s3", "media_player.s3", true, true],
      ["media_player.s4", "media_player.s4", false, false],
    ]);
    expect(md.speakers.map((u) => u.id)).toEqual([
      "media_player.g",
      "media_player.s2",
      "media_player.s3",
    ]);
    expect(md.unit("media_player.s2")?.title).toBe("App");
    expect(md.unit("media_player.s4")?.title).toBe("Playing");
    expect(md.unit("media_player.s3")).toMatchObject({ sub: "MA", ma: "media_player.s3_ma" });
    expect(md.groupOf["media_player.s1"]?.id).toBe("media_player.s1");
    expect(md.count).toBe(2);
  });

  it("knows what the stereo does and whose Spotify can reach it", () => {
    vi.useFakeTimers({ now: NOW });
    const people = [
      { person: "person.p", spotify: "media_player.sp_p" },
      { person: "person.q", spotify: "media_player.sp_q" },
      { person: "person.r" },
    ];
    const m = cfg({ stereo: { entity: "media_player.r", icon: "mdi:r" }, people });
    const off = hass([ent("media_player.r", "off", { friendly_name: "Big Stereo" })]);
    expect(musicModel(off, m).stereo).toMatchObject({
      name: "Big Stereo",
      on: false,
      music: false,
      tv: false,
      who: { status: "none" },
      reach: { "person.p": null, "person.q": null },
    });
    expect(musicModel(off, m).stereoName).toBe("Big Stereo");
    const tv = hass([ent("media_player.r", "on", { source: "HDMI" })]);
    expect(musicModel(tv, m).stereo).toMatchObject({ name: "Stereo", tv: true, idle: false });
    const states = [
      ent("media_player.r", "on", {
        friendly_name: "Big Stereo",
        source: "Spotify",
        volume_level: 0.4,
        is_volume_muted: true,
        media_title: "R",
        media_artist: "RA",
        media_album_name: "RB",
        entity_picture: "/r",
      }),
      ent("media_player.sp_p", "playing", {
        source: "Big Stereo Living",
        source_list: ["Phone", "Big Stereo Living", 3],
        media_title: "SP",
        media_artist: "SA",
        media_playlist: "PL",
        entity_picture: "/sp",
      }),
      ent("media_player.sp_q", "idle", { source_list: ["Phone"] }),
    ];
    const md = musicModel(hass(states), m);
    expect(md.stereo).toMatchObject({
      on: true,
      music: true,
      playing: true,
      active: true,
      title: "SP",
      artist: "SA · RB",
      by: "SA",
      list: "PL",
      pic: "/sp",
      sp: "media_player.sp_p",
      vol: 0.4,
      muted: true,
      reach: { "person.p": "Big Stereo Living", "person.q": null },
    });
    expect(md.stereo?.who).toMatchObject({ status: "known", why: "connect" });
    expect(md.count).toBe(1);
    expect(md.avatars).toHaveLength(1);
    // the receiver's own music: idle, radio, paused
    const own = (state: string, source: string): ReturnType<typeof musicModel>["stereo"] =>
      musicModel(hass([ent("media_player.r", state, { source })]), m).stereo;
    expect(own("on", "Spotify")).toMatchObject({
      idle: true,
      title: "Spotify",
      who: { why: "connect" },
    });
    expect(own("playing", "NET RADIO")).toMatchObject({ playing: true, who: { why: "radio" } });
    expect(own("paused", "USB")).toMatchObject({ paused: true, playing: false, artist: "" });
    // a name it is known by in Spotify
    const named = cfg({ stereo: { entity: "media_player.r", spotify_name: "Den" }, people });
    const sp = hass([
      ent("media_player.r", "paused", { source: "Spotify" }),
      ent("media_player.sp_q", "paused", { source: "den", source_list: ["Den"] }),
    ]);
    expect(musicModel(sp, named).stereo).toMatchObject({
      paused: true,
      sp: "media_player.sp_q",
      reach: { "person.q": "Den" },
    });
    // a short first word is no name to look for
    const short = hass([
      ent("media_player.r", "on", { source: "Spotify", friendly_name: "TV room" }),
      ent("media_player.sp_p", "playing", { source: "TV room" }),
      ent("media_player.sp_q", "playing", {}),
    ]);
    expect(musicModel(short, m).stereo?.sp).toBeNull();
    const nameless = hass([
      ent("media_player.r", "on", { source: "Spotify" }),
      ent("media_player.sp_p", "playing", { source: "Living" }),
    ]);
    expect(musicModel(nameless, m).stereo?.sp).toBeNull();
    expect(musicModel(hass([]), m).stereo).toMatchObject({ ok: false, on: false, title: "" });
  });

  it("names a person by the YAML, their person entity, or the entity's id", () => {
    const m = cfg({
      people: [{ person: "person.a", name: "Ann" }, { person: "person.b" }, { person: "nodot" }],
    });
    const md = musicModel(hass([ent("person.b", "home", { friendly_name: "Bob" })]), m);
    expect(md.people.map((p) => [p.name, p.ini, p.pic, p.user])).toEqual([
      ["Ann", "A", null, null],
      ["Bob", "B", null, null],
      ["", "", null, null],
    ]);
  });

  it("follows a group whose coordinator is not live, and leaves out what it cannot reach", () => {
    vi.useFakeTimers({ now: NOW });
    const m = cfg({ rooms: ["media_player.a", "media_player.b"] });
    const h = hass([
      ent("media_player.a", "playing", {
        group_members: ["media_player.x", "media_player.a"],
        media_title: "A",
      }),
      { ...ent("media_player.b", "idle"), last_changed: "" },
    ]);
    const md = musicModel(h, m);
    expect(md.groups.map((g) => [g.id, g.title, g.members])).toEqual([
      ["media_player.x", "A", ["media_player.a"]],
      ["media_player.b", "", ["media_player.b"]],
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  attrsOf,
  clockTime,
  fromOf,
  groupVolume,
  nextRepeat,
  playerName,
  selInfo,
  stereoState,
  unitAt,
  unitName,
  volumeTargets,
} from "../../src/model/music-now.ts";
import type { Stereo } from "../../src/model/music.ts";
import { entity } from "../fixtures/hass.ts";
import {
  ALEX,
  DEN,
  DEN_MA,
  HALL,
  KITCHEN,
  LOUNGE,
  MUSIC,
  RECEIVER,
  SP_SAM,
  house,
  modelOf,
  musicConfig,
  room,
  song,
} from "../fixtures/music.ts";

const NO_STEREO = { ...MUSIC, stereo: undefined };

/** The kitchen and the lounge play together, from Alex' account. */
function grouped() {
  const gm = [KITCHEN, LOUNGE];
  return modelOf({
    ...house(),
    [KITCHEN]: [
      "playing",
      { ...room("Kitchen")[1], ...song("One"), group_members: gm, volume_level: 0.2 },
    ],
    [LOUNGE]: [
      "playing",
      { ...room("Lounge")[1], group_members: gm, volume_level: 0.6, is_volume_muted: true },
    ],
  });
}

/** The stereo playing Sam's Spotify, or on with nothing playing. */
function stereo(playing: boolean) {
  const h = house();
  return modelOf({
    ...h,
    [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify", volume_level: 0.5 }],
    [SP_SAM]: [
      playing ? "playing" : "idle",
      { source: "Receiver Living", media_title: "Slow Song", media_artist: "Singer" },
    ],
  });
}

describe("looking things up", () => {
  it("reads a player's attributes, or none", () => {
    const states = { a: entity("a", "on", { x: 1 }) };
    expect(attrsOf(states, "a")).toStrictEqual({ x: 1 });
    expect(attrsOf(states, "b")).toStrictEqual({});
    expect(attrsOf(states, null)).toStrictEqual({});
    expect(attrsOf(undefined, "a")).toStrictEqual({});
  });

  it("finds a group or speaker, never the stereo", () => {
    const { md } = grouped();
    expect(unitAt(md, KITCHEN)?.members).toStrictEqual([KITCHEN, LOUNGE]);
    expect(unitAt(md, "stereo")).toBeNull();
  });

  it("names the stereo and a group by their rooms", () => {
    const { md } = grouped();
    expect(unitName(md, KITCHEN)).toBe("Kitchen and Lounge");
    expect(unitName(md, "stereo")).toBe("Receiver");
    expect(unitName(md, "media_player.gone")).toBe("the group");
    expect(unitName(undefined, "stereo")).toBe("the stereo");
    expect(unitName(modelOf({}, NO_STEREO).md, "stereo")).toBe("the stereo");
  });

  it("names players for a message: a room, a speaker, Home Assistant's name, or the id", () => {
    const { md, states } = grouped();
    const m = musicConfig();
    expect(playerName(md, m, states, [KITCHEN, DEN, HALL, "media_player.x"])).toBe(
      "Kitchen, Den speaker, Hall display and media_player.x",
    );
    expect(playerName(undefined, m, undefined, KITCHEN)).toBe(KITCHEN);
  });
});

describe("the stereo in words", () => {
  const st = (more: Partial<Stereo>): Stereo => {
    const s = stereo(false).md.stereo;
    if (!s) throw new Error("no stereo");
    return { ...s, ...more };
  };

  it("says whether it is there, on, used by the TV, or off", () => {
    expect(stereoState(st({ ok: false }))).toBe("Unavailable");
    expect(stereoState(st({ idle: true }))).toBe("On · not playing");
    expect(stereoState(st({ idle: false, tv: true }))).toBe("On · the TV is using it");
    expect(stereoState(st({ idle: false, tv: false, on: true }))).toBe("On");
    expect(stereoState(st({ idle: false, tv: false, on: false }))).toBe("Off");
  });
});

describe("fromOf", () => {
  it("is the playlist, else what was started here", () => {
    const { md } = grouped();
    const g = md.unit(KITCHEN);
    if (!g) throw new Error("no group");
    expect(fromOf(g, {})).toBe("Road Trip");
    const plain = { ...g, list: null, station: null };
    expect(fromOf(plain, { [KITCHEN]: { n: "Mix", key: undefined, qs: null } })).toBe("Mix");
    expect(fromOf(plain, {})).toBeNull();
  });
});

describe("volumes", () => {
  it("averages a group's volume, muted only when every room is", () => {
    const { states } = grouped();
    expect(groupVolume(states, [KITCHEN, LOUNGE])).toStrictEqual({ v: 0.4, muted: false });
    expect(groupVolume(states, [LOUNGE])).toStrictEqual({ v: 0.6, muted: true });
    expect(groupVolume(states, [])).toStrictEqual({ v: 0, muted: true });
  });

  it("moves every room by the same share, or sets each when all are silent", () => {
    const { states } = grouped();
    const t = volumeTargets(states, [KITCHEN, LOUNGE], 0.8);
    expect(t.map((x) => x.id)).toStrictEqual([KITCHEN, LOUNGE]);
    expect(t[0]?.v).toBeCloseTo(0.4);
    expect(t[1]?.v).toBeCloseTo(1.2);
    expect(volumeTargets(states, ["media_player.none"], 0.3)).toStrictEqual([
      { id: "media_player.none", v: 0.3 },
    ]);
    expect(volumeTargets(states, [], 0.3)).toStrictEqual([]);
  });

  it("turns repeat from off to all to one and back", () => {
    expect(["off", "all", "one"].map(nextRepeat)).toStrictEqual(["all", "one", "off"]);
  });
});

describe("clockTime", () => {
  const t = Date.UTC(2026, 0, 1, 15, 5);

  it("follows the profile's 12 or 24 hour clock", () => {
    expect(clockTime(t, { language: "en-US", time_format: "12" })).toMatch(/PM/);
    expect(clockTime(t, { language: "en-US", time_format: "24" })).not.toMatch(/PM/);
    expect(clockTime(t, { time_format: "language" })).toMatch(/\d/);
    expect(clockTime(t, null)).toMatch(/\d/);
  });
});

describe("selInfo", () => {
  it("shows a group's music, whose it is, and the group's volume", () => {
    const { md, states } = grouped();
    const x = selInfo(md, KITCHEN, states, {});
    expect(x).toMatchObject({
      id: KITCHEN,
      name: "Kitchen and Lounge",
      title: "One",
      from: "Road Trip",
      pp: true,
      skip: true,
      vol: { kind: "g", key: KITCHEN, muted: false, name: "the group" },
    });
    expect(x?.who?.person).toBe(ALEX);
    expect(x?.vol?.v).toBeCloseTo(0.4);
  });

  it("shows a room with nothing ready, and its own volume", () => {
    const { md, states } = modelOf();
    expect(selInfo(md, KITCHEN, states, {})).toMatchObject({
      title: "Not playing",
      by: "",
      from: null,
      who: null,
      pic: null,
      pp: false,
      skip: false,
      vol: { kind: "r", key: KITCHEN, v: 0.3, muted: false, name: "Kitchen" },
    });
    expect(selInfo(md, KITCHEN, undefined, {})?.vol).toMatchObject({ v: null, muted: false });
  });

  it("does not skip on the radio", () => {
    const { md, states } = modelOf({
      ...house(),
      [KITCHEN]: [
        "playing",
        {
          ...room("Kitchen")[1],
          group_members: [KITCHEN],
          media_title: "Jazz",
          media_content_id: "x-sonosapi-stream:s1",
        },
      ],
    });
    expect(selInfo(md, KITCHEN, states, {})).toMatchObject({ radio: true, skip: false });
  });

  it("shows a speaker with no rooms' names to fall back on", () => {
    const { md, states } = modelOf({
      ...house(),
      [DEN]: ["playing", { friendly_name: "Den speaker", media_title: "News" }],
      [DEN_MA]: ["idle", {}],
    });
    expect(selInfo(md, DEN, states, {})?.vol).toMatchObject({ kind: "r", name: "Den speaker" });
  });

  it("shows the stereo playing, on, or off", () => {
    const on = stereo(true);
    expect(selInfo(on.md, "stereo", on.states, {})).toMatchObject({
      id: "stereo",
      title: "Slow Song",
      pp: true,
      skip: true,
      vol: { kind: "r", key: RECEIVER, v: 0.5 },
    });
    const idle = stereo(false);
    expect(selInfo(idle.md, "stereo", idle.states, {})).toMatchObject({
      title: "On · not playing",
      by: "",
      from: null,
      who: null,
      pic: null,
      pp: false,
      skip: false,
    });
    const off = modelOf();
    expect(selInfo(off.md, "stereo", off.states, {})).toMatchObject({ title: "Off", vol: null });
  });

  it("is nothing for a room or stereo that is gone", () => {
    const { md, states } = modelOf({}, NO_STEREO);
    expect(selInfo(md, "stereo", states, {})).toBeNull();
    expect(selInfo(md, KITCHEN, states, {})).toBeNull();
  });
});

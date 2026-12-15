import { describe, expect, it } from "vitest";
import { normMusic } from "../../src/config/music.ts";

describe("normMusic", () => {
  it("reads nothing when music is no mapping", () => {
    expect(normMusic(undefined)).toBeNull();
    expect(normMusic("music")).toBeNull();
    expect(normMusic([1])).toBeNull();
  });

  it("gives every default to an empty music", () => {
    expect(normMusic({})).toEqual({
      path: null,
      back: null,
      rooms: [],
      speakers: [],
      exclude: [],
      play_through: ["assistant", "sonos"],
      assistant: true,
      stereo: null,
      people: [],
      favourites: {},
      link_account: null,
      stop_all: ["rooms", "speakers"],
      paused_minutes: 30,
      sleep_minutes: [15, 30, 45, 60, 120],
      checking_seconds: 45,
    });
  });

  it("reads rooms and speakers as ids or mappings, leaving out any without an entity", () => {
    const m = normMusic({
      rooms: [
        "media_player.a",
        { entity: "media_player.b", name: "B" },
        { name: "x" },
        3,
        { entity: "" },
      ],
      speakers: "media_player.c",
    });
    expect(m?.rooms).toEqual([
      { entity: "media_player.a" },
      { entity: "media_player.b", name: "B" },
    ]);
    expect(m?.speakers).toEqual([{ entity: "media_player.c" }]);
  });

  it("reads play_through in any spelling, and keeps only what it knows", () => {
    expect(normMusic({ play_through: ["Music Assistant", "sonos", "ma"] })?.play_through).toEqual([
      "assistant",
      "sonos",
    ]);
    expect(normMusic({ play_through: "sonos" })).toMatchObject({
      play_through: ["sonos"],
      assistant: false,
    });
    expect(normMusic({ play_through: ["other", null] })?.play_through).toEqual([
      "assistant",
      "sonos",
    ]);
    expect(normMusic({ assistant: false })?.play_through).toEqual(["sonos"]);
  });

  it("reads the stereo with its inputs, by id or mapping", () => {
    expect(normMusic({ stereo: "media_player.r" })?.stereo).toEqual({
      entity: "media_player.r",
      music_sources: ["Spotify", "NET RADIO", "AirPlay", "SERVER", "USB", "Bluetooth"],
      spotify_source: "Spotify",
    });
    expect(
      normMusic({
        stereo: { entity: "media_player.r", music_sources: "Net", spotify_source: "Sp" },
      })?.stereo,
    ).toMatchObject({ music_sources: ["Net"], spotify_source: "Sp" });
    expect(normMusic({ stereo: { name: "x" } })?.stereo).toBeNull();
    expect(normMusic({ stereo: { entity: "" } })?.stereo).toBeNull();
  });

  it("reads people with a person, their Spotify and their Sonos account as text", () => {
    const m = normMusic({
      people: [
        { person: "person.a", spotify: "media_player.sp_a", sonos_account: 5 },
        { person: "person.b", sonos_account: null },
        { person: "" },
        "person.c",
      ],
    });
    expect(m?.people).toEqual([
      { person: "person.a", spotify: "media_player.sp_a", sonos_account: 5, account: "5" },
      { person: "person.b", spotify: null, sonos_account: null, account: null },
    ]);
  });

  it("reads the rest as given", () => {
    const m = normMusic({
      path: "music",
      back: "/home/0",
      exclude: ["media_player.x", 1],
      favourites: { Jazz: "person.a" },
      link_account: "person.a",
      stop_all: "stereo",
      paused_minutes: 5,
      sleep_minutes: [10, "x"],
      checking_seconds: 20,
    });
    expect(m).toMatchObject({
      path: "music",
      back: "/home/0",
      exclude: ["media_player.x"],
      favourites: { Jazz: "person.a" },
      link_account: "person.a",
      stop_all: ["stereo"],
      paused_minutes: 5,
      sleep_minutes: [10],
      checking_seconds: 20,
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALEX,
  DEN,
  DEN_MA,
  HALL,
  KITCHEN,
  KITCHEN_MA,
  MUSIC,
  RECEIVER,
  SP_ALEX,
  SP_SAM,
  flush,
  house,
  openMusic,
  room,
  song,
  type Opened,
  type StateEntry,
} from "../fixtures/music.ts";
import { spEntry } from "../../src/model/music-spotify.ts";
import { loadSp, spAll, spItem, spMenu } from "../../src/ui/music/spotify.ts";
import { qTarget, spQueue, startStereo } from "../../src/ui/music/start.ts";

const HALL_MA = "media_player.hall_display_ma";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-01-01T00:10:00Z") });
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** The person of the music model at this place. */
function person(o: Opened, i: number): NonNullable<Opened["page"]["md"]>["people"][number] {
  const p = o.page.md?.people[i];
  if (!p) throw new Error(`no person ${String(i)}`);
  return p;
}

/** A rejection as Home Assistant gives it: not always an Error. */
function asError(reason: unknown): Error {
  return reason as Error;
}

/** Opens Alex' Spotify folder in Play music. */
async function folder(o: Opened, c = "current_user_playlists"): Promise<void> {
  await o.tap('#music [data-act="ptab"][data-t="sp"]');
  await o.tap(`#music [data-act="spcat"][data-c="${c}"]`);
}

const sonos = { ...MUSIC, play_through: ["sonos"] };

describe("Spotify in Play music", () => {
  it("opens a folder of the person's library, through their own Spotify player", async () => {
    const o = await openMusic();
    await folder(o);
    expect(o.sim.ws.at(-1)).toEqual({
      type: "media_player/browse_media",
      entity_id: SP_ALEX,
      media_content_id: "current_user_playlists",
      media_content_type: "spotify://current_user_playlists",
    });
    expect(o.all("#music .tile .tn").map((e) => e.textContent)).toEqual(["Road Trip", "A folder"]);
    expect(o.all("#music .tile .ts").map((e) => e.textContent)).toEqual(["Playlist", "Open"]);
    expect(o.text('#music [data-act="spback"]')).toBe("Spotify");
    await o.tap('#music .tile[data-i="1"]');
    expect(o.text('#music [data-act="spback"]')).toBe("Playlists");
    expect(o.all("#music .tile .tn").map((e) => e.textContent)).toEqual([
      "Song A",
      "Song B",
      "An album",
    ]);
    await o.tap('#music [data-act="spback"]');
    await o.tap('#music [data-act="spback"]');
    expect(o.all("#music .tile .tn")).toHaveLength(5);
  });

  it("browses through a Sonos room when the account is known", async () => {
    const m = { ...MUSIC, people: [{ person: ALEX, spotify: SP_ALEX, spotify_entry: "acc1" }] };
    const o = await openMusic(m);
    await folder(o);
    expect(o.sim.ws.at(-1)).toEqual({
      type: "media_player/browse_media",
      entity_id: KITCHEN,
      media_content_type: "spotify://current_user_playlists",
      media_content_id: "spotify://acc1/current_user_playlists",
    });
    await o.tap('#music .tile[data-i="1"]');
    expect(o.sim.ws.at(-1)?.media_content_id).toBe("spotify://acc/folder1");
  });

  it("finds the person's Spotify account from the device of their player", async () => {
    const o = await openMusic(MUSIC, house(), {
      before: (sim) => {
        sim.more = {
          entities: {
            [SP_ALEX]: { device_id: "d1" },
            [SP_SAM]: { device_id: "d2" },
            [KITCHEN]: {},
          },
          devices: { d1: { primary_config_entry: "entry1" }, d2: { config_entries: ["entry2"] } },
        };
      },
    });
    await folder(o);
    expect(o.sim.ws.at(-1)?.media_content_id).toBe("spotify://entry1/current_user_playlists");
    expect(spEntry(o.page.hass, { ...person(o, 1) })).toBe("entry2");
    expect(spEntry(o.page.hass, { ...person(o, 1), spotify: null })).toBeNull();
  });

  it("says while it gets a folder, when it can't, and tries again", async () => {
    const o = await openMusic();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const ok = o.sim.answer;
    o.sim.answer = () => new Promise(() => undefined);
    await folder(o);
    expect(o.text("#music .hint")).toBe("Getting Playlists…");
    o.sim.answer = () => Promise.reject(asError({ code: "not_supported" }));
    await o.tap('#music [data-act="spback"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_saved_albums"]');
    expect(o.text("#music .hint")).toBe("Couldn't get Albums from Spotify: not_supported");
    o.sim.answer = () => Promise.reject(new Error(""));
    await o.tap('#music [data-act="spretry"]');
    expect(o.text("#music .hint")).toBe("Couldn't get Albums from Spotify.");
    o.sim.answer = () => ({ children: [] });
    await o.tap('#music [data-act="spretry"]');
    expect(o.text("#music .hint")).toBe("Nothing here.");
    o.sim.answer = ok;
    const n = o.sim.ws.length;
    await o.tap('#music [data-act="spback"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_saved_albums"]');
    expect(o.sim.ws.length).toBe(n);
  });

  it("plays a playlist through Music Assistant in a room that has its player", async () => {
    const o = await openMusic();
    await folder(o);
    await o.tap('#music .tile[data-i="0"]');
    expect(o.sim.of("music_assistant.play_media")).toEqual([
      {
        entity_id: KITCHEN_MA,
        media_id: "https://open.spotify.com/playlist/road",
        media_type: "playlist",
        enqueue: "replace",
      },
    ]);
    expect(o.text("#snack span")).toBe("Starting Road Trip in Kitchen…");
    expect(o.text("#list .grow.sel .gt")).toBe("Assistant song · MA Band");
    expect(o.text("#list .grow.sel .who")).toBe("A");
    expect(o.text("#music .tile .ts")).toBe("Playing in Kitchen");
  });

  it("plays a song and the songs after it, and all of a list in order or shuffled", async () => {
    const m = {
      ...MUSIC,
      people: [{ person: ALEX, spotify: SP_ALEX, liked_songs: "library://liked" }],
    };
    const o = await openMusic(m);
    await folder(o, "current_user_saved_tracks");
    await o.tap('#music .tile[data-i="0"]');
    expect(o.sim.of("music_assistant.play_media").at(-1)).toEqual({
      entity_id: KITCHEN_MA,
      media_id: ["https://open.spotify.com/track/a", "https://open.spotify.com/track/b"],
      media_type: "track",
      enqueue: "replace",
    });
    o.sim.calls = [];
    await o.tap('#music [data-act="spall"][data-s="1"]');
    expect(o.sim.calls.map((c) => `${c.domain}.${c.service}`)).toEqual([
      "media_player.shuffle_set",
      "music_assistant.play_media",
      "media_player.shuffle_set",
    ]);
    expect(o.sim.of("music_assistant.play_media")[0]).toEqual({
      entity_id: KITCHEN_MA,
      media_id: "library://liked",
      media_type: "playlist",
      enqueue: "replace",
    });
    o.sim.calls = [];
    await o.tap('#music [data-act="spall"][data-s="0"]');
    expect(o.sim.of("media_player.shuffle_set")).toEqual([
      { entity_id: KITCHEN_MA, shuffle: false },
    ]);
  });

  it("plays Spotify links on Sonos itself, the first replacing the queue and the rest after it", async () => {
    const o = await openMusic(sonos);
    await folder(o, "current_user_top_tracks");
    await o.tap('#music [data-act="spall"][data-s="1"]');
    expect(o.sim.calls.map((c) => [c.service, c.data.media_content_id, c.data.enqueue])).toEqual([
      ["play_media", "https://open.spotify.com/track/a", undefined],
      ["play_media", "https://open.spotify.com/track/b", "add"],
      ["shuffle_set", undefined, undefined],
    ]);
    o.sim.calls = [];
    await o.tap('#music .tile[data-i="2"]');
    expect(o.sim.calls.map((c) => [c.service, c.data.media_content_id])).toEqual([
      ["play_media", "https://open.spotify.com/album/c"],
    ]);
  });

  it("stops adding links once Sonos refuses one", async () => {
    const o = await openMusic(sonos);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await folder(o, "current_user_top_tracks");
    o.sim.fail.set("media_player.play_media", new Error("Invalid"));
    await o.tap('#music [data-act="spall"][data-s="1"]');
    expect(o.sim.calls.map((c) => c.service)).toEqual(["play_media"]);
    expect(o.text("#snack span")).toBe("Top tracks: Invalid");
  });

  it("offers Sonos when Music Assistant can't play it", async () => {
    const o = await openMusic();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await folder(o);
    o.sim.fail.set("music_assistant.play_media", new Error("Music Assistant error"));
    await o.tap('#music .tile[data-i="0"]');
    expect(o.text("#snack span")).toBe("Music Assistant couldn't play Road Trip.");
    o.sim.fail.clear();
    o.$("#snack button").click();
    await flush();
    expect(o.sim.of("media_player.play_media")).toEqual([
      {
        entity_id: KITCHEN,
        media_content_id: "https://open.spotify.com/playlist/road",
        media_content_type: "music",
      },
    ]);
    o.sim.fail.set("media_player.play_media", new Error("Unavailable"));
    o.sim.fail.set("music_assistant.play_media", new Error("Music Assistant error"));
    await o.tap('#music .tile[data-i="0"]');
    o.$("#snack button").click();
    await flush();
    expect(o.text("#snack span")).toBe("Couldn't reach Road Trip. Check that it has power.");
  });

  it("says when a room has no way to play the person's Spotify", async () => {
    const o = await openMusic(sonos);
    await folder(o);
    o.page.m = { ...o.page.m, link_account: null };
    await o.tap('#music .tile[data-i="0"]');
    expect(o.text("#snack span")).toBe(
      "Kitchen has no Music Assistant player, so Alex's Spotify can't play there.",
    );
  });

  it("plays on the Google speaker through its Music Assistant player, asking before it takes it", async () => {
    const states = house();
    states[DEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Theirs" }];
    const o = await openMusic(MUSIC, states);
    await o.tap(`#list [data-g="${KITCHEN}"]`);
    await o.tap('#music [data-act="ptarget"][data-t="speaker"]');
    expect(o.text('#music [data-act="pspk"]')).toBe("Den speaker · playing");
    await o.tap(`#music [data-act="pspk"][data-e="${DEN}"]`);
    await o.tap('#music [data-act="spcat"][data-c="current_user_playlists"]');
    await o.tap('#music .tile[data-i="0"]');
    expect(o.text("#scrim h2")).toBe("Take Den speaker?");
    await o.tap('#scrim [data-r="0"]');
    expect(o.sim.of("music_assistant.play_media")).toEqual([]);
    await o.tap('#music .tile[data-i="0"]');
    await o.tap('#scrim [data-r="1"]');
    expect(o.sim.of("music_assistant.play_media")[0]?.entity_id).toBe(DEN_MA);
  });

  it("plays nothing on a speaker chosen in Play music once it is no place to play", async () => {
    const two = {
      ...MUSIC,
      speakers: [
        { entity: DEN, assistant: DEN_MA },
        { entity: HALL, assistant: HALL_MA },
      ],
    };
    const states = house();
    states[HALL_MA] = ["idle", { friendly_name: "Hall (MA)" }];
    const o = await openMusic(two, states);
    await o.tap('#music [data-act="ptarget"][data-t="speaker"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_playlists"]');
    // no speaker chosen yet: ⋯ still plays, and nothing starts
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="play"]');
    expect(o.sim.calls).toEqual([]);
    await o.tap(`#music [data-act="pspk"][data-e="${DEN}"]`);
    // the menu is open while the screen turns to a phone's and the speaker goes away
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    vi.spyOn(o.page.el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 800));
    o.page._layout();
    o.sim.set(DEN_MA, "unavailable");
    o.sim.push();
    await flush();
    await o.tap('#scrim [data-r="play"]');
    expect(o.sim.calls).toEqual([]);
  });

  it("does nothing for an item that is gone", async () => {
    const o = await openMusic();
    await folder(o);
    await spItem(o.page, 9);
    await spMenu(o.page, 9);
    expect(o.sim.calls).toEqual([]);
    if (o.page.pl) o.page.pl.person = "shared";
    await spItem(o.page, 0);
    await spMenu(o.page, 0);
    await spAll(o.page, false);
    await loadSp(o.page);
    expect(o.sim.calls).toEqual([]);
  });
});

/** The kitchen plays Alex' Spotify through Sonos. */
function kitchenPlays(more: Readonly<Record<string, unknown>> = {}): Record<string, StateEntry> {
  return {
    ...house(),
    [KITCHEN]: [
      "playing",
      { ...room("Kitchen")[1], ...song("Fast Car"), group_members: [KITCHEN], ...more },
    ],
  };
}

describe("the ⋯ menu of Spotify music", () => {
  it("plays, shuffles, opens and adds a playlist to Sonos's queue", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    await folder(o);
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    expect(o.text("#scrim h2")).toBe("Road Trip");
    expect(o.text("#scrim .dsub")).toBe("Plays in Kitchen");
    expect(o.all("#scrim .mopt").map((b) => b.textContent)).toEqual([
      "Play",
      "Shuffle",
      "Play next",
      "Add to queue",
      "Show songs",
    ]);
    await o.tap('#scrim [data-r="next"]');
    expect(o.sim.of("media_player.play_media")).toEqual([
      {
        entity_id: KITCHEN,
        media_content_id: "https://open.spotify.com/playlist/road",
        media_content_type: "music",
        enqueue: "next",
      },
    ]);
    expect(o.text("#snack span")).toBe("Road Trip plays next in Kitchen");
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="shuffle"]');
    expect(o.sim.of("media_player.shuffle_set").at(-1)).toEqual({
      entity_id: KITCHEN,
      shuffle: true,
    });
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="play"]');
    expect(o.sim.of("media_player.play_media").at(-1)?.enqueue).toBeUndefined();
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    o.$("#scrim").click();
    await flush();
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r=""]');
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="open"]');
    expect(o.text('#music [data-act="spback"]')).toBe("Playlists");
  });

  it("adds every song of a list after the song playing, the last first", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    await folder(o, "current_user_recently_played");
    await o.tap('#music [data-act="spmore"][data-i="-1"]');
    expect(o.text("#scrim .dsub")).toBe("Plays in Kitchen");
    await o.tap('#scrim [data-r="next"]');
    expect(o.sim.of("media_player.play_media").map((d) => d.media_content_id)).toEqual([
      "https://open.spotify.com/track/b",
      "https://open.spotify.com/track/a",
    ]);
    expect(o.text("#snack span")).toBe("Recently played plays next in Kitchen");
    await o.tap('#music [data-act="spmore"][data-i="-1"]');
    await o.tap('#scrim [data-r="add"]');
    expect(o.text("#snack span")).toBe("Added Recently played to the queue in Kitchen");
  });

  it("adds a song from its tile", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    await folder(o, "current_user_recently_played");
    await o.tap('#music [data-act="spmore"][data-i="1"]');
    expect(o.all("#scrim .mopt").map((b) => b.textContent)).toEqual([
      "Play",
      "Play next",
      "Add to queue",
    ]);
    await o.tap('#scrim [data-r="add"]');
    expect(o.text("#snack span")).toBe("Added Song B to the queue in Kitchen");
  });

  it("adds to Music Assistant's queue while it plays there", async () => {
    const states = house();
    states[KITCHEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Assistant song" }];
    const o = await openMusic(MUSIC, states);
    await folder(o);
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    expect(o.text("#scrim .dsub")).toBe("Plays in Kitchen");
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("music_assistant.play_media")).toEqual([
      {
        entity_id: KITCHEN_MA,
        media_id: "https://open.spotify.com/playlist/road",
        media_type: "playlist",
        enqueue: "add",
      },
    ]);
  });

  it("adds a list of songs to Music Assistant's queue, and liked songs from the person's library", async () => {
    const states = house();
    states[KITCHEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Assistant song" }];
    const m = {
      ...MUSIC,
      people: [{ person: ALEX, spotify: SP_ALEX, liked_songs: "library://liked" }],
    };
    const o = await openMusic(m, states);
    await folder(o, "current_user_top_tracks");
    await o.tap('#music [data-act="spmore"][data-i="-1"]');
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("music_assistant.play_media").at(-1)?.media_id).toEqual([
      "https://open.spotify.com/track/a",
      "https://open.spotify.com/track/b",
    ]);
    expect(o.text("#snack span")).toBe("Added Top tracks to the queue in Kitchen");
    await o.tap('#music [data-act="spback"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_saved_tracks"]');
    await o.tap('#music [data-act="spmore"][data-i="-1"]');
    await o.tap('#scrim [data-r="next"]');
    expect(o.sim.of("music_assistant.play_media").at(-1)).toEqual({
      entity_id: KITCHEN_MA,
      media_id: "library://liked",
      media_type: "playlist",
      enqueue: "next",
    });
  });

  it("adds songs at the end of a person's Spotify Connect, and nothing else", async () => {
    const states = kitchenPlays({
      source: "Spotify Connect",
      media_content_id: "x-sonos-vli:abc",
      media_playlist: undefined,
    });
    states[SP_ALEX] = [
      "playing",
      { friendly_name: "Spotify Alex", source: "Kitchen", media_playlist: "Mine" },
    ];
    const o = await openMusic(MUSIC, states);
    expect(o.text("#list .grow.sel .gc")).toBe("Mine");
    await o.tap(`#music [data-act="proom"][data-e="${KITCHEN}"]`);
    await o.tap(`#music [data-act="proom"][data-e="${KITCHEN}"]`);
    await folder(o, "current_user_top_tracks");
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    expect(o.all("#scrim .mopt").map((b) => b.textContent)).toEqual(["Play", "Add to queue"]);
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("media_player.play_media")).toEqual([
      {
        entity_id: SP_ALEX,
        media_content_id: "spotify:track:a",
        media_content_type: "spotify://track",
        enqueue: "add",
      },
    ]);
    await o.tap('#music [data-act="spmore"][data-i="2"]');
    expect(o.all("#scrim .mopt").map((b) => b.textContent)).toEqual([
      "Play",
      "Shuffle",
      "Show songs",
    ]);
    expect(o.text("#scrim .dsub")).toBe("Plays in Kitchen");
  });

  it("offers no queue for radio, a line-in, or a Spotify Connect whose person isn't known", async () => {
    for (const more of [
      { media_content_id: "x-sonosapi-stream:radio" },
      { source: "TV" },
      { source: "Spotify Connect", media_content_id: "x-sonos-vli:zzz" },
    ]) {
      const o = await openMusic(MUSIC, kitchenPlays(more));
      await folder(o);
      await o.tap('#music [data-act="spmore"][data-i="0"]');
      expect(o.all("#scrim .mopt").map((b) => b.textContent)).toEqual([
        "Play",
        "Shuffle",
        "Show songs",
      ]);
      expect(o.text("#scrim .dsub")).toBe("Playlist");
      await o.tap('#scrim [data-r=""]');
      document.body.replaceChildren();
    }
  });

  it("does nothing when what it adds to is gone", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    await folder(o);
    const p = person(o, 0);
    await spQueue(o.page, p, null, "add");
    await spQueue(o.page, p, { key: "x", title: "X", uris: [], type: "track" }, "add", null);
    expect(o.sim.calls).toEqual([]);
    o.sim.fail.set("media_player.play_media", new Error("no"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await spQueue(
      o.page,
      p,
      { key: "x", title: "X", uris: ["spotify:track:x"], type: "track" },
      "add",
    );
    expect(o.text("#snack span")).toBe("X: no");
    expect(qTarget(o.page, undefined)).toBeNull();
  });
});

describe("Spotify on the stereo", () => {
  async function stereo(states = house()): Promise<Opened> {
    const o = await openMusic(MUSIC, states);
    await o.tap('#music [data-act="ptarget"][data-t="stereo"]');
    return o;
  }

  it("turns the receiver on, on its Spotify input, and plays the song there through the person's Spotify", async () => {
    const o = await stereo();
    await o.tap('#music [data-act="spcat"][data-c="current_user_top_tracks"]');
    expect(o.all('#music [data-act="spall"]')).toHaveLength(0);
    await o.tap('#music .tile[data-i="1"]');
    expect(o.text("#music .state")).toBe("ReceiverStarting the stereo…");
    expect(o.text('#list [data-g="stereo"] .gt')).toBe("Starting music…");
    await vi.advanceTimersByTimeAsync(4000);
    await vi.advanceTimersByTimeAsync(1500);
    await vi.advanceTimersByTimeAsync(1000);
    await flush();
    expect(o.sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `turn_on ${RECEIVER}`,
      `select_source ${RECEIVER}`,
      `select_source ${SP_ALEX}`,
      `play_media ${SP_ALEX}`,
    ]);
    expect(o.sim.of("media_player.play_media")[0]).toEqual({
      entity_id: SP_ALEX,
      media_content_id: "spotify:track:b",
      media_content_type: "spotify://track",
    });
    expect(o.page.sel).toBe("stereo");
    expect(o.text('#list [data-g="stereo"] .gt')).toBe("Spotify song");
  });

  it("plays a whole list on the stereo, shuffled, when the receiver is on already", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    const o = await stereo(states);
    await o.tap('#music [data-act="spcat"][data-c="current_user_saved_tracks"]');
    await o.tap('#music [data-act="spall"][data-s="1"]');
    await vi.advanceTimersByTimeAsync(1000);
    await flush();
    expect(o.sim.calls.map((c) => c.service)).toEqual([
      "select_source",
      "shuffle_set",
      "play_media",
    ]);
    expect(o.sim.of("media_player.play_media")[0]?.media_content_id).toBe(
      "current_user_saved_tracks",
    );
  });

  it("continues what the person played last", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    const o = await stereo(states);
    await o.tap('#music [data-act="stcont"]');
    await vi.advanceTimersByTimeAsync(1000);
    await flush();
    expect(o.sim.calls.map((c) => c.service)).toEqual(["select_source", "media_play"]);
  });

  it("asks before it takes the stereo from the TV", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "TV" }];
    const o = await stereo(states);
    await o.tap('#music [data-act="stcont"]');
    expect(o.text("#scrim h2")).toBe("Take the stereo from the TV?");
    await o.tap('#scrim [data-r="0"]');
    expect(o.sim.calls).toEqual([]);
  });

  it("says when the stereo didn't start, and tries again", async () => {
    const o = await stereo();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    o.sim.fail.set("media_player.turn_on", new Error("unreachable"));
    await o.tap('#music [data-act="stcont"]');
    expect(o.text("#music .state")).toBe(
      "The stereo didn't startCheck that it has power.Try again",
    );
    o.sim.fail.clear();
    o.sim.fail.set("media_player.select_source", new Error("bad source"));
    await o.tap('#music [data-act="stretry"]');
    await vi.advanceTimersByTimeAsync(4000);
    await flush();
    expect(o.text("#music .state")).toContain("The stereo didn't start");
    o.sim.fail.clear();
    o.sim.fail.set("media_player.media_play", new Error("no"));
    await o.tap('#music [data-act="stretry"]');
    await vi.advanceTimersByTimeAsync(1500);
    await vi.advanceTimersByTimeAsync(1000);
    await flush();
    expect(o.text("#music .state")).toContain("The stereo didn't start");
  });

  it("gives up when the person's Spotify can't find the stereo", async () => {
    const o = await stereo();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    o.sim.fail.set("media_player.select_source", new Error("no device"));
    o.sim.set(RECEIVER, "on", { source: "Spotify" });
    o.sim.push();
    await flush();
    await o.tap('#music [data-act="stcont"]');
    expect(o.sim.of("media_player.select_source")).toEqual([
      { entity_id: SP_ALEX, source: "Receiver Living" },
    ]);
    expect(o.text("#music .state")).toContain("The stereo didn't start");
  });

  it("gives up when the stereo never plays", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    const o = await stereo(states);
    o.sim.act = false;
    await o.tap('#music [data-act="stcont"]');
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(21000);
    expect(o.text("#music .state")).toContain("The stereo didn't start");
  });

  it("turns a start that hangs into a failure after 25 seconds", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    const o = await stereo(states);
    o.sim.act = false;
    const p = person(o, 0);
    o.page.stTry = { phase: "starting", t0: Date.now(), run: () => Promise.resolve() };
    o.page.render(true);
    expect(o.text('#list [data-g="stereo"] .gt')).toBe("Starting music…");
    await vi.advanceTimersByTimeAsync(26000);
    expect(o.text("#music .state")).toContain("The stereo didn't start");
    o.page.stTry = null;
    o.page.md = undefined;
    await startStereo(o.page, p, null, null, null, "");
    expect(o.sim.calls).toEqual([]);
  });

  it("adds songs to the person's Spotify while it plays on the stereo", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    states[SP_ALEX] = [
      "playing",
      {
        friendly_name: "Spotify Alex",
        source: "Receiver Living",
        source_list: ["Receiver Living"],
        media_title: "X",
      },
    ];
    const o = await stereo(states);
    await o.tap('#music [data-act="spcat"][data-c="current_user_top_tracks"]');
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    expect(o.text("#scrim .dsub")).toBe("in Receiver");
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("media_player.play_media")[0]?.entity_id).toBe(SP_ALEX);
  });
});

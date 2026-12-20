import { describe, expect, it } from "vitest";
import { LIKED, type MusicPerson } from "../../src/model/music.ts";
import type { Plan, SpPath } from "../../src/model/music-play.ts";
import {
  browseItem,
  queueTarget,
  spBrowse,
  spEntry,
  spError,
  spSelection,
  type BrowseItem,
} from "../../src/model/music-spotify.ts";
import { fakeHass } from "../fixtures/hass.ts";
import {
  ALEX,
  DEN,
  DEN_MA,
  KITCHEN,
  KITCHEN_MA,
  LOUNGE,
  RECEIVER,
  SP_ALEX,
  SP_SAM,
  house,
  modelOf,
  type StateEntry,
  room,
  song,
} from "../fixtures/music.ts";

const item = (title: string, type: string, play = true, expand = false): BrowseItem =>
  browseItem({
    title,
    media_content_id: `spotify://acc/spotify:${type}:${title}`,
    media_content_type: `spotify://${type}`,
    can_play: play,
    can_expand: expand,
  });

const ITEMS = [item("a", "track"), item("b", "track"), item("c", "album", true, true)];
const SONGS: SpPath = { id: "current_user_top_tracks", type: "spotify://top", n: "Top tracks" };

function plan(more: Partial<Plan> = {}): Plan {
  return {
    from: null,
    g: null,
    rooms: new Set(),
    spk: null,
    last: [],
    target: "sonos",
    person: ALEX,
    tab: "sp",
    path: [],
    open: {},
    ...more,
  };
}

describe("browseItem", () => {
  it("reads an item of the media browser, with what is missing empty", () => {
    expect(browseItem({ title: "A", can_play: true, thumbnail: "" })).toStrictEqual({
      title: "A",
      media_content_id: "",
      media_content_type: "",
      media_class: "",
      can_play: true,
      can_expand: false,
      thumbnail: null,
    });
    expect(browseItem({}).title).toBe("");
  });
});

describe("spSelection", () => {
  it("plays one item that can be played", () => {
    expect(spSelection(SONGS, ITEMS, undefined, 2)).toStrictEqual({
      key: "spotify:album:c",
      title: "c",
      uris: ["spotify:album:c"],
      type: "album",
      it: ITEMS[2],
    });
    expect(spSelection(SONGS, [item("x", "track", false)], undefined, 0)).toBeNull();
    expect(spSelection(SONGS, ITEMS, undefined, 9)).toBeNull();
  });

  it("plays a song and the songs after it, or the whole list", () => {
    expect(spSelection(SONGS, ITEMS, undefined, 1, true)).toStrictEqual({
      key: "spotify:track:b",
      title: "b",
      uris: ["spotify:track:b"],
      type: "track",
      all: false,
      ctx: null,
      ma: null,
    });
    expect(spSelection(SONGS, ITEMS, undefined, 0, true, true)).toMatchObject({
      key: SONGS.id,
      title: "Top tracks",
      uris: ["spotify:track:a", "spotify:track:b"],
      all: true,
    });
    expect(spSelection(SONGS, ITEMS, undefined, 2, true)).toBeNull();
    expect(spSelection(SONGS, [], undefined, 0, true, true)).toBeNull();
  });

  it("plays an opened playlist as itself", () => {
    const top: SpPath = {
      id: "spotify:playlist:p",
      type: "spotify://playlist",
      n: "P",
      play: true,
    };
    expect(spSelection(top, ITEMS, undefined, 0, true, true)).toStrictEqual({
      key: "spotify:playlist:p",
      title: "P",
      uris: ["spotify:playlist:p"],
      type: "playlist",
      all: true,
    });
  });

  it("plays the liked songs as one, and from Music Assistant's playlist of them", () => {
    const liked: SpPath = { id: LIKED, type: "spotify://liked", n: "Liked songs" };
    expect(
      spSelection(
        liked,
        ITEMS,
        { person: ALEX, spotify: SP_ALEX, account: null, liked_songs: "library://playlist/9" },
        0,
        true,
        true,
      ),
    ).toMatchObject({ ctx: LIKED, ma: "library://playlist/9" });
    expect(spSelection(liked, ITEMS, undefined, 0, true, true)).toMatchObject({
      ctx: LIKED,
      ma: null,
    });
  });
});

describe("queueTarget", () => {
  it("adds to the stereo through the Spotify that plays there", () => {
    const h = house();
    const on = modelOf({
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
      [SP_SAM]: ["playing", { source: "Receiver Living", media_title: "Slow" }],
    });
    expect(queueTarget(on.md, plan({ target: "stereo" }), true)).toStrictEqual({
      kind: "spotify",
      ent: SP_SAM,
      name: "Receiver",
    });
    expect(queueTarget(modelOf().md, plan({ target: "stereo" }), true)).toBeNull();
  });

  it("adds to Sonos's queue from the link account, else to nothing", () => {
    const { md } = modelOf({
      ...house(),
      [KITCHEN]: ["paused", { ...room("Kitchen")[1], ...song("One"), group_members: [KITCHEN] }],
    });
    const pl = plan({ rooms: new Set([LOUNGE, KITCHEN]) });
    expect(queueTarget(md, pl, true)).toStrictEqual({
      kind: "sonos",
      ent: KITCHEN,
      name: "Kitchen",
    });
    expect(queueTarget(md, pl, false)).toBeNull();
    expect(queueTarget(md, plan({ rooms: new Set([LOUNGE]) }), true)).toBeNull();
  });

  it("adds nothing to the radio", () => {
    const { md } = modelOf({
      ...house(),
      [KITCHEN]: [
        "playing",
        {
          ...room("Kitchen")[1],
          group_members: [KITCHEN],
          media_content_id: "x-sonosapi-stream:1",
        },
      ],
    });
    expect(queueTarget(md, plan({ rooms: new Set([KITCHEN]) }), true)).toBeNull();
  });

  it("adds to Music Assistant's queue where it plays", () => {
    const { md } = modelOf({
      ...house(),
      [KITCHEN_MA]: ["playing", { app_id: "music_assistant", media_title: "MA song" }],
      [DEN_MA]: ["playing", { app_id: "music_assistant", media_title: "MA song" }],
    });
    expect(queueTarget(md, plan({ rooms: new Set([KITCHEN]) }), false)).toStrictEqual({
      kind: "ma",
      ent: KITCHEN_MA,
      name: "Kitchen",
    });
    expect(queueTarget(md, plan({ target: "speaker", spk: DEN }), false)).toMatchObject({
      kind: "ma",
      ent: DEN_MA,
    });
    expect(queueTarget(md, plan({ target: "speaker", spk: null }), false)).toBeNull();
  });

  it("adds to the Spotify that plays a room through Spotify Connect, when it is known", () => {
    const connect = (sp: StateEntry) =>
      modelOf({
        ...house(),
        [KITCHEN]: [
          "playing",
          {
            ...room("Kitchen")[1],
            ...song("Song"),
            group_members: [KITCHEN],
            source: "Spotify Connect",
            media_content_id: "x-sonos-vli:abc",
          },
        ],
        [SP_ALEX]: sp,
      }).md;
    const pl = plan({ rooms: new Set([KITCHEN]) });
    const known = connect(["playing", { source: "Kitchen", media_title: "Song" }]);
    expect(queueTarget(known, pl, false)).toStrictEqual({
      kind: "spotify",
      ent: SP_ALEX,
      name: "Kitchen",
    });
    expect(queueTarget(connect(["idle", {}]), pl, true)).toBeNull();
  });
});

describe("spEntry", () => {
  const person = (more: Partial<MusicPerson> = {}): MusicPerson => ({
    person: ALEX,
    spotify: SP_ALEX,
    account: null,
    name: "Alex",
    pic: null,
    user: null,
    ini: "A",
    ...more,
  });

  it("takes the YAML's entry, else the device's account", () => {
    const h = fakeHass(
      {},
      {
        entities: { [SP_ALEX]: { device_id: "d1" }, [SP_SAM]: { device_id: "d2" } },
        devices: { d1: { primary_config_entry: "e1" }, d2: { config_entries: ["e2"] } },
      },
    );
    expect(spEntry(h, person({ spotify_entry: "yaml" }))).toBe("yaml");
    expect(spEntry(h, person())).toBe("e1");
    expect(spEntry(h, person({ spotify: SP_SAM }))).toBe("e2");
    expect(spEntry(h, person({ spotify: null }))).toBeNull();
    expect(spEntry(undefined, person())).toBeNull();
  });
});

describe("spBrowse", () => {
  it("browses through a Sonos room with the account, else through the person's player", () => {
    expect(spBrowse(SP_ALEX, SONGS, "e1", KITCHEN)).toStrictEqual({
      type: "media_player/browse_media",
      entity_id: KITCHEN,
      media_content_type: SONGS.type,
      media_content_id: `spotify://e1/${SONGS.id}`,
    });
    const deep: SpPath = { id: "spotify://e1/spotify:album:x", type: "spotify://album", n: "X" };
    expect(spBrowse(SP_ALEX, deep, "e1", KITCHEN).media_content_id).toBe(deep.id);
    expect(spBrowse(SP_ALEX, SONGS, null, KITCHEN)).toStrictEqual({
      type: "media_player/browse_media",
      entity_id: SP_ALEX,
      media_content_id: SONGS.id,
      media_content_type: SONGS.type,
    });
    expect(spBrowse(SP_ALEX, SONGS, "e1", undefined).entity_id).toBe(SP_ALEX);
  });
});

describe("spError", () => {
  it("says what went wrong, on one line", () => {
    expect(spError({ message: "No\nmore" })).toBe("No");
    expect(spError({ code: "not_found" })).toBe("not_found");
    expect(spError(undefined)).toBe("");
    expect(spError("y".repeat(200))).toBe("y".repeat(160));
  });
});

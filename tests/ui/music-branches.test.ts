import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { idleUi } from "../../src/config/card.ts";
import { html } from "lit";
import { MusicPage } from "../../src/ui/music/page.ts";
import {
  DEN,
  ALEX,
  DEN_MA,
  KITCHEN_MA,
  HALL,
  KITCHEN,
  LOUNGE,
  MUSIC,
  PORCH,
  RECEIVER,
  SAM,
  SP_ALEX,
  SP_SAM,
  STUDY,
  flush,
  house,
  openMusic,
  room,
  song,
  type Opened,
  type StateEntry,
} from "../fixtures/music.ts";
import { selInfo, unitName } from "../../src/model/music-now.ts";
import { snapshot } from "../../src/model/music-play.ts";
import { act as actOn } from "../../src/ui/music/actions.ts";
import { pend } from "../../src/ui/music/busy.ts";
import { call, quiet, ws } from "../../src/ui/music/calls.ts";
import { stopAll } from "../../src/ui/music/commands.ts";
import { dialog, menu } from "../../src/ui/music/dialogs.ts";
import { positions, sheetHtml } from "../../src/ui/music/now.ts";
import { playHtml, stereoHint } from "../../src/ui/music/play.ts";
import { queueHtml } from "../../src/ui/music/queue.ts";
import { range, setGroupVolume } from "../../src/ui/music/speakers.ts";
import { spAll, spHtml, spItem, spSel, spTop } from "../../src/ui/music/spotify.ts";
import { joinRooms, markStarted, spGo, startFav, startStereo } from "../../src/ui/music/start.ts";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-01-01T00:10:00Z") });
  localStorage.clear();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const gm = { group_members: [KITCHEN, LOUNGE] };

/** The kitchen and the lounge play Alex' song. */
function group(more: Readonly<Record<string, unknown>> = {}): Record<string, StateEntry> {
  return {
    ...house(),
    [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("Fast Car"), ...gm, ...more }],
    [LOUNGE]: ["playing", { ...room("Lounge")[1], volume_level: 0.5, ...gm }],
  };
}

/** The receiver plays Sam's Spotify. */
function stereo(
  on = true,
  more: Readonly<Record<string, unknown>> = {},
): Record<string, StateEntry> {
  const h = house();
  return {
    ...h,
    [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify", volume_level: 0.5, ...more }],
    [SP_SAM]: [
      on ? "playing" : "idle",
      {
        friendly_name: "Spotify Sam",
        source: "Receiver Living",
        media_title: "Slow Song",
        media_artist: "Singer",
      },
    ],
  };
}

const boom = new Error("boom");

/** Taps a control by its action, the way a tap on the page does, with its data. */
function act(o: Opened, a: string, d: Record<string, string> = {}): void {
  actOn(o.page, a, d);
}

describe("controls that Home Assistant refuses", () => {
  it("takes back what a speaker's stop started when the stop fails", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [HALL]: ["playing", { friendly_name: "Hall display", media_title: "News" }],
    });
    o.sim.fail.set("media_player.media_stop", boom);
    await o.tap(`[data-act="stop-spk"][data-e="${HALL}"]`);
    expect(o.page.busy?.has(`spk:${HALL}`)).toBe(false);
  });

  it("takes back a group's play or pause, its song change, shuffle and repeat when they fail", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#np [data-act="np"].npi');
    for (const s of [
      "media_play_pause",
      "media_next_track",
      "media_previous_track",
      "shuffle_set",
      "repeat_set",
    ])
      o.sim.fail.set(`media_player.${s}`, boom);
    for (const [a, k] of [
      ["pp", `pp:${KITCHEN}`],
      ["next", `next:${KITCHEN}`],
      ["prev", `prev:${KITCHEN}`],
      ["shuffle", `shuffle:${KITCHEN}`],
      ["repeat", `repeat:${KITCHEN}`],
    ] as const) {
      await o.tap(`#sheet [data-act="${a}"]`);
      expect(o.page.busy?.has(k)).toBe(false);
    }
  });

  it("ignores a second tap on play or pause that comes straight after the first", async () => {
    const o = await openMusic(MUSIC, group());
    o.sim.act = false;
    await o.tap('#np [data-act="pp"]');
    await o.tap('#np [data-act="pp"]');
    expect(o.sim.of("media_player.media_play_pause")).toHaveLength(1);
  });

  it("takes back the stereo's play, pause, song change and shuffle when they fail", async () => {
    const o = await openMusic(MUSIC, stereo());
    await o.tap('#np [data-act="np"].npi');
    for (const s of ["media_play_pause", "media_next_track", "shuffle_set", "repeat_set"])
      o.sim.fail.set(`media_player.${s}`, boom);
    for (const [a, k] of [
      ["pp", "pp:stereo"],
      ["next", "next:stereo"],
      ["shuffle", "shuffle:stereo"],
      ["repeat", "repeat:stereo"],
    ] as const) {
      await o.tap(`#sheet [data-act="${a}"]`);
      expect(o.page.busy?.has(k)).toBe(false);
    }
  });

  it("takes back the stereo's pause on its own radio when it fails", async () => {
    const h = house();
    const o = await openMusic(MUSIC, {
      ...h,
      [RECEIVER]: [
        "playing",
        { ...h[RECEIVER]?.[1], source: "NET RADIO", media_title: "Radio One" },
      ],
    });
    await o.tap('#np [data-act="np"].npi');
    o.sim.fail.set("media_player.media_pause", boom);
    await o.tap('#sheet [data-act="pp"]');
    expect(o.page.busy?.has("pp:stereo")).toBe(false);
  });

  it("takes back a turn-off of the stereo when it fails, and when the pause before it does", async () => {
    const o = await openMusic(MUSIC, stereo());
    await o.tap('#np [data-act="np"].npi');
    o.sim.fail.set("media_player.turn_off", boom);
    o.sim.fail.set("media_player.media_pause", boom);
    await o.tap('#sheet [data-act="stoff"]');
    expect(o.page.busy?.has("stoff")).toBe(false);
  });

  it("takes back a song of the queue that fails to play", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#np [data-act="np"].npi');
    await o.tap('#sheet [data-act="queue"]');
    o.sim.fail.set("sonos.play_queue", boom);
    await o.tap('#sheet [data-act="qplay"]');
    expect(o.page.busy?.has("q:0")).toBe(false);
    o.sim.fail.set("sonos.remove_from_queue", boom);
    const n = o.page.q?.items.length;
    await o.tap('#sheet [data-act="qdel"]');
    expect(o.page.q?.items).toHaveLength(n ?? -1);
  });

  it("does nothing for controls aimed at what is gone", async () => {
    const o = await openMusic(MUSIC, stereo());
    const gone = { g: "media_player.gone", e: "media_player.gone" };
    for (const a of [
      "pp",
      "prev",
      "next",
      "shuffle",
      "repeat",
      "gmute",
      "gvup",
      "gvdn",
      "sleep",
      "clear",
      "queue",
    ])
      act(o, a, gone);
    act(o, "qdel", { i: "0" });
    act(o, "qplay", { i: "0" });
    await flush();
    expect(o.sim.calls).toEqual([]);
  });

  it("does nothing for a stereo that is not configured", async () => {
    const { stereo: _s, ...rest } = MUSIC;
    const o = await openMusic(rest, house());
    act(o, "pp", { g: "stereo" });
    act(o, "stoff");
    act(o, "stcont");
    await flush();
    expect(o.sim.calls).toEqual([]);
    expect(_s).toBeTruthy();
  });

  it("does nothing with Play music's choices before the page has them", async () => {
    const o = await openMusic(MUSIC, house());
    o.page.pl = null;
    for (const a of ["ptarget", "proom", "pperson", "ptab", "acc", "spcat"]) act(o, a);
    act(o, "pspk");
    act(o, "spback");
    act(o, "spretry");
    await flush();
    expect(o.sim.calls).toEqual([]);
  });

  it("falls back to empty choices for controls without data", async () => {
    const o = await openMusic(MUSIC, group());
    for (const a of [
      "mute",
      "vup",
      "remove",
      "add",
      "roommenu",
      "acc",
      "pfav",
      "pspk",
      "ptab",
      "pperson",
      "proom",
      "spcat",
      "ptarget",
    ])
      act(o, a);
    await flush();
    expect(o.page.pl?.person).toBe("");
  });
});

describe("a page that has no Home Assistant yet", () => {
  it("does nothing for a tap, Stop all music, or a start of music", async () => {
    const o = await openMusic(MUSIC, house());
    const host = document.createElement("div");
    document.body.append(host);
    const page = new MusicPage(host, { music: o.page.cfg, idle: idleUi({}) });
    actOn(page, "pp", { g: KITCHEN });
    stopAll(page);
    positions(page);
    page._tick();
    markStarted(page, KITCHEN, "x");
    expect(await joinRooms(page)).toBeNull();
    await startFav(page, "Jazz FM");
    expect(await call(page, "media_player", "media_play", { entity_id: KITCHEN })).toBe(false);
    expect(await quiet(page, "media_player", "media_play", { entity_id: KITCHEN })).toBe(true);
    await spAll(page, false);
    page.destroy();
    expect(page.busy?.size ?? 0).toBe(0);
  });
});

describe("what Home Assistant says when a call fails", () => {
  it("says what an error of the player says, its first line only", async () => {
    const o = await openMusic(MUSIC, group());
    o.sim.fail.set("media_player.media_play_pause", new Error("Bad request\nsecond line"));
    await o.tap('#np [data-act="pp"]');
    expect(o.text("#snack span")).toBe("Kitchen and Lounge: Bad request");
  });

  it("names a player Home Assistant has no name for by its id, and one with a name by it", async () => {
    const o = await openMusic(MUSIC, group());
    o.sim.fail.set("media_player.media_play", new Error("unavailable"));
    await call(o.page, "media_player", "media_play", { entity_id: "media_player.nobody" });
    expect(o.text("#snack span")).toBe(
      "Couldn't reach media_player.nobody. Check that it has power.",
    );
    await call(o.page, "media_player", "media_play", { entity_id: [HALL, KITCHEN, DEN] });
    expect(o.text("#snack span")).toContain("Hall display");
  });

  it("names a speaker by the name the configuration gave it", async () => {
    const music = { ...MUSIC, speakers: [{ entity: HALL, name: "Hall box" }] };
    const o = await openMusic(music, group());
    o.sim.fail.set("media_player.media_play", boom);
    await call(o.page, "media_player", "media_play", { entity_id: HALL });
    expect(o.text("#snack span")).toBe("Hall box: boom");
  });

  it("tries the call again from the snackbar", async () => {
    const o = await openMusic(MUSIC, group());
    o.sim.fail.set("media_player.media_play_pause", boom);
    await o.tap('#np [data-act="pp"]');
    o.sim.fail.clear();
    await o.tap("#snack button");
    expect(o.sim.of("media_player.media_play_pause")).toHaveLength(2);
  });

  it("says nothing of an error with no message", async () => {
    const o = await openMusic(MUSIC, group());
    o.sim.fail.set("media_player.media_play_pause", "");
    await o.tap('#np [data-act="pp"]');
    expect(o.text("#snack span")).toContain("Couldn't reach");
    o.sim.fail.set("media_player.media_play_pause", "Timed out");
    await o.tap('#np [data-act="pp"]');
    expect(o.text("#snack span")).toContain("Couldn't reach");
  });
});

describe("the dialogs", () => {
  it("answers no to a question when the scrim around it is tapped, and ignores a tap on nothing", async () => {
    const o = await openMusic(MUSIC, group());
    const asked = dialog(o.page, { title: "Sure?", ok: "Yes" });
    o.$("#scrim .dlg").click();
    o.$("#scrim").click();
    expect(await asked).toBe(false);
    const again = dialog(o.page, { title: "Sure?", text: "Really", sub: "Kitchen", ok: "Yes" });
    o.$("#scrim").dispatchEvent(new MouseEvent("click"));
    expect(await again).toBe(false);
  });

  it("answers no to a menu when the scrim around it is tapped, and the key of the option chosen", async () => {
    const o = await openMusic(MUSIC, group());
    const opts = [{ k: "a", i: "play", n: "A" }] as const;
    const first = menu(o.page, "Menu", "", opts);
    o.$("#scrim .msheet").click();
    o.$("#scrim").click();
    expect(await first).toBeNull();
    const second = menu(o.page, "Menu", "Kitchen", opts);
    o.$('#scrim [data-r="a"]').click();
    expect(await second).toBe("a");
    const third = menu(o.page, "Menu", "", opts);
    o.$('#scrim [data-r=""]').click();
    expect(await third).toBeNull();
  });
});

/** Every room has its area's icon and a cover. */
const AREAS = {
  entities: {
    [KITCHEN]: { area_id: "k" },
    [LOUNGE]: { device_id: "d" },
    [DEN]: { area_id: "k" },
    [RECEIVER]: { area_id: "k" },
    [HALL]: { area_id: "k" },
  },
  devices: { d: { area_id: "k" } },
  areas: { k: { area_id: "k", icon: "mdi:sofa" } },
};

describe("the list of rooms", () => {
  it("shows a room's area icon, a cover, a paused speaker and a speaker that is gone", async () => {
    const h = group({ entity_picture: "/kitchen.png" });
    const o = await openMusic(
      { ...MUSIC, stereo: { entity: RECEIVER, icon: "mdi:speaker" } },
      {
        ...h,
        [HALL]: ["paused", { friendly_name: "Hall display", media_title: "News" }],
        [DEN]: ["playing", { friendly_name: "Den speaker", media_title: "Den song" }],
        [DEN_MA]: ["idle", { friendly_name: "Den speaker (MA)", mass_player_type: "player" }],
        [KITCHEN_MA]: ["unavailable", {}],
        [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
        [SP_SAM]: [
          "playing",
          {
            friendly_name: "Spotify Sam",
            source: "Receiver Living",
            media_title: "Slow",
            entity_picture: "/slow.png",
          },
        ],
      },
      { before: (sim) => (sim.more = AREAS) },
    );
    expect(o.all("#list ha-icon").length).toBeGreaterThan(2);
    expect(o.all("#list img").map((i) => i.getAttribute("src"))).toContain("/kitchen.png");
    expect(o.all("#list img").map((i) => i.getAttribute("src"))).toContain("/slow.png");
    expect(o.text("#list .srow")).toContain("Paused · News");
    o.sim.set(DEN, "unavailable");
    o.sim.push();
    await flush();
    expect(o.all("#list .off").length).toBeGreaterThan(0);
  });

  it("follows the room chosen to the one its group has now when a room leaves it", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap(`#list [data-g="${KITCHEN}"]`);
    expect(o.page.sel).toBe(KITCHEN);
    o.sim.set(KITCHEN, "playing", { group_members: [LOUNGE, KITCHEN] });
    o.sim.set(LOUNGE, "playing", { group_members: [LOUNGE, KITCHEN] });
    o.sim.push();
    await flush();
    expect(o.page.sel).toBe(LOUNGE);
    o.sim.set(KITCHEN, "unavailable");
    o.sim.set(LOUNGE, "unavailable");
    o.sim.push();
    await flush();
    expect(o.page.sel).toBe(PORCH);
  });

  it("opens on the stereo when it plays, or was used last, and else on the room used last", async () => {
    const playing = await openMusic(MUSIC, stereo());
    expect(playing.page.sel).toBe("stereo");
    document.body.replaceChildren();
    localStorage.setItem("house-music:lastSel", JSON.stringify("stereo"));
    const last = await openMusic(MUSIC, house());
    expect(last.page.sel).toBe("stereo");
    document.body.replaceChildren();
    localStorage.setItem("house-music:lastSel", JSON.stringify(PORCH));
    const room = await openMusic(MUSIC, house());
    expect(room.page.sel).toBe(PORCH);
    document.body.replaceChildren();
    localStorage.setItem("house-music:lastSel", JSON.stringify(DEN));
    const den = await openMusic(MUSIC, house());
    expect(den.page.sel).toBe(DEN);
    document.body.replaceChildren();
    const sonos = await openMusic({ ...MUSIC, play_through: ["sonos"] }, house());
    expect(sonos.page.sel).toBe(KITCHEN);
    document.body.replaceChildren();
    const { stereo: _s, ...rest } = MUSIC;
    const none = await openMusic(
      { ...rest, rooms: [{ entity: STUDY }], speakers: [] },
      { ...house(), [STUDY]: ["unavailable", {}] },
    );
    expect(none.page.sel).toBeNull();
    expect(_s).toBeTruthy();
  });
});

/** The porch plays a song of Alex'. */
function porchPlays(more: Readonly<Record<string, unknown>> = {}): Record<string, StateEntry> {
  return {
    ...group(),
    [PORCH]: [
      "playing",
      { ...room("Porch")[1], ...song("Porch Song"), group_members: [PORCH], ...more },
    ],
  };
}

describe("Now playing on a tablet, in other states", () => {
  it("offers the rooms that play for someone, or no one, to add to the group", async () => {
    const h = porchPlays();
    const o = await openMusic(MUSIC, {
      ...h,
      [STUDY]: ["playing", { ...room("Study")[1], group_members: [STUDY] }],
    });
    await o.tap('#np [data-act="np"].npi');
    expect(o.all("#sheet .chip").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Add Porch to the group. Alex is playing there",
      "Add Study to the group. playing there",
    ]);
    o.sim.set(PORCH, "unavailable");
    o.sim.push();
    await flush();
    expect(o.all("#sheet .chip")[0]?.getAttribute("aria-label")).toBe(
      "Add Porch to the group, unavailable",
    );
  });

  it("draws a room that plays radio with Live radio, and nothing to seek or skip", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [PORCH]: [
        "playing",
        {
          ...room("Porch")[1],
          group_members: [PORCH],
          media_title: "Jazz FM",
          media_channel: "Jazz FM 101",
          media_content_id: "x-sonosapi-stream:s1",
        },
      ],
    });
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet .live")).toBe("Live radio");
    expect(o.all("#sheet .tr button")).toHaveLength(1);
    expect(o.all('#np [data-act="prev"]')).toHaveLength(0);
  });

  it("draws a room with a cover, and one with nothing to play, and a song with no artist or list", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [KITCHEN]: [
        "playing",
        {
          ...room("Kitchen")[1],
          group_members: [KITCHEN],
          media_title: "Bare",
          entity_picture: "/cover.png",
        },
      ],
    });
    await o.tap('#np [data-act="np"].npi');
    expect(o.$("#sheet .art img").getAttribute("src")).toBe("/cover.png");
    expect(o.all("#sheet .t2, #sheet .t3, #sheet .live")).toHaveLength(0);
    await o.tap(`#list [data-g="${PORCH}"]`);
    expect(o.text("#sheet .t1")).toBe("Not playing");
    expect(o.text("#sheet .ph")).toContain("Play music");
  });

  it("draws the sheet of a room that is not playing, on a phone, without a queue or a clear", async () => {
    const o = await openMusic(MUSIC, house(), { width: 400 });
    await o.tap(`#list [data-g="${PORCH}"]`);
    expect(o.page.mopen).toBe(true);
    await o.tap('[data-act="mclose"]');
    await o.tap('#np [data-act="np"].npi');
    expect(o.all("#layer .ph [data-act]").map((b) => b.dataset.act)).toEqual(["npclose"]);
    await o.tap('#layer [data-act="else"]');
    expect(o.page.mopen).toBe(true);
    await o.tap('[data-act="pback"]');
    expect(o.page.layer).toBe("now");
  });

  it("shows a queue's header without a count, and a short queue without Show more", async () => {
    const o = await openMusic(MUSIC, group({ queue_size: 0 }));
    await o.tap('#np [data-act="np"].npi');
    expect(o.all('#sheet [data-act="queue"]')).toHaveLength(0);
    o.page.q = { coord: KITCHEN, items: [{}, {}, {}], loading: false, n: 0 };
    o.page.sheet = "queue";
    o.page.render(true);
    expect(o.text("#sheet small")).toBe("Kitchen + Lounge");
    expect(o.text("#sheet .qrow")).toContain("Song");
    expect(o.all('[data-act="qmore"]')).toHaveLength(0);
  });

  it("goes back from a queue that is no more, on a phone too", async () => {
    const o = await openMusic(MUSIC, group(), { width: 400 });
    await o.tap('#np [data-act="np"].npi');
    await o.tap('#layer [data-act="queue"]');
    expect(o.page.layer).toBe("queue");
    await o.tap('#layer [data-act="qback"]');
    expect(o.page.layer).toBe("now");
    await o.tap('#layer [data-act="queue"]');
    o.sim.set(KITCHEN, "idle", { media_title: undefined });
    o.sim.push();
    await flush();
    expect(o.page.layer).toBe("now");
  });

  it("shows how the stereo is, as the receiver's source says", async () => {
    const h = house();
    const o = await openMusic(MUSIC, {
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
    });
    await o.tap(`#list [data-g="stereo"]`);
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet .t2")).toBe("On · Spotify");
    o.sim.set(RECEIVER, "on", { source: "TV" });
    o.sim.push();
    await flush();
    expect(o.text("#sheet .t2")).toBe("On · the TV is using it");
    o.sim.set(RECEIVER, "off", { source: undefined });
    o.sim.push();
    await flush();
    expect(o.text("#sheet .t2")).toBe("Off");
  });

  it("draws the stereo with its cover and no one's name when it plays the radio", async () => {
    const o = await openMusic(MUSIC, stereo(true, { entity_picture: "/r.png" }));
    o.sim.set(SP_SAM, "playing", { entity_picture: "/s.png" });
    o.sim.push();
    await o.tap('#np [data-act="np"].npi');
    expect(o.$("#sheet .art img").getAttribute("src")).toBe("/s.png");
  });

  it("draws the stereo on a phone, and one with nothing known of its source", async () => {
    const o = await openMusic(MUSIC, stereo(false), { width: 400 });
    await o.tap(`#list [data-g="stereo"]`);
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#layer .t2")).toBe("On · Spotify");
    expect(o.all('#layer [data-act="stoff"]')).toHaveLength(1);
    await o.tap('#layer [data-act="else"]');
    expect(o.page.mopen).toBe(true);
  });
});

describe("the sleep timer's clock", () => {
  async function stops(more: Readonly<Record<string, unknown>>): Promise<string> {
    const o = await openMusic(MUSIC, group(), { before: (sim) => (sim.more = more) });
    await o.tap('#np [data-act="np"].npi');
    await o.tap('#sheet [data-act="sleep"]');
    await o.tap('#scrim [data-m="30"]');
    return o.text("#scrim .st");
  }

  it("shows the time as the person's profile says: 12 hours, 24 hours, or its language's own", async () => {
    expect(await stops({ locale: { language: "en-US", time_format: "12" } })).toMatch(/12:40\s?AM/);
    expect(await stops({ locale: { language: "en-GB", time_format: "24" } })).toBe(
      "Music stops at 00:40",
    );
    expect(await stops({ locale: { language: "en-GB", time_format: "language" } })).toBe(
      "Music stops at 00:40",
    );
    expect(await stops({ locale: {} })).toContain("Music stops at");
  });

  it("shows the time without a profile's language", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#np [data-act="np"].npi');
    o.sim.hass = { ...o.sim.hass, locale: undefined as never };
    o.page.hass = o.sim.hass;
    await o.tap('#sheet [data-act="sleep"]');
    await o.tap('#scrim [data-m="15"]');
    expect(o.text("#scrim .st")).toContain("Music stops at");
  });

  it("ignores a tap in the dialog that is on nothing", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#np [data-act="np"].npi');
    await o.tap('#sheet [data-act="sleep"]');
    o.$("#scrim .dlg").click();
    expect(o.$("#scrim").hidden).toBe(false);
  });
});

describe("a speaker that Home Assistant has lost", () => {
  it("keeps its sheet, with no volume to show", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [DEN]: ["playing", { friendly_name: "Den speaker", media_title: "Talk" }],
      [DEN_MA]: ["playing", { app_id: "music_assistant", media_title: "Talk" }],
    });
    expect(o.page.sel).toBe(DEN);
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet .vrow .vp")).toBe("0%");
    o.sim.set(DEN, null);
    o.sim.push();
    await flush();
    expect(o.page.sel).toBe(DEN);
    expect(o.all("#sheet .vrow")).toHaveLength(1);
  });
});

describe("a group of every room", () => {
  it("has no room left to add, and a room without a volume counts as silent", async () => {
    const all = { group_members: [KITCHEN, LOUNGE, PORCH, STUDY] };
    const h = house();
    const o = await openMusic(MUSIC, {
      ...h,
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("Fast Car"), ...all }],
      [LOUNGE]: ["playing", { friendly_name: "Lounge", ...all }],
      [PORCH]: ["playing", { friendly_name: "Porch", ...all }],
      [STUDY]: ["playing", { friendly_name: "Study", ...all }],
    });
    await o.tap('#np [data-act="np"].npi');
    expect(o.all("#sheet .chip")).toHaveLength(0);
    expect(o.all("#sheet .vrow .vp").map((e) => e.textContent)).toEqual([
      "8%",
      "30%",
      "0%",
      "0%",
      "0%",
    ]);
    await o.tap('#sheet [data-act="gvup"]');
    expect(o.sim.of("media_player.volume_set")).toHaveLength(4);
  });

  it("raises a group whose rooms are all silent to the volume asked", async () => {
    const gm0 = { group_members: [KITCHEN, LOUNGE] };
    const o = await openMusic(MUSIC, {
      ...house(),
      [KITCHEN]: ["playing", { friendly_name: "Kitchen", ...song("Fast Car"), ...gm0 }],
      [LOUNGE]: ["playing", { friendly_name: "Lounge", ...gm0 }],
    });
    setGroupVolume(o.page, KITCHEN, 0.4);
    await flush();
    expect(o.sim.of("media_player.volume_set").map((d) => d.volume_level)).toEqual([0.4, 0.4]);
    o.sim.calls = [];
    setGroupVolume(o.page, "media_player.gone", 0.4);
    expect(o.sim.calls).toEqual([]);
  });
});

describe("the stereo's source", () => {
  it("says a source that is no text, and none when the receiver has none", async () => {
    const h = house();
    const music = { ...MUSIC, stereo: { entity: RECEIVER, music_sources: [5, ""] } };
    const num5 = await openMusic(music, {
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: 5 }],
    });
    await num5.tap(`#list [data-g="stereo"]`);
    await num5.tap('#np [data-act="np"].npi');
    expect(num5.text("#sheet .t2")).toBe("On · 5");
    document.body.replaceChildren();
    const none = await openMusic(music, {
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "" }],
    });
    await none.tap(`#list [data-g="stereo"]`);
    await none.tap('#np [data-act="np"].npi');
    expect(none.text("#sheet .t2")).toBe("On");
  });
});

describe("what the tablet kept", () => {
  it("reads what an older session left, and ignores what it can't read", async () => {
    localStorage.setItem(
      "house-music:ctx",
      JSON.stringify({
        [KITCHEN]: { n: "Mix", key: "fav:Mix" },
        [PORCH]: { n: "Through Assistant", ma: true, p: ALEX, qs: 3 },
      }),
    );
    localStorage.setItem("house-music:sleep", JSON.stringify({ [KITCHEN]: "soon" }));
    const o = await openMusic(MUSIC, group({ queue_size: undefined }));
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet .t3")).toBe("Road Trip");
    expect(o.text('#sheet [data-act="sleep"]')).toBe("Sleep timer");
    expect(JSON.parse(localStorage.getItem("house-music:ctx") ?? "{}")).toEqual({
      [KITCHEN]: { n: "Mix", key: "fav:Mix", qs: -1 },
    });
  });
});

describe("who is playing", () => {
  const phone = {
    media_title: "Phone song",
    source: "Spotify Connect",
    media_content_id: "x-sonos-vli:abc",
    group_members: [KITCHEN],
  };

  it("says a person is being found, and that nobody was found once the time is up, without a clock", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...phone }],
    });
    expect(o.text("#list .who")).toBe("");
    expect(o.all("#list .who .ring")).toHaveLength(1);
    clearInterval(o.page.tick);
    await vi.advanceTimersByTimeAsync(46000);
    expect(o.all("#list .who .ring")).toHaveLength(0);
    expect(o.all("#list .who .q")).toHaveLength(1);
  });

  it("says which account of Sonos a song is from when it is not Spotify's", async () => {
    const o = await openMusic(
      MUSIC,
      group({ media_content_id: "x-sonos-http:song.mp3?sn=3", media_title: "File song" }),
    );
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet .wl small")).toBe("Alex's account");
  });
});

describe("a phone starting music", () => {
  it("shows the bar starting what was chosen, with the ring where play and pause go", async () => {
    const o = await openMusic(MUSIC, house(), { width: 400 });
    o.sim.act = false;
    await o.tap(`#list [data-g="${PORCH}"]`);
    await o.tap('#mlayer [data-act="pfav"][data-n="Morning Mix"]');
    expect(o.all("#np .pp.busy")).toHaveLength(1);
    expect(o.text("#np .sti")).toBe("Starting Morning Mix…");
  });
});

describe("a tap on a page's control, with no data on it", () => {
  const every = [
    "mute",
    "vdn",
    "vup",
    "gmute",
    "gvdn",
    "gvup",
    "remove",
    "roommenu",
    "add",
    "else",
    "queue",
    "qback",
    "qreload",
    "qmore",
    "qplay",
    "qdel",
    "sleep",
    "clear",
    "pback",
    "ptarget",
    "pspk",
    "pvia",
    "proom",
    "pperson",
    "ptab",
    "acc",
    "pfav",
    "spcat",
    "spback",
    "spretry",
    "spitem",
    "spall",
    "spmore",
    "stretry",
    "stoff",
    "stcont",
    "np",
    "npclose",
    "mclose",
    "sel",
    "info",
    "stop-spk",
    "pp",
    "prev",
    "next",
    "shuffle",
    "repeat",
    "play-new",
    "nothing-at-all",
  ];

  it.each([
    ["a tablet", 1280],
    ["a phone", 400],
  ])("is answered on %s without a failure", async (_name, width) => {
    const o = await openMusic(MUSIC, group(), { width });
    for (const a of every) act(o, a);
    await flush();
    for (const a of [
      "pp",
      "prev",
      "next",
      "shuffle",
      "repeat",
      "sleep",
      "clear",
      "queue",
      "gmute",
      "gvup",
      "gvdn",
    ])
      act(o, a, { g: "stereo", e: "stereo" });
    await flush();
    expect(o.page.md).toBeDefined();
  });

  it("starts the stereo again for no one when the person is gone", async () => {
    const o = await openMusic(MUSIC, stereo());
    if (o.page.pl) o.page.pl.person = "person.gone";
    act(o, "stcont");
    act(o, "spretry");
    await flush();
    expect(o.sim.calls).toEqual([]);
  });
});

describe("a group that changes", () => {
  it("takes back a room that failed to join, or to leave, and puts nothing back when no one is left", async () => {
    const o = await openMusic(MUSIC, porchPlays());
    await o.tap('#np [data-act="np"].npi');
    o.sim.fail.set("media_player.join", boom);
    await o.tap(`#sheet [data-act="add"][data-e="${STUDY}"]`);
    expect(o.page.busy?.has(`add:${STUDY}`)).toBe(false);
    o.sim.fail.set("media_player.unjoin", boom);
    await o.tap(`#sheet [data-act="remove"][data-e="${LOUNGE}"]`);
    expect(o.page.busy?.has(`rm:${LOUNGE}`)).toBe(false);
    o.sim.fail.clear();
    await o.tap(`#list [data-g="${PORCH}"]`);
    act(o, "remove", { e: PORCH, g: PORCH });
    await flush();
    await o.tap("#snack button");
    expect(o.sim.of("media_player.join")).toHaveLength(1);
  });

  it("asks before it takes a room that plays nothing it can name", async () => {
    const o = await openMusic(MUSIC, {
      ...group(),
      [PORCH]: ["playing", { friendly_name: "Porch", group_members: [PORCH] }],
    });
    await o.tap('#np [data-act="np"].npi');
    await o.tap(`#sheet [data-act="add"][data-e="${PORCH}"]`);
    expect(o.text("#scrim p")).toBe("What plays there stops. Porch joins Kitchen and Lounge.");
    await o.tap('#scrim [data-r="1"]');
    expect(o.sim.of("media_player.join")).toHaveLength(1);
  });

  it("asks before it takes two rooms that play, naming them both", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("A"), group_members: [KITCHEN] }],
      [LOUNGE]: ["playing", { ...room("Lounge")[1], ...song("B"), group_members: [LOUNGE] }],
      [PORCH]: ["playing", { ...room("Porch")[1], ...song("C"), group_members: [PORCH] }],
    });
    await o.tap(`#list [data-g="${PORCH}"]`);
    await o.tap('#music [data-act="proom"][data-e="' + KITCHEN + '"]');
    await o.tap('#music [data-act="proom"][data-e="' + LOUNGE + '"]');
    await o.tap('#music [data-act="proom"][data-e="' + PORCH + '"]');
    await o.tap('#music [data-act="pfav"]');
    expect(o.text("#scrim .pri")).toBe("Take them");
    await o.tap('#scrim [data-r="0"]');
    expect(o.sim.of("media_player.select_source")).toEqual([]);
  });

  it("lets a room go from the group when only another of its rooms is chosen", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#music [data-act="proom"][data-e="' + KITCHEN + '"]');
    await o.tap('#music [data-act="pfav"]');
    expect(o.sim.of("media_player.unjoin")).toEqual([{ entity_id: KITCHEN }]);
  });

  it("starts nothing when no room is chosen", async () => {
    const o = await openMusic(MUSIC, house());
    o.page.pl?.rooms.clear();
    await startFav(o.page, "Jazz FM");
    expect(o.sim.calls).toEqual([]);
    expect(o.page.busy?.has("fav:Jazz FM")).toBe(false);
  });
});

describe("what a clear leaves", () => {
  it("names the Spotify app that holds a session, and the radio, and what has no name", async () => {
    const phone = {
      source: "Spotify Connect",
      media_content_id: "x-sonos-vli:abc",
      group_members: [KITCHEN],
    };
    const known = await openMusic(MUSIC, {
      ...house(),
      [KITCHEN]: ["playing", { ...room("Kitchen")[1], media_title: "P", ...phone }],
      [SP_ALEX]: ["playing", { friendly_name: "Spotify Alex", source: "Kitchen" }],
    });
    known.sim.act = false;
    await known.tap('#np [data-act="np"].npi');
    await known.tap('#sheet [data-act="clear"]');
    await vi.advanceTimersByTimeAsync(16000);
    expect(known.text("#snack span")).toBe(
      "Kitchen still has P ready. Sonos still holds the Spotify session: end it in Alex's Spotify app.",
    );
    document.body.replaceChildren();
    const radio = await openMusic(MUSIC, {
      ...house(),
      [PORCH]: [
        "playing",
        {
          ...room("Porch")[1],
          group_members: [PORCH],
          media_title: "Jazz",
          media_content_id: "x-sonosapi-stream:s1",
        },
      ],
    });
    radio.sim.act = false;
    await radio.tap('#np [data-act="np"].npi');
    await radio.tap('#sheet [data-act="clear"]');
    await vi.advanceTimersByTimeAsync(16000);
    expect(radio.text("#snack span")).toBe(
      "Porch still has Jazz ready. Sonos still holds the radio station.",
    );
    document.body.replaceChildren();
    const bare = await openMusic(MUSIC, {
      ...house(),
      [PORCH]: ["playing", { friendly_name: "Porch", group_members: [PORCH] }],
    });
    bare.sim.act = false;
    await bare.tap('#np [data-act="np"].npi');
    await bare.tap('#sheet [data-act="clear"]');
    await vi.advanceTimersByTimeAsync(16000);
    expect(bare.text("#snack span")).toBe("Porch still has music ready.");
  });
});

describe("taps on text in a dialog", () => {
  it("count as taps on the scrim around it", async () => {
    const o = await openMusic(MUSIC, group());
    const asked = dialog(o.page, { title: "Sure?", ok: "Yes" });
    o.$("#scrim h2").firstChild?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    o.$("#scrim").click();
    expect(await asked).toBe(false);
    const sheet = menu(o.page, "Menu", "", [{ k: "a", i: "play", n: "A" }]);
    o.$("#scrim h2").firstChild?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    o.$("#scrim").click();
    expect(await sheet).toBeNull();
    await o.tap('#np [data-act="np"].npi');
    await o.tap('#sheet [data-act="sleep"]');
    o.$("#scrim h2").firstChild?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(o.$("#scrim").hidden).toBe(false);
    o.$("#np .gt").firstChild?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(o.sim.calls).toEqual([]);
  });
});

/** Opens a folder of Alex' Spotify in Play music. */
async function folder(o: Opened, c = "current_user_playlists"): Promise<void> {
  await o.tap('#music [data-act="ptab"][data-t="sp"]');
  await o.tap(`#music [data-act="spcat"][data-c="${c}"]`);
}

const sonos = { ...MUSIC, play_through: ["sonos"] };

/** Answers what a Spotify folder holds with these items, and the rest as before. */
function folderHolds(o: Opened, items: Record<string, unknown>[]): void {
  const ok = o.sim.answer;
  o.sim.answer = (m) =>
    m.media_content_type === "spotify://current_user_recently_played" ? { children: items } : ok(m);
}

describe("Play music: whose music and where", () => {
  it("opens on the person who uses the tablet, else the first person, else the shared favorites", async () => {
    const away = (sim: { more: Record<string, unknown> }): void => {
      sim.more = { user: { id: "someone" } };
    };
    const first = await openMusic(MUSIC, house(), { before: away });
    expect(first.page.pl?.person).toBe(ALEX);
    document.body.replaceChildren();
    localStorage.setItem("house-music:lastPerson", JSON.stringify("person.gone"));
    const gone = await openMusic(MUSIC, house(), { before: away });
    expect(gone.page.pl?.person).toBe(ALEX);
    document.body.replaceChildren();
    localStorage.clear();
    const nobody = await openMusic({ ...MUSIC, people: [] }, house());
    expect(nobody.page.pl?.person).toBe("shared");
    document.body.replaceChildren();
    localStorage.setItem("house-music:lastPerson", JSON.stringify("person.gone"));
    const stale = await openMusic({ ...MUSIC, people: [] }, house());
    expect(stale.page.pl?.person).toBe("shared");
  });

  it("goes back to Sonos when the stereo or the speakers it was set to are gone", async () => {
    const o = await openMusic(
      { rooms: [KITCHEN, LOUNGE], people: [{ person: ALEX, spotify: SP_ALEX }] },
      house(),
    );
    expect(o.all('#music [data-act="pvia"]')).toHaveLength(0);
    act(o, "ptarget", { t: "stereo" });
    expect(o.page.pl?.target).toBe("sonos");
    act(o, "ptarget", { t: "speaker" });
    expect(o.page.pl?.target).toBe("sonos");
  });

  it("says who plays on a speaker that Music Assistant started, and shows a room's area icon", async () => {
    localStorage.setItem(
      "house-music:ctx",
      JSON.stringify({ [DEN]: { n: "Radio", ma: true, p: ALEX, key: "k" } }),
    );
    const o = await openMusic(
      MUSIC,
      {
        ...house(),
        [DEN]: ["playing", { friendly_name: "Den speaker", media_title: "Talk" }],
        [DEN_MA]: [
          "playing",
          { friendly_name: "Den speaker (MA)", app_id: "music_assistant", media_title: "Talk" },
        ],
      },
      {
        before: (sim) =>
          (sim.more = {
            entities: { [PORCH]: { area_id: "k" } },
            areas: { k: { area_id: "k", icon: "mdi:sofa" } },
          }),
      },
    );
    await o.tap(`#list [data-g="${KITCHEN}"]`);
    expect(o.all(`#music [data-act="proom"][data-e="${PORCH}"] ha-icon`)).toHaveLength(1);
    await o.tap('#music [data-act="ptarget"][data-t="speaker"]');
    expect(o.text(`#music [data-act="pspk"][data-e="${DEN}"] .c3`)).toBe("· Alex is playing");
  });

  it("says no one has favorites when the person is no one", async () => {
    const o = await openMusic(MUSIC, house());
    act(o, "pperson", { p: "person.gone" });
    expect(o.text("#music .note2")).toBe("No Sonos favorites for .");
  });
});

describe("a page asked for what it has not got", () => {
  it("draws nothing, or says nothing, for what is not there", async () => {
    const { stereo: _s, ...rest } = MUSIC;
    const o = await openMusic(rest, house());
    const md = o.page.md;
    if (!md) throw new Error("no model");
    expect(_s).toBeTruthy();
    o.page.sel = "stereo";
    expect(selInfo(md, o.page.sel, o.page.hass?.states, o.page.ctx)).toBeNull();
    expect(sheetHtml(o.page, md, "now", false)).toBe("");
    o.page.sel = null;
    expect(sheetHtml(o.page, md, "now", false)).toBe("");
    o.page.q = null;
    expect(queueHtml(o.page, md, false)).toBe("");
    expect(stereoHint(o.page, md)).toBe("");
    expect(unitName(o.page.md, "stereo")).toBe("the stereo");
    expect(unitName(o.page.md, "media_player.gone")).toBe("the group");
    const pl = o.page.pl;
    o.page.pl = null;
    expect(playHtml(o.page, md, false)).toBe("");
    expect(spTop(o.page)).toBeUndefined();
    expect(spSel(o.page, undefined, 0)).toBeNull();
    expect(spSel(o.page, undefined, 0, true)).toBeNull();
    o.page.pl = pl;
    o.page.pl?.path.push({ id: "x", type: "t", n: "X" });
    expect(spSel(o.page, undefined, 0)).toBeNull();
    o.page.pl = null;
    const person = md.people[0];
    if (!person) throw new Error("no person");
    await spGo(o.page, person, null, "replace", null);
    expect(spHtml(o.page, md, person, true)).toStrictEqual(html``);
    o.page.pl = pl;
    markStarted(o.page, "stereo", "Thing");
    o.page.pl?.rooms.clear();
    markStarted(o.page, PORCH, "Other");
    expect(localStorage.getItem("house-music:lastSel")).toBe(JSON.stringify(PORCH));
  });

  it("settles what it waits for when the wait can't be worked out", async () => {
    const o = await openMusic(MUSIC, house());
    pend(o.page, "odd", () => {
      throw new Error("odd");
    });
    o.page.render(true);
    expect(o.page.busy?.has("odd")).toBe(false);
    expect(
      snapshot(o.page.hass?.states, "media_player.gone", undefined, Date.now()).title,
    ).toBeUndefined();
  });

  it("keeps what a quiet step could not do to itself", async () => {
    const o = await openMusic(MUSIC, house());
    o.sim.fail.set("media_player.shuffle_set", boom);
    expect(await quiet(o.page, "media_player", "shuffle_set", { entity_id: KITCHEN })).toBe(false);
  });

  it("moves a slider that is no longer on the page, and seeks the player it names", async () => {
    const o = await openMusic(MUSIC, group());
    const r = document.createElement("input");
    r.type = "range";
    r.dataset.seek = "media_player.gone";
    r.value = "10";
    range(o.page, r, true);
    await flush();
    expect(o.sim.of("media_player.media_seek")).toEqual([
      { entity_id: "media_player.gone", seek_position: 10 },
    ]);
  });

  it("has no connection to ask when Home Assistant has none", async () => {
    const o = await openMusic(MUSIC, house(), {
      before: (sim) => (sim.more = { connection: undefined as never }),
    });
    expect(o.page.fav.at).toBeGreaterThan(0);
    await expect(ws(o.page, { type: "x" })).rejects.toThrow("no connection to Home Assistant");
  });
});

describe("the page while things start and stop", () => {
  it("counts a song with no position from the start", async () => {
    const o = await openMusic(MUSIC, group({ media_position: undefined }));
    expect(o.page.md?.groups[0]?.pos).toBeNull();
    await o.tap('#np [data-act="np"].npi');
    expect(o.text("#sheet [data-cur]")).toBe("0:10");
  });

  it("starts a paused room when play is tapped, and says so when it does not", async () => {
    const o = await openMusic(MUSIC, {
      ...group(),
      [KITCHEN]: ["paused", { ...room("Kitchen")[1], ...song("Fast Car"), ...gm }],
    });
    o.sim.act = false;
    await o.tap('#np [data-act="pp"]');
    await vi.advanceTimersByTimeAsync(21000);
    expect(o.text("#snack span")).toBe("Kitchen and Lounge didn't start. Try again.");
  });

  it("takes out of the group, after the question, a room named by nothing", async () => {
    const o = await openMusic(MUSIC, group());
    act(o, "roommenu");
    o.$('#scrim [data-r="1"]').click();
    await flush();
    expect(o.sim.calls).toEqual([]);
  });

  it("shows more of a queue it was never given, and a queue with no page size", async () => {
    const o = await openMusic(MUSIC, group());
    act(o, "qreload");
    act(o, "qmore");
    o.page.q = { coord: KITCHEN, items: [], loading: false, n: 0 };
    act(o, "qmore");
    expect(o.page.q.n).toBe(120);
  });

  it("shows the stereo as starting while an earlier start of it is remembered", async () => {
    const o = await openMusic(MUSIC, house());
    o.page.started = { key: "sp:spotify:track:a", coord: "stereo", what: "Old" };
    o.page.stTry = { phase: "starting", t0: Date.now(), run: () => Promise.resolve() };
    o.page.render(true);
    expect(o.text('#list [data-g="stereo"] .gt')).toBe("Starting Old…");
    o.page.stTry = null;
    act(o, "ptarget", { t: "stereo" });
    await o.tap('#music [data-act="ptab"][data-t="sp"]');
  });
});

describe("Spotify in Play music, in other cases", () => {
  it("reads the items it is given with what they lack", async () => {
    const o = await openMusic();
    folderHolds(o, [{}]);
    await folder(o, "current_user_recently_played");
    expect(o.text("#music .tile .tn")).toBe("");
  });

  it("opens a list for a person whose Spotify is not there, and finds nothing to try again", async () => {
    const o = await openMusic({ ...MUSIC, people: [{ person: ALEX }] }, house());
    act(o, "spitem", { i: "0" });
    act(o, "spcat", { c: "x", n: "X" });
    act(o, "spitem", { i: "0" });
    act(o, "spretry");
    expect(o.page.pl?.path).toHaveLength(1);
  });

  it("stops adding songs of a list to Sonos's queue at the first that fails", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    await folder(o, "current_user_top_tracks");
    o.sim.fail.set("media_player.play_media", boom);
    await o.tap('#music [data-act="spmore"][data-i="-1"]');
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("media_player.play_media")).toHaveLength(1);
  });

  it("shows a song as not playing while the stereo it was started on does not", async () => {
    const o = await openMusic(MUSIC, house());
    await o.tap('#music [data-act="ptarget"][data-t="stereo"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_top_tracks"]');
    o.page.started = { key: "sp:spotify:track:a", coord: "stereo", what: "Song A" };
    o.page.render(true);
    expect(o.text('#music .tile[data-i="0"] .ts')).toBe("Track");
  });

  it("plays a thing that is no song or list, without saying what it is", async () => {
    const o = await openMusic();
    folderHolds(o, [
      {
        title: "A show",
        media_content_id: "spotify:show:x",
        media_content_type: "spotify://show",
        can_play: true,
      },
    ]);
    await folder(o, "current_user_recently_played");
    await o.tap('#music .tile[data-i="0"]');
    expect(o.sim.of("music_assistant.play_media")[0]).toEqual({
      entity_id: KITCHEN_MA,
      media_id: "https://open.spotify.com/show/x",
      enqueue: "replace",
    });
  });

  it("adds a thing that is no song or list to Music Assistant's queue, and says nothing when it can't", async () => {
    const states = house();
    states[KITCHEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Assistant song" }];
    const o = await openMusic(MUSIC, states);
    folderHolds(o, [
      {
        title: "A show",
        media_content_id: "spotify:show:x",
        media_content_type: "spotify://show",
        can_play: true,
      },
    ]);
    await folder(o, "current_user_recently_played");
    o.sim.fail.set("music_assistant.play_media", boom);
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="add"]');
    expect(o.page.busy?.has("sp:spotify:show:x")).toBe(false);
    expect(o.text("#snack span")).not.toContain("Added");
    o.sim.fail.clear();
    await o.tap('#music [data-act="spmore"][data-i="0"]');
    await o.tap('#scrim [data-r="add"]');
    expect(o.sim.of("music_assistant.play_media").at(-1)).toEqual({
      entity_id: KITCHEN_MA,
      media_id: "https://open.spotify.com/show/x",
      enqueue: "add",
    });
  });

  it("offers no queue to a person whose Spotify Sonos can't play", async () => {
    const o = await openMusic(sonos, kitchenPlays());
    act(o, "pperson", { p: SAM });
    act(o, "spcat", { c: "current_user_top_tracks", n: "Top tracks" });
    await flush();
    act(o, "spmore", { i: "-1" });
    await flush();
    expect(o.text("#scrim h2")).toBe("Top tracks");
    expect(o.text("#scrim .dsub")).toBe("Current_user_top_tracks");
    expect(o.all("#scrim .mopt")).toHaveLength(0);
    o.$("#scrim").click();
    await flush();
  });

  it("offers no queue for a speaker that plays what Music Assistant did not start", async () => {
    const o = await openMusic(MUSIC, {
      ...house(),
      [DEN]: ["playing", { friendly_name: "Den speaker", media_title: "Talk" }],
      [DEN_MA]: ["idle", { friendly_name: "Den speaker (MA)", mass_player_type: "player" }],
    });
    await o.tap('#music [data-act="ptarget"][data-t="speaker"]');
    await o.tap(`#music [data-act="pspk"][data-e="${DEN}"]`);
    await folder(o, "current_user_top_tracks");
    expect(o.all('#music [data-act="spmore"][data-i="-1"]')).toHaveLength(0);
  });

  it("plays on a speaker that is free, without asking", async () => {
    const o = await openMusic(MUSIC, house());
    await o.tap('#music [data-act="ptarget"][data-t="speaker"]');
    await o.tap(`#music [data-act="pspk"][data-e="${DEN}"]`);
    await folder(o);
    await o.tap('#music .tile[data-i="0"]');
    expect(o.sim.of("music_assistant.play_media")[0]?.entity_id).toBe(DEN_MA);
  });

  it("starts nothing when no room is chosen to play in", async () => {
    const o = await openMusic(sonos, house());
    await folder(o, "current_user_top_tracks");
    o.page.pl?.rooms.clear();
    await spItem(o.page, 0);
    expect(o.sim.calls).toEqual([]);
  });

  it("says what went wrong with a folder that gives an error of no kind", async () => {
    const o = await openMusic();
    await folder(o);
    o.sim.answer = () => Promise.reject(asError("plain"));
    await o.tap('#music [data-act="spback"]');
    await o.tap('#music [data-act="spcat"][data-c="current_user_saved_albums"]');
    expect(o.text("#music .hint")).toBe("Couldn't get Albums from Spotify: plain");
    o.sim.answer = () => Promise.reject(asError({}));
    await o.tap('#music [data-act="spretry"]');
    expect(o.text("#music .hint")).toBe("Couldn't get Albums from Spotify.");
  });

  it("drops the answer of a queue that was replaced while it came, and its failure", async () => {
    const o = await openMusic(MUSIC, group());
    const ok = o.sim.answer;
    const asked: { done: (v: unknown) => void; fail: (e: Error) => void }[] = [];
    o.sim.answer = (m) =>
      m.type === "call_service"
        ? new Promise((done, fail) => {
            asked.push({
              done,
              fail: (e) => {
                fail(e);
              },
            });
          })
        : ok(m);
    await o.tap('#np [data-act="np"].npi');
    for (let i = 0; i < 4; i++) {
      await o.tap('#sheet [data-act="queue"]');
      await o.tap('#sheet [data-act="qback"]');
    }
    await o.tap('#sheet [data-act="queue"]');
    const loaded = { response: { [KITCHEN]: [{ media_title: "Old" }] } };
    asked[0]?.done(loaded);
    asked[1]?.fail(boom);
    await flush();
    expect(o.page.q?.loading).toBe(true);
    asked[4]?.done(loaded);
    await flush();
    expect(o.page.q?.loading).toBe(false);
  });
});

describe("the stereo's start, in other cases", () => {
  it("lets go of a start the person left while the receiver woke", async () => {
    const o = await openMusic(MUSIC, house());
    await o.tap('#music [data-act="ptarget"][data-t="stereo"]');
    o.sim.fail.set("media_player.select_source", boom);
    act(o, "stcont");
    await vi.advanceTimersByTimeAsync(100);
    act(o, "ptarget", { t: "sonos" });
    await vi.advanceTimersByTimeAsync(6000);
    expect(o.page.stTry).toBeNull();
  });

  it("fails a start of the stereo with no key, and when the stereo can no longer be found", async () => {
    const h = house();
    const o = await openMusic(MUSIC, {
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
    });
    await o.tap('#music [data-act="ptarget"][data-t="stereo"]');
    const p = o.page.md?.people[0];
    if (!p) throw new Error("no person");
    o.sim.fail.set("media_player.turn_on", boom);
    o.sim.set(RECEIVER, "off");
    o.sim.push();
    await startStereo(o.page, p, "spotify:track:a", null, "A song", "");
    expect(o.page.stTry?.phase).toBe("failed");
    o.sim.fail.clear();
    o.sim.set(RECEIVER, "on", { source: "Spotify" });
    o.sim.set(SP_ALEX, "idle", { source_list: ["Phone"] });
    o.sim.push();
    await flush();
    await startStereo(o.page, p, null, null, null, "stcont");
    expect(o.page.stTry?.phase).toBe("failed");
  });

  it("plays a thing of no type on the stereo", async () => {
    const h = house();
    const o = await openMusic(MUSIC, {
      ...h,
      [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
      [SP_ALEX]: ["idle", { friendly_name: "Spotify Alex", source_list: ["Receiver Living"] }],
    });
    const p = o.page.md?.people[0];
    if (!p) throw new Error("no person");
    const run = startStereo(o.page, p, "spotify:track:a", null, "A song", "stcont");
    await vi.advanceTimersByTimeAsync(1000);
    await run;
    expect(o.sim.of("media_player.play_media")[0]?.media_content_type).toBe("spotify://");
  });
});

/** The kitchen plays. */
function kitchenPlays(): Record<string, StateEntry> {
  return {
    ...house(),
    [KITCHEN]: [
      "playing",
      { ...room("Kitchen")[1], ...song("Fast Car"), group_members: [KITCHEN] },
    ],
  };
}

function asError(reason: unknown): Error {
  return reason as Error;
}

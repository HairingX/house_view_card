import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEN,
  DEN_MA,
  KITCHEN,
  KITCHEN_MA,
  LOUNGE,
  MUSIC,
  PORCH,
  RECEIVER,
  SP_ALEX,
  SP_SAM,
  flush,
  house,
  openMusic,
  room,
  song,
  type StateEntry,
} from "../fixtures/music.ts";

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

/** The kitchen and the lounge play Alex' song. */
function group(more: Readonly<Record<string, unknown>> = {}): Record<string, StateEntry> {
  const gm = { group_members: [KITCHEN, LOUNGE] };
  return {
    ...house(),
    [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("Fast Car"), ...gm, ...more }],
    [LOUNGE]: ["playing", { ...room("Lounge")[1], volume_level: 0.5, ...gm }],
  };
}

describe("Now playing on a tablet", () => {
  it("opens over the Music with the song, its controls and the group's speakers", async () => {
    const { tap, $, all, text } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    expect($("#sheet").hidden).toBe(false);
    expect(text("#sheet .t1")).toBe("Fast Car");
    expect(text("#sheet .t2")).toBe("The Band · An Album");
    expect(text("#sheet .t3")).toBe("Road Trip");
    expect(text("#sheet .wl")).toBe("AAlexAlex's account".replace("account", "Spotify"));
    expect(all("#sheet .tr button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Shuffle",
      "Previous song",
      "Pause",
      "Next song",
      "Repeat: off",
    ]);
    expect(text("#sheet [data-cur]")).toBe("0:30");
    expect(text("#sheet .seek .end")).toBe("3:20");
    expect(all("#sheet .vrow .vn").map((e) => e.textContent)).toEqual([
      "Group volume",
      "Kitchen",
      "Lounge",
    ]);
    expect(all("#sheet .chip").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Add Porch to the group",
      "Add Study to the group",
    ]);
    await tap('#sheet [data-act="npclose"]');
    expect($("#sheet").hidden).toBe(true);
  });

  it("moves the song on, back, shuffles and repeats through the group's coordinator", async () => {
    const { sim, tap } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="next"]');
    await tap('#sheet [data-act="prev"]');
    await tap('#sheet [data-act="shuffle"]');
    await tap('#sheet [data-act="repeat"]');
    await tap('#sheet [data-act="repeat"]');
    await tap('#sheet [data-act="repeat"]');
    expect(sim.of("media_player.media_next_track")).toEqual([{ entity_id: KITCHEN }]);
    expect(sim.of("media_player.media_previous_track")).toEqual([{ entity_id: KITCHEN }]);
    expect(sim.of("media_player.shuffle_set")).toEqual([{ entity_id: KITCHEN, shuffle: true }]);
    expect(sim.of("media_player.repeat_set").map((d) => d.repeat)).toEqual(["all", "one", "off"]);
  });

  it("is done with shuffle and repeat as soon as the player has changed", async () => {
    const o = await openMusic(MUSIC, group());
    await o.tap('#np [data-act="np"].npi');
    for (const a of ["shuffle", "repeat"]) {
      await o.tap(`#sheet [data-act="${a}"]`);
      expect(o.page.busy?.has(`${a}:${KITCHEN}`)).toBe(false);
    }
  });

  it("shows repeat as it is", async () => {
    const one = await openMusic(MUSIC, group({ repeat: "one", shuffle: true }));
    await one.tap('#np [data-act="np"].npi');
    expect(one.$('#sheet [data-act="repeat"]').getAttribute("aria-label")).toBe("Repeat: one song");
    expect(one.$('#sheet [data-act="shuffle"]').getAttribute("aria-pressed")).toBe("true");
    document.body.replaceChildren();
    const all = await openMusic(MUSIC, group({ repeat: "all" }));
    await all.tap('#np [data-act="np"].npi');
    expect(all.$('#sheet [data-act="repeat"]').getAttribute("aria-label")).toBe("Repeat: all");
  });

  it("sets each room's volume, the group's by the same share, and mutes them", async () => {
    const { sim, tap } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap(`#sheet [data-act="vup"][data-e="${LOUNGE}"]`);
    await tap(`#sheet [data-act="vdn"][data-e="${KITCHEN}"]`);
    await tap(`#sheet [data-act="mute"][data-e="${KITCHEN}"]`);
    expect(
      sim
        .of("media_player.volume_set")
        .map((d) => [d.entity_id, Number(d.volume_level).toFixed(2)]),
    ).toEqual([
      [LOUNGE, "0.52"],
      [KITCHEN, "0.28"],
    ]);
    expect(sim.of("media_player.volume_mute")).toEqual([
      { entity_id: KITCHEN, is_volume_muted: true },
    ]);
    sim.calls = [];
    await tap(`#sheet [data-act="gvup"]`);
    const v = sim
      .of("media_player.volume_set")
      .map((d) => Math.round(Number(d.volume_level) * 1000));
    expect(v).toEqual([294, 546]);
    sim.calls = [];
    await tap(`#sheet [data-act="gvdn"]`);
    expect(sim.of("media_player.volume_set")).toHaveLength(2);
    await tap(`#sheet [data-act="gmute"]`);
    expect(sim.of("media_player.volume_mute")).toEqual([
      { entity_id: KITCHEN, is_volume_muted: true },
      { entity_id: LOUNGE, is_volume_muted: true },
    ]);
  });

  it("takes a room out of the group, and puts it back on Undo", async () => {
    const { sim, tap, $, text } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap(`#sheet [data-act="remove"][data-e="${LOUNGE}"]`);
    expect(sim.of("media_player.unjoin")).toEqual([{ entity_id: LOUNGE }]);
    expect(text("#snack span")).toBe("Lounge stopped and left the group");
    $("#snack button").click();
    await flush();
    expect(sim.of("media_player.join")).toEqual([{ entity_id: KITCHEN, group_members: [LOUNGE] }]);
    expect($("#snack").hidden).toBe(true);
  });

  it("adds a room to the group; one in use asks first", async () => {
    const states = group();
    states[PORCH] = [
      "playing",
      { ...room("Porch")[1], ...song("Other", "5"), group_members: [PORCH] },
    ];
    const { sim, tap, $, text } = await openMusic(MUSIC, states);
    await tap('#np [data-act="np"].npi');
    expect($(`#sheet [data-act="add"][data-e="${PORCH}"]`).getAttribute("aria-label")).toBe(
      "Add Porch to the group. Sam is playing there",
    );
    await tap(`#sheet [data-act="add"][data-e="${PORCH}"]`);
    expect(text("#scrim h2")).toBe("Take Porch from Sam?");
    expect(text("#scrim p")).toBe("Other stops playing there. Porch joins Kitchen and Lounge.");
    await tap('#scrim [data-r="0"]');
    expect(sim.of("media_player.join")).toEqual([]);
    await tap(`#sheet [data-act="add"][data-e="${PORCH}"]`);
    await tap('#scrim [data-r="1"]');
    expect(sim.of("media_player.join")).toEqual([{ entity_id: KITCHEN, group_members: [PORCH] }]);
    await tap(`#sheet [data-act="add"][data-e="media_player.study"]`);
    expect(sim.of("media_player.join")).toHaveLength(2);
  });

  it("clears the group: stops it and empties its queue", async () => {
    const { sim, tap } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="clear"]');
    expect(sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `media_stop ${KITCHEN}`,
      `clear_playlist ${KITCHEN}`,
    ]);
  });

  it("says what Sonos still holds when a clear leaves music ready", async () => {
    const { sim, tap, text } = await openMusic(
      MUSIC,
      group({ source: "Spotify Connect", media_content_id: "x-sonos-vli:abc" }),
    );
    sim.act = false;
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="clear"]');
    await vi.advanceTimersByTimeAsync(16000);
    expect(text("#snack span")).toBe(
      "Kitchen and Lounge still has Fast Car ready. Sonos still holds the Spotify session: end it in the Spotify app that started it.",
    );
  });

  it("sets and ends a sleep timer", async () => {
    const { sim, tap, $, text, all } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="sleep"]');
    expect(all("#scrim [data-m]").map((b) => b.textContent)).toEqual([
      "Off",
      "15 min",
      "30 min",
      "45 min",
      "1 h",
      "2 h",
    ]);
    expect(text("#scrim .st")).toBe("No sleep timer");
    await tap('#scrim [data-m="30"]');
    expect(sim.of("sonos.set_sleep_timer")).toEqual([{ entity_id: KITCHEN, sleep_time: 1800 }]);
    expect(text("#scrim .st")).toBe("Music stops at 00:40");
    await tap("#scrim [data-done]");
    expect($("#scrim").hidden).toBe(true);
    expect(text('#sheet [data-act="sleep"]')).toBe("Stops 00:40");
    await tap('#sheet [data-act="sleep"]');
    expect(text("#scrim .st")).toBe("Music stops at 00:40");
    await tap('#scrim [data-m="0"]');
    expect(sim.of("sonos.clear_sleep_timer")).toEqual([{ entity_id: KITCHEN }]);
    $("#scrim").click();
    await flush();
    expect($("#scrim").hidden).toBe(true);
  });

  it("shows the queue from the song playing, plays a song of it and takes one out", async () => {
    const { sim, tap, all, text } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="queue"]');
    expect(text("#sheet small")).toBe("Kitchen + Lounge · 5 songs");
    expect(all("#sheet .qrow").map((r) => r.textContent.replace(/\s+/g, " ").trim())).toEqual([
      "TwoB · now playing",
      "3Three",
      "4Song",
      "5FiveE",
    ]);
    await tap('#sheet [data-act="qplay"][data-i="3"]');
    expect(sim.of("sonos.play_queue")).toEqual([{ entity_id: KITCHEN, queue_position: 3 }]);
    await vi.advanceTimersByTimeAsync(1000);
    await tap('#sheet [data-act="qdel"][data-i="2"]');
    expect(sim.of("sonos.remove_from_queue")).toEqual([{ entity_id: KITCHEN, queue_position: 2 }]);
    await vi.advanceTimersByTimeAsync(1300);
    await tap('#sheet [data-act="qback"]');
    expect(text("#sheet .t1")).toBe("Fast Car");
  });

  it("says when the queue can't be had, and tries again", async () => {
    const { sim, tap, text } = await openMusic(MUSIC, group());
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const ok = sim.answer;
    sim.answer = (m) => {
      if (m.type === "call_service") throw new Error("no queue");
      return ok(m);
    };
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="queue"]');
    expect(text("#sheet .hint")).toBe("Couldn't get the queue.");
    expect(warn).toHaveBeenCalled();
    sim.answer = ok;
    await tap('#sheet [data-act="qreload"]');
    expect(text("#sheet .qrow.cur")).toContain("Two");
  });

  it("shows more of a long queue", async () => {
    const { sim, tap, all } = await openMusic(MUSIC, group({ queue_position: 1, queue_size: 70 }));
    const ok = sim.answer;
    sim.answer = (m) =>
      m.type === "call_service"
        ? {
            response: {
              [KITCHEN]: Array.from({ length: 70 }, (_, i) => ({ media_title: `S${String(i)}` })),
            },
          }
        : ok(m);
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="queue"]');
    expect(all("#sheet .qrow")).toHaveLength(60);
    await tap('#sheet [data-act="qmore"]');
    expect(all("#sheet .qrow")).toHaveLength(70);
  });

  it("says it is getting the queue", async () => {
    const { sim, tap, text } = await openMusic(MUSIC, group());
    const ok = sim.answer;
    sim.answer = (m) => (m.type === "call_service" ? new Promise(() => undefined) : ok(m));
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="queue"]');
    expect(text("#sheet .hint")).toBe("Getting the queue…");
  });

  it("goes back to Now playing when the queue's music ends", async () => {
    const { sim, tap, $ } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="queue"]');
    sim.set(KITCHEN, "idle", { media_title: undefined });
    sim.push();
    await flush();
    expect($("#sheet .t1").textContent).toBe("Not playing");
  });

  it("seeks, and moves the position along while it plays", async () => {
    const { sim, $, text } = await openMusic(MUSIC, group());
    $('#np [data-act="np"].npi').click();
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    expect(text("#sheet [data-cur]")).toBe("0:33");
    const r = $("#sheet input[data-seek]") as HTMLInputElement;
    r.value = "100";
    r.dispatchEvent(new Event("input", { bubbles: true }));
    expect(text("#sheet [data-cur]")).toBe("1:40");
    await vi.advanceTimersByTimeAsync(1000);
    expect(text("#sheet [data-cur]")).toBe("1:40");
    r.dispatchEvent(new Event("change", { bubbles: true }));
    await flush();
    expect(sim.of("media_player.media_seek")).toEqual([{ entity_id: KITCHEN, seek_position: 100 }]);
  });

  it("sets the volume from its slider once per tap", async () => {
    const { sim, $ } = await openMusic(MUSIC, group());
    $('#np [data-act="np"].npi').click();
    await flush();
    const r = $(`#sheet input[data-vol="${LOUNGE}"]`) as HTMLInputElement;
    r.value = "70";
    r.dispatchEvent(new Event("input", { bubbles: true }));
    r.dispatchEvent(new Event("change", { bubbles: true }));
    await flush();
    expect(sim.of("media_player.volume_set")).toEqual([{ entity_id: LOUNGE, volume_level: 0.7 }]);
    expect($(`#sheet [data-pct="${LOUNGE}"]`).textContent).toBe("70%");
    const g = $(`#np input[data-gvol="${KITCHEN}"]`) as HTMLInputElement;
    g.value = "60";
    g.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(400);
    g.value = "62";
    g.dispatchEvent(new Event("input", { bubbles: true }));
    g.dispatchEvent(new Event("change", { bubbles: true }));
    await flush();
    expect(sim.of("media_player.volume_set").length).toBeGreaterThan(2);
    await vi.advanceTimersByTimeAsync(500);
  });

  it("ignores input that is no slider", async () => {
    const { sim, $ } = await openMusic(MUSIC, group());
    const i = document.createElement("input");
    i.type = "text";
    $("#music").append(i);
    i.dispatchEvent(new Event("input", { bubbles: true }));
    const r = document.createElement("input");
    r.type = "range";
    $("#music").append(r);
    r.dispatchEvent(new Event("change", { bubbles: true }));
    expect(sim.calls).toEqual([]);
  });

  it("opens Play music for the group", async () => {
    const { tap, $ } = await openMusic(MUSIC, group());
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="else"]');
    expect($("#sheet").hidden).toBe(true);
    expect($("#music .ph h2").textContent).toBe("Play music");
  });

  it("controls a speaker with its own volume, without a sleep timer or a queue", async () => {
    const states = house();
    states[DEN] = [
      "playing",
      { friendly_name: "Den speaker", volume_level: 0.2, media_title: "Talk" },
    ];
    states[DEN_MA] = [
      "playing",
      { app_id: "music_assistant", media_title: "Talk", media_duration: 100, media_position: 5 },
    ];
    const { $, tap, all, sim } = await openMusic(MUSIC, states);
    await tap(`#list [data-g="${DEN}"]`);
    await tap('#np [data-act="np"].npi');
    expect(all("#sheet .vrow .vn").map((e) => e.textContent)).toEqual(["Volume"]);
    expect(all('#sheet [data-act="sleep"]')).toHaveLength(0);
    expect(all('#sheet [data-act="queue"]')).toHaveLength(0);
    await tap('#sheet [data-act="clear"]');
    expect(sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `media_stop ${DEN_MA}`,
      `clear_playlist ${DEN_MA}`,
      `media_stop ${DEN}`,
    ]);
    expect($("#sheet")).toBeTruthy();
  });

  it("stops a clear that Music Assistant refuses", async () => {
    const states = group();
    states[KITCHEN_MA] = ["playing", { app_id: "music_assistant", media_title: "Assistant song" }];
    const { sim, tap } = await openMusic(MUSIC, states);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    sim.fail.set("media_player.media_stop", new Error("Player unavailable"));
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="clear"]');
    expect(sim.of("media_player.clear_playlist")).toEqual([]);
  });

  it("stops a clear whose stop or emptying fails", async () => {
    const { sim, tap, text } = await openMusic(MUSIC, group());
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    sim.act = false;
    sim.fail.set("media_player.clear_playlist", { message: "Not allowed\nmore" });
    await tap('#np [data-act="np"].npi');
    await tap('#sheet [data-act="clear"]');
    expect(text("#snack span")).toBe("Kitchen and Lounge: Not allowed");
    sim.fail.set("media_player.media_stop", "");
    await tap('#sheet [data-act="clear"]');
    expect(text("#snack span")).toBe("Couldn't reach Kitchen and Lounge. Check that it has power.");
  });

  it("controls the stereo while a person's Spotify plays there", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify", volume_level: 0.5 }];
    states[SP_SAM] = [
      "playing",
      {
        friendly_name: "Spotify Sam",
        source: "Receiver Living",
        media_title: "Slow Song",
        media_artist: "Singer",
        media_playlist: "Evening",
        shuffle: true,
        repeat: "all",
        media_position_updated_at: "2026-01-01T00:09:00Z",
      },
    ];
    const { sim, tap, text, all } = await openMusic(MUSIC, states);
    await tap('#np [data-act="np"].npi');
    expect(text("#sheet .pt")).toBe("Receiver");
    expect(text("#sheet .t3")).toBe("Evening");
    expect(all("#sheet .tr button")).toHaveLength(5);
    await tap('#sheet [data-act="shuffle"]');
    await tap('#sheet [data-act="repeat"]');
    await tap('#sheet [data-act="next"]');
    expect(sim.of("media_player.shuffle_set")).toEqual([{ entity_id: SP_SAM, shuffle: false }]);
    expect(sim.of("media_player.repeat_set")).toEqual([{ entity_id: SP_SAM, repeat: "one" }]);
    expect(sim.of("media_player.media_next_track")).toEqual([{ entity_id: SP_SAM }]);
    await tap('#sheet [data-act="stoff"]');
    expect(sim.calls.slice(-2).map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `media_pause ${SP_SAM}`,
      `turn_off ${RECEIVER}`,
    ]);
    expect(text("#snack span")).toBe("Turning off Receiver…");
  });

  it("plays and pauses the stereo itself on the radio", async () => {
    const states = house();
    states[RECEIVER] = [
      "playing",
      { ...states[RECEIVER]?.[1], source: "NET RADIO", media_title: "Radio One" },
    ];
    const { sim, tap, all, text } = await openMusic(MUSIC, states);
    await tap('#np [data-act="np"].npi');
    expect(all("#sheet .tr button")).toHaveLength(1);
    expect(text("#sheet .wl")).toContain("Radio isn't linked to anyone");
    await tap('#sheet [data-act="pp"]');
    expect(sim.of("media_player.media_pause")).toEqual([{ entity_id: RECEIVER }]);
    await vi.advanceTimersByTimeAsync(2500);
    await tap('#sheet [data-act="pp"]');
    expect(sim.of("media_player.media_play")).toEqual([{ entity_id: RECEIVER }]);
    await tap(`#sheet [data-act="mute"][data-e="${RECEIVER}"]`);
    expect(sim.of("media_player.volume_mute")).toEqual([
      { entity_id: RECEIVER, is_volume_muted: true },
    ]);
    expect(SP_ALEX).toBeTruthy();
  });

  it("shows the stereo on, with nothing playing", async () => {
    const states = house();
    states[RECEIVER] = ["on", { ...states[RECEIVER]?.[1], source: "Spotify" }];
    const { $, tap, text, sim } = await openMusic(MUSIC, states);
    expect(text('#list [data-g="stereo"]')).toContain("On · not playing");
    await tap('#list [data-g="stereo"]');
    await tap('#np [data-act="np"].npi');
    expect(text("#sheet .t2")).toBe("On · Spotify");
    expect(text("#sheet .t1")).toBe("Not playing");
    await tap('#list [data-act="stoff"]');
    expect(sim.of("media_player.turn_off")).toEqual([{ entity_id: RECEIVER }]);
    expect($("#sheet")).toBeTruthy();
  });

  it("shows the stereo off and while the TV uses it", async () => {
    const states = house();
    const { sim, text, tap } = await openMusic(MUSIC, states);
    expect(text('#list [data-g="stereo"]')).toContain("Off");
    sim.set(RECEIVER, "on", { source: "TV" });
    sim.push();
    await flush();
    expect(text('#list [data-g="stereo"]')).toContain("On · the TV is using it");
    await tap('#list [data-g="stereo"]');
    await tap('#np [data-act="np"].npi');
    expect(text("#sheet .t2")).toBe("On · the TV is using it");
    sim.set(RECEIVER, "unavailable");
    sim.push();
    await flush();
    expect(text('#list [data-g="stereo"]')).toContain("Unavailable");
  });
});

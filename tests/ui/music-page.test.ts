import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEN,
  DEN_MA,
  HALL,
  KITCHEN,
  LOUNGE,
  MUSIC,
  PORCH,
  RECEIVER,
  SP_SAM,
  STUDY,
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

/** A busy evening: a group plays, a room is paused on the radio, a speaker and the stereo play. */
function busy(): Record<string, StateEntry> {
  const h = house();
  const gm = { group_members: [KITCHEN, LOUNGE] };
  return {
    ...h,
    [KITCHEN]: ["playing", { ...room("Kitchen")[1], ...song("Fast Car"), ...gm }],
    [LOUNGE]: ["playing", { ...room("Lounge")[1], ...gm }],
    [PORCH]: [
      "paused",
      {
        ...room("Porch")[1],
        group_members: [PORCH],
        media_title: "Jazz FM",
        media_channel: "Jazz FM 101",
        media_content_id: "x-sonosapi-stream:s123",
      },
    ],
    [STUDY]: ["unavailable", {}],
    [HALL]: ["playing", { friendly_name: "Hall display", media_title: "News", app_name: "Radio" }],
    [RECEIVER]: ["on", { ...h[RECEIVER]?.[1], source: "Spotify" }],
    [SP_SAM]: [
      "playing",
      { friendly_name: "Spotify Sam", source: "Receiver Living", media_title: "Slow Song", media_artist: "Singer" },
    ],
  };
}

describe("the Music page on a tablet", () => {
  it("lists every room in the order of the configuration, with what plays there and whose it is", async () => {
    const { all, text } = await openMusic(MUSIC, busy());
    const rows = all("#list .grow .gmain").map((b) => b.getAttribute("aria-label"));
    expect(rows).toEqual([
      "Kitchen and Lounge: Fast Car, Alex",
      "Porch: Jazz FM, paused",
      "Study: unavailable",
      "Receiver: Slow Song, Sam",
      "Den speaker: not playing",
    ]);
    expect(all("#list .off")).toHaveLength(1);
    expect(text("#list .srow")).toContain("Hall display");
  });

  it("opens on what plays, in the bar, with its volume", async () => {
    const { text, $ } = await openMusic(MUSIC, busy());
    expect($("#np .npi").getAttribute("aria-label")).toBe("Open Now playing: Kitchen and Lounge");
    expect(text("#np .gt")).toBe("Fast Car · The Band");
    expect(($("#np input[data-gvol]") as HTMLInputElement).value).toBe("30");
  });
});

describe("the bar", () => {
  it("plays and pauses the chosen group, with the ring until it has", async () => {
    const { sim, tap, $ } = await openMusic(MUSIC, busy());
    sim.act = false;
    await tap('#np [data-act="pp"]');
    expect(sim.of("media_player.media_play_pause")).toEqual([{ entity_id: KITCHEN }]);
    expect($('#np [data-act="pp"]').getAttribute("aria-busy")).toBe("true");
    expect($('#np [data-act="pp"]').getAttribute("aria-label")).toBe("Play Kitchen and Lounge");
    sim.set(KITCHEN, "paused");
    sim.push();
    await flush();
    expect($('#np [data-act="pp"]').hasAttribute("aria-busy")).toBe(false);
  });

  it("goes back to the house", async () => {
    const { tap } = await openMusic(MUSIC, busy());
    history.replaceState(null, "", "/dash/music");
    const seen = vi.fn();
    window.addEventListener("location-changed", seen);
    await tap('[data-act="home"]');
    expect(location.pathname).toBe("/dash/house");
    expect(seen).toHaveBeenCalledOnce();
    window.removeEventListener("location-changed", seen);
  });

  it("stops the speaker that is no place to play", async () => {
    const { sim, tap } = await openMusic(MUSIC, busy());
    await tap(`[data-act="stop-spk"][data-e="${HALL}"]`);
    expect(sim.of("media_player.media_stop")).toEqual([{ entity_id: HALL }]);
  });

  it("does nothing for a speaker with a Music Assistant player but its card", async () => {
    const { all } = await openMusic(MUSIC, busy());
    expect(all(`#list [data-g="${DEN}"]`)).toHaveLength(1);
    expect(DEN_MA).toBeTruthy();
  });
});

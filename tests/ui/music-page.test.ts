import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { idleUi } from "../../src/config/card.ts";
import { MusicPage } from "../../src/ui/music/page.ts";
import {
  ALEX,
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
import { via } from "../../src/ui/music/through.ts";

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
      {
        friendly_name: "Spotify Sam",
        source: "Receiver Living",
        media_title: "Slow Song",
        media_artist: "Singer",
      },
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

describe("the page's life", () => {
  it("keeps the page as it is while a finger is on it, and draws it once the finger is lifted", async () => {
    const { sim, page, text } = await openMusic(MUSIC, busy());
    page.el.dispatchEvent(new Event("pointerdown"));
    sim.set(KITCHEN, "playing", { media_title: "Next One" });
    sim.push();
    await flush();
    expect(text("#np .gt")).toBe("Fast Car · The Band");
    window.dispatchEvent(new Event("pointerup"));
    await vi.advanceTimersByTimeAsync(60);
    expect(text("#np .gt")).toBe("Next One · The Band");
    page.el.dispatchEvent(new Event("pointercancel"));
    await vi.advanceTimersByTimeAsync(60);
    expect(page.down).toBe(0);
  });

  it("draws the page after 8 seconds of a touch that never ended", async () => {
    const { sim, page, text } = await openMusic(MUSIC, busy());
    page.el.dispatchEvent(new Event("pointerdown"));
    await vi.advanceTimersByTimeAsync(8100);
    sim.set(KITCHEN, "playing", { media_title: "Next One" });
    sim.push();
    await flush();
    expect(text("#np .gt")).toBe("Next One · The Band");
  });

  it("keeps its elements, and the one with focus, when it draws what changed", async () => {
    const { sim, page, $, text } = await openMusic(MUSIC, busy());
    const pp = $('#np [data-act="pp"]');
    const row = $(`#list [data-g="${PORCH}"]`);
    pp.focus();
    sim.set(KITCHEN, "playing", { media_title: "Next One" });
    sim.push();
    await flush();
    expect(text("#np .gt")).toBe("Next One · The Band");
    expect($('#np [data-act="pp"]')).toBe(pp);
    expect($(`#list [data-g="${PORCH}"]`)).toBe(row);
    expect(page.el.getRootNode()).toBeInstanceOf(ShadowRoot);
    expect((page.el.getRootNode() as ShadowRoot).activeElement).toBe(pp);
  });

  it("sets a slider and its number back to what Home Assistant says once a drag did nothing", async () => {
    const { sim, page, $ } = await openMusic(MUSIC, busy());
    const r = $("#np input[data-gvol]") as HTMLInputElement;
    sim.act = false;
    r.value = "50";
    r.dispatchEvent(new Event("input", { bubbles: true }));
    r.dispatchEvent(new Event("change", { bubbles: true }));
    expect($(`#np [data-pct]`).textContent).toContain("50%");
    page.render(true);
    expect(r.value).toBe("30");
    expect(r.style.getPropertyValue("--v")).toBe("30%");
    expect($(`#np [data-pct]`).textContent).toContain("30%");
  });

  it("keeps the page as it is while a slider is dragged", async () => {
    const { sim, page, text } = await openMusic(MUSIC, busy());
    const r = page.el.querySelector<HTMLInputElement>("#np input[data-gvol]");
    if (!r) throw new Error("no slider");
    r.value = "50";
    r.dispatchEvent(new Event("input", { bubbles: true }));
    sim.act = false;
    sim.set(KITCHEN, "playing", { media_title: "Next One" });
    sim.push();
    await flush();
    expect(text("#np .gt")).toBe("Fast Car · The Band");
  });

  it("shows that Home Assistant is away while it reconnects", async () => {
    const { sim, $ } = await openMusic(MUSIC, busy());
    expect($("#banner").hidden).toBe(true);
    sim.connected = false;
    sim.push();
    await flush();
    expect($("#banner").hidden).toBe(false);
  });

  it("follows players added to Home Assistant's registry", async () => {
    const { sim, all } = await openMusic(MUSIC, busy());
    expect(all("#list .grow")).toHaveLength(5);
    sim.more = { entities: { [KITCHEN]: {}, [LOUNGE]: {}, [PORCH]: {} } };
    for (const id of [STUDY, DEN, HALL]) sim.set(id, null);
    sim.push();
    await flush();
    expect(all("#list .grow")).toHaveLength(3);
  });

  it("ignores Home Assistant given as nothing, and gives back the one it has", async () => {
    const { page, sim } = await openMusic(MUSIC, busy());
    page.hass = undefined;
    expect(page.hass).toBe(sim.hass);
  });

  it("goes back to the house after the idle time, on a tablet only", async () => {
    const { page } = await openMusic(MUSIC, busy(), { idle: 2 });
    history.replaceState(null, "", "/dash/music");
    page.el.dispatchEvent(new Event("pointerdown"));
    await vi.advanceTimersByTimeAsync(2100);
    expect(location.pathname).toBe("/dash/house");
    document.body.replaceChildren();
    const phone = await openMusic(MUSIC, busy(), { idle: 2, width: 400 });
    history.replaceState(null, "", "/dash/music");
    await vi.advanceTimersByTimeAsync(2100);
    expect(location.pathname).toBe("/dash/music");
    expect(phone.page.compact).toBe(true);
  });

  it("never goes back by itself when the idle time is none", async () => {
    const m = { ...MUSIC, back: null };
    await openMusic(m, busy(), { idle: 0 });
    history.replaceState(null, "", "/dash/music");
    await vi.advanceTimersByTimeAsync(600000);
    expect(location.pathname).toBe("/dash/music");
  });

  it("goes to the dashboard's first view without back:", async () => {
    const { tap } = await openMusic({ ...MUSIC, back: null }, busy());
    history.replaceState(null, "", "/dash/music");
    await tap('[data-act="home"]');
    expect(location.pathname).toBe("/dash");
  });

  it("stops its clocks while hidden, and opens on what plays when shown again", async () => {
    const { page, sim, tap, text } = await openMusic(MUSIC, busy());
    await tap(`#list [data-g="${PORCH}"]`);
    expect(text("#np .gt")).toBe("Jazz FM");
    page.pause();
    sim.set(KITCHEN, "playing", { media_title: "Later" });
    await vi.advanceTimersByTimeAsync(5000);
    page.resume();
    expect(text("#np .gt")).toBe("Fast Car · The Band");
    page.destroy();
    expect(page.on).toBe(false);
  });

  it("fits the page to the screen, also as the screen changes", async () => {
    const vv = new EventTarget();
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    try {
      const { page } = await openMusic(MUSIC, busy());
      await vi.advanceTimersByTimeAsync(500);
      expect(page.el.style.height).toBe(`${String(window.innerHeight)}px`);
      window.dispatchEvent(new Event("resize"));
      vv.dispatchEvent(new Event("resize"));
      page.destroy();
    } finally {
      Reflect.deleteProperty(window, "visualViewport");
    }
  });

  it("draws on a page opened without an idle time", async () => {
    const { page, host } = await openMusic(MUSIC, busy());
    const cfg = page.cfg;
    const again = new MusicPage(host, { music: cfg, idle: idleUi({}) });
    expect(again.idleSec).toBe(300);
    expect(() => again.$("#nothing")).toThrow("house-view-card: music: no #nothing");
    again.destroy();
  });

  it("taps nothing that is disabled, and nothing off a control", async () => {
    const { sim, page, $ } = await openMusic(MUSIC, house());
    const stop = $('[data-act="stop-all"]') as HTMLButtonElement;
    expect(stop.disabled).toBe(true);
    stop.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    page.el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    page.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    page.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flush();
    expect(sim.calls).toEqual([]);
  });

  it("opens Home Assistant's own window of a speaker", async () => {
    const { host, tap } = await openMusic(MUSIC, busy());
    const seen = vi.fn();
    host.addEventListener("hass-more-info", (e) => {
      seen((e as CustomEvent<{ entityId: string }>).detail.entityId);
    });
    await tap('#list [data-act="info"]');
    expect(seen).toHaveBeenCalledWith(HALL);
  });

  it("keeps what this tablet chose, and survives a store it can't read or write", async () => {
    localStorage.setItem("house-music:via", "{not json");
    localStorage.setItem("house-music:sleep", JSON.stringify({ [KITCHEN]: "soon" }));
    localStorage.setItem(
      "house-music:ctx",
      JSON.stringify({ [PORCH]: { n: "Started here", key: "fav:x", qs: 1, p: ALEX }, x: 3 }),
    );
    const set = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("private window");
    });
    const { page, tap, text } = await openMusic(MUSIC, busy());
    expect(via(page)).toBe("assistant");
    await tap(`#list [data-g="${PORCH}"]`);
    expect(text("#np .gc")).toBe("Jazz FM 101");
    expect(set).toHaveBeenCalled();
  });
});

describe("Stop all music", () => {
  it("pauses the rooms, stops the speakers and pauses the stereo, and resumes the rooms", async () => {
    const { sim, tap, text, $, all } = await openMusic(MUSIC, busy());
    sim.act = false;
    await tap('.top [data-act="stop-all"]');
    expect(sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `media_pause ${KITCHEN}`,
      `media_stop ${HALL}`,
      `media_pause ${SP_SAM}`,
    ]);
    expect(text("#snack span")).toBe("Paused 2 rooms · Stopped Hall display · Paused Receiver");
    expect(all('[data-act="stop-all"][aria-busy="true"]')).toHaveLength(2);
    await tap("#snack button");
    expect(sim.of("media_player.media_play")).toEqual([{ entity_id: KITCHEN }]);
    await vi.advanceTimersByTimeAsync(16000);
    expect($('.top [data-act="stop-all"]').hasAttribute("aria-busy")).toBe(false);
  });

  it("stops what the configuration says, and the stereo itself when no Spotify plays there", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    states[RECEIVER] = ["playing", { ...states[RECEIVER]?.[1], source: "NET RADIO" }];
    const { sim, tap, text } = await openMusic({ ...MUSIC, stop_all: ["stereo"] }, states);
    await tap('.top [data-act="stop-all"]');
    expect(sim.calls.map((c) => `${c.service} ${String(c.data.entity_id)}`)).toEqual([
      `media_stop ${RECEIVER}`,
    ]);
    expect(text("#snack span")).toBe("Paused Receiver");
  });

  it("says nothing when nothing it stops plays", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    const { sim, tap, $ } = await openMusic({ ...MUSIC, stop_all: ["speakers"] }, states);
    await tap('.top [data-act="stop-all"]');
    expect(sim.calls).toEqual([]);
    expect($("#snack").hidden).toBe(true);
  });

  it("pauses one room", async () => {
    const states = house();
    states[PORCH] = ["playing", { ...room("Porch")[1], ...song("Tune"), group_members: [PORCH] }];
    const { tap, text } = await openMusic(MUSIC, states);
    await tap('.top [data-act="stop-all"]');
    expect(text("#snack span")).toBe("Paused 1 room");
    expect(text("#snack button")).toBe("Resume 1 room");
  });
});

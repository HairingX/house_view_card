import { afterEach, describe, expect, it, vi } from "vitest";
import { DOOR, ITEMS, STATES, house, pointer, tap } from "../fixtures/covers.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("curtains on the house", () => {
  it("show where the fabric is, a window and a garage door shut or open, each by its name", async () => {
    const { marker } = await house();
    expect(marker(0).dataset.g).toMatch(/^curtain /);
    expect(marker(0).querySelector("svg")).not.toBeNull();
    expect(marker(0).classList.contains("cov")).toBe(true);
    expect(marker(2).classList.contains("win")).toBe(true);
    expect(marker(2).dataset.g).toBe("window true");
    expect(marker(3).dataset.g).toBe("garage true");
    expect(marker(0).title).toBe("Roller curtain");
  });

  it("draw again only when what they show changes", async () => {
    const { marker, set } = await house();
    const svg = marker(2).querySelector("svg");
    set({});
    expect(marker(2).querySelector("svg")).toBe(svg);
    set({ "cover.pane": "open", "cover.garage": ["open", { current_position: 100 }] });
    expect(marker(2).dataset.g).toBe("window false");
    expect(marker(3).dataset.g).toBe("garage false");
  });

  it("show a curtain's shadow where it is going", async () => {
    const { marker, set } = await house();
    set({ "cover.roller": ["closing", { current_position: 100, target_position: 0 }] });
    expect(marker(0).querySelectorAll("rect[opacity]").length).toBe(1);
  });

  it("close an open curtain on a tap, and open a covered one all the way", async () => {
    const { marker, calls, set } = await house();
    tap(marker(0));
    expect(calls().at(-1)).toMatchObject({
      service: "set_cover_position",
      data: { entity_id: "cover.roller", position: 0 },
    });
    set({ "cover.roller": ["closed", { current_position: 0 }] });
    tap(marker(0));
    expect(calls().at(-1)).toMatchObject({ data: { entity_id: "cover.roller", position: 100 } });
  });

  it("open and close a curtain that takes no position", async () => {
    const { marker, calls, set } = await house();
    set({ "cover.roller": ["open", { supported_features: 11 }] });
    tap(marker(0));
    expect(calls().at(-1)).toEqual({
      domain: "cover",
      service: "close_cover",
      data: { entity_id: "cover.roller" },
    });
    set({ "cover.roller": ["closed", { supported_features: 11 }] });
    tap(marker(0));
    expect(calls().at(-1)).toMatchObject({ service: "open_cover" });
  });

  it("run a curtain's own open and close lists", async () => {
    const { marker, calls, set } = await house();
    tap(marker(4));
    await vi.waitFor(() => {
      expect(calls().at(-1)).toMatchObject({
        service: "open_cover",
        data: { entity_id: "cover.sliding" },
      });
    });
    set({ "cover.sliding": ["open", { current_position: 100 }] });
    tap(marker(4));
    await vi.waitFor(() => {
      expect(calls().at(-1)).toMatchObject({
        service: "close_cover",
        data: { entity_id: "cover.sliding" },
      });
    });
  });

  it("open a protected one's window on a tap, and any curtain's window on a hold", async () => {
    const { card, marker } = await house();
    tap(marker(2));
    expect(card.windows.el?.querySelector(".sky")).not.toBeNull();
    card.windows.close();
    vi.useFakeTimers();
    marker(0).dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(500);
    expect(card.windows.el?.querySelector(".wins")).not.toBeNull();
  });

  it("open and close a window that moves on a tap", async () => {
    const { marker, calls, set } = await house([
      { type: "cover", entity: "cover.pane", kind: "window", protect: false, at: [0.4, 0.2] },
    ]);
    tap(marker(0));
    expect(calls().at(-1)).toMatchObject({ service: "open_cover" });
    set({ "cover.pane": "open" });
    tap(marker(0));
    expect(calls().at(-1)).toMatchObject({ service: "close_cover" });
  });

  it("move a top-down bottom-up curtain's top rail first, and its bottom rail once the top is clear", async () => {
    const { card, calls } = await house(ITEMS, {
      ...STATES,
      "cover.tdbu_top": ["open", { current_position: 50 }],
      "cover.tdbu_bottom": ["open", { current_position: 0 }],
    });
    vi.useFakeTimers();
    const c = card.covers.items[1];
    if (!c) throw new Error("no tdbu");
    const before = calls().length;
    card.covers.setFabric(c, 0, 0.2);
    expect(calls().slice(before)).toEqual([
      {
        domain: "cover",
        service: "set_cover_position",
        data: { entity_id: "cover.tdbu_top", position: 0 },
      },
    ]);
    vi.advanceTimersByTime(1000);
    expect(calls().at(-1)).toMatchObject({
      data: { entity_id: "cover.tdbu_bottom", position: 80 },
    });
    const mid = calls().length;
    card.covers.setFabric(c, 0.5, 0.5);
    expect(calls().length).toBe(mid);
    vi.advanceTimersByTime(0);
    expect(calls().at(-1)).toMatchObject({
      data: { entity_id: "cover.tdbu_bottom", position: 50 },
    });
  });
});

describe("a garage door drawn over the picture", () => {
  it("is drawn shut, open and moving, and a tap on it opens its window", async () => {
    const { card, set } = await house();
    const door = card.covers.markers[3]?.door;
    expect(door?.svg.getAttribute("class")).toBe("door shut");
    expect(door?.pg.getAttribute("points")).toBe("0.1,0.1 0.2,0.1 0.2,0.2");
    set({ "cover.garage": ["opening", { current_position: 40 }] });
    expect(door?.svg.getAttribute("class")).toBe("door moving");
    expect(door?.pg.style.getPropertyValue("--o")).toBe("0.6");
    set({ "cover.garage": "open" });
    expect(door?.pg.style.getPropertyValue("--o")).toBe("");
    door?.pg.dispatchEvent(new MouseEvent("click"));
    expect(card.windows.el?.querySelector("h3 span")?.textContent).toBe("Garage doors");
  });

  it("is drawn as unknown for a cover with two rails, which has no state of its own", async () => {
    const { card } = await house([
      { type: "cover", top: "cover.gt", bottom: "cover.gb", at: [0.5, 0.5], door: DOOR },
    ]);
    expect(card.covers.markers[0]?.door?.svg.getAttribute("class")).toBe("door open unavailable");
  });

  it("follows into the garage's own picture, takes taps only where its button shows, and hides elsewhere", async () => {
    const { card, marker } = await house();
    const door = card.covers.markers[3]?.door;
    marker(3).classList.add("vis");
    card.covers.syncDoors();
    expect(door?.pg.style.pointerEvents).toBe("");
    marker(3).classList.remove("vis");
    card.rooms.current = { id: "garage", items: [], outline: [], pack: {} };
    card.covers.syncDoors();
    expect(door?.svg.style.display).toBe("");
    expect(door?.pg.style.pointerEvents).toBe("none");
    card.rooms.current = { id: "kitchen", items: [], outline: [], pack: {} };
    card.covers.syncDoors();
    expect(door?.svg.style.display).toBe("none");
  });
});

describe("a room's curtains chip", () => {
  it("sits beside the room's curtains, says the last scene, and opens the room's window on a tap or a hold", async () => {
    const { card, set } = await house();
    const ch = card.covers.chips[0]?.ch;
    expect(ch?.classList.contains("croom")).toBe(true);
    expect(ch?.style.left).toBe(`${String(((0.2 + 0.3) / 2 + 0.035) * 100)}%`);
    expect(ch?.textContent).toBe("Cosy ▾");
    set({});
    expect(ch?.textContent).toBe("Cosy ▾");
    if (!ch) throw new Error("no chip");
    tap(ch);
    expect(card.windows.key).toBe("scenes:living");
    card.windows.close();
    vi.useFakeTimers();
    ch.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(500);
    expect(card.windows.key).toBe("scenes:living");
  });

  it("sits where the YAML puts it", async () => {
    const { card } = await house([{ type: "cover_room", id: "den", name: "Den", at: [0.7, 0.7] }]);
    expect(card.covers.chips[0]?.ch?.style.left).toBe("70%");
  });

  it("is left out, and said, without a place or curtains to sit by", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await house([{ type: "cover_room", id: "den", name: "Den" }]);
    expect(card.covers.chips).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: cover_room den has no at and no curtains in its tab",
    );
  });

  it("names a room it does not know by its id", async () => {
    const { card } = await house();
    expect(card.covers.room("study")).toEqual({ id: "study", name: "study", scenes: [] });
    expect(card.covers.room(undefined)).toBeNull();
    expect(card.covers.room("living")).toBe(card.covers.chips[0]);
  });
});

describe("what the card reads of curtains before Home Assistant is there", () => {
  it("reads nothing, and moves nothing", async () => {
    const { card } = await house();
    const c = card.covers.items[0];
    if (!c) throw new Error("no curtain");
    const r = card.covers.chips[0];
    if (!r) throw new Error("no room");
    card._hass = undefined;
    expect(card.covers.fabricNow(c)).toEqual([0, 1]);
    expect(card.covers.fabric(c)).toEqual([0, 1]);
    expect(card.covers.covered(c)).toBe(true);
    expect(card.covers.coveredNow(c)).toBe(true);
    expect(card.covers.scenes(r)).toEqual([]);
    expect(card.covers.sceneName("scene.x")).toBe("Scene.x");
    expect(card.covers.roomState(r)).toBe("Living room");
    expect(card.covers.favorites(r)).toEqual([]);
    expect(card.covers.lastScene(r)).toBeNull();
    card.covers.scene(undefined);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HouseView } from "../../src/ui/card.ts";
import type { MarkerEl, Room } from "../../src/ui/types.ts";
import { settle } from "../fixtures/card.ts";
import { CONFIG, KITCHEN_PACK, ROOMS_MANIFEST, mountRooms } from "../fixtures/rooms.ts";

const root = (card: HouseView): ShadowRoot => {
  const r = card.shadowRoot;
  if (!r) throw new Error("no shadow root");
  return r;
};

const room = (card: HouseView, id: string): Room => {
  const r = card.rooms.list?.find((x) => x.id === id);
  if (!r) throw new Error(`no room ${id}`);
  return r;
};

const marker = (card: HouseView, entity: string): MarkerEl => {
  const e = card._els.find(({ el }) => el._hv?.entity === entity && !el._roomItem);
  if (!e) throw new Error(`no marker ${entity}`);
  return e.el;
};

/** Every element measures as a box of this size at the top left of the screen. */
function measure(width: number, height: number): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width, height }),
  );
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.textContent = "";
});

describe("the rooms on the plan", () => {
  it("are built from the house pack and the configuration, and a room without an outline is left out", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      rooms: [
        ...CONFIG.rooms,
        { id: "attic" },
        {
          id: "bad",
          outline: [
            [0, 0],
            [1, 1],
          ],
        },
      ],
    });
    expect(card.rooms.list?.map((r) => r.id)).toEqual(["kitchen", "hall"]);
    expect(console.warn).toHaveBeenCalledWith(
      "house-view-card: room attic has no outline (house pack or outline:)",
    );
    const boxes = root(card).querySelectorAll<HTMLElement>(".rimg");
    expect([...boxes].map((b) => b.className)).toEqual(["rimg top", "rimg"]);
    // the hall has no projection: its box is its outline's
    const hall = boxes[1];
    expect(hall?.style.left).toBe("60%");
    expect(hall?.style.width).toBe("30.000000000000004%");
    // the kitchen's own light layer joins the plan's ceiling light
    const kitchen = room(card, "kitchen");
    expect(kitchen.imgs?.srcs.map(([, s]) => s)).toEqual([
      "k-night.jpg",
      "k-day.jpg",
      "k-ceiling.png",
      "k-next.png",
    ]);
    expect(card._glows?.[0]?.parts).toHaveLength(2);
    expect(root(card).querySelectorAll(".rhit polygon")).toHaveLength(2);
  });

  it("are left alone when none has an outline", async () => {
    const { card } = await mountRooms(
      { ...CONFIG, rooms: [{ id: "attic" }] },
      undefined,
      undefined,
      {
        ...ROOMS_MANIFEST,
        rooms: [{ id: "attic", day: "a.jpg" }],
      },
    );
    expect(card.rooms.list).toEqual([]);
    expect(root(card).querySelector(".rhit")).toBeNull();
  });

  it("take a crop, and a night picture of the plan where they have none of their own", async () => {
    const { card } = await mountRooms(
      {
        ...CONFIG,
        rooms: [
          { id: "hall", outline: CONFIG.rooms[1]?.outline, crop: [0.5, 0.5, 1, 1] },
          {
            id: "porch",
            outline: [
              [0, 0],
              [0.1, 0],
              [0.1, 0.1],
            ],
            crop: ["x"],
          },
        ],
      },
      undefined,
      undefined,
      { ...ROOMS_MANIFEST, rooms: [{ id: "hall", night: "", day: "h.jpg" }, { id: "porch" }] },
    );
    const hall = room(card, "hall");
    expect(hall.crop).toEqual([0.5, 0.5, 1, 1]);
    expect(hall.imgs?.box.style.left).toBe("50%");
    expect(hall.imgs?.srcs.map(([, s]) => s)).toEqual(["h.jpg", "h.jpg"]);
    expect(hall.imgs?.box.querySelector("img")?.style.filter).toBe("brightness(.38) saturate(.75)");
    expect(room(card, "porch").crop).toBeUndefined();
    expect(room(card, "porch").imgs).toBeUndefined();
  });

  it("load their pictures four seconds after the house is built, one by one", async () => {
    const { card } = await mountRoomsWithTimers();
    const kitchen = room(card, "kitchen");
    expect(kitchen.imgs?.loaded).toBeUndefined();
    vi.advanceTimersByTime(4000);
    expect(kitchen.imgs?.loaded).toBe(true);
    expect(kitchen.imgs?.srcs[1]?.[0].getAttribute("src")).toBe("/local/k-day.jpg?v=1");
    vi.advanceTimersByTime(700);
    expect(room(card, "hall").imgs?.loaded).toBe(true);
    vi.advanceTimersByTime(4000);
  });

  it("stop loading their pictures once the card has left the page", async () => {
    const { card } = await mountRoomsWithTimers();
    card.remove();
    vi.advanceTimersByTime(3999);
    vi.advanceTimersByTime(1);
    // the plan's own timer loads them all, at the same moment as the first of the one by one
    expect(room(card, "hall").imgs?.loaded).toBe(true);
  });
});

/** The card mounted while the timers are fake: its own promises run with the timers moved on. */
async function mountRoomsWithTimers(): Promise<{ card: HouseView }> {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
  const { card } = await mountRooms();
  return { card };
}

describe("a room opened", () => {
  it("shows its own picture with every marker of its area where it is in it", async () => {
    const { card } = await mountRooms();
    const kitchen = room(card, "kitchen");
    card.rooms.open(kitchen, true);
    expect(card.rooms.current).toBe(kitchen);
    expect(card._card.classList.contains("roomview")).toBe(true);
    expect(card._card.classList.contains("roomtop")).toBe(true);
    expect(kitchen.imgs?.box.classList.contains("on")).toBe(true);
    expect(card._view).toEqual({ width: 800, height: 600 });
    const ceiling = marker(card, "light.ceiling");
    expect(ceiling.classList.contains("vis")).toBe(true);
    // the plan's 0.3 is two metres in, a half of the kitchen's own picture
    expect(parseFloat(ceiling.style.left)).toBeCloseTo(50, 9);
    expect(ceiling._plan).toEqual(["30%", "30%"]);
    // its lamps are in the next room
    expect(marker(card, "light.next_door").classList.contains("vis")).toBe(false);
    expect(marker(card, "light.hall").classList.contains("vis")).toBe(false);
  });

  it("zooms the plan into a room without a picture of its own", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "hall"), true);
    expect(card._card.classList.contains("roomtop")).toBe(false);
    expect(card._crop?.max.map((v) => v.toFixed(2))).toEqual(["0.56", "0.56", "0.94", "0.94"]);
    expect(marker(card, "light.hall").classList.contains("vis")).toBe(true);
    expect(marker(card, "light.hall").style.left).toBe("70%");
  });

  it("only closes an open action panel, and stays shut under a window", async () => {
    const { card } = await mountRooms();
    const close = vi.spyOn(card.controls, "close");
    card.controls.panel = {
      el: document.createElement("div"),
      c: { ctl: {}, fab: document.createElement("button") },
    };
    card.rooms.open(room(card, "kitchen"));
    expect(close).toHaveBeenCalled();
    expect(card.rooms.current).toBeNull();
    card.controls.panel = null;
    card.windows.open("A window", "warnings");
    card.rooms.open(room(card, "kitchen"));
    expect(card.rooms.current).toBeNull();
  });

  it("grows out of its floor on the plan, and its labels are measured once it is in place", async () => {
    const { card } = await mountRooms();
    measure(1000, 600);
    vi.useFakeTimers();
    const flip = vi.spyOn(card, "_labFlip");
    // where the stage starts: it is laid out there before its transition begins
    const starts: string[] = [];
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === card._stage) starts.push(this.style.transform);
      return 0;
    });
    card.rooms.open(room(card, "kitchen"));
    // from its floor on the plan, a fifth of the screen's size, to the whole screen
    expect(starts).toContainEqual(
      expect.stringMatching(/^matrix\(0\.4, -?0, -?0, 0\.4, 100, 60\)$/),
    );
    expect(card._stage.style.transform).toBe("");
    expect(card._stage.style.clipPath).toContain("polygon(");
    vi.advanceTimersByTime(520);
    expect(card._stage.style.clipPath).toBe("");
    vi.advanceTimersByTime(700);
    expect(flip).toHaveBeenCalledTimes(2);
  });

  it("opens at once without a picture to grow from, or when the screen asks for less motion", async () => {
    const { card } = await mountRooms();
    // a room that grows is laid out first where it starts: on its floor on the plan
    let moved = false;
    vi.spyOn(card._stage, "offsetWidth", "get").mockImplementation(() => {
      moved ||= card._stage.style.transform.startsWith("matrix(");
      return 0;
    });
    const grows = (id: string): boolean => {
      moved = false;
      card.rooms.open(room(card, id));
      card.rooms.close();
      return moved;
    };
    expect(grows("hall")).toBe(false);
    expect(grows("kitchen")).toBe(true);
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );
    expect(grows("kitchen")).toBe(false);
  });

  it("opens from a tap once its pictures are ready, at most a third of a second later", async () => {
    const { card } = await mountRooms();
    vi.useFakeTimers();
    const kitchen = room(card, "kitchen");
    vi.spyOn(HTMLImageElement.prototype, "decode").mockReturnValue(new Promise(() => undefined));
    const p = root(card).querySelector(".rhit polygon");
    p?.dispatchEvent(new Event("pointerdown"));
    expect(kitchen.imgs?.loaded).toBe(true);
    p?.dispatchEvent(new Event("click"));
    // a second tap meanwhile is the same one
    card.rooms.tap(kitchen);
    expect(card.rooms.current).toBeNull();
    await vi.advanceTimersByTimeAsync(350);
    expect(card.rooms.current).toBe(kitchen);
  });

  it("waits for the lit layers only, and a picture that fails does not hold it up", async () => {
    const { card } = await mountRooms();
    const kitchen = room(card, "kitchen");
    const decode = vi
      .spyOn(HTMLImageElement.prototype, "decode")
      .mockRejectedValue(new Error("broken"));
    kitchen.imgs?.srcs[3]?.[0].classList.add("lit");
    await card.rooms.prep(kitchen);
    expect(decode).toHaveBeenCalledTimes(4);
    await expect(card.rooms.prep(room(card, "kitchen"))).resolves.toBeDefined();
  });

  it("needs nothing ready when it has no pictures", async () => {
    const { card } = await mountRooms(
      { ...CONFIG, rooms: [CONFIG.rooms[1]] },
      undefined,
      undefined,
      { ...ROOMS_MANIFEST, rooms: [] },
    );
    await expect(card.rooms.prep(room(card, "hall"))).resolves.toBeUndefined();
    expect(room(card, "hall").imgs).toBeUndefined();
  });
});

describe("leaving a room", () => {
  it("puts every marker back on the plan and the panel slides out", async () => {
    const { card } = await mountRooms();
    vi.useFakeTimers();
    const kitchen = room(card, "kitchen");
    card.rooms.open(kitchen, true);
    const panel = card.rooms.panel.el;
    expect(panel).not.toBeNull();
    card.rooms.close();
    expect(card.rooms.current).toBeNull();
    expect(card._card.classList.contains("roomview")).toBe(false);
    expect(kitchen.imgs?.box.classList.contains("on")).toBe(false);
    const ceiling = marker(card, "light.ceiling");
    expect(ceiling.style.left).toBe("30%");
    expect(ceiling._plan).toBeNull();
    expect(panel?.classList.contains("out")).toBe(true);
    vi.advanceTimersByTime(460);
    expect(panel?.isConnected).toBe(false);
    card.rooms.close();
  });

  it("removes the panel at once where the room does not shrink back", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "hall"), true);
    const panel = card.rooms.panel.el;
    card.rooms.close();
    expect(panel?.isConnected).toBe(false);
  });

  it("shrinks a copy of the room's picture into its floor on the plan", async () => {
    const { card } = await mountRooms();
    measure(1000, 600);
    vi.useFakeTimers();
    card.rooms.open(room(card, "kitchen"), true);
    card.rooms.leave();
    expect(card.rooms.current).toBeNull();
    const ghost = card._card.lastElementChild as HTMLElement;
    expect(ghost.classList.contains("stage")).toBe(true);
    expect(ghost.style.opacity).toBe("0");
    expect(ghost.style.transform).toContain("matrix(");
    vi.advanceTimersByTime(560);
    expect(ghost.isConnected).toBe(false);
    card.rooms.leave();
  });

  it("closes at once where nothing grows back", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "hall"), true);
    card.rooms.leave();
    expect(card.rooms.current).toBeNull();
  });

  it("puts a marker with a phone place back where a phone shows it", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.ceiling", at: [0.3, 0.3], compact_at: [0.2, 0.2] },
          ],
        },
      ],
    });
    const ceiling = marker(card, "light.ceiling");
    card.rooms.open(room(card, "kitchen"), true);
    card._compact = true;
    card.rooms.close();
    expect(ceiling.style.left).toBe("20%");
  });
});

describe("what a room shows", () => {
  it("is each thing once, from the first tab that has it, and its extras only with All", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.ceiling", at: [0.3, 0.3] },
            { type: "light", entity: "light.ceiling", at: [0.32, 0.3] },
            { type: "motion", occupancy: "binary_sensor.motion", at: [0.2, 0.2] },
            { type: "camera", entity: "camera.door", at: [0.2, 0.2] },
            { type: "light", entity: "light.hall", at: [0.2, 0.25], room_view: "hall" },
            { type: "light", entity: "light.porch", at: [0.2, 0.25], room_view: "porch" },
            { type: "light", entity: "light.far", at: [0.8, 0.8], room_view: "kitchen" },
          ],
        },
      ],
      rooms: [
        ...CONFIG.rooms,
        {
          id: "kitchen_own",
          outline: KITCHEN_PACK.outline,
          items: [
            { type: "entity", entity: "sensor.own", room_at: [0.5, 0.5] },
            { type: "climate", climate: "climate.own", room_at: [0.4, 0.4] },
          ],
        },
      ],
    });
    const kitchen = room(card, "kitchen");
    card.rooms.open(kitchen, true);
    const vis = (): string[] =>
      card._els
        .filter(({ el }) => el.classList.contains("vis"))
        .map(({ el }) => el._hv?.entity ?? el._hv?.occupancy ?? "");
    expect(vis()).toEqual(["light.ceiling", "light.porch", "light.far"]);
    expect(card.rooms.hasExtra).toBe(true);
    card.rooms.showAll = true;
    card.rooms.showMarkers();
    expect(vis()).toEqual(["light.ceiling", "binary_sensor.motion", "light.porch", "light.far"]);
    // a room's own items show only in that room
    card.rooms.close();
    card.rooms.open(room(card, "kitchen_own"), true);
    card.rooms.showAll = true;
    card.rooms.showMarkers();
    expect(vis()).toContain("sensor.own");
    expect(card.rooms.shown.has("climate.own")).toBe(true);
  });

  it("follows Home Assistant's areas over the plan, and the plan where an area is not known", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "entity", entity: "fan.hood", at: [0.8, 0.8] },
            { type: "entity", entity: "light.hall", at: [0.3, 0.3] },
            { type: "entity", entity: "sensor.fridge_temp", at: [0.3, 0.3] },
          ],
        },
      ],
    });
    card.rooms.open(room(card, "kitchen"), true);
    const shown = card._els
      .filter(({ el }) => el.classList.contains("vis"))
      .map(({ el }) => el._hv?.entity);
    expect(shown).toEqual(["fan.hood", "sensor.fridge_temp"]);
  });

  it("is everything on its floor when the room names no area", async () => {
    const { card } = await mountRooms({ ...CONFIG, rooms: [{ id: "kitchen" }, CONFIG.rooms[1]] });
    card.rooms.open(room(card, "kitchen"), true);
    expect(marker(card, "light.ceiling").classList.contains("vis")).toBe(true);
  });

  it("leaves out a marker whose place is not known", async () => {
    const { card } = await mountRooms();
    const ceiling = marker(card, "light.ceiling");
    ceiling.style.left = "";
    card.rooms.open(room(card, "hall"), true);
    expect(ceiling.classList.contains("vis")).toBe(false);
  });

  it("places what has its own place in the room there, and a curtain just inside its wall", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.ceiling", at: [0.3, 0.3], room_at: [0.1, 0.9] },
            { type: "cover", entity: "cover.window", at: [0.3, 0.1] },
            { type: "entity", entity: "sensor.high", at: [0.3, 0.3], z: 2 },
          ],
        },
      ],
    });
    card.rooms.open(room(card, "kitchen"), true);
    expect(marker(card, "light.ceiling").style.left).toBe("10%");
    const cover = marker(card, "cover.window");
    expect(cover._ra?.[1]).toBeCloseTo(0.05, 5);
    expect(parseFloat(marker(card, "sensor.high").style.left)).toBeCloseTo(50, 9);
    // on Simple or All again, the place is kept
    card.rooms.place(room(card, "kitchen"));
    expect(marker(card, "light.ceiling").style.left).toBe("10%");
  });

  it("puts a room's light layer cut to its light where it was cut from in the room's picture", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: [
        {
          ...KITCHEN_PACK,
          lights: [
            { entity: "light.ceiling", image: [{ src: "k-cut.png", box: [80, 60, 480, 360] }] },
          ],
        },
      ],
    });
    const [img, src] = room(card, "kitchen").imgs?.srcs[2] ?? [];
    expect(src).toBe("k-cut.png");
    expect([img?.style.left, img?.style.top, img?.style.width, img?.style.height]).toEqual([
      "10%",
      "10%",
      "50%",
      "50%",
    ]);
  });

  it("draws a room's cut light layer over the whole room when the pack gives no size", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: [
        {
          ...KITCHEN_PACK,
          size: undefined,
          lights: [
            { entity: "light.ceiling", image: [{ src: "k-cut.png", box: [80, 60, 480, 360] }] },
          ],
        },
      ],
    });
    const [img, src] = room(card, "kitchen").imgs?.srcs[2] ?? [];
    expect(src).toBe("k-cut.png");
    expect(img?.style.left).toBe("");
  });

  it("uses where a light's layer puts its lamps in the room", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: [
        { ...KITCHEN_PACK, lights: [{ entity: "light.ceiling", image: "k.png", at: [0.7, 0.2] }] },
      ],
    });
    card.rooms.open(room(card, "kitchen"), true);
    expect(marker(card, "light.ceiling").style.left).toBe("70%");
  });
});

describe("markers spread in a room", () => {
  it("move what was placed by itself out of the way of what was placed by hand", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.a", at: [0.3, 0.3], room_at: [0.5, 0.5] },
            { type: "light", entity: "light.b", at: [0.3, 0.3] },
            { type: "light", entity: "light.c", at: [0.3, 0.3] },
            { type: "light", entity: "light.d", at: [0.31, 0.3], room_at: [0.5, 0.5] },
            { type: "light", entity: "light.e", at: [0.3, 0.32] },
          ],
        },
      ],
    });
    card.rooms.open(room(card, "kitchen"), true);
    measure(100, 100);
    card.rooms.spread();
    const left = (e: string): string => marker(card, e).style.left;
    expect(left("light.a")).toBe("50%");
    expect(left("light.d")).toBe("50%");
    expect(left("light.b")).not.toBe("50%");
  });

  it("spread up and down where that is the shorter way out", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.a", at: [0.3, 0.3], room_at: [0.5, 0.5] },
            { type: "light", entity: "light.b", at: [0.3, 0.3], room_at: [0.5, 0.52] },
            { type: "light", entity: "light.c", at: [0.3, 0.3], room_at: [0.5, 0.48] },
          ],
        },
      ],
    });
    card.rooms.open(room(card, "kitchen"), true);
    const a = marker(card, "light.a");
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      return this === card._world
        ? DOMRect.fromRect({ width: 1000, height: 1000 })
        : DOMRect.fromRect({ width: 100, height: 40 });
    });
    if (a._hv) {
      const bare = { ...a._hv };
      Reflect.deleteProperty(bare, "room_at");
      a._hv = bare;
    }
    card.rooms.spread();
    expect(a.style.top).not.toBe("50%");
  });

  it("stay put while nothing is open or the picture has no size", async () => {
    const { card } = await mountRooms();
    const at = vi.spyOn(card, "_at");
    card.rooms.spread();
    card.rooms.open(room(card, "kitchen"), true);
    at.mockClear();
    card.rooms.spread();
    expect(at).not.toHaveBeenCalled();
  });
});

describe("lamps in a room on a phone", () => {
  it("open as big tiles on a tap, where the lamps on the plan are too small to hit", async () => {
    const { card } = await mountRooms();
    card._compact = true;
    const kitchen = room(card, "kitchen");
    expect(card.rooms.lamps(kitchen).map((it) => it.entity)).toEqual([
      "light.ceiling",
      "light.next_door",
    ]);
    card.rooms.tap(kitchen);
    await settle();
    expect(card.windows.key).toBe("lights:kitchen");
    expect(card.windows.el?.textContent).toContain("Kitchen");
  });

  it("are none on a tab without lamps, and the room opens", async () => {
    const { card } = await mountRooms();
    card._compact = true;
    card._setMode("other");
    const open = vi.spyOn(card.rooms, "openSoon");
    await card.rooms.openLights(room(card, "kitchen"));
    card.rooms.tap(room(card, "kitchen"));
    expect(open).toHaveBeenCalled();
    expect(card.windows.el).toBeNull();
  });
});

describe("what may leave the house while it is unavailable", () => {
  it("is what the item says may, or what has the label", async () => {
    const { card } = await mountRooms(
      {
        ...CONFIG,
        ui: { hide_unavailable_label: "seasonal" },
        tabs: [
          {
            id: "lights",
            name: "Lights",
            items: [
              { type: "light", entity: "light.plug", at: [0.3, 0.3], hide_unavailable: true },
              { type: "entity", entity: "media_player.radio", at: [0.3, 0.3] },
              { type: "climate", climate: "climate.x", at: [0.3, 0.3] },
              { type: "camera", at: [0.3, 0.3], tile: { at: [0.3, 0.3] }, entity: "camera.c" },
            ],
          },
        ],
      },
      { "light.plug": "unavailable" },
    );
    const items = card._config.tabs[0]?.items ?? [];
    const [plug, radio, climate] = items;
    if (!plug || !radio || !climate) throw new Error("no items");
    expect(card.rooms.gone(plug)).toBe(true);
    expect(card.rooms.gone(radio)).toBe(true);
    expect(card.rooms.gone(climate)).toBe(false);
  });
});

describe("a room's outline and pictures", () => {
  it("keeps a corner that is no point as a gap in its outline", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      rooms: [{ id: "hall", outline: [[0.6, 0.6], "x", [0.9, 0.9]] }],
    });
    expect(room(card, "hall").outline[1]).toEqual([NaN, NaN]);
    expect(root(card).querySelector(".rhit polygon")?.getAttribute("points")).toBe(
      "0.6,0.6 NaN,NaN 0.9,0.9",
    );
  });

  it("are the configuration's own where the house pack has no rooms", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: undefined,
    });
    expect(card.rooms.list?.map((r) => r.id)).toEqual(["hall"]);
    expect(root(card).querySelector(".rimg")).toBeNull();
  });

  it("show the night picture by day too where a room has no day picture", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: [{ id: "hall", night: "h-night.jpg" }],
    });
    expect(room(card, "hall").imgs?.srcs.map(([, s]) => s)).toEqual(["h-night.jpg", ""]);
  });

  it("are loaded once: a room opened before the plan's timer is not loaded again", async () => {
    const { card } = await mountRoomsWithTimers();
    const img = vi.spyOn(card, "_img");
    card.rooms.open(room(card, "kitchen"), true);
    vi.advanceTimersByTime(4000);
    expect(img.mock.calls.filter(([s]) => s === "k-day.jpg")).toHaveLength(1);
    expect(img.mock.calls.filter(([s]) => s === "h.jpg")).toHaveLength(2);
  });

  it("are not loaded when the rooms are gone before the plan's timer", async () => {
    const { card } = await mountRoomsWithTimers();
    const img = vi.spyOn(card, "_img");
    card.remove();
    card.rooms.list = undefined;
    card.rooms.preload();
    vi.advanceTimersByTime(8000);
    expect(img).not.toHaveBeenCalled();
  });

  it("are shown at the picture's size, and at no size where the house pack gives none", async () => {
    const { card } = await mountRooms(undefined, undefined, undefined, {
      ...ROOMS_MANIFEST,
      rooms: [{ ...KITCHEN_PACK, size: undefined, lights: undefined }],
    });
    card.rooms.open(room(card, "kitchen"), true);
    expect(card._view).toEqual({ width: NaN, height: NaN });
    const [u, v] = marker(card, "light.ceiling")._ra ?? [];
    expect(u).toBeCloseTo(0.5);
    expect(v).toBeCloseTo(0.5);
  });
});

describe("a place in a room", () => {
  it("maps back to its place on the plan, one metre up", async () => {
    const { card } = await mountRooms();
    const [x, y] = card.rooms.toPlan(room(card, "kitchen"), [0.5, 0.5], 1);
    expect(x).toBeCloseTo(0.3);
    expect(y).toBeCloseTo(0.3);
  });

  it("puts a curtain on a floor at no height where the house pack gives none", async () => {
    const curtain = { type: "cover", entity: "cover.c", at: [0.1, 0.3] };
    const withZ = await mountRooms({
      ...CONFIG,
      tabs: [{ id: "lights", name: "Lights", items: [curtain] }],
    });
    withZ.card.rooms.open(room(withZ.card, "kitchen"), true);
    const at = marker(withZ.card, "cover.c")._ra;
    document.body.textContent = "";
    const without = await mountRooms(
      { ...CONFIG, tabs: [{ id: "lights", name: "Lights", items: [curtain] }] },
      undefined,
      undefined,
      { ...ROOMS_MANIFEST, rooms: [{ ...KITCHEN_PACK, floor_z: undefined }] },
    );
    without.card.rooms.open(room(without.card, "kitchen"), true);
    expect(marker(without.card, "cover.c")._ra).toEqual(at);
  });
});

describe("markers spread in a room, more", () => {
  const twoLamps = (a: readonly number[], b: readonly number[]): Record<string, unknown> => ({
    ...CONFIG,
    tabs: [
      {
        id: "lights",
        name: "Lights",
        items: [
          { type: "light", entity: "light.a", at: [0.3, 0.3], room_at: a },
          { type: "light", entity: "light.b", at: [0.3, 0.3], room_at: b },
        ],
      },
    ],
  });

  /** The world is 1000 by 1000; a marker is narrow and tall, so that the way out is sideways. */
  function tall(card: HouseView): void {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      return this === card._world
        ? DOMRect.fromRect({ width: 1000, height: 1000 })
        : DOMRect.fromRect({ width: 40, height: 100 });
    });
  }

  it.each([
    ["to the right", [0.52, 0.5], 1],
    ["to the left", [0.48, 0.5], -1],
  ])("move sideways where that is the shorter way out: %s", async (_, at, side) => {
    const { card } = await mountRooms(twoLamps([0.5, 0.5], at));
    card.rooms.open(room(card, "kitchen"), true);
    const b = marker(card, "light.b");
    if (b._hv) {
      const bare = { ...b._hv };
      Reflect.deleteProperty(bare, "room_at");
      b._hv = bare;
    }
    tall(card);
    card.rooms.spread();
    expect(marker(card, "light.a").style.left).toBe("50%");
    expect(Math.sign(parseFloat(b.style.left) - 50)).toBe(side);
    expect(b.style.top).toBe("50%");
  });

  it("move on the plan, zoomed into a room without a picture of its own", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.hall", at: [0.7, 0.7] },
            { type: "light", entity: "light.hall2", at: [0.7, 0.7] },
          ],
        },
      ],
      rooms: [CONFIG.rooms[1]],
    });
    card.rooms.open(room(card, "hall"), true);
    measure(100, 100);
    card.rooms.spread();
    const a = marker(card, "light.hall");
    const b = marker(card, "light.hall2");
    expect(a.style.top).not.toBe(b.style.top);
  });
});

describe("what a room shows, more", () => {
  it("never shows a marker that stands for no item", async () => {
    const { card } = await mountRooms();
    const bare = document.createElement("div") as unknown as MarkerEl;
    bare.classList.add("vis");
    bare.style.left = "30%";
    bare.style.top = "30%";
    card._els.push({ tab: "lights", el: bare });
    card.rooms.open(room(card, "kitchen"), true);
    expect(bare.classList.contains("vis")).toBe(false);
  });

  it("keeps in sight an item that names nothing", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [{ id: "lights", name: "Lights", items: [{ type: "light", at: [0.3, 0.3] }] }],
    });
    const it = card._config.tabs[0]?.items[0];
    if (!it) throw new Error("no item");
    expect(card.rooms.gone(it)).toBe(false);
  });

  it("has no lamps while the tab shown is not known", async () => {
    const { card } = await mountRooms();
    card._mode = "gone";
    expect(card.rooms.lamps(room(card, "kitchen"))).toEqual([]);
  });

  it("finds a lamp on a phone where a phone shows it", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "light", entity: "light.ceiling", at: [0.7, 0.7], compact_at: [0.3, 0.3] },
          ],
        },
      ],
    });
    const kitchen = room(card, "kitchen");
    expect(card.rooms.lamps(kitchen)).toEqual([]);
    card._compact = true;
    expect(card.rooms.lamps(kitchen).map((it) => it.entity)).toEqual(["light.ceiling"]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { MANIFEST, mount, rebuild, settle } from "../fixtures/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import { mountRooms } from "../fixtures/rooms.ts";
import { HouseView } from "../../src/ui/card.ts";
import { Cameras } from "../../src/ui/cameras.ts";
import { Waste } from "../../src/ui/waste.ts";
import { Covers } from "../../src/ui/covers.ts";
import { Markers } from "../../src/ui/markers.ts";
import { Ev } from "../../src/ui/ev/charger.ts";
import { ScreenFit } from "../../src/ui/fit.ts";
import { TapLog } from "../../src/ui/tap-log.ts";
import type { CardConfig, Item } from "../../src/config/card.ts";
import type { MarkerEl, Room } from "../../src/ui/types.ts";
import * as press from "../../src/ui/press.ts";
import * as cropModel from "../../src/model/crop.ts";

/** One tab with nothing on it: a configuration needs a tab. */
const ONE = [{ id: "a", name: "A", items: [] }];

/** Callbacks asked for the next frame, run when the test says. */
let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => {
    frames.push(f);
    return frames.length;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** Runs the callbacks asked for the next frame, and those they ask for, a few frames deep. */
function runFrames(): void {
  for (let i = 0; i < 5 && frames.length; i++) {
    const now = frames;
    frames = [];
    for (const f of now) f(0);
  }
}

/** Runs the callbacks asked for the next frame, but not those they ask for. */
function oneFrame(): void {
  const now = frames;
  frames = [];
  for (const f of now) f(0);
}

/** The space the picture was last cropped to: the card's width and height left for it. */
function croppedTo(win: MockInstance<typeof cropModel.cropWindow>): unknown[] | undefined {
  return win.mock.lastCall?.slice(3, 5);
}

/** Where the element is on the screen, from now on. */
function boxAt(el: Element, left: number, top: number, width: number, height: number): void {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(left, top, width, height));
}

/** The card's configuration with these changes. */
function withConfig(card: HouseView, change: Partial<CardConfig>): void {
  card._config = { ...card._config, ...change };
}

/** The card's ui options with these changes. */
function withUi(card: HouseView, change: Partial<CardConfig["ui"]>): void {
  withConfig(card, { ui: { ...card._config.ui, ...change } });
}

/** A pointer event, composed so that it reaches the card's own listeners. */
function pointer(type: string, x = 0, y = 0): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    composed: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
}

/** The tab bar's buttons, in the order of the tabs. */
function tabButtons(card: HouseView): HTMLButtonElement[] {
  return [...card._modes.querySelectorAll("button")];
}

/** The room of the made-up house with its own picture. */
function kitchenOf(card: HouseView): Room {
  const r = card.rooms.list?.find((x) => x.id === "kitchen");
  if (!r) throw new Error("no kitchen");
  return r;
}

describe("building the house", () => {
  it("builds each item with the member its type names, and a room's cameras and bins not at all", async () => {
    const names = [
      "buildLight",
      "buildClimate",
      "buildMotion",
      "buildEntity",
      "buildAppliance",
    ] as const;
    const spies = Object.fromEntries(
      names.map((n) => [n, vi.spyOn(Markers.prototype, n).mockImplementation(() => undefined)]),
    );
    const cover = vi.spyOn(Covers.prototype, "build").mockImplementation(() => undefined);
    const cam = vi.spyOn(Cameras.prototype, "build").mockImplementation(() => undefined);
    const waste = vi.spyOn(Waste.prototype, "build").mockImplementation(() => undefined);
    const ev = vi.spyOn(Ev.prototype, "build").mockImplementation(() => undefined);
    vi.spyOn(Cameras.prototype, "start").mockImplementation(() => undefined);
    const at = [0.5, 0.5];
    const items = [
      { type: "light", entity: "light.a", at },
      { type: "climate", at, climate: "climate.a" },
      { type: "cover", entity: "cover.a", at },
      { type: "motion", at, sensors: [{ entity: "binary_sensor.m" }] },
      { type: "camera", entity: "camera.a", at },
      { type: "entity", entity: "sensor.a", at },
      { type: "waste", at, bins: ["sensor.bin"] },
      { type: "appliance", entity: "sensor.washer", at },
      { type: "ev", at },
    ];
    await mount({
      tabs: [{ id: "a", name: "A", items: [...items, { type: "warning_pins" }] }],
      rooms: [
        {
          id: "r",
          outline: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
          items,
        },
      ],
    });
    for (const n of names) expect(spies[n]?.mock.calls.length, n).toBe(2);
    expect(cover).toHaveBeenCalledTimes(2);
    expect(cam).toHaveBeenCalledTimes(1);
    expect(waste).toHaveBeenCalledTimes(1);
    expect(ev).toHaveBeenCalledTimes(2);
  });

  it("marks a marker of an indicators tab as one, but never a bin, and a room's own as the room's", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "a",
          name: "A",
          indicators: true,
          items: [
            { type: "entity", entity: "sensor.a", at: [0.2, 0.2] },
            { type: "waste", at: [0.4, 0.4], bins: ["sensor.bin"] },
          ],
        },
      ],
      rooms: [
        {
          id: "r",
          outline: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
          items: [{ type: "entity", entity: "sensor.b", at: [0.5, 0.5] }],
        },
      ],
    });
    const [ent, bin, own] = card._els;
    expect(ent?.el.classList.contains("ind")).toBe(true);
    expect(bin?.el.classList.contains("ind")).toBe(false);
    expect(own?.tab).toBe("room:r");
    expect(own?.el._roomItem).toBe("r");
  });

  it("notes the tabs that show the warnings pinned on the house", async () => {
    const { card } = await mount({
      tabs: [
        { id: "a", name: "A", items: [{ type: "warning_pins" }] },
        { id: "b", name: "B", items: [] },
      ],
    });
    expect([...card._pinTabs]).toEqual(["a"]);
  });

  it("gives a soft glow to each light on the plan once, unless it has a layer or none is wanted", async () => {
    const { card } = await mount(
      {
        tabs: [
          {
            id: "a",
            name: "A",
            items: [
              { type: "light", entity: "light.a", at: [0.1, 0.2], glow_size: 12 },
              { type: "light", entity: "light.a", at: [0.3, 0.2] },
              { type: "light", entity: "light.b", at: [0.5, 0.2], glow_size: "7" },
              { type: "light", entity: "light.c", at: [0.6, 0.2], glow: false },
              { type: "light", entity: "light.layer", at: [0.7, 0.2] },
              { type: "light", entity: "light.d", at: [0.8, 0.2], glow_size: 0 },
              { type: "entity", entity: "sensor.e", at: [0.9, 0.2] },
            ],
          },
        ],
      },
      {},
      { ...MANIFEST, lights: [{ entity: "light.layer", image: "l.png" }] },
    );
    const glows = [...(card.shadowRoot?.querySelectorAll<HTMLElement>(".glow") ?? [])].map((g) => [
      g.style.left,
      g.style.getPropertyValue("--gs"),
    ]);
    expect(glows).toEqual([
      ["10%", "12%"],
      ["50%", "7%"],
      ["80%", ""],
    ]);
  });

  it("puts a light layer cut to its light where it was cut from in the whole picture", async () => {
    const { card } = await mount(
      { tabs: ONE },
      {},
      {
        ...MANIFEST,
        lights: [
          { entity: "light.a", image: ["full.png", { src: "cut.png", box: [100, 60, 300, 180] }] },
        ],
      },
    );
    const [full, cut] = card._glows?.[0]?.parts.map((p) => p.img) ?? [];
    expect(full?.getAttribute("src")).toContain("full.png");
    expect(full?.style.left).toBe("");
    expect(cut?.getAttribute("src")).toContain("cut.png");
    expect([cut?.style.left, cut?.style.top, cut?.style.width, cut?.style.height]).toEqual([
      "10%",
      "10%",
      "20%",
      "20%",
    ]);
  });

  it("dims the day picture for the night when the pack has no night picture", async () => {
    const { card } = await mount(
      { tabs: ONE, ui: { fit: false, height: "300px" } },
      {},
      { format: 1, day: "d.jpg", width: 10, height: 10 },
    );
    const night = card.shadowRoot?.getElementById("night");
    expect(night?.getAttribute("src")).toBe("/local/d.jpg?v=1");
    expect(night?.style.filter).toBe("brightness(.38) saturate(.75)");
    expect(card._card.className).toBe("");
    expect(card.shadowRoot?.querySelector("style")?.textContent).toContain("300px");
    expect(card._card.style.backgroundColor).toBe("rgb(70, 76, 84)");
  });

  it("places the warnings, on the left when asked, as wide as a number or a length says", async () => {
    const { card } = await mount({
      tabs: ONE,
      ui: { warnings: { position: "bottom-left", width: 300 } },
    });
    expect(card._warn.classList.contains("left")).toBe(true);
    expect(card._warn.style.getPropertyValue("--warn-w")).toBe("300px");
    expect(card._warn.style.bottom).toBe("12px");
    expect(card._warn.style.left).toBe("12px");
    const other = await mount({ tabs: ONE, ui: { warnings: { width: "20em" } } });
    expect(other.card._warn.classList.contains("left")).toBe(false);
    expect(other.card._warn.style.getPropertyValue("--warn-w")).toBe("20em");
  });

  it("says which of its own elements is missing", async () => {
    const { card } = await mount({ tabs: ONE });
    vi.spyOn(ShadowRoot.prototype, "getElementById").mockReturnValue(null);
    expect(() => {
      rebuild(card);
    }).toThrow("house-view-card: #stage is missing");
  });

  it("says when its ha-card is missing, and builds without its style", async () => {
    const { card } = await mount({ tabs: ONE });
    vi.spyOn(ShadowRoot.prototype, "querySelector").mockImplementation(function (
      this: ShadowRoot,
      sel: string,
    ) {
      return sel === "ha-card" || sel === "style" ? null : this.querySelectorAll(sel).item(0);
    });
    expect(() => {
      rebuild(card);
    }).toThrow("house-view-card: ha-card is missing");
  });

  it("draws the motion tab every half minute while it is shown", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "m",
          name: "M",
          items: [{ type: "motion", at: [0.5, 0.5], sensors: [{ entity: "binary_sensor.m" }] }],
        },
        { id: "b", name: "B", items: [] },
      ],
    });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
    rebuild(card);
    const motion = vi.spyOn(card.markers, "drawMotion");
    vi.advanceTimersByTime(30000);
    expect(motion).toHaveBeenCalledTimes(1);
    card._mode = "b";
    vi.advanceTimersByTime(30000);
    expect(motion).toHaveBeenCalledTimes(1);
  });

  it("lays the house out again when the card's size changes, and once again on a new build", async () => {
    const watched: ResizeObserverCallback[] = [];
    const disconnect = vi.fn();
    class Watcher {
      constructor(cb: ResizeObserverCallback) {
        watched.push(cb);
      }
      observe(): void {
        // Nothing to start.
      }
      disconnect(): void {
        disconnect();
      }
    }
    vi.stubGlobal("ResizeObserver", Watcher);
    const { card } = await mount({ tabs: ONE });
    const layout = vi.spyOn(card, "_layout");
    watched[0]?.([], new Watcher(() => undefined) as unknown as ResizeObserver);
    expect(layout).toHaveBeenCalled();
    const on = vi.spyOn(window, "addEventListener");
    const off = vi.spyOn(window, "removeEventListener");
    rebuild(card);
    expect(disconnect).toHaveBeenCalled();
    const lifts = (spy: typeof on | typeof off): unknown[] =>
      spy.mock.calls
        .filter(([type, , capture]) => type === "pointerup" && capture)
        .map((c) => c[1]);
    expect(lifts(on)).toEqual(lifts(off));
  });

  it("fits its height when the window or the visible part of it changes size", async () => {
    const viewport = new EventTarget();
    Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
    try {
      const { card } = await mount({ tabs: ONE });
      const fit = vi.spyOn(card, "_fitHeight");
      window.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("resize"));
      runFrames();
      expect(fit).toHaveBeenCalledTimes(3);
      vi.useFakeTimers({ toFake: ["setTimeout"] });
      rebuild(card);
      vi.advanceTimersByTime(400);
      runFrames();
      expect(fit).toHaveBeenCalledTimes(5);
      const on = vi.spyOn(viewport, "addEventListener");
      const off = vi.spyOn(viewport, "removeEventListener");
      card.remove();
      document.body.append(card);
      expect(off.mock.calls[0]?.[1]).toBeTypeOf("function");
      expect(on.mock.calls[0]?.[1]).toBe(off.mock.calls[0]?.[1]);
    } finally {
      Reflect.deleteProperty(window, "visualViewport");
    }
  });

  it("logs its taps when asked, once", async () => {
    const { card } = await mount({ tabs: ONE, ui: { debug_taps: true } });
    expect(card._tapLog).toBeInstanceOf(TapLog);
    const log = card._tapLog;
    rebuild(card);
    await settle();
    expect(card._tapLog).toBe(log);
  });
});

describe("taps on the card", () => {
  it("presses what is tappable while a finger is on it", async () => {
    const { card } = await mount({
      tabs: [
        { id: "a", name: "A", items: [{ type: "entity", entity: "sensor.a", at: [0.5, 0.5] }] },
      ],
    });
    const b = card.markers.entities[0]?.b;
    const idle = vi.spyOn(card, "_armIdle");
    b?.dispatchEvent(pointer("pointerdown", 3, 4));
    expect(b?.classList.contains("press")).toBe(true);
    expect(card._pdown).toMatchObject({ x: 3, y: 4 });
    expect(idle).toHaveBeenCalled();
    b?.dispatchEvent(pointer("pointerleave"));
    expect(b?.classList.contains("press")).toBe(false);
    card._stage.dispatchEvent(pointer("pointerdown"));
    expect(b?.classList.contains("press")).toBe(false);
    card._stage.dispatchEvent(pointer("pointerup"));
  });

  it("swallows the click a tap leaves behind, near and soon after it", async () => {
    const { card } = await mount({ tabs: ONE });
    const click = (x: number): boolean => {
      const e = new MouseEvent("click", {
        bubbles: true,
        composed: true,
        cancelable: true,
        clientX: x,
      });
      card._stage.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(click(0)).toBe(false);
    card._ghost = { t: Date.now(), x: 0, y: 0 };
    expect(click(100)).toBe(false);
    expect(click(10)).toBe(true);
    expect(card._ghost).toBeNull();
    card._ghost = { t: Date.now() - 1000, x: 0, y: 0 };
    expect(click(0)).toBe(false);
  });

  it("draws nothing after a finger lifts when nothing was held or Home Assistant is gone", async () => {
    const { card, host } = await mount({ tabs: ONE });
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const render = vi.spyOn(card, "_render");
    const warn = vi.spyOn(card.warnings, "render");
    const lift = (): void => {
      window.dispatchEvent(pointer("pointerup"));
      vi.advanceTimersByTime(60);
    };
    card._stage.dispatchEvent(pointer("pointerdown"));
    lift();
    card._stage.dispatchEvent(pointer("pointerdown"));
    host.hass = fakeHass({ "sensor.a": "1" });
    card._hass = undefined;
    lift();
    lift();
    expect(render).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("the position tool", () => {
  async function tool(config: Record<string, unknown> = { tabs: ONE }) {
    const m = await mount({ ...config, ui: { show_position: true } });
    const card = m.card;
    boxAt(card._card, 0, 0, 1000, 600);
    boxAt(card._world, 0, 0, 1000, 500);
    const q = <T extends Element>(sel: string, type: abstract new () => T): T => {
      const el = card._ui.querySelector(sel);
      if (!(el instanceof type)) throw new Error(sel);
      return el;
    };
    return {
      card,
      pick: q(".ppick", HTMLButtonElement),
      pv: q(".pv", HTMLInputElement),
      copy: q(".pcopy", HTMLButtonElement),
      pin: q(".pospin", HTMLElement),
    };
  }

  it("shows where a tap on the house is, and keeps the tap from the house, only while picking", async () => {
    const { card, pick, pv, copy, pin } = await tool();
    const tap = vi.fn();
    card._stage.addEventListener("pointerup", tap);
    card._stage.dispatchEvent(pointer("pointerup", 250, 100));
    expect(tap).toHaveBeenCalledTimes(1);
    pick.click();
    expect(pick.getAttribute("aria-pressed")).toBe("true");
    expect(pick.textContent).toBe("Picking - tap the house");
    card._stage.dispatchEvent(pointer("pointerdown", 250, 100));
    card._stage.dispatchEvent(pointer("pointerup", 250, 100));
    expect(tap).toHaveBeenCalledTimes(1);
    expect(pv.value).toBe("at: [0.25, 0.2]");
    expect(copy.disabled).toBe(false);
    expect(pin.hidden).toBe(false);
    expect(pin.style.left).toBe("250px");
    expect(pin.style.top).toBe("100px");
    card._ui.dispatchEvent(pointer("pointerup", 1, 1));
    expect(pv.value).toBe("at: [0.25, 0.2]");
    pick.click();
    expect(pick.textContent).toBe("Pick a position");
    expect(pin.hidden).toBe(true);
  });

  it("gives a marker's own place, by its entity, its name or its type", async () => {
    const { card, pick, pv } = await tool({
      tabs: [
        {
          id: "a",
          name: "A",
          items: [
            { type: "entity", entity: "sensor.a", at: [0.1, 0.2], room_at: [0.3, 0.4] },
            { type: "cover_room", id: "living", name: "Living", at: [0.5, 0.5] },
          ],
        },
      ],
    });
    pick.click();
    const ent = card.markers.entities[0]?.b;
    ent?.dispatchEvent(pointer("pointerup", 10, 10));
    expect(pv.value).toBe("sensor.a: at: [0.1, 0.2], room_at: [0.3, 0.4]");
    const named = document.createElement("i") as HTMLElement & MarkerEl;
    named._hv = { type: "cover_room", id: "x", name: "Living" } as unknown as Item;
    card._stage.append(named);
    named.dispatchEvent(pointer("pointerup", 10, 10));
    expect(pv.value).toBe("Living: at: [NaN, NaN]");
    const typed = document.createElement("i") as HTMLElement & MarkerEl;
    typed._hv = { type: "ev", at: [0.5, 0.5] } as unknown as Item;
    card._stage.append(typed);
    typed.dispatchEvent(pointer("pointerup", 10, 10));
    expect(pv.value).toBe("ev: at: [0.5, 0.5]");
  });

  it("gives a place in an open room's picture and on the plan", async () => {
    const { card } = await mountRooms();
    withUi(card, { show_position: true });
    card._posTool();
    boxAt(card._card, 0, 0, 1000, 600);
    boxAt(card._world, 0, 0, 1000, 500);
    card.rooms.current = kitchenOf(card);
    const pick = card._ui.querySelector<HTMLButtonElement>(".ppick");
    pick?.click();
    card._stage.dispatchEvent(pointer("pointerup", 500, 250));
    expect(card._ui.querySelector<HTMLInputElement>(".pv")?.value).toMatch(
      /^at: \[[\d.]+, [\d.]+\], room_at: \[0\.5, 0\.5\]$/,
    );
  });

  it("gives a plain place in an open room without its own picture", async () => {
    const { card } = await mountRooms();
    card._posTool();
    boxAt(card._card, 0, 0, 1000, 600);
    boxAt(card._world, 0, 0, 1000, 500);
    const hall = card.rooms.list?.find((r) => r.id === "hall");
    card.rooms.current = hall ?? null;
    card._ui.querySelector<HTMLButtonElement>(".ppick")?.click();
    card._stage.dispatchEvent(pointer("pointerup", 500, 250));
    expect(card._ui.querySelector<HTMLInputElement>(".pv")?.value).toBe("at: [0.5, 0.5]");
  });

  it("copies the place, or selects it to copy by hand when there is no clipboard", async () => {
    const { card, pv, copy } = await tool();
    pv.value = "at: [1, 2]";
    copy.disabled = false;
    const ok = vi.spyOn(press, "answer").mockImplementation(() => undefined);
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    {
      copy.click();
      await settle();
      expect(writeText).toHaveBeenCalledWith("at: [1, 2]");
      expect(ok).toHaveBeenCalledWith(card, copy);
      const select = vi.spyOn(pv, "select");
      writeText.mockRejectedValue(new Error("http"));
      copy.click();
      await settle();
      expect(select).toHaveBeenCalled();
    }
  });

  it("is left without its controls when its markup lacks them", async () => {
    const { card } = await mount({ tabs: ONE });
    const none = vi.spyOn(Element.prototype, "querySelector").mockReturnValue(null);
    card._posTool();
    none.mockRestore();
    expect(card._ui.querySelector(".postool")).not.toBeNull();
  });
});

describe("the card's height", () => {
  it("fits the screen only once built, when fit and no height is asked", async () => {
    const fit = vi.spyOn(ScreenFit.prototype, "fit").mockImplementation(() => undefined);
    const card = new HouseView();
    card._fitHeight();
    const m = await mount({ tabs: ONE });
    fit.mockClear();
    m.card._fitHeight();
    m.card._fitHeight();
    expect(fit).toHaveBeenCalledTimes(2);
    expect(m.card._sf).toBeInstanceOf(ScreenFit);
    withUi(m.card, { fit: false });
    m.card._fitHeight();
    withUi(m.card, { fit: true, height: "300px" });
    m.card._fitHeight();
    expect(fit).toHaveBeenCalledTimes(2);
    expect(card._sf).toBeUndefined();
  });
});

describe("places on the card", () => {
  it("places a part in a corner, or centred along an edge", () => {
    const card = new HouseView();
    const el = document.createElement("div");
    card._place(el, "bottom-right");
    expect([el.style.bottom, el.style.right, el.style.left]).toEqual(["12px", "12px", ""]);
    card._place(el, "top");
    expect([el.style.top, el.style.left, el.style.translate, el.style.bottom]).toEqual([
      "12px",
      "50%",
      "-50% 0",
      "",
    ]);
  });

  it("places a marker where the phone wants it on a small screen", () => {
    const card = new HouseView();
    const el = document.createElement("div") as HTMLElement & MarkerEl;
    card._at(el, [0.1, 0.2]);
    expect(el._hvAt).toBeUndefined();
    expect(el.style.left).toBe("10%");
    card._compact = true;
    card._at(el, [0.1, 0.2], [0.3, 0.4]);
    expect(el._hvAt).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
    expect(el.style.top).toBe("40%");
  });
});

describe("the tab bar", () => {
  const TWO = [
    { id: "a", name: "Alpha", icon: "mdi:a" },
    { id: "b", name: "Beta" },
  ].map((t) => ({ ...t, items: [] }));

  it("shows the tabs' names without Home Assistant's icons, and marks the home tab", async () => {
    const { card } = await mount({ tabs: TWO, ui: { idle: { tab: "b" } } });
    const [a, b] = tabButtons(card);
    expect(a?.querySelector("ha-icon")).toBeNull();
    expect(a?.textContent).toBe("Alpha");
    expect(b?.classList.contains("home")).toBe(true);
    expect(a?.classList.contains("home")).toBe(false);
    expect(card._modes.classList.contains("txt")).toBe(false);
    expect(card._modes.hidden).toBe(false);
  });

  it("hides a bar of one tab, and writes the names when asked", async () => {
    const { card } = await mount({ tabs: ONE, ui: { tabs: { display: "text" } } });
    expect(card._modes.hidden).toBe(true);
    expect(card._modes.classList.contains("txt")).toBe(true);
  });

  it("picks a tab on a tap, kept from the click that follows, and on the keyboard", async () => {
    const { card } = await mount({ tabs: TWO });
    const pick = vi.spyOn(card, "_pickMode");
    const b = tabButtons(card)[1];
    const up = pointer("pointerup", 5, 6);
    b?.dispatchEvent(up);
    expect(up.defaultPrevented).toBe(true);
    expect(card._ghost).toMatchObject({ x: 5, y: 6 });
    expect(pick).toHaveBeenCalledWith("b");
    pick.mockClear();
    card._ghost = null;
    b?.click();
    expect(pick).toHaveBeenCalledWith("b");
  });

  it("folds the bar when its tab is picked again, and on a small screen after a pick", async () => {
    const { card } = await mount({ tabs: TWO });
    card._pickMode("a");
    expect(card._modes.classList.contains("collapsed")).toBe(true);
    card._pickMode("b");
    expect(card._mode).toBe("b");
    card._modes.classList.remove("collapsed");
    card._compact = true;
    card._pickMode("a");
    expect(card._modes.classList.contains("collapsed")).toBe(true);
    card._modes.classList.remove("collapsed");
    withUi(card, { tabs: { ...card._config.ui.tabs, collapse: "open" } });
    card._pickMode("b");
    expect(card._modes.classList.contains("collapsed")).toBe(false);
  });

  it("leads back to the plan from a room by its own tab, or to another tab", async () => {
    const { card } = await mountRooms();
    const leave = vi.spyOn(card.rooms, "leave").mockImplementation(() => undefined);
    const close = vi.spyOn(card.rooms, "close").mockImplementation(() => {
      card.rooms.current = null;
    });
    card.rooms.current = kitchenOf(card);
    card._pickMode("lights");
    expect(leave).toHaveBeenCalled();
    card._pickMode("other");
    expect(close).toHaveBeenCalled();
    expect(card._mode).toBe("other");
  });
});

describe("options the card does not know", () => {
  it("are named in the console and behind a note that lists them", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await mount({ tabs: ONE, tabz: 1, ui: { idel: {} } });
    expect(warn).toHaveBeenCalledWith(
      "house-view-card: options not known\ntabz is not an option; did you mean tabs?\nui: idel is not an option; did you mean idle?",
    );
    const note = card._ui.querySelector<HTMLButtonElement>(".cfgnote");
    expect(note?.textContent).toBe("2 options not known");
    note?.click();
    expect(card.shadowRoot?.querySelector(".sheet h3")?.textContent).toContain("Options not known");
    expect(
      [...(card.shadowRoot?.querySelectorAll(".cfgissues li") ?? [])].map((l) => l.textContent),
    ).toEqual([
      "tabz is not an option; did you mean tabs?",
      "ui: idel is not an option; did you mean idle?",
    ]);
  });

  it("are looked for in the house pack's manifest too, named by its address", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await mount({ tabs: ONE }, {}, { ...MANIFEST, version: 3, lihgts: [] });
    card._ui.querySelector<HTMLButtonElement>(".cfgnote")?.click();
    expect(
      [...(card.shadowRoot?.querySelectorAll(".cfgissues li") ?? [])].map((l) => l.textContent),
    ).toEqual([
      "/local/m.json: version is now called revision",
      "/local/m.json: lihgts is not an option; did you mean lights?",
    ]);
  });

  it("make one note for one, and none when every option is known", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const one = await mount({ tabs: ONE, tabz: 1 });
    expect(one.card._ui.querySelector(".cfgnote")?.textContent).toBe("1 option not known");
    const none = await mount({ tabs: ONE });
    expect(none.card._ui.querySelector(".cfgnote")).toBeNull();
  });
});

describe("laying the house out", () => {
  it("puts a room's curtains without an at beside its curtains' compact_at on a phone", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "a",
          name: "A",
          items: [
            {
              type: "cover",
              entity: "cover.c",
              cover_room: "den",
              at: [0.1, 0.2],
              compact_at: [0.5, 0.6],
            },
            { type: "cover", entity: "cover.d", cover_room: "den", at: [0.3, 0.4] },
            { type: "cover_room", id: "den", name: "Den" },
          ],
        },
      ],
    });
    const chip = card._world.querySelector<HTMLElement>(".croom");
    expect(chip?.style.left).toBe(`${String((0.2 + 0.035) * 100)}%`);
    boxAt(card._card, 0, 0, 500, 800);
    card._layout();
    expect(chip?.style.left).toBe(`${String((0.4 + 0.035) * 100)}%`);
    expect(chip?.style.top).toBe("50%");
  });

  it("puts a motion sensor, a curtain, a room's curtains and a camera at their compact_at on a phone", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "a",
          name: "A",
          items: [
            {
              type: "motion",
              at: [0.1, 0.1],
              compact_at: [0.6, 0.6],
              sensors: [{ entity: "binary_sensor.m" }],
            },
            { type: "cover", entity: "cover.c", at: [0.1, 0.2], compact_at: [0.6, 0.7] },
            { type: "cover_room", id: "den", name: "Den", at: [0.1, 0.3], compact_at: [0.6, 0.8] },
            { type: "camera", entity: "camera.c", at: [0.1, 0.4], compact_at: [0.6, 0.9] },
          ],
        },
      ],
    });
    const lefts = (): string[] =>
      [".mot", ".cov", ".croom", ".cam"].map(
        (s) => card._world.querySelector<HTMLElement>(s)?.style.left ?? "",
      );
    expect(lefts()).toEqual(["10%", "10%", "10%", "10%"]);
    boxAt(card._card, 0, 0, 500, 800);
    card._layout();
    expect(lefts()).toEqual(["60%", "60%", "60%", "60%"]);
  });

  it("makes the card compact on a small screen, folding the bar by its option or the user's", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "a",
          name: "A",
          items: [{ type: "entity", entity: "sensor.a", at: [0.1, 0.1], compact_at: [0.2, 0.2] }],
        },
      ],
    });
    const b = card.markers.entities[0]?.b;
    boxAt(card._card, 0, 0, 500, 800);
    card._layout();
    expect(card._card.classList.contains("compact")).toBe(true);
    expect(card._card.classList.contains("narrow")).toBe(true);
    expect(card._modes.classList.contains("collapsed")).toBe(true);
    expect(b?.style.left).toBe("20%");
    vi.spyOn(card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1400, 900));
    card._pickMode("a");
    card._pickMode("a");
    card._layout();
    expect(card._card.classList.contains("compact")).toBe(false);
    expect(card._modes.classList.contains("collapsed")).toBe(true);
    expect(b?.style.left).toBe("10%");
    expect(card._stage.style.getPropertyValue("--k")).toBe("0.550");
    const other = (await mount({ tabs: ONE })).card;
    withUi(other, { tabs: { ...other._config.ui.tabs, collapse: "closed" } });
    other._compact = false;
    other._layout();
    expect(other._modes.classList.contains("collapsed")).toBe(true);
    withUi(other, { tabs: { ...other._config.ui.tabs, collapse: "open" } });
    other._compact = false;
    other._layout();
    expect(other._modes.classList.contains("collapsed")).toBe(false);
  });

  it("leaves a marker placed on the plan of a room where it is", async () => {
    const { card } = await mount({ tabs: ONE });
    const el = document.createElement("i") as HTMLElement & MarkerEl;
    el._hvAt = [
      [0.1, 0.1],
      [0.2, 0.2],
    ];
    el._plan = ["10%", "10%"];
    card._world.append(el);
    const at = vi.spyOn(card, "_at");
    boxAt(card._card, 0, 0, 500, 800);
    card._layout();
    expect(at).not.toHaveBeenCalled();
  });

  it("moves the house aside for an action panel, and back once it closes", async () => {
    const { card } = await mount({ tabs: ONE });
    boxAt(card._card, 0, 0, 1400, 900);
    const crop = vi.spyOn(cropModel, "cropWindow");
    card._uiPad = { left: 100, bottom: 50 };
    card._layout();
    expect(card._card.classList.contains("padded")).toBe(true);
    expect(card._card.style.padding).toBe("0px 0px 50px 100px");
    expect(croppedTo(crop)).toEqual([1300, 850]);
    card._uiPad = null;
    card._layout();
    expect(card._card.classList.contains("padded")).toBe(false);
    expect(card._card.style.padding).toBe("");
    expect(croppedTo(crop)).toEqual([1400, 900]);
  });

  it("centres an open control panel on the house in the next frame, but not the heating history", async () => {
    const { card } = await mount({ tabs: ONE });
    boxAt(card._card, 0, 0, 1400, 900);
    const pan = vi.spyOn(card.controls, "pan").mockImplementation(() => undefined);
    card.controls.panel = { heat: false } as unknown as NonNullable<HouseView["controls"]["panel"]>;
    card._layout();
    runFrames();
    expect(pan).toHaveBeenCalledTimes(1);
    card.controls.panel = { heat: true } as unknown as NonNullable<HouseView["controls"]["panel"]>;
    card._layout();
    runFrames();
    expect(pan).toHaveBeenCalledTimes(1);
    card.controls.panel = null;
  });

  it("gives an open room's panel the side on a wide screen and the bottom on a tall one", async () => {
    const { card } = await mountRooms();
    const flip = vi.spyOn(card, "_labFlip");
    const crop = vi.spyOn(cropModel, "cropWindow");
    card.rooms.current = kitchenOf(card);
    card.rooms.panel.el = document.createElement("div");
    boxAt(card._card, 0, 0, 1000, 600);
    card._layout();
    expect(card._card.style.padding).toBe("0px 360px 0px 0px");
    expect(card._card.style.getPropertyValue("--rpw")).toBe("360px");
    expect(card._card.style.getPropertyValue("--rph")).toBe("100%");
    expect(card._card.classList.contains("rbottom")).toBe(false);
    expect(croppedTo(crop)).toEqual([640, 600]);
    runFrames();
    expect(flip).toHaveBeenCalled();
    vi.spyOn(card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 800));
    card._safeTop = 0;
    card._layout();
    expect(card._card.classList.contains("rbottom")).toBe(true);
    expect(card._card.style.padding).toBe("0px 0px 336px");
    expect(card._card.style.getPropertyValue("--rpw")).toBe("100%");
    expect(card._card.style.getPropertyValue("--rph")).toBe("336px");
    expect(croppedTo(crop)).toEqual([400, 464]);
    card.rooms.panel.el = null;
    card._layout();
    expect(card._card.style.padding).toBe("0px");
    card.rooms.current = null;
  });

  it("keeps a room's safe distance and marker size while it stays open at one size", async () => {
    const { card } = await mountRooms();
    const k = (): number => Number(card._stage.style.getPropertyValue("--k"));
    card.rooms.current = kitchenOf(card);
    boxAt(card._card, 0, 0, 1000, 600);
    Object.defineProperty(card._stage, "offsetWidth", { value: 1400, configurable: true });
    Object.defineProperty(card._stage, "offsetHeight", { value: 1400, configurable: true });
    card._layout();
    expect(card._safeKey).toBe("1000x600:kitchen");
    expect(k()).toBe(1.5);
    card._safeTop = 30;
    Object.defineProperty(card._stage, "offsetWidth", { value: 700, configurable: true });
    card._layout();
    expect(card._safeTop).toBe(30);
    expect(k()).toBe(1.5);
    expect(card._card.style.padding).toBe("30px 0px 0px");
    vi.spyOn(card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1001, 600));
    card._layout();
    expect(card._safeTop).toBe(0);
    expect(k()).toBeCloseTo(Math.max(1.15, Math.sqrt(700 * 1400) / 700));
    card.rooms.current = null;
  });

  it("sizes the markers of a room by an assumed size until one is known", async () => {
    const { card } = await mountRooms();
    card.rooms.current = kitchenOf(card);
    boxAt(card._card, 0, 0, 500, 800);
    card._layout();
    expect(card._stage.style.getPropertyValue("--k")).toBe("0.800");
    card.rooms.current = null;
  });
});

describe("markers in an open room", () => {
  /** The made-up house with the kitchen open, two markers in it and the bars measured. */
  async function room() {
    const { card } = await mountRooms();
    card.rooms.current = kitchenOf(card);
    card._compact = true;
    const marker = (left: number, top: number, cls = ""): HTMLElement => {
      const e = document.createElement("i");
      e.className = `it vis ${cls}`;
      card._world.append(e);
      boxAt(e, left, top, 20, 20);
      return e;
    };
    boxAt(card._modes, 0, 0, 100, 40);
    boxAt(card._warn, 800, 0, 200, 0);
    return { card, marker };
  }

  it("moves markers that sit on each other apart on a small screen", async () => {
    const { card, marker } = await room();
    const a = marker(300, 300);
    const b = marker(305, 300);
    marker(600, 300, "tmp");
    const flat = marker(310, 300);
    vi.spyOn(flat, "getBoundingClientRect").mockReturnValue(new DOMRect(310, 300, 2, 2));
    a.style.translate = "1px 1px";
    card._layout();
    runFrames();
    expect(a.style.translate).not.toBe("");
    expect(b.style.translate).not.toBe("");
    expect(flat.style.translate).toBe("");
    boxAt(card._card, 0, 0, 1400, 900);
    card._layout();
    runFrames();
    expect(a.style.translate).toBe("");
    card.rooms.current = null;
  });

  it("moves the room down until no marker is under the bar, then spreads them", async () => {
    const { card, marker } = await room();
    marker(10, 10);
    marker(0, 0, "flat");
    const flat = card._world.querySelector<HTMLElement>(".flat");
    if (flat) vi.spyOn(flat, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    const layout = vi.spyOn(card, "_layout");
    const flip = vi.spyOn(card, "_labFlip");
    card._layout();
    oneFrame();
    expect(card._safeTop).toBe(42);
    expect(layout).toHaveBeenCalledTimes(2);
    expect(flip).not.toHaveBeenCalled();
    for (const e of card._world.querySelectorAll(".it.vis")) e.remove();
    oneFrame();
    expect(flip).toHaveBeenCalled();
    card.rooms.current = null;
  });

  it("keeps clear of the room's button only while the panel is at the side", async () => {
    const { card, marker } = await room();
    card.rooms.panel.opener = document.createElement("button");
    boxAt(card.rooms.panel.opener, 500, 500, 40, 40);
    marker(510, 510);
    boxAt(card._card, 0, 0, 400, 800);
    card._layout();
    oneFrame();
    expect(card._card.classList.contains("rbottom")).toBe(true);
    expect(card._safeTop).toBe(0);
    vi.spyOn(card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1400, 900));
    card._layout();
    oneFrame();
    expect(card._card.classList.contains("rbottom")).toBe(false);
    expect(card._safeTop).toBe(42);
    card.rooms.panel.opener = null;
    card.rooms.current = null;
  });

  it("measures again once the room has grown into place", async () => {
    const { card } = await room();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const flip = vi.spyOn(card, "_labFlip");
    card._stage.style.transform = "scale(.5)";
    card._layout();
    oneFrame();
    expect(flip).not.toHaveBeenCalled();
    card._stage.style.transform = "";
    vi.advanceTimersByTime(120);
    expect(flip).toHaveBeenCalledTimes(1);
    card.rooms.current = null;
  });

  it("stops moving the room down past a limit, and outside a room", async () => {
    const { card } = await room();
    const flip = vi.spyOn(card, "_labFlip");
    card._layout();
    card._safeTop = 241;
    oneFrame();
    card._safeTop = 0;
    card._layout();
    card.rooms.current = null;
    oneFrame();
    expect(flip).not.toHaveBeenCalled();
  });

  it("turns a label down that would be cut off at the top, and up again once it fits", async () => {
    const { card } = await room();
    boxAt(card._stage, 0, 100, 1000, 500);
    const host = document.createElement("i");
    host.className = "it vis";
    const lab = document.createElement("span");
    lab.className = "evlab up";
    host.append(lab);
    card._world.append(host);
    boxAt(lab, 0, 50, 10, 10);
    card._labFlip();
    expect(lab.className).toBe("evlab was-up");
    vi.spyOn(lab, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 150, 10, 10));
    card._labFlip();
    expect(lab.className).toBe("evlab up");
    vi.spyOn(lab, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 50, 10, 0));
    card._labFlip();
    expect(lab.className).toBe("evlab up");
    card._stage.style.transform = "scale(.5)";
    vi.spyOn(lab, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 50, 10, 10));
    card._labFlip();
    expect(lab.className).toBe("evlab up");
    card.rooms.current = null;
    card._stage.style.transform = "";
    card._labFlip();
    expect(lab.className).toBe("evlab up");
  });
});

describe("the part of the picture shown", () => {
  it("shows what the camera tiles, the phone's places and the warnings need", async () => {
    const { card } = await mount({
      tabs: [
        {
          id: "a",
          name: "A",
          items: [
            { type: "camera", entity: "camera.a", tile: { at: [0.5, 0.5], width: 20 } },
            { type: "camera", entity: "camera.b", at: [0.3, 0.3] },
            { type: "entity", entity: "sensor.a", at: [0.4, 0.4], compact_at: [0.9, 0.9] },
          ],
        },
      ],
      warnings: [{ entity: "sensor.w", at: [0.2, 0.2] }],
      background: { manifest: "/local/m.json", crop: { margin: 0 } },
    });
    vi.spyOn(card.cameras, "start").mockImplementation(() => undefined);
    const crop = card._crop;
    expect(crop?.min[0]).toBeCloseTo(0.2);
    expect(crop?.min[2]).toBeCloseTo(0.6);
    card._compact = true;
    card._setupCrop();
    expect(card._crop?.min[2]).toBeCloseTo(0.9);
  });

  it("counts a camera with no place of its own as nowhere", async () => {
    const { card } = await mount({ tabs: ONE });
    withConfig(card, {
      tabs: [
        { id: "a", name: "A", items: [{ type: "camera", entity: "camera.a" } as unknown as Item] },
      ],
    });
    card._setupCrop();
    expect(card._crop).toBeDefined();
  });

  it("moves the picture only when the part shown changes, adaptive unless asked not to be", async () => {
    const { card } = await mount({
      tabs: [
        { id: "a", name: "A", items: [{ type: "entity", entity: "sensor.a", at: [0.5, 0.5] }] },
      ],
      background: { manifest: "/local/m.json", crop: { adaptive: false } },
    });
    const left = card._world.style.left;
    card._world.style.left = "1%";
    card._layout();
    expect(card._world.style.left).toBe("1%");
    card._view = { width: 2000, height: 600 };
    card._cropKey = undefined;
    boxAt(card._card, 0, 0, 500, 500);
    card._layout();
    expect(card._world.style.left).toBe(left);
    expect(card._stage.style.getPropertyValue("--aw")).toBe("2000");
    card._crop = undefined;
    card._world.style.left = "2%";
    vi.spyOn(card._card, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 10, 10));
    card._layout();
    expect(card._world.style.left).toBe("2%");
  });
});

describe("tabs and idle", () => {
  const CAMS = {
    tabs: [
      { id: "home", name: "Home", items: [{ type: "warning_pins" }] },
      { id: "cams", name: "Cams", items: [{ type: "camera", entity: "camera.a", at: [0.5, 0.5] }] },
      {
        id: "motion",
        name: "Motion",
        items: [{ type: "motion", at: [0.5, 0.5], sensors: [{ entity: "binary_sensor.m" }] }],
      },
    ],
  };

  it("starts the cameras on their tab and stops them on leaving it", async () => {
    const start = vi.spyOn(Cameras.prototype, "start").mockImplementation(() => undefined);
    const stop = vi.spyOn(Cameras.prototype, "stop").mockImplementation(() => undefined);
    const { card } = await mount(CAMS);
    const pin = document.createElement("i");
    vi.spyOn(card.warnings, "pins", "get").mockReturnValue([pin]);
    card._setMode("home");
    expect(pin.classList.contains("vis")).toBe(true);
    card._setMode("cams");
    expect(start).toHaveBeenCalledTimes(1);
    expect(pin.classList.contains("vis")).toBe(false);
    expect(card._card.dataset.mode).toBe("cams");
    expect(card._stage.dataset.tab).toBe("cams");
    expect(tabButtons(card)[1]?.getAttribute("aria-pressed")).toBe("true");
    card._setMode("cams");
    expect(start).toHaveBeenCalledTimes(1);
    const motion = vi.spyOn(card.markers, "drawMotion");
    card._setMode("motion");
    expect(stop).toHaveBeenCalled();
    expect(motion).toHaveBeenCalled();
    stop.mockClear();
    card._setMode("home");
    expect(stop).not.toHaveBeenCalled();
  });

  it("closes an open room when a tab is picked", async () => {
    const { card } = await mountRooms();
    const close = vi.spyOn(card.rooms, "close").mockImplementation(() => undefined);
    const vis = vi.spyOn(card.rooms, "showMarkers");
    card.rooms.current = kitchenOf(card);
    card._setMode("other");
    expect(close).toHaveBeenCalled();
    expect(vis).not.toHaveBeenCalled();
    card.rooms.current = null;
  });

  it("goes back to the home tab once idle, later while a camera is full screen", async () => {
    vi.spyOn(Cameras.prototype, "start").mockImplementation(() => undefined);
    const { card } = await mount({ ...CAMS, ui: { idle: { seconds: 10, camera_seconds: 20 } } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    card._setMode("motion");
    vi.advanceTimersByTime(10000);
    expect(card._mode).toBe("home");
    card._setMode("cams");
    card.cameras.full = document.createElement("div");
    card._armIdle();
    vi.advanceTimersByTime(10000);
    expect(card._mode).toBe("cams");
    vi.advanceTimersByTime(10000);
    expect(card._mode).toBe("home");
    card.cameras.full = null;
  });

  it("stays put when idle on the home tab, with no idle time, or with no tab", async () => {
    const { card } = await mount({ ...CAMS, ui: { idle: { seconds: 0, tab: "motion" } } });
    const set = vi.spyOn(globalThis, "setTimeout");
    card._mode = "home";
    card._armIdle();
    withUi(card, { idle: { ...card._config.ui.idle, seconds: 5 } });
    card._mode = "motion";
    card._armIdle();
    withConfig(card, { tabs: [] });
    withUi(card, { idle: { seconds: 5, camera_seconds: 5 } });
    card._mode = "x";
    card._armIdle();
    expect(set).not.toHaveBeenCalled();
  });

  it("goes back to the home tab once idle in a room on it", async () => {
    const { card } = await mountRooms();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const mode = vi.spyOn(card, "_setMode").mockImplementation(() => undefined);
    card.rooms.current = kitchenOf(card);
    card._armIdle();
    vi.advanceTimersByTime(300000);
    expect(mode).toHaveBeenCalledWith("lights");
    card.rooms.current = null;
  });
});

describe("a card loaded without Home Assistant", () => {
  it("draws nothing it has no state for", async () => {
    const { card } = await mount({ tabs: ONE });
    card._hass = undefined;
    expect(() => {
      rebuild(card);
    }).not.toThrow();
    card.hass = fakeHass();
  });
});

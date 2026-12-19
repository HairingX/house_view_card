import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { find, findAll, hold, moreInfos, tabOf, tap } from "../fixtures/markers.ts";
import { HouseView } from "../../src/ui/card.ts";
import type { Hass } from "../../src/core/hass.ts";
import type { MarkerEl } from "../../src/ui/types.ts";

const DOOR = { type: "camera", entity: "camera.door", at: [0.5, 0.5] };
const STATES: Record<string, StateSpec> = {
  "camera.door": ["idle", { entity_picture: "/api/camera_proxy/camera.door?token=a" }],
  "camera.yard": ["idle", { entity_picture: "/local/yard.jpg" }],
  "camera.off": "unavailable",
};

/** Pictures that load with this size, or fail when it is null. */
function pictures(size: [number, number] | null): string[] {
  const asked: string[] = [];
  class FakeImage {
    naturalWidth = size?.[0] ?? 0;
    naturalHeight = size?.[1] ?? 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(v: string) {
      asked.push(v);
      queueMicrotask(() => {
        if (size) this.onload?.();
        else this.onerror?.();
      });
    }
  }
  vi.stubGlobal("Image", FakeImage);
  return asked;
}

/** Home Assistant's card helpers, making a plain element for every card asked for. */
function helpers(): { configs: unknown[]; els: (HTMLElement & { hass?: Hass })[] } {
  const configs: unknown[] = [];
  const els: (HTMLElement & { hass?: Hass })[] = [];
  vi.stubGlobal("loadCardHelpers", () =>
    Promise.resolve({
      createCardElement: (config: unknown) => {
        configs.push(config);
        const el: HTMLElement & { hass?: Hass } = document.createElement("div");
        els.push(el);
        return el;
      },
    }),
  );
  return { configs, els };
}

/** A tile's format as width over height; the browser writes it as "w / h". */
function ratio(el: HTMLElement | undefined): number {
  const [w, h = "1"] = (el?.style.aspectRatio ?? "").split("/");
  return Number(w) / Number(h);
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("a camera's tile", () => {
  it("is drawn where the YAML says, in its format and with its name", async () => {
    pictures(null);
    const m = await mount(
      tabOf([
        { ...DOOR, name: "Front door", tile: { width: 30, aspect: "4:3" } },
        {
          type: "camera",
          entity: "camera.yard",
          at: [0.1, 0.1],
          tile: { at: [0.2, 0.3] },
          show_name: false,
        },
      ]),
      STATES,
    );
    const [door, yard] = findAll(m.card, ".cam");
    expect(door?.style.left).toBe("50%");
    expect(door?.style.width).toBe("30%");
    expect(ratio(door)).toBeCloseTo(4 / 3);
    expect(door?.querySelector(".n")?.textContent).toBe("Front door");
    expect(yard?.style.left).toBe("20%");
    expect(yard?.style.width).toBe("");
    expect(ratio(yard)).toBeCloseTo(16 / 9);
    expect(yard?.querySelector(".n")).toBeNull();
    expect(find(m.card, ".camdot").style.left).toBe("10%");
    expect(find(m.card, "svg.camlines line").getAttribute("x2")).toBe("0.2");
  });

  it("is named by its entity without a name", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR]), STATES);
    expect(find(m.card, ".cam .n").textContent).toBe("camera.door");
  });

  it("is not drawn without a place", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR]), STATES);
    const c = m.card.cameras.tiles[0]?.c;
    if (!c) throw new Error("no camera");
    const own = vi.fn();
    const unplaced = { ...c, tile: {} };
    Reflect.deleteProperty(unplaced, "at");
    m.card.cameras.build(unplaced, <E extends Element>(el: E) => {
      own(el);
      return el as E & MarkerEl;
    });
    expect(own).not.toHaveBeenCalled();
    expect(m.card.cameras.tiles).toHaveLength(1);
  });

  it("shows a snapshot, fetched again every two seconds, outside Home Assistant", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR, { ...DOOR, entity: "camera.yard" }]), STATES);
    vi.useFakeTimers({ now: 1000 });
    m.card.cameras.start();
    const [door, yard] = findAll(m.card, ".cam .v img");
    expect(door?.getAttribute("src")).toBe("/api/camera_proxy/camera.door?token=a&t=1000");
    expect(yard?.getAttribute("src")).toBe("/local/yard.jpg?t=1000");
    vi.advanceTimersByTime(2000);
    expect(door?.getAttribute("src")).toBe("/api/camera_proxy/camera.door?token=a&t=3000");
    m.card.cameras.stop();
    vi.advanceTimersByTime(2000);
    expect(door?.getAttribute("src")).toBe("/api/camera_proxy/camera.door?token=a&t=3000");
    expect(findAll(m.card, ".cam .v img")).toHaveLength(0);
  });

  it("shows no snapshot of a camera without a picture", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR]), { "camera.door": "idle" });
    m.card.cameras.start();
    expect(find(m.card, ".cam .v img").getAttribute("src")).toBeNull();
  });

  it("shows Home Assistant's own live picture inside Home Assistant", async () => {
    pictures(null);
    const h = helpers();
    const m = await mount(tabOf([{ ...DOOR, tile: { aspect: "4:3" } }]), STATES);
    m.card.cameras.start();
    await settle();
    expect(h.configs).toContainEqual({
      type: "picture-entity",
      entity: "camera.door",
      camera_view: "live",
      aspect_ratio: "1333:1000",
      show_name: false,
      show_state: false,
      tap_action: { action: "none" },
      hold_action: { action: "none" },
    });
    expect(h.els.at(-1)?.hass).toBe(m.card._hass);
    expect(m.card.cameras.views).toContain(h.els.at(-1));
    const v = find(m.card, ".cam .v");
    m.card._hass = undefined;
    await m.card.cameras.view("camera.door", v, null);
    expect(h.configs.at(-1)).not.toHaveProperty("aspect_ratio");
    expect(h.els.at(-1)?.hass).toBeUndefined();
  });

  it("shows nothing of a camera that is down, and starts it when it is back", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR]), { ...STATES, "camera.door": "unavailable" });
    m.card.cameras.start();
    const t = find(m.card, ".cam");
    expect(t.dataset.down).toBe("true");
    expect(t.querySelector(".v img")).toBeNull();
    m.set({ "camera.door": STATES["camera.door"] ?? "" });
    m.card.cameras.render();
    expect(t.classList.contains("unavailable")).toBe(false);
    expect(t.querySelector(".v img")).not.toBeNull();
    m.card.cameras.render();
    expect(t.dataset.down).toBe("false");
    m.set({ "camera.door": "unknown" });
    m.card.cameras.render();
    expect(t.classList.contains("unavailable")).toBe(true);
    expect(t.querySelector(".v")?.textContent).toBe("");
  });

  it("is left alone on another tab", async () => {
    pictures(null);
    const m = await mount(
      {
        tabs: [
          { id: "home", name: "Home", items: [] },
          { id: "cams", name: "Cams", items: [DOOR] },
        ],
      },
      STATES,
    );
    m.card.cameras.start();
    m.card.cameras.render();
    const t = find(m.card, ".cam");
    expect(t.dataset.down).toBeUndefined();
    expect(t.querySelector(".v img")).toBeNull();
  });
});

describe("a camera tapped", () => {
  it("shows its picture large, closed by a tap on it", async () => {
    pictures(null);
    const m = await mount(tabOf([{ ...DOOR, name: "Front door" }]), STATES);
    tap(find(m.card, ".cam"));
    const full = find(m.card, ".camfull");
    expect(full.querySelector(".n")?.textContent).toBe("Front door");
    expect(full.querySelector(".v img")).not.toBeNull();
    expect(m.card._card.classList.contains("dim-cam")).toBe(true);
    expect(m.card._stage.classList.contains("camopen")).toBe(true);
    tap(find(m.card, ".cam"));
    expect(findAll(m.card, ".camfull")).toHaveLength(1);
    full.click();
    expect(findAll(m.card, ".camfull")).toHaveLength(0);
    expect(m.card._card.classList.contains("dim-cam")).toBe(false);
    expect(m.card._stage.classList.contains("camopen")).toBe(false);
  });

  it("does nothing while the camera is down, and a hold opens its dialog", async () => {
    pictures(null);
    const m = await mount(tabOf([{ ...DOOR, entity: "camera.off" }]), STATES);
    const ids = moreInfos(m.card);
    tap(find(m.card, ".cam"));
    expect(findAll(m.card, ".camfull")).toHaveLength(0);
    vi.useFakeTimers();
    hold(find(m.card, ".cam"));
    expect(ids).toEqual(["camera.off"]);
  });

  it("fills the card as far as the picture's format allows", async () => {
    pictures(null);
    const m = await mount(tabOf([{ ...DOOR, tile: { aspect: 2 } }]), STATES);
    vi.spyOn(m.card._ui, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 500));
    tap(find(m.card, ".cam"));
    const full = find(m.card, ".camfull");
    // as high as 92% of the card allows: 460 high, 920 wide
    expect(full.style.width).toBe("920px");
    expect(full.style.height).toBe("460px");
    expect(full.style.left).toBe("40px");
    expect(full.style.top).toBe("20px");
  });

  it("shows the full camera the YAML names, in the format it turns out to have", async () => {
    pictures(null);
    const m = await mount(tabOf([{ ...DOOR, full: "camera.yard" }]), STATES);
    pictures([4, 3]);
    tap(find(m.card, ".cam"));
    expect(find(m.card, ".camfull .v img").getAttribute("src")).toMatch(/^\/local\/yard\.jpg/);
    expect(m.card.cameras.fullFormat).toBeCloseTo(16 / 9);
    await settle();
    expect(m.card.cameras.fullFormat).toBeCloseTo(4 / 3);
    // the format learnt is used the next time
    m.card.cameras.close();
    tap(find(m.card, ".cam"));
    expect(m.card.cameras.fullFormat).toBeCloseTo(4 / 3);
  });

  it("keeps a format the YAML fixes, and the full camera's when it is closed before", async () => {
    pictures([4, 3]);
    const fixed = await mount(
      tabOf([{ ...DOOR, full: "camera.yard", tile: { aspect: 2 } }]),
      STATES,
    );
    tap(find(fixed.card, ".cam"));
    await settle();
    expect(fixed.card.cameras.fullFormat).toBe(2);
    document.body.replaceChildren();
    pictures(null);
    const closed = await mount(tabOf([{ ...DOOR, full: "camera.yard" }]), STATES);
    pictures([4, 3]);
    tap(find(closed.card, ".cam"));
    closed.card.cameras.close();
    await settle();
    expect(closed.card.cameras.fullFormat).toBeCloseTo(16 / 9);
  });

  it("shows the camera itself when the full one is not in Home Assistant", async () => {
    pictures(null);
    const m = await mount(tabOf([{ ...DOOR, full: "camera.none" }]), STATES);
    tap(find(m.card, ".cam"));
    expect(find(m.card, ".camfull .v img").getAttribute("src")).toMatch(/camera\.door/);
  });

  it("does not fit a picture that is not open", async () => {
    pictures(null);
    const m = await mount(tabOf([DOOR]), STATES);
    const rect = vi.spyOn(m.card._ui, "getBoundingClientRect");
    m.card.cameras.fitFull();
    expect(rect).not.toHaveBeenCalled();
  });
});

describe("a camera's format", () => {
  it("is learnt from its snapshot while its tab is open, and the tile drawn in it", async () => {
    const h = helpers();
    const m = await mount(tabOf([DOOR]), { "camera.door": "idle" });
    const layout = vi.spyOn(m.card, "_layout");
    const asked = pictures([4, 3]);
    m.set(STATES);
    await settle();
    const t = find(m.card, ".cam");
    expect(ratio(t)).toBeCloseTo(4 / 3);
    expect(layout).toHaveBeenCalled();
    expect(h.configs.at(-1)).toMatchObject({ aspect_ratio: "1333:1000" });
    expect(asked).toHaveLength(1);
    m.card.cameras.learnAspects();
    expect(asked).toHaveLength(1);
  });

  it("is not learnt for a camera that is down, on another tab, in a room, fixed or being learnt", async () => {
    const asked = pictures([4, 3]);
    const m = await mount(
      {
        tabs: [
          {
            id: "home",
            name: "Home",
            items: [
              { ...DOOR, entity: "camera.off" },
              { ...DOOR, tile: { aspect: 1 } },
            ],
          },
          { id: "cams", name: "Cams", items: [{ ...DOOR, entity: "camera.yard" }] },
        ],
      },
      STATES,
    );
    asked.length = 0;
    m.card.cameras.learnAspects();
    expect(asked).toEqual([]);
    m.card._mode = "cams";
    const room = { id: "den" };
    Object.assign(m.card.rooms, { current: room });
    m.card.cameras.learnAspects();
    expect(asked).toEqual([]);
    Object.assign(m.card.rooms, { current: null });
    m.card.cameras.learnAspects();
    m.card.cameras.learnAspects();
    expect(asked).toHaveLength(1);
  });

  it("does not redraw a tile whose tab was left while it was learnt", async () => {
    const h = helpers();
    const m = await mount(tabOf([DOOR]), { "camera.door": "idle" });
    await settle();
    const n = h.configs.length;
    pictures([4, 3]);
    m.set(STATES);
    m.card._mode = "elsewhere";
    await settle();
    expect(ratio(find(m.card, ".cam"))).toBeCloseTo(4 / 3);
    expect(h.configs).toHaveLength(n);
  });

  it("is not changed by a snapshot without a size, and a failed one is not asked again for ten minutes", async () => {
    const asked = pictures([0, 0]);
    const m = await mount(tabOf([]), STATES);
    expect(await m.card.cameras.ratio("camera.door")).toBeNull();
    pictures(null);
    expect(await m.card.cameras.ratio("camera.yard")).toBeNull();
    const n = asked.length;
    expect(await m.card.cameras.ratio("camera.yard")).toBeNull();
    expect(asked).toHaveLength(n);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 600001 });
    const again = pictures([2, 1]);
    expect(await m.card.cameras.ratio("camera.yard")).toBe(2);
    expect(again).toHaveLength(1);
    expect(await m.card.cameras.ratio("camera.yard")).toBe(2);
    expect(again).toHaveLength(1);
    expect(await m.card.cameras.ratio("camera.off")).toBeNull();
  });

  it("is asked for once while a snapshot is on its way", async () => {
    const asked = pictures([4, 3]);
    const m = await mount(tabOf([]), STATES);
    const a = m.card.cameras.ratio("camera.door");
    const b = m.card.cameras.ratio("camera.door");
    expect(b).toBe(a);
    expect(await a).toBeCloseTo(4 / 3);
    expect(asked).toHaveLength(1);
  });
});

it("closes nothing before the card is built", () => {
  const card = new HouseView();
  card.cameras.close();
  expect(card.cameras.full).toBeNull();
});

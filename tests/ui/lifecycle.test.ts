import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle } from "../fixtures/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import type { HassConnection } from "../../src/core/hass.ts";

const MOTION = [
  {
    id: "m",
    name: "M",
    items: [{ type: "motion", at: [0.5, 0.5], sensors: [{ entity: "binary_sensor.m" }] }],
  },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** Takes the card off the page and puts it back, as Home Assistant does on a change of view. */
function away(host: HTMLElement): void {
  host.remove();
  document.body.append(host);
}

describe("a house taken off the page and put back", () => {
  it("fits its height again when the window changes size", async () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => {
      f(0);
      return 0;
    });
    const { card, host } = await mount({ tabs: MOTION });
    away(host);
    const fit = vi.spyOn(card, "_fitHeight");
    window.dispatchEvent(new Event("resize"));
    expect(fit).toHaveBeenCalledTimes(1);
  });

  it("lays itself out again when the card changes size", async () => {
    const watched: { cb: ResizeObserverCallback; on: boolean }[] = [];
    class Watcher {
      readonly #w: { cb: ResizeObserverCallback; on: boolean };
      constructor(cb: ResizeObserverCallback) {
        this.#w = { cb, on: false };
        watched.push(this.#w);
      }
      observe(): void {
        this.#w.on = true;
      }
      disconnect(): void {
        this.#w.on = false;
      }
    }
    vi.stubGlobal("ResizeObserver", Watcher);
    const { card, host } = await mount({ tabs: MOTION });
    away(host);
    const layout = vi.spyOn(card, "_layout");
    for (const w of watched) if (w.on) w.cb([], new Watcher(() => undefined) as never);
    expect(layout).toHaveBeenCalledTimes(1);
  });

  it("keeps saying how long ago motion was seen", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { card, host } = await mount({ tabs: MOTION });
    away(host);
    const motion = vi.spyOn(card.markers, "drawMotion");
    vi.advanceTimersByTime(30000);
    expect(motion).toHaveBeenCalledTimes(1);
  });
});

describe("a house put back on the page", () => {
  it("shows what changed while a finger that opened another view was still down", async () => {
    const { card, host, set } = await mount({ tabs: MOTION }, { "binary_sensor.m": "off" });
    const render = vi.spyOn(card, "_render");
    card._card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    set({ "binary_sensor.m": "on" });
    expect(render).not.toHaveBeenCalled();
    host.remove();
    document.body.append(host);
    expect(render).toHaveBeenCalledTimes(1);
    set({ "binary_sensor.m": "off" });
    expect(render).toHaveBeenCalledTimes(2);
  });

  it("shows the cameras of the tab it shows again", async () => {
    const { card, host } = await mount(
      {
        tabs: [
          {
            id: "c",
            name: "C",
            items: [{ type: "camera", entity: "camera.door", at: [0.5, 0.5] }],
          },
        ],
      },
      { "camera.door": "idle" },
    );
    const view = vi.spyOn(card.cameras, "view").mockResolvedValue(undefined);
    away(host);
    expect(view).toHaveBeenCalledTimes(1);
  });

  it("asks for the logos' token at once, and again every so often", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const send = vi.fn(() => Promise.resolve({ token: "t1" }));
    const conn: HassConnection = {
      sendMessagePromise: send,
      subscribeMessage: () => Promise.resolve(() => undefined),
    };
    const { card, host } = await mount({ tabs: MOTION });
    card._hass = fakeHass({}, { connection: conn });
    card.icons.brandSrc("brand:hue");
    await settle();
    host.remove();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(send).toHaveBeenCalledTimes(1);
    document.body.append(host);
    expect(send).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe("a house away from the page", () => {
  it("goes back to its first tab once it has been left alone that long after it is back", async () => {
    const { card, host } = await mount({
      tabs: [...MOTION, { id: "b", name: "B", items: [] }],
      ui: { idle: { seconds: 10 } },
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    card._setMode("b");
    host.remove();
    vi.advanceTimersByTime(20000);
    expect(card._mode).toBe("b");
    document.body.append(host);
    vi.advanceTimersByTime(10000);
    expect(card._mode).toBe("m");
  });
});

describe("a house taken off the page", () => {
  it("no longer listens for a finger lifting anywhere in the window", async () => {
    const on = vi.spyOn(window, "addEventListener");
    const { host } = await mount({ tabs: MOTION });
    const lift = on.mock.calls.find(([type, , capture]) => type === "pointerup" && capture)?.[1];
    expect(lift).toBeTypeOf("function");
    const off = vi.spyOn(window, "removeEventListener");
    host.remove();
    expect(off).toHaveBeenCalledWith("pointerup", lift, true);
    expect(off).toHaveBeenCalledWith("pointercancel", lift, true);
  });

  it("stops saying how long ago motion was seen", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { card, host } = await mount({ tabs: MOTION });
    host.remove();
    const motion = vi.spyOn(card.markers, "drawMotion");
    vi.advanceTimersByTime(60000);
    expect(motion).not.toHaveBeenCalled();
  });
});

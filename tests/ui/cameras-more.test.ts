import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle } from "../fixtures/card.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { find, tabOf } from "../fixtures/markers.ts";

const DOOR = { type: "camera", entity: "camera.door", at: [0.5, 0.5] };
const STATES: Record<string, StateSpec> = {
  "camera.door": ["idle", { entity_picture: "/api/camera_proxy/camera.door?token=a" }],
};

/** Pictures that load with this size. */
function pictures(size: [number, number]): string[] {
  const asked: string[] = [];
  class FakeImage {
    naturalWidth = size[0];
    naturalHeight = size[1];
    onload: (() => void) | null = null;
    set src(v: string) {
      asked.push(v);
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("Image", FakeImage);
  return asked;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("a camera's format", () => {
  it("is answered from what is known when no snapshot is on its way", async () => {
    const asked = pictures([4, 3]);
    const m = await mount(tabOf([]), STATES);
    expect(await m.card._camRatio("camera.door")).toBeCloseTo(4 / 3);
    m.card._camRq?.clear();
    expect(await m.card._camRatio("camera.door")).toBeCloseTo(4 / 3);
    expect(asked).toHaveLength(1);
  });

  it("is learnt even when the card is taken apart meanwhile", async () => {
    const m = await mount(tabOf([DOOR]), { "camera.door": "idle" });
    pictures([4, 3]);
    m.set(STATES);
    Object.assign(m.card, { _card: undefined });
    await settle();
    expect(find(m.card, ".cam").style.aspectRatio).toMatch(/^1\.33/);
  });
});

describe("a camera's tile without its picture area", () => {
  it("is still marked down when its camera goes down", async () => {
    pictures([4, 3]);
    const m = await mount(tabOf([DOOR]), STATES);
    m.card._startCams();
    const t = find(m.card, ".cam");
    t.querySelector(".v")?.remove();
    m.set({ "camera.door": "unavailable" });
    m.card._renderCams();
    expect(t.dataset.down).toBe("true");
    expect(t.classList.contains("unavailable")).toBe(true);
  });

  it("is stopped without trouble", async () => {
    pictures([4, 3]);
    const m = await mount(tabOf([DOOR]), STATES);
    find(m.card, ".cam").querySelector(".v")?.remove();
    m.card._stopCams();
    expect(m.card._camFull).toBeNull();
  });
});

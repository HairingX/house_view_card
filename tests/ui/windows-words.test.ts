import { afterEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import { tapRows } from "../../src/ui/windows/heat-exchanger.ts";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** Makes lines so many letters wide; the browser breaks at marks, and by itself where told it can. */
function narrow(letters: number, dictionary = false): void {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(letters);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (dictionary && this.style.hyphens === "auto") return 1;
    return Math.max(...this.textContent.split(/[\s\u00ad]/u).map((s) => s.length));
  });
}

const list = (label: string, language?: string): Promise<Opened> =>
  open(
    { w: { blocks: [{ type: "list", items: [{ entity: "sensor.a", label }] }] } },
    { "sensor.a": "1" },
    { more: language ? { language } : {} },
  );
const label = (w: Opened): string => w.q(".crl").textContent.replaceAll("\u00ad", "-");

describe("a word too long for its line", () => {
  it("is broken by syllable in Danish, and only as many words as it takes", async () => {
    narrow(9, true);
    const w = await list("Måler varmtvandsbeholder", "da");
    expect(label(w)).toBe("Måler varmt-vands-be-hol-der");
    w.set({ "sensor.a": "2" });
    expect(label(w)).toBe("Måler varmt-vands-be-hol-der");
  });

  it("is broken by the browser where it can", async () => {
    narrow(9, true);
    const w = await list("Internationalization", "en");
    expect([label(w), w.q(".crl").style.hyphens, w.q(".crl").lang]).toEqual([
      "Internationalization",
      "auto",
      "en",
    ]);
  });

  it("is broken by syllable where the browser cannot, else between any letters", async () => {
    narrow(9);
    const w = await list("Internationalization");
    expect([label(w), w.q(".crl").style.hyphens]).toEqual(["Inter-na-tio-na-li-za-tion", "manual"]);
    narrow(3);
    expect(label(await list("BCDFGHJK", "en"))).toBe("BCD-F-G-HJK");
    narrow(2);
    expect((await list("Abc 12345", "en")).q(".crl").style.overflowWrap).toBe("anywhere");
  });

  it("is not broken where it fits a line of its own once made smaller", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(90);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      const wraps = this.style.whiteSpace === "normal";
      return wraps && this.style.fontSize === "10px" ? 90 : wraps ? 95 : 200;
    });
    const readings = [{ entity: "sensor.a", label: "Water temperature" }];
    const w = await open(
      { w: { hero: { type: "ups", battery: "sensor.b", readings } } },
      { "sensor.a": "1", "sensor.b": "80" },
      { more: { language: "da" } },
    );
    const { fontSize, hyphens } = w.q(".hxt small").style;
    expect([fontSize, hyphens]).toEqual(["10px", ""]);
  });

  it("gives way to other words", async () => {
    narrow(9);
    const real = getComputedStyle;
    vi.stubGlobal("getComputedStyle", (e: Element) =>
      e.closest(".hxt") ? { fontSize: "12px" } : real(e),
    );
    const named = (friendly_name: string): Record<string, StateSpec> => ({
      "sensor.a": ["1", { friendly_name }],
    });
    const hero = { type: "ups", battery: "sensor.b", readings: [{ entity: "sensor.a" }] };
    const w = await open({ w: { hero } }, { "sensor.b": "80", ...named("Internationalization") });
    const name = w.q(".hxt small");
    expect(name.textContent).toContain("\u00ad");
    w.set(named("Fine"));
    expect(name.textContent).toBe("Fine");
    vi.unstubAllGlobals();
  });

  it("is whole again where there is room for it", async () => {
    const seen: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(f: () => void) {
          seen.push(f);
        }
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    narrow(9);
    const w = await list("Internationalization", "en");
    narrow(40);
    for (const f of seen) f();
    expect([label(w), w.q(".crl").style.hyphens]).toEqual(["Internationalization", ""]);
    vi.unstubAllGlobals();
  });
});

describe("where the rows of a circuit take a tap", () => {
  it("is 24 pixels of the screen where there is room, side by side, with each row's middle in it", () => {
    for (const scale of [1, 0.8])
      for (const n of [1, 2, 3]) {
        const areas = tapRows(n, scale).map(({ up, down }, i) => [
          i * 15.6 - up,
          (i + 1) * 15.6 + down,
        ]);
        expect(areas).toHaveLength(n);
        areas.forEach(([from = NaN, to = NaN], i) => {
          const middle = (i + 0.5) * 15.6;
          expect(from).toBeLessThan(middle - 2);
          expect(to).toBeGreaterThan(middle + 2);
          expect((to - from) * scale).toBeGreaterThanOrEqual(n > 2 ? 20 : 23.99);
          if (i) expect(from).toBeCloseTo(areas[i - 1]?.[1] ?? NaN);
        });
      }
  });
});

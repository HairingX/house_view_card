import { afterEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import { bySyllable } from "../../src/core/hyphens.ts";
import { t, useLanguage } from "../../src/core/i18n.ts";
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
    expect(label(await list("Fjernvarmetryk varmtvandsbeholder", "da"))).toBe(
      "Fjern-var-me-tryk varmt-vands-be-hol-der",
    );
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
  it("is all of a row and, over the first and under the last, the empty room there is", () => {
    expect(tapRows(1, 1, 20, 2.5)).toEqual([{ up: expect.closeTo(5.9) as number, down: 2.5 }]);
    expect(tapRows(2, 1, 5, 2.5)).toEqual([
      { up: 5, down: 0 },
      { up: 0, down: 2.5 },
    ]);
    expect(tapRows(3, 0.8, 5, 10)).toEqual([
      { up: 5, down: 0 },
      { up: 0, down: 0 },
      { up: 0, down: 10 },
    ]);
    expect(tapRows(2, 1, 20, 10).map(({ up, down }) => up + down + 15.6)).toEqual([
      expect.closeTo(24),
      expect.closeTo(24),
    ]);
  });
});

describe("a place to break, written in a label", () => {
  const said = "Sol\u00adopladning";

  it("is where its word is broken, before any rule and any dictionary", async () => {
    narrow(9, true);
    expect(label(await list(said, "da"))).toBe("Sol-opladning");
    expect(label(await list(said, "en"))).toBe("Sol-opladning");
  });

  it("is in no name a screen reader says, and not in the text where there is room", async () => {
    narrow(40);
    const w = await open(
      {
        w: {
          title: said,
          blocks: [
            { type: "list", items: [{ entity: "sensor.a", label: said }] },
            {
              type: "fan_levels",
              entity: "fan.a",
              label: said,
              manual: { entity: "sensor.a", label: said },
            },
          ],
        },
      },
      { "sensor.a": "1" },
    );
    const root = w.card.shadowRoot;
    expect(root?.textContent).toContain("Solopladning");
    expect(root?.innerHTML).not.toMatch(/\u00ad|&shy;/);
  });

  it("is known for the card's own long words", () => {
    useLanguage({ language: "da" });
    expect(t("waterThroughUnit")).toBe("Vand gennem blødgøringsanlægget");
    useLanguage({ language: "en" });
    expect(bySyllable("blødgøringsanlægget", "da").split("\u00ad")).toContain("rings");
  });
});

describe("a time ahead in a row", () => {
  it("has the 12 or 24 hours Home Assistant is set to", async () => {
    const d = new Date();
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9).toISOString();
    const row = async (time_format: string): Promise<string> => {
      const w = await open(
        { w: { blocks: [{ type: "list", items: [{ entity: "sensor.a", label: "Next" }] }] } },
        { "sensor.a": [at, { device_class: "timestamp" }] },
        { more: { locale: { language: "en", time_format } } },
      );
      return w.q(".crv").textContent;
    };
    expect(await row("24")).toBe("tomorrow 09:00");
    expect(await row("12")).toBe("tomorrow 09:00\u00a0AM");
  });
});

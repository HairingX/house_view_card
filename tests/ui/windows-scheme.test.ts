import { afterEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import { celsius, kit } from "../../src/ui/windows/kit.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const TEMPLATE = [{ condition: "template", value_template: "{{ true }}" }];
const ups = { type: "ups", battery: "sensor.charge", charging_if: TEMPLATE };
const charge = { "sensor.charge": "80" };

/** Opens a UPS with a template condition, its size reported by the test. */
async function watched(): Promise<{
  readonly w: Opened;
  readonly resize: () => void;
  readonly stopped: ReturnType<typeof vi.fn>;
  readonly subscribed: ReturnType<typeof vi.fn>;
}> {
  const seen: (() => void)[] = [];
  const stopped = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(f: () => void) {
        seen.push(f);
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = stopped;
    },
  );
  const subscribed = vi.fn(() => Promise.resolve(() => undefined));
  const w = await open({ w: { hero: ups } }, charge, {
    more: {
      connection: {
        subscribeMessage: subscribed,
        sendMessagePromise: () => Promise.resolve({}),
      },
    },
  });
  const resize = (): void => {
    for (const f of seen) f();
  };
  return { w, resize, stopped, subscribed };
}

describe("a hero drawn as a scheme", () => {
  it("leaves nothing subscribed when its window closes", async () => {
    const { w, resize, stopped, subscribed } = await watched();
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(344);
    resize();
    const before = subscribed.mock.calls.length;
    w.card.windows.close();
    document.body.replaceChildren();
    width.mockReturnValue(0);
    stopped.mockClear();
    resize();
    expect(subscribed.mock.calls.length).toBe(before);
    expect(stopped).toHaveBeenCalled();
  });

  it("is not laid out while it is hidden", async () => {
    const { w, resize } = await watched();
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(520);
    resize();
    width.mockReturnValue(0);
    resize();
    expect(w.q(".hx svg").getAttribute("width")).toBe("520");
  });

  it("is made smaller as a whole where its parts would lie on each other", async () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(258);
    const { w, resize } = await watched();
    expect(w.q(".hx svg").getAttribute("width")).toBe("344");
    expect(w.q(".hx").style.getPropertyValue("zoom")).toBe("0.75");
    expect(w.all(".hxt.small")).toHaveLength(1);
    width.mockReturnValue(400);
    resize();
    expect(w.all(".hxt.small")).toHaveLength(0);
    expect(w.q(".hx svg").getAttribute("width")).toBe("400");
    expect(w.q(".hx").style.getPropertyValue("zoom")).toBe("");
  });

  it("makes words smaller also where they are cut by less than a pixel", async () => {
    vi.spyOn(Range.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0.5, 9));
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(90);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(90);
    const real = getComputedStyle;
    vi.stubGlobal("getComputedStyle", (e: Element) =>
      e.closest(".hx, .hxa") ? { fontSize: "14px" } : real(e),
    );
    const w = await open({ w: { hero: ups } }, charge);
    expect(w.q(".hxn span").style.fontSize).toBe("10px");
  });

  it("keeps the words in the ring clear of it, on two lines where one is too long", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(68);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.style.whiteSpace === "normal") return 60;
      return parseFloat(this.style.fontSize || "25") * (this.matches(".upr small") ? 8 : 3.6);
    });
    const real = getComputedStyle;
    vi.stubGlobal("getComputedStyle", (e: Element) =>
      e.closest(".hx") ? { fontSize: "25px" } : real(e),
    );
    const load = { load: "sensor.load", nominal_power: 1500 };
    const w = await open(
      { w: { hero: { ...ups, ...load } } },
      { ...charge, "sensor.load": ["100", { unit_of_measurement: "%" }] },
    );
    expect(parseFloat(w.q(".upr b").style.fontSize)).toBeLessThan(19);
    const small = w.q(".upr small");
    expect(small.style.whiteSpace).toBe("normal");
    expect(small.textContent).toBe("100\u00a0% of 1,500\u00a0W");
  });

  it("measures its words again only when they or the width have changed", async () => {
    const measured = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(0);
    const w = await open({ w: { hero: ups } }, { ...charge, "sensor.other": "1" });
    measured.mockClear();
    w.set({ "sensor.other": "2" });
    expect(measured).not.toHaveBeenCalled();
  });

  it("measures its words again once their font has loaded", async () => {
    const { resize } = await watched();
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(344);
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });
    try {
      resize();
      const measured = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(0);
      await Promise.resolve();
      expect(measured).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("has ids of its own, also beside another of its kind", async () => {
    const water = { type: "water_softener", salt: "sensor.charge", columns: [{}] };
    const heat = { type: "heat_exchanger", circuits: [{ temperature: "sensor.charge" }] };
    for (const hero of [water, heat, { type: "hvac", supply: "sensor.charge" }]) {
      const w = await open({ w: { hero, tabs: [{ title: "A", hero }] } }, charge);
      const ids = w.all("[id]").map((e) => e.id);
      expect(ids.length).toBeGreaterThan(1);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, id = ""] of w.sheet.innerHTML.matchAll(/url\(#([^)]+)\)/g))
        expect(ids).toContain(id);
    }
  });
});

describe("a reading of a scheme", () => {
  const tile = async (r: object, state = "409656", unit = "L"): Promise<string | null> => {
    const readings = [{ entity: "sensor.m", ...r }];
    const w = await open(
      { w: { hero: { ...ups, charging_if: undefined, readings } } },
      { ...charge, "sensor.m": [state, { unit_of_measurement: unit }] },
    );
    return w.q(".hxi b").textContent;
  };

  it("is shown in the unit the YAML asks for, its own where the two do not relate", async () => {
    expect(await tile({ unit: "m³" })).toBe("410\u00a0m³");
    expect(await tile({ unit: "m³" }, "40965")).toBe("41.0\u00a0m³");
    expect(await tile({ unit: "m³" }, "4096")).toBe("4.10\u00a0m³");
    expect(await tile({ unit: "m³", precision: 1 })).toBe("409.7\u00a0m³");
    expect(await tile({ unit: "kWh" }, "5")).toBe("5\u00a0L");
  });

  it("keeps its unit on the line of its number", async () => {
    expect(await tile({}, "5")).toBe("5\u00a0L");
  });
});

describe("a hero's colours", () => {
  it("are those of the same temperature, in °F as in °C", async () => {
    const colours = async (v: string, unit: string): Promise<(string | null)[]> => {
      const states = { "sensor.t": [v, { unit_of_measurement: unit }] } as const;
      const air = {
        outside: "sensor.t",
        supply: "sensor.t",
        extract: "sensor.t",
        exhaust: "sensor.t",
      };
      const out: (string | null)[] = [];
      for (const hero of [
        { type: "hvac", ...air },
        { type: "wall", ...air },
        { type: "thermostat", temperature: "sensor.t" },
      ]) {
        const w = await open({ w: { hero } }, states);
        for (const e of w.all(".pn *"))
          out.push(e.getAttribute("stop-color"), e.getAttribute("fill"), e.getAttribute("style"));
      }
      return out.map((x) => x?.replace(/hv\d+/g, "") ?? null);
    };
    expect(await colours("50", "°F")).toEqual(await colours("10", "°C"));
    expect(await colours("50", "°F")).not.toEqual(await colours("50", "°C"));
  });
});

describe("what a window's parts use", () => {
  it("makes no subscription once the window has closed", async () => {
    const { w, subscribed } = await watched();
    const c = kit(w.card);
    c.done();
    subscribed.mockClear();
    expect(c.holds(TEMPLATE, false)).toBe(false);
    expect(subscribed).not.toHaveBeenCalled();
  });

  it("reads a temperature in the unit of its entity, else Home Assistant's", async () => {
    const w = await open(
      { w: { hero: ups } },
      { "sensor.f": ["50", { unit_of_measurement: "°F" }], "climate.a": "heat" },
      { more: { config: { unit_system: { temperature: "°F" } } } },
    );
    const c = kit(w.card);
    expect([celsius(c, 50, "sensor.f"), celsius(c, 50, "climate.a")]).toEqual([10, 10]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-01-01T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const C = { unit_of_measurement: "°C" };
const PCT = { unit_of_measurement: "%" };

/** The floor heats, and nobody uses the hot water. */
const heating: Record<string, StateSpec> = {
  "sensor.supply": ["56.8", C],
  "sensor.floor": ["41", C],
  "sensor.floor_target": ["39.5", C],
  "sensor.floor_return": ["34", C],
  "sensor.floor_valve": ["93", PCT],
  "binary_sensor.pump": "on",
  "sensor.tap": ["36.4", C],
  "sensor.tap_target": ["53", C],
  "sensor.tap_return": ["36.6", C],
  "sensor.tap_cold": ["20", C],
  "sensor.tap_valve": ["0", PCT],
  "sensor.tap_flow": ["0", { unit_of_measurement: "L/h" }],
  "sensor.pressure": ["0.8", { unit_of_measurement: "bar" }],
  "sensor.code": "45",
  "binary_sensor.low": "off",
  "binary_sensor.hot": "off",
};

const running: Record<string, StateSpec> = {
  "sensor.tap": ["50.2", C],
  "sensor.tap_return": ["32.2", C],
  "sensor.tap_cold": ["8.9", C],
  "sensor.tap_valve": ["66", PCT],
  "sensor.tap_flow": ["420", { unit_of_measurement: "L/h" }],
};

const above0 = (entity: string): unknown => [{ condition: "numeric_state", entity, above: 0 }];
const isOn = (entity: string): unknown => [{ condition: "state", entity, state: "on" }];

const floor = {
  name: "Floor",
  icon: "mdi:floor-plan",
  temperature: "sensor.floor",
  target: "sensor.floor_target",
  return: "sensor.floor_return",
  valve: "sensor.floor_valve",
  pump: "binary_sensor.pump",
  in_use_if: above0("sensor.floor_valve"),
  in_use_text: "Heating",
  circulating_if: isOn("binary_sensor.pump"),
  stopped_if: isOn("binary_sensor.hot"),
};
const tap = {
  name: "Hot water",
  temperature: "sensor.tap",
  target: "sensor.tap_target",
  return: "sensor.tap_return",
  back: "sensor.tap_cold",
  back_label: "Cold in",
  valve: "sensor.tap_valve",
  flow: "sensor.tap_flow",
  in_use_if: above0("sensor.tap_flow"),
  idle_text: "No tap open",
};
const unit = {
  supply: "sensor.supply",
  circuits: [floor, tap],
  readings: [{ entity: "sensor.pressure", icon: "mdi:gauge", label: "Pressure" }],
  faults: [
    {
      entity: "binary_sensor.hot",
      text: "Too hot",
      level: "critical",
      marks: ["binary_sensor.pump", "sensor.pressure"],
    },
    {
      entity: "binary_sensor.low",
      text: "Pressure low",
      detail: "Code",
      value: "sensor.code",
      marks: "sensor.pressure",
      marks_text: "Too low",
    },
  ],
};

const hero = (
  x: Readonly<Record<string, unknown>> = {},
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<Opened> =>
  open({ w: { hero: { type: "heat_exchanger", ...unit, ...x } } }, { ...heating, ...states });

const words = (e: Element | undefined): string =>
  String(e?.textContent).replace(/\s+/g, " ").trim();
const panel = (w: Opened, i: number): HTMLElement => {
  const el = w.all(".hxc")[i];
  if (!el) throw new Error(`no panel ${String(i)}`);
  return el;
};
const rows = (w: Opened, i: number): string[] =>
  [...panel(w, i).querySelectorAll(".hxq")].map(words);
const more = (w: Opened): MockInstance<(entityId: string | null | undefined) => void> =>
  vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);

describe("the heat exchanger hero", () => {
  it("draws the circuit in use in colour and moving, and the other still", async () => {
    const w = await hero();
    expect(panel(w, 0).classList.contains("on")).toBe(true);
    expect(panel(w, 1).classList.contains("on")).toBe(false);
    expect(words(panel(w, 0).querySelector(".hxs") ?? undefined)).toBe("Heating");
    expect(words(panel(w, 1).querySelector(".hxs") ?? undefined)).toBe("No tap open");
    expect(w.all(".hxk").map(words)).toEqual(["Cooling22.8°"]);
    expect(w.all(".hxd").map(words)).toEqual(["In56.8°", "Return34.0°", "Return36.6°"]);
    expect(w.all(".hxd").map((e) => e.classList.contains("no"))).toEqual([false, false, true]);
    expect(rows(w, 0).slice(0, 2)).toEqual(["Target39.5°", "PumpRunning"]);
    expect(w.q(".hxm").classList.contains("run")).toBe(true);
    // supply, its part to the floor, the channel, its return, and the floor's two pipes
    expect(w.all(".hxr")).toHaveLength(6);
  });

  it("shows the flow, the heat worked out and the water in while the hot water runs", async () => {
    const w = await hero({}, running);
    expect(w.all(".hxk")).toHaveLength(2);
    expect(words(panel(w, 1).querySelector(".hxs") ?? undefined)).toBe("In use · 420 L/h");
    expect(rows(w, 1).slice(0, 2)).toEqual(["Power20 kW", "Cold in8.9°"]);
  });

  it("shows the power an entity measures rather than one worked out", async () => {
    const w = await hero(
      { circuits: [{ ...tap, power: "sensor.kw" }] },
      { ...running, "sensor.kw": ["18", { unit_of_measurement: "kW" }] },
    );
    expect(rows(w, 0)[0]).toBe("Power18 kW");
    expect(w.all(".hxc")).toHaveLength(1);
  });

  it("gives a pipe not measured a colour of its own and no number", async () => {
    const w = await hero();
    const colors = w.all(".hxp").map((p) => p.getAttribute("stroke"));
    expect(colors.filter((x) => x === "#7d8a9a")).toHaveLength(1);
    expect(w.sheet.textContent).not.toContain("Water back");
  });

  it("says it is unknown what a circuit does while its condition cannot be read", async () => {
    const w = await hero({}, { "sensor.tap_flow": "unavailable" });
    expect(words(panel(w, 1).querySelector(".hxs") ?? undefined)).toBe("Unknown");
  });

  it("does not say the water only goes round while it cannot be read if it is used", async () => {
    const w = await hero({}, { "sensor.floor_valve": "unavailable" });
    expect(words(panel(w, 0).querySelector(".hxs") ?? undefined)).toBe("Unknown");
  });

  it("colours water in °F as the same water in °C", async () => {
    const colours = async (v: number, unit: string): Promise<(string | null)[]> => {
      const w = await hero({}, { "sensor.supply": [String(v), { unit_of_measurement: unit }] });
      return w.all(".hxp").map((p) => p.getAttribute("stroke"));
    };
    expect(await colours(104, "°F")).toEqual(await colours(40, "°C"));
    expect(await colours(104, "°F")).not.toEqual(await colours(104, "°C"));
  });

  it("moves the water round without colour while only the pump runs", async () => {
    const w = await hero({}, { "sensor.floor_valve": ["0", PCT] });
    expect(words(panel(w, 0).querySelector(".hxs") ?? undefined)).toBe("Circulating");
    expect(panel(w, 0).classList.contains("on")).toBe(false);
    expect(w.all(".hxr")).toHaveLength(2);
    expect(w.all(".hxk")).toHaveLength(0);
  });

  it("moves the water faster the more the valve is open", async () => {
    const w = await hero();
    const slowest = (): number =>
      Math.max(...w.all(".hxr").map((e) => parseFloat(e.style.getPropertyValue("--s"))));
    const before = slowest();
    w.set({ "sensor.floor_valve": ["10", PCT] });
    expect(slowest()).toBeGreaterThan(before);
  });

  it("leaves out the decimal of a number of three digits, as in °F", async () => {
    const w = await hero({}, { "sensor.supply": ["134.2", { unit_of_measurement: "°F" }] });
    expect(words(w.q(".hxd"))).toBe("In134°");
  });

  it("opens each number's own entity, and the pump's", async () => {
    const w = await hero({}, running);
    const opened = more(w);
    for (const b of w.all(".hx button, .hxt button")) b.click();
    expect(new Set(opened.mock.calls.map((c) => c[0]))).toEqual(
      new Set([
        "sensor.supply",
        ...Object.values(floor).filter((v) => typeof v === "string" && /^(binary_)?sensor/.test(v)),
        ...["tap", "tap_return", "tap_cold", "tap_valve", "tap_flow"].map((x) => `sensor.${x}`),
        "sensor.pressure",
      ]),
    );
  });

  it("keeps a number's element when its value changes, so that a tap is not lost", async () => {
    const w = await hero();
    const b = w.q(".hxb");
    w.set({ "sensor.floor": ["42", C] });
    expect(w.q(".hxb")).toBe(b);
    expect(words(b)).toContain("42");
  });

  it("is grey with dashes and no faults when nothing of it can be reached", async () => {
    const gone = Object.fromEntries(Object.keys(heating).map((id) => [id, "unavailable"]));
    const w = await hero(
      { faults: [{ entity: "binary_sensor.low", state: "unavailable", text: "Lost" }] },
      gone,
    );
    expect(w.all(".hxr")).toHaveLength(0);
    expect(w.all(".hxw")).toHaveLength(0);
    expect(w.all(".hxd b, .hxb, .hxi b").map(words)).toEqual(Array(6).fill("–"));
    expect(w.all(".hxs").map(words)).toEqual(["Unknown", "Unknown"]);
    expect(rows(w, 0)).toEqual(["Target–", "Pump–", "Valve–"]);
    expect(w.all(".hxp").every((p) => p.getAttribute("stroke") === "#3a4552")).toBe(true);
  });

  it("draws what it is given and nothing in place of the rest", async () => {
    const w = await hero({
      supply: undefined,
      circuits: [{ in_use_if: isOn("binary_sensor.pump") }],
      readings: ["sensor.pressure"],
      faults: undefined,
    });
    expect(w.all(".hxd, .hxk, .hxm, .hxv, .hxq")).toHaveLength(0);
    expect(words(w.q(".hxb"))).toBe("–");
    expect(words(w.q(".hxi"))).toContain("0.8 bar");
    const opened = more(w);
    const b = w.q(".hxb");
    b.click();
    expect(opened).not.toHaveBeenCalled();
  });

  it("draws nothing but its readings without circuits", async () => {
    const w = await hero({ circuits: undefined });
    expect(w.all(".hxc")).toHaveLength(0);
    expect(w.all(".hxi")).toHaveLength(1);
  });

  it("is laid out again when its width changes, and only then", async () => {
    const seen: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(f: () => void) {
          seen.push(f);
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );
    const w = await hero();
    const wide = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(520);
    for (const f of [...seen, ...seen]) f();
    expect(w.q(".hx svg").getAttribute("width")).toBe("520");
    expect(panel(w, 0).style.width).toBe("196px");
    wide.mockRestore();
  });

  it("makes words wider than their place smaller, and no smaller than can be read", async () => {
    const place = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(90);
    // letters take a little more than their share when they shrink
    const wide = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      const size = parseFloat(this.style.fontSize || "14");
      return size > 12.5 ? 100 : 90;
    });
    const real = getComputedStyle;
    vi.stubGlobal("getComputedStyle", (e: Element) =>
      e.closest(".hx") ? { fontSize: "14px" } : real(e),
    );
    const w = await hero({ readings: undefined, faults: undefined });
    expect(w.q(".hxn span").style.fontSize).toBe("12.1px");
    wide.mockReturnValue(900);
    place.mockReturnValue(80);
    w.set({});
    expect(w.q(".hxn span").style.fontSize).toBe("10px");
  });

  it("gives a reading's name two lines where it cannot be made small enough", async () => {
    const place = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(90);
    function wraps(this: HTMLElement): number {
      return this.style.whiteSpace === "normal" ? 90 : 900;
    }
    const wide = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(wraps);
    const readings = [1, 2, 3, 4].map((n) => ({
      entity: "sensor.low",
      label: `A long ${String(n)}`,
    }));
    const w = await hero({ readings });
    const name = w.q(".hxt small");
    expect([name.style.whiteSpace, name.style.fontSize]).toEqual(["normal", ""]);
    place.mockReturnValue(91);
    wide.mockReturnValue(90);
    w.set({});
    expect(name.style.whiteSpace).toBe("");
    // small enough by the sum, but still wider than its place once drawn
    place.mockReturnValue(90);
    wide.mockImplementation(function (this: HTMLElement) {
      return this.style.whiteSpace === "normal" ? 90 : 100;
    });
    w.set({});
    expect([name.style.whiteSpace, name.style.fontSize]).toEqual(["normal", ""]);
    // one word too long for a line of its own
    place.mockReturnValue(89);
    w.set({});
    expect([name.style.fontSize, name.style.overflowWrap]).toEqual(["10px", "anywhere"]);
  });
});

describe("the heat exchanger hero's faults", () => {
  it("says what is wrong, its detail and since when, and marks the part it is about", async () => {
    const w = await hero({}, { "binary_sensor.low": "on" });
    const bar = w.q(".hxw");
    expect(bar.classList.contains("hxwarn")).toBe(true);
    expect(words(bar)).toMatch(/^Pressure lowCode 45 · since /);
    expect(w.q(".hxi").classList.contains("hxwarn")).toBe(true);
    expect(words(w.q(".hxi"))).toContain("Too low");
    const opened = more(w);
    bar.click();
    expect(opened).toHaveBeenCalledWith("binary_sensor.low");
    w.set({ "binary_sensor.low": "off" });
    expect(w.all(".hxw")).toHaveLength(0);
    expect(w.q(".hxi").classList.contains("hxwarn")).toBe(false);
  });

  it("shows a bar for each, and the worst of two marks on the same part", async () => {
    const w = await hero({}, { "binary_sensor.low": "on", "binary_sensor.hot": "on" });
    expect(w.all(".hxw").map((e) => e.querySelector("b")?.textContent)).toEqual([
      "Too hot",
      "Pressure low",
    ]);
    expect(w.q(".hxi").classList.contains("hxcrit")).toBe(true);
  });

  it("names a reading's states and swaps its icon while it is marked", async () => {
    const w = await hero(
      {
        readings: [
          { entity: "binary_sensor.low", icon: "mdi:a", states: { on: "Low", off: "OK" } },
        ],
        faults: [
          {
            entity: "binary_sensor.low",
            text: "x",
            marks: "binary_sensor.low",
            marks_icon: "mdi:b",
          },
        ],
      },
      {},
    );
    const icon = (): string | null | undefined =>
      w.q(".hxi").querySelector("ha-icon")?.getAttribute("icon");
    expect([w.q(".hxi b").textContent, icon()]).toEqual(["OK", "mdi:a"]);
    w.set({ "binary_sensor.low": "on" });
    expect([w.q(".hxi b").textContent, icon()]).toEqual(["Low", "mdi:b"]);
  });

  it("shows a stopped circuit and its pump in red, and nothing moving", async () => {
    const w = await hero({}, { "binary_sensor.hot": "on", "binary_sensor.pump": "off" });
    expect(panel(w, 0).classList.contains("hxcrit")).toBe(true);
    expect(words(panel(w, 0).querySelector(".hxs") ?? undefined)).toBe("Stopped");
    expect(w.q(".hxm").classList.contains("hxcrit")).toBe(true);
    expect(rows(w, 0)[1]).toBe("PumpStopped");
    expect(w.all(".hxr")).toHaveLength(0);
  });

  it("says a sensor is broken only where the YAML names that state", async () => {
    const faults = [
      { entity: "sensor.floor", state: "unavailable", text: "Sensor lost" },
      { entity: "sensor.floor", state_not: "ok", text: "Not ok" },
    ];
    const w = await hero({ faults }, { "sensor.floor": "unavailable" });
    expect(w.all(".hxw b").map(words)).toEqual(["Sensor lost"]);
  });

  it("holds by conditions alone, with nothing to open, and never without either", async () => {
    const faults = [
      { conditions: isOn("binary_sensor.pump"), text: "By conditions", value: "sensor.gone" },
      { text: "Always" },
    ];
    const w = await hero({ faults });
    const opened = more(w);
    const bar = w.q(".hxw");
    expect(w.all(".hxw")).toHaveLength(1);
    expect(bar.querySelector("small")).toBeNull();
    bar.click();
    expect(opened).not.toHaveBeenCalled();
  });
});

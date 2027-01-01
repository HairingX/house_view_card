import { afterEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const of = (unit: string): Record<string, unknown> => ({ unit_of_measurement: unit });

const normal: Record<string, StateSpec> = {
  "sensor.charge": ["100", of("%")],
  "sensor.low": ["30", of("%")],
  "sensor.runtime": ["2940", of("s")],
  "sensor.low_runtime": ["480", of("s")],
  "sensor.load": ["16", of("%")],
  "sensor.nominal": ["810", of("W")],
  "sensor.in": ["231", of("V")],
  "sensor.out": ["230", of("V")],
  "binary_sensor.cut": "off",
  "binary_sensor.charging": "off",
  "binary_sensor.worn": "off",
};
const isOn = (entity: string): unknown => [{ condition: "state", entity, state: "on" }];
const unit = {
  on_battery_if: isOn("binary_sensor.cut"),
  charging_if: isOn("binary_sensor.charging"),
  battery: "sensor.charge",
  low_battery: "sensor.low",
  runtime: "sensor.runtime",
  low_runtime: "sensor.low_runtime",
  load: "sensor.load",
  nominal_power: "sensor.nominal",
  input_voltage: "sensor.in",
  output_voltage: "sensor.out",
};
const hero = (
  x: Readonly<Record<string, unknown>> = {},
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<Opened> =>
  open({ w: { hero: { type: "ups", ...unit, ...x } } }, { ...normal, ...states });

const words = (e: Element): string => e.textContent.replace(/\s+/g, " ").trim();
const fill = (w: Opened): string | null => w.q(".upf").getAttribute("fill");
const GREEN = "#4cd07d";
const AMBER = "#ffb648";
const RED = "#ff5a4f";

describe("the UPS hero", () => {
  it("says how long the battery would last, and when the shutdown would start", async () => {
    const w = await hero();
    expect(words(w.q(".upt"))).toBe(
      "If the power goes now, the battery lasts49minShutdown starts after about 34 min",
    );
  });

  it("draws the power from the mains to the load, and the battery still", async () => {
    const w = await hero();
    expect(w.all(".hxr")).toHaveLength(2);
    expect(w.all(".hxp").map((p) => p.getAttribute("stroke"))).toEqual([GREEN, GREEN, "#4a5563"]);
    expect(words(w.q(".upm"))).toBe("Mains231 V");
    expect(words(w.q(".upr"))).toBe("130W16 % of 810 W");
    expect(words(w.q(".hxq"))).toBe("Voltage230 V");
    expect([words(w.q(".upb")), fill(w)]).toEqual(["100%", GREEN]);
    expect(words(w.q(".upl"))).toBe("30 %Shutdown starts");
  });

  it("moves power into the battery while it charges", async () => {
    const w = await hero({}, { "binary_sensor.charging": "on", "sensor.charge": ["61", of("%")] });
    expect(w.all(".hxr")).toHaveLength(3);
    expect(w.all(".hxp").at(-1)?.getAttribute("d")).toMatch(/V106$/);
  });

  it("cuts the mains off and feeds the load from the battery while it runs on it", async () => {
    const w = await hero({}, { "binary_sensor.cut": "on", "sensor.charge": ["82", of("%")] });
    expect(words(w.q(".upt"))).toMatch(/^The battery lasts49minShutdown starts in about/);
    expect(w.q(".upt").classList.contains("cut")).toBe(true);
    expect(words(w.q(".upm"))).toBe("MainsNo power");
    expect(w.all(".hxp").map((p) => p.getAttribute("stroke"))).toEqual([
      RED,
      "#4a5563",
      AMBER,
      AMBER,
    ]);
    expect(fill(w)).toBe(AMBER);
  });

  it("draws the battery red near its limit, and in the colour of a fault that marks it", async () => {
    const worn = { entity: "binary_sensor.worn", text: "Worn", marks: "sensor.charge" };
    const w = await hero({ faults: [worn] }, { "sensor.charge": ["44", of("%")] });
    expect(fill(w)).toBe(RED);
    w.set({ "sensor.charge": ["100", of("%")], "binary_sensor.worn": "on" });
    expect(fill(w)).toBe("#ffcf5c");
    const w2 = await hero(
      { faults: [{ ...worn, level: "critical" }] },
      { "binary_sensor.worn": "on" },
    );
    expect(fill(w2)).toBe(RED);
  });

  it("takes its limits and nominal power as numbers, and a measured power before one worked out", async () => {
    const w = await hero(
      {
        low_battery: 50,
        low_runtime: 10,
        nominal_power: 1000,
        power: "sensor.power",
        load: undefined,
      },
      { "sensor.power": ["250", of("W")] },
    );
    expect(words(w.q(".upt"))).toContain("about 25 min");
    expect(words(w.q(".upr"))).toBe("250W25 % of 1,000 W");
    expect(w.q(".upo").getAttribute("stroke-dasharray")).toBe("25 100");
  });

  it("shows the load in % where no power can be worked out", async () => {
    const w = await hero({ nominal_power: undefined });
    expect(words(w.q(".upr"))).toBe("16%");
  });

  it("opens each number's own entity", async () => {
    const w = await hero();
    const more = vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);
    for (const b of w.all(".hxa button, .hx button")) b.click();
    expect(more.mock.calls.map((c) => c[0])).toEqual([
      "sensor.runtime",
      "sensor.in",
      "sensor.low",
      "sensor.charge",
      "sensor.load",
      "sensor.out",
    ]);
  });

  it("is grey with dashes when nothing of it can be reached", async () => {
    const w = await hero(
      {},
      Object.fromEntries(Object.keys(normal).map((k) => [k, "unavailable"])),
    );
    expect(w.all(".hxr, .upf, .upd, .upo, .upt em")).toHaveLength(0);
    expect(w.all(".hxp").every((p) => p.getAttribute("stroke") === "#3a4552")).toBe(true);
    expect(w.all(".upt b, .upm b, .upb, .upr b, .hxq em").map(words)).toEqual(Array(5).fill("–"));
  });

  it("says nothing of the shutdown while how long the battery lasts is not known", async () => {
    const w = await hero({}, { "sensor.runtime": "unavailable", "sensor.charge": "unavailable" });
    expect(words(w.q(".upt b"))).toBe("–");
    expect(w.all(".upt em")).toHaveLength(0);
  });

  it("draws the power grey and still while it is not known whether it runs on battery", async () => {
    const w = await hero({}, { "binary_sensor.cut": "unavailable" });
    expect(w.all(".hxr")).toHaveLength(0);
    expect(w.all(".hxp").every((p) => p.getAttribute("stroke") === "#4a5563")).toBe(true);
    expect(w.q(".upm").getAttribute("style")).toContain("--c:#4a5563");
    expect(words(w.q(".upm"))).toBe("Mains231 V");
    w.set({ "binary_sensor.cut": "off" });
    expect(w.all(".hxr")).toHaveLength(2);
  });

  it("does not say there is no mains while a condition that is negative cannot be read", async () => {
    const entity = "binary_sensor.cut";
    for (const q of [
      { condition: "state", entity, state_not: "off" },
      { condition: "not", conditions: [{ condition: "state", entity, state: "off" }] },
    ]) {
      const w = await hero({ on_battery_if: [q] }, { [entity]: "unavailable" });
      expect(w.all(".upm.cut")).toHaveLength(0);
      expect(w.all(".hxr")).toHaveLength(0);
    }
  });

  it("works out a power in kW, without a load of its own", async () => {
    const kw = { "sensor.power": ["0.13", of("kW")], "sensor.size": ["0.81", of("kW")] } as const;
    const w = await hero(
      { load: undefined, power: "sensor.power", nominal_power: "sensor.size" },
      kw,
    );
    expect(words(w.q(".upr"))).toBe("130W16 % of 810 W");
    const va = await hero({ power: "sensor.power" }, { "sensor.power": ["150", of("VA")] });
    expect(words(va.q(".upr b"))).toBe("150VA");
  });

  it("is read out as the battery's charge", async () => {
    const w = await hero({}, { "sensor.charge": ["80", of("%")] });
    expect(w.q(".upb").getAttribute("aria-label")).toBe("Battery: 80%");
    w.set({ "sensor.charge": "unavailable" });
    expect(w.q(".upb").getAttribute("aria-label")).toBe("Battery: –");
    expect(w.q(".upr").hasAttribute("aria-label")).toBe(false);
  });

  it("looks for what it cannot read inside conditions that hold others too", async () => {
    const on_battery_if = [
      {
        condition: "or",
        conditions: [{ condition: "state", entity_id: "binary_sensor.cut", state: "on" }],
      },
    ];
    const w = await hero({ on_battery_if }, { "binary_sensor.cut": "unavailable" });
    expect(w.all(".hxr")).toHaveLength(0);
  });

  it("leaves out what it is not given", async () => {
    const w = await hero({
      low_battery: undefined,
      low_runtime: undefined,
      runtime: undefined,
      input_voltage: undefined,
      output_voltage: undefined,
    });
    expect(w.all(".upt, .upl, .upd, .hxq, .upm b")).toHaveLength(0);
  });

  it("has room for more words on a wide window", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(530);
    const w = await hero({}, { "binary_sensor.cut": "on" });
    expect(w.q(".upe").style.width).toBe("190px");
    expect(words(w.q(".upm"))).toBe("MainsNo power");
  });
});

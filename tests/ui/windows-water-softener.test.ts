import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 2, 12, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const words = (e: Element): string => e.textContent.replace(/\s+/g, " ").trim();
const at = (day: number, h: number): string => new Date(2026, 5, day, h, 43).toISOString();
const normal: Record<string, StateSpec> = {
  "sensor.in": "9",
  "sensor.out": "3",
  "sensor.flow": ["0.482", { unit_of_measurement: "m³/h" }],
  "sensor.one": ["650", { unit_of_measurement: "L" }],
  "sensor.two": ["2000", { unit_of_measurement: "L" }],
  "sensor.r1": at(2, 4),
  "sensor.r2": at(1, 4),
  "sensor.salt": ["76", { unit_of_measurement: "%" }],
  "sensor.days": "118",
  "binary_sensor.fault": "off",
};
const empty = (entity: string): unknown => [{ condition: "numeric_state", entity, below: 1 }];
const unit = {
  hardness_in: "sensor.in",
  hardness_out: "sensor.out",
  hardness_unit: "°dH",
  flow: "sensor.flow",
  full: 1300,
  columns: [
    { remaining: "sensor.one", regenerated: "sensor.r1", regenerating_if: empty("sensor.one") },
    { remaining: "sensor.two", regenerated: "sensor.r2", regenerating_if: empty("sensor.two") },
  ],
  salt: "sensor.salt",
  salt_days: "sensor.days",
};
const show = (
  x: Readonly<Record<string, unknown>> = {},
  states: Readonly<Record<string, StateSpec>> = {},
): Promise<Opened> =>
  open(
    { w: { hero: { type: "water_softener", ...unit, ...x } } },
    { ...normal, ...states },
    {
      more: { locale: { language: "en", time_format: "24" } },
    },
  );
const pipes = (w: Opened): (string | null)[] => w.all(".hxp").map((p) => p.getAttribute("stroke"));
const HARD = "#8fa3bd";
const SOFT = "#4db4ff";
const SALT = "#f2b45c";
const STILL = "#4a5563";

describe("the water softener hero", () => {
  it("shows the water in and out, its flow in litres an hour, the columns and the salt", async () => {
    const w = await show();
    expect(w.all(".wsl").map(words)).toEqual([
      "In from the waterworks9°dH",
      "Water is running482L/h",
      "Out to the house3°dH",
    ]);
    expect(w.all(".wsv").map(words)).toEqual([
      "Column 1650LleftRegeneratedtoday 04:43",
      "Column 22,000LleftRegeneratedyesterday 04:43",
      "Salt76%lasts about118 days",
    ]);
    // half full, and never over the top
    expect(w.all(".wsf").map((r) => r.getAttribute("height"))).toEqual(["68", "136"]);
    expect(pipes(w)).toEqual([HARD, HARD, SOFT, SOFT, STILL, STILL]);
  });

  it("stands still while no water is used", async () => {
    const w = await show({}, { "sensor.flow": ["0", { unit_of_measurement: "m³/h" }] });
    expect(words(w.all(".wsl")[1] ?? w.sheet)).toBe("No water used0L/h");
    expect(w.all(".hxr")).toHaveLength(0);
  });

  it("carries the water through the other column while one regenerates", async () => {
    const w = await show({}, { "sensor.one": "0" });
    expect(words(w.q(".wsv"))).toMatch(/^Column 1Regeneratingsince \d\d:\d\d$/);
    expect(pipes(w)).toEqual([STILL, HARD, STILL, SOFT, SALT, STILL]);
    expect(w.all(".wsg")).toHaveLength(1);
  });

  it("says nothing of since when where what is left is not measured", async () => {
    const columns = [{ regenerating_if: empty("sensor.one") }];
    const w = await show({ columns }, { "sensor.one": "0" });
    expect(words(w.q(".wsv"))).toBe("Column 1Regenerating");
  });

  it("shows what is left in its own unit, and fills the column by it", async () => {
    const gallons = { unit_of_measurement: "gal" };
    const w = await show(
      { full: "sensor.full" },
      { "sensor.one": ["171.7", gallons], "sensor.full": ["1300", { unit_of_measurement: "L" }] },
    );
    expect(words(w.q(".wsv b"))).toBe("172gal");
    const bare = await show({}, { "sensor.one": ["958", {}] });
    expect(words(bare.q(".wsv b"))).toBe("958L");
    expect(Math.round(Number(w.q(".wsf").getAttribute("height")))).toBe(68);
  });

  it("has one column where only one is given, and no more than two", async () => {
    const one = await show({ columns: [{ name: "Resin", remaining: "sensor.one" }] });
    expect(one.all(".wsv").map(words)).toEqual(["Resin650Lleft", "Salt76%lasts about118 days"]);
    const three = await show({ columns: [...unit.columns, { remaining: "sensor.in" }] });
    expect(three.all(".wsf")).toHaveLength(2);
  });

  it("marks the salt and a column in the colour of their faults", async () => {
    const salt = { entity: "sensor.salt", below: 20, text: "Fill up", marks: "sensor.salt" };
    const motor = {
      entity: "binary_sensor.fault",
      level: "critical",
      text: "Motor",
      marks: "sensor.one",
      marks_text: "Not responding",
    };
    const w = await show(
      { faults: [salt, motor] },
      { "sensor.salt": "18", "binary_sensor.fault": "on" },
    );
    expect(words(w.q(".wsv.hxcrit"))).toContain("650LNot responding");
    expect(words(w.q(".wsv.hxwarn"))).toContain("18%");
    expect(w.sheet.innerHTML).toContain('stroke="#ff5a4f"');
    expect(w.sheet.innerHTML).toContain('stroke="#ffcf5c"');
  });

  it("says the salt is used up, and no days where they are not known", async () => {
    const w = await show({}, { "sensor.salt": "0" });
    expect(words(w.q(".salt"))).toBe("Salt0%used up");
    w.set({ "sensor.salt": "50", "sensor.days": "unknown" });
    expect(words(w.q(".salt"))).toBe("Salt50%");
  });

  it("is grey, with a dash for what cannot be read", async () => {
    const w = await show(
      {},
      Object.fromEntries(Object.keys(normal).map((id) => [id, "unavailable"])),
    );
    expect(w.all(".wsl").map(words)).toEqual([
      "In from the waterworks–",
      "Flow now–",
      "Out to the house–",
    ]);
    expect(w.all(".wsv").map(words)).toEqual(["Column 1–", "Column 2–", "Salt–"]);
    expect(new Set(pipes(w))).toEqual(new Set(["#3a4552"]));
  });

  it("keeps a flow's own unit where it is not one the card knows", async () => {
    const w = await show({}, { "sensor.flow": ["5", { unit_of_measurement: "gpm" }] });
    expect(words(w.all(".wsl")[1] ?? w.sheet)).toBe("Water is running5gpm");
    w.set({ "sensor.flow": "5" });
    expect(words(w.all(".wsl")[1] ?? w.sheet)).toBe("Water is running5");
  });

  it("takes the hardness's own unit, or none, and the full mark from an entity", async () => {
    const w = await show(
      { hardness_unit: undefined, full: "sensor.full" },
      { "sensor.in": ["9", { unit_of_measurement: "°dH" }], "sensor.full": "1300" },
    );
    expect(words(w.q(".wsl"))).toBe("In from the waterworks9°dH");
    expect(words(w.q(".wsl.r"))).toBe("Out to the house3");
    expect(w.q(".wsf").getAttribute("height")).toBe("68");
  });

  it("leaves out what it is not given", async () => {
    const w = await open({ w: { hero: { type: "water_softener" } } });
    expect(w.all(".wsl, .wsv, .hxp")).toHaveLength(0);
  });

  it("has wider columns where there is room", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(520);
    const w = await show();
    expect(w.q(".wsv").style.width).toBe("126px");
  });
});

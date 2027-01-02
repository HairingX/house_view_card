import { afterEach, describe, expect, it, vi } from "vitest";
import { open, type Opened, type OpenOptions } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const HOT = "#f2a04c";
const words = (e: Element): string => e.textContent.replace(/\s+/g, " ").trim();
const climate = (now: number, target: number, action = "idle"): StateSpec => [
  "heat",
  { current_temperature: now, temperature: target, hvac_action: action },
];
const normal: Record<string, StateSpec> = {
  "climate.a": climate(21, 20),
  "climate.b": climate(19.5, 21, "heating"),
  "climate.c": climate(22, 22),
  "sensor.floor": "23.4",
  "sensor.water": "38.9",
  "sensor.wanted": "39.5",
  "binary_sensor.pump": "on",
  "sensor.why": "floor_temp",
  "sensor.state": "idle",
  "binary_sensor.fault": "off",
};
const floor = {
  water: { temperature: "sensor.water", target: "sensor.wanted", pump: "binary_sensor.pump" },
  rooms: [
    { entity: "climate.a", label: "Hall", floor: "sensor.floor", held_back: "sensor.state" },
    { entity: "climate.b", label: "Bath", icon: "mdi:shower" },
    { entity: "climate.c", label: "Office" },
  ],
};
const show = (
  x: Readonly<Record<string, unknown>> = {},
  states: Readonly<Record<string, StateSpec>> = {},
  window: Readonly<Record<string, unknown>> = {},
  o: OpenOptions = {},
): Promise<Opened> =>
  open(
    { w: { hero: { type: "floor_heating", ...floor, ...x }, ...window } },
    { ...normal, ...states },
    o,
  );
const tiles = (w: Opened): string[] => w.all(".fhr").map(words);

describe("the floor heating hero", () => {
  it("shows the water and every room in the order of the YAML", async () => {
    const w = await show();
    expect(tiles(w)).toEqual([
      "Water out38.9° Target 39.5°Pump running",
      "Hall21.0° Target 20.0°Floor 23.4°",
      "Bath19.5° Target 21.0°",
      "Office22.0° Target 22.0°",
    ]);
    expect(
      w.all(".fhr").map((e) => /(left|right):0/.exec(e.style.cssText.replace(/ /g, ""))?.[1]),
    ).toEqual(["left", "left", "right", "right"]);
  });

  it("moves the water to the last room that heats, and round each that does", async () => {
    const w = await show();
    const hot = w.all(".hxp").filter((p) => p.getAttribute("stroke") === HOT);
    expect(hot).toHaveLength(2);
    expect(w.all(".fhl")).toHaveLength(1);
    expect(w.all(".on").map(words)).toEqual(["Bath19.5° Target 21.0°"]);
    w.set({ "climate.b": climate(21, 21), "climate.a": climate(19, 20, "heating") });
    expect(w.all(".fhl")).toHaveLength(1);
    w.set({ "climate.a": climate(21, 20) });
    expect(w.all(".hxr")).toHaveLength(0);
    expect(w.all(".hot")).toHaveLength(0);
  });

  it("says how many rooms heat where the window's own status says nothing", async () => {
    const w = await show();
    const line = (): string => words(w.q(".pnst"));
    expect(line()).toBe("Heating 1 of 3 rooms");
    w.set({ "climate.b": climate(21, 21) });
    expect(line()).toBe("All rooms are warm enough");
    w.set({ "climate.a": "unavailable", "climate.b": "unavailable", "climate.c": "unavailable" });
    expect(w.sheet.textContent).not.toContain("warm enough");
    const own = await show({}, {}, { status: [{ entity: "binary_sensor.pump", text: "Away" }] });
    expect(words(own.q(".pnst"))).toBe("Away");
  });

  it("says all are warm enough only where every room is on and says so", async () => {
    const line = async (
      states: Readonly<Record<string, StateSpec>>,
      x: Readonly<Record<string, unknown>> = {},
    ): Promise<string> =>
      words((await show(x, { "climate.b": climate(21, 21), ...states })).q(".pnst"));
    const held = { rooms: floor.rooms.map((r) => ({ ...r, held_back: "sensor.state" })) };
    const waits = { "sensor.state": "blocked_heating" };
    expect(await line({})).toBe("All rooms are warm enough");
    expect(await line(waits, held)).toBe("3 rooms are waiting for heat");
    expect(await line(waits)).toBe("1 room is waiting for heat");
    expect(await line({ "climate.a": "unavailable" })).toBe("No rooms are heating");
    expect(await line({ "climate.a": ["off", { current_temperature: 12 }] })).toBe(
      "No rooms are heating",
    );
  });

  it("gives its words a line each on the smallest phones", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(274);
    const w = await show();
    expect(w.all(".fhr.small")).toHaveLength(4);
    expect(w.q(".fhr").style.height).toBe("78px");
    expect(w.all(".hxt.small")).toHaveLength(1);
  });

  it("does not say all are warm enough where what says so cannot be read", async () => {
    const still = { "climate.a": climate(17, 21), "climate.b": climate(21, 21) };
    const line = async (rooms: unknown, more: Readonly<Record<string, StateSpec>> = {}) =>
      words((await show({ rooms }, { ...still, ...more })).q(".pnst"));
    const a = { entity: "climate.a", heating: { entity: "sensor.state", is: "heating" } };
    expect(await line([a], { "sensor.state": "idle" })).toBe("All rooms are warm enough");
    expect(await line([a], { "sensor.state": "unavailable" })).toBe("No rooms are heating");
    const held = { entity: "climate.b", held_back: "sensor.state" };
    expect(await line([held], { "sensor.state": "unavailable" })).toBe("No rooms are heating");
    const silent = { "climate.a": ["heat", { current_temperature: 17, temperature: 21 }] } as const;
    expect(await line([{ entity: "climate.a" }], silent)).toBe("No rooms are heating");
  });

  it("gives a long name two lines also where the words stand side by side", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(344);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.style.whiteSpace === "normal" ? 344 : 2000;
    });
    const { whiteSpace, lineHeight } = (await show()).q(".fhr:not(.w) .fhn > span").style;
    expect([whiteSpace, lineHeight]).toEqual(["normal", "1.1"]);
  });

  it("counts a room as it draws it", async () => {
    const faults = [
      { entity: "binary_sensor.fault", text: "Dead", level: "critical", marks: "climate.b" },
    ];
    const w = await show({ faults }, { "binary_sensor.fault": "on" });
    expect(w.all(".fhr.on")).toHaveLength(0);
    expect(words(w.q(".pnst"))).toBe("No rooms are heating");
  });

  it("has each room's icon from its area, as it is now, and none where the area has none", async () => {
    const rooms = [
      { entity: "climate.a", icon: "mdi:own" },
      { entity: "climate.a" },
      { entity: "climate.b" },
      { entity: "climate.c" },
    ];
    const registry = {
      entities: {
        "climate.a": { area_id: "hall", device_id: "d" },
        "climate.b": { device_id: "d" },
        "climate.c": { area_id: "office" },
      },
      devices: { d: { area_id: "bath" } },
    };
    const areas = { hall: { icon: "mdi:hall" }, bath: { icon: "mdi:bath" }, office: {} };
    const w = await show({ rooms }, {}, {}, { more: { ...registry, areas } });
    const icons = (): (string | null | undefined)[] =>
      w
        .all(".fhr:not(.w) .fhn")
        .map((e) => e.querySelector("ha-icon, img, .wic, svg")?.getAttribute("icon"));
    expect(icons()).toEqual(["mdi:own", "mdi:hall", "mdi:bath", undefined]);
    expect(w.all(".fhr:not(.w) .fhn")[3]?.children).toHaveLength(2);
    // only the area changes, no state
    const hass = w.card._hass;
    if (!hass) throw new Error("the card has no Home Assistant");
    w.card.hass = {
      ...hass,
      areas: { ...areas, office: { icon: "mdi:desk" } },
    };
    expect(icons()[3]).toBe("mdi:desk");
  });

  it("says why a room is held back, or that it waits", async () => {
    const rooms = [{ ...floor.rooms[0], reason: "sensor.why" }];
    const reasons = { floor_temp: "Warm floor" };
    const w = await show({ rooms, reasons }, { "sensor.state": "blocked_heating" });
    expect(words(w.q(".wait"))).toBe("Hall21.0° Warm floor");
    w.set({ "sensor.why": "other" });
    expect(words(w.q(".wait"))).toBe("Hall21.0° Waiting");
    const bare = await show({}, { "sensor.state": "blocked_heating" });
    expect(words(bare.q(".wait"))).toBe("Hall21.0° Waiting");
  });

  it("marks a room in place of its second line, and takes a critical one's temperature away", async () => {
    const fault = { entity: "binary_sensor.fault", text: "Battery", marks: "climate.b" };
    const on = { "binary_sensor.fault": "on" };
    const low = await show({ faults: [{ ...fault, marks_text: "Low battery" }] }, on);
    expect(words(low.q(".hxwarn.fhr"))).toBe("Bath19.5° Low battery");
    expect(low.all(".fhl")).toHaveLength(1);
    const bad = await show(
      { faults: [{ ...fault, level: "critical", marks_text: "Silent", marks_icon: "mdi:x" }] },
      on,
    );
    expect(words(bad.q(".hxcrit.fhr"))).toBe("Bath– Silent");
    expect(bad.all(".fhl")).toHaveLength(0);
    const plain = await show(
      { faults: [{ ...fault, level: "critical", marks_text: "Silent" }] },
      on,
    );
    expect(plain.q(".say ha-icon").getAttribute("icon")).toBe("mdi:alert");
    const mute = await show({ faults: [fault] }, on);
    expect(words(mute.q(".hxwarn.fhr"))).toBe("Bath19.5° Target 21.0°");
  });

  it("is grey, with a dash for what cannot be read", async () => {
    const off: Record<string, StateSpec> = {};
    for (const id of Object.keys(normal))
      off[id] = ["unavailable", { current_temperature: 20, temperature: 21 }];
    const w = await show({}, off);
    expect(tiles(w)).toEqual([
      "Water out– Target –Pump –",
      "Hall– Target –Floor –",
      "Bath– Target –",
      "Office– Target –",
    ]);
    expect(new Set(w.all(".hxp").map((p) => p.getAttribute("stroke")))).toEqual(
      new Set(["#3a4552"]),
    );
  });

  it("starts at the top without the water, and shows only what it is given of it", async () => {
    const w = await show({ water: undefined });
    expect(w.all(".fhr.w")).toHaveLength(0);
    expect(w.q(".hxp").getAttribute("d")).toMatch(/^M\d+ 0V/);
    const some = await show(
      { water: { temperature: "sensor.water", label: "Supply", icon: "mdi:water" } },
      { "binary_sensor.pump": "off" },
    );
    expect(words(some.q(".fhr.w"))).toBe("Supply38.9°");
    const pump = await show(
      { water: { pump: "binary_sensor.pump" } },
      { "binary_sensor.pump": "off" },
    );
    expect(words(pump.q(".fhr.w"))).toBe("Water out– Pump stopped");
  });

  it("draws nothing for a hero without rooms or water", async () => {
    const w = await show({ water: undefined, rooms: [{ label: "x" }] });
    expect(w.all(".fhr, .hxp")).toHaveLength(0);
  });

  it("has larger tiles where there is room", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(520);
    const w = await show();
    expect(w.all(".fhr.wide")).toHaveLength(4);
  });

  it("opens a room's own window, else Home Assistant's dialog", async () => {
    const w = await show(
      {},
      {},
      {},
      {
        config: {
          tabs: [{ id: "a", items: [{ type: "climate", climate: ["climate.b"], at: [0.5, 0.5] }] }],
        },
      },
    );
    const openClimate = vi.spyOn(w.card.windows, "openClimate").mockResolvedValue(undefined);
    const more = vi.spyOn(w.card, "_moreInfo").mockReturnValue(undefined);
    w.all(".fhr")[1]?.click();
    expect(more).toHaveBeenCalledWith("climate.a");
    w.all(".fhr")[2]?.click();
    expect(openClimate).toHaveBeenCalledOnce();
  });
});

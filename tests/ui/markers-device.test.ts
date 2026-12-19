import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { fakeHass, type StateSpec } from "../fixtures/hass.ts";
import { fakeWin, find, findAll, hold, moreInfos, tabOf, tap } from "../fixtures/markers.ts";
import type { EntityEntry } from "../../src/core/hass.ts";
import { readWindow } from "../../src/config/windows.ts";
import * as press from "../../src/ui/press.ts";

const AT = [0.5, 0.5];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const STATES: Record<string, StateSpec> = {
  "switch.plug_power": ["on", { friendly_name: "Plug Power" }],
  "button.plug_restart": ["unknown", { friendly_name: "Plug Restart" }],
  "button.plug_identify": ["unknown", { friendly_name: "Plug" }],
  "sensor.plug_energy": ["12.5", { friendly_name: "Plug energy" }],
  "binary_sensor.plug_overheat": ["off", { friendly_name: "Overheat" }],
  "sensor.plug_signal": ["-60", {}],
  "sensor.plug_hidden": ["1", {}],
};

const ENTITIES: Record<string, EntityEntry> = {
  "switch.plug_power": { device_id: "plug" },
  "button.plug_restart": { device_id: "plug" },
  "button.plug_identify": { device_id: "plug" },
  "sensor.plug_energy": { device_id: "plug" },
  "binary_sensor.plug_overheat": { device_id: "plug" },
  "sensor.plug_signal": { device_id: "plug", entity_category: "diagnostic" },
  "sensor.plug_hidden": { device_id: "plug", hidden: true },
  "switch.loose": { device_id: "nowhere" },
};

async function plug(config: Record<string, unknown> = {}, items: unknown[] = []) {
  const m = await mount({ ...tabOf(items), ...config }, STATES);
  const hass = fakeHass(STATES, {
    entities: ENTITIES,
    devices: { plug: { name: "Plug", name_by_user: null } },
  });
  m.card.hass = hass;
  return { card: m.card, hass };
}

function rows(card: Parameters<typeof find>[0]): Record<string, HTMLElement> {
  const out: Record<string, HTMLElement> = {};
  for (const b of findAll(card, ".devl .devr")) {
    const label = b.querySelector("span")?.firstChild?.nodeValue ?? "";
    out[label] = b;
  }
  return out;
}

/** What the key function of a window's options gives, or null without one. */
function keyOf(o: unknown): unknown {
  if (typeof o !== "object" || o === null || !("key" in o) || typeof o.key !== "function")
    return null;
  return Reflect.apply(o.key, o, []) as unknown;
}

describe("a device's window", () => {
  it("lists its entities under their headings, named without the device's name", async () => {
    const m = await plug();
    m.card.device.open("switch.plug_power");
    expect(find(m.card, ".sheet h3").textContent).toContain("Plug");
    expect(findAll(m.card, ".devl h5.devh").map((h) => h.textContent)).toEqual([
      "Controls",
      "Commands",
      "Status",
      "Settings and diagnostics",
    ]);
    expect(Object.keys(rows(m.card))).toEqual([
      "Power",
      "Plug",
      "Restart",
      "energy",
      "Overheat",
      "sensor.plug_signal",
    ]);
    const r = rows(m.card);
    expect(r.Power?.querySelector("b")?.textContent).toBe("on");
    expect(r.Restart?.querySelector("b")?.textContent).toBe("Hold");
    expect(r.Plug?.querySelector("b")?.textContent).toBe("Run");
    expect(r.Restart?.classList.contains("risky")).toBe(true);
    expect(r.Power?.classList.contains("act")).toBe(true);
    expect(r.energy?.classList.contains("act")).toBe(false);
    expect(r.Overheat?.querySelector(".sn")?.textContent).toMatch(/^since /);
    expect(r.energy?.querySelector(".sn")?.textContent).toBe("");
  });

  it("switches a switch and presses a button on a tap, and opens the dialog of the rest", async () => {
    const m = await plug();
    const ids = moreInfos(m.card);
    m.card.device.open("switch.plug_power");
    const r = rows(m.card);
    const ok = vi.spyOn(press, "answer");
    for (const name of ["Power", "Plug", "Restart", "energy"]) {
      const b = r[name];
      if (b) tap(b);
    }
    expect(m.hass.calls).toEqual([
      { domain: "homeassistant", service: "toggle", data: { entity_id: "switch.plug_power" } },
      { domain: "button", service: "press", data: { entity_id: "button.plug_identify" } },
    ]);
    expect(ok).toHaveBeenCalledTimes(2);
    expect(ids).toEqual(["button.plug_restart", "sensor.plug_energy"]);
  });

  it("runs a risky command only on a hold, and opens the dialog of the rest on a hold", async () => {
    const m = await plug();
    const ids = moreInfos(m.card);
    m.card.device.open("switch.plug_power");
    const r = rows(m.card);
    vi.useFakeTimers();
    for (const name of ["Restart", "Power"]) {
      const b = r[name];
      if (b) hold(b);
    }
    expect(m.hass.calls).toEqual([
      { domain: "button", service: "press", data: { entity_id: "button.plug_restart" } },
    ]);
    expect(ids).toEqual(["switch.plug_power"]);
  });

  it("takes a hold for what ui.hold_to_press names", async () => {
    const m = await plug({ ui: { hold_to_press: "identify" } });
    m.card.device.open("switch.plug_power");
    const r = rows(m.card);
    expect(r.Plug?.classList.contains("risky")).toBe(true);
    expect(r.Restart?.classList.contains("risky")).toBe(false);
  });

  it("runs nothing Home Assistant cannot reach, and shows it unavailable", async () => {
    const m = await plug();
    m.card.device.open("switch.plug_power");
    const down = fakeHass(
      { ...STATES, "switch.plug_power": "unavailable" },
      { entities: ENTITIES, devices: { plug: { name: "Plug" } } },
    );
    m.card.hass = down;
    m.card.windows.redraw();
    const r = rows(m.card);
    const power = r["switch.plug_power"];
    if (!power) throw new Error("no row");
    expect(power.classList.contains("na")).toBe(true);
    expect(power.querySelector("b")?.textContent).toBe("Unavailable");
    tap(power);
    expect(down.calls).toEqual([]);
  });

  it("keeps its rows while Home Assistant is gone", async () => {
    const m = await plug();
    m.card.device.open("switch.plug_power");
    const before = find(m.card, ".devl").innerHTML;
    m.card.windows.redraw();
    m.card._hass = undefined;
    m.card.windows.redraw();
    expect(find(m.card, ".devl").innerHTML).toBe(before);
  });

  it("folds its settings away when it has many entities", async () => {
    const many: Record<string, StateSpec> = { ...STATES };
    const ents: Record<string, EntityEntry> = { ...ENTITIES };
    for (let i = 0; i < 4; i++) {
      many[`number.plug_level_${String(i)}`] = "1";
      ents[`number.plug_level_${String(i)}`] = { device_id: "plug", entity_category: "config" };
    }
    const m = await mount(tabOf([]), many);
    m.card.hass = fakeHass(many, { entities: ents, devices: { plug: { name_by_user: "Socket" } } });
    m.card.device.open("switch.plug_power");
    expect(find(m.card, "details.devg summary").textContent).toBe("Settings and diagnostics");
    expect(find(m.card, "details.devg").querySelectorAll(".devr")).toHaveLength(5);
    expect(find(m.card, ".sheet h3").textContent).toContain("Socket");
  });

  it("lists first what ui.device_first names, in its order, a setting there not folded", async () => {
    const many: Record<string, StateSpec> = { ...STATES };
    const ents: Record<string, EntityEntry> = { ...ENTITIES };
    for (let i = 0; i < 4; i++) {
      many[`number.plug_level_${String(i)}`] = "1";
      ents[`number.plug_level_${String(i)}`] = { device_id: "plug", entity_category: "config" };
    }
    const m = await mount(
      { ...tabOf([]), ui: { device_first: ["number.plug_level_2", "sensor.plug_energy"] } },
      many,
    );
    m.card.hass = fakeHass(many, { entities: ents, devices: { plug: { name: "Plug" } } });
    m.card.device.open("switch.plug_power");
    const all = findAll(m.card, ".devl .devr").map(
      (b) => b.querySelector("span")?.firstChild?.nodeValue,
    );
    expect(all.slice(0, 3)).toEqual(["number.plug_level_2", "energy", "Power"]);
    expect(findAll(m.card, ".devl > h5.devh")[0]?.textContent).toBe("Controls");
    expect(find(m.card, "details.devg").querySelectorAll(".devr")).toHaveLength(4);
    expect(find(m.card, "details.devg").textContent).not.toContain("number.plug_level_2");
  });

  it("is read-only for what must stay on: only what it reports opens its dialog", async () => {
    const m = await plug({}, [
      { type: "entity", entity: "switch.plug_power", at: AT, tap_action: { action: "turn-on" } },
    ]);
    const ids = moreInfos(m.card);
    m.card.device.open("switch.plug_power");
    expect(findAll(m.card, ".devl h5.devh").map((h) => h.textContent)).toEqual([
      "Switches",
      "Status",
      "Settings and diagnostics",
    ]);
    const r = rows(m.card);
    expect(r.Restart).toBeUndefined();
    const power = r.Power;
    const energy = r.energy;
    if (!power || !energy) throw new Error("no rows");
    expect(power.classList.contains("ro")).toBe(true);
    expect(power instanceof HTMLButtonElement && power.disabled).toBe(true);
    tap(energy);
    vi.useFakeTimers();
    hold(energy);
    expect(ids).toEqual(["sensor.plug_energy", "sensor.plug_energy"]);
    expect(m.hass.calls).toEqual([]);
  });

  it("without a device opens Home Assistant's dialog, but not when read-only", async () => {
    const m = await plug();
    const ids = moreInfos(m.card);
    m.card.device.open("switch.loose");
    m.card.device.open("switch.none");
    m.card.device.open("switch.loose", { readOnly: true });
    expect(ids).toEqual(["switch.loose", "switch.none"]);
    m.card._hass = undefined;
    m.card.device.open("switch.loose");
    expect(ids).toHaveLength(3);
    expect(findAll(m.card, ".devl")).toEqual([]);
  });
});

describe("the windows a thing opens", () => {
  it("is the window the YAML names, on the tab asked for", async () => {
    const m = await mount({ ...tabOf([]), windows: { pool: { title: "Pool" }, odd: "x" } });
    const open = fakeWin(m.card);
    await m.card.windows.openNamed("pool", "switch.pump");
    await m.card.windows.openNamed("pool", "switch.pump", "energy");
    await m.card.windows.openNamed("odd");
    expect(open.mock.calls).toEqual([
      [m.card, "pool", readWindow({ title: "Pool" }), "switch.pump", {}],
      [m.card, "pool", readWindow({ title: "Pool" }), "switch.pump", { tab: "energy" }],
      [m.card, "odd", undefined, undefined, {}],
    ]);
  });

  it("of a climate: its own window, or the one the YAML names", async () => {
    const m = await mount(
      tabOf([
        { type: "climate", climate: ["climate.a", "climate.b"], at: AT },
        { type: "climate", humidity: "sensor.hum", at: AT },
        { type: "climate", climate: "climate.c", at: AT, window: "heat" },
      ]),
    );
    const open = fakeWin(m.card);
    const [both, bare, named] = m.card.markers.climates.map((c) => c.it);
    if (!both || !bare || !named) throw new Error("no climates");
    await m.card.windows.openClimate(both, "week");
    await m.card.windows.openClimate(bare);
    await m.card.windows.openClimate(named);
    const [first, second, third] = open.mock.calls;
    expect(first?.slice(1, 4)).toEqual(["climate.a", expect.any(Object), "climate.a"]);
    expect(first?.[4]).toMatchObject({ tab: "week" });
    expect(second?.slice(1, 2)).toEqual([""]);
    expect(third?.slice(1, 4)).toEqual(["heat", undefined, "climate.c"]);
    const key = (call: unknown[] | undefined): ((k?: string | null) => string) => {
      const o: unknown = call?.[4];
      if (typeof o !== "object" || o === null || !("key" in o) || typeof o.key !== "function")
        throw new Error("no key");
      return o.key as (k?: string | null) => string;
    };
    expect(key(first)("b")).toBe("climate:climate.a:b");
    expect(key(first)(null)).toBe("climate:climate.a");
    expect(key(second)("b")).toBe("climate:undefined");
  });

  it("of a motion sensor: its own window, the one the YAML names, or none without a sensor", async () => {
    const m = await mount(
      tabOf([
        { type: "motion", occupancy: "binary_sensor.hall", at: AT },
        { type: "motion", sensors: ["binary_sensor.pir"], at: AT, window: "hall" },
      ]),
    );
    const open = fakeWin(m.card);
    const [own, named] = m.card.markers.motions.map((x) => x.mo);
    if (!own || !named) throw new Error("no motion");
    await m.card.windows.openMotion(own);
    await m.card.windows.openMotion(named);
    const bare = { ...own, sensors: [] };
    Reflect.deleteProperty(bare, "occupancy");
    await m.card.windows.openMotion(bare);
    expect(open).toHaveBeenCalledTimes(2);
    const [first, second] = open.mock.calls;
    expect(first?.slice(1, 4)).toEqual([
      "binary_sensor.hall",
      expect.any(Object),
      "binary_sensor.hall",
    ]);
    const o: unknown = first?.[4];
    expect(keyOf(o)).toBe("motion:binary_sensor.hall");
    expect(second?.slice(1, 4)).toEqual(["hall", undefined, "binary_sensor.pir"]);
  });

  it("of a thing's history: its on and off over its readings, and its device", async () => {
    const m = await mount(tabOf([]), { "switch.pump": ["on", { friendly_name: "Pump" }] });
    const open = fakeWin(m.card);
    await m.card.windows.openHistory("switch.pump", { history: ["sensor.flow"] }, false);
    await m.card.windows.openHistory(
      "switch.pump",
      { name: "Filter", history: { entities: "sensor.flow", hours: 48 } },
      true,
    );
    await m.card.windows.openHistory("switch.none", {}, false);
    const w = open.mock.calls.map((c): unknown => c[2]);
    expect(w[0]).toEqual(
      readWindow({
        title: "Pump",
        blocks: [
          { type: "switches", items: [{ entity: "switch.pump", label: "On" }] },
          {
            type: "history",
            entities: ["sensor.flow"],
            hours: undefined,
            periods: undefined,
            shade: { entity: "switch.pump", is: "on", label: "On" },
          },
          { type: "device", entity: "switch.pump", read_only: false },
        ],
      }),
    );
    expect(w[1]).toEqual(
      readWindow({
        title: "Filter",
        blocks: [
          {
            type: "history",
            entities: ["sensor.flow"],
            hours: 48,
            periods: undefined,
            shade: {
              entity: "switch.pump",
              is: "off",
              label: "Off",
              color: "#ff8a7a59",
              list: true,
            },
          },
          { type: "device", entity: "switch.pump", read_only: true },
        ],
      }),
    );
    expect(w[2]).toMatchObject({ title: "switch.none" });
    expect(open.mock.calls[0]?.[1]).toBe("history:switch.pump");
    const o: unknown = open.mock.calls[0]?.[4];
    expect(keyOf(o)).toBe("history:switch.pump");
  });
});

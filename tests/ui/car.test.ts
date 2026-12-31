import { afterEach, describe, expect, it, vi } from "vitest";
import type { Yaml } from "../../src/core/values.ts";
import type { HouseView } from "../../src/ui/card.ts";
import { one, oneOf } from "../../src/ui/ev/dom.ts";
import { mount, type Mounted } from "../fixtures/card.ts";
import { entity, type StateSpec } from "../fixtures/hass.ts";
import * as press from "../../src/ui/press.ts";

const ON = "2026-03-01T10:00:00Z";

/** A car with every part the pane can show. */
const CAR: Yaml = {
  name: "Zoe",
  battery: "sensor.zoe_battery",
  range: "sensor.zoe_range",
  target: "number.zoe_limit",
  charging_state: "sensor.zoe_state",
  charging_power: "sensor.zoe_power",
  plugged: "binary_sensor.zoe_plug",
  remaining: "sensor.zoe_remaining",
  battery_kwh: "sensor.zoe_kwh",
  charging_rate: "sensor.zoe_rate",
  climate: "climate.zoe",
  climate_ready: "sensor.zoe_ready",
  outside_temperature: "sensor.zoe_outside",
  location: "device_tracker.zoe",
  mileage: "sensor.zoe_odo",
  inspection: "sensor.zoe_inspection",
  updated: "sensor.zoe_updated",
  cable_lock: "lock.zoe_cable",
  locked: "lock.zoe",
  software: "sensor.zoe_software",
  reachable: "binary_sensor.zoe_online",
  image_lift: 12,
  doors: {
    door_front_left: "binary_sensor.zoe_door_fl",
    window_front_left: "binary_sensor.zoe_window_fl",
    trunk: "binary_sensor.zoe_trunk",
  },
  controls: [
    { entity: "switch.zoe_charging", kind: "charging" },
    "climate.zoe",
    { entity: "switch.zoe_defrost", kind: "defrost", icon: "mdi:flame", icon_off: "mdi:snowflake" },
    { entity: "switch.zoe_horn", tab: "car", label: "Horn" },
    "switch.zoe_gone",
  ],
  settings: [
    { title: "Care", tab: "charging", rows: ["switch.zoe_care"] },
    {
      rows: [
        { entity: "switch.zoe_unlock", label: "Auto unlock", icon: "mdi:lock" },
        "switch.zoe_off",
      ],
    },
  ],
  operation: {
    entity: "sensor.zoe_op",
    throttle: 30,
    entities: {
      "switch.zoe_charging": "charging",
      "switch.zoe_care": "care",
      "climate.zoe": "climate",
      "number.zoe_limit": "limit",
    },
  },
};

const STATES: Record<string, StateSpec> = {
  "sensor.zoe_battery": ["15", { unit_of_measurement: "%" }],
  "sensor.zoe_range": ["120", { unit_of_measurement: "km" }],
  "number.zoe_limit": ["80", { min: 50, max: 100, step: 10, unit_of_measurement: "%" }],
  "sensor.zoe_state": "charging",
  "sensor.zoe_power": ["7.4", { unit_of_measurement: "kW" }],
  "binary_sensor.zoe_plug": "on",
  "sensor.zoe_remaining": ["95", { unit_of_measurement: "min" }],
  "sensor.zoe_kwh": ["20.5", { unit_of_measurement: "kWh" }],
  "sensor.zoe_rate": "unavailable",
  "climate.zoe": ["heat_cool", { temperature: 21, min_temp: 16, max_temp: 29.5 }],
  "sensor.zoe_ready": "unknown",
  "sensor.zoe_outside": ["4.5", { unit_of_measurement: "°C" }],
  "device_tracker.zoe": "home",
  "zone.home": ["0", { friendly_name: "Our house" }],
  "sensor.zoe_odo": ["12345", { unit_of_measurement: "km" }],
  "sensor.zoe_inspection": ["30", { unit_of_measurement: "d" }],
  "sensor.zoe_updated": ON,
  "lock.zoe_cable": "unlocked",
  "lock.zoe": "locked",
  "sensor.zoe_software": "1.2",
  "binary_sensor.zoe_online": "on",
  "binary_sensor.zoe_door_fl": ["on", { friendly_name: "Zoe Door front left" }],
  "binary_sensor.zoe_window_fl": "off",
  "binary_sensor.zoe_trunk": "off",
  "switch.zoe_charging": "off",
  "switch.zoe_defrost": "on",
  "switch.zoe_horn": ["off", { friendly_name: "Zoe Horn" }],
  "switch.zoe_care": ["on", { friendly_name: "Zoe Battery care" }],
  "switch.zoe_unlock": "off",
  "switch.zoe_off": "unavailable",
  "sensor.zoe_op": ["completed_success", { request_id: "r0", operation: "charging" }],
};

interface Pane {
  readonly m: Mounted;
  readonly card: HouseView;
  readonly pane: HTMLElement;
  readonly draw: () => void;
  readonly more: ReturnType<typeof vi.fn>;
  readonly $: (sel: string) => HTMLElement;
  readonly $$: (sel: string) => HTMLElement[];
  /** Gives the card new states and draws the pane again. */
  readonly set: (changed: Record<string, StateSpec>) => void;
}

async function open(
  car: Yaml = CAR,
  states: Record<string, StateSpec> = STATES,
  i = 0,
): Promise<Pane> {
  const m = await mount({ tabs: [{ id: "a", name: "A", items: [] }], ev: { cars: [car] } }, states);
  const card = m.card;
  const more = vi.fn();
  card._moreInfo = more;
  vi.spyOn(press, "answer").mockImplementation(() => undefined);
  const pane = document.createElement("div");
  document.body.append(pane);
  const draw = card.ev.cars.pane(pane, car, i);
  draw();
  const $ = (sel: string): HTMLElement => one(pane, sel);
  const $$ = (sel: string): HTMLElement[] => [...pane.querySelectorAll<HTMLElement>(sel)];
  return {
    m,
    card,
    pane,
    draw,
    more,
    $,
    $$,
    set: (changed) => {
      m.set(changed);
      draw();
    },
  };
}

const tab = (p: Pane, t: string): void => {
  p.$(`.c7l[data-t="${t}"] b`).click();
};
const calls = (p: Pane) => p.m.hass.calls.map((c) => [c.domain, c.service, c.data]);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a car's pane", () => {
  it("says the car's name, charge, range and what it is doing", async () => {
    const p = await open();
    expect(p.$(".c3name").textContent).toBe("Zoe");
    expect(p.$(".car7").className).toBe("car3 car7 lifted on low");
    expect(p.$(".car7").style.getPropertyValue("--lift")).toBe("12px");
    expect(p.$(".c7sum b").textContent).toContain("15");
    expect(p.$(".c7bolt").hidden).toBe(false);
    expect(p.$(".c7upd").textContent).toMatch(/^Updated /);
    expect(p.$(".kt").textContent).toBe("80 %");
    expect(p.$(".c7bar").getAttribute("aria-valuenow")).toBe("80");
    expect(p.$(".c7say").textContent).not.toBe("");
  });

  it("shows the tabs that have something, in order, each saying how its part is", async () => {
    const p = await open();
    const tabs = p.$$(".c7l");
    expect(tabs.map((b) => b.dataset.t)).toEqual(["charging", "climate", "doors", "car"]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(tabs[0]?.classList.contains("c7go")).toBe(true);
    expect(tabs[0]?.querySelector("small")?.textContent).toBe("7.4 kW");
    expect(tabs[1]?.classList.contains("c3on")).toBe(true);
    expect(tabs[2]?.querySelector("small")?.textContent).toBe("Open");
    const badge = tabs[2]?.querySelector<HTMLElement>("em");
    expect(badge?.hidden).toBe(false);
    expect(badge?.textContent).toBe("1");
    expect(tabs[3]?.querySelector("small")?.textContent).toBe("Our house");
  });

  it("fills only the chosen tab, and keeps the choice for the car", async () => {
    const p = await open();
    expect(p.$('.c7sec[data-t="charging"]').hidden).toBe(false);
    expect(p.$('.c7sec[data-t="climate"]').hidden).toBe(true);
    tab(p, "climate");
    expect(p.$('.c7sec[data-t="climate"]').hidden).toBe(false);
    expect(p.card.ev.cars.tabs[0]).toBe("climate");
    p.$(".c7looks").click();
    expect(p.card.ev.cars.tabs[0]).toBe("climate");
    const again = document.createElement("div");
    document.body.append(again);
    p.card.ev.cars.pane(again, CAR, 0);
    expect(again.querySelector('.c7l[data-t="climate"]')?.getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  it("shows the charging tab's controls, numbers and settings", async () => {
    const p = await open();
    const stop = oneOf(p.pane, '.qs[data-k="0"]', HTMLButtonElement);
    expect(stop.querySelector("b")?.textContent).toBe("Stop charging");
    expect(stop.querySelector("small")?.textContent).toBe("Overrides the car");
    expect(stop.disabled).toBe(false);
    expect(p.$(".c9hint").textContent).toContain("Normally the car");
    const stats = p.$$('.c7sec[data-t="charging"] .c9s');
    expect(stats.map((s) => s.querySelector("small")?.textContent)).toEqual([
      "Power",
      "To the limit",
      "In the battery",
      "Speed",
    ]);
    expect(stats[0]?.querySelector("b")?.textContent).toBe("7.4kW");
    expect(stats[1]?.querySelector("b")?.textContent).toContain("1");
    expect(stats[3]?.hidden).toBe(true);
    expect(p.$("h5").textContent).toBe("Care");
    const care = p.$('.c9t[data-g="0"][data-r="0"]');
    expect(care.querySelector("small")?.textContent).toBe("Battery care");
    expect(care.classList.contains("on")).toBe(true);
    expect(care.getAttribute("aria-checked")).toBe("true");
  });

  it("asks for charging to start only while a cable is in", async () => {
    const p = await open(CAR, {
      ...STATES,
      "sensor.zoe_state": "ready",
      "sensor.zoe_power": "0",
      "binary_sensor.zoe_plug": "off",
    });
    const start = oneOf(p.pane, '.qs[data-k="0"]', HTMLButtonElement);
    expect(start.querySelector("b")?.textContent).toBe("Start charging");
    expect(start.querySelector("small")?.textContent).toBe("Not plugged in");
    expect(start.disabled).toBe(true);
    expect(p.$(".c7bolt").hidden).toBe(true);
    expect(p.$$(".c7l")[0]?.classList.contains("c3alert")).toBe(true);
    p.set({
      "switch.zoe_charging": "unavailable",
      "sensor.zoe_state": "ready",
      "sensor.zoe_power": "0",
    });
    expect(start.querySelector("small")?.textContent).toBe("Unavailable");
  });

  it("stops charging while the car charges, whatever its switch says", async () => {
    const p = await open();
    p.$('.qs[data-k="0"]').click();
    expect(calls(p)).toEqual([["homeassistant", "turn_off", { entity_id: "switch.zoe_charging" }]]);
    expect(p.$('.qs[data-k="0"] small').textContent).toBe("Sending to car…");
    expect(p.$('.qs[data-k="0"]').classList.contains("opgo")).toBe(true);
    expect(p.$('.c7l[data-t="charging"]').classList.contains("oppend")).toBe(true);
    expect(p.$(".c7upd").textContent).toMatch(/^Sending to car · /);
  });

  it("says when a control must wait before it can send again", async () => {
    const p = await open();
    p.$('.qs[data-k="0"]').click();
    p.$('.qs[data-k="0"]').click();
    expect(p.m.hass.calls).toHaveLength(1);
    expect(p.$('.qs[data-k="0"] small').textContent).toMatch(/^Wait \d+ s, then again$/);
  });

  it("turns a switch on and off, and says it is done once the car has done it", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: Date.parse(ON) });
    const p = await open(CAR, {
      ...STATES,
      "sensor.zoe_state": "ready",
      "sensor.zoe_power": "0",
    });
    p.$('.qs[data-k="0"]').click();
    expect(calls(p)).toEqual([["homeassistant", "turn_on", { entity_id: "switch.zoe_charging" }]]);
    p.set({ "sensor.zoe_state": "ready", "sensor.zoe_power": "0", "switch.zoe_charging": "on" });
    expect(p.$('.qs[data-k="0"]').classList.contains("opok")).toBe(true);
    expect(p.$('.qs[data-k="0"] small').textContent).toBe("Done");
    vi.advanceTimersByTime(3000);
    expect(p.$('.qs[data-k="0"]').classList.contains("opok")).toBe(false);
    vi.advanceTimersByTime(2000);
  });

  it("says when the car could not do it, and why", async () => {
    const p = await open();
    tab(p, "climate");
    p.$('.c7sec[data-t="climate"] .qs').click();
    expect(calls(p)).toEqual([["climate", "turn_off", { entity_id: "climate.zoe" }]]);
    p.set({
      "sensor.zoe_op": ["error", { request_id: "r1", operation: "climate", error_code: "E42" }],
    });
    expect(p.$('.c7sec[data-t="climate"] .qs').classList.contains("opbad")).toBe(true);
    expect(p.$(".c7upd").textContent).toBe("The car could not do it (E42)");
    expect(p.$(".c7upd").classList.contains("opbad")).toBe(true);
  });

  it("says the car is busy with a command sent from elsewhere", async () => {
    const p = await open();
    p.set({ "sensor.zoe_op": ["in_progress", { request_id: "r2", operation: "care" }] });
    const care = p.$('.c9t[data-g="0"][data-r="0"]');
    expect(care.classList.contains("opgo")).toBe(true);
    expect(care.querySelector("small")?.textContent).toBe("Sending to car…");
    expect(p.$(".c7upd").textContent).toMatch(/^Sending to car · /);
  });

  it("turns a setting on and off", async () => {
    const p = await open();
    p.$('.c9t[data-g="0"][data-r="0"]').click();
    expect(calls(p)).toEqual([["homeassistant", "turn_off", { entity_id: "switch.zoe_care" }]]);
  });

  it("sets the climate one step warmer or colder", async () => {
    const p = await open();
    tab(p, "climate");
    expect(p.$(".c9dial .tv").textContent).toBe("21.0°");
    expect(p.$(".c9dial .out").textContent).toBe("4.5° outside");
    expect(p.$(".c9dial").classList.contains("on")).toBe(true);
    p.$('.c9dial [data-d="1"]').click();
    expect(calls(p)).toEqual([
      ["climate", "set_temperature", { entity_id: "climate.zoe", temperature: 21.5 }],
    ]);
    expect(p.$(".c9dial .out").textContent).toBe("Sending to car…");
    p.set({ "climate.zoe": ["heat_cool", { temperature: 21.5 }] });
    expect(p.$(".c9dial .out").textContent).toBe("Done");
  });

  it("leaves the climate alone while it is unavailable", async () => {
    const p = await open(CAR, { ...STATES, "climate.zoe": "unavailable" });
    tab(p, "climate");
    expect(p.$(".c9dial .tv").textContent).toBe("–");
    p.$('.c9dial [data-d="-1"]').click();
    expect(p.m.hass.calls).toEqual([]);
    expect(p.$('.c7l[data-t="climate"] small').textContent).toBe("Off");
  });

  it("shows a defrost control with its own icons", async () => {
    const p = await open();
    tab(p, "climate");
    const d = p.$$('.c7sec[data-t="climate"] .qs')[1];
    expect(d?.querySelector("b")?.textContent).toBe("Defrost");
    expect(d?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:flame");
    expect(d?.classList.contains("on")).toBe(true);
    p.set({ "switch.zoe_defrost": "off" });
    expect(d?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:snowflake");
    expect(d?.querySelector("small")?.textContent).toBe("Off");
  });

  it("draws the doors from above, and opens what is tapped", async () => {
    const p = await open();
    tab(p, "doors");
    const door = oneOf(p.pane, '.pt[data-p="door_front_left"]', Element);
    expect(door.classList.contains("open")).toBe(true);
    expect(oneOf(p.pane, '.pt[data-p="bonnet"]', Element).classList.contains("none")).toBe(true);
    expect(p.$(".c9say").textContent).not.toBe("");
    expect(p.$(".c9say").classList.contains("c3alert")).toBe(true);
    const lock = p.$(".c9lock");
    expect(lock.hidden).toBe(false);
    expect(lock.classList.contains("c3alert")).toBe(false);
    door.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    lock.click();
    oneOf(p.pane, '.pt[data-p="bonnet"]', Element).dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    expect(p.more.mock.calls).toEqual([["binary_sensor.zoe_door_fl"], ["lock.zoe"]]);
  });

  it("shows the car's own picture of itself from above when it has one", async () => {
    const car = { ...CAR, status_image: "image.zoe_status" };
    const p = await open(car, {
      ...STATES,
      "image.zoe_status": ["2026-03-01", { entity_picture: "/api/image/zoe?t=1" }],
      "lock.zoe": "unlocked",
    });
    tab(p, "doors");
    expect(p.$(".c9stat").getAttribute("src")).toBe("/api/image/zoe?t=1&s=2026-03-01");
    expect(p.$(".c9lock").classList.contains("c3alert")).toBe(true);
    p.$(".c9stat").click();
    p.set({ "binary_sensor.zoe_door_fl": "off", "lock.zoe": "unlocked" });
    p.$(".c9stat").click();
    expect(p.more.mock.calls).toEqual([["binary_sensor.zoe_door_fl"], ["lock.zoe"]]);
  });

  it("lists what can be open when no drawing is configured", async () => {
    const car: Yaml = {
      name: "Van",
      battery: "sensor.van_battery",
      open: ["binary_sensor.van_tailgate", "binary_sensor.van_gone", 3],
    };
    const p = await open(car, {
      "sensor.van_battery": "70",
      "binary_sensor.van_tailgate": ["on", { friendly_name: "Van Tailgate" }],
    });
    expect(p.$$(".c7l").map((b) => b.dataset.t)).toEqual(["doors"]);
    const row = p.$('[data-o="0"]');
    expect(row.querySelector(".crl")?.textContent).toBe("Tailgate");
    expect(row.querySelector(".crv")?.textContent).toBe("Open");
    expect(row.classList.contains("c3alert")).toBe(true);
    row.click();
    expect(p.more).toHaveBeenCalledWith("binary_sensor.van_tailgate");
    p.set({ "binary_sensor.van_tailgate": "off" });
    expect(row.querySelector(".crv")?.textContent).toBe("Closed");
  });

  it("shows the car tab: where it is, its numbers, its controls and its software", async () => {
    const p = await open({ ...CAR, more: [{ title: "More", rows: ["sensor.zoe_odo"] }] });
    tab(p, "car");
    const stats = p.$$('.c7sec[data-t="car"] .c9s');
    expect(stats.map((s) => s.querySelector("b")?.textContent)).toEqual([
      "Our house",
      "12,345km",
      "30days",
    ]);
    expect(stats[0]?.querySelector("small")?.textContent).toMatch(/^Since /);
    expect(p.$('.c7sec[data-t="car"] .qs b').textContent).toBe("Horn");
    expect(p.$(".c9foot").textContent).toBe("Software 1.2 · Online");
    stats[0]?.click();
    stats[2]?.click();
    expect(p.more.mock.calls).toEqual([["device_tracker.zoe"], ["sensor.zoe_inspection"]]);
    p.$('.c7sec[data-t="car"] .qs').click();
    expect(calls(p)).toEqual([["homeassistant", "turn_on", { entity_id: "switch.zoe_horn" }]]);
    p.set({ "binary_sensor.zoe_online": "off" });
    expect(p.$(".c9foot").textContent).toBe("Software 1.2 · Offline");
    p.$(".evmore").dispatchEvent(new Event("toggle"));
  });

  it("says where the car is away from home, and an inspection by its date", async () => {
    const p = await open(CAR, {
      ...STATES,
      "device_tracker.zoe": "not_home",
      "sensor.zoe_inspection": "2026-09-30",
    });
    tab(p, "car");
    const stats = p.$$('.c7sec[data-t="car"] .c9s');
    expect(stats[0]?.querySelector("b")?.textContent).toBe("Away");
    expect(stats[2]?.querySelector("b span")?.textContent).toBe("2026");
    expect(p.$('.c7l[data-t="car"] small').textContent).toBe("Away");
  });

  it("goes by the odometer on the car tab when it has no place, and draws nothing unknown", async () => {
    const car: Yaml = {
      battery: "sensor.zoe_battery",
      mileage: "sensor.zoe_odo",
      remaining: "sensor.zoe_remaining",
    };
    const p = await open(car, {
      "sensor.zoe_battery": "unknown",
      "sensor.zoe_odo": ["12345", { unit_of_measurement: "km" }],
      "sensor.zoe_remaining": "unknown",
    });
    expect(p.$(".c3name").textContent).toBe("Car");
    expect(p.$(".car7").className).toBe("car3 car7");
    expect(p.$(".kt").hidden).toBe(true);
    expect(p.$(".kt").textContent).toBe("");
    expect(p.$(".c7upd").textContent).toBe("");
    expect(p.$$(".c7l").map((b) => b.dataset.t)).toEqual(["charging", "car"]);
    expect(p.$('.c7sec[data-t="charging"] .c9s').hidden).toBe(true);
    tab(p, "car");
    expect(p.$('.c7l[data-t="car"] small').textContent).toBe("12345 km");
    expect(p.$(".c9foot").textContent).toBe("");
  });

  it("taps through to the car's battery, range, picture and numbers", async () => {
    const p = await open();
    p.$(".c7sum").click();
    p.$(".c7car").click();
    p.$(".c7bar").click();
    p.$('.c7sec[data-t="charging"] .c9s').click();
    expect(p.more.mock.calls).toEqual([
      ["sensor.zoe_range"],
      ["sensor.zoe_battery"],
      ["sensor.zoe_battery"],
      ["sensor.zoe_power"],
    ]);
  });

  it("does nothing on a tap of what it has no entity for", async () => {
    const p = await open({ name: "Bare", target: "number.zoe_limit" }, STATES);
    p.$(".c7sum").click();
    p.$(".c7car").click();
    expect(p.more).not.toHaveBeenCalled();
    p.pane.dispatchEvent(new Event("click"));
  });

  it("shows the car's own picture, or an icon in its place", async () => {
    const p = await open({ ...CAR, image: "/local/zoe.png" });
    expect(p.$(".c7pic").getAttribute("src")).toBe("/local/zoe.png");
    expect(p.$(".c7pic").hidden).toBe(false);
    expect(p.$(".c3none").hidden).toBe(true);
    p.draw();
    const q = await open({ ...CAR, image: "mdi:car-sports" });
    expect(q.$(".c7pic").hidden).toBe(true);
    expect(q.$(".c3none").getAttribute("icon")).toBe("mdi:car-sports");
  });

  it("sets the charge limit with the arrow keys, within the car's range", async () => {
    const p = await open();
    const bar = p.$(".c7bar");
    bar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(calls(p)).toEqual([
      ["number", "set_value", { entity_id: "number.zoe_limit", value: 90 }],
    ]);
    expect(p.$(".kt").textContent).toBe("80 % · sending");
    bar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    expect(p.m.hass.calls).toHaveLength(1);
    bar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    bar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    bar.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    p.set({ "number.zoe_limit": ["90", { min: 50, max: 100, step: 10 }] });
    expect(p.$(".kt").textContent).toBe("Done");
  });

  it("does not set the limit to what it already is, nor a limit it cannot set", async () => {
    const p = await open(
      { ...CAR, target: "sensor.zoe_limit", operation: undefined },
      {
        ...STATES,
        "sensor.zoe_limit": "80",
      },
    );
    p.$(".c7bar").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(p.m.hass.calls).toEqual([]);
    const q = await open(
      { ...CAR, operation: undefined },
      { ...STATES, "number.zoe_limit": ["100", { max: 100 }] },
    );
    q.$(".c7bar").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(q.m.hass.calls).toEqual([]);
  });

  it("ignores the arrow keys while the charge limit is not known", async () => {
    const p = await open(CAR, { ...STATES, "number.zoe_limit": "unavailable" });
    p.$(".c7bar").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(p.m.hass.calls).toEqual([]);
    expect(p.$(".kt").hidden).toBe(true);
  });

  it("sets the charge limit by dragging its knob", async () => {
    const p = await open({ ...CAR, operation: undefined });
    const bar = p.$(".c7bar");
    const knob = p.$(".c7bar .k");
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 20));
    vi.spyOn(knob, "getBoundingClientRect").mockReturnValue(new DOMRect(150, 0, 20, 20));
    const capture = vi.spyOn(bar, "setPointerCapture").mockImplementation(() => undefined);
    const pe = (type: string, x: number) => new PointerEvent(type, { clientX: x, pointerId: 1 });
    bar.dispatchEvent(pe("pointerdown", 20));
    expect(capture).not.toHaveBeenCalled();
    bar.dispatchEvent(pe("pointermove", 20));
    bar.dispatchEvent(pe("pointerup", 20));
    expect(p.m.hass.calls).toEqual([]);
    bar.dispatchEvent(pe("pointerdown", 160));
    expect(bar.classList.contains("drag")).toBe(true);
    bar.dispatchEvent(pe("pointermove", 120));
    expect(p.$(".kt").textContent).toBe("60 %");
    p.draw();
    expect(p.$(".kt").textContent).toBe("60 %");
    bar.dispatchEvent(pe("pointerup", 120));
    expect(bar.classList.contains("drag")).toBe(false);
    expect(calls(p)).toEqual([
      ["number", "set_value", { entity_id: "number.zoe_limit", value: 60 }],
    ]);
    bar.click();
    expect(p.more).not.toHaveBeenCalled();
    bar.dispatchEvent(pe("pointerdown", 160));
    bar.dispatchEvent(pe("pointercancel", 160));
    expect(bar.classList.contains("drag")).toBe(false);
  });

  it("does not drag a limit it cannot set", async () => {
    const p = await open({ ...CAR, target: undefined }, STATES);
    const bar = p.$(".c7bar");
    const capture = vi.spyOn(bar, "setPointerCapture").mockImplementation(() => undefined);
    bar.dispatchEvent(new PointerEvent("pointerdown", { clientX: 0, pointerId: 1 }));
    expect(capture).not.toHaveBeenCalled();
  });

  it("keeps following a command while the pane is open, and stops once it is gone", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: Date.parse(ON) });
    const p = await open();
    p.$('.qs[data-k="0"]').click();
    vi.advanceTimersByTime(1000);
    expect(p.$(".c7upd").textContent).toBe("Sending to car · 0:01");
    p.pane.remove();
    vi.advanceTimersByTime(2000);
    expect(p.$(".c7upd").textContent).toBe("Sending to car · 0:01");
  });

  it("says the charge limit is on its way while the car reports it busy", async () => {
    const p = await open();
    p.set({ "sensor.zoe_op": ["in_progress", { request_id: "r3", operation: "limit" }] });
    expect(p.$(".c7bar").classList.contains("opgo")).toBe(true);
    expect(p.$(".kt").textContent).toBe("80 % · sending");
  });

  it("follows a limit reported busy that Home Assistant does not have", async () => {
    const states = Object.fromEntries(
      Object.entries(STATES).filter(([id]) => id !== "number.zoe_limit"),
    );
    const p = await open(CAR, {
      ...states,
      "sensor.zoe_op": ["in_progress", { request_id: "r3", operation: "limit" }],
    });
    expect(p.$(".kt").hidden).toBe(true);
    expect(p.$(".c7upd").textContent).toMatch(/^Sending to car · /);
  });

  it("says nothing of how long the car has been busy when it does not say since when", async () => {
    const p = await open();
    const op = entity("sensor.zoe_op", "in_progress", { request_id: "r9", operation: "wake" }, "");
    p.card.hass = { ...p.m.hass, states: { ...p.m.hass.states, "sensor.zoe_op": op } };
    p.draw();
    expect(p.$(".c7upd").classList.contains("opgo")).toBe(false);
    expect(p.$(".c7upd").textContent).toMatch(/^Updated /);
  });

  it("waits between commands to a control even without an entity for the car's operations", async () => {
    const p = await open({ ...CAR, operation: { throttle: 30 } });
    p.$('.qs[data-k="0"]').click();
    p.$('.qs[data-k="0"]').click();
    expect(p.m.hass.calls).toHaveLength(1);
    expect(p.$('.qs[data-k="0"] small').textContent).toMatch(/^Wait \d+ s, then again$/);
  });

  it("says the car could not do it when it reports a failure no command waited for", async () => {
    const car = { ...CAR, operation: "sensor.zoe_last" };
    const p = await open(car, { ...STATES, "sensor.zoe_last": "in_progress" });
    p.set({ "sensor.zoe_last": "error" });
    expect(p.$(".c7upd").textContent).toBe("The car could not do it");
    expect(p.$$(".opbad")).toEqual([p.$(".c7upd")]);
  });

  it("follows a control that is busy while it has no place in the pane", async () => {
    const car = {
      ...CAR,
      controls: [{ entity: "switch.zoe_valet", tab: "garage" }],
      operation: { entity: "sensor.zoe_op", while_unavailable: true },
    };
    const p = await open(car, { ...STATES, "switch.zoe_valet": "on" });
    p.set({ "switch.zoe_valet": "unavailable" });
    expect(p.$(".c7upd").textContent).toMatch(/^Sending to car · /);
    expect(p.$$(".oppend")).toEqual([]);
  });

  it("waits between two settings changes and two climate steps the car would ignore", async () => {
    const p = await open();
    p.$('.c9t[data-g="0"][data-r="0"]').click();
    p.$('.c9t[data-g="0"][data-r="0"]').click();
    expect(p.$('.c9t[data-g="0"][data-r="0"] small').textContent).toMatch(/^Wait \d+ s/);
    tab(p, "climate");
    p.$('.c9dial [data-d="1"]').click();
    p.$('.c9dial [data-d="1"]').click();
    expect(p.$(".c9dial .out").textContent).toMatch(/^Wait \d+ s/);
    expect(calls(p)).toEqual([
      ["homeassistant", "turn_off", { entity_id: "switch.zoe_care" }],
      ["climate", "set_temperature", { entity_id: "climate.zoe", temperature: 21.5 }],
    ]);
  });

  it("sends nothing to a setting that became unavailable since it was drawn", async () => {
    const p = await open({ ...CAR, operation: undefined });
    p.m.set({ "switch.zoe_care": "unavailable" });
    p.$('.c9t[data-g="0"][data-r="0"]').click();
    expect(p.m.hass.calls).toEqual([]);
  });

  it("ignores a click on what is not an element", async () => {
    const p = await open();
    const text = document.createTextNode("x");
    p.pane.append(text);
    text.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(p.more).not.toHaveBeenCalled();
  });

  it("opens nothing on a tap of the service number when the inspection is no entity", async () => {
    const p = await open({ ...CAR, inspection: 5 });
    tab(p, "car");
    p.$$('.c7sec[data-t="car"] .c9s').forEach((b) => {
      b.click();
    });
    expect(p.more.mock.calls).toEqual([["device_tracker.zoe"], ["sensor.zoe_odo"]]);
  });

  it("draws only the head of a car with nothing for any tab", async () => {
    const p = await open({ name: "Bare" }, {});
    expect(p.$(".c3name").textContent).toBe("Bare");
    expect(p.$$(".c7l")).toEqual([]);
  });

  it("shows the climate tab without a dial when the car names no climate entity", async () => {
    const p = await open({ ...CAR, climate: undefined, outside_temperature: undefined });
    tab(p, "climate");
    expect(p.$$(".c9dial")).toEqual([]);
    expect(p.$$('.c7sec[data-t="climate"] .c9s')).toHaveLength(1);
    const q = await open({ ...CAR, outside_temperature: undefined });
    tab(q, "climate");
    expect(q.$(".c9dial .out").textContent).toBe("");
    expect(q.$(".c9dial .tv").textContent).toBe("21.0°");
  });

  it("shows a command on its way beside another the car is busy with", async () => {
    const p = await open();
    p.set({ "sensor.zoe_op": ["in_progress", { request_id: "r3", operation: "care" }] });
    p.$('.qs[data-k="2"]').click();
    expect(p.$('.qs[data-k="2"]').classList.contains("opgo")).toBe(true);
    expect(p.$('.c9t[data-g="0"][data-r="0"]').classList.contains("opgo")).toBe(true);
  });

  it("sends nothing from a greyed-out control, even from a click on its icon", async () => {
    const p = await open(CAR, {
      ...STATES,
      "sensor.zoe_state": "ready",
      "sensor.zoe_power": "0",
      "binary_sensor.zoe_plug": "off",
    });
    const b = oneOf(p.pane, '.qs[data-k="0"]', HTMLButtonElement);
    expect(b.disabled).toBe(true);
    b.querySelector("ha-icon")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(p.m.hass.calls).toEqual([]);
  });

  it("is a pane that draws nothing before Home Assistant is there", async () => {
    const m = await mount({ tabs: [{ id: "a", name: "A", items: [] }] });
    m.card._hass = undefined;
    const pane = document.createElement("div");
    const draw = m.card.ev.cars.pane(pane, CAR, 0);
    draw();
    expect(pane.childElementCount).toBe(0);
  });
});

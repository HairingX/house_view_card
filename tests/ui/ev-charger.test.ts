import { afterEach, describe, expect, it, vi } from "vitest";
import type { Yaml } from "../../src/core/values.ts";
import { readWindow, type WindowTab } from "../../src/config/windows.ts";
import { one, oneOf, all } from "../../src/ui/ev/dom.ts";
import { CAR, CHARGER, ctx, host, mountEv, q } from "../fixtures/ev.ts";

/** A tab of a window, as the YAML writes it. */
function tab(t: Yaml): WindowTab {
  const [one] = readWindow({ tabs: [t] }).tabs;
  if (!one) throw new Error("no tab");
  return one;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const at = [0.5, 0.5];

describe("the charger's marker", () => {
  it("shows the status light and what it means, and opens the charging window", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      { "sensor.wb_status": "charging", "sensor.wb_power": "7400" },
      [{ type: "ev", show: "charger", at, label_position: "left" }],
    );
    const [m] = card._evs;
    expect(m?.t.className).toContain("evc");
    expect(m?.t.className).toContain("s-chg");
    expect(m?.v.textContent).toBe("Charging");
    expect(m?.ph?.textContent).toBe("7.4 kW");
    expect(q(m?.t ?? document, ".evlab").className).toBe("evlab left");
    expect(m?.t.title).toBe("Wallbox · Charging · 7.4 kW");
    const open = vi.spyOn(card, "_evSheet").mockResolvedValue();
    m?.t.click();
    expect(open).toHaveBeenLastCalledWith("charger");
    m?.t.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(open).toHaveBeenCalledTimes(1);
    m?.t.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("puts its label where the YAML says, up by default", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [] }, {}, [
      { type: "ev", show: "charger", at, label_position: "right" },
      { type: "ev", show: "charger", at, label_position: "down" },
      { type: "ev", show: "charger", at, label: "sideways", icon: "mdi:flash" },
    ]);
    expect(card._evs.map((e) => q(e.t, ".evlab").className)).toEqual([
      "evlab right",
      "evlab down",
      "evlab up",
    ]);
  });

  it("goes quiet while nothing happens when only_active, and says a fault", async () => {
    const { card, set } = await mountEv(
      { charger: { status: "sensor.wb_status" }, cars: [] },
      { "sensor.wb_status": "idle" },
      [{ type: "ev", show: "charger", at, only_active: true, name: "Garage" }],
    );
    const t = card._evs[0]?.t;
    expect(t?.classList.contains("quiet")).toBe(true);
    expect(t?.classList.contains("nolab")).toBe(true);
    expect(t?.title).toBe("Garage · Idle");
    set({ "sensor.wb_status": "unavailable" });
    expect(t?.classList.contains("quiet")).toBe(false);
    expect(t?.classList.contains("nolab")).toBe(false);
    set({ "sensor.wb_status": "waiting_for_car" });
    expect(t?.classList.contains("quiet")).toBe(false);
    expect(t?.classList.contains("nolab")).toBe(true);
  });

  it("says what a finished session gave", async () => {
    const { card } = await mountEv(
      { charger: { status: "sensor.wb_status", session_energy: "sensor.wb_session" }, cars: [] },
      {
        "sensor.wb_status": "complete",
        "sensor.wb_session": ["12.5", { unit_of_measurement: "kWh" }],
      },
      [{ type: "ev", show: "charger", at }],
    );
    const m = card._evs[0];
    expect(m?.v.textContent).toBe("Done");
    expect(m?.ph?.textContent).toBe(card._fmt("sensor.wb_session"));
    expect(m?.ph?.textContent).toContain("12.5");
    expect(m?.t.classList.contains("s-done")).toBe(true);
  });

  it("is called Charger when neither the item nor the charger has a name", async () => {
    const { card } = await mountEv(
      { charger: { status: "sensor.wb_status" }, cars: [] },
      { "sensor.wb_status": "idle" },
      [{ type: "ev", show: "charger", at }],
    );
    expect(card._evs[0]?.t.title).toBe("Charger · Idle");
  });

  it("shows the next day's prices as tiny bars while idle, when asked", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 10, 12, 0));
    const hour = (h: number, p: number) => ({
      hour: new Date(2026, 0, 10, h).toISOString(),
      price: p,
    });
    const today = [12, 13, 14, 15, 16, 17, 18, 19].map((h, i) => hour(h, 1 + i / 10));
    const { card, set } = await mountEv(
      { charger: { status: "sensor.wb_status" }, cars: [], prices: { entity: "sensor.price" } },
      { "sensor.wb_status": "idle", "sensor.price": ["1.2", { raw_today: today }] },
      [
        { type: "ev", show: "charger", at, idle: "prices" },
        { type: "ev", show: "charger", at, idle: "none" },
      ],
    );
    const [a, b] = card._evs;
    const lab = q(a?.t ?? document, ".evlab");
    expect(lab.classList.contains("spark")).toBe(true);
    const spark = q(lab, ".evspk");
    expect(spark.querySelectorAll("rect")).toHaveLength(8);
    expect(a?.t.classList.contains("nolab")).toBe(false);
    // the same bars again: the drawing is kept
    card._drawEvs();
    expect(q(lab, ".evspk")).toBe(spark);
    // other prices: drawn anew
    set({
      "sensor.price": ["1.2", { raw_today: today.map((x, i) => ({ ...x, price: 3 - i / 5 })) }],
    });
    expect(q(lab, ".evspk")).not.toBe(spark);
    expect(lab.querySelectorAll(".evspk")).toHaveLength(1);
    // no words while idle for idle: none
    expect(b?.t.classList.contains("nolab")).toBe(true);
    expect(b?.t.querySelector(".evspk")).toBeNull();
    // too few hours left: no bars
    set({ "sensor.price": ["1.2", { raw_today: today.slice(0, 3) }] });
    expect(lab.querySelector(".evspk")).toBeNull();
    expect(lab.classList.contains("spark")).toBe(false);
  });

  it("measures its label again in an open room", async () => {
    const { card } = await mountEv(
      { charger: { status: "sensor.wb_status" }, cars: [] },
      { "sensor.wb_status": "idle" },
      [{ type: "ev", show: "charger", at, idle: "none" }],
    );
    const flip = vi.spyOn(card, "_labFlip");
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => {
      f(0);
      return 0;
    });
    card.rooms.current = { id: "r", items: [], outline: [], pack: {} };
    card._drawEvs();
    expect(raf).toHaveBeenCalled();
    expect(flip).toHaveBeenCalled();
  });
});

describe("the car's marker", () => {
  it("shows the battery, and what charging adds or how far it goes", async () => {
    const { card, set } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      { "sensor.zoe_battery": "64.4", "sensor.zoe_range": "212.3" },
      [{ type: "ev", show: "car", car: 0, at }],
    );
    const m = card._evs[0];
    expect(m?.v.textContent).toBe("64 %");
    expect(m?.ph?.textContent).toBe("212 km");
    expect(m?.t.title).toBe("Zoe · 64 % · 212 km");
    set({ "sensor.zoe_battery": "64", "sensor.zoe_power": "7.36", "sensor.zoe_range": "x" });
    expect(m?.ph?.textContent).toBe("⚡ 7.4 kW");
    expect(m?.t.classList.contains("running")).toBe(true);
    set({ "sensor.zoe_battery": "64", "sensor.zoe_charging": "charging" });
    expect(m?.ph?.textContent).toBe("⚡ Charging");
    set({ "sensor.zoe_battery": "64", "binary_sensor.zoe_plugged": "on" });
    expect(m?.t.classList.contains("done")).toBe(true);
    expect(m?.ph?.textContent).toBe("212 km");
    set({
      "sensor.zoe_battery": "64",
      "binary_sensor.zoe_plugged": "off",
      "sensor.zoe_range": "x",
    });
    expect(m?.ph?.textContent).toBe("");
    set({ "sensor.zoe_battery": "unavailable" });
    expect(m?.v.textContent).toBe("–");
    expect(m?.t.classList.contains("unavailable")).toBe(true);
    const open = vi.spyOn(card, "_evSheet").mockResolvedValue();
    m?.t.click();
    expect(open).toHaveBeenLastCalledWith(0);
  });

  it("lies in the roof along the car, its colour by the battery", async () => {
    // happy-dom drops a max() of container units, so the size is read where it is set
    const sizes: string[] = [];
    const original = Object.defineProperty(
      {},
      "style",
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, "style") ?? {},
    );
    vi.spyOn(HTMLElement.prototype, "style", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      const real: unknown = Reflect.get(original, "style", this);
      if (!(real instanceof CSSStyleDeclaration)) throw new Error("no style");
      return new Proxy(real, {
        set(o, k, v: unknown) {
          if (k === "fontSize") sizes.push(String(v));
          return Reflect.set(o, k, v);
        },
        get(o, k) {
          const x: unknown = Reflect.get(o, k);
          return typeof x === "function"
            ? (...a: unknown[]): unknown => Reflect.apply(x, o, a) as unknown
            : x;
        },
      });
    });
    const { card, set } = await mountEv(
      { charger: CHARGER, cars: [CAR, { battery: "sensor.b2" }] },
      {},
      [
        { type: "ev", show: "car", car: 0, style: "roof", at, heading: 180, size: 2 },
        { type: "ev", show: "car", car: 1, style: "roof", at, size: 0 },
        { type: "ev", show: "car", car: 5, style: "roof", at },
      ],
    );
    const [a, b, gone] = card._evs;
    // heading 180 points left on the plan: turned round, so the text reads left to right
    expect(a?.t.style.transform).toMatch(
      /^matrix\(1\.0000, 0\.0000, -?0\.0000, 0\.6000, 0, 0\) translate/,
    );
    expect(sizes.slice(0, 3)).toEqual([
      "max(9px, 200.000cqw)",
      "max(9px, 55.000cqw)",
      "max(9px, 55.000cqw)",
    ]);
    expect(a?.t.className).toMatch(/\bna\b/);
    expect(a?.t.title).toBe("Zoe · –");
    expect(b?.t.title).toBe(" · –");
    const cls = (bat: string, more: Record<string, string> = {}) => {
      set({ "sensor.zoe_battery": bat, ...more });
      return a?.t.className.split(" ").filter((c) => ["na", "chg", "vlo", "lo"].includes(c));
    };
    expect(cls("10")).toEqual(["vlo"]);
    expect(cls("30")).toEqual(["lo"]);
    expect(cls("80")).toEqual([]);
    expect(cls("80", { "sensor.zoe_power": "3" })).toEqual(["chg"]);
    // a car the YAML does not have: nothing drawn
    expect(gone?.v.textContent).toBe("–");
  });

  it("reads left to right however the plan turns", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [CAR] }, {}, [
      { type: "ev", show: "car", car: 0, style: "roof", at, heading: 0 },
    ]);
    expect(card._evs[0]?.t.style.transform).toBe(
      "matrix(1.0000, 0.0000, 0.0000, 0.6000, 0, 0) translate(-50%, -50%)",
    );
  });

  it("follows the house pack's projection", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount(
      {
        tabs: [
          { id: "a", items: [{ type: "ev", show: "car", car: 0, style: "roof", at, heading: 90 }] },
        ],
        ev: { cars: [CAR] },
      },
      {},
      {
        format: 1,
        day: "d.jpg",
        width: 1000,
        height: 1000,
        lights: [],
        projection: { ux: 0, uy: 1, vx: 1, vy: 0 },
      },
    );
    expect(card._evs[0]?.t.style.transform).toMatch(
      /^matrix\(1\.0000, 0\.0000, -?0\.0000, 1\.0000, 0, 0\)/,
    );
  });

  it("is a charger marker unless it shows a car, whatever its style", async () => {
    const { card } = await mountEv(
      { charger: { status: "sensor.wb_status" }, cars: [] },
      { "sensor.wb_status": "idle" },
      [{ type: "ev", style: "roof", at }],
    );
    expect(card._evs[0]?.t.classList.contains("evc")).toBe(true);
    expect(card._evs[0]?.v.textContent).toBe("Idle");
  });

  it("draws nothing without ev:", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({
      tabs: [{ id: "a", items: [{ type: "ev", show: "car", car: 0, at }] }],
    });
    expect(card._evs[0]?.v.textContent).toBe("–");
    expect(card._evWindow()).toEqual(readWindow({}));
    expect(card._evCar(0)).toBeUndefined();
    expect(card._chgNow().charging).toBe(false);
    expect(card._evPlanCar()).toBe(-1);
    expect(card._evTarget({})).toBeNaN();
    await card._evSheet("charger");
    expect(card._sheetEl).toBeNull();
  });
});

describe("the charging window", () => {
  it("opens on the tab asked for, its address under ev:", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      { "sensor.zoe_battery": "40" },
    );
    await card._evSheet(0);
    expect(card._sheetKey).toBe("ev:0");
    expect(card._sheetEl?.querySelector(".box")?.classList.contains("evx")).toBe(true);
    expect(await card._win()).toBe(await card._win());
  });

  it("badges its tabs with what charges and how full each car is", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      {
        "sensor.wb_status": "charging",
        "sensor.wb_power": "7400",
        "sensor.zoe_battery": "40",
        "sensor.zoe_power": "7",
      },
    );
    const { badges } = card._evParts();
    const { c } = ctx(card);
    expect(badges.charger?.(c, tab({}))).toEqual(["on", "7.4 kW"]);
    expect(badges.car?.(c, tab({ car: 0 }))).toEqual(["on", "40 %"]);
    expect(badges.car?.(c, tab({}))).toEqual(["on", "40 %"]);
    expect(badges.car?.(c, tab({ car: 3 }))).toBeNull();
  });

  it("badges a car plugged in, or neither, and a charger waiting", async () => {
    const { card, set } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      { "sensor.wb_status": "waiting", "binary_sensor.zoe_plugged": "on" },
    );
    const { badges } = card._evParts();
    const { c } = ctx(card);
    expect(badges.charger?.(c, tab({}))).toEqual(["mid", ""]);
    expect(badges.car?.(c, tab({ car: 0 }))).toEqual(["mid", ""]);
    set({ "sensor.wb_status": "idle", "binary_sensor.zoe_plugged": "off" });
    expect(badges.charger?.(c, tab({}))).toEqual(["", ""]);
    expect(badges.car?.(c, tab({ car: 0 }))).toEqual(["", ""]);
  });

  it("has only the price chart without ev:, and a car part only for a car it has", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    const { heroes, blocks } = card._evParts();
    const { c } = ctx(card);
    expect(heroes.charger?.(c, host(card), {})).toBeNull();
    expect(blocks.prices?.(c, host(card), {})).toBeNull();
    expect(heroes.car?.(c, host(card), { car: 0 })).toBeNull();
    const pane = vi.spyOn(card, "_evCarPane").mockReturnValue(() => undefined);
    const { card: withCar } = await mountEv({ cars: [CAR] });
    const own = vi.spyOn(withCar, "_evCarPane").mockReturnValue(() => undefined);
    withCar._evParts().blocks.car?.(ctx(withCar).c, host(withCar), {});
    expect(own).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ name: "Zoe" }),
      0,
    );
    expect(pane).not.toHaveBeenCalled();
  });

  it("builds every charger part from its block", async () => {
    const { card } = await mountEv({
      charger: CHARGER,
      cars: [CAR],
      prices: { entity: "sensor.price" },
    });
    const names = [
      "_evPartCharger",
      "_evPartSession",
      "_evPartPrices",
      "_evPartMode",
      "_evPartCost",
      "_evPartSettings",
      "_evPartMore",
    ] as const;
    const spies = names.map((n) => vi.spyOn(card, n).mockReturnValue(null));
    const { heroes, blocks } = card._evParts();
    const { c } = ctx(card);
    heroes.charger?.(c, host(card), {});
    for (const b of [
      "charger_session",
      "prices",
      "charge_mode",
      "charging_cost",
      "charger_settings",
      "charger_more",
    ])
      blocks[b]?.(c, host(card), {});
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1);
  });
});

describe("a tile", () => {
  it("shows a label, a value and what is under it, and opens its entity", async () => {
    const { card } = await mountEv({ cars: [] });
    const box = host(card);
    const info = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    const set = card._evTile(box, "Energy", "12 kWh", "today", "sensor.e", "big");
    const b = q(box, "button");
    expect(b.className).toBe("evt big");
    expect([q(b, "small").textContent, q(b, "b").textContent, q(b, "span").textContent]).toEqual([
      "Energy",
      "12 kWh",
      "today",
    ]);
    b.click();
    expect(info).toHaveBeenCalledWith("sensor.e");
    set("", undefined, "");
    expect([q(b, "b").textContent, q(b, "span").textContent, b.className]).toEqual([
      "–",
      "",
      "evt",
    ]);
    set(undefined, "x", "hot");
    expect(b.className).toBe("evt hot");
    card._evTile(box, "Plain");
    const plain = box.querySelectorAll("button")[1];
    expect(plain?.className).toBe("evt");
    plain?.click();
    expect(info).toHaveBeenCalledTimes(1);
  });
});

describe("what the card reads of the charger and the cars", () => {
  it("writes the ready time and the energy to their entities, and nothing without one", async () => {
    const { card, hass } = await mountEv(
      { charger: CHARGER, cars: [CAR] },
      { "time.wb_ready": "07:30:00" },
    );
    expect(card._evMin("time.wb_ready")).toBe(450);
    card._evSetMin("time.wb_ready", 480);
    card._evSetMin(undefined, 480);
    card._evSetKwh("number.wb_energy", 12.5);
    card._evSetKwh("", 1);
    expect(hass.calls.map((x) => [x.domain, x.service])).toEqual([
      ["time", "set_value"],
      ["number", "set_value"],
    ]);
  });

  it("works out the car's plan, capacity, target and time left", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-10T12:00:00Z"));
    const { card } = await mountEv(
      { charger: CHARGER, cars: [{ ...CAR, remaining: "sensor.zoe_left" }] },
      {
        "sensor.zoe_battery": "40",
        "number.zoe_target": "80",
        "sensor.zoe_left": "2026-01-10T13:00:00Z",
        "number.wb_energy": ["5", { unit_of_measurement: "kWh" }],
      },
    );
    const car: Yaml = card._config.ev?.cars[0] ?? {};
    expect(card._evCar(0)).toBe(car);
    expect(card._evPlanCar()).toBe(0);
    expect(card._evCap(car)).toBe(50);
    expect(card._evCap(car, card._carNow(car))).toBe(50);
    expect(card._evTarget(car)).toBe(80);
    expect(card._evTarget(car, card._carNow(car))).toBe(80);
    expect(card._evPlan()?.need).toBe(20);
    expect(card._minLeft("sensor.zoe_left")).toBe(60);
    expect(card._carNow(car).bat).toBe(40);
    expect(card._evKwh("number.wb_energy")).toBe(5);
    expect(card._dur(90)).toBe(card._dur(90));
    expect(card._evIn(undefined, "charging", /charging/)).toBe(true);
    expect(card._evKind({}, "error")).toBe("error");
    expect(card._unlocked("lock.none")).toBeNull();
    expect(card._evVal("sensor.zoe_battery")).toBe("40");
    expect(card._evLight().text).toBe("Unavailable");
  });

  it("reads numbers in the profile's language", async () => {
    const { card } = await mountEv({ cars: [] });
    card._hass = {
      ...card._hass,
      states: {},
      locale: { language: "da" },
      callService: () => undefined,
    };
    const { langOf, statesOf } = await import("../../src/ui/ev/charger.ts");
    expect(langOf(card)).toBe("da");
    card._hass = undefined;
    expect(langOf(card)).toEqual([]);
    expect(statesOf(card)).toEqual({});
  });

  it("shows a car's own picture, from a URL, a brand or an entity, but not an icon", async () => {
    const { card } = await mountEv(
      { cars: [] },
      { "image.zoe": ["idle", { entity_picture: "/api/image/zoe" }], "sensor.plain": "1" },
    );
    expect(card._carImage({})).toBeNull();
    expect(card._carImage({ image: "mdi:car" })).toBeNull();
    expect(card._carImage({ image: "/local/zoe.png" })).toBe("/local/zoe.png");
    expect(card._carImage({ image: "image.zoe" })).toBe("/api/image/zoe");
    expect(card._carImage({ image: "sensor.plain" })).toBeNull();
    card._brandTok = false;
    expect(card._carImage({ image: "brand:renault" })).toBe(
      "https://brands.home-assistant.io/renault/dark_icon.png",
    );
    card._brandTok = undefined;
    vi.spyOn(card, "_brandToken").mockImplementation(() => undefined);
    expect(card._carImage({ image: "brand:renault" })).toBeNull();
  });
});

describe("finding what a part drew", () => {
  it("finds an element of its kind, or says it is missing", () => {
    const box = document.createElement("div");
    box.innerHTML = `<b class="x"></b><svg class="s"></svg><i class="x"></i>`;
    expect(one(box, ".x").tagName).toBe("B");
    expect(oneOf(box, ".s", SVGSVGElement).tagName.toLowerCase()).toBe("svg");
    expect(all(box, ".x, .s")).toHaveLength(2);
    expect(() => one(box, ".none")).toThrow("house-view-card: no .none");
    expect(() => oneOf(box, ".x", HTMLInputElement)).toThrow("no .x");
  });
});

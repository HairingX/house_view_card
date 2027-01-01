import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "../../src/model/ev.ts";
import { priceSeries } from "../../src/model/prices.ts";
import { CAR, CHARGER, host, mountEv, q } from "../fixtures/ev.ts";

const NOW = new Date(2026, 0, 10, 12, 0);
const HOUR = 3600e3;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Hourly prices from this day and hour, `n` of them. */
function hours(day: number, from: number, n: number, price: (i: number) => number) {
  return Array.from({ length: n }, (_, i) => ({
    hour: new Date(2026, 0, day, from + i).toISOString(),
    price: price(i),
  }));
}

const TODAY = hours(10, 0, 24, (i) => 1 + (i % 12) / 4);
const TOMORROW = hours(11, 0, 24, (i) => 2 + (i % 5) / 4);
const FORECAST = hours(12, 0, 6, (i) => 0.5 + i / 10);
const PRICE = { entity: "sensor.price" };

function planOf(over: Partial<Plan> = {}): Plan {
  return {
    car: { name: "Zoe" },
    cap: 50,
    need: 10,
    gross: 11.2,
    kw: 4,
    hours: 2.5,
    deadline: null,
    mode: undefined,
    to: 80,
    bat: 60,
    lim: 100,
    room: 0,
    ...over,
  };
}

async function open(
  attrs: Record<string, unknown> = { raw_today: TODAY, raw_tomorrow: TOMORROW, forecast: FORECAST },
  ev: Record<string, unknown> = { charger: CHARGER, cars: [CAR], prices: PRICE },
  state = "1.5",
) {
  const m = await mountEv(ev, {
    "sensor.price": [state, { unit_of_measurement: "DKK/kWh", ...attrs }],
  });
  return m;
}

function pointer(type: string, x: number, pointerType = "touch"): PointerEvent {
  const e = new PointerEvent(type, { clientX: x, pointerType, pointerId: 1 });
  return e;
}

describe("the price chart", () => {
  it("shows the price now with its unit and level, and draws the chart", async () => {
    const { card } = await open();
    const el = host(card);
    const draw = card.ev.prices.chart(el);
    draw();
    const root = q(el, ".evprice");
    expect(root.hidden).toBe(false);
    expect(q(root, ".now").textContent).toBe("1.50 kr");
    expect(q(root, ".now").className).toMatch(/^now (lo|mid|hi)$/);
    expect(root.querySelectorAll("path.rl, path.fl2, path.ra, path.fa")).toHaveLength(4);
    expect(root.querySelector("path.nowl")).not.toBeNull();
    expect(root.querySelectorAll("path.day").length).toBeGreaterThan(1);
    expect(root.querySelector("path.yz")).not.toBeNull();
    const axis = [...root.querySelectorAll("text.yl")].map((l) => l.textContent);
    expect(axis.length).toBeGreaterThan(2);
    expect(axis.every((l) => l.endsWith(" kr"))).toBe(true);
  });

  it("is hidden and shows a dash without a price", async () => {
    const { card } = await mountEv({
      charger: CHARGER,
      cars: [CAR],
      prices: { entity: "sensor.gone" },
    });
    const el = host(card);
    card.ev.prices.chart(el)();
    const root = q(el, ".evprice");
    expect(root.hidden).toBe(true);
    expect(q(root, ".now").textContent).toBe("–");
    expect(q(root, ".now").className).toBe("now ");
    expect(root.querySelector(".cheap")?.textContent).toBe("");
  });

  it("is hidden when the state is not a number, and uses the default unit", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR], prices: PRICE },
      { "sensor.price": ["unavailable", { raw_today: TODAY }] },
    );
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".evprice").hidden).toBe(true);
    expect(q(el, ".now").textContent).toBe("–");
  });

  it("says the price in the unit ev.prices.unit names, as every other price on the card", async () => {
    const { card } = await open();
    const el = host(card);
    card.ev.prices.chart(el, undefined, { entity: "sensor.price", unit: "øre" })();
    expect(q(el, ".now").textContent).toBe("1.50 øre");
  });

  it("does not draw a chart when there are no prices, and shows no unit when the sensor has none", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR], prices: PRICE },
      { "sensor.price": "1.5" },
    );
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".now").textContent).toBe("1.50 ");
    expect(el.querySelector("svg.pchart path")).toBeNull();
    expect(q(el, ".fct").hidden).toBe(true);
  });

  it("reads the forecast toggle from the preferences and flips it on a click", async () => {
    const { card } = await open();
    const pref = vi.spyOn(card, "_pref").mockImplementation((_k, v) => v ?? "0");
    const el = host(card);
    card.ev.prices.chart(el)();
    const fct = q(el, ".fct");
    expect(fct.hidden).toBe(false);
    expect(fct.classList.contains("on")).toBe(false);
    expect(el.querySelector("path.fl2")).toBeNull();
    fct.click();
    expect(pref).toHaveBeenLastCalledWith("forecast", "1");
    expect(fct.classList.contains("on")).toBe(true);
    expect(el.querySelector("path.fl2")).not.toBeNull();
    fct.click();
    expect(pref).toHaveBeenLastCalledWith("forecast", "0");
    expect(el.querySelector("path.fl2")).toBeNull();
  });

  it("keeps the drawing while nothing changed and draws again when the prices do", async () => {
    const { card, set } = await open();
    const el = host(card);
    const draw = card.ev.prices.chart(el);
    draw();
    const chart = q(el, "svg.pchart");
    const before = chart.innerHTML;
    const defs = q(chart, "defs");
    draw();
    expect(q(chart, "defs")).toBe(defs);
    expect(chart.innerHTML).toBe(before);
    set({
      "sensor.price": ["1.5", { raw_today: TODAY.map((x) => ({ ...x, price: x.price + 1 })) }],
    });
    draw();
    expect(chart.innerHTML).not.toBe(before);
  });

  it("asks which car the cheapest window is for when there are several", async () => {
    const two = { charger: CHARGER, cars: [CAR, { ...CAR, name: undefined }], prices: PRICE };
    const { card } = await open(undefined, two);
    const onCar = vi.fn();
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf());
    const el = host(card);
    const draw = card.ev.prices.chart(el, onCar);
    draw();
    const buttons = [...el.querySelectorAll<HTMLButtonElement>(".cs button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Zoe", "Car 2"]);
    expect(q(el, ".pcar").hidden).toBe(false);
    expect(buttons[0]?.classList.contains("cur")).toBe(true);
    expect(q(el, ".cheap small").textContent).toContain("Cheapest for Zoe: ");
    buttons[1]?.click();
    expect(card.ev.planFor).toBe(1);
    expect(onCar).toHaveBeenCalledTimes(1);
    expect(buttons[1]?.classList.contains("cur")).toBe(true);
  });

  it("redraws on a car click without a callback, and names a car the plan lacks", async () => {
    const two = { charger: CHARGER, cars: [CAR, CAR], prices: PRICE };
    const { card } = await open(undefined, two);
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ car: {} }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap small").textContent).toContain("the car: ");
    expect(() => el.querySelectorAll<HTMLButtonElement>(".cs button")[1]?.click()).not.toThrow();
    expect(card.ev.planFor).toBe(1);
  });

  it("names the cheapest window with its hours, price, deadline and what it is worked out from", async () => {
    const { card } = await open();
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ deadline: NOW.getTime() + 20 * HOUR }));
    const el = host(card);
    card.ev.prices.chart(el)();
    const cheap = q(el, ".cheap");
    expect(q(cheap, "small").textContent).toMatch(/^Cheapest for 11\.2 kWh · 3 h before /);
    expect(q(cheap, "b").textContent).toMatch(/^today \d\d?:\d\d/);
    expect(q(cheap, "span").textContent).toContain("avg · Zoe 60\u00a0→\u00a080\u00a0%");
    expect(q(el, ".win").tagName.toLowerCase()).toBe("rect");
    expect(el.querySelector("path.dll")).not.toBeNull();
    expect(q(el, ".dlg").hidden).toBe(false);
  });

  it("says a window starting tomorrow or later by its day, and a forecast window as such", async () => {
    const { card } = await open({
      raw_today: hours(10, 0, 12, () => 5),
      forecast: hours(10, 12, 40, (i) => 3 + (i % 3)),
    });
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ need: 0, hours: 1, bat: NaN }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap small").textContent).toContain("Cheapest for 1 h");
    expect(q(el, ".cheap small").textContent).toContain("(forecast)");
    expect(q(el, ".cheap b").textContent).toMatch(/^(today|tomorrow|[A-Za-z]+) /);
  });

  it("names a window on a day after tomorrow by its weekday", async () => {
    const { card } = await open({
      raw_today: hours(10, 0, 12, () => 9),
      forecast: hours(12, 0, 24, () => 1),
    });
    vi.spyOn(card.ev, "plan").mockReturnValue(
      planOf({ hours: 1, deadline: NOW.getTime() + 72 * HOUR }),
    );
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap b").textContent).toMatch(/^[A-Za-z]{3}/);
    expect(q(el, ".cheap b").textContent).not.toMatch(/^(today|tomorrow)/);
  });

  it("says a tomorrow window", async () => {
    const { card } = await open({
      raw_today: hours(10, 0, 24, () => 9),
      raw_tomorrow: hours(11, 0, 24, (i) => (i === 3 ? 0.1 : 5)),
    });
    vi.spyOn(card.ev, "plan").mockReturnValue(
      planOf({ hours: 1, deadline: NOW.getTime() + 30 * HOUR }),
    );
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap b").textContent).toMatch(/^tomorrow 03/);
  });

  it("says the car is at its limit when it needs nothing", async () => {
    const { card } = await open();
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ need: 0, hours: 0 }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap").textContent).toBe("Cheapest windowZoe is at its limit");
  });

  it("says The car is at its limit for a car without a name", async () => {
    const { card } = await open();
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ need: 0, hours: 0, car: {} }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap b").textContent).toBe("The car is at its limit");
  });

  it("shows no cheapest window when the plan is unknown", async () => {
    const { card } = await open();
    vi.spyOn(card.ev, "plan").mockReturnValue(null);
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap").textContent).toBe("");
  });

  it("shows no cheapest window while the need is not a number", async () => {
    const { card } = await open();
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ need: NaN, hours: NaN }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".cheap").textContent).toBe("");
  });

  it("leaves the cheapest window out when asked to", async () => {
    const { card } = await open();
    const plan = vi.spyOn(card.ev, "plan").mockReturnValue(planOf());
    const el = host(card);
    card.ev.prices.chart(el, undefined, PRICE, false)();
    expect(q(el, ".clg").hidden).toBe(true);
    expect(q(el, ".cheap").hidden).toBe(true);
    expect(q(el, ".cheap").textContent).toBe("");
    expect(el.querySelector(".win")).toBeNull();
    expect(plan).not.toHaveBeenCalled();
    expect(q(el, ".dlg").hidden).toBe(true);
    expect(el.querySelector(".cs")?.children).toHaveLength(0);
  });

  it("draws the chart from another price sensor named by the config", async () => {
    const { card } = await mountEv(
      { charger: CHARGER, cars: [CAR], prices: PRICE },
      { "sensor.price": "9", "sensor.other": ["2", { raw_today: TODAY }] },
    );
    const el = host(card);
    card.ev.prices.chart(el, undefined, { entity: "sensor.other" }, false)();
    expect(q(el, ".now").textContent).toContain("2.00");
    expect(el.querySelector("path.rl")).not.toBeNull();
  });

  it("falls back to an empty config without prices", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [CAR] });
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".evprice").hidden).toBe(true);
  });

  it("draws only the forecast when nothing is published, and skips a day line left of the chart", async () => {
    const { card } = await open({ forecast: hours(10, 20, 4, (i) => 1 + i) });
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(el.querySelector("path.rl")).toBeNull();
    expect(el.querySelector("path.fl2")).not.toBeNull();
    expect(el.querySelectorAll("path.day")).toHaveLength(0);
  });

  it("works with an ev config that names no cars", async () => {
    const { card } = await open();
    Reflect.deleteProperty(card._config.ev ?? {}, "cars");
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".pcar").hidden).toBe(true);
  });

  it("does not draw the deadline when it falls after the last hour", async () => {
    const { card } = await open({ raw_today: hours(10, 0, 24, (i) => 1 + (i % 3)) });
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ deadline: NOW.getTime() + 100 * HOUR }));
    const el = host(card);
    card.ev.prices.chart(el)();
    expect(q(el, ".dlg").hidden).toBe(true);
    expect(el.querySelector("path.dll")).toBeNull();
  });

  it("draws a flat chart and no now line when the prices are all in the past", async () => {
    const { card } = await open({ raw_today: hours(9, 0, 6, () => 0) });
    const el = host(card);
    vi.setSystemTime(new Date(2026, 0, 9, 3, 30));
    card.ev.prices.chart(el)();
    expect(el.querySelector("path.nowl")).not.toBeNull();
    vi.setSystemTime(new Date(2026, 0, 10, 12));
    const el2 = host(card);
    card.ev.prices.chart(el2)();
    expect(el2.querySelector("path.nowl")).toBeNull();
  });
});

describe("reading a price off the chart", () => {
  function rect(width: number): void {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 10,
      top: 0,
      right: 10 + width,
      bottom: 100,
      width,
      height: 100,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    });
  }

  async function drawn() {
    const { card } = await open();
    const el = host(card);
    rect(500);
    card.ev.prices.chart(el)();
    const wrap = q(el, ".pwrap");
    const capture = vi.fn();
    Object.assign(wrap, {
      setPointerCapture: capture,
      hasPointerCapture: vi.fn(() => true),
    });
    return { el, wrap, capture, scrub: q(el, ".scrub") };
  }

  it("uses the chart's width for its drawing", async () => {
    const { el } = await drawn();
    expect(q(el, "svg.pchart").getAttribute("viewBox")).toBe("0 0 500 120");
  });

  it("shows the hour under the finger with its price, and hides it a moment after the finger lifts", async () => {
    const { wrap, capture, scrub } = await drawn();
    wrap.dispatchEvent(pointer("pointerdown", 260));
    expect(capture).toHaveBeenCalledWith(1);
    expect(scrub.hidden).toBe(false);
    expect(q(scrub, "span").textContent).toMatch(/\d+\.\d\d kr/);
    wrap.dispatchEvent(pointer("pointermove", 400));
    expect(scrub.hidden).toBe(false);
    const later = vi.spyOn(globalThis, "setTimeout");
    wrap.dispatchEvent(pointer("pointerup", 400));
    expect(scrub.hidden).toBe(false);
    expect(later).toHaveBeenLastCalledWith(expect.any(Function), 1800);
    const hide = later.mock.lastCall?.[0];
    if (typeof hide === "function") hide();
    expect(scrub.hidden).toBe(true);
  });

  it("marks a forecast hour", async () => {
    const { wrap, scrub } = await drawn();
    wrap.dispatchEvent(pointer("pointerdown", 509));
    expect(q(scrub, "span").textContent).toContain("forecast");
  });

  it("keeps the readout while another touch starts before it is hidden", async () => {
    const { wrap, scrub } = await drawn();
    wrap.dispatchEvent(pointer("pointerdown", 260));
    const clear = vi.spyOn(globalThis, "clearTimeout");
    wrap.dispatchEvent(pointer("pointercancel", 260));
    wrap.dispatchEvent(pointer("pointerdown", 300));
    expect(clear).toHaveBeenCalled();
    expect(scrub.hidden).toBe(false);
  });

  it("follows a mouse without capture and hides at once when it leaves", async () => {
    const { wrap, capture, scrub } = await drawn();
    wrap.dispatchEvent(pointer("pointerdown", 100, "mouse"));
    expect(capture).not.toHaveBeenCalled();
    wrap.dispatchEvent(pointer("pointermove", 120, "mouse"));
    expect(scrub.hidden).toBe(false);
    wrap.dispatchEvent(pointer("pointerup", 120, "mouse"));
    expect(scrub.hidden).toBe(true);
    wrap.dispatchEvent(pointer("pointermove", 120, "mouse"));
    expect(scrub.hidden).toBe(false);
    wrap.dispatchEvent(pointer("pointerleave", 120, "mouse"));
    expect(scrub.hidden).toBe(true);
  });

  it("ignores a moving touch that is not captured, and a touch that leaves", async () => {
    const { wrap, scrub } = await drawn();
    Object.assign(wrap, { hasPointerCapture: vi.fn(() => false) });
    wrap.dispatchEvent(pointer("pointermove", 200));
    expect(scrub.hidden).toBe(true);
    wrap.dispatchEvent(pointer("pointerdown", 200));
    wrap.dispatchEvent(pointer("pointerleave", 200));
    expect(scrub.hidden).toBe(false);
  });

  it("reads nothing outside the hours drawn", async () => {
    const { card } = await open({ raw_today: hours(10, 0, 3, () => 1) });
    const el = host(card);
    rect(500);
    card.ev.prices.chart(el)();
    const wrap = q(el, ".pwrap");
    wrap.dispatchEvent(pointer("pointerdown", 0, "mouse"));
    expect(q(el, ".scrub").hidden).toBe(true);
  });

  it("reads nothing before anything is drawn", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [CAR], prices: PRICE });
    const el = host(card);
    card.ev.prices.chart(el);
    q(el, ".pwrap").dispatchEvent(pointer("pointerdown", 20, "mouse"));
    expect(q(el, ".scrub").hidden).toBe(true);
  });
});

describe("the price helpers", () => {
  it("says a price in the sensor's unit, or the one the config names", async () => {
    const { card } = await open();
    expect(card.ev.prices.text(1.5)).toBe(
      `${(1.5).toLocaleString("en", { minimumFractionDigits: 2 })} kr`,
    );
    expect(card.ev.prices.text(1.5, { entity: "sensor.price", unit: "øre" })).toContain("øre");
    expect(card.ev.prices.text(NaN)).toBe("");
  });

  it("says a price without prices configured", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [CAR] });
    expect(card.ev.prices.text(2, undefined)).toMatch(/2/);
  });

  it("works out the cheapest hours for the plan, and none without one", async () => {
    const { card } = await open({ raw_today: TODAY });
    const series = priceSeries(card._st("sensor.price"));
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ hours: 2 }));
    const r = card.ev.prices.cheapest(series);
    expect(r.L).toBe(2);
    expect(r.best).not.toBeNull();
    expect(r.dl).toBe(Infinity);
    vi.spyOn(card.ev, "plan").mockReturnValue(null);
    expect(card.ev.prices.cheapest(series, false).best).toBeNull();
  });
});

describe("the bars in the charger's label", () => {
  it("marks the cheapest window and says its hours and price", async () => {
    const { card } = await open({
      raw_today: hours(10, 12, 12, (i) => (i === 4 || i === 5 ? 0.2 : 2 + i / 10)),
    });
    vi.spyOn(card.ev, "plan").mockReturnValue(planOf({ hours: 2 }));
    const spk = card.ev.prices.spark();
    expect(spk?.querySelectorAll("rect")).toHaveLength(12);
    expect(spk?.querySelectorAll("rect.w")).toHaveLength(2);
    expect(spk?.querySelector("rect.n")).not.toBeNull();
    expect(q(spk ?? document.body, ".evwin").textContent).toMatch(/^16–18 · 0\.20 /);
  });

  it("marks forecast hours", async () => {
    const { card } = await open({
      raw_today: hours(10, 12, 2, () => 1),
      forecast: hours(10, 14, 6, (i) => 1 + i),
    });
    const spk = card.ev.prices.spark();
    expect(spk?.querySelectorAll("rect.f")).toHaveLength(6);
    expect(spk?.querySelector(".evwin")).toBeNull();
  });

  it("leaves the window's tag out when it starts after the bars", async () => {
    const { card } = await open({
      raw_today: hours(10, 12, 12, () => 1),
      raw_tomorrow: [...hours(11, 0, 12, () => 5), ...hours(11, 12, 2, () => 0.1)],
    });
    vi.spyOn(card.ev, "plan").mockReturnValue(
      planOf({ hours: 1, deadline: NOW.getTime() + 100 * HOUR }),
    );
    const spk = card.ev.prices.spark();
    expect(spk?.querySelector(".evwin")).toBeNull();
    expect(spk?.querySelectorAll("rect")).toHaveLength(24);
  });

  it("draws bars of the least height when every price is zero", async () => {
    const { card } = await open({ raw_today: hours(10, 12, 8, () => 0) });
    const spk = card.ev.prices.spark();
    expect(spk?.querySelectorAll("rect")).toHaveLength(8);
    expect(spk?.querySelector("rect")?.getAttribute("height")).toBe("2.0");
  });

  it("draws bars of the least height when every price is the same below zero", async () => {
    const { card } = await open({ raw_today: hours(10, 12, 8, () => -1) });
    expect(card.ev.prices.spark()?.querySelector("rect")?.getAttribute("height")).toBe("2.0");
  });

  it("draws nothing when fewer than six hours are left", async () => {
    const { card } = await open({ raw_today: hours(10, 12, 5, () => 1) });
    expect(card.ev.prices.spark()).toBeNull();
  });

  it("draws nothing without a price sensor", async () => {
    const { card } = await mountEv({ charger: CHARGER, cars: [CAR] });
    expect(card.ev.prices.spark()).toBeNull();
  });
});

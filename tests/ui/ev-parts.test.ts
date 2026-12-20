import { afterEach, describe, expect, it, vi } from "vitest";
import { duration } from "../../src/model/ev.ts";
import type { Redraw } from "../../src/ui/ev/types.ts";
import type { Mounted } from "../fixtures/card.ts";
import { CAR, CHARGER, ctx, host, mountEv, q } from "../fixtures/ev.ts";
import type { StateSpec } from "../fixtures/hass.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.replaceChildren();
});

async function setup(
  charger: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
  cars: readonly Readonly<Record<string, unknown>>[] = [CAR],
): Promise<{
  m: Mounted;
  card: Mounted["card"];
  c: ReturnType<typeof ctx>["c"];
  redraw: ReturnType<typeof ctx>["redraw"];
  el: HTMLElement;
}> {
  const m = await mountEv({ charger, cars }, states);
  const { c, redraw } = ctx(m.card);
  return { m, card: m.card, c, redraw, el: host(m.card) };
}

function run(draw: Redraw | null): Redraw {
  if (!draw) throw new Error("no part");
  draw();
  return draw;
}

function calls(m: Mounted): unknown[] {
  return m.hass.calls.map((x) => [x.domain, x.service, x.data]);
}

function clock(at: Date): void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at);
}

function text(root: ParentNode, selector: string): string | null {
  return q(root, selector).textContent;
}

describe("the charger's hero", () => {
  it("says what the charger does, why, and at what power", async () => {
    const { card, c, el } = await setup(
      { ...CHARGER, icon: "mdi:ev-station" },
      {
        "sensor.wb_status": "charging_normal",
        "sensor.wb_power": "7400",
        "sensor.wb_reason": "Scheduled",
        "select.wb_force": "0",
      },
    );
    run(card.ev.charger.hero(c, el));
    expect(text(el, ".st")).toBe("charging normal");
    expect(text(el, ".why")).toBe("Scheduled");
    expect(q(el, ".evhero").className).toBe("evhero on");
    expect(text(el, ".evkw b")).toBe("7.4 kW");
    expect(q(el, ".evovr").hidden).toBe(false);
    expect(q(el, ".evovr").className).toBe("evovr");
    expect(q(el, '[data-f="neutral"]').classList.contains("cur")).toBe(true);
    expect(text(el, ".ovn")).toBe("");
    expect(q(el, ".everr").hidden).toBe(true);
  });

  it("forces or pauses charging at a tap, and shows it before the charger does", async () => {
    clock(new Date("2026-01-10T12:00:00Z"));
    const { m, card, c, redraw, el } = await setup(CHARGER, {
      "sensor.wb_status": "waiting",
      "select.wb_force": "0",
    });
    const draw = run(card.ev.charger.hero(c, el));
    q(el, '[data-f="on"]').click();
    expect(calls(m)).toEqual([
      ["select", "select_option", { entity_id: "select.wb_force", option: "2" }],
    ]);
    expect(redraw).toHaveBeenCalledTimes(1);
    draw();
    expect(q(el, ".evovr").className).toBe("evovr on");
    expect(q(el, '[data-f="on"]').classList.contains("cur")).toBe(true);
    expect(text(el, ".ovn")).toContain("Charging now");
    q(el, '[data-f="off"]').click();
    draw();
    expect(q(el, ".evovr").className).toBe("evovr pause");
    expect(text(el, ".ovn")).toContain("No charging until");
    // 15 s on without the charger confirming it: what the charger says comes back
    vi.setSystemTime(new Date("2026-01-10T12:00:16Z"));
    draw();
    expect(q(el, ".evovr").className).toBe("evovr");
  });

  it("takes the charger's word once it has the value chosen", async () => {
    const { m, card, c, el } = await setup(
      { ...CHARGER, force_states: { on: "Force" } },
      { "sensor.wb_status": "waiting", "select.wb_force": "0" },
    );
    const draw = run(card.ev.charger.hero(c, el));
    q(el, '[data-f="on"]').click();
    m.set({ "select.wb_force": "Force", "sensor.wb_status": "waiting" });
    draw();
    expect(q(el, ".evovr").className).toBe("evovr on");
    expect(card.ev.charger.shared(c).pend.has("force")).toBe(false);
  });

  it("says when the charger cannot be reached, and shows no reason then", async () => {
    const { card, c, el, m } = await setup(CHARGER, {
      "sensor.wb_status": "unavailable",
      "sensor.wb_reason": "Scheduled",
    });
    const draw = run(card.ev.charger.hero(c, el));
    expect(text(el, ".st")).toBe("unavailable");
    expect(text(el, ".why")).toBe("The charger cannot be reached");
    expect(q(el, ".evovr").className).toBe("evovr off");
    expect(text(el, ".evkw b")).toBe("–");
    m.set({ "sensor.wb_status": "" });
    draw();
    expect(text(el, ".st")).toBe("unavailable");
  });

  it("leaves out a reason of none, and shows a connected charger as waiting", async () => {
    const { card, c, el, m } = await setup(CHARGER, {
      "sensor.wb_status": "idle",
      "binary_sensor.wb_connected": "on",
      "sensor.wb_reason": "-none-",
    });
    const draw = run(card.ev.charger.hero(c, el));
    expect(text(el, ".why")).toBe("");
    expect(q(el, ".evhero").className).toBe("evhero mid");
    m.set({ "binary_sensor.wb_connected": "off", "sensor.wb_reason": "none" });
    draw();
    expect(q(el, ".evhero").className).toBe("evhero");
  });

  it("shows the charger's error, but not none or unavailable", async () => {
    const { card, c, el, m } = await setup(CHARGER, {
      "sensor.wb_status": "error",
      "sensor.wb_error": "Ground fault",
    });
    const draw = run(card.ev.charger.hero(c, el));
    expect(q(el, ".everr").hidden).toBe(false);
    expect(text(el, ".everr")).toBe("⚠ Ground fault");
    m.set({ "sensor.wb_error": "None" });
    draw();
    expect(q(el, ".everr").hidden).toBe(true);
    expect(text(el, ".everr")).toBe("");
    m.set({ "sensor.wb_error": "unavailable" });
    draw();
    expect(q(el, ".everr").hidden).toBe(true);
  });

  it("has no Force and Pause without a force entity", async () => {
    const { card, c, el } = await setup(
      { status: "sensor.wb_status" },
      { "sensor.wb_status": "idle" },
    );
    run(card.ev.charger.hero(c, el));
    expect(q(el, ".evovr").hidden).toBe(true);
    expect(text(el, ".why")).toBe("");
  });

  it("shares one state between the parts of a window", async () => {
    const { card, c } = await setup(CHARGER);
    expect(card.ev.charger.shared(c)).toBe(card.ev.charger.shared(c));
  });
});

describe("this session", () => {
  it("shows the energy, the cost and when it started, while a car is connected", async () => {
    const { card, c, el, m } = await setup(CHARGER, {
      "sensor.wb_status": "charging",
      "sensor.wb_session": ["8.2", { unit_of_measurement: "kWh" }],
      "sensor.wb_cost": ["112.5", { unit_of_measurement: "DKK" }],
      "sensor.wb_start_cost": "100",
      "sensor.wb_start": "2026-01-10 08:30:00",
    });
    const draw = run(card.ev.charger.session(c, el));
    const tiles = [...el.querySelectorAll(".evt")].map((b) => [
      b.querySelector("small")?.textContent,
      b.querySelector("b")?.textContent,
      b.querySelector("span")?.textContent,
    ]);
    const start = new Date(2026, 0, 10, 8, 30);
    expect(tiles).toEqual([
      ["This session", "8.2 kWh", ""],
      ["Session cost", "12.50 DKK", ""],
      [
        "Started",
        start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        start.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }),
      ],
    ]);
    expect(q(el, ".evsess").hidden).toBe(false);
    m.set({
      "sensor.wb_status": "charging",
      "sensor.wb_start": "soon",
      "sensor.wb_start_cost": "x",
    });
    draw();
    expect(el.querySelectorAll(".evt b")[1]?.textContent).toBe("–");
    expect(el.querySelectorAll(".evt b")[2]?.textContent).toBe("–");
    m.set({ "sensor.wb_status": "idle" });
    draw();
    expect(q(el, ".evsess").hidden).toBe(true);
  });

  it("shows no start without a start entity", async () => {
    const { card, c, el } = await setup(
      { status: "sensor.wb_status" },
      { "sensor.wb_status": "charging" },
    );
    run(card.ev.charger.session(c, el));
    expect([...el.querySelectorAll(".evt b")].map((b) => b.textContent)).toEqual(["–", "–", "–"]);
  });

  it("has no tiles to show without ev:", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    const el = host(card);
    run(card.ev.charger.session(ctx(card).c, el));
    expect(q(el, ".evsess").hidden).toBe(true);
  });
});

describe("the price block", () => {
  it("uses the block's own sensor and unit, and the cheapest window only with cars", async () => {
    const { card, c, el, redraw } = await setup(CHARGER, {}, [CAR]);
    card._config = {
      ...card._config,
      ev: {
        title: null,
        picture: undefined,
        ...card._config.ev,
        charger: CHARGER,
        cars: [CAR],
        prices: { entity: "sensor.price", unit: "kr" },
      },
    };
    const prices = vi.spyOn(card.ev.prices, "chart").mockReturnValue(() => undefined);
    card.ev.charger.prices(c, el, {});
    expect(prices).toHaveBeenLastCalledWith(
      el,
      expect.any(Function),
      { entity: "sensor.price", unit: "kr" },
      true,
    );
    card.ev.charger.prices(c, el, { entity: "sensor.other", unit: "€", cheapest: false });
    expect(prices).toHaveBeenLastCalledWith(
      el,
      expect.any(Function),
      { entity: "sensor.other", unit: "€" },
      false,
    );
    const again = prices.mock.lastCall?.[1];
    again?.();
    expect(redraw).toHaveBeenCalledTimes(1);
  });

  it("is left out without a price sensor, and has no cheapest window without cars", async () => {
    const { card, c, el } = await setup(CHARGER, {}, []);
    const prices = vi.spyOn(card.ev.prices, "chart").mockReturnValue(() => undefined);
    expect(card.ev.charger.prices(c, el, {})).toBeNull();
    expect(prices).not.toHaveBeenCalled();
    card.ev.charger.prices(c, el, { entity: "sensor.price" });
    expect(prices).toHaveBeenLastCalledWith(
      el,
      expect.any(Function),
      { entity: "sensor.price" },
      false,
    );
  });

  it("draws nothing without ev: and no block sensor", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    expect(card.ev.charger.prices(ctx(card).c, host(card), {})).toBeNull();
  });
});

const MODE = {
  ...CHARGER,
  ready_energy: "number.wb_energy",
};

const MODE_STATES: Readonly<Record<string, StateSpec>> = {
  "sensor.wb_status": "waiting",
  "select.wb_mode": "5",
  "select.wb_force": "0",
  "time.wb_ready": "07:30:00",
  "number.wb_max_price": ["2.5", { unit_of_measurement: "kr" }],
  "number.wb_energy": ["10", { unit_of_measurement: "kWh" }],
  "sensor.zoe_battery": "40",
  "number.zoe_target": "80",
};

describe("the charge mode", () => {
  it("is hidden without a mode entity", async () => {
    const { card, c, el } = await setup({ status: "sensor.wb_status" });
    const draw = run(card.ev.charger.mode(c, el));
    expect(q(el, ".evmc").hidden).toBe(true);
    draw();
    expect(q(el, ".evmc").classList.contains("off")).toBe(false);
  });

  it("offers only the modes the charger has and can set", async () => {
    const { card, c, el } = await setup(
      { status: "sensor.wb_status", mode: "select.wb_mode", modes: { auto: "soon", now: 7 } },
      { "sensor.wb_status": "idle", "select.wb_mode": "7" },
    );
    run(card.ev.charger.mode(c, el));
    const shownModes = [...el.querySelectorAll<HTMLButtonElement>(".seg button")]
      .filter((b) => !b.hidden)
      .map((b) => [b.dataset.m, b.disabled]);
    expect(shownModes).toEqual([
      ["now", false],
      ["auto", true],
    ]);
    expect(q(el, '[data-m="now"]').classList.contains("cur")).toBe(true);
    expect(q(el, ".opt.now").hidden).toBe(false);
    expect(q(el, ".opt.ready").hidden).toBe(true);
    expect(text(el, ".vr")).toBe("–");
    expect(text(el, ".vp")).toBe("–");
    expect(text(el, ".mpu")).toBe("¢/kWh");
  });

  it("leaves out a mode set to nothing", async () => {
    const { card, c, el } = await setup(
      { ...MODE, modes: { price: null, ready: false, now: undefined } },
      MODE_STATES,
    );
    run(card.ev.charger.mode(c, el));
    expect(
      [...el.querySelectorAll<HTMLButtonElement>(".seg button")].filter((b) => !b.hidden),
    ).toEqual([]);
    expect(q(el, ".card").classList.contains("none")).toBe(true);
  });

  it("sets the mode chosen, ends Force, and asks the charger for what Ready by needs", async () => {
    clock(new Date("2026-01-10T12:00:00Z"));
    const { m, card, c, el, redraw } = await setup(MODE, {
      ...MODE_STATES,
      "select.wb_mode": "3",
      "select.wb_force": "2",
    });
    const draw = run(card.ev.charger.mode(c, el));
    expect(q(el, '[data-m="now"]').classList.contains("cur")).toBe(true);
    expect(q(el, ".evmc").classList.contains("over")).toBe(true);
    q(el, '[data-m="ready"]').click();
    expect(calls(m)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_energy", value: 20 }],
      ["select", "select_option", { entity_id: "select.wb_mode", option: "5" }],
      ["select", "select_option", { entity_id: "select.wb_force", option: "0" }],
    ]);
    expect(redraw).toHaveBeenCalledTimes(1);
    draw();
    expect(q(el, '[data-m="ready"]').classList.contains("cur")).toBe(true);
    expect(q(el, ".evmc").classList.contains("over")).toBe(false);
    // Force already ended: only the mode
    q(el, '[data-m="price"]').click();
    expect(calls(m).slice(3)).toEqual([
      ["select", "select_option", { entity_id: "select.wb_mode", option: "4" }],
    ]);
    // a mode it does not have, or one to come, does nothing
    q(el, '[data-m="auto"]').click();
    expect(calls(m)).toHaveLength(4);
  });

  it("does nothing for a mode still to come", async () => {
    const { m, card, c, el } = await setup({ ...MODE, modes: { auto: "soon" } }, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    q(el, '[data-m="auto"]').dispatchEvent(new MouseEvent("click"));
    expect(calls(m)).toEqual([]);
  });

  it("asks for Ready by's energy once, not again on the redraw it causes", async () => {
    clock(new Date("2026-01-10T12:00:00Z"));
    const { m, card, c, el } = await setup(MODE, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    q(el, '[data-m="ready"]').click();
    q(el, '[data-m="ready"]').click();
    expect(calls(m).filter((x) => JSON.stringify(x).includes("wb_energy"))).toHaveLength(1);
    vi.setSystemTime(new Date("2026-01-10T12:00:06Z"));
    q(el, '[data-m="ready"]').click();
    expect(calls(m).filter((x) => JSON.stringify(x).includes("wb_energy"))).toHaveLength(2);
  });

  it("leaves Ready by's energy to an automation when told, or when nothing is missing", async () => {
    const { m, card, c, el } = await setup({ ...MODE, ready_energy_write: false }, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    q(el, '[data-m="ready"]').click();
    expect(calls(m)).toEqual([
      ["select", "select_option", { entity_id: "select.wb_mode", option: "5" }],
    ]);
    const full = await setup(MODE, { ...MODE_STATES, "sensor.zoe_battery": "90" });
    run(full.card.ev.charger.mode(full.c, full.el));
    q(full.el, '[data-m="ready"]').click();
    expect(calls(full.m)).toEqual([
      ["select", "select_option", { entity_id: "select.wb_mode", option: "5" }],
    ]);
  });

  it("charges Ready by to the override, else to the daily target", async () => {
    const ov = await setup(
      { ...MODE, ready_override: "number.wb_ov", ready_percent: "number.wb_daily" },
      { ...MODE_STATES, "number.wb_ov": "60", "number.wb_daily": "70" },
    );
    run(ov.card.ev.charger.mode(ov.c, ov.el));
    q(ov.el, '[data-m="ready"]').click();
    expect(calls(ov.m)[0]).toEqual([
      "number",
      "set_value",
      { entity_id: "number.wb_energy", value: 10 },
    ]);
    const daily = await setup(
      { ...MODE, ready_percent: "number.wb_daily" },
      { ...MODE_STATES, "number.wb_daily": "70" },
    );
    run(daily.card.ev.charger.mode(daily.c, daily.el));
    q(daily.el, '[data-m="ready"]').click();
    expect(calls(daily.m)[0]).toEqual([
      "number",
      "set_value",
      { entity_id: "number.wb_energy", value: 15 },
    ]);
  });

  it("shows the ready time and the price limit, and sets them", async () => {
    const { m, card, c, el, redraw } = await setup(MODE, MODE_STATES);
    const draw = run(card.ev.charger.mode(c, el));
    const rt = q<HTMLInputElement>(el, ".rt");
    const mp = q<HTMLInputElement>(el, ".mp");
    expect(rt.value).toBe("07:30");
    expect(text(el, ".vr")).toBe("07:30");
    expect(mp.value).toBe("2.5");
    expect(text(el, ".vp")).toBe("< 2.5 kr");
    expect(text(el, ".mpu")).toBe("kr/kWh");
    rt.value = "06:15";
    rt.dispatchEvent(new Event("change"));
    expect(calls(m)[0]).toEqual([
      "time",
      "set_value",
      { entity_id: "time.wb_ready", time: "06:15:00" },
    ]);
    expect(redraw).toHaveBeenCalled();
    draw();
    // the charger has not said it yet: the time chosen stays
    expect(rt.value).toBe("06:15");
    mp.value = "1.5";
    mp.dispatchEvent(new Event("change"));
    mp.value = "";
    mp.dispatchEvent(new Event("change"));
    expect(calls(m).slice(1)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_energy", value: 20 }],
      ["number", "set_value", { entity_id: "number.wb_max_price", value: 1.5 }],
    ]);
    draw();
    expect(text(el, ".vp")).toBe("< 1.5 kr");
  });

  it("sets no ready time when the field is cleared", async () => {
    const { m, card, c, el, redraw } = await setup(MODE, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    const rt = q<HTMLInputElement>(el, ".rt");
    rt.value = "";
    rt.dispatchEvent(new Event("change"));
    expect(calls(m)).toEqual([]);
    expect(redraw).not.toHaveBeenCalled();
  });

  it("reads a time of whole hours", async () => {
    const { m, card, c, el } = await setup(MODE, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    const rt = q<HTMLInputElement>(el, ".rt");
    vi.spyOn(rt, "value", "get").mockReturnValue("6");
    rt.dispatchEvent(new Event("change"));
    expect(calls(m)[0]).toEqual([
      "time",
      "set_value",
      { entity_id: "time.wb_ready", time: "06:00:00" },
    ]);
  });

  it("keeps what is being typed", async () => {
    const { card, c, el } = await setup(MODE, MODE_STATES);
    const draw = run(card.ev.charger.mode(c, el));
    const rt = q<HTMLInputElement>(el, ".rt");
    const mp = q<HTMLInputElement>(el, ".mp");
    rt.focus();
    rt.value = "05:00";
    draw();
    expect(rt.value).toBe("05:00");
    mp.focus();
    mp.value = "9";
    draw();
    expect(mp.value).toBe("9");
    mp.blur();
  });

  it("goes back to the charger's ready time after 15 s", async () => {
    clock(new Date("2026-01-10T12:00:00Z"));
    const { m, card, c, el } = await setup(MODE, MODE_STATES);
    const draw = run(card.ev.charger.mode(c, el));
    const rt = q<HTMLInputElement>(el, ".rt");
    rt.value = "06:15";
    rt.dispatchEvent(new Event("change"));
    vi.setSystemTime(new Date("2026-01-10T12:00:16Z"));
    draw();
    expect(rt.value).toBe("07:30");
    m.set({ "time.wb_ready": "06:15:00" });
    rt.value = "06:15";
    rt.dispatchEvent(new Event("change"));
    draw();
    expect(rt.value).toBe("06:15");
  });

  it("points its notch at the mode chosen", async () => {
    const { card, c, el } = await setup(MODE, MODE_STATES);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.dataset.m ? new DOMRect(100, 0, 60, 30) : new DOMRect(20, 40, 300, 50);
    });
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".card").style.getPropertyValue("--nx")).toBe("110px");
  });

  it("dims while the charger cannot be reached", async () => {
    const { card, c, el } = await setup(MODE, {
      ...MODE_STATES,
      "sensor.wb_status": "unavailable",
    });
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".evmc").classList.contains("off")).toBe(true);
  });
});

describe("Charge to", () => {
  it("works out where the charger's energy takes the battery, and steps it by 5 %", async () => {
    clock(new Date("2026-01-10T12:00:00Z"));
    const { m, card, c, el, redraw } = await setup(MODE, MODE_STATES);
    const draw = run(card.ev.charger.mode(c, el));
    expect(q(el, ".rgo").hidden).toBe(false);
    expect(text(el, ".rgv")).toBe("60 %");
    expect(text(el, ".rgs")).toBe("");
    expect(q(el, ".rga").hidden).toBe(true);
    expect(q(el, ".rgo2").hidden).toBe(false);
    expect(q(el, ".rclr").hidden).toBe(true);
    q(el, '[data-d="1"]').click();
    expect(calls(m)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_energy", value: 12.5 }],
    ]);
    expect(redraw).toHaveBeenCalledTimes(1);
    draw();
    // before the charger has the energy, the bar shows it
    expect(text(el, ".rgv")).toBe("65 %");
    vi.setSystemTime(new Date("2026-01-10T12:00:16Z"));
    draw();
    expect(text(el, ".rgv")).toBe("60 %");
  });

  it("never steps below the battery, and does nothing off a step", async () => {
    const { m, card, c, el } = await setup(MODE, {
      ...MODE_STATES,
      "number.wb_energy": ["0", { unit_of_measurement: "kWh" }],
    });
    run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgv")).toBe("40 %");
    expect(q<HTMLButtonElement>(el, '[data-d="-1"]').disabled).toBe(true);
    q(el, '[data-d="-1"]').click();
    q(el, ".rgo").click();
    expect(calls(m)).toEqual([]);
  });

  it("is hidden when it cannot be worked out", async () => {
    const { m, card, c, el } = await setup(MODE, { ...MODE_STATES, "number.wb_energy": "unknown" });
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".rgo").hidden).toBe(true);
    expect(text(el, ".rgv")).toBe("–");
    expect(text(el, ".rgav")).toBe("–");
    expect(q(el, ".rinfo").textContent.trim()).toBe("");
    q(el, '[data-d="1"]').click();
    expect(calls(m)).toEqual([]);
  });

  it("is hidden without anything to set", async () => {
    const { card, c, el } = await setup({ ...CHARGER, ready_energy: "" }, MODE_STATES);
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".rgo").hidden).toBe(true);
  });

  it("sets the daily percentage itself when the charger has one", async () => {
    const { m, card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "70" },
    );
    const draw = run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgv")).toBe("70 %");
    q(el, '[data-d="1"]').click();
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_pct", value: 75 }]]);
    draw();
    expect(text(el, ".rgv")).toBe("75 %");
    m.set({ "number.wb_pct": "75" });
    draw();
    m.set({ "number.wb_pct": "0" });
    draw();
    expect(text(el, ".rgv")).toBe("80 %");
  });

  it("aims at the daily percentage when the car has no limit", async () => {
    const { card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "90", "number.zoe_target": "unknown" },
    );
    run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgv")).toBe("90 %");
  });

  it("says when the car will stop at its limit first, and how long it takes", async () => {
    const { card, c, el } = await setup(MODE, {
      ...MODE_STATES,
      "number.wb_energy": ["25", { unit_of_measurement: "kWh" }],
    });
    run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgv")).toBe("90 %");
    expect(text(el, ".rsum")).toBe(
      `25.0 kWh · ${duration((25 / 11) * 60)} · the car stops at its limit`,
    );
    expect([...el.querySelectorAll(".rk span")].map((x) => x.textContent)).toEqual([
      "40 %",
      "80 %",
    ]);
    expect(q<HTMLButtonElement>(el, '[data-d="1"]').disabled).toBe(false);
  });
});

const OV = {
  ...MODE,
  ready_override: "number.wb_ov",
  ready_override_until: ["timer.wb_a", "timer.wb_b"],
};

describe("Charge to, overridden", () => {
  it("sets an override to what it aims at now, and goes back to automatic", async () => {
    const { m, card, c, el, redraw } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": ["0", { step: 5, min: 10, max: 90 }],
    });
    const draw = run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgs")).toBe("automatic");
    expect(q(el, ".rga").hidden).toBe(false);
    expect(q(el, ".rgo2").hidden).toBe(true);
    expect(text(el, ".rgav")).toBe("60 %");
    // nothing to step or clear while automatic
    q(el, '[data-d="1"]').click();
    q(el, ".rclr").click();
    expect(calls(m)).toEqual([]);
    q(el, ".rset").click();
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_ov", value: 60 }]]);
    expect(redraw).toHaveBeenCalledTimes(1);
    draw();
    expect(text(el, ".rgs")).toBe("override");
    expect(q(el, ".rclr").hidden).toBe(false);
    expect(text(el, ".rgv")).toBe("60 %");
  });

  it("keeps an override within the helper's bounds", async () => {
    const { m, card, c, el } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": ["0", { step: 10, min: 70, max: 75 }],
    });
    run(card.ev.charger.mode(c, el));
    q(el, ".rset").click();
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_ov", value: 70 }]]);
  });

  it("steps an override, never past its bounds, and clears it", async () => {
    const { m, card, c, el } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": ["70", { step: 5, min: 10, max: 75 }],
    });
    const draw = run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgs")).toBe("override");
    expect(text(el, ".rgv")).toBe("70 %");
    expect(q<HTMLButtonElement>(el, '[data-d="1"]').disabled).toBe(false);
    q(el, '[data-d="1"]').click();
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_ov", value: 75 }]]);
    m.set({ "number.wb_ov": ["75", { step: 5, min: 10, max: 75 }] });
    draw();
    expect(q<HTMLButtonElement>(el, '[data-d="1"]').disabled).toBe(true);
    q(el, '[data-d="1"]').click();
    q(el, ".rgo").click();
    q(el, ".rclr").click();
    expect(calls(m).filter((x) => JSON.stringify(x).includes("wb_ov"))).toEqual([
      ["number", "set_value", { entity_id: "number.wb_ov", value: 75 }],
      ["number", "set_value", { entity_id: "number.wb_ov", value: 0 }],
    ]);
  });

  it("does not stop below its lower bound", async () => {
    const { card, c, el } = await setup(OV, { ...MODE_STATES, "number.wb_ov": "5" });
    run(card.ev.charger.mode(c, el));
    expect(q<HTMLButtonElement>(el, '[data-d="-1"]').disabled).toBe(true);
    expect(q<HTMLButtonElement>(el, '[data-d="1"]').disabled).toBe(false);
  });

  it("cannot be set from nothing", async () => {
    const { m, card, c, el } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": "0",
      "number.wb_energy": "unknown",
    });
    run(card.ev.charger.mode(c, el));
    expect(q<HTMLButtonElement>(el, ".rset").disabled).toBe(true);
    q(el, ".rset").click();
    expect(calls(m)).toEqual([]);
  });

  it("says until when an override holds, by the first of its timers", async () => {
    const now = new Date(2026, 0, 10, 12, 0);
    clock(now);
    const at = (d: number, h: number): string => new Date(2026, 0, 10 + d, h, 0).toISOString();
    const hm = (d: number, h: number): string =>
      new Date(2026, 0, 10 + d, h, 0).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    const states = (a: string, b: string): Readonly<Record<string, StateSpec>> => ({
      ...MODE_STATES,
      "number.wb_ov": "70",
      "timer.wb_a": ["active", { finishes_at: a }],
      "timer.wb_b": ["idle", { finishes_at: b }],
    });
    const { m, card, c, el } = await setup(OV, states(at(0, 18), at(0, 14)));
    const draw = run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgs")).toBe(`override until ${hm(0, 18)}`);
    m.set(states(at(1, 6), at(0, 14)));
    draw();
    expect(text(el, ".rgs")).toBe(`override until tomorrow ${hm(1, 6)}`);
    m.set(states(at(3, 6), at(0, 14)));
    draw();
    const wd = new Date(2026, 0, 13).toLocaleDateString([], { weekday: "short" });
    expect(text(el, ".rgs")).toBe(`override until ${wd} ${hm(3, 6)}`);
  });

  it("works without the override when its helper is unavailable", async () => {
    const { m, card, c, el } = await setup(OV, { ...MODE_STATES, "number.wb_ov": "unavailable" });
    run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgs")).toBe("");
    q(el, '[data-d="1"]').click();
    expect(calls(m)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_energy", value: 12.5 }],
    ]);
  });
});

describe("Charge to's bar", () => {
  it("shows the battery, what this charge adds, and the room for cheap power", async () => {
    const { card, c, el, m } = await setup(
      { ...MODE, cheap_topup: "switch.wb_topup" },
      { ...MODE_STATES, "switch.wb_topup": "on" },
    );
    const draw = run(card.ev.charger.mode(c, el));
    expect([...el.querySelectorAll(".rk")].map((x) => [x.className, x.textContent])).toEqual([
      ["rk now", "40 %"],
      ["rk to", "60 %"],
      ["rk lim", "80 %"],
    ]);
    expect(q(el, ".r2").getAttribute("style")).toBe("left:60%;width:20%");
    expect(text(el, ".rc")).toBe("+10.0 kWh below 2.5 kr");
    m.set({ ...MODE_STATES, "switch.wb_topup": "on", "number.wb_max_price": "unknown" });
    draw();
    expect(text(el, ".rc")).toBe("+10.0 kWh when cheap");
  });

  it("has no room for cheap power when topping up is off, or nothing to add", async () => {
    const { card, c, el } = await setup(
      { ...MODE, cheap_topup: "switch.wb_topup" },
      {
        ...MODE_STATES,
        "switch.wb_topup": "off",
        "number.wb_energy": ["0.01", { unit_of_measurement: "kWh" }],
      },
    );
    run(card.ev.charger.mode(c, el));
    expect(el.querySelector(".rc")).toBeNull();
    expect(q(el, ".r2").getAttribute("style")).toBe("left:40.02%;width:0%");
    expect([...el.querySelectorAll(".rk")].map((x) => x.className)).toEqual(["rk now", "rk lim"]);
    expect(text(el, ".rsum")).toBe("0.0 kWh");
  });

  it("draws to 100 % for a car without a limit", async () => {
    const { card, c, el } = await setup(MODE, {
      ...MODE_STATES,
      "number.zoe_target": "unknown",
      "number.wb_energy": ["30", { unit_of_measurement: "kWh" }],
    });
    run(card.ev.charger.mode(c, el));
    expect([...el.querySelectorAll(".rk span")].map((x) => x.textContent)).toEqual([
      "40 %",
      "100 %",
    ]);
    expect(text(el, ".rsum")).not.toContain("stops");
  });

  it("is left out without the battery", async () => {
    const { card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "70", "sensor.zoe_battery": "unknown" },
    );
    run(card.ev.charger.mode(c, el));
    expect(text(el, ".rgv")).toBe("70 %");
    expect(el.querySelector(".rbar")).toBeNull();
  });

  it("follows a new target with the charger's energy in Ready by", async () => {
    const { m, card, c, el } = await setup(MODE, MODE_STATES);
    const draw = run(card.ev.charger.mode(c, el));
    draw();
    expect(calls(m)).toEqual([]);
    m.set({ "number.zoe_target": "70" });
    draw();
    expect(calls(m)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_energy", value: 15 }],
    ]);
  });

  it("leaves the charger's energy alone in another mode", async () => {
    const { m, card, c, el } = await setup(MODE, { ...MODE_STATES, "select.wb_mode": "3" });
    const draw = run(card.ev.charger.mode(c, el));
    m.set({ "select.wb_mode": "3", "number.zoe_target": "70" });
    draw();
    expect(calls(m)).toEqual([]);
  });

  it("works without cars", async () => {
    const { card, c, el } = await setup(MODE, MODE_STATES, []);
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".rgo").hidden).toBe(true);
  });
});

const COSTS = [
  {
    name: "This month",
    cost: "sensor.c_month",
    energy: "sensor.e_month",
    price: "sensor.p_month",
    last_year: true,
  },
  { name: "Total", cost: "sensor.c_total", energy: "sensor.e_total", price: "sensor.p_none" },
];

const COST_STATES: Readonly<Record<string, StateSpec>> = {
  "sensor.c_month": ["132", { unit_of_measurement: "DKK" }],
  "sensor.e_month": ["120", { unit_of_measurement: "kWh" }],
  "sensor.p_month": ["1.1", { unit_of_measurement: "DKK" }],
  "sensor.c_total": ["900", { unit_of_measurement: "DKK" }],
  "sensor.e_total": "0",
};

describe("the charging cost", () => {
  it("is left out without costs", async () => {
    const { card, c, el } = await setup(CHARGER);
    expect(card.ev.charger.cost(c, el)).toBeNull();
    expect(el.childElementCount).toBe(0);
  });

  it("shows each cost with its energy and price, and opens as it was left", async () => {
    const { card, c, el } = await setup({ ...CHARGER, costs: COSTS }, COST_STATES);
    run(card.ev.charger.cost(c, el));
    const d = q<HTMLDetailsElement>(el, ".evcost");
    expect(d.open).toBe(false);
    expect(
      [...el.querySelectorAll(".evt")].map((b) => [
        b.querySelector("small")?.textContent,
        b.querySelector("b")?.textContent,
        b.querySelector("span")?.textContent,
      ]),
    ).toEqual([
      ["This month", "132 DKK", "120 kWh · 1.1 DKK/kWh"],
      ["Total", "900 DKK", ""],
    ]);
    d.open = true;
    d.dispatchEvent(new Event("toggle"));
    expect(card._pref("cost")).toBe("1");
    d.open = false;
    d.dispatchEvent(new Event("toggle"));
    expect(card._pref("cost")).toBe("0");
  });

  it("leaves out a price it does not have", async () => {
    const { card, c, el } = await setup(
      { ...CHARGER, costs: COSTS },
      { ...COST_STATES, "sensor.p_month": "" },
    );
    run(card.ev.charger.cost(c, el));
    expect(el.querySelector(".evt span")?.textContent).toBe("120 kWh");
  });

  it("compares with the same month last year, from the statistics", async () => {
    clock(new Date(2026, 0, 20, 12, 0));
    localStorage.setItem("house-view-card.cost", "1");
    const { m, card, c, el, redraw } = await setup({ ...CHARGER, costs: COSTS }, COST_STATES);
    const ws = vi.fn().mockResolvedValue({ "sensor.p_month": [{ state: 1.2 }, { state: 1.45 }] });
    card._hass = { ...m.hass, callWS: ws };
    const draw = run(card.ev.charger.cost(c, el));
    expect(q<HTMLDetailsElement>(el, ".evcost").open).toBe(true);
    await vi.waitFor(() => {
      expect(redraw).toHaveBeenCalled();
    });
    expect(ws).toHaveBeenCalledWith({
      type: "recorder/statistics_during_period",
      start_time: new Date(2025, 0, 1).toISOString(),
      end_time: new Date(2025, 1, 1).toISOString(),
      statistic_ids: ["sensor.p_month"],
      period: "day",
      types: ["state", "mean"],
    });
    draw();
    const label = new Date(2025, 0, 1).toLocaleDateString([], { month: "short", year: "numeric" });
    expect(el.querySelector(".evt span")?.textContent).toBe(
      `120 kWh · 1.1 DKK/kWh\n${label}: 1.45 DKK/kWh`,
    );
    // asked once
    const d = q<HTMLDetailsElement>(el, ".evcost");
    d.dispatchEvent(new Event("toggle"));
    await Promise.resolve();
    expect(ws).toHaveBeenCalledTimes(1);
  });

  it("takes the mean when the statistics have no state", async () => {
    const { m, card, c, el, redraw } = await setup({ ...CHARGER, costs: COSTS }, COST_STATES);
    card._hass = {
      ...m.hass,
      callWS: vi.fn().mockResolvedValue({ "sensor.p_month": [{ mean: 0.9 }] }),
    };
    const draw = run(card.ev.charger.cost(c, el));
    const d = q<HTMLDetailsElement>(el, ".evcost");
    d.open = true;
    d.dispatchEvent(new Event("toggle"));
    await vi.waitFor(() => {
      expect(redraw).toHaveBeenCalled();
    });
    draw();
    expect(el.querySelector(".evt span")?.textContent).toContain(
      ": 0.90 /kWh".replace(" /", " DKK/"),
    );
  });

  it("shows nothing to compare with when the statistics have none, or fail", async () => {
    for (const answer of [
      () => Promise.resolve({ "sensor.p_month": [] }),
      () => Promise.resolve(null),
      () => Promise.resolve({ "sensor.p_month": [{ mean: "x" }] }),
      () => Promise.reject(new Error("no recorder")),
    ]) {
      const { m, card, c, el, redraw } = await setup({ ...CHARGER, costs: COSTS }, COST_STATES);
      const ws = vi.fn(answer);
      card._hass = { ...m.hass, callWS: ws };
      const draw = run(card.ev.charger.cost(c, el));
      const d = q<HTMLDetailsElement>(el, ".evcost");
      d.open = true;
      d.dispatchEvent(new Event("toggle"));
      await vi.waitFor(() => {
        expect(ws).toHaveBeenCalled();
      });
      await new Promise((r) => setTimeout(r, 0));
      draw();
      expect(redraw).not.toHaveBeenCalled();
      expect(el.querySelector(".evt span")?.textContent).toBe("120 kWh · 1.1 DKK/kWh");
    }
  });

  it("asks nothing without a websocket", async () => {
    const { card, c, el } = await setup({ ...CHARGER, costs: COSTS }, COST_STATES);
    run(card.ev.charger.cost(c, el));
    const d = q<HTMLDetailsElement>(el, ".evcost");
    d.open = true;
    d.dispatchEvent(new Event("toggle"));
    await new Promise((r) => setTimeout(r, 0));
    expect(el.querySelector(".evt span")?.textContent).toBe("120 kWh · 1.1 DKK/kWh");
  });

  it("has no tiles without ev:", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    expect(card.ev.charger.cost(ctx(card).c, host(card))).toBeNull();
  });
});

const SET = {
  ...CHARGER,
  ready_override: "number.wb_ov",
  ready_percent: "number.wb_pct",
  cheap_topup: "switch.wb_topup",
};

const SET_STATES: Readonly<Record<string, StateSpec>> = {
  "number.wb_pct": ["70", { min: 10, max: 90, step: 10 }],
  "switch.wb_topup": "on",
  "number.wb_max_price": ["2.5", { unit_of_measurement: "kr" }],
  "number.zoe_target": "80",
};

describe("the charger's settings", () => {
  it("are hidden with nothing to set", async () => {
    const { card, c, el } = await setup({ status: "sensor.wb_status" });
    run(card.ev.charger.settings(c, el));
    expect(q(el, ".evset").hidden).toBe(true);
    expect(q(el, ".evday").hidden).toBe(true);
    expect(q(el, ".evtop").hidden).toBe(true);
    expect(q(el, ".evprl").hidden).toBe(true);
  });

  it("show the daily target, the top-up and the price limit", async () => {
    const { card, c, el } = await setup(SET, SET_STATES);
    run(card.ev.charger.settings(c, el));
    expect(q(el, ".evset").hidden).toBe(false);
    expect(q<HTMLInputElement>(el, ".rp2").value).toBe("70");
    expect(q<HTMLInputElement>(el, ".rp2").step).toBe("10");
    expect(text(el, ".evdays")).toBe("0 = the car's limit (80 %)");
    expect(q(el, ".evtop").classList.contains("on")).toBe(true);
    expect(q(el, ".evtop").getAttribute("aria-checked")).toBe("true");
    expect(q<HTMLInputElement>(el, ".mp2").value).toBe("2.5");
    expect(text(el, ".mpu2")).toBe("kr/kWh");
  });

  it("show the daily target only with an override, and without a limit when the car has none", async () => {
    const without = await setup({ ...SET, ready_override: "" }, SET_STATES);
    run(without.card.ev.charger.settings(without.c, without.el));
    expect(q(without.el, ".evday").hidden).toBe(true);
    const { card, c, el } = await setup(SET, { "number.wb_pct": "unknown" }, []);
    run(card.ev.charger.settings(c, el));
    expect(text(el, ".evdays")).toBe("0 = the car's limit");
    expect(q<HTMLInputElement>(el, ".rp2").step).toBe("5");
    expect(q<HTMLInputElement>(el, ".rp2").value).toBe("");
  });

  it("set the daily target within its bounds, and the price limit", async () => {
    const { m, card, c, el, redraw } = await setup(SET, SET_STATES);
    run(card.ev.charger.settings(c, el));
    const rp2 = q<HTMLInputElement>(el, ".rp2");
    const mp2 = q<HTMLInputElement>(el, ".mp2");
    for (const v of ["150", "2", "x", "64.6"]) {
      rp2.value = v;
      rp2.dispatchEvent(new Event("change"));
    }
    mp2.value = "3";
    mp2.dispatchEvent(new Event("change"));
    mp2.value = "";
    mp2.dispatchEvent(new Event("change"));
    expect(calls(m)).toEqual([
      ["number", "set_value", { entity_id: "number.wb_pct", value: 90 }],
      ["number", "set_value", { entity_id: "number.wb_pct", value: 10 }],
      ["number", "set_value", { entity_id: "number.wb_pct", value: 65 }],
      ["number", "set_value", { entity_id: "number.wb_max_price", value: 3 }],
    ]);
    expect(redraw).toHaveBeenCalledTimes(4);
  });

  it("set the daily target between 0 and 100 when the helper gives no bounds", async () => {
    const { m, card, c, el } = await setup(SET, { ...SET_STATES, "number.wb_pct": "70" });
    run(card.ev.charger.settings(c, el));
    const rp2 = q<HTMLInputElement>(el, ".rp2");
    rp2.value = "120";
    rp2.dispatchEvent(new Event("change"));
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_pct", value: 100 }]]);
  });

  it("turn topping up on and off, but not while it is unavailable", async () => {
    const { m, card, c, el } = await setup(SET, SET_STATES);
    run(card.ev.charger.settings(c, el));
    q(el, ".evtop").click();
    m.set({ "switch.wb_topup": "off" });
    q(el, ".evtop").click();
    m.set({ "switch.wb_topup": "unavailable" });
    q(el, ".evtop").click();
    expect(calls(m)).toEqual([
      ["homeassistant", "turn_off", { entity_id: "switch.wb_topup" }],
      ["homeassistant", "turn_on", { entity_id: "switch.wb_topup" }],
    ]);
    const none = await setup({ ...SET, cheap_topup: "" }, SET_STATES);
    run(none.card.ev.charger.settings(none.c, none.el));
    q(none.el, ".evtop").click();
    expect(calls(none.m)).toEqual([]);
  });

  it("keep what is being typed", async () => {
    const { card, c, el } = await setup(SET, SET_STATES);
    const draw = run(card.ev.charger.settings(c, el));
    const rp2 = q<HTMLInputElement>(el, ".rp2");
    const mp2 = q<HTMLInputElement>(el, ".mp2");
    rp2.focus();
    rp2.value = "5";
    draw();
    expect(rp2.value).toBe("5");
    mp2.focus();
    mp2.value = "7";
    draw();
    expect(mp2.value).toBe("7");
    mp2.blur();
  });

  it("show no price limit it does not know", async () => {
    const { card, c, el } = await setup(SET, { ...SET_STATES, "number.wb_max_price": "unknown" });
    run(card.ev.charger.settings(c, el));
    expect(q(el, ".evprl").hidden).toBe(false);
    expect(q<HTMLInputElement>(el, ".mp2").value).toBe("");
    expect(text(el, ".mpu2")).toBe("¢/kWh");
  });

  it("have none without ev:", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    const el = host(card);
    run(card.ev.charger.settings(ctx(card).c, el));
    expect(q(el, ".evset").hidden).toBe(true);
  });
});

const MORE = [
  {
    title: "Cable",
    rows: [
      { entity: "sensor.wb_limits", label: "Limit", kind: "pairs" },
      { entity: "sensor.wb_text", label: "Text", kind: "pairs" },
      "lock.wb_cable",
      { entity: "binary_sensor.wb_cable", label: "Cable", kind: "cable" },
      { entity: "binary_sensor.wb_lid", kind: "open" },
      { entity: "sensor.wb_gone", label: "Gone" },
      { label: "No entity" },
    ],
  },
  {
    title: "Phases",
    phases: {
      cols: ["L1", "L2"],
      rows: [
        { label: "Current", entities: ["sensor.wb_i1", "sensor.wb_i2"] },
        { label: "Voltage", entities: ["sensor.wb_u1", ""] },
      ],
    },
  },
  {
    title: "Empty phases",
    phases: { cols: ["L1"], rows: [{ label: "x", entities: ["sensor.none"] }] },
  },
  { title: "Empty", rows: ["sensor.none"] },
];

const MORE_STATES: Readonly<Record<string, StateSpec>> = {
  "sensor.wb_status": "idle",
  "sensor.wb_limits": "Cable: 32, current-limit Max: 16, Mode: eco, odd",
  "sensor.wb_text": ["n/a", { friendly_name: "Plain" }],
  "lock.wb_cable": "unlocked",
  "binary_sensor.wb_cable": "on",
  "binary_sensor.wb_lid": ["on", { friendly_name: "Lid" }],
  "sensor.wb_i1": "16",
  "sensor.wb_i2": "15",
  "sensor.wb_u1": "230",
  "sensor.wb_extra": ["1", { friendly_name: "Extra" }],
  "sensor.wb_zz": "2",
  "button.wb_restart": "unknown",
  "sensor.other": "3",
};

/** A row's own words, without what it says of since when. */
function words(span: Element | null): string {
  return [...(span?.childNodes ?? [])]
    .filter((x) => x.nodeType === Node.TEXT_NODE)
    .map((x) => x.textContent)
    .join("");
}

describe("more about the charger", () => {
  async function more(
    states: Readonly<Record<string, StateSpec>> = MORE_STATES,
  ): Promise<Awaited<ReturnType<typeof setup>> & { draw: Redraw; det: HTMLDetailsElement }> {
    const s = await setup({ status: "sensor.wb_status", more: MORE }, states);
    s.card._hass = {
      ...s.m.hass,
      entities: {
        "sensor.wb_status": { device_id: "wb" },
        "sensor.wb_limits": { device_id: "wb" },
        "sensor.wb_extra": { device_id: "wb" },
        "sensor.wb_zz": { device_id: "wb" },
        "sensor.wb_nostate": { device_id: "wb" },
        "button.wb_restart": { device_id: "wb" },
        "sensor.other": { device_id: "other" },
      },
    };
    const draw = run(s.card.ev.charger.more(s.c, s.el));
    return { ...s, draw, det: q<HTMLDetailsElement>(s.el, ".evmore") };
  }

  it("is drawn only once opened", async () => {
    const { el, det } = await more();
    expect(q(el, ".evlist").childElementCount).toBe(0);
    det.open = true;
    det.dispatchEvent(new Event("toggle"));
    expect(q(el, ".evlist").childElementCount).toBeGreaterThan(0);
  });

  it("lists the YAML's rows, each pair of a list its own row, and warns of what is open", async () => {
    const { card, el, det, draw } = await more();
    det.open = true;
    draw();
    expect([...el.querySelectorAll("h5")].map((h) => h.textContent)).toEqual(["Cable", "Phases"]);
    const rows = [...(el.querySelectorAll(".grp")[0]?.querySelectorAll(".r") ?? [])];
    expect(
      rows.map((r) => [
        r.className,
        words(r.querySelector("span")),
        r.querySelector("b")?.textContent,
      ]),
    ).toEqual([
      ["r", "Limit · Cable", "32 A"],
      ["r", "Limit · Max", "16 A"],
      ["r", "Limit · Mode", "eco"],
      ["r", "Text", card.ev.value("sensor.wb_text", "pairs")],
      ["r", "lock.wb_cable", card.ev.value("lock.wb_cable")],
      ["r w", "Cable", card.ev.value("binary_sensor.wb_cable", "cable")],
      ["r w", "Lid", card.ev.value("binary_sensor.wb_lid", "open")],
    ]);
    expect(rows[4]?.querySelector(".sn")?.textContent).toBe(
      card.markers.since(card._st("lock.wb_cable")),
    );
    expect(rows[3]?.querySelector(".sn")).toBeNull();
    const table = q(el, "table.evph");
    expect(
      [...table.querySelectorAll("tr")].map((r) => [...r.children].map((x) => x.textContent)),
    ).toEqual([
      ["", "L1", "L2"],
      ["Current", "16", "15"],
      ["Voltage", "230", ""],
    ]);
  });

  it("lists the device's other values, and keeps them open or closed", async () => {
    const { el, det, draw } = await more();
    det.open = true;
    draw();
    const rest = q<HTMLDetailsElement>(el, "details.rest");
    expect(q(rest, "summary").textContent).toBe("All other values (3)");
    expect([...rest.querySelectorAll(".r span")].map((x) => x.textContent)).toEqual([
      "Extra",
      "sensor.wb_status",
      "sensor.wb_zz",
    ]);
    rest.open = true;
    rest.dispatchEvent(new Event("toggle"));
    draw();
    const kept = q<HTMLDetailsElement>(el, "details.rest");
    expect(kept.open).toBe(true);
    // nothing changed: not drawn again
    draw();
    expect(q(el, "details.rest")).toBe(kept);
  });

  it("draws again what changed, keeping the other values as they were left", async () => {
    const { card, el, det, draw, m } = await more();
    det.open = true;
    draw();
    const rest = q<HTMLDetailsElement>(el, "details.rest");
    rest.open = true;
    card._hass = {
      ...m.hass,
      states: {
        ...m.hass.states,
        "sensor.wb_zz": {
          ...m.hass.states["sensor.wb_zz"],
          state: "9",
          entity_id: "sensor.wb_zz",
          attributes: {},
          last_changed: "",
          last_updated: "",
        },
      },
      ...(card._hass?.entities ? { entities: card._hass.entities } : {}),
    };
    draw();
    expect(q(el, "details.rest")).not.toBe(rest);
    expect(q<HTMLDetailsElement>(el, "details.rest").open).toBe(true);
  });

  it("opens a value's own dialog at a tap", async () => {
    const { card, el, det, draw } = await more();
    const info = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    det.open = true;
    draw();
    q(el, '.r[data-id="binary_sensor.wb_lid"] b').click();
    expect(info).toHaveBeenCalledWith("binary_sensor.wb_lid");
    q(el, "h5").click();
    q(el, ".evlist").dispatchEvent(new Event("click"));
    expect(info).toHaveBeenCalledTimes(1);
  });

  it("has no other values without a device", async () => {
    const s = await setup({ status: "sensor.wb_status", more: MORE }, MORE_STATES);
    const draw = run(s.card.ev.charger.more(s.c, s.el));
    q<HTMLDetailsElement>(s.el, ".evmore").open = true;
    draw();
    expect(s.el.querySelector("details.rest")).toBeNull();
    s.card._hass = { ...s.m.hass, entities: {} };
    draw();
    expect(s.el.querySelector("details.rest")).toBeNull();
  });

  it("is empty without ev:", async () => {
    const { mount } = await import("../fixtures/card.ts");
    const { card } = await mount({ tabs: [{ id: "a", items: [] }] });
    const el = host(card);
    const draw = run(card.ev.charger.more(ctx(card).c, el));
    q<HTMLDetailsElement>(el, ".evmore").open = true;
    draw();
    expect(q(el, ".evlist").childElementCount).toBe(0);
  });
});

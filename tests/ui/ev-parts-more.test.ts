import { afterEach, describe, expect, it, vi } from "vitest";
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
): Promise<{ m: Mounted; card: Mounted["card"]; c: ReturnType<typeof ctx>["c"]; el: HTMLElement }> {
  const m = await mountEv({ charger, cars: [CAR] }, states);
  const { c } = ctx(m.card);
  return { m, card: m.card, c, el: host(m.card) };
}

function run(draw: Redraw | null): Redraw {
  if (!draw) throw new Error("no part");
  draw();
  return draw;
}

function calls(m: Mounted): unknown[] {
  return m.hass.calls.map((x) => [x.domain, x.service, x.data]);
}

/** Taps a button even when it is disabled, as a stale click would. */
function tap(e: Element): void {
  if (e instanceof HTMLButtonElement) e.disabled = false;
  e.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

const MODE = { ...CHARGER, ready_energy: "number.wb_energy" };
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
const OV = { ...MODE, ready_override: "number.wb_ov" };

describe("the charger's shared helpers", () => {
  it("send nothing without an entity to send it to", async () => {
    const { m, card, c } = await setup(MODE, MODE_STATES);
    const S = card.ev.charger.shared(c);
    S.sel(undefined, "1");
    S.num(undefined, 1);
    expect(calls(m)).toEqual([]);
    S.sel("select.wb_mode", "5");
    S.num("number.wb_energy", 1);
    expect(calls(m)).toEqual([
      ["select", "select_option", { entity_id: "select.wb_mode", option: "5" }],
      ["number", "set_value", { entity_id: "number.wb_energy", value: 1 }],
    ]);
  });
});

describe("Charge to, tapped", () => {
  it("ignores a tap that did not land on an element", async () => {
    const { m, card, c, el } = await setup(OV, { ...MODE_STATES, "number.wb_ov": "70" });
    run(card.ev.charger.mode(c, el));
    const go = q(el, ".rgo");
    const t = document.createTextNode("x");
    go.append(t);
    t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(calls(m)).toEqual([]);
  });

  it("does not set an override from nothing", async () => {
    const { m, card, c, el } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": "0",
      "number.wb_energy": "unknown",
    });
    run(card.ev.charger.mode(c, el));
    tap(q(el, ".rset"));
    expect(calls(m)).toEqual([]);
  });

  it("does not set an override to what it already is at its bound", async () => {
    const { m, card, c, el } = await setup(OV, {
      ...MODE_STATES,
      "number.wb_ov": ["75", { step: 5, min: 10, max: 75 }],
    });
    run(card.ev.charger.mode(c, el));
    tap(q(el, '[data-d="1"]'));
    expect(calls(m)).toEqual([]);
  });

  it("steps the daily percentage from nothing when the car's battery is unknown", async () => {
    const { m, card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "70", "sensor.zoe_battery": "unknown" },
    );
    run(card.ev.charger.mode(c, el));
    tap(q(el, '[data-d="1"]'));
    expect(calls(m)).toEqual([["number", "set_value", { entity_id: "number.wb_pct", value: 75 }]]);
  });

  it("does not set the daily percentage to what it already is", async () => {
    const { m, card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "100", "number.zoe_target": "unknown" },
    );
    run(card.ev.charger.mode(c, el));
    tap(q(el, '[data-d="1"]'));
    expect(calls(m)).toEqual([]);
  });

  it("gives no time for a charge that adds next to nothing", async () => {
    const { card, c, el } = await setup(
      { ...MODE, ready_percent: "number.wb_pct" },
      { ...MODE_STATES, "number.wb_pct": "40" },
    );
    run(card.ev.charger.mode(c, el));
    expect(q(el, ".rsum").textContent).toBe("0.0 kWh");
  });
});

describe("Charge to, without the battery's size", () => {
  it("says no energy for a charge it cannot size", async () => {
    const m = await mountEv(
      {
        charger: { ...MODE, ready_percent: "number.wb_pct" },
        cars: [{ ...CAR, capacity: undefined }],
      },
      { ...MODE_STATES, "number.wb_pct": "70" },
    );
    const el = host(m.card);
    run(m.card.ev.charger.mode(ctx(m.card).c, el));
    expect(q(el, ".rsum").textContent).toBe("");
  });
});

describe("the charging cost without a price", () => {
  it("shows the cost and its energy alone", async () => {
    const { card, c, el } = await setup(
      {
        ...CHARGER,
        costs: [{ name: "Total", cost: "sensor.c", energy: "sensor.e", last_year: true }],
      },
      {
        "sensor.c": ["900", { unit_of_measurement: "DKK" }],
        "sensor.e": ["5", { unit_of_measurement: "kWh" }],
      },
    );
    run(card.ev.charger.cost(c, el));
    expect(q(el, ".evt span").textContent).toBe("5 kWh");
  });
});

describe("more about the charger", () => {
  const entities = {
    "sensor.wb_status": { device_id: "wb" },
    "sensor.wb_own": { device_id: "wb" },
    "sensor.wb_extra": { device_id: "wb" },
  };
  const states: Readonly<Record<string, StateSpec>> = {
    "sensor.wb_status": "idle",
    "sensor.wb_own": "1",
    "sensor.wb_extra": "2",
  };

  async function more(): Promise<{ card: Mounted["card"]; box: HTMLElement }> {
    const { m, card, el } = await setup({ status: "sensor.wb_status", more: [] }, states);
    card._hass = { ...m.hass, entities };
    const det = document.createElement("details");
    det.innerHTML = `<div class="evlist"></div>`;
    el.append(det);
    det.open = true;
    const draw = card.ev.charger.list(
      det,
      "sensor.wb_status",
      [],
      ["sensor.wb_own", undefined, ""],
    );
    draw();
    return { card, box: q(det, ".evlist") };
  }

  it("leaves out of the other values what the card drew itself", async () => {
    const { box } = await more();
    expect(
      [...box.querySelectorAll("details.rest .r")].map((r) => r.getAttribute("data-id")),
    ).toEqual(["sensor.wb_extra", "sensor.wb_status"]);
  });

  it("ignores a tap that did not land on an element", async () => {
    const { box, card } = await more();
    const info = vi.spyOn(card, "_moreInfo").mockImplementation(() => undefined);
    const t = document.createTextNode("x");
    box.append(t);
    t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(info).not.toHaveBeenCalled();
  });

  it("keeps the other values as they were when something inside them toggles", async () => {
    const { box } = await more();
    const rest = q<HTMLDetailsElement>(box, "details.rest");
    q(rest, "summary").dispatchEvent(new Event("toggle", { bubbles: true }));
    expect(rest.open).toBe(false);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { open, type Opened } from "../fixtures/windows.ts";
import type { StateSpec } from "../fixtures/hass.ts";
import type { HassMessage } from "../../src/core/hass.ts";
import { settle } from "../fixtures/card.ts";

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const HOUR = 3600e3;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const words = (e: Element): string => e.textContent.replace(/\s+/g, " ").trim();
const ago = (h: number): number => (NOW - h * HOUR) / 1000;

/** A window of one block, what it asks Home Assistant for answered with this. */
async function show(
  block: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>>,
  answer: unknown,
): Promise<Opened & { readonly sent: HassMessage[] }> {
  const sent: HassMessage[] = [];
  const reply = (m: HassMessage): Promise<unknown> => {
    sent.push(m);
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  const w = await open({ w: { blocks: [block] } }, states, {
    more: {
      callWS: reply,
      connection: {
        sendMessagePromise: reply,
        subscribeMessage: () => Promise.resolve(() => undefined),
      },
    },
  });
  await settle();
  return Object.assign(w, { sent });
}

describe("the timeline block", () => {
  const rooms = [
    { entity: "sensor.a", label: "Hall" },
    { entity: "sensor.b", label: "Bath" },
    { entity: "sensor.c", label: "Office" },
  ];
  const rows = {
    "sensor.a": [
      { s: "idle", lu: ago(24) },
      { s: "heating", lu: ago(12) },
      { s: "idle", lu: ago(11) },
    ],
    "sensor.b": [
      { s: "heating", lu: ago(24) },
      { s: "idle", lu: ago(21) },
    ],
    "sensor.c": [{ s: "idle", lu: ago(24) }],
  };
  const idle = { "sensor.a": "idle", "sensor.b": "idle", "sensor.c": "idle" };

  it("shows when each was on and for how long, most first, and leaves out what was not", async () => {
    const w = await show({ type: "timeline", entities: rooms }, idle, rows);
    expect(words(w.q(".dyh"))).toBe("Heating the last 24 hourshours");
    expect(w.all(".dyr:not(.ax)").map(words)).toEqual(["Bath3.0 h", "Hall1.0 h"]);
    expect(w.all(".dyr:not(.ax) s").map((s) => s.getAttribute("style"))).toEqual([
      "left:0%;width:12.5%",
      "left:50%;width:4.166666666666666%",
    ]);
    expect(w.all(".ax s").map(words)).toEqual(["12", "18", "00", "06"]);
  });

  it("counts an attribute, and what is on now", async () => {
    const on = ["heat", { hvac_action: "heating" }] as const;
    const w = await show(
      {
        type: "timeline",
        title: "Rooms",
        hours: 72,
        entities: [{ entity: "climate.a", attribute: "hvac_action", label: "Hall" }],
      },
      { "climate.a": on },
      { "climate.a": [{ s: "heat", a: { hvac_action: "heating" }, lu: ago(6) }] },
    );
    expect(w.sent[0]).toMatchObject({ minimal_response: false, no_attributes: false });
    expect(w.all(".dyh span, .dyr:not(.ax)").map(words)).toEqual(["Rooms", "Hall6.0 h"]);
    expect(words(w.q(".ax s"))).toBe("Jun 13");
  });

  it("goes on from the history with what has changed since", async () => {
    const w = await show(
      { type: "timeline", is: "on", entities: ["switch.a"] },
      {},
      {
        "switch.a": [{ s: "on", lu: ago(5) }],
      },
    );
    expect(words(w.q(".dyr"))).toContain("5.0 h");
    const changed = new Date(NOW - 2 * HOUR).toISOString();
    w.card.hass = {
      ...w.card.hass,
      states: {
        "switch.a": {
          entity_id: "switch.a",
          state: "off",
          attributes: {},
          last_changed: changed,
          last_updated: changed,
        },
      },
    };
    expect(words(w.q(".dyr"))).toContain("3.0 h");
  });

  it("shows the history of an entity Home Assistant no longer has", async () => {
    const w = await show({ type: "timeline", entities: rooms }, {}, rows);
    expect(w.all(".dyr:not(.ax)").map(words)).toEqual(["Bath3.0 h", "Hall1.0 h"]);
  });

  it("says so where nothing was on, or the history cannot be read", async () => {
    const none = await show({ type: "timeline", entities: rooms }, idle, {});
    expect(words(none.q(".none"))).toBe("None in the last 24 hours");
    const log = vi.spyOn(console, "warn").mockReturnValue(undefined);
    const bad = await show({ type: "timeline", entities: rooms }, idle, new Error("no"));
    expect(words(bad.q(".none"))).toBe("None in the last 24 hours");
    expect(log).toHaveBeenCalled();
  });

  it("leaves its title to the fold it is under, and is not drawn without an entity", async () => {
    const w = await show(
      { type: "timeline", title: "Heat", collapse: "open", items: rooms },
      idle,
      rows,
    );
    expect(w.all(".dyh")).toHaveLength(0);
    const empty = await show({ type: "timeline", entities: [{ label: "x" }] }, {}, {});
    expect(empty.all(".dy")).toHaveLength(0);
  });
});

describe("the daily block", () => {
  const day = (n: number): number => new Date(2026, 5, n).getTime();
  const litres = { unit_of_measurement: "L" };
  const meter: Record<string, StateSpec> = {
    "sensor.m": ["900", litres],
    "sensor.d": ["297", litres],
  };
  const rows = {
    "sensor.m": [
      { start: day(13), change: 1263 },
      { start: new Date(2026, 5, 14).toISOString(), change: 552 },
      { start: day(15), change: 250 },
      { start: day(12), change: null },
      "no row",
    ],
  };
  const block = { type: "daily", entity: "sensor.m", days: 4, title: "Water" };

  it("shows each day against an axis with its unit, and today's exact number", async () => {
    const w = await show({ ...block, today: "sensor.d" }, meter, rows);
    expect(w.sent).toEqual([
      {
        type: "recorder/statistics_during_period",
        start_time: new Date(2026, 5, 12).toISOString(),
        statistic_ids: ["sensor.m"],
        period: "day",
        types: ["change"],
      },
    ]);
    expect(words(w.q(".dyh"))).toBe("WaterToday: 297 L");
    expect(w.all(".dyy span").map(words)).toEqual(["0 L", "500 L", "1,000 L"]);
    expect(w.all(".dyp button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Jun 12: –",
      "Jun 13: 1,263 L",
      "Jun 14: 552 L",
      "Today: 297 L",
    ]);
  });

  it("says the exact number of the day tapped", async () => {
    const w = await show(block, meter, rows);
    expect(words(w.q(".dyh small"))).toBe("Today: 250 L");
    w.all(".dyp button")[1]?.click();
    expect(words(w.q(".dyh small"))).toBe("Jun 13: 1,263 L");
    expect(w.q('[aria-pressed="true"]').getAttribute("aria-label")).toBe("Jun 13: 1,263 L");
    // a day no longer shown is not kept chosen
    vi.setSystemTime(NOW + 5 * 24 * HOUR);
    w.set({});
    await settle();
    expect(words(w.q(".dyh small"))).toBe("Today: –");
  });

  it("asks again when an hour has passed, and not before", async () => {
    const w = await show(block, meter, rows);
    w.set({});
    expect(w.sent).toHaveLength(1);
    vi.setSystemTime(NOW + HOUR);
    w.set({});
    expect(w.sent).toHaveLength(2);
  });

  it("has decimals on the axis where the numbers are small, and fewer dates on many days", async () => {
    const w = await show(
      { type: "daily", entity: "sensor.m", days: 30, precision: 2 },
      { "sensor.m": "3" },
      { "sensor.m": [{ start: day(15), change: 0.5 }] },
    );
    expect(words(w.q(".dyh"))).toBe("Per dayToday: 0.50");
    expect(w.all(".dyy span").map(words).slice(0, 2)).toEqual(["0.0", "0.2"]);
    expect(w.all(".dyp button span").filter((s) => words(s)).length).toBe(10);
  });

  it("says so where there is nothing to show, or the statistics cannot be read", async () => {
    const none = await show(block, meter, {});
    expect(words(none.q(".none"))).toBe("No history yet");
    const log = vi.spyOn(console, "warn").mockReturnValue(undefined);
    await show(block, meter, new Error("no"));
    expect(log).toHaveBeenCalled();
    const waits = await open({ w: { blocks: [block] } }, meter, {
      more: { callWS: () => new Promise(() => undefined) },
    });
    expect(words(waits.q(".none"))).toBe("Loading…");
  });

  it("leaves its title to the fold it is under, and is not drawn without an entity", async () => {
    const w = await show({ ...block, collapse: "open" }, meter, rows);
    expect(words(w.q(".dyh"))).toBe("Today: 250 L");
    const empty = await show({ type: "daily" }, {}, {});
    expect(empty.all(".dy")).toHaveLength(0);
  });
});

describe("switches two in a row", () => {
  it("stand side by side with their icons", async () => {
    const items = [{ entity: "switch.a", icon: "mdi:beach" }, "switch.b"];
    const w = await show({ type: "switches", columns: 2, items }, { "switch.a": "on" }, {});
    expect(w.all(".wgrp.two > .lnopt")).toHaveLength(2);
    expect(w.all(".wsi").map((i) => i.getAttribute("icon"))).toEqual(["mdi:beach"]);
  });
});

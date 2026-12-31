import { describe, expect, it } from "vitest";
import {
  DAY,
  HOUR,
  addDays,
  addMonths,
  avg,
  deg,
  hasLimited,
  heatFmt,
  heatIds,
  heatQueries,
  heatRange,
  heatResult,
  heatScale,
  heatValue,
  hrs,
  isMetric,
  isPeriod,
  pct,
  rangeLabel,
  sod,
  type HeatIds,
  type HeatRange,
  type HeatRow,
  type HeatUnit,
} from "../../src/model/heat.ts";

const T0 = new Date(2026, 0, 10, 0, 0, 0, 0).getTime();
const NOW = new Date(2026, 5, 17, 13, 30).getTime();

function ids(over: Partial<HeatIds> = {}): HeatIds {
  return {
    time: null,
    limited: null,
    air: null,
    target: null,
    floor: null,
    state: { entity: "climate.one", attr: "hvac_action", is: "heating" },
    block: null,
    ...over,
  };
}

/** Three hours from T0, the last half of the last one still to come. */
const R: HeatRange = {
  start: T0,
  end: T0 + 3 * HOUR,
  now: T0 + 2.5 * HOUR,
  stop: T0 + 2.5 * HOUR,
  buckets: [
    [T0, T0 + HOUR],
    [T0 + HOUR, T0 + 2 * HOUR],
    [T0 + 2 * HOUR, T0 + 3 * HOUR],
  ],
  bucket: "hour",
};

describe("the words of the panel", () => {
  it("words hours", () => {
    expect(hrs(null)).toBe("–");
    expect(hrs(0.01)).toBe("0 h");
    expect(hrs(2.34)).toBe("2.3 h");
    expect(hrs(12.6)).toBe("13 h");
  });

  it("words temperatures", () => {
    expect(deg(undefined)).toBe("–");
    expect(deg(Number.NaN)).toBe("–");
    expect(deg(21.25)).toBe("21.3°");
  });

  it("words shares", () => {
    expect(pct(null)).toBe("–");
    expect(pct(0.456)).toBe("46 %");
  });

  it("averages only the numbers known", () => {
    expect(avg([])).toBeNull();
    expect(avg([null, 1, undefined, Number.NaN, 3])).toBe(2);
  });

  it("knows its periods and measures", () => {
    expect(isPeriod("week")).toBe(true);
    expect(isPeriod("decade")).toBe(false);
    expect(isMetric("floor")).toBe(true);
    expect(isMetric("power")).toBe(false);
  });

  it("words a value in each measure", () => {
    expect(heatFmt(null, "floor")).toBe("–");
    expect(heatFmt(22.04, "floor")).toBe("22.0 °C");
    expect(heatFmt(3, "heat")).toBe("3.0 h");
  });
});

describe("local time", () => {
  it("finds the start of a day and moves by days and months", () => {
    const t = new Date(2026, 2, 3, 15, 20).getTime();
    expect(sod(t)).toBe(new Date(2026, 2, 3).getTime());
    expect(addDays(t, 2)).toBe(new Date(2026, 2, 5, 15, 20).getTime());
    expect(addMonths(t, -3)).toBe(new Date(2025, 11, 3, 15, 20).getTime());
  });
});

describe("where a climate's numbers come from", () => {
  const item = (heating: unknown, climate = ["climate.one"], floor: string[] = []) => ({
    heating,
    climate,
    floor,
  });

  it("is the climate's own hvac_action without heating:", () => {
    expect(heatIds(item(undefined), "climate.one", 0)).toEqual({
      time: null,
      limited: null,
      air: null,
      target: null,
      floor: null,
      state: { entity: "climate.one", attr: "hvac_action", is: "heating" },
      block: null,
    });
  });

  it("reads heating: of a single climate", () => {
    const h = {
      time: "sensor.one_hours",
      limited_time: "sensor.one_limited_hours",
      air: "sensor.one_air",
      target: "sensor.one_target",
      floor: "sensor.one_floor",
      state: "binary_sensor.one_heating",
      limited: "sensor.one_mode",
    };
    expect(heatIds(item(h), "climate.one", 0)).toEqual({
      time: "sensor.one_hours",
      limited: "sensor.one_limited_hours",
      air: "sensor.one_air",
      target: "sensor.one_target",
      floor: "sensor.one_floor",
      state: { entity: "binary_sensor.one_heating", is: "on" },
      block: { entity: "sensor.one_mode", is: "floor_temp" },
    });
  });

  it("takes the floor sensor the plan shows first", () => {
    const got = heatIds(
      item({ floor: "sensor.other" }, ["climate.one"], ["sensor.plan"]),
      "climate.one",
      0,
    );
    expect(got.floor).toBe("sensor.plan");
  });

  it("reads a list in the order of climate:", () => {
    const list = [
      { state: { entity: "climate.one", attribute: "preset", is: "boost" } },
      { limited: { entity: "binary_sensor.two_limit" }, state: { entity: "sensor.two" } },
    ];
    const two = item(list, ["climate.one", "climate.two"]);
    expect(heatIds(two, "climate.one", 0).state).toEqual({
      entity: "climate.one",
      attr: "preset",
      is: "boost",
    });
    const second = heatIds(two, "climate.two", 1);
    expect(second.block).toEqual({ entity: "binary_sensor.two_limit", attr: null, is: "on" });
    expect(second.state).toEqual({ entity: "sensor.two", attr: null, is: "heating" });
  });

  it("ignores heating: that is no list when there are several climates", () => {
    const got = heatIds(
      item({ time: "sensor.x" }, ["climate.one", "climate.two"]),
      "climate.two",
      1,
    );
    expect(got.time).toBeNull();
  });

  it("ignores a source without an entity, and one that is no mapping", () => {
    const got = heatIds(item({ state: { attribute: "x" }, limited: 5 }), "climate.one", 0);
    expect(got.state.entity).toBe("climate.one");
    expect(got.block).toBeNull();
    expect(heatIds(item("text"), "climate.one", 0).time).toBeNull();
  });
});

describe("the period", () => {
  it("is a day of hours", () => {
    const r = heatRange("day", 0, NOW);
    expect(r.end).toBe(addDays(sod(NOW), 1));
    expect(r.start).toBe(sod(NOW));
    expect(r.buckets).toHaveLength(24);
    expect(r.bucket).toBe("hour");
    expect(r.stop).toBe(NOW);
  });

  it("is a week of hours, earlier ones back", () => {
    const r = heatRange("week", 1, NOW);
    expect(r.end).toBe(addDays(sod(NOW), -6));
    expect(r.buckets).toHaveLength(7 * 24);
    expect(r.stop).toBe(r.end);
  });

  it("is thirty days", () => {
    const r = heatRange("month", 0, NOW);
    expect(r.buckets).toHaveLength(30);
    expect(r.bucket).toBe("day");
  });

  it("is a year of months up to this one", () => {
    const r = heatRange("year", 0, NOW);
    expect(r.end).toBe(new Date(2026, 6, 1).getTime());
    expect(r.start).toBe(new Date(2025, 6, 1).getTime());
    expect(r.buckets).toHaveLength(12);
    expect(r.bucket).toBe("month");
  });

  it("is worded", () => {
    const day = heatRange("day", 0, NOW);
    expect(rangeLabel("day", 0, day, "en")).toMatch(/^Today, /);
    expect(rangeLabel("day", 1, heatRange("day", 1, NOW), "en")).not.toMatch(/Today/);
    expect(rangeLabel("week", 0, heatRange("week", 0, NOW), "en")).toContain(" – ");
    expect(rangeLabel("year", 0, heatRange("year", 0, NOW))).toContain("2025");
  });
});

describe("what is asked for", () => {
  const a: HeatUnit = {
    id: "climate.one",
    ids: ids({ time: "sensor.one_hours", air: "sensor.air", floor: "sensor.floor" }),
  };
  const b: HeatUnit = {
    id: "climate.two",
    ids: ids({
      air: "sensor.air",
      state: { entity: "binary_sensor.two", is: "on" },
      block: { entity: "climate.two", attr: "x", is: "y" },
    }),
  };
  const c: HeatUnit = {
    id: "climate.three",
    ids: ids({ state: { entity: "binary_sensor.two", attr: "a", is: "b" } }),
  };

  it("asks for each statistic once, with the outdoor sensor", () => {
    const q = heatQueries([a, b], R, "sensor.outdoor");
    expect(q.stats).toEqual({
      type: "recorder/statistics_during_period",
      start_time: new Date(T0).toISOString(),
      end_time: new Date(T0 + 3 * HOUR).toISOString(),
      statistic_ids: ["sensor.one_hours", "sensor.air", "sensor.floor", "sensor.outdoor"],
      period: "hour",
      types: ["change", "mean", "max"],
    });
    expect(q.hiFrom).toBe(T0);
  });

  it("asks for states and for attributes apart", () => {
    const q = heatQueries([a, b, c], R, null);
    expect(q.hist).toMatchObject({
      type: "history/history_during_period",
      entity_ids: ["binary_sensor.two"],
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
      end_time: new Date(R.stop).toISOString(),
    });
    expect(q.histAttrs).toMatchObject({
      entity_ids: ["climate.one", "climate.two"],
      minimal_response: false,
      no_attributes: false,
    });
  });

  it("asks for nothing it has no ids for, nor for history the recorder no longer keeps", () => {
    const none = heatQueries([], R, null);
    expect(none.stats).toBeNull();
    expect(none.hist).toBeNull();
    expect(none.histAttrs).toBeNull();
    const old = heatQueries([a], { ...R, now: T0 + 20 * DAY }, null);
    expect(old.hiFrom).toBe(T0 + 9 * DAY);
    expect(old.histAttrs).toBeNull();
  });
});

describe("the numbers", () => {
  it("takes a counter's change where it has one, else the history", () => {
    const u: HeatUnit = { id: "climate.one", ids: ids({ time: "sensor.one_hours" }) };
    const stats = {
      "sensor.one_hours": [
        { start: T0, change: 0.5 },
        { start: (T0 + HOUR) / 1000, change: -0.2 },
        { start: new Date(T0 + 10 * HOUR).toISOString(), change: 9 },
        { start: T0 + 2 * HOUR },
      ],
    };
    const hist = {
      "climate.one": [
        { lu: (T0 + 2 * HOUR) / 1000, s: "heat", a: { hvac_action: "heating" } },
        { lu: (T0 + 2.25 * HOUR) / 1000, s: "heat" },
      ],
    };
    const res = heatResult([u], R, stats, hist, T0, null, 42);
    const row = res.data[0];
    expect(res.at).toBe(42);
    expect(res.outdoor).toBeNull();
    expect(row?.heat).toEqual([
      { v: 0.5, len: 1 },
      { v: 0, len: 1 },
      { v: 0.5, len: 0.5 },
    ]);
    expect(row?.hours).toBe(1);
    expect(row?.share).toBeCloseTo(0.4);
    expect(row?.limited).toBeNull();
    expect(row?.lim).toEqual([null, null, null]);
    expect(row?.from).toBe(T0);
    expect(row?.cover).toBe(2.5);
  });

  it("counts the time a state held, from full and minimal rows, leaving out what is unknown", () => {
    const u: HeatUnit = {
      id: "climate.two",
      ids: ids({
        state: { entity: "binary_sensor.two", is: "on" },
        block: { entity: "sensor.two_mode", attr: null, is: "floor_temp" },
      }),
    };
    const hist = {
      "binary_sensor.two": [
        { last_changed: new Date(T0 - HOUR).toISOString(), state: "on" },
        { last_updated: new Date(T0 + 0.5 * HOUR).toISOString(), state: "off" },
        { lc: (T0 + HOUR) / 1000, s: "unavailable" },
        { lc: (T0 + 1.5 * HOUR) / 1000, s: "on" },
        { lc: (T0 + 1.5 * HOUR) / 1000, s: "off" },
      ],
      "sensor.two_mode": [{ lu: T0 / 1000, s: "floor_temp" }],
    };
    const res = heatResult([u], R, {}, hist, T0, null, 0);
    const row = res.data[0];
    expect(row?.heat).toEqual([
      { v: 0.5, len: 1 },
      { v: 0, len: 0.5 },
      { v: 0, len: 0.5 },
    ]);
    expect(row?.lim).toEqual([
      { v: 1, len: 1 },
      { v: 1, len: 1 },
      { v: 0.5, len: 0.5 },
    ]);
    expect(row?.limited).toBe(2.5);
  });

  it("reads an attribute, its last value kept until a row brings a new one", () => {
    const u: HeatUnit = {
      id: "climate.one",
      ids: ids({ limited: "sensor.limited_hours" }),
    };
    const hist = {
      "climate.one": [
        { lu: T0 / 1000, s: "heat", attributes: { hvac_action: "heating" } },
        { lu: (T0 + HOUR) / 1000, s: "heat" },
        { lu: (T0 + 2 * HOUR) / 1000, s: "heat", a: { hvac_action: "idle" } },
      ],
    };
    const stats = { "sensor.limited_hours": [{ start: T0, change: 0.25 }] };
    const res = heatResult([u], R, stats, hist, T0, null, 0);
    expect(res.data[0]?.heat).toEqual([
      { v: 1, len: 1 },
      { v: 1, len: 1 },
      { v: 0, len: 0.5 },
    ]);
    expect(res.data[0]?.lim).toEqual([{ v: 0.25, len: 1 }, null, null]);
  });

  it("reads a row without a time as from the history's start", () => {
    const u: HeatUnit = { id: "x", ids: ids({ state: { entity: "binary_sensor.x", is: "on" } }) };
    const res = heatResult([u], R, {}, { "binary_sensor.x": [{ s: "on" }] }, T0, null, 0);
    expect(res.data[0]?.hours).toBe(2.5);
    expect(res.data[0]?.share).toBe(1);
  });

  it("knows nothing without data", () => {
    const u: HeatUnit = { id: "climate.one", ids: ids() };
    const res = heatResult([u], R, null, { "climate.one": [] }, T0, null, 0);
    const row = res.data[0];
    expect(row?.heat).toEqual([null, null, null]);
    expect(row?.hours).toBeNull();
    expect(row?.share).toBeNull();
    expect(row?.from).toBeNull();
    expect(row?.flMax).toBeNull();
    expect(row?.airAvg).toBeNull();
  });

  it("gives no share for a counter row of a bucket not yet begun", () => {
    const u: HeatUnit = { id: "climate.one", ids: ids({ time: "sensor.h" }) };
    const r: HeatRange = { ...R, stop: T0, now: T0 };
    const res = heatResult([u], r, { "sensor.h": [{ start: T0, change: 0 }] }, {}, T0, null, 0);
    expect(res.data[0]?.heat[0]).toEqual({ v: 0, len: 0 });
    expect(res.data[0]?.share).toBeNull();
    const late = heatResult(
      [u],
      r,
      { "sensor.h": [{ start: T0 + 2 * HOUR, change: 1 }] },
      {},
      T0,
      null,
      0,
    );
    expect(late.data[0]?.share).toBeNull();
  });

  it("averages the temperatures and finds the highest floor, and the outdoor degree days", () => {
    const u: HeatUnit = {
      id: "climate.one",
      ids: ids({ air: "sensor.air", target: "sensor.target", floor: "sensor.floor" }),
    };
    const stats = {
      "sensor.air": [
        { start: T0, mean: 20 },
        { start: T0 + HOUR, mean: 22 },
      ],
      "sensor.target": [{ start: T0, mean: 21 }],
      "sensor.floor": [
        { start: T0, mean: 24, max: 26 },
        { start: T0 + HOUR, mean: 25, max: 27 },
      ],
      "sensor.out": [
        { start: T0, mean: 5 },
        { start: T0 + HOUR, mean: 20 },
      ],
    };
    const res = heatResult([u], R, stats, {}, T0, "sensor.out", 0);
    const row = res.data[0];
    expect(row?.air).toEqual([20, 22, null]);
    expect(row?.airAvg).toBe(21);
    expect(row?.tgtAvg).toBe(21);
    expect(row?.flAvg).toBe(24.5);
    expect(row?.flMax).toBe(27);
    expect(res.outdoor?.avg).toBe(12.5);
    expect(res.outdoor?.hdd).toBeCloseTo(12 / 24);
  });
});

describe("the rooms' values", () => {
  const row = (over: Partial<HeatRow>): HeatRow => ({
    u: { id: "climate.one", ids: ids() },
    heat: [],
    lim: [],
    air: [],
    tgt: [],
    fl: [],
    hours: 3,
    share: null,
    limited: 1,
    cover: 0,
    from: null,
    airAvg: null,
    tgtAvg: null,
    flAvg: 24,
    flMax: null,
    ...over,
  });

  it("are the measure shown", () => {
    expect(heatValue(row({}), "heat")).toBe(3);
    expect(heatValue(row({}), "limited")).toBe(1);
    expect(heatValue(row({}), "floor")).toBe(24);
  });

  it("know whether any room has floor-limited time", () => {
    expect(hasLimited([row({})])).toBe(false);
    expect(hasLimited([row({ u: { id: "x", ids: ids({ limited: "sensor.l" }) } })])).toBe(true);
    const block = { entity: "sensor.b", is: "x" };
    expect(hasLimited([row({ u: { id: "x", ids: ids({ block }) } })])).toBe(true);
  });

  it("are placed from none to the most, or from the coolest to the warmest floor", () => {
    const heat = heatScale([2, null, 4], "heat");
    expect(heat(2)).toBe(0.5);
    expect(heat(null)).toBeNull();
    const floor = heatScale([20, 24], "floor");
    expect(floor(22)).toBe(0.5);
    expect(heatScale([3, 3], "floor")(3)).toBe(1);
    expect(heatScale([], "heat")(0)).toBe(0);
  });
});

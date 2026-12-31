import { describe, expect, it } from "vitest";
import type { Hass, HassEntity } from "../../src/core/hass.ts";
import { normItem, type WasteItem } from "../../src/config/card.ts";
import {
  binWhen,
  binsByDate,
  chipDays,
  markBinCall,
  wasteBins,
  wasteState,
  ymd,
  type BinState,
} from "../../src/model/waste.ts";

function entity(id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  return { entity_id: id, state, attributes, last_changed: "", last_updated: "" };
}

function hassOf(...entities: HassEntity[]): Hass {
  return {
    states: Object.fromEntries(entities.map((e) => [e.entity_id, e])),
    callService: () => undefined,
  };
}

function waste(bins: unknown[], more: Record<string, unknown> = {}): WasteItem {
  const it = normItem({ type: "waste", at: [0.5, 0.5], bins, ...more }, "home");
  if (it?.type !== "waste") throw new Error("not a waste item");
  return it;
}

const NOON = new Date(2026, 0, 10, 12, 0);

describe("ymd", () => {
  it("writes the local date with leading zeros", () => {
    expect(ymd(new Date(2026, 2, 5))).toBe("2026-03-05");
  });
});

describe("wasteBins", () => {
  it("names each bin without the words every bin's name starts with", () => {
    const h = hassOf(
      entity("sensor.bin_a", "2", { friendly_name: "Waste Bin Paper" }),
      entity("sensor.bin_b", "3", { friendly_name: "Waste bin Glass" }),
    );
    const bins = wasteBins(waste(["sensor.bin_a", "sensor.bin_b"]), h, NOON);
    expect(bins.map((b) => b.name)).toEqual(["Paper", "Glass"]);
    expect(bins.map((b) => [b.days, b.date])).toEqual([
      [2, "2026-01-12"],
      [3, "2026-01-13"],
    ]);
  });

  it("keeps a single bin's whole name, and a name of its own before the sensor's", () => {
    const h = hassOf(entity("sensor.bin_a", "1", { friendly_name: "Waste Bin Paper" }));
    expect(wasteBins(waste(["sensor.bin_a"]), h, NOON)[0]?.name).toBe("Waste Bin Paper");
    const named = waste([{ entity: "sensor.bin_a", name: "Paper" }]);
    expect(wasteBins(named, h, NOON)[0]?.name).toBe("Paper");
    const h2 = hassOf(entity("sensor.bin_a", "1", { friendly_name: "X", name: "Own" }));
    expect(wasteBins(waste(["sensor.bin_a"]), h2, NOON)[0]?.name).toBe("Own");
  });

  it("stops at a name that has no word left after the shared ones", () => {
    const h = hassOf(
      entity("sensor.bin_a", "2", { friendly_name: "Bin" }),
      entity("sensor.bin_b", "3", { friendly_name: "Bin Glass" }),
    );
    expect(wasteBins(waste(["sensor.bin_a", "sensor.bin_b"]), h, NOON).map((b) => b.name)).toEqual([
      "Bin",
      "Bin Glass",
    ]);
  });

  it("names a bin by its entity, or by nothing, when there is no state", () => {
    const bins = wasteBins(waste(["sensor.bin_gone", { out: "input_boolean.x" }]), hassOf(), NOON);
    expect(bins.map((b) => [b.name, b.days, b.date, b.out])).toEqual([
      ["sensor.bin_gone", null, null, false],
      ["", null, null, false],
    ]);
  });

  it("takes the collection date from the sensor's date attribute", () => {
    const h = hassOf(
      entity("sensor.a", "9", { date: "2026-01-11T00:00:00" }),
      entity("sensor.b", "x", { next_date: "January 14, 2026" }),
      entity("sensor.c", "x", { collection_date: new Date(2026, 0, 15).getTime() }),
      entity("sensor.d", "4", { date: "not a date" }),
      entity("sensor.e", "x", { date: true }),
    );
    const bins = wasteBins(
      waste(["sensor.a", "sensor.b", "sensor.c", "sensor.d", "sensor.e"]),
      h,
      NOON,
    );
    expect(bins.map((b) => [b.date, b.days])).toEqual([
      ["2026-01-11", 1],
      ["2026-01-14", 4],
      ["2026-01-15", 5],
      ["2026-01-14", 4],
      ["1970-01-01", bins[4]?.days],
    ]);
  });

  it("is out by its input_boolean, or by an input_datetime of its next collection", () => {
    const h = hassOf(
      entity("sensor.a", "1"),
      entity("sensor.b", "1"),
      entity("sensor.c", "1"),
      entity("input_boolean.a_out", "on"),
      entity("input_datetime.b_out", "2026-01-11"),
      entity("input_datetime.c_out", "2026-01-04"),
    );
    const bins = wasteBins(
      waste([
        { entity: "sensor.a", out: "input_boolean.a_out", icon: "mdi:delete", color: "red" },
        { entity: "sensor.b", out: "input_datetime.b_out" },
        { entity: "sensor.c", out: "input_datetime.c_out" },
      ]),
      h,
      NOON,
    );
    expect(bins.map((b) => [b.out, b.dom, b.flag])).toEqual([
      [true, "input_boolean", "input_boolean.a_out"],
      [true, "input_datetime", "input_datetime.b_out"],
      [false, "input_datetime", "input_datetime.c_out"],
    ]);
    expect([bins[0]?.icon, bins[0]?.color]).toEqual(["mdi:delete", "red"]);
  });
});

describe("wasteState", () => {
  const bin = (days: number | null, out = false): BinState => ({
    entity: `sensor.b${String(days)}`,
    flag: undefined,
    dom: undefined,
    s: undefined,
    date: null,
    days,
    out,
    icon: undefined,
    color: undefined,
    name: "b",
  });
  const it17 = waste(["sensor.a"]);

  it("is later while the next collection is more than a day away, or unknown", () => {
    expect(wasteState(it17, [bin(2), bin(0)], NOON)).toMatchObject({ level: "later", min: 2 });
    expect(wasteState(it17, [bin(null), bin(0)], NOON)).toMatchObject({
      level: "later",
      min: null,
    });
  });

  it("is soon the day before, now from red_from, and done when every bin is out", () => {
    const at = (h: number): Date => new Date(2026, 0, 10, h, 30);
    expect(wasteState(it17, [bin(1), bin(3)], at(12))).toMatchObject({ level: "soon", min: 1 });
    expect(wasteState(it17, [bin(1)], at(17)).level).toBe("now");
    expect(wasteState(it17, [bin(1, true)], at(17)).level).toBe("done");
    expect(wasteState(waste(["sensor.a"], { red_from: "x" }), [bin(1)], at(0)).level).toBe("now");
    const st = wasteState(it17, [bin(1), bin(1, true), bin(2)], at(12));
    expect([st.next.length, st.waiting.length]).toEqual([2, 1]);
  });
});

describe("markBinCall", () => {
  const b = (dom: string, flag: string): BinState => ({
    entity: "sensor.a",
    flag,
    dom,
    s: undefined,
    date: "2026-01-11",
    days: 1,
    out: false,
    icon: undefined,
    color: undefined,
    name: "a",
  });

  it("sets an input_datetime to the collection, or to long ago", () => {
    expect(markBinCall(b("input_datetime", "input_datetime.x"), true)).toEqual({
      domain: "input_datetime",
      service: "set_datetime",
      data: { entity_id: "input_datetime.x", date: "2026-01-11" },
    });
    expect(markBinCall(b("input_datetime", "input_datetime.x"), false).data).toEqual({
      entity_id: "input_datetime.x",
      date: "2000-01-01",
    });
  });

  it("turns an input_boolean on or off", () => {
    expect(markBinCall(b("input_boolean", "input_boolean.x"), true).service).toBe("turn_on");
    expect(markBinCall(b("input_boolean", "input_boolean.x"), false).service).toBe("turn_off");
  });
});

describe("the words", () => {
  it("say when a bin is collected", () => {
    expect([null, 0, 1, 4].map(binWhen)).toEqual(["unknown", "today", "tomorrow", "in 4 days"]);
    expect([null, 1, 3].map(chipDays)).toEqual(["–", "tomorrow", "3 days"]);
  });

  it("list the soonest first and those collected today last", () => {
    const b = (days: number | null): BinState => ({
      entity: String(days),
      flag: undefined,
      dom: undefined,
      s: undefined,
      date: null,
      days,
      out: false,
      icon: undefined,
      color: undefined,
      name: "",
    });
    expect(binsByDate([b(null), b(0), b(3), b(1)]).map((x) => x.days)).toEqual([1, 3, 0, null]);
  });
});

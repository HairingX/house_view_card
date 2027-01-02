import { useLanguage } from "../../src/core/i18n.ts";
import { describe, expect, it, vi } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import {
  agoText,
  dayStart,
  holdsKnown,
  stepDecimals,
  band,
  bothWays,
  buckets,
  co2Level,
  dewPoint,
  dialArc,
  dialPoint,
  holds,
  holdsOne,
  humidityLevel,
  levelOptions,
  machineTimeLeft,
  minutesPer,
  modeClock,
  offsetMs,
  optionText,
  periodName,
  periodPhrase,
  periodTitle,
  presenceDuration,
  readable,
  shadeSpans,
  signalBars,
  spanText,
  splitValue,
  statusOf,
  stepValue,
  tempColor,
  timeTicks,
  truthy,
  valueRange,
  valueStep,
  type ConditionEnv,
  dayText,
  dayTicks,
} from "../../src/model/windows.ts";

const ent = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed = "2026-01-01T00:00:00Z",
): HassEntity => ({ entity_id, state, attributes, last_changed, last_updated: last_changed });

function env(list: HassEntity[], over: Partial<ConditionEnv> = {}): ConditionEnv {
  return {
    states: Object.fromEntries(list.map((e) => [e.entity_id, e])),
    user: "u1",
    now: new Date(2026, 0, 7, 10, 30).getTime(),
    media: (q) => q === "(min-width: 1px)",
    template: (t) => t === "yes",
    unsupported: vi.fn(),
    ...over,
  };
}

const nf = (v: number, dg: number): string => v.toFixed(dg);

describe("conditions", () => {
  const e = env([
    ent("switch.pump", "on"),
    ent("sensor.temp", "21.5"),
    ent("sensor.limit", "20"),
    ent("sensor.word", "abc"),
    ent("person.ann", "office", { user_id: "u1" }),
    ent("zone.office", "1", { friendly_name: "Work" }),
    ent("zone.park", "0", { friendly_name: "Park" }),
    ent("device_tracker.phone", "Park"),
  ]);

  it("reads a state, on by default", () => {
    expect(holdsOne({ entity: "switch.pump" }, e)).toBe(true);
    expect(holdsOne({ entity: "sensor.word" }, e)).toBe(false);
    expect(holdsOne({ entity: "sensor.none" }, e)).toBe(false);
    expect(holdsOne({ entity: 5 }, e)).toBe(false);
    expect(holdsOne({ entity: "sensor.word", state: ["x", "abc"] }, e)).toBe(true);
    expect(holdsOne({ entity_id: "sensor.word", state_not: "abc" }, e)).toBe(false);
    expect(holdsOne({ entity: "sensor.word", state_not: "x" }, e)).toBe(true);
    expect(holdsOne({ condition: "state", entity: "sensor.word" }, e)).toBe(true);
  });

  it("reads a numeric state against numbers and entities", () => {
    expect(holdsOne({ entity: "sensor.temp", above: 20 }, e)).toBe(true);
    expect(holdsOne({ entity: "sensor.temp", above: "sensor.limit" }, e)).toBe(true);
    expect(holdsOne({ entity: "sensor.temp", below: 21 }, e)).toBe(false);
    expect(holdsOne({ entity: "sensor.temp", above: 22 }, e)).toBe(false);
    expect(holdsOne({ entity: "sensor.temp", below: 22 }, e)).toBe(true);
    expect(holdsOne({ entity: "sensor.word", below: 22 }, e)).toBe(false);
  });

  it("combines with and, or and not", () => {
    const yes = { entity: "switch.pump" };
    const no = { entity: "sensor.word" };
    expect(holdsOne({ condition: "and", conditions: [yes, yes] }, e)).toBe(true);
    expect(holdsOne({ condition: "or", conditions: [no, yes] }, e)).toBe(true);
    expect(holdsOne({ condition: "not", conditions: [no] }, e)).toBe(true);
    expect(holdsOne("text", e)).toBe(false);
  });

  it("reads the screen, the user, a template", () => {
    expect(holdsOne({ condition: "screen", media_query: "(min-width: 1px)" }, e)).toBe(true);
    expect(holdsOne({ condition: "screen" }, e)).toBe(false);
    expect(holdsOne({ condition: "user", users: ["u1"] }, e)).toBe(true);
    expect(holdsOne({ condition: "template", value_template: "yes" }, e)).toBe(true);
    expect(holdsOne({ condition: "template", value_template: "" }, e)).toBe(false);
    expect(holdsOne({ condition: "template" }, e)).toBe(false);
  });

  it("finds where the user is by zone state or name", () => {
    expect(holdsOne({ condition: "location", locations: ["OFFICE"] }, e)).toBe(true);
    expect(holdsOne({ condition: "location", locations: ["work"] }, e)).toBe(true);
    expect(holdsOne({ condition: "location", locations: ["home"] }, e)).toBe(false);
    expect(holdsOne({ condition: "location", locations: ["x"] }, env([]))).toBe(false);
    const away = env([ent("person.bo", "nowhere", { user_id: "u1" })]);
    expect(holdsOne({ condition: "location", locations: [""] }, away)).toBe(false);
  });

  it("reads a zone", () => {
    expect(
      holdsOne({ condition: "zone", zone: "zone.park", entity_id: "device_tracker.phone" }, e),
    ).toBe(true);
    expect(
      holdsOne({ condition: "zone", zone: "zone.home", entity: "device_tracker.phone" }, e),
    ).toBe(false);
    expect(holdsOne({ condition: "zone", zone: "zone.none", entity: "x" }, e)).toBe(false);
  });

  it("reads the time of day and the weekday", () => {
    // a Wednesday, 10:30
    expect(holdsOne({ condition: "time", after: "10:00", before: "11:00" }, e)).toBe(true);
    expect(holdsOne({ condition: "time", after: "22:00", before: "11" }, e)).toBe(true);
    expect(holdsOne({ condition: "time", after: "11:00" }, e)).toBe(false);
    expect(holdsOne({ condition: "time", before: "10:00" }, e)).toBe(false);
    expect(holdsOne({ condition: "time" }, e)).toBe(true);
    expect(holdsOne({ condition: "time", after: "10:15" }, e)).toBe(true);
    expect(holdsOne({ condition: "time", weekdays: ["mon"] }, e)).toBe(false);
    expect(holdsOne({ condition: "time", weekdays: "wed" }, e)).toBe(true);
  });

  it("reads the sun, with offsets", () => {
    const now = new Date(2026, 0, 7, 12, 0).getTime();
    const rise = new Date(2026, 0, 8, 8, 0).toISOString();
    const set = new Date(2026, 0, 7, 16, 0).toISOString();
    const s = env([ent("sun.sun", "above_horizon", { next_rising: rise, next_setting: set })], {
      now,
    });
    expect(holdsOne({ condition: "sun", after: "sunrise", before: "sunset" }, s)).toBe(true);
    expect(holdsOne({ condition: "sun", before: "sunset", before_offset: "-05:00" }, s)).toBe(
      false,
    );
    expect(holdsOne({ condition: "sun", after: "sunset" }, s)).toBe(false);
    expect(holdsOne({ condition: "sun", after: "sunrise" }, env([], { now }))).toBe(false);
    const bad = env([ent("sun.sun", "x", { next_rising: "never" })], { now });
    expect(holdsOne({ condition: "sun", after: "sunrise" }, bad)).toBe(false);
  });

  it("reports a condition it does not know", () => {
    const u = vi.fn();
    expect(holdsOne({ condition: "device" }, env([], { unsupported: u }))).toBe(false);
    expect(u).toHaveBeenCalledWith("device", { condition: "device" });
  });

  it("holds when every one does, or by default without any", () => {
    expect(holds(undefined, true, e)).toBe(true);
    expect(holds(null, false, e)).toBe(false);
    expect(holds([{ entity: "switch.pump" }, { entity: "sensor.word" }], true, e)).toBe(false);
    expect(holds({ entity: "switch.pump" }, false, e)).toBe(true);
  });

  it("reads an offset", () => {
    expect(offsetMs(undefined)).toBe(0);
    expect(offsetMs("bad")).toBe(0);
    expect(offsetMs("-01:00")).toBe(-3600000);
    expect(offsetMs("00:01:30")).toBe(90000);
  });

  it("reads a template's result", () => {
    expect(truthy(true)).toBe(true);
    expect(truthy(" On ")).toBe(true);
    expect(truthy(2)).toBe(true);
    expect(truthy(0)).toBe(false);
    expect(truthy("off")).toBe(false);
  });
});

describe("tempColor", () => {
  it("is grey for no number and the ends beyond the scale", () => {
    expect(tempColor(NaN)).toBe("#7f8fa3");
    expect(tempColor(-30)).toBe("#7aa7ff");
    expect(tempColor(40)).toBe("#ff7a59");
  });
  it("mixes between two colours", () => {
    expect(tempColor(14)).toBe("#9aa5b3");
    expect(tempColor(17)).toMatch(/^#[0-9a-f]{6}$/);
    expect(tempColor(0)).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("takes a scale from the YAML", () => {
    expect(
      tempColor(50, [
        [0, "#000000"],
        [100, "#ffffff"],
      ]),
    ).toBe("#636363");
    expect(tempColor(5, [[0, "#000000"]])).toBe("#5cc8ff");
    expect(
      tempColor(10, [
        [100, "#ffffff"],
        [0, "#000000"],
      ]),
    ).toBe("#030303");
    expect(
      tempColor(5, [
        [0, "#000000"],
        [0, "#ffffff"],
        [10, "#ffffff"],
      ]),
    ).toMatch(/^#/);
  });
});

describe("words", () => {
  it("makes a state readable", () => {
    expect(readable("rinse_hold")).toBe("Rinse hold");
    expect(optionText("eco", "Eco mode")).toBe("Eco mode");
    expect(optionText("eco", "eco")).toBe("Eco");
    expect(optionText("12", undefined)).toBe("12");
  });

  it("splits a value into number and unit", () => {
    const fmt = (): string => "1,820 W";
    expect(splitValue(undefined, null, nf, fmt)).toEqual(["–", ""]);
    expect(splitValue(ent("sensor.p", "1820.4", { unit_of_measurement: "W" }), 1, nf, fmt)).toEqual(
      ["1820.4", "W"],
    );
    expect(
      splitValue(ent("sensor.p", "1820", { unit_of_measurement: "W" }), null, nf, fmt),
    ).toEqual(["1,820", "W"]);
    expect(splitValue(ent("sensor.p", "x", { unit_of_measurement: "kWh" }), 1, nf, fmt)).toEqual([
      "1,820 W",
      "",
    ]);
    expect(splitValue(ent("sensor.p", "x"), null, nf, () => "Idle")).toEqual(["Idle", ""]);
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-01-02T12:00:00Z");
    expect(agoText("x", now, "en")).toBe("–");
    expect(agoText("2026-01-02T11:58:00Z", now, "en")).toBe("2 min ago");
    expect(agoText("2026-01-02T05:00:00Z", now, "en")).toBe("7 h ago");
    expect(agoText("2025-12-20T05:00:00Z", now, "en")).toBe("Dec 20, 2025");
    expect(agoText("2026-01-20T05:00:00Z", Date.parse("2026-03-01"), "en")).toBe("Jan 20");
  });

  it("says when a time ahead is: its hour today, tomorrow and its hour, else its date", () => {
    const at = (y: number, m: number, d: number, h: number, min = 0): number =>
      new Date(y, m - 1, d, h, min).getTime();
    const said = (then: number, now: number, lang: string): string =>
      agoText(new Date(then).toISOString(), now, lang);
    const noon = at(2026, 12, 30, 12);
    const all = (lang: string): string[] => [
      said(at(2026, 12, 30, 21, 5), noon, lang),
      said(at(2026, 12, 31, 9), noon, lang),
      // by the calendar: fewer than 24 hours, and more
      said(at(2026, 12, 31, 9), at(2026, 12, 30, 23), lang),
      said(at(2026, 12, 31, 23), at(2026, 12, 30, 1), lang),
      said(at(2027, 1, 1, 9), at(2026, 12, 31, 23), lang),
      said(at(2027, 1, 1, 9), noon, lang),
      said(at(2026, 12, 30, 9), at(2026, 11, 28, 9), lang),
      said(at(2028, 1, 14, 9), noon, lang),
    ];
    expect(all("en-GB")).toEqual([
      "21:05",
      "tomorrow 09:00",
      "tomorrow 09:00",
      "tomorrow 23:00",
      "tomorrow 09:00",
      "1 Jan 2027",
      "30 Dec",
      "14 Jan 2028",
    ]);
    useLanguage({ language: "da" });
    expect(all("da")).toEqual([
      "21.05",
      "i morgen 09.00",
      "i morgen 09.00",
      "i morgen 23.00",
      "i morgen 09.00",
      "1. jan. 2027",
      "30. dec.",
      "14. jan. 2028",
    ]);
    useLanguage({ language: "en" });
  });

  it("says durations", () => {
    expect(presenceDuration(10)).toBe("less than a minute");
    expect(presenceDuration(5 * 60000)).toBe("5 min");
    expect(presenceDuration(125 * 60000)).toBe("2 h 5 min");
    expect(presenceDuration(120 * 60000)).toBe("2 h");
    expect(presenceDuration(3 * 1440 * 60000)).toBe("3 days");
    expect(machineTimeLeft(65)).toBe("1:05");
    expect(machineTimeLeft(-3)).toBe("0 min");
    expect(spanText(2000, nf)).toBe("2 s");
    expect(spanText(5 * 60e3, nf)).toBe("5 min");
    expect(spanText(5400e3, nf)).toBe("1.5 h");
    expect(minutesPer("h")).toBe(60);
    expect(minutesPer("s")).toBe(1 / 60);
    expect(minutesPer("min")).toBe(1);
  });
});

describe("statusOf", () => {
  const line = (r: Record<string, unknown>): string => (typeof r.text === "string" ? r.text : "");
  it("picks the first rule that holds, with appended words", () => {
    const rules = [
      { default: "All fine" },
      { entity: "a", text: "Alarm", level: "critical" },
      { entity: "b", text: "Winter", append: true },
      "nothing",
    ];
    expect(statusOf(rules, () => true, line)).toEqual({
      rule: rules[1],
      text: "Alarm · Winter",
      cls: "pnst bad",
    });
  });
  it("falls back to the default and its level", () => {
    expect(
      statusOf([{ default: "Fine" }, { conditions: [], text: "x" }], () => false, line),
    ).toEqual({
      rule: null,
      text: "Fine",
      cls: "pnst ok",
    });
    expect(statusOf([{ default: "Fine", level: "info" }], () => false, line).cls).toBe("pnst ");
    expect(statusOf([{ entity: "a", text: "x" }], () => true, line).cls).toBe("pnst att");
    expect(statusOf([{ entity: "a", level: "odd" }], () => true, line).cls).toBe("pnst ");
    expect(statusOf([], () => false, line)).toEqual({ rule: null, text: "", cls: "pnst ok" });
  });
});

describe("readings", () => {
  it("judges humidity", () => {
    expect(humidityLevel(NaN, 40, 60)).toBeNull();
    expect(humidityLevel(20, 40, 60)).toEqual(["Very dry", "r"]);
    expect(humidityLevel(35, 40, 60)).toEqual(["Dry", "y"]);
    expect(humidityLevel(50, 40, 60)).toEqual(["Comfortable", "g"]);
    expect(humidityLevel(65, 40, 60)).toEqual(["Humid", "y"]);
    expect(humidityLevel(80, 40, 60)).toEqual(["Very humid", "r"]);
  });
  it("judges CO2", () => {
    expect(co2Level(NaN, 1000, 1400)).toBeNull();
    expect(co2Level(1500, 1000, 1400)).toEqual(["Very high", "r"]);
    expect(co2Level(1100, 1000, 1400)).toEqual(["High", "y"]);
    expect(co2Level(900, 1000, 1400)).toEqual(["Fair", ""]);
    expect(co2Level(500, 1000, 1400)).toEqual(["Good", "g"]);
  });
  it("works out the dew point", () => {
    expect(dewPoint(20, 50)).toBeCloseTo(9.26, 1);
  });
  it("counts signal bars", () => {
    expect(signalBars(NaN, 0, 5)).toBe(0);
    expect(signalBars(0, 0, 5)).toBe(1);
    expect(signalBars(5, 0, 5)).toBe(5);
    expect(signalBars(3, 3, 3)).toBe(1);
  });
  it("steps a value within its bounds", () => {
    expect(stepValue(20, 0.5, 1, 7, 35)).toBe(20.5);
    expect(stepValue(35, 0.5, 1, 7, 35)).toBe(35);
  });
  it("lists the levels an entity offers", () => {
    expect(levelOptions("select", { options: ["low", "manual", "high"] }, "manual")).toEqual([
      "low",
      "high",
    ]);
    expect(levelOptions("input_select", { options: ["a"] }, null)).toEqual(["a"]);
    expect(levelOptions("climate", { fan_modes: ["auto", "low"] }, null)).toEqual(["auto", "low"]);
    expect(levelOptions("number", { min: 0, max: 2, step: 0.5 }, null)).toEqual([
      "0",
      "0.5",
      "1",
      "1.5",
      "2",
    ]);
    expect(levelOptions("number", { min: 0, max: 100 }, null)).toHaveLength(12);
    expect(levelOptions("number", { min: "x", max: 1 }, null)).toEqual([]);
    expect(levelOptions("fan", {}, null)).toEqual([]);
  });
});

describe("pictures", () => {
  it("draws arrows", () => {
    expect(band(0, 100, 50)).toBe("M0 44 H80 V39 L100 50 L80 61 V56 H0 A6 6 0 0 1 0 44 Z");
    expect(band(100, 0, 50)).toContain("0 0 0 100");
    expect(bothWays(70, 174, 117)).toBe(
      "M88 111 H156 V106 L174 117 L156 128 V123 H88 V128 L70 117 L88 106 Z",
    );
    expect(bothWays(450, 346, 117)).toContain("M432 111");
  });
  it("draws the dial", () => {
    const [x, y] = dialPoint(0);
    expect([x, y]).toEqual([186, 100]);
    expect(dialArc(10, 10)).toBe("");
    expect(dialArc(135, 405)).toContain(" 0 1 1 ");
    expect(dialArc(0, 90)).toContain(" 0 0 1 ");
  });
});

describe("modeClock", () => {
  const base = { ran: NaN, total: NaN, isMax: false, left: NaN, waits: false, remaining: false };
  it("says the time left the device gives", () => {
    expect(modeClock({ ...base, left: 150, remaining: true })).toEqual({
      row: ["time_left", "3 h left", ""],
      togo: null,
    });
  });
  it("says how long of a longest time", () => {
    expect(modeClock({ ...base, ran: 30, total: 60, isMax: true })).toEqual({
      row: ["time_run", "30 min", "· max 60"],
      togo: 0.5,
    });
    expect(modeClock({ ...base, ran: 30, total: 180, isMax: true }).row).toEqual([
      "time_run",
      "30 min",
      "· max 3 h",
    ]);
  });
  it("says how long of how long", () => {
    expect(modeClock({ ...base, total: 55, left: 22 }).row).toEqual([
      "time_run",
      "33 / 55 min",
      "",
    ]);
    expect(modeClock({ ...base, ran: 130, total: 240 }).row).toEqual(["time_run", "2 h / 4 h", ""]);
  });
  it("says how long it has waited, and its set time after", () => {
    expect(modeClock({ ...base, ran: 12, total: 30, waits: true })).toEqual({
      row: ["time_run", "12 min", "+30 min"],
      togo: 1,
    });
    expect(modeClock({ ...base, waits: true })).toEqual({ row: ["time_run", "", ""], togo: null });
  });
  it("says what is left, or how long it ran, or nothing", () => {
    expect(modeClock({ ...base, left: 5 }).row).toEqual(["time_left", "5 min left", ""]);
    expect(modeClock({ ...base, ran: 7 }).row).toEqual(["time_run", "7 min", ""]);
    expect(modeClock(base)).toEqual({ row: null, togo: null });
  });
});

describe("history", () => {
  it("places time labels", () => {
    const t0 = new Date(2026, 0, 1, 0, 0).getTime();
    expect(timeTicks(t0, t0 + 3600e3, 300)).toEqual({
      step: 15 * 60e3,
      ticks: [t0, t0 + 900e3, t0 + 1800e3, t0 + 2700e3],
    });
    const week = timeTicks(t0 + 3600e3, t0 + 7 * 864e5, 300);
    expect(week.step).toBe(2880 * 60e3);
    expect(week.ticks).toEqual([t0 + 864e5, t0 + 3 * 864e5, t0 + 5 * 864e5]);
    expect(timeTicks(t0, t0 + 365 * 864e5, 10).step).toBe(10080 * 60e3);
  });
  it("picks a value step and a range", () => {
    expect(valueStep(0, 30)).toBe(10);
    expect(valueStep(0, 0)).toBe(1);
    expect(valueStep(0, 2.9)).toBe(1);
    expect(valueStep(NaN, NaN)).toBe(10);
    const [lo, hi] = valueRange([20, 20.5]);
    expect(lo).toBeCloseTo(19.09, 2);
    expect(hi).toBeCloseTo(21.41, 2);
    expect(valueRange([0, 100])).toEqual([-8, 108]);
  });
  it("puts values in slots", () => {
    const bk = buckets(
      [
        { t: 0, v: 1 },
        { t: 5, v: 3 },
      ],
      0,
      20,
      10,
    );
    expect(bk.get(0)).toEqual({ s: 20, w: 10, lo: 1, hi: 3 });
    expect(bk.get(1)).toEqual({ s: 30, w: 10, lo: 3, hi: 3 });
    expect(buckets([{ t: 10, v: 1 }], 0, 10, 10).size).toBe(0);
    const same = buckets(
      [
        { t: 5, v: 1 },
        { t: 5, v: 2 },
      ],
      0,
      10,
      10,
    );
    expect(same.get(0)).toEqual({ s: 10, w: 5, lo: 2, hi: 2 });
  });
  it("finds the spans a state held", () => {
    const a = [
      { t: 0, v: "on" },
      { t: 10, v: "off" },
      { t: 20, v: "on" },
    ];
    expect(shadeSpans(a, (v) => v === "on", 5, 30)).toEqual([
      [5, 10],
      [20, 30],
    ]);
    expect(shadeSpans(a, (v) => v === "on", 15, 30)).toEqual([[20, 30]]);
  });
  it("names periods", () => {
    expect(periodName(6)).toBe("6 h");
    expect(periodName(48)).toBe("2 d");
    expect(periodTitle(1)).toBe("Last hour");
    expect(periodTitle(24)).toBe("Last 24 hours");
    expect(periodTitle(168)).toBe("Last 7 days");
    expect(periodPhrase(1)).toBe("the last hour");
    expect(periodPhrase(24)).toBe("the last 24 hours");
    expect(periodPhrase(168)).toBe("the last 7 days");
  });
  it("names periods in Danish when Home Assistant speaks Danish", () => {
    useLanguage({ language: "da" });
    expect(periodName(6)).toBe("6 t");
    expect(periodTitle(168)).toBe("Seneste 7 dage");
  });
});

describe("a time by its day", () => {
  const now = new Date(2026, 5, 2, 12).getTime();
  const of = (day: number): string =>
    dayText(new Date(2026, 5, day, 4, 43).toISOString(), now, "en", false);

  it("says today, yesterday, else the date", () => {
    expect([2, 1, -1].map(of)).toEqual(["today 04:43", "yesterday 04:43", "May 30 04:43"]);
    expect(dayText("unknown", now, "en")).toBe("–");
    const january = new Date(2027, 0, 2, 12).getTime();
    const at = (...[y, m, d]: [number, number, number]): string =>
      dayText(new Date(y, m, d, 4, 43).toISOString(), january, "en", false);
    expect(at(2026, 11, 30)).toBe("Dec 30 04:43");
    expect(at(2026, 7, 6)).toBe("Aug 6, 2026");
    expect(at(2027, 1, 3)).toBe("Feb 3 04:43");
    expect(at(2028, 0, 14)).toBe("Jan 14, 2028");
  });
});

describe("the marks of a timeline", () => {
  const end = new Date(2026, 5, 15, 12).getTime();
  const hours = (n: number): string[] =>
    dayTicks(end - n * 3600e3, end).map((t) => {
      const d = new Date(t);
      return `${String(d.getDate())}/${String(d.getHours())}`;
    });

  it("are round hours, or days where it is long", () => {
    expect(hours(24)).toEqual(["14/12", "14/18", "15/0", "15/6"]);
    expect(hours(48)).toEqual(["13/12", "14/0", "14/12", "15/0"]);
    expect(hours(72)).toEqual(["13/0", "14/0", "15/0"]);
  });
});

describe("conditions on what cannot be read", () => {
  const states = env([
    ent("a.on", "on"),
    ent("a.off", "off"),
    ent("a.gone", "unavailable"),
    ent("a.n", "5"),
  ]);
  const on = (entity: string): unknown => ({ condition: "state", entity, state: "on" });
  const known = (q: unknown): boolean | null => holdsKnown(q, states);

  it("are unknown, except where the others decide", () => {
    expect([on("a.on"), on("a.off"), on("a.gone")].map(known)).toEqual([true, false, null]);
    expect(known([on("a.gone"), on("a.off")])).toBe(false);
    expect(known([on("a.gone"), on("a.on")])).toBeNull();
    const or = (...conditions: unknown[]): unknown => ({ condition: "or", conditions });
    expect(known(or(on("a.gone"), on("a.on")))).toBe(true);
    expect(known(or(on("a.gone"), on("a.off")))).toBeNull();
    expect(known({ condition: "and", conditions: [on("a.on"), on("a.missing")] })).toBeNull();
    expect(known({ condition: "not", conditions: [on("a.gone")] })).toBeNull();
    expect(known({ condition: "not", conditions: [on("a.off")] })).toBe(true);
    expect(known({ condition: "numeric_state", entity: "a.n", above: "a.gone" })).toBeNull();
  });

  it("are known where they ask for just that, or for no entity", () => {
    expect(known({ condition: "state", entity: "a.gone", state: "unavailable" })).toBe(true);
    expect(known({ condition: "state", entity: "a.on", state_not: "unavailable" })).toBe(true);
    expect(known({ condition: "numeric_state", entity: "a.n", above: 4 })).toBe(true);
    expect([known(undefined), known("x")]).toEqual([false, false]);
  });
});

describe("a step's decimals", () => {
  it("are those that write each line as it is", () => {
    expect([1, 25, 2.5, 0.5, 0.25, 0.1, 1 / 3].map(stepDecimals)).toEqual([0, 0, 1, 1, 2, 1, 6]);
  });
});

describe("the start of a day in a time zone", () => {
  const at = (t: string, later = 0, zone = "Europe/Copenhagen"): string =>
    new Date(dayStart(Date.parse(t), zone, later)).toISOString();

  it("is that zone's midnight, also over a change of the clock", () => {
    expect(at("2026-06-15T23:30:00.500Z")).toBe("2026-06-15T22:00:00.000Z");
    expect(at("2026-03-29T12:00:00Z")).toBe("2026-03-28T23:00:00.000Z");
    expect(at("2026-03-28T12:00:00Z", 2)).toBe("2026-03-29T22:00:00.000Z");
    expect(at("2026-10-26T12:00:00Z", -1)).toBe("2026-10-24T22:00:00.000Z");
  });

  it("is the browser's own without one", () => {
    const now = new Date(2026, 5, 15, 12).getTime();
    expect(dayStart(now, undefined)).toBe(new Date(2026, 5, 15).getTime());
  });
});

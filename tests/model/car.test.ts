import { describe, expect, it } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import { t } from "../../src/core/i18n.ts";
import {
  CAR_TAB_NAMES,
  PART_WORDS,
  partWord,
  ago,
  bareName,
  carControls,
  carOperation,
  carParts,
  carSettings,
  carStats,
  carTabs,
  climateOn,
  clock,
  dialTarget,
  doorsSay,
  inspectionStat,
  limitRange,
  minutesStat,
  mmss,
  newOps,
  nf,
  numberStat,
  openWord,
  opEntries,
  opsBusy,
  runOps,
  sayLine,
  sendOp,
  snapLimit,
  statusPicture,
  sumLine,
  switchOn,
  tabLook,
  zoneName,
  type CarOperation,
  type CarOps,
  type OpsInput,
  type TabLookInput,
} from "../../src/model/car.ts";

const L = "en-US";

function ent(
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed = "2026-01-01T10:00:00Z",
): HassEntity {
  return { entity_id, state, attributes, last_changed, last_updated: last_changed };
}

const has =
  (...ids: string[]) =>
  (id: unknown): string | null =>
    typeof id === "string" && ids.includes(id) ? id : null;

function op(raw: unknown): CarOperation {
  const o = carOperation(raw);
  if (!o) throw new Error("no operation");
  return o;
}

describe("formatting", () => {
  it("writes numbers in the user's language, a dash for none", () => {
    expect(nf(1234.5, L)).toBe("1,235");
    expect(nf(3.14159, L, 1)).toBe("3.1");
    expect(nf(NaN, L)).toBe("–");
  });

  it("writes a moment as hours and minutes", () => {
    expect(clock(new Date(2026, 0, 1, 7, 5).getTime(), L)).toMatch(/07:05/);
  });

  it("says how long ago a moment was", () => {
    const now = new Date(2026, 5, 15, 12).getTime();
    expect(ago(now - 30e3, now, L)).toBe("just now");
    expect(ago(now - 10 * 60e3, now, L)).toBe("10 min ago");
    expect(ago(now - 3 * 3600e3, now, L)).toBe("3 h ago");
    expect(ago(new Date(2026, 5, 10, 12).getTime(), now, L)).toBe("Jun 10");
  });

  it("writes milliseconds as minutes and seconds, never below nothing", () => {
    expect(mmss(65_400)).toBe("1:05");
    expect(mmss(-5000)).toBe("0:00");
  });
});

describe("tabs", () => {
  it("puts the tabs the YAML names first, then the rest, leaving out unknown ones", () => {
    expect(carTabs(["doors", "nope", "doors"]).map(([t]) => t)).toEqual([
      "doors",
      "charging",
      "climate",
      "car",
    ]);
    expect(carTabs("car")[0]).toEqual(["car", t(CAR_TAB_NAMES.car)]);
    expect(carTabs(undefined).map(([t]) => t)).toEqual(["charging", "climate", "doors", "car"]);
  });
});

describe("controls and settings", () => {
  it("reads controls by entity or mapping, keeping only those Home Assistant has", () => {
    const pid = has("switch.a", "climate.c", "switch.d", "switch.e");
    const list = carControls(
      [
        "switch.a",
        "switch.missing",
        { entity: "climate.c" },
        { entity: "switch.d", kind: "defrost", label: "Front", icon: "mdi:x", icon_off: "mdi:y" },
        { entity: "switch.e", kind: "charging", tab: "doors" },
        null,
      ],
      pid,
    );
    expect(list).toEqual([
      {
        id: "switch.a",
        kind: "",
        tab: "car",
        label: undefined,
        icon: undefined,
        icon_off: undefined,
      },
      {
        id: "climate.c",
        kind: "climate",
        tab: "climate",
        label: undefined,
        icon: undefined,
        icon_off: undefined,
      },
      {
        id: "switch.d",
        kind: "defrost",
        tab: "climate",
        label: "Front",
        icon: "mdi:x",
        icon_off: "mdi:y",
      },
      {
        id: "switch.e",
        kind: "charging",
        tab: "doors",
        label: undefined,
        icon: undefined,
        icon_off: undefined,
      },
    ]);
  });

  it("gives controls that share an entity the last one's kind", () => {
    const list = carControls(
      [
        { entity: "switch.a", kind: "charging" },
        { entity: "switch.a", kind: "climate" },
      ],
      has("switch.a"),
    );
    expect(list.map((x) => x.kind)).toEqual(["climate", "climate"]);
  });

  it("has no controls when the YAML gives no list", () => {
    expect(carControls("switch.a", has("switch.a"))).toEqual([]);
  });

  it("reads settings in groups, leaving out climate entities and empty groups", () => {
    const pid = has("switch.a", "climate.c", "switch.b");
    expect(
      carSettings(
        [
          {
            title: "Battery",
            rows: ["switch.a", "climate.c", { entity: "switch.b", label: "B", icon: "mdi:b" }],
          },
          { tab: "charging", rows: ["switch.a"] },
          { rows: ["climate.c"] },
          { rows: "switch.a" },
        ],
        pid,
      ),
    ).toEqual([
      {
        title: "Battery",
        tab: "car",
        rows: [
          { id: "switch.a", label: undefined, icon: undefined },
          { id: "switch.b", label: "B", icon: "mdi:b" },
        ],
      },
      { title: "", tab: "charging", rows: [{ id: "switch.a", label: undefined, icon: undefined }] },
    ]);
    expect(carSettings(undefined, pid)).toEqual([]);
  });
});

describe("names", () => {
  it("takes the car's name out of an entity's name", () => {
    expect(bareName("Octavia Battery care ", "octavia")).toBe("Battery care");
    expect(bareName("Battery care", "")).toBe("Battery care");
  });

  it("says an open part without the car's name or 'open'", () => {
    expect(openWord("Octavia Bonnet open", "octavia")).toBe("bonnet");
    expect(openWord("Trunk", "")).toBe("trunk");
  });
});

describe("operation", () => {
  it("is none without operation", () => {
    expect(carOperation(undefined)).toBeNull();
  });

  it("reads an entity with the default words", () => {
    expect(carOperation("sensor.op")).toEqual({
      entity: "sensor.op",
      busy: ["in_progress"],
      done: ["completed_success", "completed_warning"],
      failed: ["error"],
      throttle: 0,
      whileUnavailable: false,
      byEntity: {},
    });
  });

  it("reads a mapping with its own words", () => {
    expect(
      carOperation({
        entity: "sensor.op",
        busy: ["go"],
        done: "ok",
        failed: ["no"],
        throttle: "30",
        while_unavailable: true,
        entities: { "switch.a": "start_ac", "switch.b": ["x", 1] },
      }),
    ).toEqual({
      entity: "sensor.op",
      busy: ["go"],
      done: ["ok"],
      failed: ["no"],
      throttle: 30,
      whileUnavailable: true,
      byEntity: { "switch.a": ["start_ac"], "switch.b": ["x", "1"] },
    });
  });

  it("lists the last operation and its history by request, newest first, once each", () => {
    const s = ent("sensor.op", "Completed_Success", {
      request_id: "r1",
      operation: "start",
      error_code: 7,
      history: [
        { request_id: "r0", operation: "stop", status: "ERROR" },
        { request_id: "r1", status: "in_progress" },
        { status: "x" },
        "junk",
        { request_id: "r2", status: { odd: true } },
      ],
    });
    expect(opEntries(s)).toEqual([
      { request_id: "r1", operation: "start", status: "completed_success", error_code: 7 },
      { request_id: "r0", operation: "stop", status: "error", error_code: undefined },
      { request_id: "r2", operation: undefined, status: "", error_code: undefined },
    ]);
    expect(opEntries(ent("sensor.op", "ok", { status: 3, request_id: "a" }))[0]?.status).toBe("3");
    expect(opEntries(ent("sensor.op", "ok", { status: true, request_id: "a" }))[0]?.status).toBe(
      "true",
    );
  });
});

describe("sending", () => {
  it("records a command and waits while the integration would ignore a second one", () => {
    const ops = newOps();
    const o = op({ entity: "sensor.op", throttle: 30 });
    const want = (): boolean => false;
    expect(sendOp(ops, o, "q:0", want, 1000)).toBe(true);
    expect(ops.pend).toEqual([{ key: "q:0", t: 1000, want }]);
    expect(sendOp(ops, o, "q:0", want, 11_000)).toBe(false);
    expect(ops.flash).toEqual([{ key: "q:0", res: "wait", left: 20, until: 13_500 }]);
    ops.flash.push({ key: "q:9", res: "ok", until: 99_000 });
    expect(sendOp(ops, o, "q:0", want, 12_000)).toBe(false);
    expect(ops.flash).toEqual([
      { key: "q:9", res: "ok", until: 99_000 },
      { key: "q:0", res: "wait", left: 19, until: 14_500 },
    ]);
    expect(sendOp(ops, o, "q:0", undefined, 40_000)).toBe(true);
    expect(ops.pend).toEqual([{ key: "q:0", t: 40_000, want: undefined }]);
  });

  it("sends again at once without a throttle", () => {
    const ops = newOps();
    const o = op("sensor.op");
    ops.got = new Map([["q:0", 5]]);
    expect(sendOp(ops, o, "q:0", undefined, 1)).toBe(true);
    expect(sendOp(ops, o, "q:0", undefined, 2)).toBe(true);
    expect(ops.got.has("q:0")).toBe(false);
  });
});

describe("busy", () => {
  const o = op("sensor.op");

  it("is busy while the car reports a command on its way", () => {
    const ops = newOps();
    expect(opsBusy(ops, o, ent("sensor.op", "in_progress"), 0)).toBe(true);
    expect(
      opsBusy(ops, o, ent("sensor.op", "x", { request_id: "r", status: "in_progress" }), 0),
    ).toBe(true);
    expect(opsBusy(ops, o, ent("sensor.op", "completed_success"), 0)).toBe(false);
    expect(opsBusy(ops, o, undefined, 0)).toBe(false);
  });

  it("is quiet when what was asked has just arrived and nothing waits", () => {
    const ops: CarOps = { ...newOps(), got: new Map([["q:0", 1000]]) };
    expect(opsBusy(ops, o, ent("sensor.op", "in_progress"), 2000)).toBe(false);
    expect(opsBusy(ops, o, ent("sensor.op", "in_progress"), 1000 + 700e3)).toBe(true);
    ops.pend.push({ key: "q:1", t: 0, want: undefined });
    expect(opsBusy(ops, o, ent("sensor.op", "in_progress"), 2000)).toBe(true);
  });

  it("is busy while a control is", () => {
    expect(opsBusy({ ...newOps(), busyKeys: ["q:0"] }, o, undefined, 0)).toBe(true);
  });
});

describe("following the car's reports", () => {
  const input = (
    states: Record<string, HassEntity>,
    o: CarOperation,
    now: number,
    extra: Partial<OpsInput> = {},
  ): OpsInput => ({
    op: o,
    st: (id) => (id ? states[id] : undefined),
    now,
    battery: undefined,
    keys: [],
    keysFor: (name) => (name === "start" ? ["q:0"] : name === "stop" ? ["q:1"] : []),
    ...extra,
  });

  it("answers each request by name once its status changes, after the first look", () => {
    const o = op("sensor.op");
    const ops = newOps();
    ops.pend.push({ key: "q:0", t: 0, want: undefined });
    const states = {
      "sensor.op": ent("sensor.op", "in_progress", { request_id: "r1", operation: "start" }),
    };
    expect(runOps(ops, input(states, o, 100))).toBe(true);
    expect(ops.busyKeys).toEqual(["q:0"]);
    expect(ops.pend).toEqual([]);
    states["sensor.op"] = ent("sensor.op", "completed_success", {
      request_id: "r1",
      operation: "start",
    });
    runOps(ops, input(states, o, 200));
    expect(ops.flash).toEqual([{ key: "q:0", res: "ok", err: "", until: 2700 }]);
    states["sensor.op"] = ent("sensor.op", "x", {
      request_id: "r2",
      operation: "stop",
      status: "error",
      error_code: "E1",
      history: [{ request_id: "r1", status: "completed_success" }],
    });
    runOps(ops, input(states, o, 300));
    expect(ops.flash[1]).toEqual({ key: "q:1", res: "bad", err: "E1", until: 8300 });
    states["sensor.op"] = ent("sensor.op", "x", { request_id: "r3", status: "weird" });
    runOps(ops, input(states, o, 400));
    expect(ops.flash).toHaveLength(2);
  });

  it("answers the oldest waiting when the car names no operation", () => {
    const o = op("sensor.op");
    const ops = newOps();
    ops.req = new Map([["r1", "in_progress"]]);
    ops.pend.push({ key: "q:5", t: 0, want: undefined });
    const states = { "sensor.op": ent("sensor.op", "completed_success", { request_id: "r1" }) };
    runOps(ops, input(states, o, 10));
    expect(ops.flash).toEqual([{ key: "q:5", res: "ok", err: "", until: 2510 }]);
  });

  it("answers no key at all when nothing waits", () => {
    const o = op("sensor.op");
    const ops = newOps();
    ops.req = new Map([["r1", "in_progress"]]);
    runOps(
      ops,
      input({ "sensor.op": ent("sensor.op", "error", { request_id: "r1", error_code: 0 }) }, o, 10),
    );
    expect(ops.flash).toEqual([{ key: null, res: "bad", err: "", until: 8010 }]);
  });

  it("takes each new report as the answer when requests cannot be told apart", () => {
    const o = op("sensor.op");
    const ops = newOps();
    ops.pend.push({ key: "q:0", t: 0, want: undefined });
    const states: Record<string, HassEntity> = {
      "sensor.op": ent("sensor.op", "completed_success", {}, "2026-01-01T10:00:00Z"),
    };
    runOps(ops, input(states, o, 0));
    expect(ops.seen).toBe("completed_success|2026-01-01T10:00:00Z");
    expect(ops.flash).toEqual([]);
    runOps(ops, input(states, o, 0));
    expect(ops.flash).toEqual([]);
    states["sensor.op"] = ent("sensor.op", "error", { timestamp: "t2", error_code: "E" });
    runOps(ops, input(states, o, 0));
    expect(ops.flash).toEqual([{ key: "q:0", res: "bad", err: "E", until: 8000 }]);
    states["sensor.op"] = ent("sensor.op", "completed_success", { timestamp: "t3" });
    runOps(ops, input(states, o, 0));
    expect(ops.flash[1]).toMatchObject({ res: "ok", err: "" });
    states["sensor.op"] = ent("sensor.op", "other", { timestamp: "t4" });
    runOps(ops, input(states, o, 0));
    expect(ops.flash).toHaveLength(2);
  });

  it("has nothing to follow without an entity, once the flashes are over", () => {
    const o = op({ busy: "x" });
    const ops = newOps();
    ops.flash.push({ key: "q:0", res: "ok", until: 50 });
    expect(runOps(ops, input({}, o, 10))).toBe(true);
    expect(runOps(ops, input({}, o, 100))).toBe(false);
  });

  it("is done when what was asked has become so", () => {
    const o = op({});
    const ops = newOps();
    ops.pend.push({ key: "q:0", t: 0, want: () => true }, { key: "q:1", t: 0, want: undefined });
    runOps(ops, input({}, o, 5));
    expect(ops.got?.get("q:0")).toBe(5);
    expect(ops.pend.map((p) => p.key)).toEqual(["q:1"]);
    ops.pend.push({ key: "q:2", t: 0, want: () => true });
    runOps(ops, input({}, o, 6));
    expect(ops.got?.get("q:2")).toBe(6);
  });

  it("takes a control that goes unavailable while the car is there as busy, and done when back", () => {
    const o = op({ while_unavailable: true });
    const ops = newOps();
    const states: Record<string, HassEntity> = {
      "switch.a": ent("switch.a", "on"),
      "switch.b": ent("switch.b", "unavailable"),
      "sensor.bat": ent("sensor.bat", "80"),
    };
    const x = (now: number): OpsInput =>
      input(states, o, now, {
        battery: "sensor.bat",
        keys: [
          ["q:0", "switch.a"],
          ["q:1", "switch.b"],
          ["q:2", "switch.none"],
        ],
      });
    runOps(ops, x(0));
    expect(ops.un).toEqual(
      new Map([
        ["q:0", "ok"],
        ["q:1", "off"],
        ["q:2", "off"],
      ]),
    );
    expect(ops.busyKeys).toEqual([]);
    states["switch.a"] = ent("switch.a", "unavailable");
    runOps(ops, x(1));
    expect(ops.busyKeys).toEqual(["q:0"]);
    runOps(ops, x(2));
    expect(ops.un?.get("q:0")).toBe("go");
    states["sensor.bat"] = ent("sensor.bat", "unavailable");
    runOps(ops, x(3));
    expect(ops.busyKeys).toEqual([]);
    expect(ops.un?.get("q:0")).toBe("go");
    states["sensor.bat"] = ent("sensor.bat", "80");
    states["switch.a"] = ent("switch.a", "off");
    runOps(ops, x(4));
    expect(ops.flash).toEqual([{ key: "q:0", res: "ok", err: "", until: 2504 }]);
    expect(ops.un?.get("q:0")).toBe("ok");
    ops.pend.push({ key: "q:1", t: 0, want: undefined });
    runOps(ops, x(5));
    expect(ops.busyKeys).toEqual(["q:1"]);
    ops.got = new Map([["q:1", 5]]);
    runOps(ops, x(6));
    expect(ops.busyKeys).toEqual([]);
  });

  it("takes the car as there without a battery to tell", () => {
    const o = op({ while_unavailable: true });
    const ops: CarOps = { ...newOps(), un: new Map([["q:0", "ok"]]) };
    runOps(
      ops,
      input({ "switch.a": ent("switch.a", "unavailable") }, o, 0, { keys: [["q:0", "switch.a"]] }),
    );
    expect(ops.busyKeys).toEqual(["q:0"]);
  });
});

describe("switches and numbers", () => {
  it("knows whether a switch is on", () => {
    expect(switchOn("switch.a", "on")).toBe(true);
    expect(switchOn("switch.a", "off")).toBe(false);
    expect(switchOn("climate.a", "heat")).toBe(true);
    expect(switchOn("climate.a", "off")).toBe(false);
    expect(switchOn("switch.a", undefined)).toBeNull();
    expect(switchOn("switch.a", "unavailable")).toBeNull();
    expect(switchOn("switch.a", "unknown")).toBeNull();
  });

  it("steps a climate's temperature within its range", () => {
    expect(dialTarget({ temperature: 21, target_temp_step: 0.5 }, 1)).toBe(21.5);
    expect(dialTarget({}, -1)).toBe(20.5);
    expect(dialTarget({ temperature: 29.5 }, 1)).toBe(29.5);
    expect(dialTarget({ temperature: 16, min_temp: 17, max_temp: 25 }, -1)).toBe(17);
  });

  it("snaps a charge limit to the car's steps", () => {
    expect(limitRange({})).toEqual({ lo: 50, hi: 100, step: 10 });
    const r = limitRange({ min: 40, max: 90, step: 5 });
    expect(snapLimit(72, r)).toBe(70);
    expect(snapLimit(10, r)).toBe(40);
    expect(snapLimit(99, r)).toBe(90);
  });
});

describe("numbers on the tabs", () => {
  it("shows those Home Assistant has, and the service when the car names one", () => {
    const c = {
      charging_power: "sensor.p",
      remaining: "sensor.r",
      battery_kwh: "sensor.missing",
      location: "device_tracker.c",
      mileage: "sensor.m",
      inspection: "sensor.i",
    };
    const s = carStats(c, has("sensor.p", "sensor.r", "device_tracker.c", "sensor.m"));
    expect(s.charging.map((r) => [r.id, r.kind])).toEqual([
      ["sensor.p", "live"],
      ["sensor.r", "min"],
    ]);
    expect(s.climate).toEqual([]);
    expect(s.car.map((r) => r.id)).toEqual(["device_tracker.c", "sensor.m", "svc"]);
    expect(carStats({}, has()).car).toEqual([]);
  });

  it("says the next service in days, as a date, or as Home Assistant says it", () => {
    expect(inspectionStat(ent("sensor.i", "1", { unit_of_measurement: "d" }), "f", L)).toEqual([
      "1",
      "day",
    ]);
    expect(inspectionStat(ent("sensor.i", "30", { unit_of_measurement: "Days" }), "f", L)).toEqual([
      "30",
      "days",
    ]);
    expect(inspectionStat(ent("sensor.i", "2027-03-04"), "f", L)).toEqual(["Mar 4", "2027"]);
    expect(inspectionStat(ent("sensor.i", "2027-03-04T08:00:00"), "f", L)).toEqual([
      "Mar 4",
      "2027",
    ]);
    expect(inspectionStat(ent("sensor.i", "2027-13-45"), "f", L)).toEqual(["f", ""]);
    expect(inspectionStat(ent("sensor.i", "30", { unit_of_measurement: "km" }), "f", L)).toEqual([
      "f",
      "",
    ]);
    expect(inspectionStat(undefined, "–", L)).toEqual(["–", ""]);
  });

  it("says minutes as hours and minutes", () => {
    expect(minutesStat(125)).toEqual(["2:05", "h"]);
    expect(minutesStat(45)).toEqual(["45", "min"]);
    expect(minutesStat(0)).toEqual(["–", ""]);
    expect(minutesStat(NaN)).toEqual(["–", ""]);
  });

  it("writes a plain number in the user's language, anything else as Home Assistant says it", () => {
    expect(numberStat(ent("sensor.a", "12.34", { unit_of_measurement: "kW" }), "f", L)).toEqual([
      "12.3",
      "kW",
    ]);
    expect(numberStat(ent("sensor.a", "12345"), "f", L)).toEqual(["12,345", ""]);
    expect(numberStat(ent("sensor.a", "12", { unit_of_measurement: 5 }), "f", L)).toEqual([
      "12",
      "5",
    ]);
    expect(numberStat(ent("sensor.a", "12 km"), "f", L)).toEqual(["f", ""]);
  });

  it("says where the car is", () => {
    const states = {
      "zone.home": ent("zone.home", "0", { friendly_name: "House" }),
      "zone.work": ent("zone.work", "0", { friendly_name: "Office" }),
    };
    expect(zoneName(ent("device_tracker.c", "home"), states, "f")).toBe("House");
    expect(zoneName(ent("device_tracker.c", "home"), {}, "f")).toBe("Home");
    expect(zoneName(ent("device_tracker.c", "not_home"), states, "f")).toBe("Away");
    expect(zoneName(ent("device_tracker.c", "work"), states, "f")).toBe("Office");
    expect(zoneName(ent("device_tracker.c", "gym"), states, "Gym")).toBe("Gym");
    expect(zoneName(ent("device_tracker.c", "unknown"), states, "f")).toBe("–");
    expect(zoneName(undefined, states, "f")).toBe("–");
  });
});

describe("doors", () => {
  it("knows which sensor is which part", () => {
    const p = carParts(
      { bonnet: "binary_sensor.b", door_front_left: "binary_sensor.d" },
      has("binary_sensor.b", "binary_sensor.d"),
    );
    expect(p.bonnet).toBe("binary_sensor.b");
    expect(p.door_front_left).toBe("binary_sensor.d");
    expect(p.window_rear_right).toBeNull();
    expect(Object.keys(PART_WORDS)).toContain("window_rear_right");
    expect(partWord("door_front_left")).toBe("front left door");
    expect(partWord("spoiler")).toBe("spoiler");
  });

  it("says whether the car is locked and what is open", () => {
    expect(doorsSay(false, [])).toBe("Locked · all closed");
    expect(doorsSay(true, ["boot", "bonnet"])).toBe("Unlocked · boot, bonnet open");
    expect(doorsSay(null, ["boot"])).toBe("Boot open");
    expect(doorsSay(null, [])).toBe("All closed");
  });

  it("asks for a new status picture each time the car reports", () => {
    expect(statusPicture(ent("image.s", "t1", { entity_picture: "/api/x?token=1" }))).toBe(
      "/api/x?token=1&s=t1",
    );
    expect(statusPicture(ent("image.s", "a b", { entity_picture: "/api/x" }))).toBe(
      "/api/x?s=a%20b",
    );
    expect(statusPicture(ent("image.s", "t1"))).toBeNull();
    expect(statusPicture(undefined)).toBeNull();
  });
});

describe("what the pane says", () => {
  const n = { charging: false, plug: false, pw: NaN, left: NaN, bat: NaN, range: NaN };

  it("says the charge in one line", () => {
    expect(sumLine({ ...n, bat: 80, range: 312.4 }, L)).toBe("80 % · 312 km");
    expect(sumLine(n, L)).toBe("– · –");
  });

  it("says what the car is doing with its charge", () => {
    const now = new Date(2026, 0, 1, 10, 0).getTime();
    expect(
      sayLine({ ...n, charging: true, plug: true, pw: 7.4, left: 90 }, 80, null, now, L),
    ).toMatch(/^Charging at 7\.4 kW, 80 % at 11:30/);
    expect(
      sayLine({ ...n, charging: true, plug: true, pw: 7.4, left: 90 }, null, null, now, L),
    ).toMatch(/full at/);
    expect(sayLine({ ...n, charging: true, plug: true, pw: 7.4, left: 0 }, 80, null, now, L)).toBe(
      "Charging at 7.4 kW",
    );
    expect(sayLine({ ...n, plug: true }, 80, true, now, L)).toBe(
      "Plugged in, not charging - the cable is not locked",
    );
    expect(sayLine({ ...n, plug: true }, 80, false, now, L)).toBe("Plugged in, not charging");
    expect(sayLine(n, 80, null, now, L)).toBe("Not plugged in");
  });

  it("says how each tab's part is", () => {
    const x: TabLookInput = {
      n,
      cableUnlocked: null,
      climate: undefined,
      unlocked: null,
      openCount: 0,
      home: false,
      carSub: "Away",
    };
    expect(tabLook("charging", { ...x, n: { ...n, charging: true, pw: 11 } }, L)).toEqual({
      icon: "car_charging",
      sub: "11.0 kW",
      cls: "c7go",
    });
    expect(tabLook("charging", { ...x, n: { ...n, plug: true }, cableUnlocked: true }, L)).toEqual({
      icon: "car_plugged_in",
      sub: "Plugged in",
      cls: "c3alert",
    });
    expect(tabLook("charging", x, L)).toEqual({ icon: "car_unplugged", sub: "Unplugged", cls: "" });
    expect(tabLook("climate", x, L)).toEqual({ icon: "car_climate_off", sub: "–", cls: "" });
    expect(
      tabLook("climate", { ...x, climate: ent("climate.c", "heat_cool", { temperature: 21 }) }, L),
    ).toEqual({ icon: "car_climate", sub: "21.0°", cls: "c3on" });
    expect(tabLook("climate", { ...x, climate: ent("climate.c", "off") }, L)).toEqual({
      icon: "car_climate_off",
      sub: "Off",
      cls: "",
    });
    expect(tabLook("doors", { ...x, unlocked: true }, L)).toEqual({
      icon: "car_unlocked",
      sub: "Unlocked",
      cls: "c3alert",
    });
    expect(tabLook("doors", { ...x, unlocked: false, openCount: 2 }, L)).toEqual({
      icon: "car_locked",
      sub: "Open",
      cls: "c3alert",
    });
    expect(tabLook("doors", x, L).sub).toBe("Closed");
    expect(tabLook("doors", { ...x, unlocked: false }, L)).toEqual({
      icon: "car_locked",
      sub: "Locked",
      cls: "",
    });
    expect(tabLook("car", { ...x, home: true }, L)).toEqual({
      icon: "car_home",
      sub: "Away",
      cls: "",
    });
    expect(tabLook("car", x, L).icon).toBe("car_away");
  });

  it("knows whether a climate is on", () => {
    expect(climateOn(undefined)).toBe(false);
    expect(climateOn(ent("climate.c", "unknown"))).toBe(false);
    expect(climateOn(ent("climate.c", "heat"))).toBe(true);
  });
});

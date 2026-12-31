import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntity } from "../../src/core/hass.ts";
import type { Ev } from "../../src/config/card.ts";
import { readWindow, readWindows } from "../../src/config/windows.ts";
import {
  capacity,
  carAt,
  carNow,
  carOf,
  chargerKind,
  chargerLight,
  chargerNow,
  chargingWindow,
  duration,
  evIn,
  groups,
  kwhOf,
  kwhWrite,
  minutesLeft,
  minutesOf,
  minutesWrite,
  numOf,
  plan,
  planCar,
  readyTarget,
  scalar,
  shown,
  stateOf,
  unlocked,
  valueText,
} from "../../src/model/ev.ts";
import type { ChargerNow, States } from "../../src/model/ev.ts";

function ent(id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  return { entity_id: id, state, attributes, last_changed: "", last_updated: "" };
}

function states(...list: HassEntity[]): States {
  return Object.fromEntries(list.map((e) => [e.entity_id, e]));
}

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();

function ev(over: Partial<Ev> = {}): Ev {
  return { charger: {}, cars: [], prices: null, title: null, picture: undefined, ...over };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("text of values", () => {
  it("reads strings, numbers and booleans, and nothing else", () => {
    expect(scalar("a")).toBe("a");
    expect(scalar(2)).toBe("2");
    expect(scalar(true)).toBe("true");
    expect(scalar({})).toBe("");
  });

  it("falls back when a value is not set", () => {
    expect(shown("kr")).toBe("kr");
    expect(shown("", "x")).toBe("x");
    expect(shown(undefined)).toBe("");
  });
});

describe("states", () => {
  const st = states(ent("sensor.n", "4.5"), ent("sensor.word", "high"));

  it("finds an entity only by an id that is set", () => {
    expect(stateOf(st, "sensor.n")?.state).toBe("4.5");
    expect(stateOf(st, "")).toBeUndefined();
    expect(stateOf(st, 3)).toBeUndefined();
  });

  it("reads a number, NaN when the state is none", () => {
    expect(numOf(st, "sensor.n")).toBe(4.5);
    expect(numOf(st, "sensor.word")).toBeNaN();
    expect(numOf(st, "sensor.none")).toBeNaN();
  });
});

describe("the charger's words", () => {
  it("matches a list from the YAML, ignoring case, spaces, dashes and underscores", () => {
    expect(evIn(["Waiting For_Car"], "waiting-for car", /x/)).toBe(true);
    expect(evIn("ready", "charging", /charging/)).toBe(false);
    expect(evIn([3], "3", /x/)).toBe(true);
  });

  it("matches a default word without a list", () => {
    expect(evIn(undefined, "Charging", /charging/)).toBe(true);
    expect(evIn(null, "idle", /charging/)).toBe(false);
  });

  it("tells which state a status is", () => {
    expect(chargerKind({}, "error_x")).toBe("error");
    expect(chargerKind({}, "charging")).toBe("charging");
    expect(chargerKind({}, "wait_car")).toBe("wait");
    expect(chargerKind({}, "complete")).toBe("done");
    expect(chargerKind({}, "idle")).toBe("idle");
    expect(chargerKind({}, "sleeping")).toBe("");
    expect(chargerKind({ states: { done: ["finished"] } }, "finished")).toBe("done");
  });
});

describe("times and amounts", () => {
  it("counts the minutes left to a moment or in a unit", () => {
    expect(minutesLeft(undefined, NOW)).toBeNaN();
    expect(minutesLeft(ent("sensor.t", "unknown"), NOW)).toBeNaN();
    expect(minutesLeft(ent("sensor.t", "unavailable"), NOW)).toBeNaN();
    const in30 = new Date(NOW + 30 * 60e3).toISOString();
    expect(minutesLeft(ent("sensor.t", in30), NOW)).toBe(30);
    expect(minutesLeft(ent("sensor.t", "2020-01-01T00:00:00Z"), NOW)).toBe(0);
    expect(minutesLeft(ent("sensor.t", "soon", { device_class: "timestamp" }), NOW)).toBeNaN();
    expect(minutesLeft(ent("sensor.t", "120", { unit_of_measurement: "s" }), NOW)).toBe(2);
    expect(minutesLeft(ent("sensor.t", "2", { unit_of_measurement: "h" }), NOW)).toBe(120);
    expect(minutesLeft(ent("sensor.t", "7"), NOW)).toBe(7);
    expect(minutesLeft(ent("sensor.t", "x"), NOW)).toBeNaN();
  });

  it("reads a time of day as minutes after midnight", () => {
    expect(minutesOf(undefined)).toBeNaN();
    expect(minutesOf(ent("time.t", "07:30:00"))).toBe(450);
    expect(minutesOf(ent("number.t", "3600", { unit_of_measurement: "s" }))).toBe(60);
    expect(minutesOf(ent("number.t", "2", { unit_of_measurement: "H" }))).toBe(120);
    expect(minutesOf(ent("number.t", "90"))).toBe(90);
    expect(minutesOf(ent("number.t", "x"))).toBeNaN();
  });

  it("writes a time of day as the entity keeps it", () => {
    expect(minutesWrite("time.t", 450, undefined)).toEqual([
      "time",
      "set_value",
      { entity_id: "time.t", time: "07:30:00" },
    ]);
    expect(minutesWrite("input_datetime.t", 65, undefined)).toEqual([
      "input_datetime",
      "set_datetime",
      { entity_id: "input_datetime.t", time: "01:05:00" },
    ]);
    const n = (u: string): HassEntity => ent("number.t", "0", { unit_of_measurement: u });
    expect(minutesWrite("number.t", 60, n("s"))[2]).toEqual({ entity_id: "number.t", value: 3600 });
    expect(minutesWrite("number.t", 60, n("h"))[2]).toEqual({ entity_id: "number.t", value: 1 });
    expect(minutesWrite("number.t", 60, undefined)[2]).toEqual({
      entity_id: "number.t",
      value: 60,
    });
  });

  it("reads and writes energy in Wh or kWh", () => {
    const st = states(
      ent("number.wh", "5000"),
      ent("number.kwh", "5", { unit_of_measurement: "kWh" }),
      ent("number.x", "x"),
    );
    expect(kwhOf(st, "number.wh")).toBe(5);
    expect(kwhOf(st, "number.kwh")).toBe(5);
    expect(kwhOf(st, "number.x")).toBeNaN();
    expect(kwhWrite("number.kwh", 5.27, st["number.kwh"])[2]).toEqual({
      entity_id: "number.kwh",
      value: 5.3,
    });
    expect(kwhWrite("number.wh", 5.274, st["number.wh"])).toEqual([
      "number",
      "set_value",
      { entity_id: "number.wh", value: 5270 },
    ]);
  });

  it("says a duration as people say it", () => {
    expect(duration(0)).toBe("");
    expect(duration(NaN)).toBe("");
    expect(duration(45)).toBe("45 min");
    expect(duration(125)).toBe("2 h 5 min");
  });
});

describe("what a car and the charger are doing", () => {
  const car = {
    name: "Blue",
    charging_state: "sensor.cs",
    charging_power: "sensor.pw",
    plugged: "binary_sensor.plug",
    remaining: "sensor.left",
    battery: "sensor.bat",
    range: "sensor.range",
    target: "number.lim",
  };

  it("reads a car charging by its state, by its power, or plugged in", () => {
    const st = states(
      ent("sensor.cs", "Charging"),
      ent("sensor.pw", "0"),
      ent("sensor.left", "30"),
      ent("sensor.bat", "55"),
      ent("sensor.range", "300"),
      ent("number.lim", "80"),
    );
    expect(carNow(st, car, NOW)).toEqual({
      charging: true,
      plug: true,
      pw: 0,
      left: 30,
      bat: 55,
      range: 300,
      target: 80,
      cs: "Charging",
    });
    const byPower = carNow(states(ent("sensor.pw", "7.2")), car, NOW);
    expect(byPower.charging).toBe(true);
    expect(byPower.cs).toBe("");
    const plugged = carNow(states(ent("binary_sensor.plug", "on")), { ...car, states: {} }, NOW);
    expect(plugged).toMatchObject({ charging: false, plug: true });
  });

  it("reads the charger's power in the unit its sensor gives, W or kW", () => {
    const g = { power: "sensor.w", status: "sensor.st" };
    const kw = states(ent("sensor.w", "7.4", { unit_of_measurement: "kW" }));
    expect(chargerNow(kw, g)).toMatchObject({ w: 7400, charging: true });
    const w = states(ent("sensor.w", "7400", { unit_of_measurement: "W" }));
    expect(chargerNow(w, g).w).toBe(7400);
    expect(
      chargerNow(states(ent("sensor.w", "0.02", { unit_of_measurement: "kW" })), g).charging,
    ).toBe(false);
  });

  it("reads the charger charging by its state or its power, and connected", () => {
    const g = { power: "sensor.w", status: "sensor.st", connected: "binary_sensor.c" };
    expect(chargerNow(states(ent("sensor.st", "charging")), g)).toMatchObject({
      k: "charging",
      charging: true,
      connected: true,
    });
    expect(chargerNow(states(ent("sensor.w", "1000")), g)).toMatchObject({
      st: "",
      charging: true,
      connected: false,
    });
    expect(chargerNow(states(ent("binary_sensor.c", "on")), g).connected).toBe(true);
    expect(chargerNow(states(ent("sensor.st", "wait")), g).connected).toBe(true);
    expect(chargerNow(states(ent("sensor.st", "complete")), g).connected).toBe(true);
  });
});

describe("which car", () => {
  const cars = [{ name: "A" }, { name: "B" }];

  it("finds a car by number or name, else the first", () => {
    expect(carAt(cars, 1)).toBe(cars[1]);
    expect(carAt(cars, "B")).toBe(cars[1]);
    expect(carAt(cars, "Z")).toBe(cars[0]);
  });

  it("finds a window's car by number, digits or name", () => {
    expect(carOf(cars, 1)).toEqual([cars[1], 1]);
    expect(carOf(cars, "0")).toEqual([cars[0], 0]);
    expect(carOf(cars, "B")).toEqual([cars[1], 1]);
    expect(carOf(cars, "Z")).toEqual([undefined, -1]);
  });

  it("plans for the car chosen, else the one plugged in, else the emptiest", () => {
    const two = [
      { battery: "sensor.a", plugged: "binary_sensor.a" },
      { battery: "sensor.b", plugged: "binary_sensor.b" },
      { battery: "sensor.c" },
    ];
    expect(planCar({}, [], undefined, NOW)).toBe(-1);
    expect(planCar({}, two, 1, NOW)).toBe(1);
    expect(planCar({}, two, 7, NOW)).toBe(0);
    expect(planCar({}, two, 0.5, NOW)).toBe(0);
    expect(planCar(states(ent("binary_sensor.b", "on")), two, undefined, NOW)).toBe(1);
    const bats = states(ent("sensor.a", "60"), ent("sensor.b", "30"), ent("sensor.c", "45"));
    expect(planCar(bats, two, undefined, NOW)).toBe(1);
    expect(planCar(states(ent("sensor.c", "45")), two, undefined, NOW)).toBe(2);
  });
});

describe("the battery and the target", () => {
  const n = carNow({}, {}, NOW);

  it("takes the capacity as given, from an entity, or from the energy held", () => {
    const st = states(ent("sensor.cap", "77"), ent("sensor.kwh", "30"));
    expect(capacity(st, { capacity: 60 }, n)).toBe(60);
    expect(capacity(st, { capacity: "sensor.cap" }, n)).toBe(77);
    expect(capacity(st, { battery_kwh: "sensor.kwh" }, { ...n, bat: 50 })).toBe(60);
    expect(capacity(st, { battery_kwh: "sensor.kwh" }, n)).toBeNaN();
    expect(capacity(st, {}, { ...n, bat: 50 })).toBeNaN();
  });

  it("aims Ready by at the override, the daily %, or the car's limit, never above it", () => {
    const st = states(ent("number.ov", "90"), ent("number.rp", "70"), ent("number.zero", "0"));
    const lim = { ...n, target: 80 };
    expect(readyTarget(st, { ready_override: "number.ov" }, lim)).toBe(80);
    expect(
      readyTarget(st, { ready_override: "number.zero", ready_percent: "number.rp" }, lim),
    ).toBe(70);
    expect(readyTarget(st, { ready_percent: "number.ov" }, n)).toBe(90);
    expect(readyTarget(st, {}, lim)).toBe(80);
    expect(readyTarget(st, {}, n)).toBeNaN();
  });
});

describe("the plan", () => {
  const car = { name: "A", battery: "sensor.bat", target: "number.lim", capacity: 60 };
  const base = [ent("sensor.bat", "50"), ent("number.lim", "80")];

  it("needs no plan without a car", () => {
    expect(plan({}, null, undefined, undefined, NOW)).toBeNull();
    expect(plan({}, ev({ charger: null }), undefined, undefined, NOW)).toBeNull();
  });

  it("charges to the car's limit outside Ready by, at the charger's power", () => {
    const p = plan(states(...base), ev({ cars: [car] }), undefined, undefined, NOW);
    expect(p).toMatchObject({ to: 80, need: 18, gross: 18, kw: 11, deadline: null, room: 0 });
    expect(p?.hours).toBeCloseTo(18 / 11);
  });

  it("charges to a target given, never above the limit", () => {
    const st = states(...base);
    expect(plan(st, ev({ cars: [car] }), undefined, 70, NOW)?.to).toBe(70);
    expect(plan(st, ev({ cars: [car] }), undefined, 95, NOW)?.to).toBe(80);
    const noLim = { ...car, target: undefined };
    expect(plan(st, ev({ cars: [noLim] }), undefined, 95, NOW)?.to).toBe(95);
  });

  it("charges to Ready by's target by its time, tomorrow when it has passed", () => {
    const g = {
      mode: "select.mode",
      modes: { ready: 9 },
      ready_time: "time.ready",
      ready_percent: "number.rp",
      current: "number.amp",
    };
    const st = states(
      ...base,
      ent("select.mode", "9"),
      ent("time.ready", "07:00:00"),
      ent("number.rp", "70"),
      ent("number.amp", "16"),
    );
    const p = plan(st, ev({ charger: g, cars: [car] }), undefined, undefined, NOW);
    expect(p).toMatchObject({ to: 70, need: 12, room: 6, mode: "9" });
    expect(p?.kw).toBeCloseTo(11);
    expect(p?.deadline).toBe(new Date(2026, 5, 11, 7, 0, 0).getTime());
    const later = states(...base, ent("select.mode", "9"), ent("time.ready", "18:00:00"));
    const q = plan(later, ev({ charger: g, cars: [car] }), undefined, undefined, NOW);
    expect(q?.deadline).toBe(new Date(2026, 5, 10, 18, 0, 0).getTime());
  });

  it("reads Ready by as option 5 unless the YAML says otherwise", () => {
    const st = states(...base, ent("select.mode", "5"));
    const p = plan(
      st,
      ev({ charger: { mode: "select.mode" }, cars: [car] }),
      undefined,
      undefined,
      NOW,
    );
    expect(p?.deadline).toBeNull();
    expect(p?.to).toBe(80);
    const nulled = { mode: "select.mode", modes: { ready: null } };
    expect(plan(st, ev({ charger: nulled, cars: [car] }), undefined, undefined, NOW)?.mode).toBe(
      "5",
    );
  });

  it("takes what the car misses from the car when it charges to its limit", () => {
    const st = states(...base, ent("sensor.miss", "20"));
    const p = plan(
      st,
      ev({ cars: [{ ...car, missing_kwh: "sensor.miss", max_kw: 7 }] }),
      undefined,
      undefined,
      NOW,
    );
    expect(p).toMatchObject({ need: 20, kw: 7 });
  });

  it("does not know the need without the battery's size", () => {
    const p = plan(
      states(...base),
      ev({ cars: [{ battery: "sensor.bat" }] }),
      undefined,
      undefined,
      NOW,
    );
    expect(p?.need).toBeNaN();
    expect(p?.hours).toBeNaN();
  });

  it("works the power out from the current, phases and voltage", () => {
    const g = { current: "number.amp", phases: 1, voltage: 200, max_kw: 22 };
    const st = states(...base, ent("number.amp", "10"));
    expect(
      plan(st, ev({ charger: g, cars: [{ ...car, max_kw: 22 }] }), undefined, undefined, NOW)?.kw,
    ).toBe(2);
    expect(
      plan(states(...base), ev({ charger: { max_kw: 4 }, cars: [car] }), undefined, undefined, NOW)
        ?.kw,
    ).toBe(4);
  });
});

describe("the charger's light", () => {
  const n = (over: Partial<ChargerNow>): ChargerNow => ({
    g: { error: "sensor.err", session_energy: "sensor.e" },
    w: NaN,
    st: "idle",
    k: "idle",
    charging: false,
    connected: false,
    ...over,
  });
  const fmt = (id: string | null): string => `<${String(id)}>`;

  it("is off while the charger cannot be read", () => {
    expect(chargerLight(n({ st: "" }), {}, fmt).k).toBe("off");
    expect(chargerLight(n({ st: "Unavailable" }), {}, fmt).text).toBe("Unavailable");
    expect(chargerLight(n({ st: "unknown" }), {}, fmt).k).toBe("off");
  });

  it("shows an error, with the charger's own words when it gives them", () => {
    expect(chargerLight(n({ k: "error" }), {}, fmt)).toMatchObject({ k: "err", sub: "" });
    const st = states(ent("sensor.err", "overheat"));
    expect(chargerLight(n({}), st, fmt)).toMatchObject({ k: "err", sub: "<sensor.err>" });
    for (const word of ["none", "-none-", "unavailable", "unknown"])
      expect(chargerLight(n({}), states(ent("sensor.err", word)), fmt).k).toBe("idle");
  });

  it("shows charging with its power, waiting, done and idle", () => {
    expect(chargerLight(n({ charging: true, w: 7400 }), {}, fmt).sub).toBe("7.4 kW");
    expect(chargerLight(n({ charging: true }), {}, fmt).sub).toBe("");
    for (const st of ["wait", "Waiting", "waiting_for_car", "Wait for car"])
      expect(chargerLight(n({ k: "wait", st }), {}, fmt).text).toBe("Waiting for car");
    expect(chargerLight(n({ k: "done" }), {}, fmt)).toMatchObject({
      text: "Done",
      sub: "<sensor.e>",
    });
    expect(chargerLight(n({}), {}, fmt).text).toBe("Idle");
    expect(chargerLight(n({ k: "", st: "eco_mode" }), {}, fmt).text).toBe("Eco mode");
  });

  it("says what the charger waits for when that is not the car", () => {
    const light = chargerLight(n({ k: "wait", st: "waiting_for_cheaper_power" }), {}, fmt);
    expect(light).toMatchObject({ k: "wait", text: "Waiting for cheaper power" });
  });
});

describe("values as a person reads them", () => {
  const ctx = (list: HassEntity[], over: { formats?: boolean } = {}) => ({
    states: states(...list),
    lang: "en",
    formats: over.formats ?? false,
    fmt: (id: string) => (id === "sensor.f" ? "" : `fmt:${id}`),
    now: NOW,
  });

  it("tells whether a lock is open", () => {
    const st = states(
      ent("lock.d", "locked"),
      ent("binary_sensor.l", "on"),
      ent("lock.u", "unknown"),
    );
    expect(unlocked(st, "lock.d")).toBe(false);
    expect(unlocked(st, "binary_sensor.l")).toBe(true);
    expect(unlocked(st, "lock.u")).toBeNull();
    expect(unlocked(st, "lock.none")).toBeNull();
  });

  it("says states that are not known", () => {
    const x = ctx([
      ent("s.a", "unavailable"),
      ent("s.b", "unknown"),
      ent("s.c", ""),
      ent("s.d", "null"),
      ent("s.e", "-none-"),
    ]);
    expect(valueText("s.none", undefined, x)).toBeNull();
    expect(valueText("s.a", undefined, x)).toBe("Unavailable");
    expect(valueText("s.b", undefined, x)).toBe("–");
    expect(valueText("s.c", undefined, x)).toBe("–");
    expect(valueText("s.d", undefined, x)).toBe("–");
    expect(valueText("s.e", undefined, x)).toBe("None");
  });

  it("says each kind of value", () => {
    const x = ctx([
      ent("lock.l", "unlocked"),
      ent("binary_sensor.on", "on"),
      ent("binary_sensor.off", "off"),
      ent("sensor.time", "2026-06-10T08:05:00"),
      ent("sensor.word", "soon"),
      ent("sensor.min", "65"),
      ent("sensor.zero", "0"),
      ent("sensor.n", "450"),
      ent("sensor.k", "1500"),
      ent("sensor.kilo", "1.5", { unit_of_measurement: "kW" }),
      ent("sensor.h", "50"),
      ent("sensor.h2", "5"),
    ]);
    expect(valueText("lock.l", "lock", x)).toBe("Unlocked");
    expect(valueText("binary_sensor.off", "lock", x)).toBe("Locked");
    expect(valueText("binary_sensor.on", "cable", x)).toBe("Unlocked, can be unplugged");
    expect(valueText("binary_sensor.off", "cable", x)).toBe("Locked in the car");
    for (const [kind, on, off] of [
      ["open", "Open", "Closed"],
      ["onoff", "On", "Off"],
      ["yes", "Yes", "No"],
      ["plug", "Connected", "Not connected"],
      ["online", "Online", "Offline"],
    ]) {
      expect(valueText("binary_sensor.on", kind, x)).toBe(on);
      expect(valueText("binary_sensor.off", kind, x)).toBe(off);
    }
    expect(valueText("sensor.time", "time", x)).toMatch(/Jun/);
    expect(valueText("sensor.word", "time", x)).toBe("soon");
    expect(valueText("sensor.min", "min", x)).toBe("1 h 5 min");
    expect(valueText("sensor.zero", "min", x)).toBe("0 min");
    expect(valueText("sensor.word", "min", x)).toBe("soon");
    expect(valueText("sensor.n", "clock", x)).toBe("07:30");
    expect(valueText("sensor.word", "clock", x)).toBe("soon");
    expect(valueText("sensor.k", "kwh", x)).toBe("1.5 kWh");
    expect(valueText("sensor.word", "kwh", x)).toBe("soon");
    expect(valueText("sensor.n", "days", x)).toBe("in 450 days");
    expect(valueText("sensor.word", "days", x)).toBe("soon");
    expect(valueText("sensor.h", "uptime", x)).toBe("2 days 2 h");
    expect(valueText("sensor.h2", "uptime", x)).toBe("5 h");
    expect(valueText("sensor.word", "uptime", x)).toBe("soon");
    expect(valueText("sensor.k", "kw", x)).toBe("1.50 kW");
    expect(valueText("sensor.word", "kw", x)).toBe("soon");
    expect(valueText("sensor.kilo", "kw", x)).toBe("1.50 kW");
    expect(valueText("sensor.h", "pct", x)).toBe("50 %");
    expect(valueText("sensor.word", "pct", x)).toBe("soon");
  });

  it("maps a state by a map from the YAML", () => {
    const x = ctx([ent("sensor.m", "a"), ent("sensor.n", "b"), ent("sensor.o", "c")]);
    const map = { a: "Alpha", b: null, c: 3 };
    expect(valueText("sensor.m", map, x)).toBe("Alpha");
    expect(valueText("sensor.n", map, x)).toBe("b");
    expect(valueText("sensor.o", map, x)).toBe("3");
  });

  it("says trackers, climates, numbers and words", () => {
    const x = ctx([
      ent("device_tracker.h", "home"),
      ent("device_tracker.a", "not_home"),
      ent("device_tracker.w", "work"),
      ent("climate.on", "heat", { temperature: 21 }),
      ent("climate.na", "cool"),
      ent("climate.off", "off", { temperature: 21 }),
      ent("sensor.num", "3.14159", { unit_of_measurement: "A" }),
      ent("sensor.plain", "12"),
      ent("sensor.f", "waiting_for_car"),
      ent("sensor.g", "Done"),
    ]);
    expect(valueText("device_tracker.h", undefined, x)).toBe("Home");
    expect(valueText("device_tracker.a", undefined, x)).toBe("Away");
    expect(valueText("device_tracker.w", undefined, x)).toBe("work");
    expect(valueText("climate.on", undefined, x)).toBe("Heat · 21 °");
    expect(valueText("climate.na", undefined, x)).toBe("Cool");
    expect(valueText("climate.off", undefined, x)).toBe("Off");
    expect(valueText("sensor.num", undefined, x)).toBe("3.14 A");
    expect(valueText("sensor.plain", undefined, x)).toBe("fmt:sensor.plain");
    expect(valueText("sensor.f", undefined, x)).toBe("Waiting for car");
    expect(valueText("sensor.g", undefined, x)).toBe("fmt:sensor.g");
    const formats = ctx([ent("sensor.num", "3.14159", { unit_of_measurement: "A" })], {
      formats: true,
    });
    expect(valueText("sensor.num", undefined, formats)).toBe("fmt:sensor.num");
  });
});

describe("the groups of More about", () => {
  it("reads rows and tables, and warns of anything else", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(groups(undefined)).toEqual([]);
    const out = groups([
      {
        title: "Power",
        rows: [
          "sensor.a",
          { entity: "sensor.b", label: "B", map: { on: "Yes" } },
          { entity: "sensor.c", kind: "kwh" },
        ],
      },
      {
        title: "Phases",
        phases: { cols: ["L1"], rows: [{ label: "A", entities: ["sensor.l1"], kind: "pct" }, {}] },
      },
      { rows: [] },
      "nonsense",
    ]);
    expect(out).toEqual([
      [
        "Power",
        [
          ["sensor.a", null, undefined],
          ["sensor.b", "B", { on: "Yes" }],
          ["sensor.c", undefined, "kwh"],
        ],
      ],
      [
        "Phases",
        {
          phases: {
            cols: ["L1"],
            rows: [
              ["A", ["sensor.l1"], "pct"],
              ["", [], undefined],
            ],
          },
        },
      ],
      ["", []],
    ]);
    expect(warn).toHaveBeenCalledOnce();
    expect(groups({ title: "One", rows: ["sensor.a"] })).toHaveLength(1);
  });
});

describe("the charging window", () => {
  it("is the charger's tab and one for each car, without a window of its own", () => {
    const w = chargingWindow(
      ev({
        charger: { name: "Garage" },
        cars: [{ name: "A" }, {}],
        prices: { entity: "sensor.p" },
        title: "EV",
        picture: "/p.png",
      }),
      {},
    );
    expect(w).toEqual(
      readWindow({
        title: "EV",
        picture: "/p.png",
        tabs: [
          {
            key: "charger",
            title: "Garage",
            badge: "charger",
            hero: { type: "charger" },
            blocks: [
              { type: "charger_session" },
              { type: "prices" },
              { type: "charge_mode" },
              { type: "charging_cost" },
              { type: "charger_settings" },
              { type: "charger_more" },
            ],
          },
          { key: "0", car: 0, title: "A", badge: "car", blocks: [{ type: "car", car: 0 }] },
          { key: "1", car: 1, title: "Car", badge: "car", blocks: [{ type: "car", car: 1 }] },
        ],
      }),
    );
    const bare = chargingWindow(ev({ charger: {}, window: "missing" }), {});
    expect(bare.title).toBe("Charging");
    expect(JSON.stringify(bare.tabs)).not.toContain('"prices"');
    expect(JSON.stringify(bare.tabs)).toContain('"title":"Charger"');
    expect(chargingWindow(ev({ charger: null }), {}).tabs).toEqual([]);
  });

  it("is the window ev.window names, its cars' tabs known by number", () => {
    const named = {
      title: "Mine",
      tabs: ["x", { car: null }, { car: 1, key: "k" }, { car: "1" }, { car: "B" }, { title: "t" }],
    };
    const cars = [{ name: "A" }, { name: "B" }];
    const w = chargingWindow(
      ev({ cars, window: "ev" }),
      readWindows({ ev: named }, { window: "ev", cars }),
    );
    expect(w.title).toBe("Mine");
    expect(w.tabs.map((t) => t.key)).toEqual(["0", "k", "1", "1", "4"]);
    expect(readWindow(named).tabs.map((t) => t.key)).toEqual(["0", "k", "1", "B", "4"]);
    expect(chargingWindow(ev({ window: "ev" }), readWindows({ ev: { title: "No tabs" } }))).toEqual(
      readWindow({ title: "No tabs" }),
    );
  });
});

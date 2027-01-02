import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { hold, open, press, type Opened } from "../fixtures/windows.ts";
import { entity, type StateSpec } from "../fixtures/hass.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** The canvas the card measures text with; it keeps the first one it was given. */
const canvas2d = { font: "", measureText: vi.fn() };

/** A window with this hero. */
const hero = (
  x: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
  type = "tank",
): Promise<Opened> => open({ w: { hero: { type, ...x } } }, states);

/** Every button a selector finds in a window. */
const buttons = (w: Opened, sel: string): HTMLButtonElement[] =>
  w.all(sel).filter((e): e is HTMLButtonElement => e instanceof HTMLButtonElement);

/** Taps a button even when it is disabled, as a script or a stale click would. */
const tap = (e: Element | undefined): void => {
  if (e instanceof HTMLButtonElement) e.disabled = false;
  e?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

const spyMore = (w: Opened): MockInstance<(entityId: string | null | undefined) => void> =>
  vi.spyOn(w.card, "_moreInfo").mockImplementation(() => undefined);

describe("the tank hero", () => {
  it("shows the fill level, its label and the from and to values, and a tap opens the entity", async () => {
    const w = await hero(
      {
        entity: "sensor.salt",
        label: "Salt",
        detail: "sensor.d",
        detail_label: "Left",
        from: "sensor.a",
        to: "sensor.b",
        from_to_label: "Range",
      },
      { "sensor.salt": "70", "sensor.d": "3", "sensor.a": "1", "sensor.b": "2" },
    );
    const more = spyMore(w);
    const tk = w.q(".bwtank");
    expect(tk.style.getPropertyValue("--s")).toBe("0.7");
    expect(tk.classList.contains("full")).toBe(true);
    expect(tk.classList.contains("low")).toBe(false);
    expect(tk.querySelector("span")?.textContent).toBe("70%");
    expect(w.q(".bwsalt b").textContent).toBe("Salt");
    expect(w.q(".sd").textContent).toContain("Left");
    expect(w.q(".hi").textContent).toContain("1");
    expect(w.q(".ho").textContent).toContain("2");
    tk.click();
    expect(more).toHaveBeenCalledWith("sensor.salt");
  });

  it("marks a low and a critical level, and swaps the label for the low text", async () => {
    const w = await hero(
      { entity: "sensor.salt", label: "Salt", low_text: "Refill", low: 30 },
      { "sensor.salt": "10" },
    );
    const tk = w.q(".bwtank");
    expect(tk.classList.contains("low")).toBe(true);
    expect(tk.classList.contains("crit")).toBe(true);
    expect(w.q(".bwsalt b").textContent).toBe("Refill");
    expect(w.q(".bwsalt b").classList.contains("low")).toBe(true);
  });

  it("shows a dash when the level is unknown, and a tap does nothing without an entity", async () => {
    const w = await hero({});
    const more = spyMore(w);
    expect(w.q(".bwtank span").textContent).toBe("–");
    w.q(".bwtank").click();
    expect(more).not.toHaveBeenCalled();
  });
});

describe("the rooms hero", () => {
  const rooms = [
    { entity: "climate.a", label: "A" },
    { entity: "climate.b" },
    { entity: "climate.c" },
  ];
  const states: Record<string, StateSpec> = {
    "climate.a": ["heat", { current_temperature: 21, temperature: 22, hvac_action: "heating" }],
    "climate.b": ["cool", { current_temperature: 25, hvac_action: "cooling" }],
    "climate.c": "unavailable",
    "sensor.mode": ["Winter", {}],
  };

  it("counts the rooms heating, and shows each room's temperature and action", async () => {
    const w = await hero({ entities: rooms, mode: "sensor.mode" }, states, "rooms");
    expect(w.q(".sehero b").textContent).toBe("Winter");
    expect(w.q(".sehero small").textContent).toBe("1 of 3 rooms heating now");
    const t = w.all(".seroom");
    expect(t.map((e) => e.querySelector("b")?.textContent)).toEqual(["21.0°", "25.0°", "–"]);
    expect(t.map((e) => e.querySelector("em")?.textContent)).toEqual([
      "Heating · 22.0°",
      "Cooling",
      "Idle",
    ]);
    expect(t.map((e) => e.classList.contains("on"))).toEqual([true, true, false]);
    expect(t.map((e) => e.classList.contains("bad"))).toEqual([false, false, true]);
  });

  it("shows cooling when more rooms cool, and standby when it is off", async () => {
    const w = await hero(
      { entities: rooms, off_if: [{ entity: "sensor.mode", state: "Off" }], off_text: "Away" },
      { ...states, "climate.a": ["heat", {}], "sensor.mode": "Off" },
      "rooms",
    );
    expect(w.q(".sehero").className).toBe("sehero cool stby");
    expect(w.q(".sehero b").textContent).toBe("Away");
    expect(w.q(".sehero small").textContent).toBe("1 of 3 rooms cooling now");
    w.set({ "sensor.mode": "On" });
    expect(w.q(".sehero b").textContent).toBe("Cooling");
  });

  it("says nothing of rooms when there are none, and heating when no mode is given", async () => {
    const w = await hero({}, {}, "rooms");
    expect(w.q(".sehero b").textContent).toBe("Heating");
    expect(w.q(".sehero small").textContent).toBe("");
    const more = spyMore(w);
    w.q(".sehero").click();
    expect(more).not.toHaveBeenCalled();
  });

  it("opens Home Assistant's dialog for a room, and the mode's for the header", async () => {
    const w = await hero({ entities: rooms, mode: "sensor.mode" }, states, "rooms");
    const more = spyMore(w);
    w.all(".seroom")[0]?.click();
    expect(more).toHaveBeenCalledWith("climate.a");
    w.q(".sehero").click();
    expect(more).toHaveBeenCalledWith("sensor.mode");
  });

  it("shows a room with no entity as unreachable, and keeps the icon while it does not change", async () => {
    const w = await hero({ entities: [{ label: "Nowhere" }, "climate.a"] }, states, "rooms");
    const t = w.all(".seroom");
    expect(t[0]?.classList.contains("bad")).toBe(true);
    expect(t[0]?.querySelector("small")?.textContent).toBe("Nowhere");
    const icon = w.q(".sehero ha-icon").getAttribute("icon");
    w.set({ "climate.a": ["heat", { hvac_action: "idle" }] });
    expect(w.q(".sehero ha-icon").getAttribute("icon")).toBe(icon);
    const more = spyMore(w);
    t[0]?.click();
    expect(more).toHaveBeenCalledTimes(1);
  });

  it("opens a room's own window when its climate marker has one", async () => {
    const w = await hero({ entities: rooms }, states, "rooms");
    const drill = vi.spyOn(w.card.windows, "drill").mockImplementation(() => undefined);
    const climate = vi.spyOn(w.card.windows, "openClimate").mockResolvedValue(undefined);
    const it = { climate: ["climate.x", "climate.a"] } as never;
    w.card.markers.climates = [{ it }] as never;
    w.all(".seroom")[0]?.click();
    expect(drill).toHaveBeenCalled();
    expect(climate).toHaveBeenCalledWith(it, "1");
  });
});

describe("the presence hero", () => {
  it("says occupied while a sensor sees someone, and which sensors do", async () => {
    const w = await hero(
      {
        sensors: [{ entity: "binary_sensor.a", label: "Hall" }, { entity: "binary_sensor.b" }],
      },
      { "binary_sensor.a": "on", "binary_sensor.b": "off" },
      "presence",
    );
    expect(w.q(".pres").classList.contains("on")).toBe(true);
    expect(w.q(".prs b").textContent).toBe("Occupied");
    expect(w.q(".prs small").textContent).toMatch(/^For /);
    const rows = w.all(".prc");
    expect(rows.map((r) => r.querySelector("span")?.textContent)).toEqual([
      "Hall",
      "binary_sensor.b",
    ]);
    expect(rows.map((r) => r.querySelector("small")?.textContent)).toEqual([
      "Sees someone",
      expect.stringMatching(/^Seen /),
    ]);
  });

  it("says clear when none sees anyone, and offline when none answers", async () => {
    const w = await hero(
      { sensors: [{ entity: "binary_sensor.a" }] },
      { "binary_sensor.a": "off" },
      "presence",
    );
    expect(w.q(".prs b").textContent).toBe("Clear");
    expect(w.q(".prs small").textContent).toMatch(/^Clear for /);
    w.set({ "binary_sensor.a": "unavailable" });
    expect(w.q(".pres").classList.contains("off")).toBe(true);
    expect(w.q(".prs b").textContent).toBe("Offline");
    expect(w.q(".prs small").textContent).toBe("The sensor doesn't answer");
    expect(w.q(".prc small").textContent).toBe("Offline");
    expect(w.q(".prc").classList.contains("off")).toBe(true);
  });

  it("follows an occupancy sensor of its own, and a tap opens the entities", async () => {
    const w = await hero(
      { occupancy: "binary_sensor.occ", sensors: [{ entity: "binary_sensor.a" }], icon: "mdi:x" },
      { "binary_sensor.occ": "on", "binary_sensor.a": "off" },
      "presence",
    );
    const more = spyMore(w);
    expect(w.q(".prs b").textContent).toBe("Occupied");
    w.q(".prs").click();
    expect(more).toHaveBeenCalledWith("binary_sensor.occ");
    w.q(".prc").click();
    expect(more).toHaveBeenCalledWith("binary_sensor.a");
    w.set({ "binary_sensor.occ": "unknown" });
    expect(w.q(".prs b").textContent).toBe("Offline");
  });

  it("does nothing on a tap without any sensor, and shows no time for a sensor without a change", async () => {
    const w = await hero({}, {}, "presence");
    const more = spyMore(w);
    w.q(".prs").click();
    expect(more).not.toHaveBeenCalled();
    expect(w.q(".prs b").textContent).toBe("Offline");
  });

  it("draws again when the next minute is up, unless the window has gone", async () => {
    const real = globalThis.setTimeout;
    const later: [() => void, number][] = [];
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number) => {
      if (ms !== undefined && ms > 1000 && ms <= 60050) later.push([f, ms]);
      return real(f, 0);
    }) as typeof setTimeout);
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-01-01T00:10:00Z"));
    const w = await hero(
      { sensors: [{ entity: "binary_sensor.a" }] },
      { "binary_sensor.a": "off" },
      "presence",
    );
    const n = later.length;
    expect(n).toBeGreaterThan(0);
    expect(w.q(".prs small").textContent).toBe("Clear for 10 min");
    now.mockReturnValue(Date.parse("2026-01-01T00:11:00Z"));
    const pres = w.q(".pres");
    const parent = pres.parentElement;
    pres.remove();
    later[n - 1]?.[0]();
    parent?.append(pres);
    expect(w.q(".prs small").textContent).toBe("Clear for 10 min");
    later[n - 1]?.[0]();
    expect(w.q(".prs small").textContent).toBe("Clear for 11 min");
  });
});

describe("the timer hero", () => {
  const at = (min: number): string => new Date(Date.now() + min * 60000).toISOString();
  const base = {
    state: "sensor.state",
    end: "sensor.end",
    phase: "sensor.phase",
    finishing: "binary_sensor.fin",
    finishing_label: "Wait",
    phases: [
      { name: "Wash", states: ["wash"] },
      { name: "Rinse", states: ["rinse", "spin"] },
      { name: "Dry" },
      {},
    ],
    picture: "mdi:washing-machine",
    buttons: {
      start: "button.start",
      pause: "button.pause",
      stop: "button.stop",
      resume: "button.resume",
    },
  };
  const run = (extra: Record<string, StateSpec> = {}): Record<string, StateSpec> => ({
    "sensor.state": "run",
    "sensor.end": at(90),
    "sensor.phase": "rinse",
    "binary_sensor.fin": "off",
    ...extra,
  });
  const timer = (x: Record<string, unknown>, states: Record<string, StateSpec>): Promise<Opened> =>
    hero({ ...base, ...x }, states, "timer");

  it("shows the time left, the phase and when it is ready while it runs", async () => {
    const w = await timer({}, run());
    expect(w.q(".lnhero").className).toBe("lnhero run");
    expect(w.q(".lt b").textContent).not.toBe("–");
    expect(w.q(".lt small").textContent).toBe("left");
    expect(w.q(".lninfo b").textContent).toBe("Rinse");
    expect(w.q(".lninfo > small").textContent).toMatch(/^Ready at /);
    expect(w.all(".lnph div").map((e) => e.className)).toEqual(["past", "now", ""]);
    expect(w.q(".go b").textContent).toBe("Pause");
    expect(buttons(w, ".stop")[0]?.disabled).toBe(false);
    expect(w.q(".lnhint").textContent).toBe("");
  });

  it("shows paused, and running without a phase, with a dash when the end has passed", async () => {
    const w = await timer(
      { phase: undefined, phases: undefined },
      run({ "sensor.state": "pause", "sensor.end": at(-5) }),
    );
    expect(w.q(".lnhero").className).toBe("lnhero pause");
    expect(w.q(".lt small").textContent).toBe("paused");
    expect(w.q(".lt b").textContent).toBe("–");
    expect(w.q(".lninfo b").textContent).toBe("Paused");
    expect(w.q(".go b").textContent).toBe("Continue");
    w.set({ "sensor.state": "run" });
    expect(w.q(".lninfo b").textContent).toBe("Running");
    expect(w.q(".lnph").childElementCount).toBe(0);
  });

  it("shows a finished run, a wait, an off machine and an unavailable one", async () => {
    const w = await timer({}, run({ "sensor.state": "off", "sensor.end": at(-30) }));
    expect(w.q(".lnhero").className).toBe("lnhero done");
    expect(w.q(".lninfo b").textContent).toBe("Done");
    expect(w.q(".lninfo > small").textContent).toMatch(/^Finished at /);
    expect(w.q(".lt small").textContent).toBe("Done");
    w.set({ "binary_sensor.fin": "on" });
    expect(w.q(".lnhero").className).toBe("lnhero att");
    expect(w.q(".lninfo b").textContent).toBe("Wait");
    w.set({ "sensor.end": at(-60 * 24 * 7) });
    expect(w.q(".lnhero").className).toBe("lnhero att");
    expect(w.q(".lninfo > small").textContent).toBe("");
    w.set({ "sensor.end": at(-30) });
    w.set({ "binary_sensor.fin": "off", "sensor.end": at(-60 * 24) });
    expect(w.q(".lnhero").className).toBe("lnhero");
    expect(w.q(".lninfo b").textContent).toBe("Off");
    expect(w.q(".lninfo > small").textContent).toMatch(/^Last run finished /);
    // off, with a time ahead: nothing has finished then
    w.set({ "sensor.end": at(60 * 24 * 3) });
    expect(w.q(".lninfo b").textContent).toBe("Off");
    expect(w.q(".lninfo > small").textContent).toBe("");
    expect(w.q(".lt ha-icon, .lt svg, .lt")).toBeTruthy();
    w.set({ "sensor.state": "unavailable" });
    expect(w.q(".lninfo b").textContent).toBe("Unavailable");
    expect(w.q(".lninfo > small").textContent).toBe("");
    expect(w.q(".lt small").textContent).toBe("Unavailable");
    expect(buttons(w, ".go")[0]?.disabled).toBe(true);
    w.set({ "sensor.state": null });
    expect(w.q(".lninfo b").textContent).toBe("Unavailable");
  });

  it("draws the picture of an off machine, and an icon when there is none", async () => {
    const w = await timer({}, run({ "sensor.state": "off" }));
    expect(w.q(".lt small").textContent).toBe("Off");
    expect(w.q(".lt ha-icon, .lt .pic, .lt svg, .lt img")).toBeTruthy();
    const v = await timer({ picture: undefined }, run({ "sensor.state": "off" }));
    expect(v.q(".lt ha-icon")).toBeTruthy();
  });

  it("starts, pauses and continues with the buttons, and stops on a hold", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const p = timer({}, run({ "sensor.state": "off" }));
    await vi.runAllTimersAsync();
    const w = await p;
    w.q(".go").click();
    w.set({ "sensor.state": "run" });
    w.q(".go").click();
    w.set({ "sensor.state": "pause" });
    w.q(".go").click();
    expect(w.calls.map((c) => (c.data as { entity_id: string }).entity_id)).toEqual([
      "button.start",
      "button.pause",
      "button.resume",
    ]);
    hold(w.q(".stop"));
    expect(w.calls.at(-1)?.data).toEqual({ entity_id: "button.stop" });
    press(w.q(".stop"));
  });

  it("falls back to start for resume, and does nothing for a button it has not", async () => {
    const w = await timer({ buttons: { start: "button.start" } }, run({ "sensor.state": "pause" }));
    w.q(".go").click();
    expect(w.calls.at(-1)?.data).toEqual({ entity_id: "button.start" });
    const n = w.calls.length;
    w.set({ "sensor.state": "run" });
    w.q(".go").click();
    expect(w.calls.length).toBe(n);
  });

  it("commands a select with its options, named in the YAML", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const p = timer(
      {
        buttons: undefined,
        command: "select.cmd",
        commands: { start: "go", pause: "wait", stop: "end" },
        running: ["run"],
      },
      run({ "sensor.state": "off" }),
    );
    await vi.runAllTimersAsync();
    const w = await p;
    w.q(".go").click();
    w.set({ "sensor.state": "run" });
    w.q(".go").click();
    hold(w.q(".stop"));
    expect(w.calls.map((c) => c.data)).toEqual([
      { entity_id: "select.cmd", option: "go" },
      { entity_id: "select.cmd", option: "wait" },
      { entity_id: "select.cmd", option: "end" },
    ]);
    expect(w.calls[0]?.domain).toBe("select");
  });

  it("disables the buttons and says why while remote control is off", async () => {
    const w = await timer(
      { remote: "binary_sensor.remote" },
      run({ "sensor.state": "off", "binary_sensor.remote": "off" }),
    );
    expect(buttons(w, ".go")[0]?.disabled).toBe(true);
    expect(w.q(".lnhint").textContent).toMatch(/^Remote control is off/);
    const v = await timer(
      { remote: "binary_sensor.remote", remote_off_text: "Nope" },
      run({ "binary_sensor.remote": "off" }),
    );
    expect(v.q(".lnhint").textContent).toBe("Nope");
  });

  it("draws no buttons without a command, and a tap on the door opens the end or the state", async () => {
    const w = await timer({ buttons: undefined }, run());
    const more = spyMore(w);
    expect(w.all(".lnbtns button").length).toBe(0);
    w.q(".lndoor").click();
    expect(more).toHaveBeenCalledWith("sensor.end");
    const v = await timer({ buttons: undefined, end: undefined, state: undefined }, {});
    const more2 = spyMore(v);
    v.q(".lndoor").click();
    expect(more2).not.toHaveBeenCalled();
  });

  it("ends a run after the hours given, and takes no phase named none", async () => {
    const w = await timer(
      { done_hours: 1 },
      run({ "sensor.state": "off", "sensor.end": at(-90), "sensor.phase": "none" }),
    );
    expect(w.q(".lnhero").className).toBe("lnhero");
    const v = await timer({}, run({ "sensor.phase": "none" }));
    expect(v.q(".lninfo b").textContent).toBe("Running");
  });
});

describe("the thermostat hero", () => {
  const climate = (
    extra: Record<string, unknown> = {},
    state = "heat",
  ): Record<string, StateSpec> => ({
    "climate.a": [
      state,
      {
        current_temperature: 21.3,
        temperature: 22,
        hvac_action: "heating",
        target_temp_step: 0.5,
        min_temp: 10,
        max_temp: 30,
        ...extra,
      },
    ],
  });
  const thermo = (x: Record<string, unknown>, states: Record<string, StateSpec>): Promise<Opened> =>
    hero(x, states, "thermostat");
  const text = (w: Opened, sel: string): string | null => w.q(sel).textContent;

  it("shows the set temperature on the dial, with the unit, and that it heats", async () => {
    const w = await thermo({ entity: "climate.a" }, climate());
    expect(text(w, ".ti")).toBe("22");
    expect(text(w, ".tdec")).toMatch(/0$/);
    expect(text(w, ".tun")).toBe("°C");
    expect(text(w, ".tst")).toBe("Heating");
    expect(w.q(".tf").getAttribute("d")).toMatch(/^M/);
    expect(w.q(".tknob").style.display).toBe("");
    expect(w.q(".tcur").style.display).toBe("");
    expect(w.q(".tsub b").textContent).toBe("21.3°");
  });

  it("says idle, off, unavailable and floor-limited as the state is", async () => {
    const w = await thermo(
      { entity: "climate.a", limited: "binary_sensor.limit", floor: "sensor.floor" },
      { ...climate({ hvac_action: "idle" }), "binary_sensor.limit": "off", "sensor.floor": "27" },
    );
    expect(text(w, ".tst")).toBe("Idle");
    expect(w.q(".tsub span:nth-child(2) b").textContent).toBe("27.0°");
    w.set({ "binary_sensor.limit": "on" });
    expect(text(w, ".tst")).toBe("Floor-limited");
    expect(w.q(".tst").classList.contains("att")).toBe(true);
    w.set({ ...climate({}, "off") });
    expect(text(w, ".tst")).toBe("Off");
    w.set({ "climate.a": "unavailable", "sensor.floor": "x" });
    expect(text(w, ".tst")).toBe("Unavailable");
    expect(text(w, ".ti")).toBe("–");
    expect(text(w, ".tun")).toBe("");
    expect(w.q(".tsub span:nth-child(2) b").textContent).toBe("–");
    expect(w.q(".tf").getAttribute("d")).toBe("");
    expect(w.q(".tknob").style.display).toBe("none");
  });

  it("reads heating and floor-limited as the climate's heating does: an attribute, one of the states", async () => {
    const w = await thermo(
      {
        entity: "climate.a",
        heating: { entity: "climate.floor", attribute: "hvac_action", is: "heating" },
        limited: { entity: "sensor.blocking" },
      },
      {
        ...climate({ hvac_action: "idle" }),
        "climate.floor": ["heat", { hvac_action: "heating" }],
        "sensor.blocking": "none",
      },
    );
    expect(text(w, ".tst")).toBe("Heating");
    w.set({ "sensor.blocking": "floor_temp" });
    expect(text(w, ".tst")).toBe("Floor-limited");
    w.set({ "sensor.blocking": "none", "climate.floor": ["heat", { hvac_action: "idle" }] });
    expect(text(w, ".tst")).toBe("Idle");
  });

  it("steps the target by the climate's step and shows it at once", async () => {
    const w = await thermo({ entity: "climate.a" }, climate());
    const [down, up] = w.all(".tstep");
    up?.click();
    expect(w.calls.at(-1)).toEqual({
      domain: "climate",
      service: "set_temperature",
      data: { entity_id: "climate.a", temperature: 22.5 },
    });
    expect(text(w, ".ti")).toBe("22");
    expect(text(w, ".tdec")).toMatch(/5$/);
    down?.click();
    expect((w.calls.at(-1)?.data as { temperature: number }).temperature).toBe(22);
    w.set(climate({ temperature: 22.5 }));
    expect(text(w, ".tdec")).toMatch(/5$/);
    w.set(climate({ temperature: 22.5 }));
  });

  it("lets Home Assistant's value win again after fifteen seconds", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const w = await thermo({ entity: "climate.a" }, climate());
    w.all(".tstep")[1]?.click();
    expect(text(w, ".tdec")).toMatch(/5$/);
    vi.setSystemTime(Date.now() + 16000);
    w.set(climate());
    expect(text(w, ".tdec")).toMatch(/0$/);
  });

  it("steps by a whole degree in Fahrenheit, and keeps within the limits", async () => {
    const w = await thermo(
      { entity: "climate.a" },
      climate({
        temperature_unit: "°F",
        target_temp_step: 1,
        temperature: 72,
        min_temp: 60,
        max_temp: 73,
      }),
    );
    expect(text(w, ".tun")).toBe("°F");
    expect(text(w, ".tdec")).toBe("");
    w.all(".tstep")[1]?.click();
    expect((w.calls.at(-1)?.data as { temperature: number }).temperature).toBe(73);
    expect(buttons(w, ".tstep")[1]?.disabled).toBe(true);
    w.set(climate({ temperature: 73, min_temp: 60, max_temp: 73, temperature_unit: "°F" }));
    w.set(climate({ temperature: 60, min_temp: 60, max_temp: 73, temperature_unit: "°F" }));
    expect(buttons(w, ".tstep")[0]?.disabled).toBe(true);
  });

  it("does not step an unavailable climate, one with no target, or a sensor", async () => {
    const w = await thermo({ entity: "climate.a" }, climate({ temperature: undefined }));
    expect(buttons(w, ".tstep")[0]?.disabled).toBe(true);
    tap(w.all(".tstep")[0]);
    expect(w.calls.length).toBe(0);
    expect(w.q(".tknob").style.display).toBe("none");
    expect(w.q(".tf").getAttribute("d")).toMatch(/^M/);
    w.set({ "climate.a": "unavailable" });
    tap(w.all(".tstep")[0]);
    expect(w.calls.length).toBe(0);
    w.set({ "climate.a": null });
    tap(w.all(".tstep")[0]);
    expect(w.calls.length).toBe(0);
  });

  it("steps by half a degree, or a whole one in Fahrenheit, when the climate names no step", async () => {
    const w = await thermo({ entity: "climate.a" }, climate({ target_temp_step: undefined }));
    w.all(".tstep")[1]?.click();
    expect((w.calls.at(-1)?.data as { temperature: number }).temperature).toBe(22.5);
    const v = await thermo(
      { entity: "climate.a" },
      climate({
        target_temp_step: undefined,
        temperature_unit: "°F",
        temperature: 72,
        min_temp: 40,
        max_temp: 90,
      }),
    );
    v.all(".tstep")[1]?.click();
    expect((v.calls.at(-1)?.data as { temperature: number }).temperature).toBe(73);
  });

  it("steps within 7 and 35 degrees when the climate gives no limits", async () => {
    const w = await thermo(
      { entity: "climate.a" },
      climate({ min_temp: undefined, max_temp: undefined, temperature: 35 }),
    );
    expect(buttons(w, ".tstep")[1]?.disabled).toBe(true);
    w.all(".tstep")[0]?.click();
    expect((w.calls.at(-1)?.data as { temperature: number }).temperature).toBe(34.5);
    w.set(climate({ min_temp: undefined, max_temp: undefined, temperature: 34.5 }));
    w.set(climate({ min_temp: undefined, max_temp: undefined, temperature: 7 }));
    expect(buttons(w, ".tstep")[0]?.disabled).toBe(true);
  });

  it("draws a ring of its own for a dial whose lowest and highest are the same", async () => {
    const w = await thermo({ temperature: "sensor.t", min: 20, max: 20 }, { "sensor.t": "20" });
    expect(w.q(".tf").getAttribute("d")).not.toContain("NaN");
    expect(w.q(".tcur").style.display).toBe("none");
  });

  it("shows a sensor's temperature in its own colour, without steps", async () => {
    const w = await thermo(
      { temperature: "sensor.t", state_text: "Measuring", colors: [[0, "#123456"]] },
      { "sensor.t": ["19.25", { unit_of_measurement: "°F" }] },
    );
    expect(w.all(".tstep").length).toBe(0);
    expect(text(w, ".ti")).toBe("19");
    expect(text(w, ".tun")).toBe("°F");
    expect(text(w, ".tst")).toBe("Measuring");
    expect(w.q(".tcur").style.display).toBe("none");
    expect(w.q(".tf").style.stroke).not.toBe("");
    expect(w.q(".tsub").childElementCount).toBe(0);
    const more = spyMore(w);
    w.q(".tmid").click();
    expect(more).toHaveBeenCalledWith("sensor.t");
    w.set({ "sensor.t": "unknown" });
    expect(text(w, ".ti")).toBe("–");
    expect(text(w, ".tst")).toBe("Unavailable");
  });

  it("gives a climate's air temperature its own entity, and every reading opens its entity", async () => {
    const w = await thermo(
      {
        entity: "climate.a",
        temperature: "sensor.air",
        floor: "sensor.floor",
        min: 15,
        max: 25,
      },
      { ...climate(), "sensor.air": "20", "sensor.floor": "24" },
    );
    const more = spyMore(w);
    expect(w.q(".tsub b").textContent).toBe("20.0°");
    const [air, flr] = w.all(".tsub span");
    air?.click();
    flr?.click();
    w.q(".tmid").click();
    expect(more.mock.calls.map((c) => c[0])).toEqual(["sensor.air", "sensor.floor", "climate.a"]);
  });

  it("opens the climate itself, or nothing, from the middle of the dial", async () => {
    const w = await thermo({ entity: "climate.a" }, climate());
    const more = spyMore(w);
    w.q(".tmid").click();
    expect(more).toHaveBeenCalledWith("climate.a");
    const v = await thermo({}, {});
    const more2 = spyMore(v);
    v.q(".tmid").click();
    expect(more2).toHaveBeenCalledWith(null);
  });

  it("judges humidity and CO2 against their scales, with the dew point", async () => {
    const w = await thermo(
      {
        entity: "climate.a",
        humidity: "sensor.h",
        co2: "sensor.c",
        comfort: [30, 50],
        co2_high: 800,
        co2_very_high: 1200,
      },
      { ...climate(), "sensor.h": "45", "sensor.c": "900" },
    );
    const [h, c] = w.all(".tqi");
    expect(h?.className).toBe("tqi g");
    expect(h?.title).toBe("Comfortable");
    expect(h?.querySelector(".x")?.textContent).toMatch(/^dew point /);
    expect(h?.querySelector("b")?.textContent).toBe("45%");
    expect(c?.className).toBe("tqi y");
    expect(c?.querySelector(".x")?.textContent).toBe("High");
    expect(h?.querySelectorAll(".bar i").length).toBe(2);
    expect(c?.querySelectorAll(".bar i").length).toBe(4);
    w.set({ "sensor.h": "45", "sensor.c": "950" });
    const more = spyMore(w);
    h?.click();
    c?.click();
    expect(more.mock.calls.map((x) => x[0])).toEqual(["sensor.h", "sensor.c"]);
    w.set({ "sensor.h": "unknown", "sensor.c": "unknown" });
    expect(h?.className).toBe("tqi");
    expect(h?.title).toBe("");
    expect(h?.querySelector("b")?.textContent).toBe("–");
    expect(h?.querySelector<HTMLElement>(".bar")?.style.visibility).toBe("hidden");
    expect(h?.querySelector(".x")?.textContent).toBe("");
  });

  it("takes a dew point from a sensor, and defaults the scales", async () => {
    const w = await thermo(
      { entity: "climate.a", humidity: "sensor.h", dew_point: "sensor.dew", co2: "sensor.c" },
      { ...climate(), "sensor.h": "70", "sensor.dew": "12.5", "sensor.c": "300" },
    );
    expect(w.q(".tqi .x").textContent).toBe("dew point 12.5°");
    expect(w.all(".tqi")[0]?.className).toBe("tqi y");
    expect(w.all(".tqi")[1]?.className).toBe("tqi g");
    expect(w.q(".tq").style.getPropertyValue("--n")).toBe("2");
  });

  it("lists the alerts that are on, as buttons that open them, and warnings in amber", async () => {
    const w = await thermo(
      {
        entity: "climate.a",
        alerts: [
          { entity: "binary_sensor.err", label: "Error" },
          { entity: "binary_sensor.bat", level: "warning", icon: "mdi:battery" },
          { entity: "binary_sensor.off" },
          { label: "no entity" },
        ],
      },
      {
        ...climate(),
        "binary_sensor.err": "on",
        "binary_sensor.bat": "on",
        "binary_sensor.off": "off",
      },
    );
    const b = w.all(".talert button");
    expect(b.map((e) => e.className)).toEqual(["", "warning"]);
    expect(b[0]?.querySelector("span")?.textContent).toBe("Error");
    const more = spyMore(w);
    b[1]?.click();
    expect(more).toHaveBeenCalledWith("binary_sensor.bat");
    w.set({ "binary_sensor.err": "off", "binary_sensor.bat": "off" });
    expect(w.all(".talert button").length).toBe(0);
  });

  it("takes what heats from the YAML: an entity's state, or a binary sensor", async () => {
    const w = await thermo(
      { entity: "climate.a", heating: "sensor.h" },
      { ...climate({ hvac_action: "idle" }), "sensor.h": "heating" },
    );
    expect(text(w, ".tst")).toBe("Heating");
    w.set({ "sensor.h": "off" });
    expect(text(w, ".tst")).toBe("Idle");
    const v = await thermo(
      { entity: "climate.a", heating: { entity: "binary_sensor.b" }, floor: "sensor.f" },
      { ...climate(), "binary_sensor.b": "on", "sensor.f": "20" },
    );
    expect(text(v, ".tst")).toBe("Heating");
    expect(v.q(".tsub span:nth-child(2)").classList.contains("on")).toBe(true);
    v.set({ "binary_sensor.b": null });
    expect(text(v, ".tst")).toBe("Idle");
  });

  it("leaves the unit where it is when there is no canvas, or the dial has no height", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((f) => {
      f(0);
      return 0;
    });
    const w = await thermo({ entity: "climate.a" }, climate());
    expect(w.q(".tu").style.paddingTop).toBe("");
  });

  it("names the wall unit's state without measuring when there is no canvas", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const w = await hero({ fans: [{ name: "A" }], efficiency_label: "Named" }, {}, "wall");
    expect(w.q(".eff").textContent).toBe("Named");
    expect(w.q(".eff").style.fontSize).toBe("");
  });

  it("lines the unit up with the digits by measuring the font, once the dial is laid out", async () => {
    const box = {
      fontBoundingBoxAscent: 10,
      fontBoundingBoxDescent: 4,
      actualBoundingBoxAscent: 8,
    };
    const cx = canvas2d;
    cx.measureText.mockReturnValue(box);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(cx as never);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      fontWeight: "400",
      fontSize: "16px",
      fontFamily: "Test",
      lineHeight: "normal",
    } as CSSStyleDeclaration);
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((f) => {
      f(0);
      return 0;
    });
    const w = await thermo({ entity: "climate.a" }, climate());
    expect(cx.measureText).toHaveBeenCalled();
    expect(w.q(".tu").style.paddingTop).toMatch(/px$/);
    expect(w.q(".tu").style.paddingBottom).toMatch(/px$/);
  });

  it("measures again when the fonts have loaded, unless the dial has gone by then", async () => {
    Object.defineProperty(document, "fonts", {
      value: { ready: Promise.resolve() },
      configurable: true,
    });
    const later: FrameRequestCallback[] = [];
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((f) => {
      later.push(f);
      return 0;
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    try {
      const w = await thermo({ entity: "climate.a" }, climate());
      expect(later.length).toBeGreaterThan(0);
      w.sheet.remove();
      later.forEach((f) => {
        f(0);
      });
      expect(w.q(".tu").style.paddingTop).toBe("");
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });
});

describe("the airflow hero", () => {
  const unit = {
    outside: "sensor.out",
    supply: "sensor.sup",
    extract: "sensor.ext",
    exhaust: "sensor.exh",
    efficiency: "sensor.eff",
    speeds: [{ entity: "sensor.fan1" }, { entity: "sensor.fan2" }],
  };
  const temps: Record<string, StateSpec> = {
    "sensor.out": "2",
    "sensor.sup": "19.5",
    "sensor.ext": "21",
    "sensor.exh": "5",
    "sensor.eff": ["82", { unit_of_measurement: "%" }],
    "sensor.fan1": "40",
    "sensor.fan2": "60",
  };
  const air = (
    x: Record<string, unknown>,
    states: Record<string, StateSpec> = temps,
    type = "hvac",
  ): Promise<Opened> => hero({ ...unit, ...x }, states, type);
  const txt = (w: Opened, sel: string): string | null =>
    w.sheet.querySelector(sel)?.textContent ?? null;

  it("shows the four temperatures and the heat kept, and says it moves", async () => {
    const w = await air({});
    expect([".tout", ".tsup", ".text", ".texh"].map((s) => txt(w, s))).toEqual([
      "2.0°",
      "19.5°",
      "21.0°",
      "5.0°",
    ]);
    expect(txt(w, ".eff")).toContain("82");
    expect(txt(w, ".effl")).toBe("heat kept");
    expect(w.q(".nilflow").classList.contains("off")).toBe(false);
    expect(w.q(".nilflow").style.getPropertyValue("--sp")).toBe("2s");
    expect(w.all(".ga").every((e) => e.getAttribute("stop-color"))).toBe(true);
    expect(w.q(".mic ha-icon").getAttribute("icon")).toBeTruthy();
    expect(w.q(".nilflow").classList.contains("hasic")).toBe(true);
    expect(w.q(".nilsv svg").getAttribute("viewBox")).toBe("0 -44 520 272");
  });

  it("shows a dash for a missing temperature, and stands still when the fans do", async () => {
    const w = await air(
      { efficiency_label: "Kept", stopped_if: [{ entity: "sensor.fan1", state: "0" }] },
      {
        ...temps,
        "sensor.out": "unknown",
        "sensor.fan1": "0",
        "sensor.fan2": "0",
      },
    );
    expect(txt(w, ".tout")).toBe("–");
    expect(w.q(".nilflow").classList.contains("off")).toBe(true);
    expect(txt(w, ".effl")).toBe("Kept");
    w.set({ "sensor.fan1": "10", "sensor.fan2": "0" });
    expect(w.q(".nilflow").classList.contains("off")).toBe(false);
    expect(w.q(".nilflow").style.getPropertyValue("--sp")).toBe("6s");
  });

  it("takes its label from an entity when it is one, and draws without a house or an icon", async () => {
    const w = await air(
      { efficiency_label: "sensor.lbl", house: false, icon: false, speeds: undefined },
      { ...temps, "sensor.lbl": "Recovered" },
    );
    expect(txt(w, ".effl")).toBe("Recovered");
    expect(w.q(".nilsv svg").getAttribute("viewBox")).toBe("0 12 520 210");
    expect(w.q(".nilflow").classList.contains("hasic")).toBe(false);
    expect(w.q(".nilflow").classList.contains("off")).toBe(false);
    expect(w.all(".house").length).toBe(0);
    const v = await air({ icon: "mdi:fan", efficiency: undefined }, temps);
    expect(v.q(".mic ha-icon").getAttribute("icon")).toBe("mdi:fan");
    expect(txt(v, ".eff")).toBe("");
    expect(txt(v, ".effl")).toBe("");
    const u = await air({ efficiency: "sensor.eff", efficiency_label: "Kept" }, temps);
    expect(txt(u, ".effl")).toBe("Kept");
  });

  it("lists up to two readings in the unit, and sizes the rows to fit", async () => {
    const w = await air(
      {
        readings: [
          { entity: "sensor.eff", label: "Efficiency", icon: "mdi:percent", precision: 0 },
          { entity: "sensor.fan1" },
          { entity: "sensor.fan2" },
        ],
      },
      temps,
    );
    const rows = w.all(".ur");
    expect(rows.length).toBe(2);
    expect(rows[0]?.querySelector("b")?.textContent).toBe("82 %");
    expect(rows[0]?.querySelector("span")?.textContent).toBe("Efficiency");
    expect(rows[1]?.querySelector("span")).toBeNull();
  });

  it("shrinks a row that is too wide, then puts its grey part on its own line", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(100);
    const w = await air({
      readings: [{ entity: "sensor.eff", label: "A long label" }, { entity: "sensor.fan1" }],
    });
    expect(w.all(".ur")[0]?.classList.contains("two")).toBe(true);
    expect(w.all(".ur")[1]?.classList.contains("two")).toBe(false);
    expect(w.all(".ur")[1]?.style.fontSize).toBe("10px");
    expect(w.q(".urows").style.fontSize).toBe("9px");
  });

  it("opens the entity of what is tapped", async () => {
    const w = await air({ direction: "sensor.dir" }, { ...temps, "sensor.dir": "x" });
    const more = spyMore(w);
    for (const k of ["out", "sup", "ext", "exh", "eff"])
      w.q(`[data-k="${k}"]`).dispatchEvent(new MouseEvent("click"));
    expect(more.mock.calls.map((c) => c[0])).toEqual([
      "sensor.out",
      "sensor.sup",
      "sensor.ext",
      "sensor.exh",
      "sensor.eff",
    ]);
  });

  it("opens the direction for the unit when there is no efficiency, and nothing when nothing is given", async () => {
    const w = await air(
      { efficiency: undefined, outside: undefined, direction: "sensor.dir" },
      temps,
    );
    const more = spyMore(w);
    w.q('[data-k="eff"]').dispatchEvent(new MouseEvent("click"));
    w.q('[data-k="out"]').dispatchEvent(new MouseEvent("click"));
    expect(more.mock.calls.map((c) => c[0])).toEqual(["sensor.dir"]);
  });

  it("draws the level of the fans under the unit", async () => {
    const w = await air(
      { level: "select.level", level_label: "Speed" },
      { ...temps, "select.level": ["low", { options: ["low", "high"] }] },
    );
    expect(w.sheet.textContent).toContain("Speed");
  });

  it("scales the drawing with its width", async () => {
    const seen: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(f: () => void) {
          seen.push(f);
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(260);
    const w = await air({});
    seen.forEach((f) => {
      f();
    });
    expect(w.q(".nilsv").style.getPropertyValue("--k")).toBe("0.5");
  });
});

describe("the airflow hero's modes", () => {
  const NOW = Date.parse("2026-01-01T00:30:00Z");
  const base = {
    outside: "sensor.out",
    efficiency: "sensor.eff",
    readings: [{ entity: "sensor.eff" }],
  };
  const states: Record<string, StateSpec> = {
    "sensor.out": "2",
    "sensor.eff": "80",
    "binary_sensor.defrost": "on",
  };
  const mode = (
    m: Record<string, unknown>,
    more: Record<string, StateSpec> = {},
    x = {},
  ): Promise<Opened> => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    return hero(
      { ...base, modes: [{ entity: "binary_sensor.defrost", ...m }], ...x },
      { ...states, ...more },
      "hvac",
    );
  };
  const row = (w: Opened): string[] => w.all(".ur").map((r) => r.textContent);
  const f = (w: Opened): HTMLElement => w.q(".nilflow");

  it("takes the place of the efficiency while it is on, and names itself over the number", async () => {
    const w = await mode({
      label: "Defrost",
      icon: "mdi:snowflake",
      detail: "Heating",
      bypass: true,
    });
    expect(f(w).classList.contains("mode")).toBe(true);
    expect(f(w).classList.contains("bypass")).toBe(true);
    expect(f(w).classList.contains("keep")).toBe(false);
    expect(w.q(".eff").textContent).toBe("Defrost");
    expect(w.q(".effl").textContent).toBe("Heating");
    expect(w.q(".mic ha-icon").getAttribute("icon")).toBe("mdi:snowflake");
    expect(row(w)).toEqual(["30 min"]);
    w.set({ "binary_sensor.defrost": "off" });
    expect(f(w).classList.contains("mode")).toBe(false);
  });

  it("keeps the heat shown while the mode does not bypass, with its name over it", async () => {
    const w = await mode({});
    expect(f(w).classList.contains("keep")).toBe(true);
    expect(w.q(".effl").textContent).toBe("binary_sensor.defrost");
    expect(w.q(".eff").textContent).toContain("80");
  });

  it("shows how long it has run and of how long, and the ring of what is left", async () => {
    const w = await mode(
      { since: "sensor.since", duration: "sensor.dur" },
      {
        "sensor.since": ["15", { unit_of_measurement: "min" }],
        "sensor.dur": ["1", { unit_of_measurement: "h" }],
      },
    );
    expect(row(w)).toEqual(["15 / 60 min"]);
    expect(w.q(".ring").getAttribute("stroke-dasharray")).toBe("75.0 100");
    expect(w.q(".ring").getAttribute("stroke-dashoffset")).toBe("-25.0");
    expect(f(w).classList.contains("ringed")).toBe(true);
  });

  it("counts from a timestamp, or from the change of a state that is no number", async () => {
    const w = await mode(
      { since: "sensor.since", duration: 90 },
      { "sensor.since": "Thu, 01 Jan 2026 00:00:00 GMT" },
    );
    expect(row(w)).toEqual(["30 / 90 min"]);
    w.set({ "sensor.since": "when" });
    expect(row(w)).toEqual(["30 / 90 min"]);
    w.set({ "sensor.since": ["3600", { unit_of_measurement: "s" }] });
    expect(row(w)).toEqual(["60 / 90 min"]);
    w.set({ "sensor.since": ["1", { unit_of_measurement: "h" }] });
    expect(row(w)).toEqual(["60 / 90 min"]);
  });

  it("shows the longest it may run when only max is given", async () => {
    const w = await mode({ max: 180 });
    expect(row(w)).toEqual(["30 min· max 3 h"]);
    expect(w.q(".ring").hasAttribute("stroke-dasharray")).toBe(true);
    const v = await mode({ max: "sensor.max" }, { "sensor.max": "60" });
    expect(row(v)).toEqual(["30 min· max 60"]);
    const u = await mode({ max: "sensor.max" }, { "sensor.max": "later" });
    expect(row(u)).toEqual(["30 min"]);
  });

  it("takes the time left from the device, as minutes or as the time it ends", async () => {
    const w = await mode(
      { remaining: "sensor.rem" },
      { "sensor.rem": ["20", { unit_of_measurement: "min" }] },
    );
    expect(row(w)).toEqual(["20 min left"]);
    w.set({ "sensor.rem": "2026-01-01T00:50:00Z" });
    expect(row(w)).toEqual(["20 min left"]);
    w.set({ "sensor.rem": ["3", { unit_of_measurement: "h" }] });
    expect(row(w)).toEqual(["3 h left"]);
    w.set({ "sensor.rem": "soon" });
    expect(row(w)).toEqual(["30 min"]);
    w.set({ "sensor.rem": "12:00" });
    expect(row(w)).toEqual(["30 min"]);
  });

  it("shows how long it ran when nothing says how long it takes, and nothing when it cannot tell", async () => {
    const w = await mode({});
    expect(row(w)).toEqual(["30 min"]);
    w.set({ "binary_sensor.defrost": ["on", {}] });
    const v = await mode(
      { conditions: [{ entity: "sensor.eff", state: "80" }], entity: "sensor.gone" },
      {},
    );
    expect(f(v).classList.contains("mode")).toBe(false);
  });

  it("is on above or below a number, and while its conditions hold", async () => {
    const w = await mode({ entity: "sensor.eff", above: 90 });
    expect(f(w).classList.contains("mode")).toBe(false);
    w.set({ "sensor.eff": "95" });
    expect(f(w).classList.contains("mode")).toBe(true);
    const v = await mode({
      entity: "sensor.eff",
      below: 90,
      conditions: [{ entity: "sensor.out", state: "9" }],
    });
    expect(f(v).classList.contains("mode")).toBe(false);
    v.set({ "sensor.out": "9" });
    expect(f(v).classList.contains("mode")).toBe(true);
    const u = await mode({ state: "off" });
    expect(f(u).classList.contains("mode")).toBe(false);
  });

  it("shows a value against its limit, and waits for it to come back before counting", async () => {
    const w = await mode(
      {
        value: "sensor.co2",
        limit: 800,
        value_icon: "mdi:molecule-co2",
        precision: 0,
        compare: ">",
      },
      { "sensor.co2": ["900", { unit_of_measurement: "ppm" }] },
    );
    expect(row(w)[0]).toContain("900 ppm> 800");
    expect(w.all(".ur ha-icon")[0]?.getAttribute("icon")).toBe("mdi:molecule-co2");
    w.set({ "sensor.co2": ["700", { unit_of_measurement: "ppm" }] });
    expect(row(w)[0]).toContain("< 800");
    const v = await mode(
      { value: "sensor.co2", limit: "sensor.lim", after_limit: true, duration: 60 },
      { "sensor.co2": "900", "sensor.lim": ["800", { unit_of_measurement: "ppm" }] },
    );
    expect(row(v)).toEqual(["900> 800 ppm", "30 min+60 min"]);
    expect(v.q(".ring").getAttribute("stroke-dasharray")).toBe("100.0 100");
    const u = await mode(
      { value: "sensor.co2", limit: 800, compare: "<", after_limit: true },
      { "sensor.co2": "700" },
    );
    expect(row(u)[0]).toContain("< 800");
    const t = await mode({ value: "sensor.co2", precision: 1 }, { "sensor.co2": "5" });
    expect(row(t)[0]).toBe("5.0");
  });

  it("makes a long name smaller to fit in the unit", async () => {
    vi.spyOn(SVGTextElement.prototype, "getComputedTextLength").mockReturnValue(252);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      fontSize: "20px",
    } as CSSStyleDeclaration);
    const w = await mode({ label: "A very long name", bypass: true });
    expect(w.q(".eff").style.fontSize).toMatch(/px$/);
    const v = await mode({ label: "Short" });
    expect(v.q(".effl").style.fontSize).toMatch(/px$/);
  });
});

describe("the wall hero", () => {
  const x = {
    fans: [{ name: "Kitchen", rpm: "sensor.rpm1" }, { name: "Bath" }, { name: "Third" }],
    direction: "sensor.dir",
    directions: {
      in: "in",
      out: { flow: "out", icon: "mdi:arrow-left" },
      swap: "alternate",
      opp: "through",
    },
    outside: "sensor.out",
    inside: "sensor.in",
    speeds: [{ entity: "sensor.fan1" }],
  };
  const states: Record<string, StateSpec> = {
    "sensor.dir": "opp",
    "sensor.rpm1": ["1200", { unit_of_measurement: "rpm" }],
    "sensor.out": "5",
    "sensor.in": "21",
    "sensor.fan1": "300",
  };
  const wall = (
    extra: Record<string, unknown> = {},
    more: Record<string, StateSpec> = {},
  ): Promise<Opened> => hero({ ...x, ...extra }, { ...states, ...more }, "wall");
  const flow = (w: Opened): string[] => w.all(".wf").map((g) => g.getAttribute("class") ?? "");

  it("draws an arrow through each of the first two fans, in at one and out at the other", async () => {
    const w = await wall();
    expect(w.q(".nilflow").classList.contains("wall")).toBe(true);
    expect(w.all(".wf").length).toBe(2);
    expect(flow(w)).toEqual(["wf in", "wf out"]);
    expect(w.all(".wdir").map((e) => e.textContent)).toEqual(["Kitchen", "Bath"]);
    expect(w.all(".wrpm").map((e) => e.textContent)).toEqual(["1200 rpm", ""]);
    expect(w.q(".wf .air.win").getAttribute("fill")).not.toBe("#9aa5b3");
    expect(w.q(".wf .air.wout").getAttribute("fill")).not.toBe("#9aa5b3");
    expect(w.q(".nilsv svg").getAttribute("viewBox")).toBe("44 -44 432 272");
    expect(w.q(".nilflow").style.getPropertyValue("--fs")).toBe("3s");
    expect(w.all(".tout").length).toBe(0);
  });

  it("blows the way the direction's state says, and alternates", async () => {
    const w = await wall();
    w.set({ "sensor.dir": "in" });
    expect(flow(w)).toEqual(["wf in", "wf in"]);
    w.set({ "sensor.dir": "out" });
    expect(flow(w)).toEqual(["wf out", "wf out"]);
    expect(w.q(".mic ha-icon").getAttribute("icon")).toBe("mdi:arrow-left");
    w.set({ "sensor.dir": "swap" });
    expect(flow(w)).toEqual(["wf bi", "wf bi"]);
    w.set({ "sensor.dir": "other" });
    expect(flow(w)).toEqual(["wf in", "wf out"]);
  });

  it("takes the direction from the default when the state has none, and greys unknown temperatures", async () => {
    const w = await wall(
      { default_direction: "out", directions: undefined },
      { "sensor.out": "unknown", "sensor.in": "unknown" },
    );
    expect(flow(w)).toEqual(["wf out", "wf out"]);
    expect(w.q(".wf .air.win").getAttribute("fill")).toBe("#9aa5b3");
    expect(w.q(".wf .air.wout").getAttribute("fill")).toBe("#9aa5b3");
    const v = await wall({ direction: undefined, fans: [] });
    expect(v.all(".wf").length).toBe(0);
    expect(flow(v)).toEqual([]);
  });

  it("names its state in the unit when there is no number, fitting a long name", async () => {
    const w = await wall({ efficiency_label: "Ventilation" });
    expect(w.q(".nilflow").classList.contains("named")).toBe(true);
    expect(w.q(".eff").textContent).toBe("Ventilation");
    expect(w.q(".mic ha-icon").getAttribute("icon")).toBeTruthy();
    const label = await wall({ efficiency_label: "sensor.lbl" }, { "sensor.lbl": "Running" });
    expect(label.q(".eff").textContent).toBe("Running");
    const none = await wall({});
    expect(none.q(".eff").textContent).toBe("");
  });

  it("measures a long name with the font itself, and shrinks it", async () => {
    const cx = canvas2d;
    cx.measureText.mockReturnValue({ width: 400 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(cx as never);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      fontSize: "20px",
      fontWeight: "700",
      fontFamily: "Test",
    } as CSSStyleDeclaration);
    const w = await wall({ efficiency_label: "A very long name indeed" });
    expect(cx.font).toBe("700 20px Test");
    expect(w.q(".eff").style.fontSize).toBe("8px");
  });

  it("lays the arrows out slowly when the fans have no speed, and measures with default font values", async () => {
    const cx = canvas2d;
    cx.measureText.mockReturnValue({ width: 10 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(cx as never);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({} as CSSStyleDeclaration);
    const w = await wall({ speeds: undefined, efficiency_label: "Short" });
    expect(w.q(".nilflow").style.getPropertyValue("--fs")).toBe("2s");
    expect(cx.font).toBe("600 21px sans-serif");
  });

  it("opens what a tap on a fan or on the unit means", async () => {
    const w = await wall();
    const more = spyMore(w);
    const tap = (k: string): void => {
      w.q(`[data-k="${k}"]`).dispatchEvent(new MouseEvent("click"));
    };
    tap("fan0");
    tap("fan1");
    tap("eff");
    expect(more.mock.calls.map((c) => c[0])).toEqual(["sensor.rpm1", "sensor.dir", "sensor.dir"]);
  });

  it("opens the mode's entity from the unit while a mode is on", async () => {
    const w = await wall(
      { modes: [{ entity: "binary_sensor.m", label: "Boost" }] },
      { "binary_sensor.m": "on" },
    );
    const more = spyMore(w);
    w.q('[data-k="eff"]').dispatchEvent(new MouseEvent("click"));
    expect(more).toHaveBeenCalledWith("binary_sensor.m");
    expect(w.q(".mic ha-icon").getAttribute("icon")).toBeTruthy();
  });

  it("opens the direction when a fan has no speed of its own, and the level is drawn without bars", async () => {
    const w = await wall(
      { direction: "sensor.fanmode", level: "select.lv" },
      { "select.lv": ["a", { options: ["a", "b"] }] },
    );
    const more = spyMore(w);
    w.q('[data-k="fan1"]').dispatchEvent(new MouseEvent("click"));
    expect(more).toHaveBeenCalledWith("sensor.fanmode");
  });

  it("is the hvac hero with the wall layout", async () => {
    const w = await hero({ ...x, layout: "wall" }, states, "hvac");
    expect(w.q(".nilflow").classList.contains("wall")).toBe(true);
  });
});

describe("heroes whose states have no usable time", () => {
  const withBadTime = (
    type: string,
    x: Record<string, unknown>,
    ids: Record<string, string>,
  ): Promise<Opened> => {
    const states = Object.fromEntries(
      Object.entries(ids).map(([id, state]) => [id, entity(id, state, {}, "never")]),
    );
    return open({ w: { hero: { type, ...x } } }, {}, { more: { states } });
  };

  it("shows a presence sensor without a time, as clear and as not seen", async () => {
    const w = await withBadTime(
      "presence",
      { sensors: [{ entity: "binary_sensor.a" }] },
      {
        "binary_sensor.a": "off",
      },
    );
    expect(w.q(".prs b").textContent).toBe("Clear");
    expect(w.q(".prs small").textContent).toBe("");
    expect(w.q(".prc small").textContent).toBe("–");
  });

  it("shows a mode without a time of its own when it cannot tell how long it has run", async () => {
    const w = await withBadTime(
      "hvac",
      { outside: "sensor.out", modes: [{ entity: "binary_sensor.m" }] },
      { "binary_sensor.m": "on", "sensor.out": "1" },
    );
    expect(w.all(".ur").length).toBe(0);
    expect(w.q(".nilflow").classList.contains("mode")).toBe(true);
  });
});

describe("more of the airflow hero's modes", () => {
  const NOW = Date.parse("2026-01-01T00:30:00Z");
  const run = (
    m: Record<string, unknown>,
    more: Record<string, StateSpec> = {},
  ): Promise<Opened> => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    return hero(
      { outside: "sensor.out", modes: [{ entity: "binary_sensor.m", ...m }] },
      { "binary_sensor.m": "on", "sensor.out": "1", ...more },
      "hvac",
    );
  };
  const rows = (w: Opened): string[] => w.all(".ur").map((r) => r.textContent);

  it("keeps a limit's unit off when it is the value's own", async () => {
    const w = await run(
      { value: "sensor.v", limit: "sensor.l" },
      {
        "sensor.v": ["5", { unit_of_measurement: "ppm" }],
        "sensor.l": ["8", { unit_of_measurement: "ppm" }],
      },
    );
    expect(rows(w)[0]).toContain("5 ppm< 8");
    expect(rows(w)[0]).not.toContain("ppm> ");
  });

  it("shows the sign of a limit the value has not passed", async () => {
    const w = await run({ value: "sensor.v", limit: 3, compare: "<" }, { "sensor.v": "5" });
    expect(rows(w)[0]).toContain("> 3");
  });

  it("reads a limit as greater than by default", async () => {
    const w = await run({ value: "sensor.v", limit: 3 }, { "sensor.v": "5" });
    expect(rows(w)[0]).toContain("> 3");
  });

  it("has no time to go for a duration it cannot read", async () => {
    const w = await run({ duration: "no such entity" });
    expect(rows(w)).toEqual(["30 min"]);
    expect(w.q(".ring").hasAttribute("stroke-dasharray")).toBe(false);
  });
});

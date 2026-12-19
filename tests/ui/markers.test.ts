import { afterEach, describe, expect, it, vi } from "vitest";
import { MANIFEST, mount } from "../fixtures/card.ts";
import { fakeHass } from "../fixtures/hass.ts";
import { find, findAll, hold, key, leave, moreInfos, tabOf, tap } from "../fixtures/markers.ts";
import { HouseViewCard } from "../../src/ui/card.ts";

const AT = [0.5, 0.5];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("a light on the house", () => {
  it("is toggled by a tap, and opens Home Assistant's dialog on a hold", async () => {
    const m = await mount(tabOf([{ type: "light", entity: "light.lamp", at: AT }]), {
      "light.lamp": "off",
    });
    const ids = moreInfos(m.card);
    const b = find(m.card, "button.ico");
    tap(b);
    expect(m.hass.calls).toEqual([
      { domain: "light", service: "toggle", data: { entity_id: "light.lamp" } },
    ]);
    vi.useFakeTimers();
    hold(b);
    expect(ids).toEqual(["light.lamp"]);
    expect(m.hass.calls).toHaveLength(1);
  });

  it("does nothing when the finger leaves it or the browser cancels the press", async () => {
    const m = await mount(tabOf([{ type: "light", entity: "light.lamp", at: AT }]), {
      "light.lamp": "off",
    });
    vi.useFakeTimers();
    const ids = moreInfos(m.card);
    const b = find(m.card, "button.ico");
    leave(b, "pointerleave");
    b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    leave(b, "pointercancel");
    b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(m.hass.calls).toEqual([]);
    expect(ids).toEqual([]);
  });

  it("is toggled by Enter and by space, not by another key, and has no context menu", async () => {
    const m = await mount(tabOf([{ type: "light", entity: "light.lamp", at: AT }]), {
      "light.lamp": "on",
    });
    const b = find(m.card, "button.ico");
    key(b, "Enter");
    key(b, " ");
    key(b, "a");
    expect(m.hass.calls).toHaveLength(2);
    const menu = new MouseEvent("contextmenu", { cancelable: true });
    b.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it("keeps the light layer of the house pack that shows it", async () => {
    const m = await mount(
      tabOf([{ type: "light", entity: "light.lamp", at: AT }]),
      { "light.lamp": "on" },
      {
        ...MANIFEST,
        lights: [
          { entity: "light.other", image: "o.png" },
          { entity: "light.lamp", image: "l.png" },
        ],
      },
    );
    expect(m.card._lights[0]?.layer?.image).toBe("l.png");
  });

  it("with a history opens its history on a hold", async () => {
    const m = await mount(
      tabOf([{ type: "light", entity: "light.lamp", at: AT, history: ["sensor.power"] }]),
      { "light.lamp": "on" },
    );
    const open = vi.spyOn(m.card, "_openHistory").mockResolvedValue();
    vi.useFakeTimers();
    hold(find(m.card, "button.ico"));
    expect(open).toHaveBeenCalledWith(
      "light.lamp",
      expect.objectContaining({ history: ["sensor.power"] }),
      false,
    );
  });
});

describe("what a tap on a thing does", () => {
  it("with tap none: nothing, and it is shown as not tappable", async () => {
    const m = await mount(
      tabOf([{ type: "entity", entity: "switch.pump", at: AT, tap_action: { action: "none" } }]),
      {
        "switch.pump": "on",
      },
    );
    const b = find(m.card, "button.ent");
    tap(b);
    key(b, "Enter");
    expect(m.hass.calls).toEqual([]);
    expect(b.classList.contains("notap")).toBe(true);
    expect(b.tabIndex).toBe(-1);
    expect(b.getAttribute("aria-disabled")).toBe("true");
  });

  it("with tap device-page: Home Assistant's page of its device", async () => {
    const m = await mount(
      tabOf([
        { type: "entity", entity: "switch.pump", at: AT, tap_action: { action: "device-page" } },
        {
          type: "entity",
          entity: "switch.loose",
          at: [0.2, 0.2],
          tap_action: { action: "device-page" },
        },
      ]),
      { "switch.pump": "on", "switch.loose": "on" },
    );
    m.card.hass = fakeHass(
      { "switch.pump": "on", "switch.loose": "on" },
      { entities: { "switch.pump": { device_id: "dev1" } } },
    );
    const ids = moreInfos(m.card);
    const moved = vi.fn();
    window.addEventListener("location-changed", moved);
    const [pump, loose] = findAll(m.card, "button.ent");
    if (!pump || !loose) throw new Error("no markers");
    tap(pump);
    expect(location.pathname).toBe("/config/devices/device/dev1");
    expect(moved).toHaveBeenCalledTimes(1);
    tap(loose);
    expect(ids).toEqual(["switch.loose"]);
    window.removeEventListener("location-changed", moved);
  });

  it("with tap device: its history when it has one, else its device", async () => {
    const m = await mount(
      tabOf([
        {
          type: "entity",
          entity: "switch.pump",
          at: AT,
          tap_action: { action: "device" },
          history: "sensor.flow",
        },
        { type: "entity", entity: "switch.fan", at: [0.2, 0.2], tap_action: { action: "device" } },
      ]),
      { "switch.pump": "on", "switch.fan": "on" },
    );
    const history = vi.spyOn(m.card, "_openHistory").mockResolvedValue();
    const device = vi.spyOn(m.card, "_openDevice").mockReturnValue();
    const [pump, fan] = findAll(m.card, "button.ent");
    if (!pump || !fan) throw new Error("no markers");
    tap(pump);
    tap(fan);
    expect(history).toHaveBeenCalledWith(
      "switch.pump",
      expect.objectContaining({ history: "sensor.flow" }),
      false,
    );
    expect(device).toHaveBeenCalledWith("switch.fan");
  });

  it("with tap window: the window the YAML names", async () => {
    const m = await mount(
      tabOf([
        {
          type: "entity",
          entity: "switch.pump",
          at: AT,
          tap_action: { action: "window" },
          window: "pool",
        },
      ]),
      { "switch.pump": "on" },
    );
    const open = vi.spyOn(m.card, "_openWindow").mockResolvedValue();
    tap(find(m.card, "button.ent"));
    expect(open).toHaveBeenCalledWith("pool", "switch.pump");
  });

  it("with tap media: its room's media, or none outside a room", async () => {
    const m = await mount(
      {
        ...tabOf([
          {
            type: "entity",
            entity: "media_player.radio",
            at: [0.2, 0.2],
            tap_action: { action: "media" },
          },
        ]),
        rooms: [
          {
            id: "den",
            outline: [
              [0, 0],
              [1, 0],
              [1, 1],
            ],
            media: { player: "media_player.tv" },
            items: [
              {
                type: "entity",
                entity: "media_player.tv",
                at: AT,
                tap_action: { action: "media" },
              },
            ],
          },
          { id: "loft" },
        ],
      },
      { "media_player.tv": "playing", "media_player.radio": "idle" },
    );
    const sheet = vi.spyOn(m.card, "_mediaSheet").mockReturnValue();
    const radio = find(m.card, "button.ent");
    tap(radio);
    const den = m.card._rooms?.find((r) => r.id === "den");
    if (!den) throw new Error("no room den");
    m.card._openRoom(den, true);
    const tv = findAll(m.card, "button.ent").find((b) => b !== radio && b.isConnected);
    if (!tv) throw new Error("no tv marker");
    tap(tv);
    expect(sheet.mock.calls).toEqual([[undefined], [{ player: "media_player.tv" }]]);
  });

  it("with tap more-info: Home Assistant's dialog", async () => {
    const m = await mount(
      tabOf([
        { type: "entity", entity: "switch.pump", at: AT, tap_action: { action: "more-info" } },
      ]),
      { "switch.pump": "on" },
    );
    const ids = moreInfos(m.card);
    tap(find(m.card, "button.ent"));
    expect(ids).toEqual(["switch.pump"]);
    expect(m.hass.calls).toEqual([]);
  });

  it("by default: Home Assistant's dialog for what cannot be toggled", async () => {
    const m = await mount(tabOf([{ type: "entity", entity: "sensor.temp", at: AT }]), {
      "sensor.temp": "21",
    });
    const ids = moreInfos(m.card);
    tap(find(m.card, "button.ent"));
    expect(ids).toEqual(["sensor.temp"]);
  });
});

describe("a thing that must stay on (tap turn-on)", () => {
  const items = [
    {
      type: "entity",
      entity: "switch.a",
      at: AT,
      tap_action: { action: "turn-on" },
      window: "fridge",
    },
    {
      type: "entity",
      entity: "switch.b",
      at: [0.1, 0.1],
      tap_action: { action: "turn-on" },
      history: ["sensor.b"],
    },
    { type: "entity", entity: "switch.c", at: [0.2, 0.2], tap_action: { action: "turn-on" } },
    { type: "entity", entity: "switch.gone", at: [0.3, 0.3], tap_action: { action: "turn-on" } },
  ];

  async function setup(state: string) {
    const m = await mount(tabOf(items), {
      "switch.a": state,
      "switch.b": state,
      "switch.c": state,
    });
    const win = vi.spyOn(m.card, "_openWindow").mockResolvedValue();
    const history = vi.spyOn(m.card, "_openHistory").mockResolvedValue();
    const device = vi.spyOn(m.card, "_openDevice").mockReturnValue();
    const ok = vi.spyOn(m.card, "_ok");
    const [a, b, c, gone] = findAll(m.card, "button.ent");
    if (!a || !b || !c || !gone) throw new Error("no markers");
    return { m, win, history, device, ok, a, b, c, gone };
  }

  it("is turned on by a tap while off, never off", async () => {
    const s = await setup("off");
    tap(s.a);
    key(s.b, "Enter");
    key(s.c, " ");
    key(s.c, "x");
    expect(s.m.hass.calls).toEqual(
      ["switch.a", "switch.b", "switch.c"].map((id) => ({
        domain: "homeassistant",
        service: "turn_on",
        data: { entity_id: id },
      })),
    );
    expect(s.ok).toHaveBeenCalledWith(s.a);
    expect(s.win).not.toHaveBeenCalled();
  });

  it("while on, a tap shows its window, its history or its device read-only", async () => {
    const s = await setup("on");
    tap(s.a);
    tap(s.b);
    tap(s.c);
    tap(s.gone);
    expect(s.m.hass.calls).toEqual([]);
    expect(s.win).toHaveBeenCalledWith("fridge", "switch.a");
    expect(s.history).toHaveBeenCalledWith(
      "switch.b",
      expect.objectContaining({ tap_action: { action: "turn-on" } }),
      true,
    );
    expect(s.device).toHaveBeenCalledTimes(1);
    expect(s.device).toHaveBeenCalledWith("switch.c", { readOnly: true });
  });

  it("a hold shows the same, even while off", async () => {
    const s = await setup("off");
    vi.useFakeTimers();
    hold(s.c);
    expect(s.device).toHaveBeenCalledWith("switch.c", { readOnly: true });
    expect(s.m.hass.calls).toEqual([]);
  });
});

describe("an entity on the house", () => {
  it("shows its icon, its state, or both, as the YAML says", async () => {
    const m = await mount(
      tabOf([
        { type: "entity", entity: "sensor.a", at: AT },
        { type: "entity", entity: "sensor.b", at: AT, display: "state" },
        { type: "entity", entity: "sensor.c", at: AT, display: "both" },
        { type: "entity", entity: "sensor.d", at: AT, display: "" },
      ]),
      { "sensor.a": "1", "sensor.b": "2", "sensor.c": "3", "sensor.d": "4" },
    );
    const [a, b, c, d] = findAll(m.card, "button.ent");
    if (!a || !b || !c || !d) throw new Error("no markers");
    expect(a.classList.contains("d-icon")).toBe(true);
    expect(a.querySelector(".st")).toBeNull();
    expect(b.classList.contains("d-state")).toBe(true);
    expect(b.querySelector(".st")).not.toBeNull();
    expect(b.querySelector("svg")).toBeNull();
    expect(c.classList.contains("d-both")).toBe(true);
    expect(c.querySelector(".st")).not.toBeNull();
    expect(c.querySelector("svg")).not.toBeNull();
    expect(d.classList.contains("d-icon")).toBe(true);
  });

  it("without an entity is drawn, and a tap asks nothing of Home Assistant", async () => {
    const m = await mount(
      tabOf([
        { type: "light", at: AT, tap_action: { action: "more-info" } },
        { type: "entity", at: AT, tap_action: { action: "more-info" } },
      ]),
    );
    const ids = moreInfos(m.card);
    tap(find(m.card, "button.ico"));
    tap(find(m.card, "button.ent"));
    expect(ids).toEqual([]);
  });
});

describe("a room's climate", () => {
  const climate = {
    type: "climate",
    climate: "climate.den",
    humidity: "sensor.den_humidity",
    floor: "sensor.den_floor",
    co2: "sensor.den_co2",
    at: AT,
  };

  it("shows a value for each reading the YAML gives, and none for those it does not", async () => {
    const m = await mount(
      tabOf([climate, { type: "climate", temperature: "sensor.hall_temp", at: [0.2, 0.2] }]),
    );
    const [den, hall] = findAll(m.card, ".tmp");
    if (!den || !hall) throw new Error("no climates");
    expect([...den.querySelectorAll(".sub span")].map((s) => s.getAttribute("title"))).toEqual([
      "Target",
      "Humidity",
      "Floor",
      "CO2",
    ]);
    expect(hall.querySelector(".sub")).toBeNull();
    expect(den.querySelector(".main .v")?.textContent).toBe("–");
  });

  it("shows only the readings the YAML gives, whichever they are", async () => {
    const m = await mount(
      tabOf([
        { type: "climate", co2: "sensor.co2", at: AT },
        { type: "climate", climate: "climate.den", at: AT },
      ]),
    );
    const titles = findAll(m.card, ".tmp").map((t) =>
      [...t.querySelectorAll(".sub span")].map((s) => s.getAttribute("title")),
    );
    expect(titles).toEqual([["CO2"], ["Target"]]);
  });

  it("opens its window on a click and on Enter", async () => {
    const m = await mount(tabOf([climate]));
    const open = vi.spyOn(m.card, "_openClimate").mockResolvedValue();
    const t = find(m.card, ".tmp");
    t.click();
    key(t, "Enter");
    key(t, "x");
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ climate: ["climate.den"] }));
  });

  it("with tap more-info opens Home Assistant's dialog of its climate, else its temperature", async () => {
    const m = await mount(
      tabOf([
        { ...climate, tap_action: { action: "more-info" } },
        {
          type: "climate",
          temperature: "sensor.hall_temp",
          at: [0.2, 0.2],
          tap_action: { action: "more-info" },
        },
      ]),
    );
    const ids = moreInfos(m.card);
    for (const t of findAll(m.card, ".tmp")) t.click();
    expect(ids).toEqual(["climate.den", "sensor.hall_temp"]);
  });
});

describe("a washer or a dryer", () => {
  const STATES = {
    "sensor.washer": "run",
    "sensor.washer_job": ["rinse"] as const,
    "sensor.washer_done": "2026-01-01T13:30:00Z",
  };
  const washer = {
    type: "appliance",
    entity: "sensor.washer",
    at: AT,
    entities: { job_state: "sensor.washer_job", completion_time: "sensor.washer_done" },
  };

  it("shows its time left, its phase and when it is ready while it runs", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    const m = await mount(tabOf([{ ...washer, name: "Washer" }]), STATES);
    m.card._drawApps();
    const t = find(m.card, ".tmp.app");
    expect(t.querySelector(".v")?.textContent).toBe("1:30");
    expect(t.querySelector<HTMLElement>(".ph")?.textContent).toBe("rinse");
    const tl = t.querySelector<HTMLElement>(".tl");
    expect(tl?.textContent).toMatch(/^Ready /);
    expect(tl?.hidden).toBe(false);
    expect(t.classList.contains("running")).toBe(true);
    expect(t.title).toBe("Washer · 1:30 · rinse");
  });

  it("hides the phase and the ready time it does not have, and is named by its device", async () => {
    const m = await mount(tabOf([{ ...washer, kind: "dryer" }]), { "sensor.washer": "off" });
    m.card.hass = fakeHass(
      { "sensor.washer": "unavailable" },
      {
        entities: { "sensor.washer": { device_id: "dev1" } },
        devices: { dev1: { name: "Tumbler" } },
      },
    );
    m.card._drawApps();
    const t = find(m.card, ".tmp.app");
    expect(t.querySelector<HTMLElement>(".ph")?.hidden).toBe(true);
    expect(t.querySelector<HTMLElement>(".tl")?.hidden).toBe(true);
    expect(t.classList.contains("unavailable")).toBe(true);
    expect(t.title).toBe("Tumbler · Unavailable");
    // the count of things per device is kept while the registry stays the same
    m.card._drawApps();
    expect(t.title).toBe("Tumbler · Unavailable");
  });

  it("opens its window when the YAML gives one, else its device", async () => {
    const m = await mount(
      tabOf([
        { ...washer, window: "laundry" },
        { type: "appliance", entity: "sensor.dryer", at: [0.2, 0.2] },
      ]),
      { "sensor.washer": "off", "sensor.dryer": "off" },
    );
    const win = vi.spyOn(m.card, "_openWindow").mockResolvedValue();
    const device = vi.spyOn(m.card, "_openDevice").mockReturnValue();
    const [w, d] = findAll(m.card, ".tmp.app");
    if (!w || !d) throw new Error("no appliances");
    w.click();
    key(d, "Enter");
    key(d, "x");
    expect(win).toHaveBeenCalledWith("laundry", "sensor.washer");
    expect(device).toHaveBeenCalledTimes(1);
    expect(device).toHaveBeenCalledWith("sensor.dryer");
  });

  it("names its entities as the YAML does", async () => {
    const m = await mount(tabOf([washer]), { "sensor.washer": "off" });
    const it0 = m.card._apps[0]?.it;
    if (!it0) throw new Error("no appliance");
    expect(m.card._appIds(it0)).toEqual({
      state: "sensor.washer",
      job: "sensor.washer_job",
      done: "sensor.washer_done",
    });
  });
});

describe("a motion sensor on the house", () => {
  it("opens its window on a tap and Home Assistant's dialog on a hold", async () => {
    const m = await mount(tabOf([{ type: "motion", occupancy: "binary_sensor.hall", at: AT }]), {
      "binary_sensor.hall": "on",
    });
    const ids = moreInfos(m.card);
    const open = vi.spyOn(m.card, "_openMotion").mockResolvedValue();
    const el = find(m.card, ".mot");
    tap(el);
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ occupancy: "binary_sensor.hall" }));
    vi.useFakeTimers();
    hold(el);
    expect(ids).toEqual(["binary_sensor.hall"]);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("with tap more-info opens Home Assistant's dialog on a tap", async () => {
    const m = await mount(
      tabOf([
        {
          type: "motion",
          occupancy: "binary_sensor.hall",
          at: AT,
          tap_action: { action: "more-info" },
        },
      ]),
      { "binary_sensor.hall": "off" },
    );
    const ids = moreInfos(m.card);
    tap(find(m.card, ".mot"));
    expect(ids).toEqual(["binary_sensor.hall"]);
  });

  it("with a hold_action does it on a hold instead of Home Assistant's dialog", async () => {
    const m = await mount(
      tabOf([
        {
          type: "motion",
          occupancy: "binary_sensor.hall",
          at: AT,
          hold_action: { action: "more-info", entity: "light.hall" },
        },
      ]),
      { "binary_sensor.hall": "off" },
    );
    const ids = moreInfos(m.card);
    vi.useFakeTimers();
    hold(find(m.card, ".mot"));
    expect(ids).toEqual(["light.hall"]);
  });
});

describe("since when a thing has had its state", () => {
  it("is said for an entity by its id, by its state, and for the latest of several", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    const m = await mount(tabOf([]), { "light.a": "on", "light.b": "off" });
    expect(m.card._sinceText("light.a")).toMatch(/^since /);
    expect(m.card._sinceText(m.hass.states["light.b"])).toMatch(/^since /);
    expect(m.card._sinceText(null)).toBe("");
    expect(m.card._sinceOf(["light.a", "light.none"])).toMatch(/^since /);
    expect(m.card._devUses("dev.none")).toBe(0);
  });

  it("is not said, and no device counted, without Home Assistant", () => {
    const card = new HouseViewCard();
    expect(card._sinceText("light.a")).toBe("");
    expect(card._devUses("dev1")).toBe(0);
    card._drawApps();
    expect(card._itemOf("light.a")).toBeUndefined();
  });
});

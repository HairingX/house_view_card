import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "../fixtures/card.ts";
import { fakeHass, type StateSpec } from "../fixtures/hass.ts";
import { find, findAll, moreInfos, tabOf } from "../fixtures/markers.ts";
import { mountRooms, CONFIG as ROOMS_CONFIG, STATES as ROOM_STATES } from "../fixtures/rooms.ts";
import { HouseViewCard } from "../../src/ui/card.ts";
import type { Warning } from "../../src/model/warnings.ts";

const PUMP = { entity: "switch.pump", name: "Pump running", critical: true, at: [0.2, 0.2] };
const TANK = { entity: "sensor.tank", below: 10, name: "Tank low", at: [0.2, 0.2] };
const DOOR = { entity: "binary_sensor.door", info: true, name: "Door open" };
const HEATER = {
  entity: "switch.heater",
  name: "Heater on",
  done: "input_boolean.heater_done",
  at: [0.7, 0.7],
};

const STATES: Record<string, StateSpec> = {
  "switch.pump": "on",
  "sensor.tank": "5",
  "binary_sensor.door": "on",
  "switch.heater": "on",
  "input_boolean.heater_done": "off",
};

const ITEMS = [
  { type: "entity", entity: "switch.pump", at: [0.3, 0.3] },
  { type: "entity", entity: "sensor.tank", at: [0.4, 0.4] },
  { type: "entity", entity: "sensor.calm", at: [0.5, 0.5] },
];

async function house(
  rules: unknown[],
  ui: Record<string, unknown> = {},
  states: Record<string, StateSpec> = STATES,
  more: Record<string, unknown> = {},
) {
  const m = await mount(
    { ...tabOf(ITEMS), warnings: { rules }, ui: { warnings: ui }, ...more },
    states,
  );
  return m;
}

/** Shows the list as on a tablet, wide enough for it. */
function wide(card: HouseViewCard): void {
  card._compact = false;
  card._warnKey = undefined;
  card._renderWarnings();
}

const texts = (els: HTMLElement[]): (string | null)[] => els.map((e) => e.textContent);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the warnings at the side", () => {
  it("are folded into one badge on a phone, which opens the list of all", async () => {
    const m = await house([PUMP, TANK, DOOR]);
    m.card._compact = true;
    m.card._warnKey = undefined;
    m.card._renderWarnings();
    const badge = find(m.card, ".warn .wbadge");
    expect(badge.classList.contains("crit")).toBe(true);
    expect(badge.getAttribute("aria-label")).toBe("3 warnings");
    expect(badge.title).toBe("Pump running\nTank low\nDoor open");
    expect(badge.textContent).toBe("!3");
    badge.click();
    expect(find(m.card, ".sheet h3").textContent).toContain("Warnings (3)");
    expect(texts(findAll(m.card, ".sheet .warnall .txt"))).toEqual([
      "Pump running",
      "Tank low",
      "Door open",
    ]);
  });

  it("are listed on a tablet, as many as ui.warnings.max, the rest behind a button", async () => {
    const m = await house([PUMP, TANK, DOOR], { max: 2 });
    wide(m.card);
    const btns = findAll(m.card, ".warn > button");
    expect(btns.map((b) => b.className)).toEqual(["crit", "", "", "wfold"]);
    expect(btns[2]?.textContent).toBe("+1 more");
    btns[2]?.click();
    expect(find(m.card, ".sheet h3").textContent).toContain("Warnings (3)");
  });

  it("fold into a badge that unfolds them again, and a new warning unfolds them", async () => {
    const m = await house([PUMP, TANK]);
    wide(m.card);
    const folded = (): boolean => find(m.card, ".warn").classList.contains("folded");
    find(m.card, ".warn .wfold").click();
    expect(folded()).toBe(true);
    find(m.card, ".warn .wbadge").click();
    expect(folded()).toBe(false);
    find(m.card, ".warn .wfold").click();
    m.set({ "switch.pump": "off" });
    expect(folded()).toBe(true);
    expect(find(m.card, ".warn .wbadge").getAttribute("aria-label")).toBe("1 warnings");
    m.set({ "switch.pump": "on" });
    expect(folded()).toBe(false);
  });

  it("are listed on a phone too when ui.warnings.collapse is open, and still fold", async () => {
    const m = await house([PUMP, TANK], { collapse: "open" });
    m.card._compact = true;
    m.card._warnKey = undefined;
    m.card._renderWarnings();
    const folded = (): boolean => find(m.card, ".warn").classList.contains("folded");
    expect(folded()).toBe(false);
    expect(texts(findAll(m.card, ".warn .txt"))).toEqual(["Pump running", "Tank low"]);
    find(m.card, ".warn .wfold").click();
    expect(folded()).toBe(true);
  });

  it("are folded at the start when ui.warnings.collapse is closed, the badge grey or plain", async () => {
    const grey = await house([DOOR], { collapse: "closed" });
    wide(grey.card);
    expect(find(grey.card, ".warn .wbadge").className).toBe("wbadge off");
    const plain = await house([TANK], { collapse: "closed" });
    wide(plain.card);
    expect(find(plain.card, ".warn .wbadge").className).toBe("wbadge ");
  });

  it("show nothing when there is nothing to warn about", async () => {
    const m = await house([PUMP], {}, { "switch.pump": "off" });
    expect(find(m.card, ".warn").children).toHaveLength(0);
    wide(m.card);
    expect(find(m.card, ".warn").children).toHaveLength(0);
  });

  it("colour the markers they are about: red for critical, yellow for the rest", async () => {
    const m = await mount(
      {
        ...tabOf([...ITEMS, { type: "cover_room", id: "living", at: [0.9, 0.1] }]),
        warnings: [PUMP, TANK],
      },
      STATES,
    );
    const [pump, tank, calm] = findAll(m.card, "button.ent");
    expect(pump?.classList.contains("wr")).toBe(true);
    expect(tank?.classList.contains("wy")).toBe(true);
    expect(calm?.classList.contains("wr")).toBe(false);
    expect(calm?.classList.contains("wy")).toBe(false);
  });

  it("are worked out again only when an entity that matters changes", async () => {
    const m = await house([PUMP]);
    const spy = vi.spyOn(m.card, "_warnings");
    m.card._renderWarnings();
    expect(spy).not.toHaveBeenCalled();
    m.set({ "sensor.unrelated": "1" });
    m.card._renderWarnings();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("are drawn when a rule's time has come", async () => {
    const m = await house(
      [{ ...TANK, entity: "switch.pump", below: undefined, for: 5 }],
      {},
      {
        "switch.pump": "on",
      },
    );
    vi.useFakeTimers({ now: Date.parse("2026-01-01T00:02:00Z") });
    wide(m.card);
    expect(findAll(m.card, ".warn .txt")).toHaveLength(0);
    vi.advanceTimersByTime(3 * 60000 + 100);
    expect(texts(findAll(m.card, ".warn .txt"))).toEqual(["Tank low"]);
  });

  it("are cleared when Home Assistant is gone", async () => {
    const m = await house([PUMP]);
    wide(m.card);
    m.card._hass = undefined;
    m.card._renderWarnings();
    expect(find(m.card, ".warn").children).toHaveLength(0);
  });

  it("are worked out when asked for outside of drawing them", async () => {
    const m = await house([PUMP]);
    m.card._wDue = undefined;
    expect(m.card._warnings().map((x) => x.text)).toEqual(["Pump running"]);
  });

  it("are not drawn before the card is built, nor without Home Assistant", () => {
    const card = new HouseViewCard();
    card._renderWarnings();
    expect(card._warnings()).toEqual([]);
    expect(card._excluded("light.a", {})).toBe(false);
    card._renderMotion();
    expect(card._wpins).toEqual([]);
  });
});

describe("a warning tapped", () => {
  it("in a list too narrow for it opens the list of all", async () => {
    const m = await house([PUMP]);
    wide(m.card);
    const open = vi.spyOn(m.card, "_warnOpen");
    const b = find(m.card, ".warn > button.crit");
    const t = b.querySelector(".txt");
    if (!t) throw new Error("no text");
    Object.defineProperty(t, "scrollWidth", { value: 300 });
    Object.defineProperty(t, "clientWidth", { value: 100 });
    b.click();
    expect(find(m.card, ".sheet h3").textContent).toContain("Warnings (1)");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens the bins for the bins, the done switch for a rule with one, else its thing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 1, 12, 0));
    const m = await mount(
      {
        ...tabOf([...ITEMS, { type: "waste", at: [0.9, 0.9], bins: ["sensor.bin"] }]),
        warnings: [
          { ...HEATER, at: undefined },
          { ...TANK, at: undefined },
        ],
      },
      { ...STATES, "sensor.bin": "1" },
    );
    wide(m.card);
    const waste = vi.spyOn(m.card, "_wasteSheet");
    const done = vi.spyOn(m.card, "_doneSheet");
    const open = vi.spyOn(m.card, "_warnOpen").mockReturnValue();
    const btns = findAll(m.card, ".warn > button:not(.wfold)");
    expect(texts(btns.map((b) => b.querySelector<HTMLElement>(".txt") ?? b))).toEqual([
      "Bins tomorrow: sensor.bin",
      "Heater on",
      "Tank low",
    ]);
    for (const b of btns) b.click();
    expect(waste).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("what a warning opens", () => {
  const w = (more: Partial<Warning>): Warning => ({
    rank: 0,
    crit: false,
    icon: "mdi:alert",
    text: "Pump running",
    id: "switch.pump",
    ...more,
  });

  async function setup() {
    const m = await house([]);
    m.card.hass = fakeHass(STATES, { entities: { "switch.pump": { device_id: "dev1" } } });
    const win = vi.spyOn(m.card, "_openWindow").mockResolvedValue();
    const device = vi.spyOn(m.card, "_openDevice").mockReturnValue();
    const drill = vi.spyOn(m.card, "_drill");
    return { m, win, device, drill, ids: moreInfos(m.card) };
  }

  it("is the window its rule names", async () => {
    const s = await setup();
    s.m.card._warnOpen(w({ window: "pool" }));
    expect(s.win).toHaveBeenCalledWith("pool", "switch.pump");
    expect(s.drill).toHaveBeenCalledTimes(1);
  });

  it("is its whole device", async () => {
    const s = await setup();
    s.m.card._warnOpen(w({}));
    expect(s.device).toHaveBeenCalledWith("switch.pump");
    expect(s.drill).toHaveBeenCalledTimes(1);
  });

  it("is Home Assistant's dialog for tap_action more-info, a thing with no device, or none", async () => {
    const s = await setup();
    s.m.card._warnOpen(w({ tap_action: { action: "more-info" } }));
    s.m.card._warnOpen(w({ id: "switch.loose" }));
    s.m.card._warnOpen(w({ id: undefined }));
    expect(s.ids).toEqual(["switch.pump", "switch.loose"]);
    expect(s.device).not.toHaveBeenCalled();
  });

  it("is its tap_action when it has one, with its window for action window", async () => {
    const s = await setup();
    const win = vi.spyOn(s.m.card, "_openWindow").mockResolvedValue(undefined);
    s.m.card._warnOpen(w({ tap_action: { action: "window" }, window: "pool" }));
    expect(win).toHaveBeenCalledWith("pool", "switch.pump");
    expect(s.device).not.toHaveBeenCalled();
  });

  it("without Home Assistant is its dialog", async () => {
    const s = await setup();
    s.m.card._hass = undefined;
    s.m.card._warnOpen(w({}));
    expect(s.ids).toEqual(["switch.pump"]);
  });
});

describe("the done switch of a warning", () => {
  const w = (doneState: boolean): Warning => ({
    rank: 0,
    crit: false,
    icon: "mdi:alert",
    text: doneState ? "Heater on ✓" : "Heater on",
    id: "switch.heater",
    done: "input_boolean.heater_done",
    doneState,
  });

  it("marks it done, and closes a moment later", async () => {
    const m = await house([]);
    vi.useFakeTimers();
    const ok = vi.spyOn(m.card, "_ok");
    m.card._doneSheet(w(false));
    expect(find(m.card, ".sheet h3").textContent).toContain("Heater on");
    const b = find(m.card, ".sheet .donebtn");
    expect(b.classList.contains("on")).toBe(false);
    expect(b.textContent).toContain("Mark as done");
    b.click();
    expect(ok).toHaveBeenCalledWith(b);
    expect(m.hass.calls).toEqual([
      {
        domain: "input_boolean",
        service: "turn_on",
        data: { entity_id: "input_boolean.heater_done" },
      },
    ]);
    vi.advanceTimersByTime(699);
    expect(findAll(m.card, ".sheet")).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(findAll(m.card, ".sheet")).toHaveLength(0);
  });

  it("marks it not done after all, and opens its details", async () => {
    const m = await house([]);
    const open = vi.spyOn(m.card, "_warnOpen").mockReturnValue();
    m.card._doneSheet(w(true));
    expect(find(m.card, ".sheet h3").textContent).not.toContain("✓");
    const b = find(m.card, ".sheet .donebtn");
    expect(b.classList.contains("on")).toBe(true);
    expect(b.textContent).toContain("Not done after all");
    b.click();
    expect(m.hass.calls[0]?.service).toBe("turn_off");
    find(m.card, ".sheet button.room").click();
    expect(open).toHaveBeenCalledWith(w(true));
  });
});

describe("the pins on the house", () => {
  it("are one per place, the count of those at it, only one that asks for something tappable", async () => {
    const m = await house([PUMP, TANK, HEATER]);
    const pins = findAll(m.card, ".wpin");
    expect(pins.map((p) => [p.tagName, p.className])).toEqual([
      ["DIV", "wpin crit ind"],
      ["BUTTON", "wpin"],
    ]);
    expect(pins[0]?.title).toBe("Pump running\nTank low");
    expect(pins[0]?.querySelector(".pcnt")?.textContent).toBe("2");
    expect(pins[1]?.textContent).toBe("!");
    const done = vi.spyOn(m.card, "_doneSheet");
    pins[1]?.click();
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ text: "Heater on" }));
  });

  it("of several warnings that ask for something open a list of them", async () => {
    const m = await house([
      { ...HEATER, at: [0.2, 0.2] },
      { ...DOOR, at: [0.2, 0.2] },
    ]);
    const pin = find(m.card, ".wpin");
    expect(pin.className).toBe("wpin");
    pin.click();
    expect(find(m.card, ".sheet h3").textContent).toContain("Here (2)");
    expect(texts(findAll(m.card, ".sheet .warnall .txt"))).toEqual(["Heater on", "Door open"]);
  });

  it("are grey for what does not answer, and shown on a tab of warning pins", async () => {
    const m = await mount(
      {
        tabs: [
          {
            id: "home",
            name: "Home",
            items: [
              { type: "entity", entity: "switch.gone", at: [0.6, 0.6] },
              { type: "climate", climate: "climate.gone", at: [0.8, 0.8] },
              { type: "warning_pins" },
            ],
          },
        ],
        warnings: { rules: [{ ...DOOR, at: [0.1, 0.1] }], placed: true },
      },
      { "switch.gone": "unavailable", "climate.gone": "unavailable", "binary_sensor.door": "on" },
    );
    const pins = findAll(m.card, ".wpin");
    expect(pins.map((p) => p.className)).toEqual([
      "wpin off ind vis",
      "wpin off ind vis",
      "wpin off ind vis",
    ]);
    expect(pins[2]?.title).toBe("climate.gone unavailable");
    expect(pins[1]?.title).toBe("switch.gone unavailable");
    expect(pins[1]?.textContent).toBe("!");
  });
});

describe("a room's warnings", () => {
  it("are listed in its panel: what is in its area", async () => {
    const { card, give } = await mountRooms(
      { ...ROOMS_CONFIG, warnings: [{ entity: "switch.fridge", name: "Fridge on" }] },
      ROOM_STATES,
    );
    const kitchen = card._rooms?.find((r) => r.id === "kitchen");
    if (!kitchen) throw new Error("no kitchen");
    card._openRoom(kitchen, true);
    card._renderRoomWarn();
    expect(find(card, ".rpanel .rwarn h4").textContent).toBe("Warning");
    const first = find(card, ".rpanel .rwarn .warnall button");
    card._renderRoomWarn0();
    expect(find(card, ".rpanel .rwarn .warnall button")).toBe(first);
    give({
      "switch.fridge": "on",
      "sensor.fridge_temp": ["4", { friendly_name: "Fridge temperature" }],
    });
    card._renderRoomWarn([
      ...card._warnList,
      { rank: 1, crit: true, icon: "mdi:alert", text: "Fridge warm", id: "sensor.fridge_temp" },
    ]);
    expect(find(card, ".rpanel .rwarn h4").textContent).toBe("Warnings (2)");
    card._renderRoomWarn([]);
    expect(find(card, ".rpanel .rwarn").textContent).toBe("");
  });

  it("are not listed while no room is open", async () => {
    const { card } = await mountRooms();
    card._renderRoomWarn0([]);
    expect(card._rwKey).toBeNull();
  });
});

describe("a motion sensor's marker", () => {
  it("shows whether it sees someone, and is named by its thing", async () => {
    const m = await mount(
      tabOf([
        { type: "motion", occupancy: "binary_sensor.hall", at: [0.5, 0.5], name: "Hall" },
        { type: "motion", occupancy: "binary_sensor.den", at: [0.2, 0.2] },
      ]),
      { "binary_sensor.hall": "on", "binary_sensor.den": "unavailable" },
    );
    m.card._renderMotion();
    const [hall, den] = findAll(m.card, ".mot");
    expect(hall?.classList.contains("occ")).toBe(true);
    expect(hall?.title).toBe("Hall");
    expect(den?.classList.contains("unavailable")).toBe(true);
    const text = hall?.querySelector(".t")?.textContent;
    m.card._renderMotion();
    expect(hall?.querySelector(".t")?.textContent).toBe(text);
  });
});

describe("the warnings' settings", () => {
  it("are given with their defaults", async () => {
    const off = await house([PUMP]);
    expect(off.card._warnCfg()).toEqual({
      rules: [PUMP],
      un: { enabled: false },
      bat: { enabled: false, threshold: 20 },
      missing: false,
      placed: false,
    });
    const on = await mount({
      ...tabOf([]),
      warnings: { battery: { below: 15 }, offline: true, missing: true },
    });
    expect(on.card._warnCfg()).toMatchObject({
      un: { enabled: true, after_minutes: 10 },
      bat: { enabled: true, threshold: 15, below: 15 },
      missing: true,
    });
  });

  it("know what the card shows, once worked out", async () => {
    const m = await house([PUMP]);
    const refs = m.card._referenced();
    expect(refs).toContain("switch.pump");
    expect(m.card._referenced()).toBe(refs);
    expect(m.card._excluded("switch.pump", { exclude: ["switch.pump"] })).toBe(true);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HouseView } from "../../src/ui/card.ts";
import type { Room } from "../../src/ui/types.ts";
import { settle } from "../fixtures/card.ts";
import { CONFIG, mountRooms } from "../fixtures/rooms.ts";

const room = (card: HouseView, id: string): Room => {
  const r = card.rooms.list?.find((x) => x.id === id);
  if (!r) throw new Error(`no room ${id}`);
  return r;
};

/** The address, as it stands, after the steps of a tap have run. */
async function hash(): Promise<string> {
  await settle();
  return location.hash;
}

beforeEach(() => {
  history.replaceState(null, "", "/lovelace/house");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.textContent = "";
});

describe("the address", () => {
  it("names the open room and the open window, one step back each", async () => {
    const { card } = await mountRooms();
    const push = vi.spyOn(history, "pushState");
    card.rooms.open(room(card, "kitchen"), true);
    expect(await hash()).toBe("#hv-room=kitchen");
    expect(history.state).toEqual({ hv: 1, hvN: 1 });
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.warnings.sheet();
    expect(await hash()).toBe("#hv-room=kitchen&hv-window=warnings");
    expect(history.state).toEqual({ hv: 1, hvN: 2 });
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("makes one step of the steps of one tap", async () => {
    const { card } = await mountRooms();
    const push = vi.spyOn(history, "pushState");
    card.rooms.open(room(card, "kitchen"), true);
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.warnings.sheet();
    expect(await hash()).toBe("#hv-room=kitchen&hv-window=warnings");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("takes back the steps the card added on the way out, and keeps the address it is going to", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    await hash();
    const go = vi.spyOn(history, "go").mockImplementation(() => undefined);
    card.rooms.close();
    await settle();
    expect(go).toHaveBeenCalledWith(-1);
    expect(card._navGoing).toBe(true);
    // a step meanwhile waits until the way back has landed
    card._syncNav();
    expect(card._navAgain).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    const sync = vi.spyOn(card, "_syncNav");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(location.hash).toBe("");
    expect(card._navGoing).toBe(false);
    expect(card._navAgain).toBe(false);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("lands where it was going without changing the address where it is there already", async () => {
    const { card } = await mountRooms();
    const replace = vi.spyOn(history, "replaceState");
    card._popSkip = location.href;
    card._navGoing = true;
    card._onPop();
    expect(replace).not.toHaveBeenCalled();
    expect(card._navGoing).toBe(false);
  });

  it("counts from nothing where its own step does not say how deep it is", async () => {
    const { card } = await mountRooms();
    history.replaceState({ hv: 1 }, "", "#");
    const push = vi.spyOn(history, "pushState");
    card.rooms.open(room(card, "kitchen"), true);
    expect(await hash()).toBe("#hv-room=kitchen");
    expect(push).toHaveBeenCalledWith(
      { hv: 1, hvN: 1 },
      "",
      `${location.origin}/lovelace/house#hv-room=kitchen`,
    );
  });

  it("swaps one room for another at the same depth", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    await hash();
    const push = vi.spyOn(history, "pushState");
    card.rooms.close();
    card.rooms.open(room(card, "hall"), true);
    expect(await hash()).toBe("#hv-room=hall");
    expect(push).not.toHaveBeenCalled();
    expect(history.state).toEqual({ hv: 1, hvN: 1 });
  });

  it("keeps Home Assistant's own step where the card added none", async () => {
    const { card } = await mountRooms();
    history.replaceState({ dialog: 1 }, "", "#hv-room=kitchen");
    card._syncNav();
    expect(location.hash).toBe("");
    expect(history.state).toEqual({ dialog: 1 });
  });

  it("keeps what else the address holds, and reads only its own part of it", async () => {
    const { card } = await mountRooms();
    history.replaceState(null, "", "#edit=1&room=other");
    card.rooms.open(room(card, "kitchen"), true);
    expect(await hash()).toBe("#edit=1&room=other&hv-room=kitchen");
    card.rooms.leave();
    expect(await hash()).toBe("#edit=1&room=other");
    expect(card._navParse()).toEqual({ room: null, sheet: null });
  });

  it("is left alone where it says what is open already", async () => {
    const { card } = await mountRooms();
    history.replaceState({ hv: 1, hvN: 1 }, "", "#hv-room=kitchen");
    card.rooms.current = room(card, "kitchen");
    const replace = vi.spyOn(history, "replaceState");
    card._syncNav();
    expect(replace).not.toHaveBeenCalled();
  });

  it("is left alone by a card that has not drawn its house or has left the page", async () => {
    const replace = vi.spyOn(history, "replaceState");
    const fresh = new HouseView();
    fresh._syncNav();
    fresh.rooms.list = [];
    fresh._fromUrl(false);
    const { card } = await mountRooms();
    card.remove();
    history.replaceState(null, "", "#hv-room=kitchen");
    replace.mockClear();
    card._syncNav();
    expect(replace).not.toHaveBeenCalled();
    expect(location.hash).toBe("#hv-room=kitchen");
  });

  it("reads the room and the window", async () => {
    const { card } = await mountRooms();
    history.replaceState(null, "", "#hv-room=kitchen&hv-window=warnings");
    expect(card._navParse()).toEqual({ room: "kitchen", sheet: "warnings" });
  });
});

describe("coming back by the address", () => {
  it("opens the room it names, in place of the one open", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    history.replaceState(null, "", "#hv-room=hall");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(card.rooms.current?.id).toBe("hall");
  });

  it("opens the room it names on the plan", async () => {
    const { card } = await mountRooms();
    history.replaceState(null, "", "#hv-room=kitchen");
    card._onPop();
    expect(card.rooms.current?.id).toBe("kitchen");
  });

  it("leaves the room and closes the window it no longer names", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.warnings.sheet();
    history.replaceState(null, "", "#");
    card._onPop();
    expect(card.rooms.current).toBeNull();
    expect(card._sheetEl).toBeNull();
  });

  it("closes the window it no longer names, and leaves a room it never opened", async () => {
    const { card } = await mountRooms();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.warnings.sheet();
    history.replaceState(null, "", "#hv-room=attic");
    card._onPop();
    expect(card.rooms.current).toBeNull();
    expect(card._sheetEl).toBeNull();
  });

  it("opens the window it names, and not one open already", async () => {
    const { card } = await mountRooms();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    const open = vi.spyOn(card, "_openKey");
    history.replaceState(null, "", "#hv-window=warnings");
    card._onPop();
    expect(card._sheetKey).toBe("warnings");
    card._onPop();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("follows Home Assistant's own navigation on this dashboard's page only, and not while stepping back", async () => {
    const { card } = await mountRooms();
    const from = vi.spyOn(card, "_fromUrl");
    window.dispatchEvent(new Event("location-changed"));
    expect(from).toHaveBeenCalledWith(false);
    from.mockClear();
    card._navGoing = true;
    card._onNavigate();
    card._navGoing = false;
    history.replaceState(null, "", "/lovelace/other");
    card._onNavigate();
    expect(from).not.toHaveBeenCalled();
  });

  it("does nothing on a card without rooms", async () => {
    const { card } = await mountRooms({ ...CONFIG, rooms: [] });
    history.replaceState(null, "", "#hv-window=warnings");
    card.rooms.list = undefined;
    card._fromUrl(false);
    expect(card._sheetEl).toBeNull();
  });
});

describe("a window opened again by its key", () => {
  it("is the window of that name, on its tab", async () => {
    const { card } = await mountRooms({ ...CONFIG, windows: { washer: { title: "Washer" } } });
    const open = vi.spyOn(card, "_openWindow").mockResolvedValue(undefined);
    card._openKey("window:washer");
    card._openKey("window:washer:program");
    card._openKey("window:dryer");
    expect(open.mock.calls).toEqual([
      ["washer", null, undefined],
      ["washer", null, "program"],
    ]);
  });

  it("is the charging window, for the charger or a car", async () => {
    const { card } = await mountRooms({ ...CONFIG, ev: { cars: [] } });
    const ev = vi.spyOn(card.ev, "sheet").mockResolvedValue(undefined);
    card._openKey("ev:charger");
    card._openKey("ev:1");
    expect(ev.mock.calls).toEqual([["charger"], [1]]);
    document.body.textContent = "";
    const without = await mountRooms();
    const none = vi.spyOn(without.card.ev, "sheet");
    without.card._openKey("ev:charger");
    expect(none).not.toHaveBeenCalled();
  });

  it("is a device's window or its history, where it has a state", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            {
              type: "entity",
              entity: "sensor.fridge_temp",
              at: [0.3, 0.3],
              history: true,
              tap_action: { action: "turn-on" },
            },
            { type: "entity", entity: "switch.fridge", at: [0.3, 0.4] },
          ],
        },
      ],
    });
    const device = vi.spyOn(card.device, "open").mockImplementation(() => undefined);
    const hist = vi.spyOn(card, "_openHistory").mockResolvedValue(undefined);
    card._openKey("device:switch.fridge");
    card._openKey("device:switch.gone");
    card._openKey("history:sensor.fridge_temp");
    card._openKey("history:switch.fridge");
    card._openKey("history:switch.gone");
    expect(device.mock.calls).toEqual([["switch.fridge"], ["switch.fridge"]]);
    expect(hist).toHaveBeenCalledTimes(1);
    expect(hist.mock.calls[0]?.[0]).toBe("sensor.fridge_temp");
    expect(hist.mock.calls[0]?.[2]).toBe(true);
  });

  it("is a room's motion, by its occupancy or one of its sensors", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            {
              type: "motion",
              occupancy: "binary_sensor.occupied",
              sensors: [{ entity: "binary_sensor.pir" }],
              at: [0.3, 0.3],
            },
          ],
        },
      ],
    });
    const motion = vi.spyOn(card, "_openMotion").mockResolvedValue(undefined);
    card._openKey("motion:binary_sensor.occupied");
    card._openKey("motion:binary_sensor.pir");
    card._openKey("motion:binary_sensor.other");
    expect(motion).toHaveBeenCalledTimes(2);
  });

  it("is a thermostat's window, by its climate or its temperature, on its tab", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        {
          id: "lights",
          name: "Lights",
          items: [
            { type: "climate", climate: "climate.k", temperature: "sensor.k_temp", at: [0.3, 0.3] },
          ],
        },
      ],
    });
    const climate = vi.spyOn(card, "_openClimate").mockResolvedValue(undefined);
    card._openKey("climate:climate.k:week");
    card._openKey("climate:sensor.k_temp");
    card._openKey("climate:climate.other");
    expect(climate.mock.calls.map((c) => c[1])).toEqual(["week", undefined]);
  });

  it("is a room's scenes, or its lamps", async () => {
    const { card } = await mountRooms({
      ...CONFIG,
      tabs: [
        ...CONFIG.tabs,
        {
          id: "covers",
          name: "Covers",
          items: [{ type: "cover_room", id: "living", at: [0.2, 0.2] }],
        },
      ],
    });
    const scenes = vi.spyOn(card.covers, "sceneSheet").mockImplementation(() => undefined);
    const lamps = vi.spyOn(card.rooms, "openLights").mockResolvedValue(undefined);
    card._openKey("scenes:living");
    card._openKey("scenes:attic");
    card._openKey("lights:kitchen");
    card._openKey("lights:attic");
    expect(scenes.mock.calls.map((c) => c[0].id)).toEqual(["living"]);
    expect(lamps.mock.calls.map((c) => c[0].id)).toEqual(["kitchen"]);
  });

  it("is the warnings, while there are any", async () => {
    const { card } = await mountRooms();
    const warn = vi.spyOn(card.warnings, "sheet");
    card._openKey("warnings");
    expect(warn).not.toHaveBeenCalled();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card._openKey("warnings");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

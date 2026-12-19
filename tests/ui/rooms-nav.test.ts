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
    // a step meanwhile waits until the way back has landed
    card.address.sync();
    expect(go).toHaveBeenCalledTimes(1);
    const sync = vi.spyOn(card.address, "sync");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(location.hash).toBe("");
    expect(sync).toHaveBeenCalledTimes(1);
    const follow = vi.spyOn(card.address, "follow");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.dispatchEvent(new Event("location-changed"));
    expect(follow).toHaveBeenCalledTimes(2);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("lands where it was going without changing the address where it is there already", async () => {
    const { card } = await mountRooms();
    card.rooms.open(room(card, "kitchen"), true);
    await hash();
    vi.spyOn(history, "go").mockImplementation(() => undefined);
    card.rooms.close();
    await settle();
    history.replaceState(null, "", "/lovelace/house");
    const replace = vi.spyOn(history, "replaceState");
    const follow = vi.spyOn(card.address, "follow");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(replace).not.toHaveBeenCalled();
    expect(follow).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("location-changed"));
    expect(follow).toHaveBeenCalledTimes(1);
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
    card.address.sync();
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
  });

  it("is left alone where it says what is open already", async () => {
    const { card } = await mountRooms();
    history.replaceState({ hv: 1, hvN: 1 }, "", "#hv-room=kitchen");
    card.rooms.current = room(card, "kitchen");
    const replace = vi.spyOn(history, "replaceState");
    card.address.sync();
    expect(replace).not.toHaveBeenCalled();
  });

  it("is left alone by a card that has not drawn its house or has left the page", async () => {
    const replace = vi.spyOn(history, "replaceState");
    const fresh = new HouseView();
    fresh.address.sync();
    fresh.rooms.list = [];
    fresh.address.follow(false);
    const { card } = await mountRooms();
    card.remove();
    history.replaceState(null, "", "#hv-room=kitchen");
    replace.mockClear();
    card.address.sync();
    expect(replace).not.toHaveBeenCalled();
    expect(location.hash).toBe("#hv-room=kitchen");
  });

  it("opens the room and the window in it", async () => {
    const { card } = await mountRooms();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    history.replaceState(null, "", "#hv-room=kitchen&hv-window=warnings");
    card.address.follow(true);
    expect(card.rooms.current?.id).toBe("kitchen");
    expect(card.windows.key).toBe("warnings");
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
    card.address.onPop();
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
    card.address.onPop();
    expect(card.rooms.current).toBeNull();
    expect(card.windows.el).toBeNull();
  });

  it("closes the window it no longer names, and leaves a room it never opened", async () => {
    const { card } = await mountRooms();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.warnings.sheet();
    history.replaceState(null, "", "#hv-room=attic");
    card.address.onPop();
    expect(card.rooms.current).toBeNull();
    expect(card.windows.el).toBeNull();
  });

  it("opens the window it names, and not one open already", async () => {
    const { card } = await mountRooms();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    const open = vi.spyOn(card.address, "open");
    history.replaceState(null, "", "#hv-window=warnings");
    card.address.onPop();
    expect(card.windows.key).toBe("warnings");
    card.address.onPop();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("follows Home Assistant's own navigation on this dashboard's page only, and not while stepping back", async () => {
    const { card } = await mountRooms();
    const from = vi.spyOn(card.address, "follow");
    window.dispatchEvent(new Event("location-changed"));
    expect(from).toHaveBeenCalledWith(false);
    card.rooms.open(room(card, "kitchen"), true);
    await hash();
    vi.spyOn(history, "go").mockImplementation(() => undefined);
    card.rooms.close();
    await settle();
    from.mockClear();
    card.address.onNavigate();
    window.dispatchEvent(new PopStateEvent("popstate"));
    history.replaceState(null, "", "/lovelace/other");
    card.address.onNavigate();
    expect(from).not.toHaveBeenCalled();
  });

  it("does nothing on a card without rooms", async () => {
    const { card } = await mountRooms({ ...CONFIG, rooms: [] });
    history.replaceState(null, "", "#hv-window=warnings");
    card.rooms.list = undefined;
    card.address.follow(false);
    expect(card.windows.el).toBeNull();
  });
});

describe("a window opened again by its key", () => {
  it("is the window of that name, on its tab", async () => {
    const { card } = await mountRooms({ ...CONFIG, windows: { washer: { title: "Washer" } } });
    const open = vi.spyOn(card.windows, "openNamed").mockResolvedValue(undefined);
    card.address.open("window:washer");
    card.address.open("window:washer:program");
    card.address.open("window:dryer");
    expect(open.mock.calls).toEqual([
      ["washer", null, undefined],
      ["washer", null, "program"],
    ]);
  });

  it("is the charging window, for the charger or a car", async () => {
    const { card } = await mountRooms({ ...CONFIG, ev: { cars: [] } });
    const ev = vi.spyOn(card.ev, "sheet").mockResolvedValue(undefined);
    card.address.open("ev:charger");
    card.address.open("ev:1");
    expect(ev.mock.calls).toEqual([["charger"], [1]]);
    document.body.textContent = "";
    const without = await mountRooms();
    const none = vi.spyOn(without.card.ev, "sheet");
    without.card.address.open("ev:charger");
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
    const hist = vi.spyOn(card.windows, "openHistory").mockResolvedValue(undefined);
    card.address.open("device:switch.fridge");
    card.address.open("device:switch.gone");
    card.address.open("history:sensor.fridge_temp");
    card.address.open("history:switch.fridge");
    card.address.open("history:switch.gone");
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
    const motion = vi.spyOn(card.windows, "openMotion").mockResolvedValue(undefined);
    card.address.open("motion:binary_sensor.occupied");
    card.address.open("motion:binary_sensor.pir");
    card.address.open("motion:binary_sensor.other");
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
    const climate = vi.spyOn(card.windows, "openClimate").mockResolvedValue(undefined);
    card.address.open("climate:climate.k:week");
    card.address.open("climate:sensor.k_temp");
    card.address.open("climate:climate.other");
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
    card.address.open("scenes:living");
    card.address.open("scenes:attic");
    card.address.open("lights:kitchen");
    card.address.open("lights:attic");
    expect(scenes.mock.calls.map((c) => c[0].id)).toEqual(["living"]);
    expect(lamps.mock.calls.map((c) => c[0].id)).toEqual(["kitchen"]);
  });

  it("is the warnings, while there are any", async () => {
    const { card } = await mountRooms();
    const warn = vi.spyOn(card.warnings, "sheet");
    card.address.open("warnings");
    expect(warn).not.toHaveBeenCalled();
    vi.spyOn(card.warnings, "list", "get").mockReturnValue([
      { rank: 0, crit: false, icon: "mdi:alert", text: "Door open" },
    ]);
    card.address.open("warnings");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

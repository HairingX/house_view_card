/**
 * A made-up house with rooms for the tests of rooms, a room's panel, the address and the media
 * window: a plan with a kitchen that has its own picture, a hall that has none, and Home
 * Assistant's registries of areas, devices and entities.
 *
 * @packageDocumentation
 */

import type { Hass } from "../../src/core/hass.ts";
import type { HouseViewCard } from "../../src/ui/card.ts";
import { MANIFEST, mount, settle } from "./card.ts";
import { fakeHass, type StateSpec } from "./hass.ts";

/** The kitchen's floor, four metres square; the plan shows it from 0.1 to 0.5. */
export const KITCHEN_PACK = {
  id: "kitchen",
  day: "k-day.jpg",
  night: "k-night.jpg",
  outline: [
    [0.1, 0.1],
    [0.5, 0.1],
    [0.5, 0.5],
    [0.1, 0.5],
  ],
  room: [
    [0.25, 0, 0, 0],
    [0, 0.25, 0, 0],
    [0, 0, 0, 1],
  ],
  plan: [
    [0.1, 0, 0, 0.1],
    [0, 0.1, 0, 0.1],
  ],
  floor: [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ],
  floor_z: 0,
  size: [800, 600],
  lights: [
    { entity: "light.ceiling", image: "k-ceiling.png" },
    { entity: "light.next_door", image: ["k-next.png"], inside: false },
    { entity: "light.nowhere", image: "k-x.png" },
  ],
};

/** The house pack: one light layer on the plan, the kitchen with its own picture. */
export const ROOMS_MANIFEST = {
  ...MANIFEST,
  lights: [
    { entity: "light.ceiling", image: "ceiling.png", neutral: true },
    { entity: "light.next_door", image: "next.png" },
  ],
  rooms: [KITCHEN_PACK, { id: "hall", day: "h.jpg" }],
};

/** Home Assistant's registries: the kitchen and the hall, their devices and entities. */
export const REGISTRIES: Partial<Hass> = {
  areas: {
    kitchen: { area_id: "kitchen", name: "Kitchen" },
    hall: { area_id: "hall", name: "Hall" },
  },
  devices: {
    dev_fridge: { id: "dev_fridge", name: "Fridge", area_id: "kitchen", labels: [] },
    dev_radio: {
      id: "dev_radio",
      name: "Radio",
      name_by_user: "Kitchen radio",
      area_id: "kitchen",
      labels: ["seasonal"],
    },
  },
  entities: {
    "light.ceiling": { entity_id: "light.ceiling", area_id: "kitchen" },
    "switch.fridge": { entity_id: "switch.fridge", device_id: "dev_fridge" },
    "sensor.fridge_temp": { entity_id: "sensor.fridge_temp", device_id: "dev_fridge" },
    "media_player.radio": { entity_id: "media_player.radio", device_id: "dev_radio" },
    "fan.hood": { entity_id: "fan.hood", area_id: "kitchen" },
    "scene.dinner": { entity_id: "scene.dinner", area_id: "kitchen" },
    "script.coffee": { entity_id: "script.coffee", area_id: "kitchen" },
    "update.fw": { entity_id: "update.fw", area_id: "kitchen" },
    "sensor.hidden": { entity_id: "sensor.hidden", area_id: "kitchen", hidden: true },
    "light.hall": { entity_id: "light.hall", area_id: "hall" },
  },
};

/** The states of the made-up house. */
export const STATES: Readonly<Record<string, StateSpec>> = {
  "light.ceiling": ["on", { friendly_name: "Ceiling", brightness: 200 }],
  "light.next_door": "off",
  "light.hall": ["off", { friendly_name: "Hall light" }],
  "switch.fridge": ["on", { friendly_name: "Fridge" }],
  "sensor.fridge_temp": ["4", { friendly_name: "Fridge temperature" }],
  "media_player.radio": ["playing", { friendly_name: "Radio" }],
  "fan.hood": ["off", { friendly_name: "Hood" }],
  "scene.dinner": ["2026-01-02T18:00:00Z", { friendly_name: "Kitchen Dinner" }],
  "script.coffee": ["off", { friendly_name: "Coffee", last_triggered: "2026-01-03T07:00:00Z" }],
  "update.fw": "off",
  "sensor.hidden": "1",
};

/** The configuration: a tab of lights, and the two rooms by their HA areas. */
export const CONFIG = {
  tabs: [
    {
      id: "lights",
      name: "Lights",
      items: [
        { type: "light", entity: "light.ceiling", at: [0.3, 0.3] },
        { type: "light", entity: "light.next_door", at: [0.35, 0.3] },
        { type: "light", entity: "light.hall", at: [0.7, 0.7] },
      ],
    },
    { id: "other", name: "Other", items: [] },
  ],
  rooms: [
    { id: "kitchen", area: "kitchen" },
    {
      id: "hall",
      area: "hall",
      outline: [
        [0.6, 0.6],
        [0.9, 0.6],
        [0.9, 0.9],
        [0.6, 0.9],
      ],
    },
  ],
};

/** The card mounted with the made-up house, Home Assistant's registries in place. */
export async function mountRooms(
  config: Readonly<Record<string, unknown>> = CONFIG,
  states: Readonly<Record<string, StateSpec>> = STATES,
  registries: Partial<Hass> = REGISTRIES,
  manifest: unknown = ROOMS_MANIFEST,
): Promise<{
  card: HouseViewCard;
  hass: () => ReturnType<typeof fakeHass>;
  give: (s: Readonly<Record<string, StateSpec>>) => void;
}> {
  const m = await mount(config, states, manifest);
  let h = fakeHass(states, registries);
  m.card.hass = h;
  await settle();
  return {
    card: m.card,
    hass: () => h,
    give: (s) => {
      h = fakeHass({ ...states, ...s }, registries);
      m.card.hass = h;
    },
  };
}

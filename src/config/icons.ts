import { warn } from "../core/log.ts";
/**
 * The icons the card picks by itself, where the YAML gives none and the thing has none of its own
 * in Home Assistant, each by a name; `ui.icons` sets any of them.
 *
 * @packageDocumentation
 */

/** The card's own icons by name. The code names no icon but these. */
export const DEFAULT_ICONS = {
  // things on the house
  washer: "mdi:washing-machine",
  dryer: "mdi:tumble-dryer",
  charger: "mdi:ev-station",
  car: "mdi:car-electric",
  no_icon: "mdi:help-circle-outline",
  // the car's window: what it shows of the car, its controls (on, off), its numbers and its tabs
  car_battery: "mdi:lightning-bolt",
  car_picture: "mdi:car-side",
  car_climate: "mdi:fan",
  car_climate_off: "mdi:fan-off",
  car_defrost: "mdi:car-defrost-front",
  car_defrost_off: "mdi:car-defrost-front",
  car_charge_stop: "mdi:stop",
  car_charge_start: "mdi:play",
  control: "mdi:toggle-switch",
  control_off: "mdi:toggle-switch-off",
  car_setting: "mdi:toggle-switch-outline",
  car_power: "mdi:flash",
  car_time_to_limit: "mdi:timer-sand",
  car_battery_energy: "mdi:battery-high",
  car_charge_speed: "mdi:speedometer",
  car_climate_ready: "mdi:timer-sand",
  car_location: "mdi:map-marker-outline",
  car_odometer: "mdi:counter",
  car_per_year: "mdi:calendar-range",
  car_service: "mdi:wrench-clock",
  car_service_in: "mdi:wrench-outline",
  car_charging: "mdi:ev-station",
  car_plugged_in: "mdi:power-plug",
  car_unplugged: "mdi:power-plug-off-outline",
  car_locked: "mdi:lock",
  car_unlocked: "mdi:lock-open-variant",
  car_home: "mdi:home-outline",
  car_away: "mdi:car-info",
  // windows: folded parts, readings and modes, a washer's state, a room's climate, heating
  settings: "mdi:cog-outline",
  section: "mdi:chevron-down-circle-outline",
  all_values: "mdi:format-list-bulleted",
  button: "mdi:gesture-tap-button",
  mode: "mdi:information-outline",
  reading: "mdi:information-outline",
  value: "mdi:gauge",
  time_left: "mdi:timer-sand",
  time_run: "mdi:timer-outline",
  ventilation: "mdi:fan",
  heat_recovery: "mdi:heat-wave",
  motion: "mdi:motion-sensor",
  machine_off: "mdi:power",
  machine_done: "mdi:check-circle-outline",
  start: "mdi:play",
  stop: "mdi:stop",
  air_temperature: "mdi:thermometer",
  floor_temperature: "mdi:heating-coil",
  humidity: "mdi:water-percent",
  co2: "mdi:molecule-co2",
  alert: "mdi:alert-circle-outline",
  heating: "mdi:heating-coil",
  cooling: "mdi:snowflake",
  heating_off: "mdi:power-sleep",
  pump: "mdi:pump",
  fault: "mdi:alert-circle",
  fault_critical: "mdi:alert",
  water_out: "mdi:water-thermometer",
  held_back: "mdi:pause-circle-outline",
  water_in: "mdi:water-plus",
  water_flow: "mdi:water",
  water_house: "mdi:home-outline",
  mains: "mdi:transmission-tower",
  mains_off: "mdi:power-plug-off",
  load: "mdi:power-socket-de",
  battery_lasts: "mdi:timer-sand",
  // media and actions
  play: "mdi:play",
  pause: "mdi:pause",
  previous: "mdi:skip-previous",
  next: "mdi:skip-next",
  volume: "mdi:volume-high",
  muted: "mdi:volume-off",
  power: "mdi:power",
  favorite: "mdi:star-outline",
  action: "mdi:play",
  // warnings
  warning: "mdi:alert-outline",
  warning_done: "mdi:check-circle-outline",
  warnings: "mdi:bell-alert",
  mark_done: "mdi:check-bold",
  undo: "mdi:undo",
  waste: "mdi:trash-can-outline",
  offline: "mdi:lan-disconnect",
  battery_low: "mdi:battery-alert-variant-outline",
  unknown_entity: "mdi:help-circle-outline",
  icon_missing: "mdi:image-broken-variant",
} as const;

/** The name of one of the card's own icons. */
export type IconName = keyof typeof DEFAULT_ICONS;

/** The icons `ui.icons` sets, by name. */
export type IconMap = Partial<Record<IconName, string>>;

/** Whether `name` is one of the card's own icons. */
export function isIconName(name: string): name is IconName {
  return Object.hasOwn(DEFAULT_ICONS, name);
}

/**
 * The icons `ui.icons` sets: a name the card does not know, or what is no icon, is said in the
 * console and left out.
 */
export function normIcons(value: unknown): IconMap {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    warn("ui.icons is a map of names to icons (offline: mdi:wifi-off)", value);
    return {};
  }
  const out: IconMap = {};
  for (const [name, icon] of Object.entries(value as Record<string, unknown>)) {
    if (!isIconName(name))
      warn(`ui.icons: no icon called ${name} - the names are in docs/configuration.md`);
    else if (typeof icon !== "string" || !icon.includes(":"))
      warn(`ui.icons: ${name}: ${String(icon)} is no icon (mdi:...)`);
    else out[name] = icon;
  }
  return out;
}

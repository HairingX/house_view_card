/**
 * Every key the card reads from its configuration: the card's own YAML and the house file it
 * loads, merged into one tree.
 *
 * @packageDocumentation
 */

import { itemType } from "./card.ts";
import { DEFAULT_ICONS } from "./icons.ts";
import { ANY, type KeysShape, type Shape } from "./schema.ts";

/** Keys whose values are not looked into. */
function keys(...names: readonly string[]): Record<string, Shape> {
  return Object.fromEntries(names.map((k) => [k, ANY]));
}

const conditionKeys: Record<string, Shape> = keys(
  "condition",
  "entity",
  "entity_id",
  "state",
  "state_not",
  "above",
  "below",
  "media_query",
  "users",
  "locations",
  "after",
  "before",
  "after_offset",
  "before_offset",
  "weekdays",
  "zone",
  "value_template",
);

/** Home Assistant's condition, as its dashboards write it. */
export const CONDITION: KeysShape = {
  keys: conditionKeys,
  renamed: { template: "value_template" },
};

/** One condition or a list of them. */
const CONDITIONS: Shape = { list: CONDITION };

// Set once the shape exists: and, or and not hold conditions of their own.
conditionKeys.conditions = CONDITIONS;

/** What a tap or a hold does: Home Assistant's action keys, which it is handed untouched. */
export const ACTION: KeysShape = {
  keys: keys(
    "action",
    "entity",
    "navigation_path",
    "navigation_replace",
    "url_path",
    "perform_action",
    "data",
    "target",
    "confirmation",
    "pipeline_id",
    "start_listening",
  ),
};

/** A row of a window: an entity, or an entity with its label. */
const ROW: KeysShape = { keys: keys("entity", "label") };

/** A row with its icon too. */
const ICON_ROW: KeysShape = { keys: keys("entity", "label", "icon") };

/** A value with its own precision, as the ventilation's speeds and the levels list them. */
const SPEED: KeysShape = { keys: keys("entity", "label", "precision") };

/** How well a device is heard: an entity, or its range and the sensor that says it is lost. */
const SIGNAL: KeysShape = { keys: keys("entity", "min", "max", "lost") };

/** An entity whose state says something is on, and the states that count. */
const SOURCE: KeysShape = { keys: keys("entity", "attribute", "is") };

/** A thermostat's alert: an entity that is on while something is wrong. */
const ALERT: KeysShape = { keys: keys("entity", "label", "icon", "level") };

/** A row that switches, chooses or steps, as its entity's domain suits or `as` says. */
const CONTROL_ROW: KeysShape = {
  keys: {
    ...keys("entity", "label", "as", "options", "quiet"),
    disabled_if: CONDITIONS,
  },
};

/** What to do with an entity: open, close, on, off, toggle, stop, or a position or brightness. */
const DO: KeysShape = { keys: keys("position", "brightness") };

/** What a control runs: an entity and what to do with it, a delay, or a service of its own. */
const CONTROL_ITEM: KeysShape = {
  keys: { ...keys("entity", "delay", "action", "data", "target"), do: DO },
  renamed: { wait: "delay" },
};

/** A line of a history chart. */
const HISTORY_LINE: KeysShape = { keys: keys("entity", "label", "color", "step", "dash", "unit") };

/** A choice that means the speed set by hand, and the number it sets. */
const MANUAL: KeysShape = { keys: keys("option", "entity", "label") };

/** A ventilation mode, shown while its entity is on and its conditions hold. */
const MODE: KeysShape = {
  keys: {
    ...keys(
      "entity",
      "state",
      "above",
      "below",
      "label",
      "icon",
      "value",
      "value_icon",
      "precision",
      "limit",
      "compare",
      "since",
      "remaining",
      "duration",
      "max",
      "after_limit",
      "detail",
      "bypass",
    ),
    conditions: CONDITIONS,
  },
};

const HVAC: KeysShape = {
  keys: {
    ...keys(
      "layout",
      "outside",
      "supply",
      "extract",
      "exhaust",
      "inside",
      "efficiency",
      "efficiency_label",
      "efficiency_precision",
      "house",
      "direction",
      "default_direction",
      "level",
      "level_label",
      "temp_colors",
      "icon",
    ),
    speeds: { list: SPEED },
    fans: { list: { keys: keys("name", "rpm") } },
    modes: { list: MODE },
    readings: { list: { keys: keys("entity", "icon", "label", "precision") } },
    // a state's way the fans blow, or that and its icon
    directions: { map: { keys: keys("flow", "icon") } },
    level_manual: MANUAL,
    stopped_if: CONDITIONS,
  },
};

const TIMER: KeysShape = {
  keys: {
    ...keys(
      "state",
      "phase",
      "end",
      "command",
      "running",
      "paused",
      "remote",
      "remote_off_text",
      "finishing",
      "finishing_label",
      "done_hours",
      "picture",
    ),
    commands: { keys: keys("start", "pause", "stop") },
    buttons: { keys: keys("start", "pause", "stop", "resume") },
    phases: { list: { keys: keys("name", "states") } },
  },
};

const THERMOSTAT: KeysShape = {
  keys: {
    ...keys(
      "entity",
      "temperature",
      "floor",
      "humidity",
      "co2",
      "co2_high",
      "co2_very_high",
      "comfort",
      "dew_point",
      "min",
      "max",
      "state_text",
      "temp_colors",
    ),
    alerts: { list: ALERT },
    heating: SOURCE,
    limited: SOURCE,
  },
};

/** The picture at the top of a window, by its `type`. */
export const HERO: KeysShape = {
  keys: { type: ANY, visibility: CONDITIONS },
  by: {
    key: "type",
    shapes: {
      hvac: HVAC,
      wall: HVAC,
      tank: {
        keys: keys(
          "entity",
          "label",
          "low",
          "low_text",
          "detail",
          "detail_label",
          "from",
          "to",
          "from_to_label",
        ),
      },
      timer: TIMER,
      presence: { keys: { ...keys("occupancy", "icon"), sensors: { list: ROW } } },
      thermostat: THERMOSTAT,
      rooms: {
        keys: { ...keys("mode", "off_text"), entities: { list: ROW }, off_if: CONDITIONS },
      },
      charger: { keys: {} },
      car: { keys: keys("car") },
    },
  },
  renamed: {
    value: "efficiency",
    value_label: "efficiency_label",
    value_precision: "efficiency_precision",
    colors: "temp_colors",
  },
};

/** A big button of a buttons block; `protect` needs a hold. */
const BUTTON: KeysShape = {
  keys: { ...keys("entity", "label", "icon", "protect"), disabled_if: CONDITIONS },
  renamed: { hold: "protect" },
};

/** A block of a window, by its `type`. */
export const BLOCK: KeysShape = {
  keys: { ...keys("type", "title", "icon", "collapse"), visibility: CONDITIONS },
  by: {
    key: "type",
    shapes: {
      tiles: {
        keys: {
          items: {
            list: {
              keys: {
                ...keys("entity", "icon", "label", "precision", "secondary", "secondary_label"),
                warn_if: CONDITIONS,
              },
            },
          },
        },
      },
      levels: {
        keys: {
          ...keys("entity", "label", "names"),
          speeds: { list: SPEED },
          manual: MANUAL,
          disabled_if: CONDITIONS,
          stopped_if: CONDITIONS,
        },
      },
      options: CONTROL_ROW,
      stepper: CONTROL_ROW,
      lamps: { keys: { room: ANY, items: { list: ICON_ROW }, entities: { list: ICON_ROW } } },
      switches: { keys: { items: { list: CONTROL_ROW }, entities: { list: CONTROL_ROW } } },
      group: {
        keys: {
          items: { list: CONTROL_ROW },
          entities: { list: CONTROL_ROW },
          disabled_if: CONDITIONS,
        },
      },
      buttons: {
        keys: {
          items: { list: BUTTON },
          entities: { list: BUTTON },
        },
      },
      list: { keys: { items: { list: ICON_ROW }, entities: { list: ICON_ROW } } },
      settings: { keys: { items: { list: ROW }, entities: { list: ROW } } },
      history: {
        keys: {
          ...keys("hours", "periods"),
          entities: { list: HISTORY_LINE },
          shade: { keys: keys("entity", "is", "label", "color", "list") },
        },
      },
      device: { keys: keys("entity", "label", "read_only") },
      charger_session: { keys: {} },
      prices: { keys: keys("entity", "unit", "cheapest") },
      charge_mode: { keys: {} },
      charging_cost: { keys: {} },
      charger_settings: { keys: {} },
      charger_more: { keys: {} },
      car: { keys: keys("car") },
    },
  },
};

/** A rule of a window's status line. */
const STATUS_RULE: KeysShape = {
  keys: {
    ...keys(
      "entity",
      "state",
      "state_not",
      "above",
      "below",
      "text",
      "value",
      "level",
      "protect",
      "button",
      "append",
      "default",
    ),
    conditions: CONDITIONS,
    tap_action: ACTION,
  },
  renamed: { tap: "tap_action", hold: "protect", action: "button" },
};

/** What a window and each of its tabs show. */
const PANE: Record<string, Shape> = {
  status: { list: STATUS_RULE },
  hero: HERO,
  blocks: { list: BLOCK },
  signal: SIGNAL,
};

/** A window put together in the YAML: a status line, a hero and blocks, or tabs of them. */
export const WINDOW: KeysShape = {
  keys: {
    ...keys("title", "picture"),
    ...PANE,
    tabs: { list: { keys: { ...keys("title", "key", "car", "badge"), ...PANE } } },
  },
};

/** The history a hold on a marker opens: its entities, or them with the hours shown. */
const ITEM_HISTORY: KeysShape = {
  keys: { ...keys("hours", "periods"), entities: { list: HISTORY_LINE } },
};

/** What every item takes, whatever its type. */
const ITEM_BASE: Record<string, Shape> = {
  ...keys(
    "type",
    "entity",
    "at",
    "compact_at",
    "room_at",
    "name",
    "icon",
    "window",
    "show",
    "top",
    "bottom",
    "occupancy",
    "climate",
    "temperature",
    "humidity",
    "floor",
    "co2",
    "room_view",
    "room_extra",
    "z",
    "hide_unavailable",
  ),
  tap_action: ACTION,
  hold_action: ACTION,
  history: ITEM_HISTORY,
  automation: { list: CONTROL_ROW },
  bins: { list: { keys: keys("entity", "out", "icon", "color", "name") } },
};

/** The heating of one climate entity, as its history and its window read it. */
const HEATING: KeysShape = {
  keys: {
    ...keys("time", "limited_time", "air", "target", "floor"),
    state: SOURCE,
    limited: SOURCE,
  },
};

/** One item type's keys besides the base. */
function item(own: Record<string, Shape> = {}): KeysShape {
  return { keys: { ...ITEM_BASE, ...own } };
}

/** A thing on a tab or in a room, by its `type`; without one, by its entity's domain. */
export const ITEM: KeysShape = {
  keys: {},
  by: {
    key: "type",
    infer: itemType,
    shapes: {
      light: item(keys("glow", "glow_size")),
      entity: item(keys("display", "decimals")),
      climate: item({
        ...keys("co2_high", "co2_very_high", "comfort", "dew_point", "rooms", "picture"),
        signal: { list: SIGNAL },
        alerts: { list: ALERT },
        blocks: { list: BLOCK },
        heating: { list: HEATING },
      }),
      cover: {
        ...item({
          ...keys(
            "kind",
            "cover_room",
            "protect",
            "door",
            "room_door",
            "door_room",
            "group",
            "group_name",
          ),
          open: { list: CONTROL_ITEM },
          close: { list: CONTROL_ITEM },
        }),
        renamed: { room: "cover_room" },
      },
      cover_room: item({
        ...keys("id", "scenes", "strip"),
        favorites: {
          list: { keys: { ...keys("scene", "name", "icon", "do"), items: { list: CONTROL_ITEM } } },
        },
        groups: { list: { keys: keys("name", "covers") } },
      }),
      camera: item({
        ...keys("full", "show_name"),
        tile: { keys: keys("at", "width", "aspect") },
      }),
      waste: item(keys("red_from")),
      ev: item(keys("car", "label_position", "style", "heading", "size", "idle", "only_active")),
      appliance: item({
        kind: ANY,
        entities: { keys: keys("machine_state", "job_state", "completion_time") },
        states: { keys: keys("run", "pause") },
      }),
      motion: item({
        picture: ANY,
        sensors: { list: { keys: keys("entity", "type", "name") } },
        blocks: { list: BLOCK },
      }),
      warning_pins: { keys: keys("type") },
    },
  },
  renamed: {
    tap: "tap_action",
    phone_at: "compact_at",
    room: "room_view",
    label: "label_position",
    motion: "sensors",
    presence: "sensors",
    kinds: "sensors",
  },
};

/** A warning written as a rule: an entity in a state, or above or below a number. */
const WARNING_RULE: KeysShape = {
  keys: {
    ...keys(
      "entity",
      "entities",
      "state",
      "state_not",
      "below",
      "above",
      "for",
      "name",
      "text",
      "icon",
      "critical",
      "info",
      "done",
      "done_icon",
      "done_name",
      "at",
      "window",
    ),
    tap_action: ACTION,
  },
  renamed: { not_state: "state_not", tap: "tap_action" },
};

/** What a warning source leaves out. */
const EXCLUDE = keys("exclude", "exclude_label", "exclude_integrations", "exclude_models");

/** The warnings: the rules written, and the sources that are on. */
const WARNINGS: KeysShape = {
  keys: {
    ...keys("missing", "key_entities"),
    rules: { list: WARNING_RULE },
    battery: { keys: { ...EXCLUDE, ...keys("below", "at") } },
    offline: { keys: { ...EXCLUDE, ...keys("after_minutes", "at") } },
    placed: { keys: { ...EXCLUDE, ...keys("after_minutes") } },
  },
};

/** An action's entry for one side of the house: its items, or where to take them from. */
const TARGET: Shape = {
  list: { keys: { ...CONTROL_ITEM.keys, ...keys("same_as", "same_list_as", "from") } },
};

/** An action of a control: a button that runs its items, or each side's. */
const CONTROL_ACTION: KeysShape = {
  keys: {
    ...keys("id", "name", "icon", "color"),
    do: DO,
    items: { list: CONTROL_ITEM },
  },
};

/** A control in a corner of the card, by its `type`. */
const CONTROL: KeysShape = {
  keys: keys("type", "name", "icon", "position", "tab"),
  by: {
    key: "type",
    shapes: {
      compass: {
        keys: {
          actions: { list: CONTROL_ACTION },
          targets: { map: { map: TARGET } },
        },
      },
      buttons: { keys: { actions: { list: CONTROL_ACTION } } },
      history: { keys: keys("outdoor") },
    },
  },
  renamed: { layer: "tab" },
};

/** A room opened by a tap on its floor. */
const ROOM: KeysShape = {
  keys: {
    ...keys("id", "area", "name", "outline", "crop"),
    items: { list: ITEM },
    media: {
      keys: keys(
        "receiver",
        "tv",
        "name",
        "sources",
        "hide_sources",
        // free names: the receiver's inputs
        "now_playing",
        "source_icons",
      ),
    },
  },
};

/** A group of the "More about" rows of the charger or a car. */
const MORE: KeysShape = {
  keys: {
    title: ANY,
    rows: { list: { keys: keys("entity", "label", "map", "kind") } },
    phases: { keys: { cols: ANY, rows: { list: { keys: keys("label", "entities", "kind") } } } },
  },
};

const CHARGER: KeysShape = {
  keys: {
    ...keys(
      "name",
      "status",
      "connected",
      "power",
      "current",
      "phases",
      "voltage",
      "max_kw",
      "icon",
      "mode",
      "force",
      "ready_time",
      "ready_energy",
      "ready_energy_write",
      "ready_percent",
      "ready_override",
      "ready_target",
      "ready_override_until",
      "cheap_topup",
      "max_price",
      "max_price_unit",
      "session_energy",
      "session_start",
      "session_start_cost",
      "cost_total",
      "reason",
      "error",
      "device",
    ),
    states: { keys: keys("charging", "wait", "done", "idle", "error") },
    modes: { keys: keys("now", "price", "ready", "auto") },
    force_states: { keys: keys("neutral", "off", "on") },
    costs: { list: { keys: keys("name", "cost", "energy", "price", "last_year") } },
    more: { list: MORE },
  },
};

const CAR_SIDES = ["front_left", "front_right", "rear_left", "rear_right"];

const CAR: KeysShape = {
  keys: {
    ...keys(
      "name",
      "battery",
      "range",
      "target",
      "charging_state",
      "charging_power",
      "remaining",
      "plugged",
      "locked",
      "open",
      "cable_lock",
      "climate",
      "climate_ready",
      "outside_temperature",
      "mileage",
      "mileage_yearly",
      "inspection",
      "inspection_km",
      "updated",
      "location",
      "software",
      "reachable",
      "charging_rate",
      "battery_kwh",
      "capacity",
      "missing_kwh",
      "max_kw",
      "image",
      "image_lift",
      "status_image",
      "tabs",
      "device",
    ),
    states: { keys: keys("charging") },
    doors: {
      keys: keys(
        "bonnet",
        "trunk",
        "sunroof",
        "lights",
        ...CAR_SIDES.flatMap((s) => [`door_${s}`, `window_${s}`]),
      ),
    },
    controls: { list: { keys: keys("entity", "kind", "label", "icon", "icon_off", "tab") } },
    settings: { list: { keys: { ...keys("title", "tab"), rows: { list: ICON_ROW } } } },
    operation: {
      keys: keys("entity", "busy", "done", "failed", "throttle", "while_unavailable", "entities"),
    },
    more: { list: MORE },
  },
};

/** The charger, the cars and the prices. */
const EV: KeysShape = {
  keys: {
    ...keys("title", "picture", "window"),
    charger: CHARGER,
    cars: { list: CAR },
    prices: { keys: keys("entity", "unit") },
  },
};

/** A Sonos room of the Music page. */
const PLAYER: KeysShape = { keys: keys("entity", "name", "icon", "assistant") };

/** A speaker of the Music page; `group` lets it join others. */
const SPEAKER: KeysShape = { keys: { ...PLAYER.keys, group: ANY } };

/** The Music page. */
const MUSIC: KeysShape = {
  keys: {
    ...keys(
      "path",
      "back",
      "exclude",
      "play_through",
      "assistant",
      // free names: the Sonos favorites
      "favorites",
      "link_account",
      "stop_all",
      "paused_minutes",
      "sleep_minutes",
      "checking_seconds",
    ),
    rooms: { list: PLAYER },
    speakers: { list: SPEAKER },
    stereo: {
      keys: keys("entity", "name", "icon", "music_sources", "spotify_source", "spotify_name", "tv"),
    },
    people: {
      list: {
        keys: keys("person", "sonos_account", "spotify", "spotify_entry", "liked_songs", "name"),
      },
    },
  },
  renamed: { favourites: "favorites" },
};

const UI: KeysShape = {
  keys: {
    ...keys(
      "fit",
      "height",
      "room_panel",
      "room_hide_motion",
      "room_hide_climate",
      "hold_to_press",
      "device_first",
      "debug_taps",
      "show_position",
      "hide_unavailable_label",
    ),
    tabs: { keys: keys("position", "display", "collapse") },
    warnings: { keys: keys("position", "max", "collapse", "width") },
    idle: { keys: keys("seconds", "camera_seconds", "tab") },
    icons: { keys: keys(...Object.keys(DEFAULT_ICONS)) },
  },
};

const BACKGROUND: KeysShape = {
  keys: {
    ...keys(
      "manifest",
      "night",
      "lux_entity",
      "lux_threshold",
      "lux_day",
      "night_brightness",
      "tdbu_delay",
    ),
    crop: { keys: keys("min", "max", "margin", "adaptive") },
  },
};

/** The card's configuration: its own YAML merged with the house file it loads. */
export const HOUSE: KeysShape = {
  keys: {
    ...keys("type", "config", "page"),
    // Home Assistant's own options of every card, never read by the card
    ...keys("grid_options", "view_layout", "visibility"),
    manifest: ANY,
    background: BACKGROUND,
    ui: UI,
    warnings: WARNINGS,
    tabs: {
      list: { keys: { ...keys("id", "name", "icon", "indicators"), items: { list: ITEM } } },
    },
    rooms: { list: ROOM },
    controls: { list: CONTROL },
    windows: { map: WINDOW },
    ev: EV,
    music: MUSIC,
  },
};

/** A light's layer in the house pack: its pictures, and how the card lays them over the house. */
const PACK_LIGHT: KeysShape = {
  keys: {
    ...keys("entity", "neutral", "gain", "at", "inside"),
    image: { list: { keys: keys("src", "box") } },
  },
};

/** The house pack's `manifest.json`. */
export const MANIFEST: KeysShape = {
  keys: {
    ...keys("format", "revision", "day", "night", "width", "height", "north", "view"),
    lights: { list: PACK_LIGHT },
    projection: { keys: keys("ux", "uy", "vx", "vy") },
    background: { keys: keys("night", "day") },
    rooms: {
      list: {
        keys: {
          ...keys(
            "id",
            "day",
            "night",
            "outline",
            "crop",
            "room",
            "floor",
            "floor_z",
            "plan",
            "size",
          ),
          lights: { list: PACK_LIGHT },
        },
      },
    },
  },
  renamed: { version: "revision", image: "day" },
};

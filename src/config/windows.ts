/**
 * The windows a tap opens, read from the YAML: each window, its tabs, its hero and its blocks as
 * typed objects, every default given here. A hero or block of a type the card does not build itself
 * is kept as written, for a part the card adds of its own.
 *
 * @packageDocumentation
 */

import { isYaml, list, or, text, yaml, type Yaml } from "../core/values.ts";
import { t } from "../core/i18n.ts";

/**
 * Home Assistant's conditions as the YAML writes them: one, a list of them, or absent; they are
 * worked out with the state of the moment.
 */
export type Conditions = unknown;

/** A limit a value is compared with: a number, or an entity whose state is the number. */
export type Amount = number | string;

/** A temperature scale: degrees and the colour at each. */
export type TempScale = readonly (readonly [number, string])[];

/** The colours of the air by its temperature: cold blue, mild grey, warm amber, hot red. */
export const TEMP_COLORS: TempScale = [
  [-10, "#7aa7ff"],
  [5, "#5cc8ff"],
  [14, "#9aa5b3"],
  [20, "#f2b45c"],
  [30, "#ff7a59"],
];

/** The colours of water in a heating unit by its temperature: cold blue to hot red. */
export const WATER_COLORS: TempScale = [
  [15, "#5ca0ff"],
  [30, "#6e96f5"],
  [35, "#be96dc"],
  [38, "#ec9e87"],
  [41, "#f2b45c"],
  [48, "#ff8c55"],
  [57, "#ff5c46"],
];

/** The colours of a history chart's lines, in turn, for those that set none. */
export const LINE_COLORS = ["#eef2f6", "#ff9f6b", "#5cc8ff", "#b39dfa", "#7ee0a8"] as const;

/** An entity and the name it is shown by; without a label, the entity's own name. */
export interface EntityRow {
  readonly entity?: string | undefined;
  readonly label?: string | undefined;
}

/** A row of a block: an entity always, as rows without one are left out. */
export interface ItemRow extends EntityRow {
  readonly entity: string;
}

/** A value shown with as many decimals as `precision` says; without it, as Home Assistant shows it. */
export interface ValueRow extends EntityRow {
  readonly precision?: number | undefined;
}

/** A source of heating or of a limit: its entity, the attribute read, and the values that count. */
export interface HeatSource {
  readonly entity: string;
  /** The attribute holding the value; the state when absent. */
  readonly attr?: string | null | undefined;
  /** The value that counts, or a list of them. */
  readonly is: unknown;
}

/**
 * A source of heating or of a limit as the YAML writes it: an entity, or `{ entity, attribute, is }`;
 * `is` is one value or a list, `on` for a binary sensor and `is` here for anything else.
 */
export function heatSource(v: unknown, is: string): HeatSource | null {
  if (v == null) return null;
  if (typeof v === "string") return { entity: v, is: v.startsWith("binary_sensor.") ? "on" : is };
  const o = yaml(v);
  const entity = typeof o.entity === "string" && o.entity !== "" ? o.entity : null;
  if (!entity) return null;
  return {
    entity,
    attr: typeof o.attribute === "string" && o.attribute !== "" ? o.attribute : null,
    is: o.is ?? (entity.startsWith("binary_sensor.") ? "on" : is),
  };
}

// ---------- readers ----------

/** An entity id: a string that is not empty; anything else is none. */
function entityId(v: unknown): string | undefined {
  return typeof v === "string" && v !== "" ? v : undefined;
}

/** Words as written: a string, or a number as its text; anything else is none. */
function words(v: unknown): string | undefined {
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined;
}

/** Words, or the default where there are none or they are empty. */
function wordsOr(v: unknown, dflt: string): string {
  return or(words(v), dflt);
}

/** A number of decimals, when one is given. */
function precision(v: unknown): number | undefined {
  return v == null ? undefined : Number(v);
}

/** A value as a number, or the default where it is none. */
function numberOr(v: unknown, dflt: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
}

/** A number or an entity, as a limit is written. */
function amount(v: unknown): Amount | undefined {
  return typeof v === "number" || typeof v === "string" ? v : undefined;
}

/** A list of strings, a single value as a list of one, for comparing a state with. */
function texts(v: unknown): string[] {
  return list(v).map(String);
}

/** A map of words by the value they rename. */
function renames(v: unknown): ReadonlyMap<string, string> {
  return new Map(
    Object.entries(yaml(v)).flatMap(([k, x]): [string, string][] => {
      const w = words(x);
      return w === undefined ? [] : [[k, w]];
    }),
  );
}

/** The entries of a list written as an entity's id alone or as a mapping; anything else is left out. */
function refs(v: unknown): Yaml[] {
  return list(v).flatMap((x) => (typeof x === "string" ? [{ entity: x }] : isYaml(x) ? [x] : []));
}

/** A block's rows: `items:`, else `entities:`, only those with an entity. */
function rows(b: Yaml): Yaml[] {
  return refs(b.items ?? b.entities).filter((x) => typeof x.entity === "string");
}

function entityRow(x: Yaml): EntityRow {
  return { entity: entityId(x.entity), label: words(x.label) };
}

function itemRow(x: Yaml): ItemRow {
  return { entity: String(x.entity), label: words(x.label) };
}

function valueRow(x: Yaml): ValueRow {
  return { ...entityRow(x), precision: precision(x.precision) };
}

// ---------- heroes ----------

/** What every hero has. */
interface HeroBase {
  /** It shows only while these hold. */
  readonly visibility: Conditions;
}

/** A fan in a wall: its name over it, and its speed under it. */
export interface Fan {
  /** Default none. */
  readonly name: string;
  readonly rpm?: string | undefined;
}

/** The way the fans blow in one state of `direction`, and an icon of its own. */
export interface Direction {
  /** `in`, `out`, `through` or `alternate`. */
  readonly flow?: string | undefined;
  readonly icon?: string | undefined;
}

/** A ventilation mode, shown in the unit while its entity has its state and its conditions hold. */
export interface VentilationMode extends ValueRow {
  /** The state it holds in, or a list of them; default `on`. Not read with `above` or `below`. */
  readonly state: unknown;
  readonly above?: Amount | undefined;
  readonly below?: Amount | undefined;
  readonly conditions: Conditions;
  /** Its icon; without one, the card's `mode` icon. */
  readonly icon?: string | undefined;
  /** An entity whose value is shown against `limit`. */
  readonly value?: string | undefined;
  /** The icon of that row; without one, the card's `value` icon. */
  readonly value_icon?: string | undefined;
  readonly limit?: Amount | undefined;
  /** The sign of the limit; default `>`. */
  readonly compare: string;
  readonly since?: string | undefined;
  readonly remaining?: Amount | undefined;
  readonly duration?: Amount | undefined;
  readonly max?: Amount | undefined;
  /** The time runs only once the value is back on the right side of its limit. */
  readonly after_limit: boolean;
  /** The line over its name when the heat is not kept; default none. */
  readonly detail: string;
  /** The fresh air goes past the exchanger. */
  readonly bypass: boolean;
}

/** A value under the efficiency while the unit runs normally. */
export interface Reading extends ValueRow {
  /** Its icon; without one, the card's `reading` icon. */
  readonly icon?: string | undefined;
  /** Default none. */
  readonly label: string;
}

/** The choice of a level that means a speed set by hand, and the number it sets. */
export interface ManualLevel {
  /** Default `manual`. */
  readonly option: string;
  readonly entity: string;
  /** Default `Manual`. */
  readonly label: string;
}

/** One entity as rising bars, one tap per level. */
export interface Levels {
  readonly entity?: string | undefined;
  /** The heading; default `Level`. */
  readonly label: string;
  /** Its icon; without one, the card's `ventilation` icon. */
  readonly icon?: string | undefined;
  /** Words for the levels, by the level they rename. */
  readonly names: ReadonlyMap<string, string>;
  /** Values shown by the heading. */
  readonly speeds: readonly ValueRow[];
  readonly manual: ManualLevel | null;
  readonly disabled_if: Conditions;
}

/** What both kinds of ventilation unit have. */
export interface VentilationHero extends HeroBase {
  readonly type: "hvac" | "wall";
  /** Drawn as units in the walls: `wall`, or `layout: wall`. */
  readonly wall: boolean;
  readonly outside?: string | undefined;
  readonly supply?: string | undefined;
  readonly extract?: string | undefined;
  readonly exhaust?: string | undefined;
  readonly inside?: string | undefined;
  readonly efficiency?: string | undefined;
  /** The name over the efficiency, or an entity shown as its state; default `heat kept`, none in `wall`. */
  readonly efficiency_label: string;
  readonly efficiency_precision?: number | undefined;
  /** The house drawn around the unit; default true. */
  readonly house: boolean;
  /** The entity whose state says which way the fans blow. */
  readonly direction?: string | undefined;
  /** The way they blow in a state not in `directions`; default `through`. */
  readonly default_direction: string;
  readonly directions: ReadonlyMap<string, Direction>;
  /** The bars under the picture, of `level:`; none without it. */
  readonly level: Levels | null;
  /** Default {@link TEMP_COLORS}. */
  readonly temp_colors: TempScale;
  /** The icon over the unit, or false for none; without one, the card's own. */
  readonly icon?: string | false | undefined;
  readonly speeds: readonly ValueRow[];
  /** At most two. */
  readonly fans: readonly Fan[];
  readonly modes: readonly VentilationMode[];
  /** At most two. */
  readonly readings: readonly Reading[];
  readonly stopped_if: Conditions;
}

/** A ventilation unit with heat recovery. */
export interface HvacHero extends VentilationHero {
  readonly type: "hvac";
}

/** Ventilation through the walls. */
export interface WallHero extends VentilationHero {
  readonly type: "wall";
}

/** A fill level. */
export interface TankHero extends HeroBase {
  readonly type: "tank";
  readonly entity?: string | undefined;
  /** Default none. */
  readonly label: string;
  /** Below this % it is low; default 20. */
  readonly low: number;
  /** The heading while low; default `label`. */
  readonly low_text: string;
  readonly detail?: string | undefined;
  readonly detail_label?: string | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  /** Default none. */
  readonly from_to_label: string;
}

/** The options of a select that start, pause and stop a machine. */
export interface MachineCommands {
  /** Default `run`. */
  readonly start: string;
  /** Default `pause`. */
  readonly pause: string;
  /** Default `stop`. */
  readonly stop: string;
}

/** The buttons pressed to start, pause, stop and resume a machine. */
export interface MachineButtons {
  readonly start?: string | undefined;
  readonly pause?: string | undefined;
  readonly stop?: string | undefined;
  /** Default `start`. */
  readonly resume?: string | undefined;
}

/** A step of a machine's program, and the states of its phase that mean it. */
export interface Phase {
  readonly name: string;
  readonly states: readonly string[];
}

/** A machine's program. */
export interface TimerHero extends HeroBase {
  readonly type: "timer";
  readonly state?: string | undefined;
  readonly phase?: string | undefined;
  readonly end?: string | undefined;
  readonly command?: string | undefined;
  /** The states that mean running; default `run`. */
  readonly running: readonly string[];
  /** The states that mean paused; default `pause`. */
  readonly paused: readonly string[];
  readonly commands: MachineCommands;
  /** Buttons pressed instead of `command`; none when not written. */
  readonly buttons: MachineButtons | null;
  readonly phases: readonly Phase[];
  readonly remote?: string | undefined;
  /** The hint while the remote control is off. */
  readonly remote_off_text: string;
  readonly finishing?: string | undefined;
  readonly finishing_label?: string | undefined;
  /** How long after `end` it says Done; default 3. */
  readonly done_hours: number;
  readonly picture?: string | undefined;
}

/** A motion sensor. */
export interface PresenceHero extends HeroBase {
  readonly type: "presence";
  readonly occupancy?: string | undefined;
  /** Its picture; without one, the card's `motion` icon. */
  readonly icon?: string | undefined;
  readonly sensors: readonly EntityRow[];
}

/** An entity that is on while something is wrong with a thermostat. */
export interface Alert extends EntityRow {
  /** Its icon; without one, the card's `alert` icon. */
  readonly icon?: string | undefined;
  /** `warning` for yellow. */
  readonly level?: string | undefined;
}

/** A room's climate on a dial. */
export interface ThermostatHero extends HeroBase {
  readonly type: "thermostat";
  readonly entity?: string | undefined;
  readonly temperature?: string | undefined;
  readonly floor?: string | undefined;
  readonly humidity?: string | undefined;
  readonly co2?: string | undefined;
  readonly dew_point?: string | undefined;
  /** The humidity counted as comfortable; default 40 to 60. */
  readonly comfort: readonly [number, number];
  /** Default 1000. */
  readonly co2_high: number;
  /** Default 1400. */
  readonly co2_very_high: number;
  /** The dial's range; without them, the climate's own or the value's. */
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  /** The word over a sensor's number; default none. */
  readonly state_text: string;
  /** Default {@link TEMP_COLORS}. */
  readonly temp_colors: TempScale;
  readonly alerts: readonly Alert[];
  /** When it heats; `is` default `heating`. */
  readonly heating: HeatSource | null;
  /** When it is held back; `is` default `floor_temp`. */
  readonly limited: HeatSource | null;
}

/** The rooms of a heating system. */
export interface RoomsHero extends HeroBase {
  readonly type: "rooms";
  readonly entities: readonly EntityRow[];
  readonly mode?: string | undefined;
  /** The heading while off; default `Off`. */
  readonly off_text: string;
  readonly off_if: Conditions;
}

/** A circuit of a heating unit, such as the floor heating or the hot water, with its exchanger. */
export interface HeatCircuit {
  /** Default none. */
  readonly name: string;
  /** Its icon; without one, the card's `heating` icon. */
  readonly icon?: string | undefined;
  /** The water out to the circuit. */
  readonly temperature?: string | undefined;
  readonly target?: string | undefined;
  /** The supply's water after this exchanger. */
  readonly return?: string | undefined;
  /** The circuit's water back to the exchanger. */
  readonly back?: string | undefined;
  /** Default `Water back`. */
  readonly back_label: string;
  /** How open its valve is, in %. */
  readonly valve?: string | undefined;
  readonly flow?: string | undefined;
  readonly power?: string | undefined;
  readonly pump?: string | undefined;
  /** It takes heat while these hold; never without them. */
  readonly in_use_if: Conditions;
  /** Default `In use`. */
  readonly in_use_text: string;
  /** Its water goes round without taking heat while these hold. */
  readonly circulating_if: Conditions;
  /** Default `Circulating`. */
  readonly circulating_text: string;
  /** What it says otherwise; default `Idle`. */
  readonly idle_text: string;
  /** Something has stopped it while these hold. */
  readonly stopped_if: Conditions;
  /** Default `Stopped`. */
  readonly stopped_text: string;
}

/** A fault of a unit drawn as a scheme: a bar over the drawing, and a mark on the part it is about. */
export interface Fault {
  /** When it is there, as a rule of a status line. */
  readonly rule: Yaml;
  readonly entity?: string | undefined;
  readonly text: string;
  /** Default none. */
  readonly detail: string;
  /** An entity shown after the detail, such as the unit's code. */
  readonly value?: string | undefined;
  /** Red, for what has stopped; else yellow. */
  readonly critical: boolean;
  /** The entities marked where they are shown. */
  readonly marks: readonly string[];
  /** Words after a marked reading; default none. */
  readonly marks_text: string;
  /** An icon in place of a marked reading's own. */
  readonly marks_icon?: string | undefined;
}

/** A reading in a tile, whose states may have names of their own. */
export interface SchemeReading extends Reading {
  readonly states: ReadonlyMap<string, string>;
  /** The unit it is shown in; default its entity's own. */
  readonly unit?: string | undefined;
}

/** What the heroes drawn as a scheme of pipes or cables share. */
export interface SchemeHero extends HeroBase {
  readonly readings: readonly SchemeReading[];
  readonly faults: readonly Fault[];
}

/** A heating unit, such as for district heating, with one or two heat exchangers. */
export interface HeatExchangerHero extends SchemeHero {
  readonly type: "heat_exchanger";
  readonly supply?: string | undefined;
  /** At most two. */
  readonly circuits: readonly HeatCircuit[];
  /** Default {@link WATER_COLORS}. */
  readonly temp_colors: TempScale;
}

/** A UPS: the mains, what it feeds, and its battery. */
export interface UpsHero extends SchemeHero {
  readonly type: "ups";
  /** It runs on its battery while these hold. */
  readonly on_battery_if: Conditions;
  /** Its battery charges while these hold. */
  readonly charging_if: Conditions;
  /** The battery's charge, in %. */
  readonly battery?: string | undefined;
  /** The charge at which the shutdown starts, an entity or a number. */
  readonly low_battery: unknown;
  /** How long the battery lasts. */
  readonly runtime?: string | undefined;
  /** The time left at which the shutdown starts: an entity, or a number of minutes. */
  readonly low_runtime: unknown;
  /** How much of its nominal power is used, in %. */
  readonly load?: string | undefined;
  /** An entity, or a number of watts. */
  readonly nominal_power: unknown;
  readonly power?: string | undefined;
  readonly input_voltage?: string | undefined;
  readonly output_voltage?: string | undefined;
}

/** The water to the floors. */
export interface FloorWater {
  /** Default `Water out`. */
  readonly label: string;
  /** Its icon; without one, the card's `water_out` icon. */
  readonly icon?: string | undefined;
  readonly temperature?: string | undefined;
  readonly target?: string | undefined;
  readonly pump?: string | undefined;
}

/** A room with floor heating: its climate entity. */
export interface FloorRoom extends EntityRow {
  readonly entity: string;
  /** Its icon; without one, that of its area in Home Assistant. */
  readonly icon?: string | undefined;
  /** The floor's temperature. */
  readonly floor?: string | undefined;
  /** When it heats; default the climate entity's `hvac_action` is `heating`. */
  readonly heating: HeatSource;
  /** When it wants heat and is held back; never without one. */
  readonly held_back: HeatSource | null;
  /** The entity whose state is why. */
  readonly reason?: string | undefined;
}

/** The rooms of a floor heating on the pipe that feeds them. */
export interface FloorHeatingHero extends SchemeHero {
  readonly type: "floor_heating";
  /** Null where the water is not measured. */
  readonly water: FloorWater | null;
  readonly rooms: readonly FloorRoom[];
  /** Words for why a room is held back, by the reason's state. */
  readonly reasons: ReadonlyMap<string, string>;
}

/** A column of a water softener. */
export interface SoftenerColumn {
  /** Default `Column 1`, `Column 2`. */
  readonly name: string;
  /** The litres left until it is regenerated. */
  readonly remaining?: string | undefined;
  /** When it was last regenerated. */
  readonly regenerated?: string | undefined;
  /** It regenerates while these hold; never without them. */
  readonly regenerating_if: Conditions;
}

/** A water softener with one or two columns, and its salt. */
export interface WaterSoftenerHero extends SchemeHero {
  readonly type: "water_softener";
  readonly hardness_in?: string | undefined;
  readonly hardness_out?: string | undefined;
  /** The unit of the hardness; without one, the entities' own. */
  readonly hardness_unit?: string | undefined;
  readonly flow?: string | undefined;
  /** At most two. */
  readonly columns: readonly SoftenerColumn[];
  /** The litres of a full column: an entity or a number. */
  readonly full: unknown;
  /** The salt left, in %. */
  readonly salt?: string | undefined;
  /** How many days it lasts. */
  readonly salt_days?: string | undefined;
}

/** A hero or block of a type the card does not build itself: a part it adds of its own reads it. */
export interface CustomPart {
  readonly type: "part";
  /** The type as written. */
  readonly name: string;
  /** The YAML as written. */
  readonly options: Yaml;
}

/** A hero the card adds of its own. */
export interface CustomHero extends HeroBase, CustomPart {}

/** The picture at the top of a window. */
export type Hero =
  | HvacHero
  | WallHero
  | TankHero
  | TimerHero
  | PresenceHero
  | ThermostatHero
  | RoomsHero
  | HeatExchangerHero
  | UpsHero
  | FloorHeatingHero
  | WaterSoftenerHero
  | CustomHero;

/** A temperature scale as written, `[[°C, colour], ...]`, or the default. */
function tempScale(v: unknown, dflt: TempScale = TEMP_COLORS): TempScale {
  return Array.isArray(v) && v.length > 1
    ? list(v).map((p): [number, string] => {
        const [a, col] = list(p);
        return [Number(a), String(col)];
      })
    : dflt;
}

function ventilation(x: Yaml, base: HeroBase, type: "hvac" | "wall"): HvacHero | WallHero {
  const wall = x.layout === "wall" || type === "wall";
  const speeds = refs(x.speeds).map(valueRow);
  return {
    ...base,
    type,
    wall,
    outside: entityId(x.outside),
    supply: entityId(x.supply),
    extract: entityId(x.extract),
    exhaust: entityId(x.exhaust),
    inside: entityId(x.inside),
    efficiency: entityId(x.efficiency),
    efficiency_label: wordsOr(x.efficiency_label, wall ? "" : t("heatKept")),
    efficiency_precision: precision(x.efficiency_precision),
    house: x.house !== false,
    direction: entityId(x.direction),
    default_direction: wordsOr(x.default_direction, "through"),
    directions: new Map(
      Object.entries(yaml(x.directions)).map(([k, v]): [string, Direction] => {
        const d = typeof v === "string" ? { flow: v } : yaml(v);
        return [k, { flow: words(d.flow), icon: words(d.icon) }];
      }),
    ),
    level: x.level
      ? levels(
          { entity: x.level, label: x.level_label, manual: x.level_manual },
          wall ? [] : speeds,
        )
      : null,
    temp_colors: tempScale(x.temp_colors),
    icon: x.icon === false ? false : words(x.icon),
    speeds,
    fans: refs(x.fans)
      .slice(0, 2)
      .map((f) => ({ name: wordsOr(f.name, ""), rpm: entityId(f.rpm) })),
    modes: refs(x.modes).map((m): VentilationMode => ({
      ...valueRow(m),
      state: m.state ?? "on",
      above: amount(m.above),
      below: amount(m.below),
      conditions: m.conditions,
      icon: words(m.icon),
      value: entityId(m.value),
      value_icon: words(m.value_icon),
      limit: amount(m.limit),
      compare: wordsOr(m.compare, ">"),
      since: entityId(m.since),
      remaining: amount(m.remaining),
      duration: amount(m.duration),
      max: amount(m.max),
      after_limit: !!m.after_limit,
      detail: wordsOr(m.detail, ""),
      bypass: !!m.bypass,
    })),
    readings: refs(x.readings)
      .slice(0, 2)
      .map((r) => ({ ...valueRow(r), icon: words(r.icon), label: wordsOr(r.label, "") })),
    stopped_if: x.stopped_if,
  };
}

function tank(x: Yaml, base: HeroBase): TankHero {
  const label = wordsOr(x.label, "");
  return {
    ...base,
    type: "tank",
    entity: entityId(x.entity),
    label,
    low: numberOr(x.low, 20),
    low_text: wordsOr(x.low_text, label),
    detail: entityId(x.detail),
    detail_label: words(x.detail_label),
    from: entityId(x.from),
    to: entityId(x.to),
    from_to_label: wordsOr(x.from_to_label, ""),
  };
}

function timer(x: Yaml, base: HeroBase): TimerHero {
  const cmd = yaml(x.commands);
  const b = x.buttons;
  const start = isYaml(b) ? entityId(b.start) : undefined;
  return {
    ...base,
    type: "timer",
    state: entityId(x.state),
    phase: entityId(x.phase),
    end: entityId(x.end),
    command: entityId(x.command),
    running: texts(x.running ?? "run"),
    paused: texts(x.paused ?? "pause"),
    commands: {
      start: words(cmd.start) ?? "run",
      pause: words(cmd.pause) ?? "pause",
      stop: words(cmd.stop) ?? "stop",
    },
    buttons: isYaml(b)
      ? {
          start,
          pause: entityId(b.pause),
          stop: entityId(b.stop),
          resume: or(entityId(b.resume), start),
        }
      : null,
    phases: list(x.phases).flatMap((p) =>
      isYaml(p) && p.name ? [{ name: text(p.name), states: texts(p.states) }] : [],
    ),
    remote: entityId(x.remote),
    remote_off_text: wordsOr(x.remote_off_text, t("remoteOff")),
    finishing: entityId(x.finishing),
    finishing_label: words(x.finishing_label),
    done_hours: numberOr(x.done_hours, 3),
    picture: words(x.picture),
  };
}

function presence(x: Yaml, base: HeroBase): PresenceHero {
  return {
    ...base,
    type: "presence",
    occupancy: entityId(x.occupancy),
    icon: words(x.icon),
    sensors: refs(x.sensors).map(entityRow),
  };
}

function thermostat(x: Yaml, base: HeroBase): ThermostatHero {
  const comfort = list(x.comfort);
  const [lo = 40, hi = 60] = comfort.length === 2 ? comfort.map(Number) : [40, 60];
  return {
    ...base,
    type: "thermostat",
    entity: entityId(x.entity),
    temperature: entityId(x.temperature),
    floor: entityId(x.floor),
    humidity: entityId(x.humidity),
    co2: entityId(x.co2),
    dew_point: entityId(x.dew_point),
    comfort: [lo, hi],
    co2_high: Number(x.co2_high ?? 1000),
    co2_very_high: Number(x.co2_very_high ?? 1400),
    min: x.min == null ? undefined : Number(x.min),
    max: x.max == null ? undefined : Number(x.max),
    state_text: wordsOr(x.state_text, ""),
    temp_colors: tempScale(x.temp_colors),
    alerts: refs(x.alerts).map((a) => ({
      ...entityRow(a),
      icon: words(a.icon),
      level: words(a.level),
    })),
    heating: heatSource(x.heating, "heating"),
    limited: heatSource(x.limited, "floor_temp"),
  };
}

function rooms(x: Yaml, base: HeroBase): RoomsHero {
  return {
    ...base,
    type: "rooms",
    entities: refs(x.entities).map(entityRow),
    mode: entityId(x.mode),
    off_text: wordsOr(x.off_text, t("off")),
    off_if: x.off_if,
  };
}

/** The readings and the faults of a hero drawn as a scheme. */
function schemeParts(x: Yaml): Pick<SchemeHero, "readings" | "faults"> {
  return {
    readings: refs(x.readings).map((r) => ({
      ...valueRow(r),
      icon: words(r.icon),
      label: wordsOr(r.label, ""),
      states: renames(r.states),
      unit: words(r.unit),
    })),
    // a fault without a condition would never go away
    faults: list(x.faults)
      .filter(isYaml)
      .filter((f) => !!f.entity || !!f.conditions)
      .map((f) => ({
        rule: {
          entity: f.entity,
          state: f.state,
          state_not: f.state_not,
          above: f.above,
          below: f.below,
          conditions: f.conditions,
        },
        entity: entityId(f.entity),
        text: wordsOr(f.text, ""),
        detail: wordsOr(f.detail, ""),
        value: entityId(f.value),
        critical: f.level === "critical",
        marks: texts(f.marks),
        marks_text: wordsOr(f.marks_text, ""),
        marks_icon: words(f.marks_icon),
      })),
  };
}

function heatExchanger(x: Yaml, base: HeroBase): HeatExchangerHero {
  return {
    ...base,
    type: "heat_exchanger",
    supply: entityId(x.supply),
    circuits: list(x.circuits)
      .filter(isYaml)
      .slice(0, 2)
      .map((k) => ({
        name: wordsOr(k.name, ""),
        icon: words(k.icon),
        temperature: entityId(k.temperature),
        target: entityId(k.target),
        return: entityId(k.return),
        back: entityId(k.back),
        back_label: wordsOr(k.back_label, t("waterBack")),
        valve: entityId(k.valve),
        flow: entityId(k.flow),
        power: entityId(k.power),
        pump: entityId(k.pump),
        in_use_if: k.in_use_if,
        in_use_text: wordsOr(k.in_use_text, t("inUse")),
        circulating_if: k.circulating_if,
        circulating_text: wordsOr(k.circulating_text, t("circulating")),
        idle_text: wordsOr(k.idle_text, t("idle")),
        stopped_if: k.stopped_if,
        stopped_text: wordsOr(k.stopped_text, t("stopped")),
      })),
    ...schemeParts(x),
    temp_colors: tempScale(x.temp_colors, WATER_COLORS),
  };
}

function ups(x: Yaml, base: HeroBase): UpsHero {
  return {
    ...base,
    type: "ups",
    on_battery_if: x.on_battery_if,
    charging_if: x.charging_if,
    battery: entityId(x.battery),
    low_battery: x.low_battery,
    runtime: entityId(x.runtime),
    low_runtime: x.low_runtime,
    load: entityId(x.load),
    nominal_power: x.nominal_power,
    power: entityId(x.power),
    input_voltage: entityId(x.input_voltage),
    output_voltage: entityId(x.output_voltage),
    ...schemeParts(x),
  };
}

function floorHeating(x: Yaml, base: HeroBase): FloorHeatingHero {
  const w = yaml(x.water);
  return {
    ...base,
    type: "floor_heating",
    water: x.water
      ? {
          label: wordsOr(w.label, t("waterOut")),
          icon: words(w.icon),
          temperature: entityId(w.temperature),
          target: entityId(w.target),
          pump: entityId(w.pump),
        }
      : null,
    rooms: refs(x.rooms).flatMap((r) => {
      const entity = entityId(r.entity);
      if (!entity) return [];
      return [
        {
          entity,
          label: words(r.label),
          icon: words(r.icon),
          floor: entityId(r.floor),
          heating: heatSource(r.heating, "heating") ?? {
            entity,
            attr: "hvac_action",
            is: "heating",
          },
          held_back: heatSource(r.held_back, "blocked_heating"),
          reason: entityId(r.reason),
        },
      ];
    }),
    reasons: renames(x.reasons),
    ...schemeParts(x),
  };
}

function waterSoftener(x: Yaml, base: HeroBase): WaterSoftenerHero {
  return {
    ...base,
    type: "water_softener",
    hardness_in: entityId(x.hardness_in),
    hardness_out: entityId(x.hardness_out),
    hardness_unit: words(x.hardness_unit),
    flow: entityId(x.flow),
    columns: list(x.columns)
      .filter(isYaml)
      .slice(0, 2)
      .map((k, i) => ({
        name: wordsOr(k.name, t("columnN", { n: i + 1 })),
        remaining: entityId(k.remaining),
        regenerated: entityId(k.regenerated),
        regenerating_if: k.regenerating_if,
      })),
    full: x.full,
    salt: entityId(x.salt),
    salt_days: entityId(x.salt_days),
    ...schemeParts(x),
  };
}

/** A hero read from its YAML; a type the card does not build itself is kept as written. */
export function readHero(x: Yaml): Hero {
  const base: HeroBase = { visibility: x.visibility };
  switch (x.type) {
    case "hvac":
    case "wall":
      return ventilation(x, base, x.type);
    case "tank":
      return tank(x, base);
    case "timer":
      return timer(x, base);
    case "presence":
      return presence(x, base);
    case "thermostat":
      return thermostat(x, base);
    case "rooms":
      return rooms(x, base);
    case "heat_exchanger":
      return heatExchanger(x, base);
    case "ups":
      return ups(x, base);
    case "floor_heating":
      return floorHeating(x, base);
    case "water_softener":
      return waterSoftener(x, base);
    default:
      return { ...base, type: "part", name: String(x.type), options: x };
  }
}

// ---------- blocks ----------

/** What every block has. */
interface BlockBase {
  readonly title?: string | undefined;
  /** Its icon where it is folded away; without one, the card's own. */
  readonly icon?: string | undefined;
  /** Folded away under its title: `closed`, or `open`; false when it is not. */
  readonly collapse: "open" | "closed" | false;
  /** It shows only while these hold. */
  readonly visibility: Conditions;
}

/** A row that switches, chooses or steps, as its entity's domain suits or `as` says. */
export interface ControlRow extends EntityRow {
  /** `options`, `stepper` or `switch`. */
  readonly as?: string | undefined;
  /** Words for the choices, by the choice they rename. */
  readonly options: ReadonlyMap<string, string>;
  /** The choices that mean nothing is on; default `off` and `none`. */
  readonly quiet: readonly string[];
  readonly disabled_if: Conditions;
}

/** A row of tiles. */
export interface Tile extends ItemRow {
  readonly icon?: string | undefined;
  readonly precision?: number | undefined;
  readonly secondary?: string | undefined;
  readonly secondary_label?: string | undefined;
  /** It is yellow while these hold. */
  readonly warn_if: Conditions;
}

/** A row with its icon. */
export interface IconRow extends ItemRow {
  readonly icon?: string | undefined;
}

/** A big button: a switch, a button, a script or a scene. */
export interface Button extends IconRow {
  /** It needs a hold. */
  readonly protect: boolean;
  readonly disabled_if: Conditions;
}

/** A line of a history chart. */
export interface HistoryLine extends EntityRow {
  readonly entity: string;
  /** Default the next of {@link LINE_COLORS}. */
  readonly color: string;
  /** Drawn in steps. */
  readonly step: boolean;
  readonly dash: boolean;
  /** Without one, the entity's own. */
  readonly unit?: string | undefined;
}

/** Where a history chart is shaded: while a state held. */
export interface Shade {
  readonly entity?: string | undefined;
  /** The states that count; default `on` for a binary sensor, else `heating`. */
  readonly is: readonly string[];
  /** Default `Heating`. */
  readonly label: string;
  /** Default amber. */
  readonly color: string;
  /** The times it held are listed too. */
  readonly list: boolean;
}

/** Icons, numbers and labels. */
export interface TilesBlock extends BlockBase {
  readonly type: "tiles";
  readonly items: readonly Tile[];
}

/** One entity as rising bars. */
export interface LevelsBlock extends BlockBase, Levels {
  readonly type: "levels";
  readonly icon?: string | undefined;
  /** The air does not move while these hold. */
  readonly stopped_if: Conditions;
}

/** A select as a row of choices. */
export interface OptionsBlock extends BlockBase, ControlRow {
  readonly type: "options";
}

/** A number with − and +. */
export interface StepperBlock extends BlockBase, ControlRow {
  readonly type: "stepper";
}

/** A room's lamps as big tiles. */
export interface LampsBlock extends BlockBase {
  readonly type: "lamps";
  /** The room it opens. */
  readonly room?: string | undefined;
  readonly items: readonly IconRow[];
}

/** Switches. */
export interface SwitchesBlock extends BlockBase {
  readonly type: "switches";
  readonly items: readonly (ControlRow & IconRow)[];
  /** They stand two in a row. */
  readonly two: boolean;
}

/** Controls under one heading, each as its entity suits or `as` says. */
export interface GroupBlock extends BlockBase {
  readonly type: "group";
  /** Each row's `disabled_if` is the group's where it has none. */
  readonly items: readonly (ControlRow & ItemRow)[];
}

/** Big buttons. */
export interface ButtonsBlock extends BlockBase {
  readonly type: "buttons";
  readonly items: readonly Button[];
}

/** Rows: a name and its value. */
export interface ListBlock extends BlockBase {
  readonly type: "list";
  readonly items: readonly IconRow[];
}

/** Settings, folded away. */
export interface SettingsBlock extends BlockBase {
  readonly type: "settings";
  /** Default `Settings`. */
  readonly title: string;
  readonly items: readonly ItemRow[];
}

/** A history chart. */
export interface HistoryBlock extends BlockBase {
  readonly type: "history";
  readonly entities: readonly HistoryLine[];
  /** Default the first of `periods`, else 24. */
  readonly hours: number;
  readonly periods: readonly number[];
  readonly shade: Shade | null;
}

/** When each of some things was on, a row for each. */
export interface TimelineBlock extends BlockBase {
  readonly type: "timeline";
  readonly items: readonly (HeatSource & { readonly label?: string | undefined })[];
  readonly hours: number;
  readonly color: string;
}

/** How much was used each day, as bars. */
export interface DailyBlock extends BlockBase {
  readonly type: "daily";
  /** The meter whose long-term statistics are read. */
  readonly entity?: string | undefined;
  /** An entity that says today's so far; without one, the statistics do. */
  readonly today?: string | undefined;
  readonly days: number;
  readonly color: string;
  readonly precision: number;
}

/** The way to every value of a device. */
export interface DeviceBlock extends BlockBase {
  readonly type: "device";
  readonly entity?: string | undefined;
  /** Default `All values`. */
  readonly label: string;
  readonly read_only: boolean;
}

/** A block the card adds of its own. */
export interface CustomBlock extends BlockBase, CustomPart {}

/** A block of a window. */
export type Block =
  | TilesBlock
  | LevelsBlock
  | OptionsBlock
  | StepperBlock
  | LampsBlock
  | SwitchesBlock
  | GroupBlock
  | ButtonsBlock
  | ListBlock
  | SettingsBlock
  | HistoryBlock
  | TimelineBlock
  | DailyBlock
  | DeviceBlock
  | CustomBlock;

function levels(x: Yaml, speeds: readonly ValueRow[]): Levels {
  const m = yaml(x.manual);
  const manual = x.manual ? entityId(m.entity) : undefined;
  return {
    entity: entityId(x.entity),
    label: wordsOr(x.label, t("level")),
    icon: words(x.icon),
    names: renames(x.names),
    speeds,
    manual: manual
      ? {
          option: words(m.option) ?? "manual",
          entity: manual,
          label: wordsOr(m.label, t("manual")),
        }
      : null,
    disabled_if: x.disabled_if,
  };
}

function controlRow(x: Yaml): ControlRow {
  return {
    ...entityRow(x),
    as: words(x.as),
    options: renames(x.options),
    quiet: texts(x.quiet ?? ["off", "none"]),
    disabled_if: x.disabled_if,
  };
}

function iconRow(x: Yaml): IconRow {
  return { ...itemRow(x), icon: words(x.icon) };
}

function history(b: Yaml, base: BlockBase): HistoryBlock {
  const periods = list(b.periods)
    .map(Number)
    .filter((h) => h > 0);
  const s = b.shade ? (typeof b.shade === "string" ? { entity: b.shade } : yaml(b.shade)) : null;
  const lines = refs(b.entities).flatMap((x) => {
    const entity = entityId(x.entity);
    return entity ? [{ x, entity }] : [];
  });
  return {
    ...base,
    type: "history",
    entities: lines.map(({ x, entity }, i) => ({
      entity,
      label: words(x.label),
      color: text(or(words(x.color), LINE_COLORS[i % LINE_COLORS.length])),
      step: !!x.step,
      dash: !!x.dash,
      unit: words(x.unit),
    })),
    hours: Number(b.hours) || or(periods[0], 24),
    periods,
    shade: s && {
      entity: entityId(s.entity),
      is: texts(s.is ?? (String(s.entity).startsWith("binary_sensor.") ? "on" : "heating")),
      label: wordsOr(s.label, t("heating")),
      color: wordsOr(s.color, "#f2b45c55"),
      list: !!s.list,
    },
  };
}

/** A block read from its YAML; a type the card does not build itself is kept as written. */
export function readBlock(b: Yaml): Block {
  const base: BlockBase = {
    title: words(b.title),
    icon: words(b.icon),
    collapse: !b.collapse ? false : b.collapse === "open" ? "open" : "closed",
    visibility: b.visibility,
  };
  const type = b.type;
  switch (type) {
    case "tiles":
      return {
        ...base,
        type,
        items: rows(b).map((x) => ({
          ...iconRow(x),
          precision: precision(x.precision),
          secondary: entityId(x.secondary),
          secondary_label: words(x.secondary_label),
          warn_if: x.warn_if,
        })),
      };
    case "levels":
      return {
        ...base,
        ...levels(b, refs(b.speeds).map(valueRow)),
        type,
        stopped_if: b.stopped_if,
      };
    case "options":
    case "stepper":
      return { ...base, ...controlRow(b), type };
    case "lamps":
      return { ...base, type, room: words(b.room), items: rows(b).map(iconRow) };
    case "switches":
      return {
        ...base,
        type,
        items: rows(b).map((x) => ({ ...controlRow(x), ...iconRow(x) })),
        two: Number(b.columns) === 2,
      };
    case "group": {
      const all = b.disabled_if;
      return {
        ...base,
        type,
        items: rows(b).map((x) => ({
          ...controlRow(x),
          ...itemRow(x),
          disabled_if: x.disabled_if ?? all,
        })),
      };
    }
    case "buttons":
      return {
        ...base,
        type,
        items: rows(b).map((x) => ({
          ...iconRow(x),
          protect: !!x.protect,
          disabled_if: x.disabled_if,
        })),
      };
    case "list":
      return { ...base, type, items: rows(b).map(iconRow) };
    case "settings":
      return { ...base, type, title: wordsOr(b.title, t("settings")), items: rows(b).map(itemRow) };
    case "history":
      return history(b, base);
    case "timeline": {
      const is = b.is;
      return {
        ...base,
        type,
        items: refs(b.items ?? b.entities).flatMap((x) => {
          const source = heatSource(
            { entity: x.entity, attribute: x.attribute, is: x.is ?? is },
            "heating",
          );
          return source ? [{ ...source, label: words(x.label) }] : [];
        }),
        hours: numberOr(b.hours, 24),
        color: wordsOr(b.color, "#f2a04c"),
      };
    }
    case "daily":
      return {
        ...base,
        type,
        entity: entityId(b.entity),
        today: entityId(b.today),
        days: numberOr(b.days, 14),
        color: wordsOr(b.color, "#4db4ff"),
        precision: numberOr(b.precision, 0),
      };
    case "device":
      return {
        ...base,
        type,
        entity: entityId(b.entity),
        label: wordsOr(b.label, t("allValues")),
        read_only: b.read_only === true,
      };
    default:
      return { ...base, type: "part", name: String(type), options: b };
  }
}

// ---------- windows ----------

/** How well a device is heard, as five bars. */
export interface Signal {
  readonly entity?: string | undefined;
  /** The value of one bar; default 0. */
  readonly min: number;
  /** The value of five bars; default 5. */
  readonly max: number;
  /** On while it is not heard at all. */
  readonly lost?: string | undefined;
}

/** What a window, and each of its tabs, shows. */
export interface WindowPane {
  /** The rules of its status line, as Home Assistant's conditions; none without `status:`. */
  readonly status: readonly Yaml[] | null;
  readonly hero: Hero | null;
  readonly blocks: readonly Block[];
  readonly signal?: Signal | undefined;
}

/** A tab of a window. */
export interface WindowTab extends WindowPane {
  /** Its address; default its `car`, else its number. */
  readonly key: string;
  /** Default none. */
  readonly title: string;
  /** The car it is of, as the YAML gives it. */
  readonly car?: unknown;
  /** The name of what says something beside its title. */
  readonly badge?: string | undefined;
}

/** A window put together in the YAML. */
export interface WindowConfig extends WindowPane {
  /** Without one, the window's name. */
  readonly title?: string | undefined;
  readonly picture?: string | undefined;
  readonly tabs: readonly WindowTab[];
}

/** A value as text the way a car's number or name is compared: a string, a number or a boolean. */
function scalar(v: unknown): string {
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : "";
}

function pane(x: Yaml): WindowPane {
  const s = x.signal;
  const sig = s ? (typeof s === "string" ? { entity: s } : yaml(s)) : null;
  return {
    status: x.status == null ? null : list(x.status).filter(isYaml),
    hero: x.hero ? readHero(yaml(x.hero)) : null,
    blocks: list(x.blocks).map((b) => readBlock(yaml(b))),
    ...(sig
      ? {
          signal: {
            entity: entityId(sig.entity),
            min: Number(sig.min ?? 0),
            max: Number(sig.max ?? 5),
            lost: entityId(sig.lost),
          },
        }
      : {}),
  };
}

/**
 * A window read from its YAML. With the cars of the charging window, a tab of a car without a
 * `key:` has the car's number as its key, whether `car:` gives its number or its name.
 */
export function readWindow(value: unknown, cars?: readonly Yaml[]): WindowConfig {
  const w = yaml(value);
  return {
    ...pane(w),
    title: words(w.title),
    picture: words(w.picture),
    tabs: list(w.tabs)
      .filter(isYaml)
      .map((t, i) => {
        const car = t.car;
        const key =
          cars && car != null && t.key == null
            ? String(
                /^\d+$/.test(scalar(car)) ? Number(car) : cars.findIndex((k) => k.name === car),
              )
            : text(t.key ?? car ?? i);
        return {
          ...pane(t),
          key,
          title: words(t.title) ?? "",
          car,
          badge: words(t.badge),
        };
      }),
  };
}

/**
 * The windows of the YAML by name, each a mapping; the one `ev.window` names knows its cars' tabs
 * by their numbers.
 */
export function readWindows(
  value: unknown,
  ev?: { readonly window?: string | undefined; readonly cars: readonly Yaml[] },
): Readonly<Record<string, WindowConfig>> {
  return Object.fromEntries(
    Object.entries(yaml(value)).flatMap(([name, w]): [string, WindowConfig][] =>
      isYaml(w) ? [[name, readWindow(w, ev?.window === name ? ev.cars : undefined)]] : [],
    ),
  );
}

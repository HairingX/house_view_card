/**
 * What the card knows of the charger and the cars, as its parts pass it between them.
 *
 * @packageDocumentation
 */

import type { Yaml } from "../../core/values.ts";
import type { WindowPane, WindowTab } from "../../config/windows.ts";
import type { Ctx } from "../windows.ts";

export type {
  CarNow,
  ChargerKind,
  ChargerNow,
  Group,
  GroupRow,
  Light,
  Phases,
  Plan,
} from "../../model/ev.ts";
export type { Cheapest, PricePoint, PriceWindow } from "../../model/prices.ts";

/** What one of the charger's tabs refreshes. */
export type Redraw = () => void;

/** A choice just made, shown until the charger confirms it. */
export interface Pending {
  readonly v: string;
  readonly t: number;
}

/** What a mode is: its option, or false or null for a mode the charger does not have. */
export type ModeOption = string | false | null | undefined;

/** What the charger's parts in one window share. */
export interface Shared {
  /** The charger's configuration. */
  readonly g: Yaml;
  /** The charge modes, by name: the option each is. */
  readonly M: Readonly<Record<string, ModeOption>>;
  /** Normal, Force and Pause, by name: the option each is. */
  readonly F: Readonly<Record<string, string>>;
  /** Chooses an option of a select. */
  readonly sel: (id: unknown, option: unknown) => void;
  /** Sets a number. */
  readonly num: (id: unknown, value: number) => void;
  readonly pend: Map<string, Pending>;
  /** The value of an entity, or what was just chosen for it while the charger has not taken it. */
  readonly eff: (k: string, id: unknown) => string | undefined;
  /** Remembers what was just chosen. */
  readonly setP: (k: string, v: string | number) => void;
  /** Gives the charger the energy the car misses to its target, once. */
  readonly readyEnergy: (target?: number) => void;
  /** The charger cannot be reached. */
  readonly down: () => boolean;
  /** The unit of the price limit. */
  readonly pu: () => string;
}

/** A hero or a block of a window. */
export type PartFn = (c: Ctx, el: HTMLElement, x: Yaml, tab?: WindowPane) => Redraw | null;

/** What a tab says beside its title: the dot's class and a value. */
export type BadgeFn = (c: Ctx, tab: WindowTab) => readonly [string, string] | null;

/** The parts the charging window is built of. */
export interface EvParts {
  readonly heroes: Readonly<Record<string, PartFn>>;
  readonly blocks: Readonly<Record<string, PartFn>>;
  readonly badges: Readonly<Record<string, BadgeFn>>;
}

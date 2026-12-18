/**
 * What a tap or a hold does, as `tap_action` and `hold_action` say it: Home Assistant's own
 * actions, which Home Assistant carries out, and the card's own, which open its windows.
 *
 * @packageDocumentation
 */

import { isYaml, type Yaml } from "../core/values.ts";

/** Home Assistant's actions, as its dashboards take them in `tap_action` and `hold_action`. */
export const HA_ACTIONS = [
  "more-info",
  "toggle",
  "perform-action",
  "navigate",
  "url",
  "assist",
  "none",
] as const;

/** The card's own actions: its device window, Home Assistant's device page, a window, the media panel, turning on only. */
export const CARD_ACTIONS = ["device", "device-page", "window", "media", "turn-on"] as const;

/** An action's name. */
export type ActionName = (typeof HA_ACTIONS)[number] | (typeof CARD_ACTIONS)[number];

/** An action with what it is given, such as `navigation_path` or `perform_action`. */
export interface ActionConfig extends Yaml {
  readonly action: ActionName;
}

const NAMES: ReadonlySet<string> = new Set<string>([...HA_ACTIONS, ...CARD_ACTIONS]);
const CARD: ReadonlySet<string> = new Set<string>(CARD_ACTIONS);

/** The action written, or undefined when none is, or it names no action the card knows. */
export function readAction(value: unknown): ActionConfig | undefined {
  if (!isYaml(value) || typeof value.action !== "string" || !NAMES.has(value.action))
    return undefined;
  return value as ActionConfig;
}

/** Whether the card carries the action out itself rather than Home Assistant. */
export function isCardAction(action: ActionConfig): boolean {
  return CARD.has(action.action);
}

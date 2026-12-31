/**
 * A room's receiver and TV: which of the receiver's inputs are offered.
 *
 * @packageDocumentation
 */

import { strings } from "../core/values.ts";

/** An input still called by the name it left the factory with: it is not in use. */
const FACTORY = /^(AV|AUDIO|HDMI|PHONO|OPTICAL|COAXIAL)\s?\d*$|^(V-AUX|MULTI CH|PHONO)$/i;

/**
 * The receiver's inputs as it lists them, each once, without those `hide` names; with `renamed`,
 * only the inputs that were given a name of their own on the receiver.
 */
export function mediaSources(sourceList: unknown, hide: unknown, renamed: boolean): string[] {
  const hidden = new Set(strings(hide));
  const all = Array.isArray(sourceList) ? strings(sourceList) : [];
  return [...new Set(all)].filter((s) => !hidden.has(s) && !(renamed && FACTORY.test(s)));
}

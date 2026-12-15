/**
 * A made-up Home Assistant for the tests: states by entity id, and every service call kept.
 *
 * @packageDocumentation
 */

import type { Hass, HassEntity } from "../../src/core/hass.ts";

/** A state: the state alone, or with its attributes. */
export type StateSpec = string | readonly [string, Readonly<Record<string, unknown>>?];

/** An entity's state, as Home Assistant gives it. */
export function entity(
  id: string,
  state: string,
  attributes: Readonly<Record<string, unknown>> = {},
  changed = "2026-01-01T00:00:00Z",
): HassEntity {
  return { entity_id: id, state, attributes, last_changed: changed, last_updated: changed };
}

/** A service call made. */
export interface Call {
  readonly domain: string;
  readonly service: string;
  readonly data: unknown;
}

/** A Home Assistant with these states, and the calls made to it. */
export function fakeHass(
  states: Readonly<Record<string, StateSpec>> = {},
  more: Partial<Hass> = {},
): Hass & { calls: Call[] } {
  const calls: Call[] = [];
  const all: Record<string, HassEntity> = {};
  for (const [id, spec] of Object.entries(states)) {
    const [state, attrs] = typeof spec === "string" ? [spec, {}] : spec;
    all[id] = entity(id, state, attrs ?? {});
  }
  return {
    states: all,
    calls,
    callService: (domain: string, service: string, data?: unknown) => {
      calls.push({ domain, service, data });
      return Promise.resolve();
    },
    ...more,
  };
}

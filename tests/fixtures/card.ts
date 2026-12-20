/**
 * The card mounted in the page for a test: its configuration given inline, its house pack's
 * manifest served by a stubbed `fetch`, and a made-up Home Assistant.
 *
 * @packageDocumentation
 */

import { vi } from "vitest";
import "../../src/index.ts";

import type { HouseView } from "../../src/ui/card.ts";
import { HouseViewCard } from "../../src/ui/host.ts";
import type { Hass } from "../../src/core/hass.ts";
import { fakeHass, type StateSpec } from "./hass.ts";

/** A small house pack: a flat plan, 1000 by 600, and no light layers. */
export const MANIFEST = {
  format: 1,
  day: "day.jpg",
  night: "night.jpg",
  width: 1000,
  height: 600,
  lights: [],
};

/** What a mounted card is tested with. */
export interface Mounted {
  /** The house the card shows. */
  readonly card: HouseView;
  /** The card itself, as Home Assistant has it. */
  readonly host: HouseViewCard;
  readonly hass: Hass & { calls: { domain: string; service: string; data: unknown }[] };
  /** Gives the card Home Assistant again, with these states changed. */
  readonly set: (states: Readonly<Record<string, StateSpec>>) => void;
}

/** Answers `fetch` with these files, by their address. */
export function serve(files: Readonly<Record<string, unknown>>): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const body = files[url];
      if (body === undefined) return Promise.resolve(new Response("", { status: 404 }));
      const text = typeof body === "string" ? body : JSON.stringify(body);
      return Promise.resolve(new Response(text, { status: 200 }));
    }),
  );
}

/**
 * Builds the house again from its configuration and pack as they stand, as a new load of them
 * does, with these options not known.
 */
export function rebuild(card: HouseView, issues: readonly string[] = []): void {
  card.show({
    kind: "house",
    yaml: {},
    config: card._config,
    manifest: card._m,
    base: "/local/",
    issues,
  });
}

/** Lets the card's promises and timers of zero settle. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

/**
 * Mounts the card with this configuration (the manifest at `/local/m.json` unless it names
 * another) and these states, and waits until it is built.
 */
export async function mount(
  config: Readonly<Record<string, unknown>>,
  states: Readonly<Record<string, StateSpec>> = {},
  manifest: unknown = MANIFEST,
): Promise<Mounted> {
  serve({ "/local/m.json": manifest });
  const host = new HouseViewCard();
  host.setConfig({ background: { manifest: "/local/m.json" }, ...config });
  document.body.append(host);
  let hass = fakeHass(states);
  host.hass = hass;
  await settle();
  const card = host.house;
  if (!card) throw new Error("the card shows no house");
  const set = (changed: Readonly<Record<string, StateSpec>>): void => {
    const next = fakeHass({ ...states, ...changed });
    next.calls.push(...hass.calls);
    hass = next;
    host.hass = hass;
  };
  return {
    card,
    host,
    get hass() {
      return hass;
    },
    set,
  };
}

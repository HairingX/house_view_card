/**
 * What the dashboard's card picker and visual editor ask of the card: the configuration a new card
 * starts with, and the form that edits it.
 *
 * @packageDocumentation
 */

import type { Yaml } from "../core/values.ts";

/** The path a new card's configuration file is given, as the documentation sets it up. */
export const STUB_CONFIG: Readonly<Yaml> = { config: "/local/house3d/house.yaml" };

/** A field of Home Assistant's form, as far as the card names one. */
export interface FormField {
  readonly name: string;
  readonly required?: boolean;
  readonly selector?: Readonly<Record<string, Readonly<Yaml>>>;
}

/** A visual editor's form, as Home Assistant renders it from `getConfigForm()`. */
export interface ConfigForm {
  readonly schema: readonly FormField[];
  /** The label of a field; undefined for Home Assistant's own. */
  computeLabel(field: { readonly name: string }): string | undefined;
  /** The help below a field; undefined for none. */
  computeHelper(field: { readonly name: string }): string | undefined;
  /** Throws when the configuration holds more than the form shows, so that it is edited in YAML. */
  assertConfig(config: Yaml): void;
}

/** The keys the form shows; `type` is the dashboard's own. */
const FORM_KEYS = new Set(["type", "config"]);

/** The form that edits the path to the configuration file; everything else is written in YAML. */
export function configForm(): ConfigForm {
  return {
    schema: [{ name: "config", required: true, selector: { text: {} } }],
    computeLabel: ({ name }) => (name === "config" ? "Configuration file" : undefined),
    computeHelper: ({ name }) =>
      name === "config" ? "The card's YAML file, such as /local/house3d/house.yaml" : undefined,
    assertConfig(config) {
      for (const key of Object.keys(config)) {
        if (!FORM_KEYS.has(key)) throw new Error(`${key} is edited in YAML`);
      }
    },
  };
}

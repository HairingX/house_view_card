/**
 * The card's configuration and house pack, fetched and read before anything is drawn.
 *
 * @packageDocumentation
 */

import { load as loadYaml } from "js-yaml";
import { isYaml, yaml, type Yaml } from "../core/values.ts";
import { warn } from "../core/log.ts";
import { idleUi, normalize, type CardConfig } from "../config/card.ts";
import { HOUSE, MANIFEST } from "../config/house-schema.ts";
import { readManifest, type Manifest } from "../config/manifest.ts";
import { normMusic } from "../config/music.ts";
import { issueText, speak, unknownKeys } from "../config/schema.ts";
import type { MusicPageOptions } from "./music/page.ts";

/** A house, read: its configuration and its pack. */
export interface LoadedHouse {
  readonly kind: "house";
  /** The configuration as written, every text in each of its languages. */
  readonly yaml: Yaml;
  /** The configuration read, its texts in the language Home Assistant showed. */
  readonly config: CardConfig;
  /** The pack's manifest, with the pictures' size. */
  readonly manifest: Manifest & { readonly width: number; readonly height: number };
  /** The folder of the house pack, where its pictures are. */
  readonly base: string;
  /** The options the card does not know, each as a line to read. */
  readonly issues: readonly string[];
}

/** The Music page, read. */
export interface LoadedMusic {
  readonly kind: "music";
  /** The configuration as written, every text in each of its languages. */
  readonly yaml: Yaml;
  /** The page's options, their texts in the language Home Assistant showed. */
  readonly options: MusicPageOptions;
}

/** What a configuration loads into. */
export type Loaded = LoadedHouse | LoadedMusic;

/** The first line of what went wrong. */
export function firstLine(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  const end = message.indexOf("\n");
  return end < 0 ? message : message.slice(0, end);
}

/** The configuration with every text in the language Home Assistant shows. */
function spoken(raw: Yaml): Yaml {
  return yaml(speak(raw, HOUSE));
}

/**
 * The Music page's options from a configuration in one language.
 *
 * @throws An error when the configuration has no `music:`.
 */
function musicOptions(said: Yaml): MusicPageOptions {
  const music = normMusic(said.music);
  if (!music) throw new Error("page: music needs music: in the configuration");
  return { music, idle: idleUi(yaml(said.ui).idle) };
}

/** What was loaded, read again in the language Home Assistant shows now. */
export function inLanguage(loaded: Loaded): Loaded {
  const said = spoken(loaded.yaml);
  return loaded.kind === "house"
    ? { ...loaded, config: normalize(said) }
    : { ...loaded, options: musicOptions(said) };
}

/** Reads a configuration file of the house: YAML, or nothing. */
async function fetchConfig(url: string): Promise<Yaml> {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${url}: HTTP ${String(r.status)}`);
  const text = await r.text();
  let file: unknown;
  try {
    file = loadYaml(text);
  } catch (e) {
    throw new Error(`${url}: ${firstLine(e)}`, { cause: e });
  }
  return isYaml(file) ? file : {};
}

/**
 * Loads what the card's own configuration says: its file added under it, checked for options the
 * card does not know (said in the console), then the house pack it names.
 *
 * @throws An error saying what could not be fetched or read.
 */
export async function loadCard(inline: Yaml): Promise<Loaded> {
  const file = typeof inline.config === "string" ? await fetchConfig(inline.config) : {};
  const fileUi = file.ui;
  const inlineUi = inline.ui;
  // ui: options in the card's own config add to the file's.
  const raw: Yaml = {
    ...file,
    ...inline,
    ...(isYaml(fileUi) && isYaml(inlineUi) ? { ui: { ...fileUi, ...inlineUi } } : {}),
  };
  const issues = unknownKeys(raw, HOUSE).map(issueText);
  if (issues.length) warn(`options not known\n${issues.join("\n")}`);
  const said = spoken(raw);
  if (raw.page === "music") return { kind: "music", yaml: raw, options: musicOptions(said) };
  const config = normalize(said);
  const man = config.background.manifest;
  if (!man) throw new Error("background.manifest is required");
  const base = man.replace(/[^/]*$/, "");
  const res = await fetch(man, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${man}: HTTP ${String(res.status)}`);
  const json: unknown = await res.json();
  const read = readManifest(json, man);
  const packIssues = unknownKeys(json, MANIFEST).map((i) => `${man}: ${issueText(i)}`);
  if (packIssues.length) warn(`options not known\n${packIssues.join("\n")}`);
  let { width, height } = read;
  if (!width || !height) {
    // A flat floor plan without its size: read it from the picture.
    const img = new Image();
    img.src = `${base}${read.day}`;
    await img.decode();
    width = img.naturalWidth;
    height = img.naturalHeight;
  }
  return {
    kind: "house",
    yaml: raw,
    config,
    manifest: { ...read, width, height },
    base,
    issues: [...issues, ...packIssues],
  };
}

/**
 * What a picture or icon the YAML sets is: an icon, an image, an entity's own picture, an
 * integration's logo, or a picture drawn as a shape in the colour around it.
 *
 * @packageDocumentation
 */

import { text } from "../core/values.ts";

/** The kinds of picture the YAML can set where an icon goes. */
export type PicKind = "url" | "tint" | "brand" | "entity" | "icon";

/**
 * What the value is: an image (`/local/x.png`, `https://...`, `data:image/...`), `tint:<picture>`,
 * `brand:<integration>`, an entity (its picture, else its icon), or else an icon (`mdi:x`).
 */
export function picKind(value: unknown): PicKind {
  const x = value ? text(value) : "";
  if (/^(\/|https?:\/\/|data:image\/)/.test(x)) return "url";
  if (/^tint:./.test(x)) return "tint";
  if (x.startsWith("brand:")) return "brand";
  if (/^[a-z_]+\.[a-z0-9_]+$/.test(x)) return "entity";
  return "icon";
}

/** The integration a `brand:<integration>` names, or null when the value is none. */
export function brandName(value: unknown): string | null {
  const m = /^brand:([a-z0-9_]+)$/.exec(text(value));
  return m?.[1] ?? null;
}

/**
 * Where an integration's logo is: through Home Assistant's brands API with its token, or, on a
 * Home Assistant without that API (`token` false), from the public brands site. The logo for a
 * dark background is asked for first.
 */
export function brandUrl(name: string, token: string | false): string {
  const img = `${name}/dark_icon.png`;
  if (token === false) return `https://brands.home-assistant.io/${img}`;
  return `/api/brands/integration/${img}?token=${encodeURIComponent(token)}`;
}

/** The plain logo in place of the one for a dark background. */
export function plainLogo(url: string): string {
  return url.replace("/dark_", "/");
}

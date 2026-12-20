/**
 * The house pack's `manifest.json`: the pictures of the house, its light layers, its rooms and how
 * the pictures map to the house, read and checked.
 *
 * @packageDocumentation
 */

import { isYaml, list, nonEmpty, num, point, str, type Point, type Yaml } from "../core/values.ts";

/**
 * One picture of a light's layer: its file, or its file cut to the part its light reaches and the
 * box it was cut from, `[x0, y0, x1, y1]` in pixels of the whole picture, x1 and y1 left out.
 */
export type LayerImage =
  string | { readonly src: string; readonly box?: readonly [number, number, number, number] };

/** A light's layer in the house pack: the light rendered on its own, laid over the house. */
export interface ManifestLight {
  readonly entity: string;
  /** One picture, or several. */
  readonly image: string | readonly LayerImage[];
  /** Whether it takes the light's colour. */
  readonly neutral?: boolean | undefined;
  readonly gain?: number | undefined;
  /** Where its lamps are in a room's own picture. */
  readonly at?: Point | undefined;
  /** False when its lamps are in the next room. */
  readonly inside?: boolean | undefined;
}

/** A room in the house pack: its own render, and how it maps to the plan. */
export interface RoomPack {
  readonly id?: string | undefined;
  readonly day?: string | undefined;
  readonly night?: string | undefined;
  readonly outline?: readonly Point[] | undefined;
  readonly crop?: readonly number[] | undefined;
  /** The room camera's projection: three rows of four. */
  readonly room?: readonly (readonly number[])[] | undefined;
  /** The room's floor in the house, in metres. */
  readonly floor?: readonly Point[] | undefined;
  readonly floor_z?: number | undefined;
  /** The plan's projection: two rows of four. */
  readonly plan?: readonly (readonly number[])[] | undefined;
  /** The room picture's width and height. */
  readonly size?: readonly [number, number] | undefined;
  readonly lights?: readonly ManifestLight[] | undefined;
}

/** A flat plan's projection: how east and north run across the picture. */
export interface Projection {
  readonly ux: number;
  readonly uy: number;
  readonly vx: number;
  readonly vy: number;
}

/** The house pack's `manifest.json`. */
export interface Manifest {
  readonly day: string;
  readonly night?: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly lights: readonly ManifestLight[];
  readonly projection?: Projection | undefined;
  /** Where north points on a flat plan, degrees clockwise from up. */
  readonly north?: number | undefined;
  readonly background?:
    { readonly night?: string | undefined; readonly day?: string | undefined } | undefined;
  readonly rooms?: readonly RoomPack[] | undefined;
  /** Changes when the pictures do, so a browser fetches them anew. */
  readonly revision?: string | number | undefined;
  /** The part of the picture a small house shows, as a box: x0, y0, x1, y1. */
  readonly view?: readonly number[] | undefined;
}

/** A manifest as read, before the size of a flat plan's picture is known. */
export type ManifestRead = Omit<Manifest, "width" | "height"> & {
  readonly width: number | undefined;
  readonly height: number | undefined;
};

/** A size given and not zero; a flat plan without one is measured from its picture. */
function positive(value: unknown): number | undefined {
  const n = num(value);
  return n === 0 ? undefined : n;
}

function numbers(value: unknown): number[] {
  return list(value).filter((v): v is number => typeof v === "number");
}

function points(value: unknown): Point[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return (value as readonly unknown[]).map(point).filter((p): p is Point => p !== undefined);
}

function rows(value: unknown): number[][] | undefined {
  return Array.isArray(value) ? (value as readonly unknown[]).map(numbers) : undefined;
}

function layerImage(value: unknown): LayerImage | null {
  if (typeof value === "string") return value;
  if (!isYaml(value) || typeof value.src !== "string") return null;
  const b = value.box;
  if (Array.isArray(b) && b.length === 4 && b.every((n) => typeof n === "number")) {
    const [x0, y0, x1, y1] = b as [number, number, number, number];
    return { src: value.src, box: [x0, y0, x1, y1] };
  }
  return { src: value.src };
}

function images(value: unknown): string | readonly LayerImage[] {
  if (typeof value === "string") return value;
  return list(value)
    .map(layerImage)
    .filter((v): v is LayerImage => v !== null);
}

function light(l: Yaml): ManifestLight {
  return {
    entity: str(l.entity) ?? "",
    image: images(l.image),
    neutral: typeof l.neutral === "boolean" ? l.neutral : undefined,
    gain: num(l.gain),
    at: point(l.at),
    inside: typeof l.inside === "boolean" ? l.inside : undefined,
  };
}

function lights(value: unknown): ManifestLight[] {
  return list(value).filter(isYaml).map(light);
}

function size(value: unknown): readonly [number, number] | undefined {
  const p = point(value);
  return p ? [p[0], p[1]] : undefined;
}

function room(r: Yaml): RoomPack {
  return {
    id: str(r.id),
    day: str(r.day),
    night: str(r.night),
    outline: points(r.outline),
    crop: Array.isArray(r.crop) ? numbers(r.crop) : undefined,
    room: rows(r.room),
    floor: points(r.floor),
    floor_z: num(r.floor_z),
    plan: rows(r.plan),
    size: size(r.size),
    lights: Array.isArray(r.lights) ? lights(r.lights) : undefined,
  };
}

function projection(value: unknown): Projection | undefined {
  if (!isYaml(value)) return undefined;
  const { ux, uy, vx, vy } = value;
  if (typeof ux !== "number" || typeof uy !== "number") return undefined;
  if (typeof vx !== "number" || typeof vy !== "number") return undefined;
  return { ux, uy, vx, vy };
}

function background(value: unknown): Manifest["background"] {
  if (!isYaml(value)) return undefined;
  return { night: str(value.night), day: str(value.day) };
}

/** The format of house pack this card reads. */
export const PACK_FORMAT = 1;

/**
 * Reads a house pack's manifest.
 *
 * @param source - Where it was fetched from, for the error.
 * @throws Error when it does not say it is a format this card reads, or names no picture of the
 * house.
 */
export function readManifest(json: unknown, source: string): ManifestRead {
  const m = isYaml(json) ? json : {};
  const format = num(m.format);
  if (format === undefined) throw new Error(`${source}: needs "format": ${String(PACK_FORMAT)}`);
  if (format !== PACK_FORMAT)
    throw new Error(
      `${source}: is house pack format ${String(format)}, and this card reads format ${String(PACK_FORMAT)}: update the card`,
    );
  const day = nonEmpty(m.day);
  if (!day) throw new Error(`${source}: needs "day"`);
  const revision = m.revision;
  return {
    day,
    night: str(m.night),
    width: positive(m.width),
    height: positive(m.height),
    lights: lights(m.lights),
    projection: projection(m.projection),
    north: num(m.north),
    background: background(m.background),
    rooms: Array.isArray(m.rooms) ? list(m.rooms).filter(isYaml).map(room) : undefined,
    view: Array.isArray(m.view) ? numbers(m.view) : undefined,
    revision: typeof revision === "string" || typeof revision === "number" ? revision : undefined,
  };
}

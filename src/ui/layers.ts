/**
 * A light layer's picture put on the page: a layer cut to its light is placed where it was cut
 * from in the whole picture.
 *
 * @packageDocumentation
 */

import type { LayerImage } from "../config/manifest.ts";

/**
 * Places `img` for one picture of a light's layer and gives the file to load.
 *
 * @param size - The whole picture's width and height in pixels; without it a cut layer is drawn
 *   over the whole picture.
 * @returns The picture's file, relative to the house pack.
 */
export function layerAt(
  img: HTMLImageElement,
  image: LayerImage,
  size: readonly [number, number] | undefined,
): string {
  if (typeof image === "string") return image;
  if (image.box && size) {
    const [x0, y0, x1, y1] = image.box;
    const [w, h] = size;
    Object.assign(img.style, {
      left: `${String((x0 / w) * 100)}%`,
      top: `${String((y0 / h) * 100)}%`,
      width: `${String(((x1 - x0) / w) * 100)}%`,
      height: `${String(((y1 - y0) / h) * 100)}%`,
    });
  }
  return image.src;
}

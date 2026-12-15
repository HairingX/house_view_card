/**
 * The part of the picture the card shows: it follows the screen's shape.
 *
 * `min` is everything placed on the plan, with a margin, and `background.crop.min` (the house's
 * outline): never cut. `max` is the whole picture, or `background.crop.max`. The smallest crop
 * with the screen's shape that holds `min` is shown, so the house is as large as it can be; bars
 * only when `max` runs out.
 *
 * @packageDocumentation
 */

import type { Point } from "../core/values.ts";

/** A box on the picture: x0, y0, x1, y1, as fractions of its width and height. */
export type Box = readonly [number, number, number, number];

/** What must show, and what may. */
export interface CropBounds {
  readonly min: Box;
  readonly max: Box;
}

/** The part of the picture shown: its corner, width and height, as fractions. */
export interface CropWindow {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
}

/** A box from what the YAML gives, when it is four numbers. */
export function box(v: readonly number[] | undefined): Box | undefined {
  if (!v || v.length < 4) return undefined;
  const [a = 0, b = 0, c = 0, d = 0] = v;
  return [a, b, c, d];
}

/**
 * What must show and what may.
 *
 * @param pts - Everything placed on the plan.
 * @param margin - Spare room around it, as a fraction of the picture.
 * @param min - What must show besides, such as the house's outline.
 * @param max - The most that may show.
 */
export function cropBounds(
  pts: readonly Point[],
  margin: number,
  min: Box | undefined,
  max: Box = [0, 0, 1, 1],
): CropBounds {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const boxes: Box[] = pts.length
    ? [
        [
          Math.min(...xs) - margin,
          Math.min(...ys) - margin,
          Math.max(...xs) + margin,
          Math.max(...ys) + margin,
        ],
      ]
    : [];
  if (min) boxes.push(min);
  const joined: Box = boxes.length
    ? [
        Math.min(...boxes.map((b) => b[0])),
        Math.min(...boxes.map((b) => b[1])),
        Math.max(...boxes.map((b) => b[2])),
        Math.max(...boxes.map((b) => b[3])),
      ]
    : max;
  return {
    min: [
      Math.max(joined[0], max[0]),
      Math.max(joined[1], max[1]),
      Math.min(joined[2], max[2]),
      Math.min(joined[3], max[3]),
    ],
    max,
  };
}

/**
 * The part of the picture shown on a screen of the given size.
 *
 * @param W - The picture's width.
 * @param H - The picture's height.
 * @param cw - The screen's width; 0 before it is known.
 * @param ch - The screen's height.
 * @param adaptive - Whether the crop follows the screen's shape; otherwise `max` shows.
 */
export function cropWindow(
  { min, max }: CropBounds,
  W: number,
  H: number,
  cw: number,
  ch: number,
  adaptive: boolean,
): CropWindow {
  let x0 = max[0];
  let y0 = max[1];
  let w = max[2] - max[0];
  let h = max[3] - max[1];
  if (cw > 0 && ch > 0 && adaptive) {
    const A = cw / ch;
    const mw = (min[2] - min[0]) * W;
    const mh = (min[3] - min[1]) * H;
    let pw = mw / mh < A ? mh * A : mw;
    let ph = mw / mh < A ? mh : mw / A;
    pw = Math.min(pw, (max[2] - max[0]) * W);
    ph = Math.min(ph, (max[3] - max[1]) * H);
    w = pw / W;
    h = ph / H;
    const cx = (min[0] + min[2]) / 2;
    const cy = (min[1] + min[3]) / 2;
    x0 = Math.min(Math.max(cx - w / 2, max[0]), max[2] - w);
    y0 = Math.min(Math.max(cy - h / 2, max[1]), max[3] - h);
  }
  return { x0, y0, w, h };
}

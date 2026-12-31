/**
 * Markers placed close together on a small screen pushed apart, just enough not to cover each
 * other. Their places in the configuration stay as they are; only the drawing moves.
 *
 * @packageDocumentation
 */

/** A marker's box on screen: its centre and half its size, and how far it is pushed. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  /** Half its width and height, with a little room. */
  readonly w: number;
  readonly h: number;
  /** A label, such as a temperature tile: it gives way to an icon. */
  readonly big: boolean;
  dx: number;
  dy: number;
}

/** Pushes apart the spots that overlap, in place, in at most forty rounds. */
export function declutter(box: readonly Spot[]): void {
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (const [i, a] of box.entries())
      for (const b of box.slice(i + 1)) {
        const ax = a.x + a.dx;
        const ay = a.y + a.dy;
        const bx = b.x + b.dx;
        const by = b.y + b.dy;
        const ox = a.w + b.w - Math.abs(ax - bx);
        const oy = a.h + b.h - Math.abs(ay - by);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        // An icon on a wall or a lamp stays where it is put: the label gives way.
        const wa = a.big && !b.big ? 1 : b.big && !a.big ? 0 : 0.5;
        // Side by side, a row on a desk: apart sideways, never up or down.
        const row = Math.abs(ay - by) < Math.min(a.h, b.h) * 0.8;
        if (row || ox < oy) {
          // The first stays first when both are in one place.
          const s = ax <= bx ? -1 : 1;
          a.dx += s * ox * wa;
          b.dx -= s * ox * (1 - wa);
        } else {
          const s = ay <= by ? -1 : 1;
          a.dy += s * oy * wa;
          b.dy -= s * oy * (1 - wa);
        }
      }
    if (!moved) break;
  }
}

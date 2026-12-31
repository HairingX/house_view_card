import { describe, expect, it } from "vitest";
import { declutter, type Spot } from "../../src/model/declutter.ts";

const spot = (x: number, y: number, big = false, w = 10, h = 10): Spot => ({
  x,
  y,
  w,
  h,
  big,
  dx: 0,
  dy: 0,
});

describe("markers pushed apart", () => {
  it("leaves markers apart where they are", () => {
    const s = [spot(0, 0), spot(100, 0)];
    declutter(s);
    expect(s.map((b) => [b.dx, b.dy])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it("pushes a row apart sideways, each half the way", () => {
    const s = [spot(0, 0), spot(10, 0)];
    declutter(s);
    expect(s.map((b) => b.dx)).toEqual([-5, 5]);
    const same = [spot(0, 0), spot(0, 0)];
    declutter(same);
    expect(same.map((b) => b.dx)).toEqual([-10, 10]);
  });

  it("pushes one above the other apart up and down", () => {
    const s = [spot(0, 0, false, 10, 4), spot(2, 6, false, 10, 4)];
    declutter(s);
    expect(s.map((b) => b.dy)).toEqual([-1, 1]);
    const under = [spot(2, 6, false, 10, 4), spot(0, 0, false, 10, 4)];
    declutter(under);
    expect(under.map((b) => b.dy)).toEqual([1, -1]);
    const same = [spot(0, 0, false, 20, 4), spot(0, 0, false, 20, 4)];
    declutter(same);
    expect(same.map((b) => [b.dx, b.dy])).toEqual([
      [-20, 0],
      [20, 0],
    ]);
  });

  it("moves the label, not the icon", () => {
    const s = [spot(0, 0, true), spot(10, 0)];
    declutter(s);
    expect(s.map((b) => b.dx)).toEqual([-10, 0]);
    const t = [spot(0, 0), spot(10, 0, true)];
    declutter(t);
    expect(t.map((b) => b.dx)).toEqual([0, 10]);
  });

  it("gives up after forty rounds", () => {
    const s = Array.from({ length: 12 }, () => spot(0, 0, false, 50, 50));
    declutter(s);
    expect(s.some((b) => b.dx !== 0)).toBe(true);
  });
});

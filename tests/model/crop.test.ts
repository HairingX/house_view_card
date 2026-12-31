import { describe, expect, it } from "vitest";
import { box, cropBounds, cropWindow } from "../../src/model/crop.ts";

describe("what must show", () => {
  it("is everything placed, with a margin, and what the YAML adds", () => {
    expect(
      cropBounds(
        [
          [0.4, 0.5],
          [0.6, 0.7],
        ],
        0.1,
        undefined,
      ),
    ).toEqual({
      min: [0.30000000000000004, 0.4, 0.7, 0.7999999999999999],
      max: [0, 0, 1, 1],
    });
    expect(cropBounds([[0.4, 0.5]], 0, [0.1, 0.6, 0.2, 0.9]).min).toEqual([0.1, 0.5, 0.4, 0.9]);
  });

  it("never goes beyond what may show", () => {
    expect(
      cropBounds(
        [
          [0, 0],
          [1, 1],
        ],
        0.1,
        undefined,
        [0.2, 0.2, 0.8, 0.8],
      ).min,
    ).toEqual([0.2, 0.2, 0.8, 0.8]);
  });

  it("is all that may show when nothing is placed", () => {
    expect(cropBounds([], 0.1, undefined, [0.1, 0.1, 0.9, 0.9]).min).toEqual([0.1, 0.1, 0.9, 0.9]);
  });

  it("is a box only when the YAML gives four numbers", () => {
    expect(box(undefined)).toBeUndefined();
    expect(box([1, 2, 3])).toBeUndefined();
    expect(box([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });
});

describe("the part of the picture shown", () => {
  const bounds = cropBounds([], 0, [0.25, 0.25, 0.75, 0.75]);

  it("is all that may show before the screen is measured, or when it does not adapt", () => {
    expect(cropWindow(bounds, 1000, 1000, 0, 0, true)).toEqual({ x0: 0, y0: 0, w: 1, h: 1 });
    expect(cropWindow(bounds, 1000, 1000, 500, 500, false)).toEqual({ x0: 0, y0: 0, w: 1, h: 1 });
  });

  it("has the screen's shape and holds what must show", () => {
    expect(cropWindow(bounds, 1000, 1000, 400, 200, true)).toEqual({
      x0: 0,
      y0: 0.25,
      w: 1,
      h: 0.5,
    });
    expect(cropWindow(bounds, 1000, 1000, 200, 400, true)).toEqual({
      x0: 0.25,
      y0: 0,
      w: 0.5,
      h: 1,
    });
  });

  it("stays inside what may show", () => {
    const edge = cropBounds([], 0, [0, 0, 0.2, 0.2]);
    expect(cropWindow(edge, 1000, 1000, 100, 100, true)).toEqual({ x0: 0, y0: 0, w: 0.2, h: 0.2 });
  });
});

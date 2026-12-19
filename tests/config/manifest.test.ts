import { describe, expect, it } from "vitest";
import { readManifest } from "../../src/config/manifest.ts";

describe("the house pack's manifest", () => {
  it("reads every part of it that is of the right kind", () => {
    const m = readManifest(
      {
        format: 1,
        day: "day.jpg",
        night: "night.jpg",
        width: 1600,
        height: 900,
        lights: [
          {
            entity: "light.a",
            image: ["a1.png", "a2.png", 3],
            neutral: true,
            gain: 0.8,
            at: [0.1, 0.2],
            inside: false,
          },
          { entity: 7, image: 5 },
          "not a light",
        ],
        projection: { ux: 1, uy: 0, vx: 0, vy: -1 },
        north: 90,
        background: { night: "#000000", day: 5 },
        rooms: [
          {
            id: "kitchen",
            day: "k.jpg",
            outline: [[0, 0], [1, 0], "x"],
            crop: [0, 0, 1, 1],
            room: [
              [1, 0, 0, 0],
              [0, 1, 0, 0],
              [0, 0, 0, 1],
            ],
            floor: [[0, 0]],
            floor_z: 0.2,
            plan: [[1, 0, 0, 0], "x"],
            size: [800, 600],
            lights: [{ entity: "light.k", image: "k.png" }],
          },
          { id: "bare" },
          "not a room",
        ],
        view: [0, 0, 1, "x"],
        revision: 3,
      },
      "m.json",
    );
    expect(m).toEqual({
      day: "day.jpg",
      night: "night.jpg",
      width: 1600,
      height: 900,
      lights: [
        {
          entity: "light.a",
          image: ["a1.png", "a2.png"],
          neutral: true,
          gain: 0.8,
          at: [0.1, 0.2],
          inside: false,
        },
        {
          entity: "",
          image: [],
          neutral: undefined,
          gain: undefined,
          at: undefined,
          inside: undefined,
        },
      ],
      projection: { ux: 1, uy: 0, vx: 0, vy: -1 },
      north: 90,
      background: { night: "#000000", day: undefined },
      rooms: [
        {
          id: "kitchen",
          day: "k.jpg",
          night: undefined,
          outline: [
            [0, 0],
            [1, 0],
          ],
          crop: [0, 0, 1, 1],
          room: [
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 0, 1],
          ],
          floor: [[0, 0]],
          floor_z: 0.2,
          plan: [[1, 0, 0, 0], []],
          size: [800, 600],
          lights: [
            {
              entity: "light.k",
              image: "k.png",
              neutral: undefined,
              gain: undefined,
              at: undefined,
              inside: undefined,
            },
          ],
        },
        {
          id: "bare",
          day: undefined,
          night: undefined,
          outline: undefined,
          crop: undefined,
          room: undefined,
          floor: undefined,
          floor_z: undefined,
          plan: undefined,
          size: undefined,
          lights: undefined,
        },
      ],
      view: [0, 0, 1],
      revision: 3,
    });
  });

  it("reads a layer cut to its light as its file and its box, and a box that is no box as none", () => {
    const m = readManifest(
      {
        format: 1,
        day: "day.jpg",
        lights: [
          {
            entity: "light.a",
            image: [
              "full.png",
              { src: "cut.png", box: [10, 20, 110, 220] },
              { src: "nobox.png", box: [1, 2, 3] },
              { src: "text.png", box: [1, 2, 3, "4"] },
              { box: [1, 2, 3, 4] },
            ],
          },
        ],
      },
      "m.json",
    );
    expect(m.lights[0]?.image).toEqual([
      "full.png",
      { src: "cut.png", box: [10, 20, 110, 220] },
      { src: "nobox.png" },
      { src: "text.png" },
    ]);
  });

  it("leaves out what is not given or not of its kind", () => {
    const m = readManifest(
      {
        format: 1,
        day: "plan.png",
        width: 0,
        projection: { ux: 1, uy: 0, vx: "x", vy: 0 },
        revision: {},
      },
      "m.json",
    );
    expect(m).toMatchObject({ day: "plan.png", width: undefined, height: undefined, lights: [] });
    expect(m.projection).toBeUndefined();
    expect(m.background).toBeUndefined();
    expect(m.rooms).toBeUndefined();
    expect(m.revision).toBeUndefined();
    expect(
      readManifest({ format: 1, day: "d", projection: { ux: "x" } }, "m").projection,
    ).toBeUndefined();
    expect(readManifest({ format: 1, day: "d", revision: "v2" }, "m").revision).toBe("v2");
  });

  it("needs a picture of the house", () => {
    expect(() => readManifest({ format: 1, day: "" }, "m.json")).toThrow('m.json: needs "day"');
    expect(() => readManifest({ format: 1, image: "plan.png" }, "m.json")).toThrow(
      'm.json: needs "day"',
    );
  });

  it("needs the format it is written in, one this card reads", () => {
    expect(() => readManifest({ day: "d" }, "m.json")).toThrow('m.json: needs "format": 1');
    expect(() => readManifest(null, "m.json")).toThrow('m.json: needs "format": 1');
    expect(() => readManifest({ format: 2, day: "d" }, "m.json")).toThrow(
      "m.json: is house pack format 2, and this card reads format 1: update the card",
    );
  });
});

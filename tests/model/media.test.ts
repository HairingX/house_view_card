import { describe, expect, it } from "vitest";
import { mediaSources } from "../../src/model/media.ts";

describe("mediaSources", () => {
  it("offers each input once, without the hidden ones", () => {
    expect(mediaSources(["TV", "Radio", "TV", 3, "Game"], ["Game"], false)).toEqual([
      "TV",
      "Radio",
    ]);
  });

  it("offers only the inputs renamed on the receiver, when asked", () => {
    expect(mediaSources(["HDMI 1", "AV3", "TV", "V-AUX", "Phono"], undefined, true)).toEqual([
      "TV",
    ]);
    expect(mediaSources(["HDMI 1"], "TV", false)).toEqual(["HDMI 1"]);
  });

  it("offers nothing without a list", () => {
    expect(mediaSources("TV", [], false)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { byLetter, bySyllable, SOFT } from "../../src/model/hyphens.ts";

const shown = (s: string): string => s.replaceAll(SOFT, "-");

describe("where a word may be broken", () => {
  it("is before a syllable, never with fewer than three letters on a line", () => {
    expect(
      [
        "Batteriopladning",
        "Fremløbstemperatur",
        "Varmtvandsbeholder",
        "Internationalization",
        "Kitchen",
      ].map((w) => shown(bySyllable(w))),
    ).toEqual([
      "Bat-te-riop-lad-ning",
      "Frem-løbs-tem-pe-ra-tur",
      "Varmt-vands-be-hol-der",
      "Inter-na-tio-na-li-za-tion",
      "Kit-chen",
    ]);
    expect(["Ude", "Stue", "Rhythm"].map((w) => shown(bySyllable(w)))).toEqual([
      "Ude",
      "Stue",
      "Rhythm",
    ]);
  });

  it("is between any two letters where there is no syllable to go by", () => {
    expect(shown(byLetter("BCDFGHJK"))).toBe("BCD-F-G-HJK");
    expect(shown(byLetter("BCDFG"))).toBe("BCDFG");
  });
});

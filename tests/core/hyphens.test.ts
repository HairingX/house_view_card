import { describe, expect, it } from "vitest";
import { asMarked, byLetter, bySyllable, SOFT, unmarked } from "../../src/core/hyphens.ts";

const shown = (s: string): string => s.replaceAll(SOFT, "-");
/** Each of some words, as it is broken in a language. */
const broken = (words: string, lang: string): string =>
  words
    .split(" ")
    .map((w) => shown(bySyllable(w, lang)))
    .join(" ");

describe("where a word may be broken", () => {
  it("is where a syllable of Danish begins", () => {
    expect(
      broken("Fjernvarmetryk Strømforbrug Luftkvalitet Ladestrøm Varmtvandsbeholder", "da"),
    ).toBe("Fjern-var-me-tryk Strøm-for-brug Luft-kva-li-tet Lade-strøm Varmt-vands-be-hol-der");
    expect(broken("Køleskab Vaskemaskine Elektricitet Kompressor Soveværelse", "da")).toBe(
      "Køle-skab Vaske-ma-skine Elek-tri-ci-tet Kom-pres-sor Sove-væ-relse",
    );
    expect(
      broken("Nedlukning Udblæsning Opladning Uafdagligt Husstand Fugtighedssensor", "da"),
    ).toBe("Ned-luk-ning Udblæs-ning Oplad-ning Uaf-dag-ligt Hus-stand Fug-tig-heds-sen-sor");
  });

  it("is where a syllable begins in a language without a dictionary", () => {
    expect(broken("Registration Internationalization Temperature Kitchen", "en")).toBe(
      "Regis-tra-tion Inter-na-tio-na-li-za-tion Tem-pe-ra-ture Kit-chen",
    );
    expect(broken("Dishwasher Protection Crosstalking", "")).toBe(
      "Dish-wa-sher Pro-tec-tion Cros-stal-king",
    );
  });

  it("is not where a rule cannot tell which word a letter belongs to", () => {
    expect(broken("Fremløbstemperatur Gulvstyring Vandrør Badedragt Vanddrift", "da")).toBe(
      "Frem-løbstem-pe-ra-tur Gulvsty-ring Vandrør Bade-dragt Vand-drift",
    );
    expect(broken("Instruction Transport", "en")).toBe("Instruc-tion Transport");
  });

  it("leaves three letters or more on a line", () => {
    expect(broken("Ude Stue Rhythm Opera", "da")).toBe("Ude Stue Rhythm Opera");
    expect(shown(byLetter("BCDFGHJK"))).toBe("BCD-F-G-HJK");
    expect(shown(byLetter("BCDFG"))).toBe("BCDFG");
  });

  it("is where its writer marked it, whatever the case of its letters, and the mark is taken out", () => {
    expect(shown(bySyllable("Solopladning", "da"))).toBe("Soloplad-ning");
    expect(unmarked(`Ny sol${SOFT}opladning (${SOFT})`)).toBe("Ny solopladning ()");
    expect(shown(asMarked("Solopladning"))).toBe("Sol-opladning");
    expect(shown(bySyllable("Solopladning", "da"))).toBe("Sol-oplad-ning");
    expect(asMarked("Sol")).toBe("Sol");
  });
});

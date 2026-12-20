import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  allTexts,
  cardLanguage,
  haLanguage,
  isLanguageCode,
  isPhrase,
  language,
  readPhrase,
  say,
  t,
  useLanguage,
} from "../../src/core/i18n.ts";

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : e.name.endsWith(".ts")
        ? [join(dir, e.name)]
        : [],
  );
}

function forms(text: string | { one: string; other: string }): string[] {
  return typeof text === "string" ? [text] : [text.one, text.other];
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "").sort();
}

describe("the language", () => {
  it("is Danish for every Danish variant, and English for anything else", () => {
    expect(cardLanguage("da")).toBe("da");
    expect(cardLanguage("da-DK")).toBe("da");
    expect(cardLanguage("DA")).toBe("da");
    expect(cardLanguage("en")).toBe("en");
    expect(cardLanguage("de")).toBe("en");
    expect(cardLanguage(undefined)).toBe("en");
  });

  it("follows Home Assistant's language, then its locale's, and says when it changes", () => {
    expect(language()).toBe("en");
    expect(useLanguage({ language: "da" })).toBe(true);
    expect(language()).toBe("da");
    expect(useLanguage({ language: "da" })).toBe(false);
    expect(useLanguage({ locale: { language: "en" } })).toBe(true);
    expect(useLanguage({ language: "da", locale: { language: "en" } })).toBe(true);
    expect(language()).toBe("da");
    expect(useLanguage(undefined)).toBe(true);
    expect(language()).toBe("en");
  });

  it("says a change of Home Assistant's language the card does not speak, for the names written in it", () => {
    expect(useLanguage({ language: "de" })).toBe(true);
    expect(haLanguage()).toBe("de");
    expect(language()).toBe("en");
    expect(useLanguage({ language: "fr" })).toBe(true);
    expect(useLanguage({ language: "fr" })).toBe(false);
    expect(haLanguage()).toBe("fr");
  });
});

describe("a text", () => {
  it("is English by default", () => {
    expect(t("openAction")).toBe("Open");
    expect(t("closeAction")).toBe("Close");
    expect(t("stopAction")).toBe("Stop");
  });

  it("is in Danish when Home Assistant speaks Danish, in Home Assistant's own words", () => {
    useLanguage({ language: "da" });
    expect(t("openAction")).toBe("Åbn");
    expect(t("closeAction")).toBe("Luk");
    expect(t("stopAction")).toBe("Stop");
    expect(t("back")).toBe("Tilbage");
  });

  it("fills in its placeholders, and leaves one not given as it is", () => {
    expect(t("percentOpen", { p: 40 })).toBe("40 % open");
    expect(t("percentOpen")).toBe("{p} % open");
    useLanguage({ language: "da" });
    expect(t("percentOpen", { p: 40 })).toBe("40 % åben");
  });

  it("picks its singular or plural form by n in each language", () => {
    expect(t("inDays", { n: 1 })).toBe("in 1 day");
    expect(t("inDays", { n: 2 })).toBe("in 2 days");
    expect(t("inDays")).toBe("in {n} days");
    useLanguage({ language: "da" });
    expect(t("unitDays", { n: 1 })).toBe("dag");
    expect(t("unitDays", { n: 3 })).toBe("dage");
    expect(t("carPartsOpen", { n: 1, parts: "x" })).toBe("x er åben");
    expect(t("carPartsOpen", { n: 2, parts: "x" })).toBe("x er åbne");
  });
});

describe("every text", () => {
  const texts = Object.entries(allTexts());

  it("has an English and a Danish wording, the Danish with no placeholder the English lacks", () => {
    for (const [key, [en, da]] of texts) {
      expect(typeof en === "string", key).toBe(typeof da === "string");
      for (const form of [...forms(en), ...forms(da)]) expect(form.trim(), key).not.toBe("");
      const given = new Set(placeholders(forms(en).join(" ")));
      for (const name of placeholders(forms(da).join(" "))) expect(given.has(name), key).toBe(true);
    }
  });

  it("is used by the card's code", () => {
    const code = sources("src")
      .filter((f) => !f.endsWith("i18n.ts"))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const unused = texts.map(([key]) => key).filter((key) => !code.includes(`"${key}"`));
    expect(unused).toEqual([]);
  });
});

describe("a text written in the YAML", () => {
  const FLOOR = { en: "Floor draft", da: "Gulvtræk", "pt-BR": "Corrente de ar" };

  it("is the one text written, in every language", () => {
    expect(say("Floor draft", "da")).toBe("Floor draft");
  });

  it("is the text for the language exactly, whatever the letters' case", () => {
    expect(say(FLOOR, "da")).toBe("Gulvtræk");
    expect(say(FLOOR, "pt-BR")).toBe("Corrente de ar");
    expect(say(FLOOR, "PT-br")).toBe("Corrente de ar");
  });

  it("is the text for the language's main part where the language has none of its own", () => {
    expect(say({ en: "Open", pt: "Abrir" }, "pt-BR")).toBe("Abrir");
    expect(say({ en: "Open", da: "Åbn" }, "da-DK")).toBe("Åbn");
  });

  it("is the English text where the language has none, else the first written", () => {
    expect(say(FLOOR, "de")).toBe("Floor draft");
    expect(say({ da: "Gulvtræk", sv: "Golvdrag" }, "de")).toBe("Gulvtræk");
    expect(say({}, "de")).toBe("");
  });

  it("is in the language Home Assistant shows when none is given", () => {
    expect(say(FLOOR)).toBe("Floor draft");
    useLanguage({ language: "da" });
    expect(say(FLOOR)).toBe("Gulvtræk");
    useLanguage({ language: "pt-BR" });
    expect(say(FLOOR)).toBe("Corrente de ar");
  });

  it("is read as one text, a number as its text, or a text per language code", () => {
    expect(readPhrase("Open")).toBe("Open");
    expect(readPhrase(2)).toBe("2");
    expect(readPhrase({ en: "Room 2", da: 2 })).toEqual({ en: "Room 2", da: "2" });
    expect(readPhrase(undefined)).toBeUndefined();
    expect(readPhrase(null)).toBeUndefined();
    expect(readPhrase(true)).toBeUndefined();
    expect(readPhrase(["Open"])).toBeUndefined();
    expect(readPhrase({})).toBeUndefined();
    expect(readPhrase({ en: "Open", da: ["Åbn"] })).toBeUndefined();
    expect(readPhrase({ en: "Open", "not a language": "x" })).toBeUndefined();
  });

  it("may be left out, but is otherwise one text or a text per language", () => {
    expect(isPhrase(undefined)).toBe(true);
    expect(isPhrase(null)).toBe(true);
    expect(isPhrase("Open")).toBe(true);
    expect(isPhrase({ en: "Open" })).toBe(true);
    expect(isPhrase({})).toBe(false);
    expect(isPhrase(false)).toBe(false);
  });

  it("is keyed by language codes as Home Assistant writes them", () => {
    for (const code of ["da", "en", "pt-BR", "zh-Hans", "fil"])
      expect(isLanguageCode(code)).toBe(true);
    for (const code of ["", "d", "dansk", "en_GB", "pt-"]) expect(isLanguageCode(code)).toBe(false);
  });
});

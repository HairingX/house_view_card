import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allTexts, cardLanguage, language, t, useLanguage } from "../../src/core/i18n.ts";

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

import { describe, expect, it } from "vitest";
import { cardStyles } from "../../src/ui/styles.ts";
import { WINDOW_CSS } from "../../src/ui/windows/styles.ts";

describe("the card's style sheet", () => {
  it("begins with the host's rule, which holds the palette a theme may set", () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(cardStyles("100px"));
    const first = sheet.cssRules[0];
    expect(first).toBeInstanceOf(CSSStyleRule);
    const rule = first as CSSStyleRule;
    expect(rule.selectorText).toBe(":host");
    expect(rule.style.getPropertyValue("--hv-accent").trim()).toBe(
      "var(--house-view-accent-color, #f2b45c)",
    );
  });
});

describe("the windows' style sheet", () => {
  it("lets a long value in a list take two lines and no more", () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(WINDOW_CSS);
    const rule = [...sheet.cssRules].find(
      (r): r is CSSStyleRule => r instanceof CSSStyleRule && r.selectorText === ".pn .wlist .crv",
    );
    expect(rule?.style.whiteSpace).toBe("normal");
    expect(WINDOW_CSS).toMatch(/\.pn \.wlist \.crv \{[^}]*-webkit-line-clamp: 2;/);
  });
});

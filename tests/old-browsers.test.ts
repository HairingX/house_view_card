import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Safari before 16.4 cannot read one, and then loads nothing of the card
it("no regular expression of the card looks behind itself", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) =>
    f.endsWith(".ts"),
  );
  expect(files.length).toBeGreaterThan(50);
  expect(files.filter((f) => /\(\?<[=!]/.test(readFileSync(join("src", f), "utf8")))).toEqual([]);
});

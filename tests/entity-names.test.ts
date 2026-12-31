import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOMAINS =
  "alarm_control_panel|automation|binary_sensor|button|camera|climate|cover|device_tracker|event|fan|humidifier|image|" +
  "input_boolean|input_button|input_datetime|input_number|input_select|lawn_mower|light|lock|media_player|number|person|" +
  "scene|script|select|sensor|siren|switch|update|vacuum|valve|water_heater|weather";

/** What the card's code must never do, each with what it looks like. */
const RULES: readonly (readonly [string, RegExp])[] = [
  ["names an entity", new RegExp(`['"\`](${DOMAINS})\\.[a-z0-9_]+['"\`]`)],
  ["looks up by translation key", /translation_key\s*===/],
  ["looks up by integration", /\.platform\s*===/],
  ["looks up by the end of an id", /(?:id|entity_id|x|k)\.endsWith\(/],
  ["builds an id from a prefix or suffix", /`(?:\$\{[^}]+\}|[a-z_]+)\.\$\{[^}]*(?:prefix|pre|P)\b/],
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : e.name.endsWith(".ts")
        ? [join(dir, e.name)]
        : [],
  );
}

/** Every line of code that breaks a rule, comments left out. */
export function findings(files: readonly { path: string; text: string }[]): string[] {
  const found: string[] = [];
  for (const { path, text } of files)
    text.split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const [why, rx] of RULES)
        if (rx.test(line)) found.push(`${path}:${String(i + 1)}: ${why}: ${line.trim()}`);
    });
  return found;
}

describe("the card's code", () => {
  it("names no entity and looks none up by itself", () => {
    const files = sources("src").map((path) => ({ path, text: readFileSync(path, "utf8") }));
    expect(findings(files)).toEqual([]);
  });

  it("is caught when it does", () => {
    const bad = [
      'const a = "sensor.outdoor_temperature";',
      "if (e.translation_key === 'x') {}",
      "if (e.platform === 'x') {}",
      "ids.filter((id) => id.endsWith('_power'))",
      "const id = `sensor.${prefix}_power`;",
      "// a comment may say sensor.x: 'sensor.x'",
    ].join("\n");
    expect(findings([{ path: "x.ts", text: bad }])).toHaveLength(5);
  });
});

describe("the card's icons", () => {
  it("are named nowhere in the code but in its list, which the YAML can change", () => {
    const stray = sources("src")
      .filter((path) => !path.endsWith("config/icons.ts"))
      .flatMap((path) =>
        readFileSync(path, "utf8")
          .split("\n")
          .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
          .flatMap((line) =>
            [...line.matchAll(/['"`]((?:mdi|hass):[a-z0-9-]+)/g)].map(
              (m) => `${path}: ${m[1] ?? ""}`,
            ),
          ),
      );
    expect(stray).toEqual([]);
  });
});

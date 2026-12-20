import { describe, expect, it } from "vitest";
import { normalize } from "../../src/config/card.ts";
import { watched } from "../../src/model/watched.ts";

describe("the entities the house watches", () => {
  it("are every entity its markers, layers, charger, rules and daylight read, once each", () => {
    const config = normalize({
      background: { lux_entity: "sensor.lux", night: "binary_sensor.dark" },
      tabs: [
        {
          id: "a",
          items: [
            { type: "light", entity: "light.a", at: [0.1, 0.1] },
            {
              type: "climate",
              climate: "climate.a",
              temperature: ["sensor.t"],
              humidity: "sensor.h",
              floor: "sensor.f",
              co2: "sensor.c",
              at: [0.2, 0.2],
            },
            {
              type: "cover",
              entity: "cover.a",
              top: "cover.top",
              bottom: "cover.bottom",
              at: [0.3, 0.3],
            },
            {
              type: "motion",
              entity: "binary_sensor.m",
              sensors: [{ entity: "binary_sensor.s" }],
              occupancy: "binary_sensor.o",
              at: [0.4, 0.4],
            },
            {
              type: "waste",
              bins: [{ entity: "sensor.bin", out: "input_boolean.out" }],
              at: [0.5, 0.5],
            },
            {
              type: "appliance",
              entity: "sensor.washer",
              full: "binary_sensor.full",
              at: [0.6, 0.6],
            },
            { type: "light", entity: "light.a", at: [0.7, 0.7] },
          ],
        },
      ],
      rooms: [
        { id: "r", area: "r", items: [{ type: "entity", entity: "switch.r", at: [0.5, 0.5] }] },
      ],
      ev: {
        charger: { status: "sensor.status", power: "sensor.power" },
        cars: [{ battery: "sensor.battery", plugged: "binary_sensor.plugged" }],
      },
      warnings: {
        rules: [
          { entity: "binary_sensor.door", done: "input_boolean.done" },
          { entities: ["binary_sensor.w1", "binary_sensor.w2"] },
          { text: "no entity" },
        ],
      },
    });
    const ids = watched(config, [{ entity: "light.layer", image: "l.png" }], ["media_player.x"]);
    for (const id of [
      "light.a",
      "climate.a",
      "sensor.t",
      "sensor.h",
      "sensor.f",
      "sensor.c",
      "cover.a",
      "cover.top",
      "cover.bottom",
      "binary_sensor.m",
      "binary_sensor.s",
      "binary_sensor.o",
      "sensor.bin",
      "input_boolean.out",
      "sensor.washer",
      "binary_sensor.full",
      "switch.r",
      "light.layer",
      "sensor.status",
      "sensor.power",
      "sensor.battery",
      "binary_sensor.plugged",
      "binary_sensor.door",
      "input_boolean.done",
      "binary_sensor.w1",
      "binary_sensor.w2",
      "sensor.lux",
      "binary_sensor.dark",
      "media_player.x",
    ])
      expect(ids).toContain(id);
    expect(ids.filter((id) => id === "light.a")).toHaveLength(1);
  });

  it("watch the sun for daylight by default, and nothing of a charger not configured", () => {
    const config = normalize({ tabs: [{ id: "a", items: [] }], ev: { cars: [] } });
    expect(watched(config, [])).toEqual(["sun.sun"]);
    const none = normalize({ tabs: [{ id: "a", items: [] }] });
    expect(watched(none, [])).toEqual(["sun.sun"]);
  });
});

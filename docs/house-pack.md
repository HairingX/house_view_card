# The house pack

The house pack is the picture of the house: a `manifest.json` and the pictures it names, in one folder under `/config/www/`
(served as `/local/...`). The configuration names the manifest with `background.manifest`; every path in the manifest is
relative to the manifest's own folder. The pack holds no positions of markers and no entities but those of its light layers:
everything else is in the configuration.

`docs/house-pack.schema.json` is the manifest's JSON Schema, and `docs/house.schema.json` the configuration's. Both are
written from the options the card itself checks, so an editor that reads JSON Schema - such as VS Code with the YAML
extension, `# yaml-language-server: $schema=<path or URL>` at the top of `house.yaml` - marks the same keys the card does.

## Format

`"format": 1` is required: the version of this specification the pack is written to. A card reads the formats it knows; a pack
of a format it does not know, or without one, is refused with a message saying so, rather than drawn wrong. A change to what a
field means, or a new field a card must read to draw the pack right, raises the format; a new optional field does not.

## The smallest pack: a flat floor plan

```json
{ "format": 1, "day": "floorplan.png", "north": 0 }
```

`docs/examples/flat/` is one, with a configuration that uses it.

## Fields

| Field        | Required | Meaning                                                                                                                                                                                                                         |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`     | yes      | `1`, the format of the pack.                                                                                                                                                                                                    |
| `day`        | yes      | The picture of the house by day.                                                                                                                                                                                                |
| `night`      | no       | The picture of the house by night, every light off. Without one, the day picture is darkened with a filter at night.                                                                                                            |
| `width`      | no       | The pictures' width in pixels. Without `width` and `height` the card reads the day picture's size.                                                                                                                              |
| `height`     | no       | The pictures' height in pixels.                                                                                                                                                                                                 |
| `revision`   | no       | Any text or number that changes whenever the pictures do: it is added to their addresses (`?v=`), so a tablet fetches them anew instead of showing the ones it keeps.                                                           |
| `north`      | no       | A flat plan: where north points on the picture, in degrees clockwise from up. The compass and the sun use it.                                                                                                                   |
| `projection` | no       | A rendered plan: how east and north run across the picture, `{ ux, uy, vx, vy }`. The compass and the sun use it in place of `north`.                                                                                           |
| `view`       | no       | `[x0, y0, x1, y1]`, fractions of the picture: the part the compass panel's small map of the house shows. Default the whole picture.                                                                                             |
| `background` | no       | `{ day, night }`, colours such as `"#9da4ac"`: the colour around the picture where the screen has more room than the picture, by day and by night; the card blends between them as the day turns to night. Default a dark grey. |
| `lights`     | no       | The light layers of the plan, below.                                                                                                                                                                                            |
| `rooms`      | no       | The rooms' own pictures, below.                                                                                                                                                                                                 |

Positions in the pack, as in the configuration, are fractions of the picture: `[0, 0]` is the top left, `[1, 1]` the bottom
right.

A key starting with `x-`, at any level, belongs to the tool that made the pack, such as `"x-rotation": 270` for the turn of the
camera a room was rendered with; the card does not read it. Any other key the card does not know is named on the card, as an
option of the configuration is.

### A light layer

Each light layer is the house lit by one light alone, laid over the picture as bright as the light is.

| Field     | Meaning                                                                                                                                                                                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entity`  | The light.                                                                                                                                                                                                                                                             |
| `image`   | Its picture, or a list of pictures laid over each other. A picture is a file, or `{ src, box }`: the picture cut to the part its light reaches, and the box it was cut from, `[x0, y0, x1, y1]` in pixels of the whole picture, which the card puts back in its place. |
| `gain`    | How strong the layer is at full brightness, default `1`.                                                                                                                                                                                                               |
| `neutral` | `true` when the layer is rendered in white light: the card colours it with the light's colour. Without it the layer keeps its own colour.                                                                                                                              |
| `at`      | In a room's lights: where its lamps are in the room's picture.                                                                                                                                                                                                         |
| `inside`  | In a room's lights: `false` when its lamps are in the next room: its marker is not shown in the room's view.                                                                                                                                                           |

A light of the configuration with no layer gets a soft glow at its marker, in its colour and brightness.

### A room

A room of the configuration (`rooms:`) with the same `id` takes its picture from here.

| Field              | Meaning                                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | The room's id, as in the configuration's `rooms:`.                                                                                |
| `outline`          | The room on the plan, as a polygon of fractions of the plan: what a tap opens, and what the room's view is cut from.              |
| `day`, `night`     | The room's own pictures. Without them the room's view is the plan, cut to `crop` or to the outline.                               |
| `size`             | `[width, height]` of the room's own pictures, in pixels.                                                                          |
| `crop`             | `[x0, y0, x1, y1]`, fractions of the plan: the part of the plan a room without its own pictures shows.                            |
| `plan`             | The plan's camera: world to plan, two rows of four.                                                                               |
| `room`             | The room's camera: world to the room's picture, three rows of four.                                                               |
| `floor`, `floor_z` | The room's floor in the house, in metres: a polygon, and its height. With `plan` and `room` they let the view grow from the plan. |
| `lights`           | The room's own light layers, as above.                                                                                            |

## Changes to the format

- **1:** the first format. Before it, a manifest had no `format`; it named its picture `image` or `day`, and its revision
  `version`. Such a manifest is refused: add `"format": 1`, and name them `day` and `revision`.

# House View Card

A Home Assistant dashboard card that shows your house as a picture - a 3D render or a flat floor plan - with live layers on
top: lights that light up the rooms they are in, curtains, climate, motion, cameras, the car and its charger, warnings. Tap a
room to go into it; tap a marker for its window, history or controls.

![A made-up flat on the card: two lights on, the heating of two rooms, motion in the hall and a warning that the front door is open](docs/examples/flat/card.png)

The card knows nothing about any particular house. Everything it shows is written in its configuration, entity by entity: it
never finds an entity by its name, its integration or its device.

> **Status:** in use every day on one house, released as it is developed. The configuration can still change between
> releases; the release notes say when it does.

## Install

1. Marketplace (HACS before Home Assistant 2026.11) → ⋮ → **Custom repositories** → `https://github.com/HairingX/house_view_card`, type **Dashboard**.
2. Download **House View Card** there. The Marketplace adds the card's resource.
3. Put your house pack (`manifest.json` and its pictures) and your configuration (`house.yaml`) in a folder under
   `/config/www/`, such as `/config/www/house3d/`.
4. Add the card to a view (a _Panel_ view gives it the whole screen):

   ```yaml
   type: custom:house-view-card
   config: /local/house3d/house.yaml
   ```

## Documentation

- [Configuration](docs/configuration.md): every option, with examples - the house pack, tabs and their markers, windows,
  warnings, rooms, the charging window, the music page.
- [The house pack](docs/house-pack.md): the picture of the house, its `manifest.json` and its format; with a JSON Schema for
  the manifest and one for the configuration.
- [Links](docs/links.md): the address of every window, how to work it out from an entity id, and how to open one from a
  notification or another dashboard.

## A house pack

The picture of the house and its light layers are the _house pack_: a `manifest.json` with the day and night pictures, one
picture per light, and how the picture maps to the floor plan. It is made once per house - rendered in Blender, or a flat floor
plan - and kept with your configuration, not in this repository. [`docs/examples/flat/`](docs/examples/flat/) is a made-up
flat to start from: a floor plan, its manifest and its `house.yaml`.

## License

MIT. Bundles [lit](https://lit.dev) (BSD-3-Clause) and [js-yaml](https://github.com/nodeca/js-yaml) (MIT).

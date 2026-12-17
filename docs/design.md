# Design

How House View Card is built, and why. What it does is in the [README](../README.md); every option in
[configuration.md](configuration.md); every address in [links.md](links.md).

## One bundle

The card is TypeScript and lit in `src/`, built by vite in library mode into one ES module,
`dist/house_view_card.js`, which HACS installs from a release. Everything the card uses is in it: the
YAML reader (js-yaml), the windows, the Music page, the heating history and the tap log. No part is
fetched on its own any more, so a dashboard never waits for a second module and never mixes the parts
of two versions. The build embeds the version `CARD_VERSION` gives it, `0.0.0` without one.

The element is `house-view-card`. A build with `CARD_TAG` set registers it under that tag instead,
`CARD_TAG=house-view-card-next npm run build` for one: Home Assistant loads every dashboard's cards
into one page, so two builds of the card can only run side by side, one dashboard each, under two tags.

## The layers

The code is in four layers. Each depends only on the ones below it; eslint refuses an import upwards
and any import of lit below `src/ui`.

| Layer        | What it holds                                                                                                                                                                                                                                                                                                          | Imports             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `src/core`   | The part of Home Assistant the card reads (`hass.ts`), readers that narrow what is not typed (`values.ts`), formatting of numbers, times and durations, the calendar                                                                                                                                                   | nothing of the card |
| `src/config` | The YAML read, checked and given its defaults: the card's configuration (`card.ts`), the card's own icons (`icons.ts`), the Music page's configuration                                                                                                                                                                 | core                |
| `src/model`  | Every decision: what a thing's state means, which warnings there are, what the charger and the cars are doing and what charging needs, the cheapest hours, the bins' next collection, the rooms' geometry, what the Music page shows. Plain functions of the configuration and Home Assistant's state, without the DOM | core, config        |
| `src/ui`     | lit: the element, the house and its markers, the windows, the panels, the Music page, the heating history, the tap log                                                                                                                                                                                                 | everything below    |

A decision is tested in `tests/model` with plain data, without drawing anything; `src/ui` draws what
the model decides and sends what a tap asks for.

## The element

`house-view-card` is one element, `HouseViewCard` in `src/ui/card.ts`. Its members keep the names
they have always had (`_openKey`, `_sheetKey`, `_config`, `_roomItems`, `_evSheet`, `_closeSheet`,
...), because the browser cases and the tap log reach them on the element, and the DOM keeps its
classes, which the layout snapshots and the cases look for.

There are about 240 members. `card.ts` declares every one of them with its type, grouped by area, and
holds the state; the code of each area is a module of its own that installs its members on the
prototype:

```ts
const methods: Pick<HouseViewCard, "_buildLight" | "_buildEntity"> & ThisType<HouseViewCard> = {
  _buildLight(it, own) { ... },
  _buildEntity(it, own) { ... },
};
Object.assign(HouseViewCard.prototype, methods);
```

So every area calls every other through the element, and each call is checked against the one
declaration. `src/index.ts` imports every area, then defines the element.

The element is a plain `HTMLElement`, not a `LitElement`: it draws in its own shadow root as Home
Assistant's state arrives, part by part, and only what changed - a reactive render of the whole card
on every state change would redraw a picture of the house a wall tablet cannot afford. lit draws the
parts: a part drawn whole is made from a `html` (or `svg`) template with `paint()` from
`src/ui/lit.ts`, which makes it anew as setting its HTML did, so the code that holds on to its
elements finds them at once. lit escapes every value, so no text is put together by hand.

## Where today's code goes

The card was plain JavaScript in `dist/`: `house_view_card.js` (the element), `windows.js`,
`music.js`, `heat.js`, `fit.js`, `diag.js` and a copy of js-yaml.

| Today                                                                                                                                                                                                          | Goes to                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `_norm`, `_normItem`, `_normIcons`, `DEFAULT_ICONS`, `MOTION_TYPES`, `POSITIONS`                                                                                                                               | `src/config/card.ts`, `src/config/icons.ts`                                                                                        |
| `setConfig`, `hass`, `_load`, `_update`, `_watched`, `_changed`, `_render`, `_dayFactor`, `_applyBg`, `_svc`, `_st`, `_num`, `_fmt`, `_pref`, the lifecycle                                                    | `src/ui/card.ts` (the element), `src/ui/core.ts`; the day factor in `src/model/day.ts`                                             |
| `_build` and its styles, `_posTool`, `_buildTabs`, `_pickMode`, `_layout`, `_declutter`, `_safeZone`, `_labFlip`, `_setupCrop`, `_applyCrop`, `_setMode`, `_armIdle`, `_at`, `_place`, `_fitHeight`, `_padFor` | `src/ui/build.ts`, `src/ui/styles.ts`; the crop in `src/model/crop.ts`                                                             |
| `_ic`, `_iconEl`, `_icon`, `_picOf`, `_picImg`, `_fillPics`, the brand pictures, `_tint`, `_iconCheck`                                                                                                         | `src/ui/icons.ts`                                                                                                                  |
| `_buildLight`, `_buildEntity`, `_buildClimate`, `_buildApp`, `_drawApps`, `_buildMot`, `_renderMotion`, `_bindTap`, `_toggle`, `_itemName`, `_sinceText`                                                       | `src/ui/markers.ts`; what an appliance and a motion sensor are doing in `src/model/markers.ts`                                     |
| The bins: `_buildWaste`, `_wasteBins`, `_wasteState`, `_renderWaste`, `_wasteSheet`                                                                                                                            | `src/model/waste.ts`, `src/ui/waste.ts`                                                                                            |
| `_sheet`, `_closeSheet`, `_drill`, `_ok`, `_hold`, `_openDevice`, `_openHistory`, `_climateWindow`, `_motionWindow`, `_openWindow`, `_mediaSheet`                                                              | `src/ui/sheets.ts`, `src/ui/device.ts`, `src/ui/media.ts`                                                                          |
| The address: `_navSoon`, `_syncNav`, `_fromUrl`, `_openKey`, `_onPop`, `_onNavigate`                                                                                                                           | `src/ui/nav.ts`                                                                                                                    |
| Rooms: `_buildRooms`, the projections, `_placeInRoom`, `_spreadRoom`, `_openRoom`, `_leaveRoom`, `_closeRoom`, `_morph`, `_applyVis`                                                                           | `src/ui/rooms.ts`; the geometry (`_inRoom`, `_polyBox`, `_fit`, `_planToWorld`, `_worldToRoom`, `_onWall`) in `src/model/rooms.ts` |
| A room's panel: `_buildRoomPanel`, `_roomThings`, `_renderRoomPanel`, scenes                                                                                                                                   | `src/ui/room-panel.ts`; what a room holds in `src/model/rooms.ts`                                                                  |
| Curtains and scenes: `_buildCover`, `_coverSheet`, `_sceneSheet`, `_winControls`, `_skyControls`, `_setFabric`, `_renderCovers`                                                                                | `src/ui/covers.ts`; the fabric's position in `src/model/covers.ts`                                                                 |
| Action panels: `_buildControls`, `_openCPanel`, `_ctlItems`, `_runItems`, `_panFor`                                                                                                                            | `src/ui/controls.ts`; what a control's action does in `src/model/controls.ts`                                                      |
| Warnings: `_warnings`, `_referenced`, `_excluded`, `_renderWarnings`, `_markWarn`, the room's warnings                                                                                                         | `src/model/warnings.ts`, `src/ui/warnings.ts`                                                                                      |
| Cameras: `_buildCam`, `_camView`, `_camRatio`, `_camMax`, `_startCams`, `_stopCams`                                                                                                                            | `src/ui/cameras.ts`                                                                                                                |
| The charger and the cars: `_carNow`, `_chgNow`, `_evKind`, `_evPlan`, the prices, `_evVal`, the charging window and its parts                                                                                  | `src/model/ev.ts`, `src/model/prices.ts`; `src/ui/ev/`                                                                             |
| `windows.js`: windows put together in the YAML, their heroes and blocks                                                                                                                                        | `src/ui/windows.ts` and `src/ui/windows/`; what a block decides in `src/model/windows.ts`                                          |
| `music.js`: the Music page and the Music link                                                                                                                                                                  | `src/config/music.ts`, `src/model/music.ts`, `src/ui/music/`                                                                       |
| `heat.js`: the heating history                                                                                                                                                                                 | `src/model/heat.ts`, `src/ui/heat.ts`                                                                                              |
| `fit.js`: pages that fit the screen, scrolling that stays put                                                                                                                                                  | `src/ui/fit.ts`                                                                                                                    |
| `diag.js`: the tap log                                                                                                                                                                                         | `src/ui/tap-log.ts`                                                                                                                |
| `js-yaml.js`                                                                                                                                                                                                   | the `js-yaml` package, bundled                                                                                                     |

## Entities come from the YAML

The code never names an entity and never finds one by itself; `tools/check_no_entity_names.py` reads
`src/` and must report nothing. What differs per brand (a charger's states, a washer's) has a default
in `src/config` and can always be set in the YAML.

## Tests

- `tests/` (vitest, happy-dom) cover every line, branch, function and statement of `src/`: the model
  with plain data, the configuration with YAML, the element and its parts mounted in happy-dom with a
  fake Home Assistant (`tests/fixtures/`).
- The browser cases run the built bundle in Chromium against a fake Home Assistant and a real house
  pack, with layout snapshots of every tab and window. Until this repository has a house of its own,
  they live with the owner's house in a private repository and run against this repository's branch
  of the same name.

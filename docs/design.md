# Design

How House View Card is built, and why. What it does is in the [README](../README.md); every option in
[configuration.md](configuration.md); every address in [links.md](links.md).

## One bundle

The card is TypeScript and lit in `src/`, built by vite in library mode into one ES module,
`dist/house_view_card.js`, which HACS installs from a release. Everything the card uses is in it: the
YAML reader (js-yaml), the windows, the Music page, the heating history and the tap log. No part is
fetched on its own, so a dashboard never waits for a second module and never mixes the parts of two
versions. The build embeds the version `CARD_VERSION` gives it, `0.0.0` without one.

## The layers

The code is in four layers. Each depends only on the ones below it; eslint refuses an import upwards
and any import of lit below `src/ui`.

| Layer        | What it holds                                                                                                                                                                                                                                                                                                          | Imports             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `src/core`   | The part of Home Assistant the card reads (`hass.ts`), and readers that narrow what is not typed (`values.ts`)                                                                                                                                                                                                         | nothing of the card |
| `src/config` | The YAML read, checked and given its defaults: the card's configuration (`card.ts`), its windows as typed heroes and blocks (`windows.ts`), the card's own icons (`icons.ts`), the house pack's manifest (`manifest.ts`), the Music page's configuration (`music.ts`)                                                  | core                |
| `src/model`  | Every decision: what a thing's state means, which warnings there are, what the charger and the cars are doing and what charging needs, the cheapest hours, the bins' next collection, the rooms' geometry, what the Music page shows. Plain functions of the configuration and Home Assistant's state, without the DOM | core, config        |
| `src/ui`     | lit: the element, the house and its markers, the windows, the panels, the Music page, the heating history, the tap log                                                                                                                                                                                                 | everything below    |

The configuration is read once, when it is loaded: `normalize` in `src/config/card.ts` gives every
option its default, and the windows of `windows:` become typed windows, heroes and blocks, one type for
each kind, with their defaults (`src/config/windows.ts`). The windows the card puts together itself (a
climate's, a motion sensor's, the charging window) are read by the same reader. The drawing code reads
typed fields only. A hero or block of a type the card does not build itself is kept as written, for a
part the card adds of its own, such as the charging window's.

A decision is tested in `tests/model` with plain data, without drawing anything; `src/ui` draws what
the model decides and sends what a tap asks for.

## The elements

`house-view-card`, `HouseViewCard` in `src/ui/host.ts`, is the card Home Assistant knows: a `LitElement`
that takes the configuration and Home Assistant's state. It loads the configuration (`src/ui/load.ts`:
the file, the options the card does not know, the house pack) as soon as it is given, and shows what it
loaded: the house, the Music page, or what went wrong. A configuration that says the same as the last is
kept; one that says something else is loaded anew, and its house replaces the one shown, so nothing of
the old one is kept. Home Assistant's state goes on to what is shown as it arrives.

The house is `hv-house`, `HouseView` in `src/ui/card.ts`, made for one loaded configuration. The browser
cases and the tap log reach its members (`address.open`, `windows.key`, `_config`, `covers.chips`, `ev.sheet`,
`windows.close`, ...) through the card's `house`, and the layout snapshots and the cases look for the
classes of its DOM, so renaming either breaks them.

The house itself is the class: what it holds of Home Assistant and its configuration, the picture and its
light layers built, the tabs, the layout on the screen, the crop and the way back to the first tab are its own
members, and what only it uses is private. Every other area is a part of its own, a class the house holds,
with its own state and members: `markers` (`Markers` in `src/ui/markers.ts`), `cameras` (`Cameras` in
`src/ui/cameras.ts`), `waste` (`Waste` in `src/ui/waste.ts`), `media` (`Media` in `src/ui/media.ts`), `device`
(`Device` in `src/ui/device.ts`), `covers` (`Covers` in `src/ui/covers.ts`), `controls` (`Controls` in
`src/ui/controls.ts`), `warnings` (`Warnings` in `src/ui/warnings.ts`), `rooms` (`Rooms` in `src/ui/rooms.ts`,
holding the open room's panel as `panel`, a `RoomPanel` in `src/ui/room-panel.ts`), `ev` (`Ev` in
`src/ui/ev/charger.ts`, which holds the prices, the charger's window parts and the cars' panes as classes of
their own), `icons` (`Icons` in `src/ui/icons.ts`), `musicLink` (`MusicLink` in `src/ui/music/link.ts`),
`windows` (`Windows` in `src/ui/sheets.ts`: the card's own windows, the open one and the way back; what is in
a window is drawn by `src/ui/windows.ts`) and `address` (`Address` in `src/ui/nav.ts`: where one is, as part
of the address); a call to it is checked against the class itself. The press that answers a tap and a tap told
from a hold are plain functions in `src/ui/press.ts`. `src/index.ts` defines both elements.

The house is a lit `ReactiveElement` and draws in its own shadow root as Home Assistant's state arrives.
What it does only while it is on the page - listening to the window, ticking, watching its size, playing
its cameras, waiting to go back to its first tab - is a reactive controller (`src/ui/controllers.ts`),
as Home Assistant takes a card off the page on a change of view and puts the same element back later:
each stops on the way out and starts again on the way back.
When an entity it shows changes, it draws its markers again; when only other entities change, it draws
only the warnings, an open room's panel and an open window. The picture of the house is built once. lit
draws the parts: a part drawn whole is made from a `html` (or `svg`) template with `paint()` from
`src/ui/lit.ts`, which replaces the part's children with new ones, so the code that holds on to its
elements finds them at once. lit escapes every value, so no text is put together by hand.

The card's own words are texts in `src/core/i18n.ts`, each in English and Danish; the code asks for a text
by its key and gets it in the language Home Assistant shows. The card follows Home Assistant's language
as each state arrives, and draws what it shows anew when the language changes. Home Assistant's words for
entities and states, the console's messages and the notes about the YAML are not texts of the card.

A text written in the YAML may be one text or one per language. The schema in
`src/config/house-schema.ts` marks every key that holds such a text, so the check of the options, the
JSON Schema and the reading of the configuration agree on them. The card keeps the configuration as
written and reads it again for each language: first every text it shows is put in Home Assistant's
language, by the schema, then the configuration is read as one written in that language. So no reader
and no drawing code knows that a text may have languages, and a new key only needs its place in the
schema.

## Where the code is

| Area                                                                      | Model (what it decides)                                                                                                 | UI (what it draws)                                                                                |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| The elements: configuration, loading, Home Assistant's updates, rendering | `src/model/day.ts`, `src/model/watched.ts`                                                                              | `src/ui/host.ts`, `src/ui/load.ts`, `src/ui/card.ts`, `src/ui/controllers.ts`, `src/ui/editor.ts` |
| The house, its layers, tabs, crop and fitting                             | `src/model/crop.ts`, `src/model/declutter.ts`                                                                           | `src/ui/card.ts`, `src/ui/layers.ts`, `src/ui/styles.ts`, `src/ui/fit.ts`                         |
| Icons and pictures                                                        | `src/model/icons.ts`                                                                                                    | `src/ui/icons.ts`, `src/ui/glyphs.ts`                                                             |
| Markers: lights, entities, climate, appliances, motion                    | `src/model/markers.ts`, `src/model/climate.ts`, `src/model/motion.ts`                                                   | `src/ui/markers.ts`                                                                               |
| The bins                                                                  | `src/model/waste.ts`                                                                                                    | `src/ui/waste.ts`                                                                                 |
| The card's own windows, a device's values, the TV and receiver            | `src/model/device.ts`, `src/model/media.ts`                                                                             | `src/ui/sheets.ts`, `src/ui/press.ts`, `src/ui/device.ts`, `src/ui/media.ts`                      |
| The address                                                               |                                                                                                                         | `src/ui/nav.ts`                                                                                   |
| Rooms and a room's panel                                                  | `src/model/rooms.ts`                                                                                                    | `src/ui/rooms.ts`, `src/ui/room-panel.ts`                                                         |
| Curtains and scenes                                                       | `src/model/covers.ts`                                                                                                   | `src/ui/covers.ts`                                                                                |
| Action panels                                                             | `src/model/controls.ts`                                                                                                 | `src/ui/controls.ts`                                                                              |
| Warnings                                                                  | `src/model/warnings.ts`                                                                                                 | `src/ui/warnings.ts`                                                                              |
| Cameras                                                                   | `src/model/cameras.ts`                                                                                                  | `src/ui/cameras.ts`                                                                               |
| The charger, the cars and the prices                                      | `src/model/ev.ts`, `src/model/car.ts`, `src/model/prices.ts`                                                            | `src/ui/ev/`                                                                                      |
| Windows put together in the YAML: heroes, blocks, history                 | `src/config/windows.ts`, `src/model/windows.ts`, `src/model/heat-exchanger.ts`, `src/model/ups.ts`, `src/model/heat.ts` | `src/ui/windows.ts`, `src/ui/windows/`                                                            |
| The Music page and the Music link                                         | `src/config/music.ts`, `src/model/music*.ts`                                                                            | `src/ui/music/`                                                                                   |
| The heating history                                                       | `src/model/heat.ts`                                                                                                     | `src/ui/heat.ts`                                                                                  |
| The card's own texts, in English and Danish                               |                                                                                                                         | `src/core/i18n.ts`                                                                                |
| The tap log                                                               |                                                                                                                         | `src/ui/tap-log.ts`                                                                               |

## The Music page

`MusicPage` in `src/ui/music/page.ts` holds the page's state (the chosen room, what Play music is set
to, the commands on their way, ...), follows Home Assistant and the screen, and draws its parts. The
browser cases reach `md`, `busy`, `mem`, `render`, `pause`, `resume`, `_fit`, `_h`, `fresh` and `el`.
Each part is a module of plain functions that take the page as their first argument, and each part
lists what a tap on its controls does; `actions.ts` looks a control's `data-act` up in those lists.

| Module                  | What it is                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `rooms.ts`              | Rooms: every room, the stereo and the speakers, and the room the page works with       |
| `now.ts`                | Now playing: the bar, the sheet with its transport and position, the sleep timer       |
| `speakers.ts`           | Now playing's volumes, and rooms taken into and out of a group                         |
| `queue.ts`              | A Sonos room's queue                                                                   |
| `commands.ts`           | Play/pause, skip, shuffle, repeat, stop, Stop all music, Clear, the stereo off         |
| `play.ts`               | Play music: where, whose, the Sonos favorites                                          |
| `spotify.ts`            | A person's Spotify library, its tiles and the menu of an item                          |
| `start.ts`              | Starting music: rooms grouped, Music Assistant or Sonos, the stereo, adding to a queue |
| `through.ts`            | Whether Spotify plays through Music Assistant or Sonos                                 |
| `parts.ts`              | What the lists, bar and sheets share: whose it is, where and what plays, tiles         |
| `busy.ts`               | Commands on their way, until what they asked for has happened                          |
| `calls.ts`              | Service calls and websocket messages, with the snackbar when they are refused          |
| `dialogs.ts`            | The snackbar, questions and action sheets                                              |
| `store.ts`              | What this tablet keeps in localStorage                                                 |
| `icons.ts`, `styles.ts` | Its icons and its style sheet                                                          |
| `link.ts`               | The Music link beside the house's tab bar                                              |

What these show and decide without the DOM is in the model: what plays where in `src/model/music.ts`,
the bar's and Now playing's values in `music-now.ts`, what was started from here and whether it has
started in `music-play.ts`, and what a Spotify item plays and adds to in `music-spotify.ts`.

## Entities come from the YAML

The code never names an entity and never finds one by itself; `tests/entity-names.test.ts` reads
`src/` and fails on an entity named or looked up by itself. What differs per brand (a charger's
states, a washer's) may have a common default and can always be set in the YAML.

## Tests

- `tests/` (vitest, happy-dom) cover every line, branch, function and statement of `src/`: the model
  with plain data, the configuration with YAML, the element and its parts mounted in happy-dom with a
  fake Home Assistant (`tests/fixtures/`).
- The browser cases run the built bundle in Chromium against a fake Home Assistant and a real house
  pack, with layout snapshots of every tab and window. Until this repository has a house of its own,
  they live with the owner's house in a private repository and run against this repository's branch
  of the same name.

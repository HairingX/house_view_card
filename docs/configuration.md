# house-view-card: everything is configuration

The card knows nothing about a particular house. It draws a background picture, the house, and stacks layers on top of it.

- **Each layer is a tab.** A tab is a list of items, and every item has a position on the picture.
- **Card-level parts** sit around the picture: the tab bar, the warnings and the action buttons. Their place and look are configurable.
- **Nothing is shown unless it is configured.** Settings that only change *how* something behaves have defaults, so you write them only when you want something different.
- **Every entity is written in the YAML.** The card never finds an entity by its name, its integration or its device: not by the start or end of its id, not by a translation key. A role left out is not shown. An entity the YAML names that HA does not have is listed as *Unknown: …* under the warnings (`warnings: missing: true`), so a renamed entity shows at once and is fixed in the YAML. The two exceptions are lists that show what a device has (*All values*, the rest of *More about*), and the warning sources that scan HA on purpose (`battery`, `offline`).

The examples come from the author's own house. There is no default house built into the card: every part shown is one you configure.

## The three layers

| Layer | File | Contains | Who changes it |
|---|---|---|---|
| Background ("house pack") | `manifest.json` + pictures | Day and night picture, rendered light layers (one picture per light: `image`, `gain`, `neutral`), the 3D projection or `north`, crop (`view`), letterbox colours | Re-exported from Blender when the house changes |
| Card | `house_view_card.js` | How to draw and control things. No house knowledge. | Code releases |
| Configuration | `house.yaml` (or the card's own YAML) | Tabs and their items with positions, warnings, action panels, UI placement | You (and Claude) |

The card YAML in the dashboard only says where the configuration file is:

```yaml
type: custom:house-view-card
config: /local/house3d/house.yaml
```

- **Keys written on the card win over the file.** When the setup is finished, the file's content can move into the card itself.
- **Positions (`at`) are fractions of the picture.** `[0, 0]` is the top left and `[1, 1]` the bottom right.

## Top level

```yaml
background: { ... }   # the picture and day/night
ui:         { ... }   # where the tab bar and warnings sit, how they look, idle return
warnings:   { ... }   # which warning sources are on
tabs:       [ ... ]   # the layers, in order; the first is the start tab
controls:   [ ... ]   # action buttons with a panel (compass or plain buttons)
rooms:      [ ... ]   # rooms you open by tapping their floor
music:      { ... }   # the Music page (its own sub-view) and the Music link beside the tab bar
```

## background

```yaml
background:
  manifest: /local/house3d/manifest.json   # required
  night: sun                # 'sun' (sun.sun elevation) or an entity that is 'on' at night
  lux_entity: sensor.x      # optional: blend night -> day by measured light
  lux_threshold: 10         # full night at or below this lux
  lux_day: 100              # full day at or above this lux
  night_brightness: 2.4     # brightens a rendered night picture
  tdbu_delay: 1             # s between top and bottom rail when both go up (tap on a TDBU curtain)
  crop:                     # what part of the picture is shown
    min: [0.075, 0.02, 0.80, 0.85]   # never cut (e.g. the house outline); everything placed is added automatically
    max: [0, 0, 1, 1]       # never beyond (default: the whole picture)
    margin: 0.03            # around the placed items
    adaptive: true          # false = always show max
```

The crop follows the screen's shape. The card uses the smallest crop that has the screen's shape and still holds everything in `min`, so the house is as large as possible. Spare room on the screen shows more of the picture, such as the garden, instead of grey bars. Bars appear only when the whole picture (or `max`) runs out. On a tablet in landscape it changes little, because the house is limited by height. On a phone or tablet in portrait the house gets about 10 % larger.

The manifest of a **flat floor plan** needs no Blender:

```json
{ "image": "floorplan.png", "north": 0 }
```

| Field | Meaning |
|---|---|
| `image` | One picture. At night it is darkened with a filter. |
| `north` | Where north points on the picture, in degrees clockwise from up. The compass ring and the sun use it. |
| `width` / `height` | Optional. The card reads the picture size if they are missing. |
| `lights` | Optional. A light with no rendered layer gets a soft glow at its position, in its colour and brightness. |

There is a working example in `docs/examples/flat/`.

## ui

```yaml
ui:
  tabs:     { position: top-left,  display: icon, collapse: auto }
  warnings: { position: top-right, max: 5, collapse: auto, width: 260 }
  idle:     { seconds: 300, camera_seconds: 600, tab: home }
  fit: true          # fill the screen under HA's header without scrolling
  height: 100vh      # optional, replaces the fit height
  room_panel: open   # the room's panel at the start: open (default) or closed
```

| Setting | Values | Meaning |
|---|---|---|
| `position` | `top-left`, `top`, `top-right`, `bottom-left`, `bottom`, `bottom-right` | Where it sits on the card. Controls use the same values; several in one corner stack. |
| `tabs.display` | `icon`, `icon_text`, `text` | How the tab bar shows each tab |
| `collapse` | `auto`, `open`, `closed` | `auto` = folded on phones, open on tablets. Tap the active tab to fold or unfold the bar. Warnings fold with the ⌃ button. On a tablet, tap the badge to unfold them; on a phone, tapping the badge opens the list of all warnings. A new warning unfolds them again. Nothing is stored in the browser. |
| `icons` | a map of names to icons | The icons the card picks by itself, by name: see *Icons* below |
| `hide_unavailable_label` | an HA label id (default none) | What carries this label in HA (the entity or its device) is left off the house while it is unavailable - a plug taken out of the wall: the Christmas tree, an ice maker - and gives no offline warning; it comes back when it is there. `hide_unavailable: true` on an item does the same for that item. Anything else unavailable stays in sight, as that is a fault to see. |
| `debug_taps` | `true` / `false` (default) | Why a tap did or did not take, on the wall tablet itself. A button in the corner lists the last taps: what each hit and what it did (a service, HA's dialog, a window, a tab), those that did nothing marked red with the reason where one is known (the browser took the touch over; what was hit was drawn anew under the finger), how long the screen took to answer, and frames the screen was busy for long. *Send to HA* puts the list in a notification, to copy on a computer. Can also be set in the card's own config (`ui: { debug_taps: true }`), which adds to the file's `ui:`. Turn it off again afterwards. |
| `show_position` | `true` / `false` (default) | For writing the YAML: a small bar at the bottom with *Pick a position*. While it is on, a tap on the house opens nothing and shows the `at: [x, y]` of that spot, ready to copy; in a room with its own picture also its `room_at:` (the `at:` is then for a marker 1 m up, as markers are placed), and on a marker its own `at:`. Turn it off again when the markers are placed |
| `warnings.width` | px (number) or CSS length, default `260` | Widest a warning line on the card may be (never more than 45 % of the card). Longer texts are cut with …; tapping a cut line opens the list of all warnings, where every text is shown whole. |
| `room_panel` | `open` (default), `closed` | The panel beside a room (scenes and what isn't on the picture, under *Not on the picture* when there is any; what the charging window shows of a charger or car placed in the room counts as on the picture). The button at its top hides it, so the picture gets the whole screen; the same spot then has the button that brings it back. Each browser remembers the last choice; this sets the start. |
| `idle.seconds` | seconds, `0` = never | Go back to `idle.tab` (default: the first tab) after this long without a touch. `camera_seconds` applies while a camera is maximised. |

### Icons

Everything on the card shows the icon it is given in the YAML (`icon:`), else its own icon in Home Assistant - the entity's, which can be changed in its settings in HA. Where neither is there - a built-in warning, a car's controls, the readings in a window - the card picks one, and each of those has a name; `ui.icons` sets any of them:

```yaml
ui:
  icons:
    offline: mdi:wifi-off
    battery_low: mdi:battery-10
    car_climate: mdi:air-conditioner
```

A name the card does not know is said in the browser console. The names:

| Name | Where |
|---|---|
| `washer`, `dryer` | A washer's / dryer's marker (`type: appliance`, by `kind:`) |
| `charger`, `car` | The charger's and the car's markers (`type: ev`), and the charger tab's icon |
| `no_icon` | An entity shown by its picture that has neither a picture nor an icon |
| `car_battery`, `car_picture` | The bolt by the car's battery while it charges; the car where it has no `image:` |
| `car_climate`, `car_climate_off`, `car_defrost`, `car_defrost_off` | The car's climate and defrost controls, on and off (also the Climate tab) |
| `car_charge_stop`, `car_charge_start` | The charging control: Stop charging, Start charging |
| `control`, `control_off` | Any other car control, on and off |
| `car_setting` | A car setting without an icon of its own |
| `car_power`, `car_time_to_limit`, `car_battery_energy`, `car_charge_speed`, `car_climate_ready` | The numbers on the Charging and Climate tabs |
| `car_location`, `car_odometer`, `car_per_year`, `car_service`, `car_service_in` | The numbers on the Car tab |
| `car_charging`, `car_plugged_in`, `car_unplugged` | The Charging tab: charging, plugged in, not plugged in |
| `car_locked`, `car_unlocked` | The Doors tab and the lock in the car drawn from above |
| `car_home`, `car_away` | The Car tab: at home, elsewhere |
| `settings`, `section`, `all_values`, `button` | A folded part (Settings, a block with a title, All values) and a window's button, where the YAML gives no `icon:` |
| `mode`, `reading`, `value`, `time_left`, `time_run` | A ventilation unit: a mode, a reading, the value against its limit, the time left, the time it has run |
| `ventilation`, `heat_recovery` | The icon over a ventilation unit (`wall`, `hvac`) and over its levels |
| `motion` | A motion sensor's window |
| `machine_off`, `machine_done`, `start`, `stop` | A washer's window: off, done; Start and Stop |
| `air_temperature`, `floor_temperature`, `humidity`, `co2`, `alert` | A room's climate: the air and the floor in the dial, humidity and CO₂ by it, an alert without an icon |
| `heating`, `cooling`, `heating_off` | The heating window: heating, cooling, off |
| `play`, `pause`, `previous`, `next`, `volume`, `muted`, `power` | The receiver's panel |
| `favourite`, `action` | A favourite and an action button without an icon of their own |
| `warning`, `warning_done`, `warnings` | A warning rule without `icon:` (and with `done:`, once done); the folded warnings' badge |
| `mark_done`, `undo` | Mark as done, and Not done after all |
| `waste`, `offline`, `battery_low`, `unknown_entity` | The built-in warnings: the bins, a device offline (also on a pin and in a washer's window), a low battery, an entity the YAML names that HA does not have |
| `icon_missing` | What stands in for an icon name that does not exist |

The card's own buttons drawn as shapes (close, the arrows, the curtains' `shade-*`) and the Music page's own controls are no icons and are not set here.

## warnings

A source is on only when it is written here. Its settings have defaults.

```yaml
warnings:
  battery: { below: 20, exclude_label: no_battery_warning, exclude_integrations: [mobile_app] }
  offline: { after_minutes: 10, exclude_label: no_unavailable_warning }
  missing: true
  placed: { after_minutes: 10 }
  key_entities: [media_player.receiver]   # these alone decide whether their device is unavailable
  rules:
    - { entity: sensor.duka_one_alarm, state: alarm, name: "Duka: alarm", icon: mdi:fan-alert, critical: true, at: [0.56, 0.095] }
    - { entity: sensor.nilan_alarm_1, not_state: [none, change_filter], text: state, name: Nilan, critical: true }
    - { entity: sensor.water_tank, name: Water low, below: 15 }
```

- **`battery`:** every battery sensor in HA that is below the limit. Batteries under half the limit are red. It also takes `exclude_models` (part of the device model, e.g. `RWL0`) and `exclude` (entity ids).
- **`offline`:** a device whose main entities have all been unavailable for longer than `after_minutes`. One line per device.
- **`missing`:** the configuration refers to an entity HA doesn't have. This catches a renamed light, a removed sensor or a scene not created yet. A rename would otherwise just leave things dark.
- **`placed`:** everything placed on the plan (lights, curtains, climate sensors, motion, cameras, entities) that has been unavailable for `after_minutes` gets a grey pin where it is, and is left out of the general `offline` list. The line names the device and says how much of it is down: *Garage motion unavailable* when all its main entities are, *Garage motion partly unavailable (2 of 4)* when only some are. It honours the `offline` exclusions (`exclude_label`, `exclude`, ...), and takes its own too.
- **`key_entities`:** for the device of each entity listed, only the listed entities decide whether it is unavailable; the rest of the device is ignored. Use it for a device that makes most of its entities unavailable when it is switched off, but keeps one (its power) online, such as an AV receiver. It applies to `offline` and `placed`.
- **`rules`:** explicit warnings, shown first and in the order given.
  - A rule fires when the entity is `on`, or matches `state:` (one value or a list), `below:` or `above:`. `below:` and `above:` together make a band, e.g. yellow `below: 20, above: 9.9` next to a red `below: 10`.
  - `not_state:` (one value or a list) fires on any state except these; `unavailable` and `unknown` never fire it.
  - `text: state` shows the name plus the entity's state as HA shows it, translated: "Nilan: Supply fan error".
  - `for: N` the condition must have held for N minutes, e.g. `{ entity: sensor.duka_one_alarm, state: unavailable, for: 10, name: "Duka: unavailable" }`. With `below`/`above` the card counts from when the number first crossed the line (a number changes all the time, so HA's last change says nothing); after a reload it starts counting again. A rule on `unavailable` is grey like the offline list, and a device with rules is left out of the general offline list, so it is only shown at its own place.
  - `critical: true` makes it red.
  - `entities: [...]` instead of `entity:` makes one line for all of them that match; `text: names` lists their names (without the words they all start with): "Bins tomorrow: pap papir, glas metal".
  - `done: input_boolean.x` lets it be marked as done on the screen: a tap gives a big *Mark as done* button. While the helper is on, the line is grey with a ✓, for everyone (it is HA state). Reset the helper with an automation when the next cycle starts (e.g. when the days to collection go up again).
  - `info: true` makes it grey information instead of a fault (e.g. `binary_sensor.tablet_plugged_in` is `off`); listed after the yellow rules.
  - `tap: entity` opens the entity itself instead of its device (see *Tap* below).
  - `window: <name>` opens that window (see *windows*) instead.
  - `at:` pins it on the house, in tabs that have a `warning_pins` item. `battery` and `offline` take `at:` too (e.g. by the wall tablet).

A yellow or red warning also colours the markers of its entity and of every other entity on the same device, on the overview and in a room: a yellow ring and icon, red and pulsing when it is critical; a motion sensor's dot gets a coloured edge and a dot of its own, a curtain a coloured outline. A battery warning counts the same way, so a motion sensor with a low battery is yellow where it sits. A water softener's salt warning makes its marker in the cabinet yellow, for example. Grey ones (information, unavailable) don't, as a marker shows unavailable itself.

An open room lists its own warnings at the top of its panel, red first, then yellow, then grey: those of an entity or device in the room's HA area(s), or of the device of something on its picture. That includes devices without a marker, such as a door sensor's battery. A tap opens the device: its own window when it is placed with `tap: panel` (the BWT's salt warning opens the BWT window), otherwise all its values.
- **Tap:** a warning opens its device, with all its values, so the whole thing can be judged; one sensor of fifteen being down says little on its own. An entity without a device opens its own details. A rule with `tap: entity` always opens the entity.
- **Pins:** one pin per place. Several warnings at the same `at` share it: red when any is red, the most important one's icon, a count badge, and a tap lists them all.

Order: red rules, yellow rules, grey rules (info and unavailable), red batteries, offline devices, unknown entities, yellow batteries.

An entity hidden in HA (its visibility turned off) never gets a `battery`, `offline` or `placed` warning. Rules you write yourself still fire.

## tabs and items

```yaml
tabs:
  - id: lights               # used by idle.tab and controls' tab:
    name: Lights
    icon: mdi:lightbulb-group
    items:
      - { entity: light.kitchen, at: [0.47, 0.42] }
```

`indicators: true` on a tab (the overview) makes its markers show only. A tap on one goes through to the room under it, so the rooms stay easy to hit on a phone. The bins are the exception: marking them as out is something to do.

An item's `type` follows from the entity's domain: `light`, `cover`, `camera` or `climate`. Anything else is a generic `entity`. Write `type:` for `climate` rooms without a thermostat and for `motion`, `cover_room` and `warning_pins`. An item may appear in several tabs, as in a *Favorites* tab.

**Names come from HA.** Name devices and areas well in HA, and the card uses those names everywhere (tooltips, sheets, warnings):
- a `climate` room: the area of its thermostat or first sensor;
- anything else: its device's name (as renamed in HA); when one device is behind several things on the plan (the inputs of a Shelly i4), each thing's entity name;
- no device: the entity's name.

`name:` on an item is only an override, for the few things that should read differently on the plan.

**`phone_at: [x, y]`** on an item: where it sits on a phone-size card (narrower than 760 px or lower than 520 px) instead of `at`. On a phone the house is small, and a tile (the bins, a temperature) can cover it there; on a tablet `at` is used. In a room view the item keeps its place in the room.

### Item types

**`light`** draws an icon you tap to toggle and hold for details. The glow comes from the light's rendered layer, or from a soft glow on a flat plan.

```yaml
- { entity: light.kitchen, at: [0.47, 0.42], icon: mdi:ceiling-light, name: Kitchen }
- { entity: light.hall, at: [0.55, 0.72], glow_size: 12 }   # flat plan glow, % of the picture width
```

**`entity`** is any entity.

```yaml
- { entity: media_player.living_room, at: [0.58, 0.50], icon: mdi:speaker }     # display: icon (default)
- { entity: sensor.outdoor_temperature, at: [0.41, 0.70], display: icon_state }
- { entity: sensor.shed_humidity, at: [0.12, 0.53], display: state }
- { entity: switch.heater, at: [0.3, 0.3], tap: more-info }
```

- **Display:** `icon`, `icon_state` or `state`.
- **`show: problem`** shows the item only while its entity is unavailable or unknown (a receiver you reach through the TV: out of sight until something is wrong).
- **`tap: device-page`** goes to the device's own page in HA (Settings > Devices), with all its controls, sensors and settings. It leaves the dashboard - on a wall tablet that is rarely wanted; `tap: device` shows the same values in a window on the dashboard.
- **`tap: window`** with **`window: <name>`** opens a window put together in the YAML (see *windows* below).
- **`tap: device`** opens a window with every value of the entity's device, without leaving the dashboard. The window is grouped: Controls (switches and lights switch with a tap, e.g. a tablet's screen), Commands (buttons, pressed with a tap; restart, reboot, reset and the like only with a hold), Status, and the device's settings and diagnostics folded away. Anything else opens its details with a tap, and a hold opens them for every row except those risky commands.
- **Tap:** toggles lights, switches, fans, covers and the like. It plays or pauses a media player, locks or unlocks a lock, activates a scene or script and presses a button. Anything else opens details. `tap: more-info` always opens details. A hold always opens details. `tap: none` only shows it: no tap and no hold, for what must never be turned off from the card (a fridge's plug) - with a critical warning for its off state, its marker turns red and pulses. `tap: turn-on`: it can be turned back on, never off (if the automation that should turn it on fails). Off, a tap turns it on; on, a tap or a hold shows its values - its `window:` when it has one, else its device's values where only what it reports opens its details (history, statistics) and nothing can be switched, set or run. HA's own dialog of it, which could turn it off, never opens.
- **`history:`** (entities, each also `{ entity, label }`; or `{ entities, hours, periods }`) - a plug's power, say: a hold shows them over `hours:` (default 24; 1 for what changes by the minute, 168 for a week), shaded while the marker's entity was on, under its on/off and above all its device's values; `periods:` (hours, e.g. `[1, 24, 168]`) puts a choice of periods over the chart. So does a tap with `tap: device`, and a tap on a `tap: turn-on` one while it is on - there without its on/off, the times it was off shaded in red and listed (when, how long), and all its values only shown. Without it a hold opens HA's dialog.
- **An icon name that does not exist** (a typo, or one MDI never had) shows as a red broken-picture icon, with the missing name in its tooltip and in the browser console, so nothing is ever silently blank. Look names up at pictogrammers.com/library/mdi.
- **Icon:** `mdi:...`, or a built-in drawing: `ceiling`, `lamp`, `outdoor`, `netatmo` (a small indoor station column), or a picture (below).

**Pictures.** Wherever the YAML takes an icon or an image (`icon:` on items, tiles, buttons and rows, a window's `picture:`, a car's `image:`), it takes any of four: an icon (`mdi:washing-machine`), an image (`/local/house3d/dishwasher.png` or `https://...`), an entity - its picture (an image entity, a person, a media player's cover), else its own icon - or an integration's own icon, `brand:<domain>`, as Home Assistant shows it on the integration's page: the version for a dark background where there is one. The domain is the integration's, as `{{ config_entry_attr(config_entry_id('<any of its entities>'), 'domain') }}` gives it in Developer tools > Template; Home Assistant 2026.3 and later also serve the pictures a custom integration ships itself, an older one only those on brands.home-assistant.io. An entity's picture is fetched again whenever it changes.

A picture written as `tint:<picture>` (`tint:/local/house3d/go-e.svg`, `tint:brand:<domain>`) is drawn as a shape in the colour of what is around it, as an icon is: a one-colour logo then follows the card's colours - grey, and green while the charger charges - instead of its own colours, which may not show on a dark background; its proportions are kept. Its own colours are lost, so it is for one-colour logos. A picture from another site than Home Assistant can only be tinted when that site allows it (CORS); put it in `/config/www` instead.

**`ev`** is the car or the charger. The car shows battery and range on a small card; put `at` on the middle of the car. `style: roof` paints only the battery % on the car's roof instead, laid in the roof's plane along the car (amber under 40 %, red under 20 %, green while charging): put `at` on the middle of the roof, `heading` is the car's direction in the house (degrees from the house's x axis, default 0), `size` the letters' height in metres (default 0.55). The charger is a round icon on the charger itself with its status light as a ring around it (grey idle, yellow waiting for the car, blue turning while charging, green done, red error), and what the light means in a label beside it, joined by a thin line. `label: up | down | left | right` (default `up`) puts the label where it covers nothing. `idle: none` leaves the words out while the charger is idle (the ring says it); `idle: prices` shows the next 24 hours' prices as tiny bars instead, with the cheapest window for the car in green and this hour in white, and the window's hours (24 h clock) with its average price under its bars, e.g. 22–00 · 1,40 kr. The unit is the price sensor's own (DKK becomes kr, EUR €; øre stays øre); `ev.prices.unit: øre` names it when the sensor says something else. `only_active: true` (for the overview) shows the charger only while something goes on at the charger: waiting for the car, charging, or a fault. It goes by the charger alone; the car's card goes by the car alone. Idle and done hide it. The label is then shown only for a fault (error, unavailable); otherwise the ring says it. A tap opens the charging window, with a tab for the charger and one for each car: the charger's status, power, this session (energy, cost, start), every car and the cost today / month / year / total; a car's page: its picture (`image:`), battery and range, the charge as a bar whose knob is the charge limit (drag it, or the arrow keys; it snaps to the car's steps and is set when let go), and four tabs that each say how that part is - Charging (start/stop, power, time to the limit, kWh, speed), Climate (a temperature dial, climate and defrost), Doors (the status picture of the car from above, `status_image:`, or the car drawn from above from `doors:`: open doors swing out, open windows, boot, bonnet and sunroof turn yellow, the lock in the middle; the tab counts what is open) and Car (where, odometer, km per year, service, More about the car).

```yaml
- { type: ev, show: car, car: 0, at: [0.61, 0.40] }   # car: index in ev.cars (or its name)
- { type: ev, show: charger, at: [0.47, 0.11], label: right }
- { type: ev, show: charger, at: [0.70, 0.22], label: right, only_active: true }   # overview: only when it matters
```

The entities live in one `ev:` section at the top level; a second electric car is one more entry under `cars:`.

```yaml
ev:
  charger: { name: Charger, status: sensor.goe_car_value, connected: binary_sensor.goe_car_0, power: sensor.goe_nrg_11,
             current: number.goe_amp, session_energy: sensor.goe_wh, session_start: input_datetime.session_start,
             session_start_cost: input_number.session_start_cost, cost_total: sensor.ev_cost_total, reason: sensor.goe_modelstatus,
             error: sensor.goe_err, costs: [{ name: Today, cost: sensor.ev_cost_today, energy: sensor.ev_kwh_today, price: sensor.ev_dkk_kwh_today }] }
  cars:
    - { name: Skoda Enyaq, battery: sensor.enyaq_battery_percentage, range: sensor.enyaq_range, target: number.enyaq_charge_limit,
        charging_state: sensor.enyaq_charging_state, charging_power: sensor.enyaq_charging_power, remaining: sensor.enyaq_remaining_charging_time,
        plugged: binary_sensor.enyaq_charger_connected, locked: binary_sensor.enyaq_vehicle_locked, open: [binary_sensor.enyaq_doors_open],
        climate: climate.enyaq_air_conditioning, mileage: sensor.enyaq_mileage, inspection: sensor.enyaq_next_inspection, updated: sensor.enyaq_last_updated,
        capacity: 77 }                      # or battery_kwh: sensor.enyaq_battery_kwh
```

The official Škoda integration gives the time left as a moment and the lock as a binary sensor of class lock; it has no picture
entity, no door by door sensors and no settings switches, so only what it has is given:

```yaml
  cars:
    - { name: Skoda Enyaq, battery: sensor.enyaq_battery_state_of_charge, range: sensor.enyaq_electric_range, target: number.enyaq_charge_limit,
        charging_state: sensor.enyaq_charging_state, charging_power: sensor.enyaq_charging_power, remaining: sensor.enyaq_time_to_full_charge,
        plugged: binary_sensor.enyaq_charging_cable, locked: binary_sensor.enyaq_lock,
        open: [binary_sensor.enyaq_doors, binary_sensor.enyaq_windows, binary_sensor.enyaq_trunk, binary_sensor.enyaq_hood, binary_sensor.enyaq_sunroof],
        climate: climate.enyaq_air_conditioning, climate_ready: sensor.enyaq_air_conditioning_remaining_time, mileage: sensor.enyaq_mileage,
        location: device_tracker.enyaq, controls: [{ entity: switch.enyaq_charging, kind: charging }], capacity: 77 }
```

Everything is set per home: any charger and any number of cars, each with its own entities. Only `name` and `battery` are needed for a car; every other key adds what it gives.

| Car key | What |
|---|---|
| `name` | The car's name in the tabs and on the plan |
| `battery` | Battery level (%) |
| `range` | Range |
| `target` | Charge limit (%) - a number entity, so it can be changed from the card |
| `charging_state`, `charging_power`, `remaining` | Charging now, its power and the time left: `remaining` in minutes (or the unit it gives: s, h), or the moment it is done (a timestamp sensor, as the official Škoda integration gives it) |
| `plugged` | The cable is in the car |
| `locked`, `open: [...]`, `cable_lock` | The car's lock, doors/windows that can be open, the charging cable's lock |
| `climate`, `mileage`, `inspection`, `inspection_km`, `updated` | More about the car |
| `image` | The car's picture: an image entity (or any entity with a picture), a URL / path, or an icon (shown large) |
| `tabs` | The car's tabs in this order, the first shown first: any of `charging`, `climate`, `doors`, `car` (default that order); those left out follow |
| `image_lift` | How far the picture slides up under the car's name, battery and "Updated", in pixels (default 0): for a picture with empty space above the car. The text stays on top and readable. |
| `operation` | Shows that a command to the car is on its way, as it may take minutes: `{ entity, busy: [...], done: [...], failed: [...], throttle, entities }`, the entity that reports the car's last operation and which of its states mean what (default `in_progress`; `completed_success`, `completed_warning`; `error`), `while_unavailable: true` instead of `entity`, for an integration that makes a control unavailable while its command is on its way: a control that goes unavailable while the car does not (its `battery` keeps a value) is on its way, and *Done* when it is back; `throttle`: seconds in which the integration ignores a second command to the same control (MySkoda: 30), so a tap then says *Wait 12 s, then again* instead of sending what would be lost, and `entities: { <a control's entity>: [operation names] }`: which control sends which operation, where the entity names it (an `operation` attribute, with `request_id` and a `history` of the ones before). Then each control shows its own, also after a reload or when sent from elsewhere, and each answer goes to its own control; without it the card remembers what was pressed. What was pressed says *Sending to car…* and its tab gets a dot until the car reports the next operation done (*Done*) or failed (*Failed*) - or until what it sets has become what was asked (the climate on, the temperature or the charge limit set, a switch turned), which is *Done* too, though the car's report never comes; with several sent, the oldest is answered first. The top says *Sending to car · 1:24* while anything is on its way or the car is busy with a command from elsewhere, and why it failed when it did (its `error_code`) |
| `location` | Where the car is: a device tracker, shown as the zone (Home, Away, …) and since when |
| `status_image` | The car from above with what is open drawn open, for the Doors tab: an image entity |
| `doors` | The car drawn from above when there is no `status_image`: `{ bonnet, trunk, sunroof, lights, door_front_left, door_front_right, door_rear_left, door_rear_right, window_front_left, window_front_right, window_rear_left, window_rear_right }`, each a binary sensor (on = open) |
| `outside_temperature`, `climate_ready` | The Climate tab: the temperature outside, and the time to the target temperature (minutes, or the moment, as `remaining`) |
| `charging_rate`, `battery_kwh` | The Charging tab: the speed (km/h) and the kWh in the battery |
| `mileage_yearly`, `software`, `reachable` | The Car tab: km per year, the software version, online or offline |
| `controls: [...]` | Big switches that act at once: `{ entity, kind, label, icon, icon_off, tab }`; `kind: charging | climate | defrost` gives its icons, word and tab (a climate entity is `climate` by itself). `icon:` is shown while it is on (charging: Stop charging), `icon_off:` while it is off (default `icon:`); without them the card's own (*Icons*) |
| `settings: [...]` | Round icon switches in groups, folded away under Settings at the bottom of their tab (they change how the car behaves): `[{ title, tab, rows: [entity \| { entity, label, icon }] }]` |
| `capacity` | The battery's usable size: a number in kWh (`capacity: 77`) or an entity |
| `battery_kwh` | kWh in the battery now; with the % it gives the size when `capacity` is not given |
| `missing_kwh` | kWh missing to the limit, from a planner of your own; used as it is when given |
| `max_kw` | The most the car takes (kW), when it is less than the charger gives |
| `states: { charging: [...] }` | The `charging_state` values that mean charging (default `charging`) |
| `more`, `device` | The groups in *More about the car* (see below), and an entity on the car's device: its other values are listed under the groups |

The charging window is `ev.window`: the name of a window in `windows:`, put together of the charger's and the car's parts (see windows: the heroes `charger` and `car`, the blocks `prices`, `charger_session`, `charge_mode`, `charging_cost`, `charger_settings`, `charger_more`), with a tab each as you like. A car's tab is `car: <name or number>`; its address stays `ev:<number>`, the charger's `ev:charger` (`key: charger`). Without `ev.window` the card builds it as before: a Charger tab with every part, then a tab for each car, titled `ev.title` (default Charging) with `ev.picture` beside it.

| Charger key | What |
|---|---|
| `name`, `status`, `connected`, `power`, `current` | Its name, status text, cable in a car, power now (W or kW, as its unit says), charging current (A per phase) |
| `states` | Which `status` values mean what: `{ charging: [...], wait: [...], done: [...], idle: [...], error: [...] }`. A state left out is found by its word (charging, wait, complete, idle, error), which fits go-e and many others |
| `icon` | Beside the status at the top of the charger tab: an icon (default the card's `charger`, see *Icons*), or a picture - a logo's path or URL, or an entity with a picture. A logo may be wide; it is shown 30 px high |
| `phases`, `voltage`, `max_kw` | For the charging time: default 3, 230 V and 11 kW |
| `mode`, `modes` | The charge-mode entity (select or input_select) and its option for each button: `{ now: 3, price: 4, ready: 5 }` is go-e and the default. Leave a mode out or set it to `null` to hide its button; `auto: soon` shows Auto greyed out as coming |
| `force`, `force_states` | The override entity and its options for Normal / Pause / Force: `{ neutral: 0, off: 1, on: 2 }` is go-e and the default |
| `ready_time` | Ready by: a `time` or `input_datetime`, or a number after midnight in its own unit (min, s or h). Without it the Ready by button is hidden |
| `ready_energy` | Ready by: the energy to charge - Wh or kWh, as the entity's unit says. Shown as *Charge to*: where it takes the battery (its % now + energy / the car's `capacity`); − / + write the energy for 5 % less / more straight to the charger, for this charge. Under it the energy, the time it takes, and the room for cheap power up to the car's limit |
| `ready_energy_write: false` | An automation of your own sets `ready_energy` (when the car is connected, when `ready_percent` or the override changes): the card never writes it then |
| `cheap_topup` | An on/off entity: after Ready by the charger tops up with cheap power, below the Below price limit, up to the car's limit (go-e: its *Automatic stop: remain in aWATTar* switch). It is a switch under Settings (with the price limit), and only while it is on is the room above the target shown as room for cheap power |
| `ready_percent` | The % Ready by charges to every day: a helper your automation charges by (0 = the car's own limit). The card shows it as the automatic target and draws it on a bar: the battery now, what this charge adds, the room above it for cheap power up to the car's limit. With it, what the car needs and the cheapest window come from the car's battery and this % (or the override) - plugged in or not - and the charger's `ready_energy` is not read, as an automation may keep that as a snapshot taken when the car was plugged in. Without it the card works the % out from `ready_energy` and the car's `capacity` |
| `ready_override` | *Charge to* for this charge: a % helper your automation charges to instead of its own target (0 = automatic). Charge to shows *automatic* and the target with a Change button; Change sets the override to that target and shows it in amber with − / + and ×, which goes back to automatic (0). Change works at any time, plugged in or not; how long the override holds is your automation's. The card only sets this helper |
| `ready_override_until` | Timers (one or a list) your automation ends the override with: while one runs, *Charge to* says *override until* the time the first one ends |
| `max_price`, `max_price_unit` | Below price: the charger's price limit and how to name its unit. Without it the Below price button is hidden. It is also under Settings, so it can be set in any mode - it decides the top-up after Ready by too |
| `session_energy`, `session_start`, `session_start_cost`, `cost_total`, `reason`, `error`, `costs` | This session, why it is (not) charging, faults, and the cost tiles |
| `more`, `device` | The groups in *More about the charger*, and an entity on the charger's device: its other values are listed under the groups |

**More about the charger / the car.** `more:` lists groups of values, every entity by its whole id: `{ title, rows }` or a table per phase. Under them every other value of the device of `device:` (as HA's device page lists it). Ready-made groups for go-e and MySkoda are in `docs/examples/`; copy them and put in your own entity ids.

```yaml
more:
  - title: Grid
    rows:
      - sensor.house_import_power      # the entity's own name
      - { entity: select.charger_phase_mode, label: Phases, map: { 0: Auto, 1: 1 phase, 2: 3 phases } }
  - title: Per phase
    phases:
      cols: [L1, L2, L3]
      rows:
        - { label: Current, entities: [sensor.charger_l1_a, sensor.charger_l2_a, sensor.charger_l3_a] }
```

**Another charger** (an example: names vary by integration; check yours in Developer tools > States):

```yaml
ev:
  charger:
    name: Charger
    status: sensor.my_charger_status
    states: { charging: [charging], wait: [awaiting_start, connected], done: [completed], idle: [disconnected], error: [error] }
    power: sensor.my_charger_power
    mode: select.my_charger_mode
    modes: { now: Fast, price: Smart }    # no Ready by on this one: its button is hidden
    more:
      - title: Status
        rows: [sensor.my_charger_status, sensor.my_charger_current, sensor.my_charger_session_energy]
```

The hold on risky commands in the device window (`tap: device`) goes by the entity id: `ui.hold_to_press` sets the words (a regular expression, default `restart|reboot|reset|shutdown|power_?off|clear|factory`).

What the car needs: `missing_kwh`, or the battery's size × (limit − level). How long it takes: that ÷ the charging power - the charger's current × `phases` (default 3) × `voltage` (default 230), or the charger's `max_kw` (default 11) - capped by the car's `max_kw`. Charging losses and the slower end of the charge are not counted, so the real time is a little longer.

The charging window:
- **Charger tab.** Status and power, with **Normal / Force / Pause** under it. Force charges now and Pause stops, whatever the charge mode says. **Normal** goes back to following the charge mode.
- **Electricity price.** The price now, then today, tomorrow and the forecast hour by hour. A price scale on the left shows the level. The dashed blue line is the Ready by time. Drag a finger across the chart to read the price of an hour. Tap **Forecast** to hide or show the forecast; the choice is kept in this browser.
- **Cheapest window.** The cheapest hours for what the car needs before the ready time. With more than one car you choose which car the plan is for. Otherwise it is the car that is plugged in, or the one with the least battery.
- **Charge mode.** The modes (Now, Ready by, Below price) each show their value. The chosen mode opens its settings right under it.
- **Charging cost** (today, month, year, total) is folded away; open it when you want it. The card remembers whether it was open. Add `last_year: true` to a cost entry (the month) to show its average price for the same month last year. It comes from HA's long-term statistics of the `price` sensor, which only exist when that sensor has a state class; without them nothing is shown.
- **Below price** shows the charger's limit in `max_price_unit` (for example `øre/kWh`), or the number entity's own unit.
- **More about the charger / the car.** The groups `more:` lists, then every other value of the device of `device:`.
- **Lock chips.** HA's lock convention is used: a lock binary sensor that is on is *unlocked*. `cable_lock:` is the charging cable's lock on the car.

**`appliance`** is a small card for a washing machine or dryer: what it is doing and when it is done. A tap opens the window `window:` names (see *windows*), else the device's values.

```yaml
- type: appliance
  kind: washer
  entity: sensor.washer_machine_state
  name: Washer
  window: washer
  at: [0.30, 0.53]
  entities: { machine_state: sensor.washer_machine_state, job_state: sensor.washer_job_state, completion_time: sensor.washer_completion_time }
  states: { run: [run], pause: [pause] }   # optional: the machine_state values that mean running and paused (SmartThings' by default)
```

- Running: the time left, the phase and the time it is ready (blue). Done (green) for three hours after it finished. Otherwise Off, Paused or Unavailable.

**`climate`** is a temperature label for one room. Several zones in one room are averaged.

```yaml
- type: climate
  name: Main Room
  at: [0.52, 0.483]
  climate: [climate.kitchen, climate.living_room]   # current + target temperature, heating flame
  humidity: [sensor.kitchen_humidity, sensor.living_room_humidity]
  floor: [sensor.kitchen_floor_temperature]
  co2: [sensor.indoor_co2]                          # optional: yellow from co2_high (1000 ppm), red from co2_very_high (1400)
- { type: climate, name: Shed, at: [0.12, 0.48], temperature: sensor.shed_temperature, humidity: sensor.shed_humidity }
```

On phones only the temperature is shown.

A tap opens the room's **climate window**, built from the item's own entities: a dial as Home Assistant's own - for a climate
entity what it is set to large with − / +, the air and floor temperatures in it - whether it heats (`heating:`'s `state`, else the climate's `hvac_action`) or is held back
by the floor (`heating:`'s `limited`); beside it short columns, each with what it means: humidity (judged against
`comfort:`, default 40-60 %: green inside, yellow up to 10 points outside, red beyond - with or without a thermostat), the dew point (`dew_point:`, else worked out from the temperature and humidity), CO₂ (against
`co2_high` / `co2_very_high`) and the floor (heating or held back); the thermostat's own warnings above it while on (`alerts:`); the last 24 hours as a chart (the air from `heating:`'s `air` or the sensor, the floor, `target`
as a dashed line, humidity under them, the heating shaded); then every value of its device. Several climate entities get a tab
each. The window's address is `climate:<its first entity>[:<tab>]`.

| Key | What |
|---|---|
| `blocks` | Blocks added under the chart (see windows): a list, or a list for each climate entity (`[[...], [...]]`) - a mode, settings |
| `alerts` | Binary sensors (or `{ entity, label, icon, level }` - `level: warning` in yellow, else red) shown at the top of its window while on: the thermostat's warning, error, battery; a list, or a list for each climate entity |
| `comfort` | The humidity counted as comfortable indoors, `[low, high]` (default `[40, 60]`) |
| `dew_point` | Dew point sensors, in the order of `climate:` |
| `signal` | The thermostat's radio link, `{ entity, max }` (see windows: `signal`), as bars in its window's title bar; a list for several climate entities |
| `window` | A window of your own (`windows:`) instead |
| `tap: more-info` | Home Assistant's own dialog instead |

**`cover`** is a curtain, shade or motorised window. The icon shows its position.

```yaml
- { entity: cover.room_1_curtain, room: room_1, at: [0.26, 0.32] }
- { top: cover.kitchen_top, bottom: cover.kitchen_bottom, room: main_room, at: [0.44, 0.43] }   # TDBU
- { entity: cover.bathroom_window, kind: window, room: bathroom_2, at: [0.55, 0.75] }
- { entity: cover.room_1_curtain, room: room_1, at: [0.26, 0.32], open: scene.room_1_open, close: scene.room_1_close }
- { entity: cover.roof_shade, name: Roof shade, protect: true, room: main_room, at: [0.50, 0.34] }
```

- **Tap:** opens or closes fully. On a TDBU curtain the top rail goes first when both go up.
- **Hold:** the curtain's slider, and a button to the room sheet.
- **`open:` / `close:`:** what a tap runs instead, for example the room's scenes.
- **`protect: true`:** a tap only opens the sheet, and there *Open* needs a long press (1.2 s); *Close* and *Stop* are a normal tap. Windows (`kind: window`) are protected unless `protect: false`. Use it for anything children should not open by mistake.
- **Groups:** `groups: [{ name, covers: [ids] }]` on a `cover_room` shows the curtains in the room window in these groups and in this order. A group may take a curtain of another room (the small hall's in the main room). Curtains in no group follow. Each group is a framed box with its title and a round selector that picks the whole group; the groups sit side by side and wrap when there is no room. While selecting, the room's scenes are greyed out: they set every curtain, not the chosen ones.
- **Several curtains at once:** in a room's curtain window, tap **Select** (or hold a curtain) and tap the curtains, or tap a group's selector (or **All** in a room without groups), then move one of them, or tap Open / Close on one: the others follow. In a mixed selection the edge you move is moved on every curtain that has it: the bottom on all, the top only on top-down/bottom-up curtains, and each keeps its other edge. The curtain shows where it is now; a shadow shows where it is going.
- **Garage doors (`kind: garage`):** protected like windows. `door:` (plan) and `room_door:` (in the picture of `door_room:`, default `garage`) are polygons drawn over the picture: solid when closed, a bright white rim round the opening when open, pulsing while moving. The door is drawn on every tab as it really is, so the overview never shows a closed door as open; it can be tapped only where its icon is. Leave the doors themselves out of the render so an open door shows the opening. A tap on a door (or its icon) opens every garage door with the same `group:` in one window (`group_name:` is its title), each with its state and Close / Stop / Open (hold).

```yaml
- { entity: cover.port_1, kind: garage, group: garage, group_name: Garage doors, at: [0.72, 0.26],
    door: [[0.735, 0.302], [0.709, 0.241], [0.709, 0.219], [0.735, 0.279]],
    room_door: [[0.720, 0.158], [0.489, 0.158], [0.487, 0.093], [0.762, 0.093]] }
```
- **`name:`** replaces the entity's friendly name in the sheets.
- **Handles** show the cover's `target_position` when it is set (TDBU: the top and the bottom cover's), otherwise `current_position`. While the two differ, a dashed line in the sheet shows `current_position`.

**`cover_room`** is a room chip. It shows the last scene run in the room, or *Custom* when a curtain moved afterwards. Tap it for the room sheet: the favourite scenes as big icon buttons, sliders for every curtain in the room (`room:` on the covers), protected covers in their own block, and the other scenes folded away under *More scenes*.

```yaml
- type: cover_room
  id: main_room
  name: Main Room
  at: [0.52, 0.43]                     # optional: otherwise next to the room's curtains
  strip: Main Room Gateway             # removed from the start of scene names
  scenes: [scene.main_room_gateway_main_room_default, scene.main_room_gateway_main_room_open, scene.main_room_gateway_main_room_close]   # in this order
  favorites:                           # big buttons at the top; the last one run is highlighted
    - { scene: scene.main_room_gateway_main_room_open, name: Open, icon: shade-open }
    - { scene: scene.main_room_gateway_main_room_privacy, name: Privacy, icon: shade-privacy }
    # or just a scene id, or { items: [...], name, icon } for a list of actions (same items as in controls)
```

Icons: `shade-open`, `shade-closed`, `shade-floor`, `shade-privacy`, `shades` or any `mdi:` icon.

**`waste`** is the bins by the road: one chip with the bins of the next collection (their own icons) and the days to it. It is dim until the day before, yellow that day, red from `red_from` (bins collected early in the morning go out the day before), and green when every one of them is marked out. A tap lists every bin with its next collection and a *Mark as out* button; each bin has its own date helper, so bins can be put out early for later collections. The bins not yet out are also a warning, pinned at the chip.

```yaml
- type: waste
  at: [0.86, 0.21]
  red_from: "17:00"
  bins:
    - { entity: sensor.waste_paper, out: input_datetime.bin_paper_out }
    - { entity: sensor.waste_rest, out: input_datetime.bin_rest_out }
```

`out:` is a date helper (date only). *Mark as out* stores the collection the bin was put out for; the bin counts as out while that is still its next collection, so nothing has to be reset and an outage or a restart cannot leave it wrong. The collection date is the sensor's `date` attribute when it has one, otherwise today plus its days. A bin on its collection day (0 days) was collected in the morning and is not the next collection. An `input_boolean` also works, but must then be cleared in HA after the collection.

Each bin may also have `icon:` (an mdi icon) and `color:` (any CSS colour). When written, the chip on the map shows that icon in that colour instead of the integration's picture, which is easier to tell apart at a small size; the list of bins keeps the picture.

**`motion`** is a presence marker. It is teal when occupied and pulses while a sensor sees movement. Otherwise it shows the time since the last one saw someone, or *Offline*.

```yaml
- type: motion
  name: Kitchen
  at: [0.503, 0.428]
  occupancy: binary_sensor.kitchen_occupancy      # optional: the device's own "someone is here", made of its sensors
  sensors:                                        # each one shown on its own in the window
    - { entity: binary_sensor.kitchen_pir, type: pir }
    - { entity: binary_sensor.kitchen_mmwave, type: mmwave }
  automation: automation.kitchen_lights           # optional: one or a list, switched on and off in the window
  blocks: []                                      # optional: more blocks in its window (settings: its timeouts, sensitivity)
```

Each sensor is an entity, or `{ entity, type, name }`. `type` says what kind of sensor it is, and the window names it by that:

| `type` | Shown as | Sees |
| --- | --- | --- |
| `pir` | PIR | movement (body heat crossing its field): pulses the marker |
| `mmwave` | mmWave | someone there, also sitting still (radar) |
| `motion` (default) | Motion | movement: pulses the marker |
| `presence` | Presence | someone there |

`name:` names a sensor yourself (a doorbell's *Person*, *Vehicle*, *Ring*); the marker then shows that name while it sees movement.

Without `occupancy:` the sensor counts as occupied while any of its sensors sees someone: since the first of those began, and clear
since the last one stopped. With it, `occupancy:` alone decides, and the sensors below it show which of them sees someone.

A tap on it opens its window, built of these roles: *Occupied* or *Clear* and for how long, each of its sensors lit while it sees someone (else when it last did), its automations to switch off and on, its own `blocks:`, and *All values*. Hold opens HA's dialog; `tap: more-info` makes a tap do that too, and `window: <name>` opens a window of your own instead.

**`camera`** puts a dot where the camera hangs and a live tile where you want the picture, joined by a line. Tap the tile to maximise it and hold it for details. The stream only runs while the tab is open, and an offline camera shows *Unavailable*.

```yaml
- entity: camera.garage
  name: Garage
  at: [0.60, 0.21]                     # where it hangs (the dot)
  tile: { at: [0.80, 0.275], width: 17 }   # width = % of the picture; the format follows the camera
  full: camera.garage_hd               # optional: another stream for the maximised view
  show_name: true
```

Use `tile.width` to give a low-resolution camera a smaller tile than a high-resolution one. The tile and the full-screen view take the camera's own format (read from its snapshot); set `tile.aspect` (e.g. `16/9`, `4:3`, `1/1`) only to force a format.

**`warning_pins`** shows the warnings that have an `at:` as pins in this tab. A pin only shows where a problem is. It is a bare symbol on the picture, like a sign on a map, with no disc, rim or shadow, so it does not look like a button. Yellow and red are the rule's icon in that colour; offline is always the grey disconnected symbol, while an `info:` rule keeps its own icon in grey. A tap goes through to the room; the list at the side has them all. Only a pin that asks for something (a rule with `done:`, the bins) is a button, and it pulses.

```yaml
- type: warning_pins
```

## windows

A window is what a tap on a device opens, put together in the YAML from that device's entities. The card knows no device: it
knows how to draw a picture at the top (a *hero*), a status line and a list of blocks. An item opens a window with
`tap: window, window: <name>`; an appliance with `window: <name>`; a warning rule with `window: <name>`. The windows are drawn by
`windows.js`, loaded the first time one opens.

What shows a state - a garage door or a curtain, a switch, a setting such as a holiday mode, a lock or a door in the car's list, a value that is no number in all of a device's values - says under it since when it has had it: `since 16:02` today, `since yesterday 22:10`, `since Fri 22:10` within a week, else `since 24 Nov`. It is HA's own last change, so a restart of HA starts it again, as everywhere in HA. A number says nothing of the kind. What HA cannot reach (unavailable) says Unavailable and cannot be pressed or switched; a command never pressed (unknown) can be.

```yaml
windows:
  nilan:
    title: Nilan
    picture: mdi:hvac             # optional: beside the title - an icon, an image or an entity (see Pictures)
    status: [...]                 # the line under the title
    hero: { type: airflow, ... }  # optional: the picture at the top
    blocks: [...]                 # then these, in this order
```

A window can also have **tabs**: each its own `status`, `hero` and `blocks`, under a title. Only the chosen tab is built; the
window's own `status`, `hero` and `blocks` (if any) stay above the tabs. Its address is `window:<name>:<key>` (`key:`, default its
number), so the back button and a link return to that tab.

A window opened from another window (a room in the Sentio window's `rooms`, a device's *All values*, a warning) has a back
arrow before its title, and the phone's or browser's back goes there too; × closes them all.

Everything that scrolls keeps its place while HA updates it - windows, the room panel and its warnings, and the Music page's lists
(`fit.js`): scrolled to its end, it stays at its end; part way, what is in sight stays where it is, also when a part above it
changes height (Safari does not do this itself). The house (with `ui.fit`) and the Music page fit the screen below HA's header
the same way and scroll inside, never the page around them: with room below for the iPhone's home indicator, and fitted again
whenever the screen or HA's view moves.

```yaml
windows:
  energy:
    title: Energy
    tabs:
      - { title: Prices, blocks: [{ type: prices, cheapest: false }] }
      - { title: Charger, badge: charger, hero: { type: charger }, blocks: [{ type: charge_mode }] }
```

`signal: { entity, min, max, lost }` on a window or a tab shows how well a device is heard as five bars in the title bar, beside
the close button (`min`/`max` its range, default 0-5: `min` one bar - weak, but heard - `max` five; one bar in yellow), struck through in red when it is not heard at
all (`lost`, a binary sensor, on), greyed while unknown (the signal unavailable); a tap opens the sensor.

`badge:` says something beside a tab's title: `charger` (a dot - green charging, blue a car connected - and the power) or `car`
(with `car:`, its charge).

Every hero and block takes `visibility:` and every control `disabled_if:`, both written as Home Assistant's own dashboard
conditions (the same as `visibility:` on HA's cards and sections, and the conditional card). A list holds when all hold. Any block
also takes `collapse: true` (folded away under its `title:`, closed) or `collapse: open`.

```yaml
visibility:
  - condition: state
    entity: select.charger_mode
    state: "5"                       # or a list; state_not: for anything but
  - condition: or
    conditions:
      - { condition: numeric_state, entity: sensor.outside_temperature, below: 0 }   # above: / below: - a number or another entity
      - { condition: time, after: "06:00", before: "09:00", weekdays: [mon, tue, wed, thu, fri] }
      - { condition: screen, media_query: "(min-width: 1024px)" }
      - { condition: user, users: [581fca7fdc014b8b894519cc531f9a04] }
      - { condition: location, locations: [home] }   # the viewer's person
  - condition: not
    conditions: [{ condition: state, entity: switch.unit_power, state: "off" }]
```

Supported: `state`, `numeric_state` (a limit may be another entity), `screen`, `user`, `location`, `time`, `zone`, `sun`
(today's sunrise and sunset from `sun.sun`; right to within minutes), `template` (`value_template:`, worked out by Home Assistant
and followed as it changes), `and`, `or`, `not`. HA's `device` condition is not: its options belong to each integration and its
device page, so use a `state` condition on the entity instead. The older short form `{ entity, state }` / `{ entity, above }`
also works; without `state` it means `on`.

**status** is a list of rules, checked in order; the first that holds is shown, else `default:`.

```yaml
status:
  - { entity: binary_sensor.unit_alarm, text: Alarm, value: sensor.unit_alarm_text, level: critical, hold: button.unit_reset_alarm, action: Hold to reset }
  - { entity: switch.unit_power, state: "off", text: The ventilation is off, level: info, tap: switch.unit_power, action: Turn on }
  - { entity: binary_sensor.unit_winter_mode, text: winter mode, append: true }   # added to the line: "Running · winter mode"
  - default: Running
```

- A rule without `state`, `state_not`, `above` or `below` holds while its entity is `on`. `conditions:` adds Home Assistant conditions that must hold too (a rule may have only those).
- `text` and `value` (an entity shown as HA shows it) make the line. `level`: `critical` (red), `warning` (yellow, the default), `ok` (green), `info` (grey).
- `action` with `tap:` (turns the entity on, or presses a button) or `hold:` (presses it with a hold) shows a button beside the line.
- `append: true` adds the rule's words to the line instead of replacing it.

**Heroes** are ready-made pictures (modules) that are worth more than a list; new ones can be added to the card over time.

| `type` | What it draws | Keys |
|---|---|---|
| `hvac` (or `airflow`) | A ventilation unit with heat recovery: outside → to the rooms, from the rooms → out, the share of heat it keeps in the middle; each temperature opens its sensor | `outside`, `supply`, `extract`, `exhaust`, `efficiency` (+ `efficiency_label`, `efficiency_precision`), `speeds: [{ entity, label }]` (the air moves faster the higher they are), `stopped_if`, `level` (+ `level_label`): the levels under the picture, `modes: [{ entity, state, conditions, label, icon, value, value_icon, limit, compare, since, remaining, duration, after_limit, detail, bypass }]`: while one holds (default `state: on`, or `above` / `below` a number - a counter that runs while it lasts; the first in the list wins) it takes the efficiency's place in the unit (a mode that still keeps the heat - a boost - keeps the efficiency as the big number with its name over it; only `bypass: true` replaces it), every mode shown alike - its icon and name, why (`value` against the `limit` it crossed, e.g. 71 % > 61 %; `limit` an entity or a number, `compare` the sign, default `>`) and how long is left (`remaining`: minutes or the time it ends (shown as the time left even with a `max`); or `duration`: minutes in all, an entity or a number, minus what has run; or `max`: the longest it may run, as it stops by itself before that - a defrost, a humidity timeout - shown as `4 min · max 15`; `after_limit: true` - the time only runs once the value is back on the right side of its limit, as a boost that runs on after the humidity falls) or else how long it has run (`since`: a counter in minutes or a timestamp, else since the mode turned on) - as the number means nothing then; `bypass: true` draws the fresh air straight past the exchanger, across the unit (a bypass, or a defrost that sends fresh air past it while the warm air thaws it). `readings: [{ entity, icon, label, precision }]`: up to two values under the efficiency while it runs normally (humidity, CO2), each a small icon and its value, `house: false` leaves out the house drawn around the unit and the rooms (the wall between outside and in), `icon:` is the icon over the efficiency in normal running (default the card's `heat_recovery`, see *Icons*; `false` for none). Every state keeps one layout: the icon at the top (the mode's; when its length is known the unit's outline is amber for the time still to go, all of it while a boost waits for the value to cross back, and turns back to its normal edge as the time runs out), a name under it, the big number in the middle (the efficiency, or a bypass's name), its rows below. The time reads how long so far, `33 / 55 min` when its length is known, or `14 min +55 min` while it waits for the value to cross back over its limit. Each end of each stream has the colour of its own temperature (cold blue, mild grey, warm amber, hot red); `temp_colors: [[°C, colour], ...]` sets the scale (default `[[-10, '#7aa7ff'], [5, '#5cc8ff'], [14, '#9aa5b3'], [20, '#f2b45c'], [30, '#ff7a59']]`) |
| `wall` | Ventilation through the walls (Duka, Blauberg Vento, Lunos and the like): the house with an arrow through each wall where a unit sits, showing which way it blows, and the same unit in the middle as `hvac`, with its `modes`, `readings`, `level`, `speeds` and `stopped_if`; `level_manual: { option, entity }` (here and in `hvac`) takes the choice of `level` that means a speed set by hand out of the bars and gives it a slider for the number it sets (Duka: the speed `manual`, its manual speed) | `fans: [{ name, rpm }]` (one or two, the first in the left wall), `direction`: the entity whose state says which way they blow (a ventilation mode), `directions: { <state>: in \| out \| through \| alternate }` - one arrow through each fan: `in` and `out` at every fan, `through` in at the first fan and out at the second (air through the house; which unit is which does not matter), `alternate` an arrow with a head at each end, as each fan turns about (heat recovery; when it turns, the unit does not say); a state may be written `{ flow: alternate, icon: mdi:heat-wave }` to give it its own icon over the unit, so each mode is known at a glance; `default_direction` (default `through`), `value` (+ `value_label`, `value_precision`): a big number in the unit; without it the unit shows `value_label`, which may be an entity, as its state (Heat recovery). `outside` and `inside` colour the air coming in and going out by their temperature; without them it is grey. A mode's `since` may be an entity that turns on and off, counted from its last change (a humidity flag: since it went over, or back under) |
| `tank` | A fill level (salt, water, pellets) with its % inside, yellow below `low` | `entity` (%), `label`, `low` (default 20), `low_text`, `detail` + `detail_label` (a line under the heading), `from` → `to` + `from_to_label` |
| `timer` | A machine's door with the time left, the phase and where in the program it is, Start / Pause / Continue and Stop (with a hold) | `state`, `phase`, `end` (a timestamp), `command` (a select), `commands: { start, pause, stop }` (default run / pause / stop) - or `buttons: { start, pause, stop, resume }`, buttons pressed instead (`resume` continues a paused program; default the start button), `running`, `paused` (the `state` values; default run, pause), `phases: [{ name, states }]`, `remote` (a binary sensor; off = the buttons are greyed), `finishing` + `finishing_label` (on while it still works after the program, a dryer's wrinkle prevent), `done_hours` (default 3), `picture` (in the door while it stands still) |
| `charger` | The charger from `ev.charger`: its state and why, the power, and Normal / Force / Pause over the charge mode; an error under it | - |
| `car` | A car from `ev.cars`: its name, charge and picture, the charge limit as a bar, and its own tabs (Climate, Doors, Charging, Car) | `car`: its name or number |
| `thermostat` | A room's climate on a dial, as Home Assistant's own: what it is set to large (the unit over the decimal) with − / + under it, Heating / Idle / Floor-limited over it, the ring lit while it heats; the air and floor temperatures in it (the floor's icon lit while it heats); humidity (in the colour of what it means, with the dew point) and CO₂ by it, each on its scale; `alerts:` above it while on. Without a climate entity the temperature it measures is the large one | `entity` (climate), `temperature` (the air: a sensor), `humidity`, `floor`, `dew_point` (else worked out), `co2` (+ `co2_high`, `co2_very_high`), `comfort`, `alerts`, `heating` and `limited` (`{ entity, is }`), `min` / `max` (the dial), `state_text` |
| `rooms` | Climate entities as a grid: each room's temperature, target and whether it heats now, and how many heat; a room opens its own climate window (its climate marker's), else HA's dialog | `entities: [climate \| { entity, label }]`, `mode` (shown as the heading), `off_if` + `off_text` |

**Blocks** (`type:`); `items:` is a list of entities or `{ entity, label, icon, ... }`. A label left out is HA's name for the entity.

| `type` | What |
|---|---|
| `tiles` | Icon, value and label. `precision:` rounds the value; `secondary:` + `secondary_label:` a second line (a timestamp as "29 h ago"); `warn_if:` (conditions) turns it yellow |
| `levels` | One entity as rising bars, one tap per level: a select's options, a number's steps or a climate entity's fan modes. `label`, `icon`, `speeds` |
| `options` | A select as a row of choices; with more than six (a machine's programs) a grid of them. `options: { value: text }` renames choices; `quiet: [values]` (default `[off, none]`) are the choices that mean nothing is on - shown chosen, in grey instead of amber (also in a `group`) |
| `stepper` | A number with − / + |
| `switches` | Switches as rows with a toggle |
| `group` | A heading (`title:`) over control rows: each item as its entity suits (select → choices, number → − / +, switch → toggle), or `as: options \| stepper \| switch`. `disabled_if:` greys them all |
| `buttons` | Big buttons: a switch turns on/off, a button is pressed, a script or scene runs. `hold: true` for anything that can't be undone |
| `list` | Rows with a name and a value; a tap opens the entity |
| `settings` | Folded away under `title:` (default Settings) with `icon:`: numbers with − / +, switches, buttons with a hold, values |
| `device` | A row to every value of `entity:`'s device (`label:`, default All values) |
| `history` | The last day (`hours:`, default 24; `periods:` a choice of them over the chart) of `entities:` as lines - one chart for each unit - with `shade: { entity, is, label, color, list }` shaded where that state held (`list: true` also lists when, and for how long); drag to read. Each entity may have `label`, `color`, `step: true` (a setting: drawn dashed, in steps) |
| `prices` | The electricity price: now, today and tomorrow hour by hour, then the forecast, with the cheapest window for the car's plan. `entity:` another price sensor than `ev.prices`; `cheapest: false` leaves the cheapest window out (in a window that is not about charging) |
| `charger_session` | This charging session: energy, cost and when it started, while a car is connected (`ev.charger`) |
| `charge_mode` | Now / Ready by / Below price, and the chosen one's settings: Ready by's time and Charge to, Below price's limit (`ev.charger`) |
| `charging_cost` | The charger's `costs:`, folded away unless opened |
| `charger_settings` | Topping up cheaply after Ready by, the price limit, and (with `ready_override`) *Charge to every day*: `ready_percent`, while Charge to sets the override for this charge |
| `charger_more` | *More about the charger*: the groups in its `more:`, then every other value of its device |
| `car` | The same as the hero `car`, as a block |

A whole example for a washer:

```yaml
windows:
  washer:
    title: Washer
    status:
      - { entity: sensor.washer_machine_state, state: run, text: Washing, value: sensor.washer_power, level: ok }
      - { entity: binary_sensor.washer_child_lock, text: child lock on, append: true }
    hero:
      type: timer
      state: sensor.washer_machine_state
      phase: sensor.washer_job_state
      end: sensor.washer_completion_time
      command: select.washer
      remote: binary_sensor.washer_remote_control
      phases:
        - { name: Wash, states: [weight_sensing, pre_wash, wash] }
        - { name: Rinse, states: [rinse] }
        - { name: Spin, states: [spin] }
    blocks:
      - type: group
        title: Program
        disabled_if: [{ entity: sensor.washer_machine_state, state: [run, pause] }, { entity: binary_sensor.washer_remote_control, state: "off" }]
        items:
          - { entity: select.washer_water_temperature, label: Temperature }
          - { entity: select.washer_spin_level, label: Spin }
          - { entity: number.washer_rinse_cycles, label: Rinses }
      - { type: device, entity: sensor.washer_machine_state }
```

Our own windows (a Nilan ventilation unit, a BWT Perla water softener, a Wavin Sentio floor heating, a SmartThings washer and
dryer) are written the same way, under `windows:`.

## controls (action panels)

A control is a button on the card that opens a panel.

- **`type: compass`** shows the house with a compass ring. Pick *all* (tap the house) or a direction, then an action. The current sun position is drawn on the ring. The curtains the chosen side moves are picked out on the plan (an amber ring; the others dimmed) and counted ("South side · 6 curtains"): those its actions name, and those an HA scene in them sets (its `entity_id` attribute). A gateway's own scene doesn't tell HA which curtains it moves, so for those the side shows what its other actions name; *all* shows every side's.
- **`type: buttons`** is a plain panel of big buttons.
- **`type: history`** is the heating history (below).

An action panel lies over the house. The house stays where it is, unless something the panel picks out (the curtains of a side) would be under it: then it slides, never shrinks, just far enough the shortest way that keeps them all on the card. The heating history is a column at the side, from under the tabs to above its button (a sheet at the bottom on a phone), and the house glides into the rest of the screen.

```yaml
controls:
  - name: Curtains
    tab: [covers, favorites]   # tabs that show the button (omit = all tabs)
    icon: shades               # shades | shade-open | shade-closed | shade-floor | mdi:...
    type: compass
    position: bottom-left
    actions:
      - { id: open,    name: Open,        icon: shade-open,   do: open }
      - { id: close,   name: Close,       icon: shade-closed, do: close }
      - { id: floor,   name: Floor draft, icon: shade-floor }
      - { id: default, name: Default,     icon: mdi:heart, color: "#ff6b81" }
    targets:                   # compass: all / north / east / south / west -> action id -> list
      all:
        open: [scene.all_open, cover.velux_roof_shade]
      west:
        open:
          - { entity: cover.kitchen_top, do: close }   # TDBU: top rail up first...
          - wait: 1                                     # ...pause...
          - cover.kitchen_bottom                        # ...then the bottom rail
        default: [scene.bathroom_2_default, scene.main_room_west_default]
      north:
        open: [cover.room_1_curtain, cover.room_2_curtain]
        close: { same_list_as: open }   # Open's list with this button's do:
        default: { same_as: open }      # exactly what Open does

  - name: Evening
    type: buttons
    icon: mdi:weather-night
    position: bottom-right
    actions:
      - { id: movie, name: Movie, icon: mdi:movie, items: [scene.movie] }
      - { id: night, name: Good night, icon: mdi:bed, items: [scene.good_night, { entity: light.hall, do: { brightness: 10 } }] }
```

A list may mix:

- **Scenes, scripts and automations.** They are activated, or triggered for automations.
- **Plain entities.** They get the button's `do:`.
  - `open` / `close` / `on` / `off` / `toggle` / `stop`
  - `{ position: N }` for covers
  - `{ brightness: N }` for lights
- **`{ entity, do }`** for an entity that should do something else than the button says.
- **`{ action: domain.service, target, data }`** for any HA action.
- **`{ wait: N }`** pauses N seconds. Lists run in order.

A direction with nothing for an action shows that button greyed out.

### Heating history (`type: history`)

```yaml
  - name: Heating history
    tab: climate
    type: history
    icon: mdi:chart-bar
    position: bottom-left
    outdoor: sensor.netatmo_outdoor_temperature   # optional: average outdoor temperature and degree days (base 17 °C) for the period
```

For **24 h, 7 days, 30 days or a year** (‹ › go back and forth): how long each room's underfloor heating ran (hours, and share of the time), how long the floor temperature limit held it back (*floor-limited*), and its average air, target and floor temperature (and the highest floor temperature). It only shows the numbers.

- **The heat map:** each room's floor on the plan is coloured by the chosen measure (Heating, Floor-limited or Floor temp; amber, stronger = more, from the least to the most in the house), with its numbers where its temperature usually shows. Tap a room (or a row) for its course over the period: air, target and floor temperature as lines, and the heating share of each hour (day, month) as bars, floor-limited below them.
- **Rooms:** every climate entity on the tab's climate items; a room is one climate entity. On the heat map it colours the room on the plan it stands in, or the rooms `rooms:` on its item lists (one heating circuit for several rooms, e.g. `rooms: [bedroom, walk_in]`).
- **How the card knows when a room heats** - `heating:` on the climate item, all optional (a list in the order of `climate:` when the item has several):

```yaml
      - type: climate
        climate: [climate.room_1]
        floor: [sensor.room_1_floor_temperature]
        heating:
          time: sensor.room_1_heating_hours            # a counter in hours (state_class total_increasing): kept for good
          state: { entity: sensor.room_1_state, is: heating }   # what heating looks like: a sensor's value; a binary_sensor = on;
                                                                # { entity: climate.x, attribute: hvac_action, is: heating }
          limited_time: sensor.room_1_floor_limited_hours   # optional: time held back by the floor limit, as a counter
          limited: { entity: sensor.room_1_blocking, is: floor_temp }   # ...or as a state
          air: sensor.room_1_air_temperature           # the temperatures for the averages and the chart (long-term statistics)
          target: sensor.room_1_target_temperature
```

  - **Hours** come from the counter where it has data (long-term statistics), else from the recorder's history of the state (as long as the recorder keeps it: 10 days by default). The panel says from when there is data.
  - **Without `heating:`** the hours come from the climate's own `hvac_action` (heating), and there are no air, target or floor-limited figures: the card looks up nothing by itself.
  - **Floor-limited** shows only where something tells it; the measure is left out when no room has it.
  - With Wavin, switch on *Underfloor state* and *Underfloor blocking source* (off by default in the integration): they give the exact start and stop times, and the first days before the counters have data.

## rooms (room view)

The room panel lists the scenes and scripts of the room's HA area: the eight turned on last, newest first, without the room's name in front of theirs, and *All scenes (n)* when there are more - a window with every one of them by name and a search field.

A tap on a room opens it. On a phone, in a tab with lights (`type: light` items) in that room, it opens the room's **lights** instead: each lamp a big tile (a tap switches it, a hold opens HA's dialog for brightness and colour), *All off* while one is on, and *Open <room>* to go into the room. The lamps on the plan are small on a phone, and a tap beside them took you into the room. The window's name is the room's HA area (`area:`), else its `name:`, else its id.

A room opens **Simple**: what is seldom used there is left out, so the picture is easy to read (for children too). **All** in the room's panel adds it. Mark an item with `room_extra: true` to show it only under All. Motion sensors and temperatures count as extra (both are read on the overview); `ui: { room_hide_motion: false }` or `room_hide_climate: false` shows them always, and `room_extra: false` on one item keeps that one in Simple. `room: <room id>` on an item shows it only in that room's view (a sensor above a door, which on the plan lies in the next room). On a phone the markers in a room are drawn smaller, so they fit at their places. Every room opens Simple again.

The button at the top of the room's panel hides the panel (more room for the picture) and brings it back; the button left in the tab bar - the tab the room was opened from - leads back to the plan on that tab, as does the back button. See `ui.room_panel`.

Where you are is part of the dashboard's address: the open room and the open window (`#room=<id>&sheet=window:<name>`). The back button (the browser's, or Android's) steps out of the window, then out of the room, and coming back to the dashboard from another page - a device's page in Settings, say - opens the same room and window again. A link to the dashboard with that address opens them, whether the dashboard is loaded by it or already open - as Home Assistant's own navigation goes to it, from a notification's tap or a `navigate` action. The windows that can be opened this way, each by its `sheet=`:

| `sheet=` | Opens |
|---|---|
| `window:<name>[:<tab>]` | A window of `windows:`, on a tab of it |
| `ev:<car index>`, `ev:charger` | The charging window on a car's tab (`ev:0` the first) or the charger's |
| `history:<entity>` | The history of a marker that has `history:` (read only for one with `tap: turn-on`); without it, its device's values |
| `device:<entity>` | Every value of the entity's device |
| `climate:<its first entity>[:<tab>]` | A climate marker's window |
| `motion:<its first entity>` | A motion marker's window |
| `scenes:<cover_room id>` | A curtain room's scenes and every curtain in it |
| `lights:<room id>` | A room's lights |
| `warnings` | The list of warnings |

`room=<room id>&` before it opens the room first. The dashboard's own path comes before the `#`, as in `/dashboard-house/0#sheet=history:switch.fridge`. The idle timeout (`ui.idle`) still goes back to the plan: it closes the window and the room and takes back the steps they added.

On a small screen the room's picture moves down by just enough when a marker would sit under the home button, and a charger's label that would be cut off at the top goes below its marker. Markers that would cover each other on a phone are pushed apart just enough; their places in the configuration stay as they are.

Tap a room's floor on the plan to open it. The room is shown from straight above (turned as the house pack renders it, e.g. as seen from where the tablet hangs), through a lens that makes the walls lean outward towards the top, so things on the walls (a TV, wall lamps, windows) can be seen and tapped. Every marker placed on the room's floor on the plan is shown (from all tabs, each thing once), and a panel beside it lists the HA area's scenes and every device of the area that has no place on the picture. The ✕ in the panel, the tab's button or the back button goes back to the plan on the tab the room was opened from; the idle timeout goes back to the house.

```yaml
rooms:
  - id: living                      # matches a room in the house pack (manifest rooms)
    area: [living_room, kitchen]    # HA area id(s); the panel lists their devices and scenes
```

| Setting | Meaning |
|---|---|
| `id` | The room. When the house pack has a room with this id, its outline, its own render and its camera are used. |
| `area` | One or more HA area ids. Names come from HA. Entities that are hidden or are configuration/diagnostic are left out, and so is a device when one of its entities is on the picture. |
| `outline` | Optional, `[[x, y], ...]`: the floor on the plan. Needed when the house pack has no such room (a flat plan); the room then zooms the plan's own picture. |
| `crop` | Optional, `[x0, y0, x1, y1]`: for a room without its own render, the part of the plan it may show. |

Opening a room with its own render, the picture grows out of the room's floor on the plan and turns into place; going back (✕, the tab's button or the back button) it shrinks back into the floor. It is one CSS transform on the picture, so it costs next to nothing; with *reduce motion* set on the device it switches at once.

**What is shown in a room:** every marker whose entity belongs to the room's HA area (a curtain drawn just outside the wall on the plan still comes along), and markers on its floor on the plan that HA does not put in another area. Markers never cover each other: overlapping ones are pushed apart a little. The tap zone on the plan is the room as seen at the top of its walls.

**Where markers go in a room.** The card works out each marker's place from its plan position:

- a light sits where its lamps are (from the house pack); a light whose lamps are in the next room is not shown;
- a curtain or window within 1.2 m of a wall stands on the floor just inside that wall;
- anything else is taken at 1 m above the floor;
- `room_at: [x, y]` on an item (fractions of the room picture) wins, and `z: <metres>` sets the height used for it.

A room can also have items of its own, shown only in its picture (things that would crowd the plan, like a coffee machine or a TV). Their `at:` is a position in the room picture; any item type except camera and waste works:

```yaml
rooms:
  - id: living
    area: [living_room, kitchen]
    items:
      - { entity: media_player.tv, at: [0.532, 0.903] }
      - { entity: sensor.indoor_temperature, at: [0.2, 0.611], display: state }
```

In the panel, tap a device's icon to toggle it (hold for details) and its name for details. Tap a scene to run it.

**Media panel.** A room can have one panel for its TV and receiver. An item with `tap: media` opens it; nothing powers on by tapping the icon.

```yaml
rooms:
  - id: living
    items:
      - { entity: media_player.tv, at: [0.532, 0.903], tap: media }
      - { entity: media_player.receiver, at: [0.388, 0.864], tap: media }
    media:
      receiver: media_player.receiver          # inputs, sound modes and volume come from the receiver itself
      tv: media_player.tv                      # optional: powered on with the receiver when an input is picked
      now_playing: { Apple TV: media_player.apple_tv }   # optional: input -> the player that knows what is playing on it
      source_icons: { Apple TV: mdi:apple, Spotify: mdi:spotify }   # optional: input -> icon (mdi:, or a picture /local/...)
      sources: renamed                         # optional: only physical inputs given a name on the receiver
      hide_sources: [Napster, iPod (USB)]       # optional: inputs never shown
```

- **Inputs:** the receiver's own list, each name once (so renaming an input on the receiver renames it here). With `sources: renamed`, a physical input still called by its factory name (AV3, AUDIO1, HDMI2, V-AUX, MULTI CH, PHONO) is left out: name an input on the receiver and it appears. Built-in sources (Spotify, AirPlay, TUNER, ...) stay unless listed in `hide_sources`. A tap powers on the receiver (and the TV) when they are off, then picks the input.
- **Now playing:** title, artist/app and picture from the `now_playing` player of the current input, with previous / play-pause / next. What a player reports depends on the app. Without a picture, the box shows the input's icon from `source_icons`.
- **Input icons:** an input given an icon in `source_icons` shows it above its name, so the inputs can be told apart at a glance (by children too); an input without one is just its name.
- **Volume** slider, −/+ and mute, **sound mode** from the receiver's list, and power for TV and receiver plus *All off*.
- When the receiver is unavailable the panel says so and its controls are off.

**House pack rooms.** (The Blender scripts named here are not published yet.) `tools/render_room.py` renders a room in Blender with a camera straight above it (`blender -b house.blend --python tools/render_room.py -- <out> x0 y0 x1 y1 <floor z> <camera height> <margin> <width px> <turn°>`; turn 0 = north up, 90 = west up, 270 = east up, world coordinates of the floor). It writes day, night, one picture per light and `room.json` with the projections. `tools/room_pack.py <out>` turns the pictures into layers normalised like the plan's. The manifest entry:

```json
"rooms": [{ "id": "living", "outline": [[0.56, 0.66], ...], "size": [880, 1779],
            "day": "rooms/living/day.jpg", "night": "rooms/living/night.jpg",
            "plan": [[...4], [...4]], "room": [[...4], [...4], [...4]], "floor": [[x, y], ...], "floor_z": -0.4,
            "lights": [{ "entity": "light.kitchendininglight", "image": ["rooms/living/layers/kitchendininglight.jpg"], "at": [0.51, 0.5], "inside": true }] }]
```

`tools/build_rooms.py` turns a set of rendered rooms into the manifest entries (floor polygon, tap outline at the top of the walls, lights with where their lamps are). Room floors were found by flood-filling each room between its walls, doors and windows in Blender.

`plan` is the plan camera (world → plan, 2×4) and `room` the room camera (world → room picture, 3×4). A room's light uses the plan's `gain` and colour handling for the same entity.

## music (the Music page)

The Music page is a page of its own: a **sub-view** of the dashboard with the same card on it. The house overview gets a **Music** link beside the tab bar (on a phone a round button with the count). The page itself lives in `music.js`, which the card loads only when `music:` is configured, so the overview stays light.

The sub-view (Edit dashboard → Add view; Raw configuration editor shown):

```yaml
- title: Music
  path: music
  subview: true
  type: panel                       # the card fills the screen
  cards:
    - type: custom:house-view-card
      config: /local/house3d/house.yaml
      page: music
```

```yaml
music:
  path: music                    # the sub-view's path on this dashboard, or a full path (/dashboard-house/music)
  back: ''                       # where the home button and idle return go; '' = the dashboard's first view (default)
  exclude: [media_player.living_room_tv]   # players to leave out (hiding one in HA does the same)
  play_through: [assistant, sonos]   # default: Music Assistant first, Sonos itself as the other choice; one item = only that one
  rooms:                         # Sonos rooms listed first, in this order, with their names; icon: the room's HA area icon unless given here
    - { entity: media_player.bathroom_2, name: Bathroom 2 }
    - { entity: media_player.room_1, name: "Alex' room", icon: mdi:bed-single }
    - { entity: media_player.garage, assistant: media_player.garage_ma }   # its Music Assistant player; without it, none
  speakers:                      # Google / Cast speakers: played like rooms with a Music Assistant player; else shown only while they play, with Stop
    - { entity: media_player.kitchen_google, name: Kitchen Google }
    - { entity: media_player.whole_house, name: Whole house, group: true }   # a Cast group: one row, not one per speaker
  stereo:                        # optional: an AV receiver with Spotify Connect
    entity: media_player.receiver
    name: Living room stereo
    music_sources: [Spotify, NET RADIO, AirPlay]   # inputs that are music; any other input means the TV is using it
    spotify_source: Spotify      # the input Spotify Connect plays on
    spotify_name: Living room receiver   # its name in Spotify's device list (default: any name with the first word of its HA name)
  people:
    - { person: person.sam, sonos_account: 1, spotify: media_player.spotify_sam }   # spotify_entry: <config entry id> only if it isn't found
      # liked_songs: <Music Assistant URI> - Music Assistant's playlist of this person's liked songs (see below)
    - { person: person.alex, sonos_account: 5, spotify: media_player.spotify_alex }
  link_account: person.sam   # a Sonos room without a Music Assistant player: Spotify playlists sent to it play from this account
  favourites:                    # whose account a Sonos favourite plays from; not listed = Shared
    Good morning Alex: person.alex
  stop_all: [rooms, speakers]    # what Stop all music stops; add stereo to include it
  paused_minutes: 30             # a paused room still counts as in use this long (taking it asks first)
  sleep_minutes: [15, 30, 45, 60, 120]
  checking_seconds: 45           # Spotify Connect: how long "Checking" shows before "Unknown"
```

What the page does. Three places, each with one job, and nothing moves or switches by itself:

- **Which players:** exactly those listed under `rooms:` and `speakers:`, in that order, with their names. A player deleted from HA is left out; one that is only offline stays, marked Unavailable.
- **Where it plays is shown as plainly as what plays:** every card, the bar and Now playing name the room first, each room with its icon: the icon of its HA area (Settings → Areas → the area → icon), or `icon:` on the room, the stereo or a speaker in the YAML. Without either, a speaker icon.
- **Play through** (`play_through:`): `assistant` (Music Assistant) and/or `sonos` (Sonos itself). With both, Music shows a **Play through** choice (Music Assistant / Sonos), remembered on each tablet; the first in the list is the default. Through Sonos itself only `link_account`'s Spotify plays (on Sonos rooms), Google speakers are only shown while they play (with Stop), and music already playing through Music Assistant can still be controlled. When Music Assistant is chosen but doesn't answer (its players unavailable), the page says so and Spotify plays through Sonos; when it refuses a playlist, the message offers **Play through Sonos**. Sonos favourites play in both. `assistant: false` (older) = `[sonos]`.
- **Music Assistant** (optional): a room or speaker plays through the Music Assistant player its `assistant:` names.
  - Spotify (any person's, from the Spotify tab) plays through that player (`music_assistant.play_media` with the Spotify link). Google speakers become places to play: they are always listed under Google, can be chosen, and are **Google** under **Plays in** (beside **Sonos** and the stereo) (one at a time; a Google Home group plays several together). Sonos favourites stay Sonos only.
  - While Music Assistant plays its queue on a player (`app_id: music_assistant`), the card and Now playing show what it says, and play/pause, skip, shuffle, repeat, seek and Clear go to it (volume stays on the speaker). The Sonos queue isn't shown then. Who: the person whose music was chosen on this page ("Through Music Assistant"); started elsewhere it shows as unknown.
  - Which Spotify account Music Assistant plays from is Music Assistant's choice (the account the playlist belongs to when several are added there).
- **The list** (left on a tablet; the main screen on a phone), headed **Sonos** and **Google**: every room in the order of `rooms:`, a group as one card where its first room is, then the stereo, then Google speakers (with a Music Assistant player always, as a card like a room; else only while they play, with Stop). Each card shows the room (with its icon), the song and who sings it, on a third line where it comes from (the playlist or radio station: what HA tells, else what was started from this page, until other music is queued there), **who** plays it (the person's picture from HA, else their initial; the name is in Now playing), and play/pause - the button alone says whether it plays. Paused music stays on its card however long ago it was paused (what the speaker's own play button would start). Cards never change places when music starts or stops. A tap on a card **chooses** that room: it gets an amber frame, the bar shows it, and Music plays there. The stereo shows On, Off or the TV; on but not playing, its card has a power button.
- **Music** (right on a tablet, always; its own screen on a phone, from **Play music** or a room with nothing to play): **Plays in** (the chosen room, ticked; more rooms can be ticked to start in all of them, or the stereo), **Music from** (whose music), then Sonos favourites or Spotify. Tapping a tile plays at once, and you stay where you are: the card and the bar change, and a message says what plays where.
  - Sonos favourites play from the account that saved them. The `favourites:` list says whose they are; anything not listed is under **Shared**.
  - The Spotify tab shows that person's playlists, liked songs, recently played, albums and top tracks. It is read through a Sonos room (HA's Spotify media browser, per account): HA's own Spotify player can only browse while that account is playing something ("Player does not support browsing media" otherwise). The account is found from the Spotify player's device; `spotify_entry:` on the person sets it if not. **Without Music Assistant, Spotify playlists on Sonos always play from one account** (Sonos plays them as share links, and they play from the `link_account`), so on a room without a Music Assistant player the tab is only there for that person.
  - **A list of songs** (Liked songs, Top tracks, Recently played, or a playlist or album opened with **Show songs**) has **Play** and **Shuffle**, and a song tapped plays the list from that song on, as in Spotify. An opened playlist or album plays as itself (all of it); otherwise the songs shown play, and HA's Spotify integration shows 48 at most (the newest 48 liked songs).
    - Through Music Assistant the songs go as one list (`music_assistant.play_media` with a list in `media_id`); Shuffle switches the queue's shuffle on before and after (Music Assistant turns it off for an album). All of a person's liked songs: Music Assistant has them as a playlist, *Liked Songs <name>*; give its URI as `liked_songs:` on the person (Developer tools → Actions → `music_assistant.get_library`, media type `playlist`, search `Liked`, the item's `uri`), and Play and Shuffle under Liked songs play that instead.
    - Through Sonos itself the first song replaces the queue and the rest are added after it, then Sonos shuffles (or not).
    - On the stereo, Spotify plays all the liked songs as one (HA's Spotify integration plays the account's collection); a list it can't play as one (Top tracks, Recently played) has no Play there, and a song tapped plays alone.
  - **⋯** on a tile (and beside Play for the whole list): **Play**, **Shuffle** (a playlist, album or artist), **Play next**, **Add to queue** and **Show songs** (a playlist or album). Play next and Add to queue add to what plays (or is paused) in the chosen place now, through what plays it: Music Assistant's queue (`enqueue: next` / `add`), Sonos's queue (link_account's Spotify), or the person's Spotify for Spotify Connect and the stereo - only songs, and only at the end (Spotify has no Play next). Nothing playing there: only Play and Shuffle.
  - **The stereo** plays through the chosen person's Spotify, and only when that Spotify can see it right now (it is in their `source_list`; Spotify only starts music on a device that account already knows - in practice the person who used the stereo last). Otherwise the page says so. Playing there switches it on, picks `spotify_source`, then plays through that person's Spotify. If the TV is using the stereo, the page asks first.
- **The bar** along the bottom: the chosen room's cover, song, rooms and who, previous / play-pause / next and its volume (a group's volume moves every room by the same share). A tap on it opens **Now playing** over Music (a phone: its own screen); ⌄ closes it, and Music is just as it was.
  - **Now playing** for a group: cover, transport, the song position, the rooms with volume and mute each, a group volume, take a room out (with Undo), add a room. A room someone plays in now (or paused within `paused_minutes`) asks first ("Take Shed from Sam?"). **Clear** (at once: stops the room and empties its Sonos queue, so its own play button starts nothing; Spotify Connect from a phone and radio aren't in the queue - Sonos keeps those, and the message says to end the session in that Spotify app), **Queue** (Sonos queue: tap to play, × to take out), **Sleep timer** (Sonos doesn't tell HA how much time is left, so only a timer set on this page shows its end time) and **Play something else** (back to Music, for this group). Radio has no seek, skip, shuffle, repeat or queue, so those aren't shown.
  - **Now playing** for the stereo: what plays and whose Spotify, transport through that Spotify, volume, **Play something else** and **Turn off** (pauses that Spotify first, then switches the receiver off). HA's Spotify integration doesn't give the Spotify queue, so the stereo has no Queue.
- **Who** comes from two places. A Sonos favourite, or music started in the Sonos app, carries the Sonos account number (`sn=` in what plays), and `sonos_account` maps it to a person. Music started with Spotify Connect from a phone is only known to that person's Spotify in HA (`spotify:`). HA polls Spotify about every 30 s, so a card shows **Checking** until it is known, and **Unknown** after `checking_seconds`. Radio is never linked to anyone.
- **Something on its way shows where it was pressed** (a Sonos room or Spotify can take seconds): a ring turns around a play/pause, skip or power button until the room has done it (play/pause shows what it will be at once); a spinner replaces a chip's or a pill's icon; a tile gets a spinner over its picture and "Starting…", then a mark and "Playing in …". The room's card and the bar say "Starting …" too. If nothing happens in time, the control goes back and a message says so.
- Opening the page chooses the room that plays; when nothing plays, the room used last.
- **Stop all music** pauses the Sonos groups (so they can be resumed: the message has **Resume**) and stops the Google speakers (through Music Assistant while it plays there).
- A failed command shows what went wrong, with **Try again**. The wall tablet goes back to the house after `ui.idle.seconds` without a touch; a phone stays.

## Install

1. Install the card through HACS: HACS → ⋮ → Custom repositories → `https://github.com/HairingX/house_view_card`, type *Dashboard*; then download *House View Card*. HACS adds the resource.
2. Put the house pack (`manifest.json`, its pictures, `layers/`, `rooms/`) and the configuration (`house.yaml`) in `/config/www/house3d/` (or any folder under `www`).
3. Card: `type: custom:house-view-card` with `config: /local/house3d/house.yaml`. `background.manifest` in the configuration says where the house pack is.

The manifest is only the background: pictures, size, `view`, `projection` (or `north`) and the light layers (`entity`, `image`, `gain`, `neutral`). Every position lives in the YAML.

## Still to do

- **Blender export script:** an `ha_entity` property on objects, so the manifest and positions can be generated with one click.
- **Phone layout:** an optional 90° rotation in portrait. The adaptive crop is done.

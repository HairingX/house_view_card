# Links: opening a window on the dashboard from anywhere

Where you are on the dashboard is part of its address: the open room and the open window, in the part after `#`. So a link
with that address opens them - from a notification, a button on another dashboard, an automation, a bookmark. This page lists
every address and how to work it out from an entity id.

## The address

```
<the dashboard's path>#hv-window=<key>
<the dashboard's path>#hv-room=<room id>&hv-window=<key>
<the dashboard's path>#hv-room=<room id>
```

- **The dashboard's path** is the path of the view the card is on, as the browser shows it: `/dashboard-house/0`,
  `/lovelace/overview`. Take it from the address bar; the card cannot tell you.
- **`hv-window=<key>`** opens a window (below).
- **`hv-room=<room id>`** opens a room first (an `id` under `rooms:`); with a `hv-window=` as well, the window opens in the room.
- **The `hv-` keys are the card's own part of the address.** Anything else after `#` is left as it is.

A link opens its window both when it loads the dashboard and when the dashboard is already open: Home Assistant's own
navigation - a notification's tap, a `navigate` action - changes the address and the card follows it. A link with only the
path closes the room and the window. The back button steps out of the window, then out of the room.

A key the card cannot open - an entity HA does not have, a window that is not configured - opens nothing; the dashboard stays
as it is.

## The keys

| Key                      | Opens                                                                                                                                                                                                                 | The id in it                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `history:<entity>`       | The history of a marker that has `history:` (its chart, and for a marker with `tap_action: { action: turn-on }` the times it was off - read only). An entity without such a marker: its device's values, as `device:` | The marker's `entity`                                                           |
| `device:<entity>`        | Every value of the entity's device: states, numbers, switches, buttons; a tap on a value opens HA's own details of it                                                                                                 | Any entity HA has                                                               |
| `window:<name>`          | A window of `windows:`                                                                                                                                                                                                | Its name under `windows:`                                                       |
| `window:<name>:<tab>`    | The same window, on one of its tabs                                                                                                                                                                                   | The tab's `key:` (default: its place, from 0)                                   |
| `climate:<entity>`       | A climate marker's window                                                                                                                                                                                             | The marker's first `climate`, or its first `temperature` when it has no climate |
| `climate:<entity>:<tab>` | The same, on one of its tabs (a marker with more than one climate)                                                                                                                                                    | As above                                                                        |
| `motion:<entity>`        | A motion marker's window                                                                                                                                                                                              | Any of the marker's entities: its `occupancy` or one of its `sensors`           |
| `ev:<n>`                 | The charging window, on a car (`ev:0` the first under `ev.cars`)                                                                                                                                                      | The car's place in the list                                                     |
| `ev:charger`             | The charging window, on the charger                                                                                                                                                                                   | -                                                                               |
| `scenes:<id>`            | A curtain room's scenes and every curtain in it                                                                                                                                                                       | The `id` of a `cover_room` item                                                 |
| `lights:<room id>`       | A room's lights                                                                                                                                                                                                       | An `id` under `rooms:`                                                          |
| `warnings`               | The list of warnings (when there are any)                                                                                                                                                                             | -                                                                               |

## Working it out from an entity id

The card does not guess entities, so neither should a link: the key is built from what the YAML says.

- A marker whose `entity` is `switch.freezer_plug` and has `history:` → `#hv-window=history:switch.freezer_plug`.
- Any entity of a device → `#hv-window=device:<that entity>` shows every value of its device.
- A climate marker `{ climate: [climate.bedroom], temperature: [sensor.bedroom_temperature] }` → `#hv-window=climate:climate.bedroom`.
- A motion marker `{ occupancy: binary_sensor.hall_occupancy, sensors: [...] }` → `#hv-window=motion:binary_sensor.hall_occupancy`.
- In a room: `#hv-room=garage&hv-window=history:switch.freezer_plug`.

In a template, from the entity that set off an automation:

```yaml
url: "/dashboard-house/0#hv-window=history:{{ trigger.entity_id }}"
```

## In a notification

The Companion app opens a relative URL inside the app when the notification is tapped: `url` on iOS, `clickAction` on Android
(give both when you have both kinds of phone).

```yaml
action: notify.mobile_app_<your_phone>
data:
  title: "Freezer: no power"
  message: "The freezer's plug is off"
  data:
    url: "/dashboard-house/0#hv-window=history:switch.freezer_plug"           # iOS
    clickAction: "/dashboard-house/0#hv-window=history:switch.freezer_plug"   # Android
```

An action button in the notification takes the address as its `uri`:

```yaml
    actions:
      - action: URI
        title: Show history
        uri: "/dashboard-house/0#hv-window=history:switch.freezer_plug"
```

Whether every version of the Companion app passes the part after `#` on is not something this card controls: try a
notification to your own phone first.

## From a dashboard

Any card with a `navigate` action:

```yaml
tap_action:
  action: navigate
  navigation_path: "/dashboard-house/0#hv-room=garage&hv-window=window:charging"
```

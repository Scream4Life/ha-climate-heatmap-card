# Climate Heatmap Card

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://hacs.xyz)
[![Release](https://img.shields.io/github/v/release/Scream4Life/ha-climate-heatmap-card)](https://github.com/Scream4Life/ha-climate-heatmap-card/releases)

A Home Assistant dashboard card that shows every room as a coloured tile – temperature, humidity or CO₂ at a glance – together with what is happening in the room: heaters (filled by valve opening), air conditioners (filled by fan speed), fans, windows and blinds.

It works **without any configuration**: rooms, floors, sensors and devices are taken from your areas. Everything can be adjusted in the visual editor, no YAML needed.

🇩🇪 [Deutsche Anleitung](README.de.md)

![Climate Heatmap Card](docs/images/card-dark.png)

## Features

- **Automatic setup** from your areas and floors, grouped by floor (optional)
- **Temperature, humidity and CO₂** with a switch, colour steps you can change globally or per room
- **Heaters** filled by valve opening, glowing while heating; the valve sensor is found automatically
- **Air conditioners** filled by fan speed, coloured by mode, “A” for auto
- **Fans, windows/doors and blinds** – several windows/doors or blinds of a room are combined into one icon (tap to show them all); the window group turns red as soon as one is open
- **Leak sensors**: shown as a drop in the humidity view; when water is detected the tile flashes red in every view
- **Open window warning**: the tile flashes red when a window is open while the room is heated or cooled
- **Target temperature** of the running thermostats, small and grey next to the value
- **Trend arrow**: shows the recent direction (last 20 minutes) or, if nothing moved recently, the change within the last hour
- **Absolute humidity and ventilation hint**: the humidity view shows the absolute humidity (g/m³) and a wind icon when there is clearly more water in the room air than outside (yellow: ventilating helps, red: ventilate now)
- **Extra tiles** (“Other”) for places without an area, e.g. a server rack or the hot water tank, with your own indicators
- **Background image** behind the tiles, with dimming and blur
- **Visual editor** for everything, English and German

<p>
  <img src="docs/images/card-mobile.png" width="320" alt="Mobile view">
  <img src="docs/images/card-humidity.png" width="480" alt="Humidity view">
</p>

## Installation

### Marketplace / HACS (recommended)

[![Open your Home Assistant instance and open this repository.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Scream4Life&repository=ha-climate-heatmap-card&category=plugin)

Or by hand:

1. Open the **Marketplace** (Home Assistant 2026.11 and later: *Settings → Marketplace*; older versions: *HACS*).
2. Add `https://github.com/Scream4Life/ha-climate-heatmap-card` as a custom repository of type **Dashboard**.
3. Install **Climate Heatmap Card** and reload the browser.

### Manual

1. Download `climate-heatmap-card.js` from the [latest release](https://github.com/Scream4Life/ha-climate-heatmap-card/releases/latest).
2. Copy it to `config/www/climate-heatmap-card.js`.
3. Add a dashboard resource: *Settings → Dashboards → ⋮ → Resources → Add*, URL `/local/climate-heatmap-card.js?v=1`, type **JavaScript module**. Increase `v` after every update.

## Usage

Add the card from the card picker (“Climate Heatmap Card”). It starts with automatic detection; open the editor to adjust it:

| Tab | What you can do |
|---|---|
| **General** | Title, initial metric, metric switch, floor grouping, secondary values, warnings, target temperature, trend, minimum tile width, tap on the room icon, ventilation hint, background image |
| **Rooms** | Switch rooms on or off, filter by floor or area, detect blinds. Per room: name, icon, sensors, heaters with valve sensor, air conditioners, fans, windows, blinds, extra values, indicators, metrics the room is shown for, own thresholds |
| **Thresholds** | Colour steps per metric (“below X” with a two-colour gradient), add/remove steps, reset to default |
| **Other** | Extra tiles with their own sensors and indicators |

### Minimal YAML

```yaml
type: custom:climate-heatmap-card
```

### Example

```yaml
type: custom:climate-heatmap-card
title: Climate
tile_min_width: 300
exclude_areas: [pool]
rooms:
  garden:
    metrics: [temperature]          # only show it for temperature
    extra:
      - entity: sensor.boiler_outdoor_temperature
        name: Boiler
  living_room:
    icon_tap_action:
      action: navigate
      navigation_path: /dashboard-climate/living-room
extras:
  - name: Server rack
    icon: mdi:desktop-tower
    temperature: sensor.rack_temperature
    fans: [switch.rack_fan]
    indicators:
      - entity: sensor.nas_status
        icon: mdi:nas
        active_states: [up]
        color: "#29B6F6"
```

## iPhone widgets

The heatmap also works as an iPhone home screen widget. There are two ways:

| | Scriptable | Claude widget (beta) |
|---|---|---|
| What you need | the free [Scriptable](https://scriptable.app) app, a Home Assistant long-lived token | the Claude app with a plan that includes home screen widgets (beta), iOS 26.4 or later, Home Assistant connected to Claude |
| Setup | copy a script, adjust a few lines | describe the widget in a chat – Claude builds it |
| Updates | about every 10 minutes (iOS decides), tap reloads | about every 30 minutes (iOS decides) |
| Tap | refreshes and opens the dashboard in the Home Assistant app | opens a web link (see the tip below) |

### Scriptable

<img src="docs/images/widget-scriptable.png" width="360" alt="Scriptable widget">

1. Install [Scriptable](https://scriptable.app) from the App Store.
2. Create a new script and paste [`examples/scriptable/climate-heatmap-widget.js`](examples/scriptable/climate-heatmap-widget.js).
3. Adjust the `CONFIG` block at the top: your Home Assistant address(es) (local first, then remote), the dashboard to open on tap, and your rooms with their sensor entities. The colour steps are the card defaults – copy your own thresholds there if you changed them.
4. Run the script once in Scriptable. It asks for a **long-lived access token** (Home Assistant: *Profile → Security → Long-lived access tokens*) and keeps it in the iOS Keychain.
5. Add a Scriptable widget to the home screen (small, medium or large), long-press it → *Edit widget* → choose the script. Optional **parameter**: `temp` (default), `hum` or `co2`.

All values are fetched with a single request to `/api/template`. If Home Assistant can't be reached, the last values are shown with the time in orange (large widget).

### Claude widget (beta)

<img src="docs/images/widget-claude.png" width="360" alt="Claude widget">

1. Connect Home Assistant to Claude (for example with the [ha-mcp](https://github.com/homeassistant-ai/ha-mcp) server) so Claude can read your sensors.
2. In the Claude app on your iPhone, ask for the widget, for example:

   > Build me an iPhone widget “Climate heatmap” that shows temperature, humidity and CO₂ of my rooms from Home Assistant, coloured like the climate heatmap card on my dashboard `dashboard-climate`. Medium size: Living room, Office, Kids room and Bedroom as 2×2 tiles. A tap should open the dashboard.

3. Claude reads the card configuration and your sensors, builds the widget and shows a preview. Ask for changes in the same chat (“temperature larger, humidity grey”, …).
4. Add it to the home screen: long-press → *Edit* → *Add widget* → *Claude* → choose the widget.

**Tip – open the Home Assistant app on tap:** a widget can only open `https` links. Put a small redirect page into `config/www/climate.html` and let the widget open `https://<your-ha-address>/local/climate.html`:

```html
<!doctype html><meta charset="utf-8"><title>Climate</title>
<script>location.href = "homeassistant://navigate/dashboard-climate";</script>
<a href="homeassistant://navigate/dashboard-climate">Open Home Assistant</a>
```

Files in `config/www` can be opened without login by anyone who knows the address – the page only contains the redirect, no data.

## Configuration

All options are optional.

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | – | Card title |
| `metric` | `temperature` \| `humidity` \| `co2` | `temperature` | Metric shown first |
| `metric_switch` | bool | `true` | Show the metric switch |
| `group_by_floor` | bool | `true` | Group rooms by floor (floor order of Home Assistant) |
| `show_secondary` | bool | `true` | Show the other metrics small below the value |
| `hide_rooms_without_metric` | bool | `true` | Hide rooms without a humidity/CO₂ sensor in those views |
| `tile_min_width` | number (px) | `360` | Minimum width of a tile; smaller values give more columns |
| `max_columns` | number | – | At most this many tiles per row (e.g. `2` with `tile_min_width: 320`: two columns on a phone in landscape, still two on desktop) |
| `window_warning` | bool | `true` | Flash a tile when a window is open while heating/cooling |
| `show_target` | bool | `true` | Show the target temperature of running thermostats/ACs |
| `show_trend` | bool | `true` | Show a trend arrow |
| `trend_minutes` | number | `60` | Period for the trend |
| `icon_tap_action` | [action](https://www.home-assistant.io/dashboards/actions/) | more-info | Action for a tap on a room icon |
| `show_absolute_humidity` | bool | `true` | Show the absolute humidity (g/m³) in the humidity view |
| `ventilation_hint` | bool | `true` | Show the ventilation hint in the humidity view |
| `ventilation` | object | – | Outdoor reference for the hint: `outdoor_absolute_humidity` (sensor in g/m³) **or** `outdoor_temperature` + `outdoor_humidity`, otherwise `weather` (default: the first weather entity); `warn` / `alert` = difference inside − outside in g/m³ (default 2 / 4) |
| `auto_detect` | bool | `true` | Detect sensors and devices from the areas |
| `detect_covers` | bool | `true` | Detect blinds/shutters/garage doors |
| `group_covers` | bool | `true` | Combine several blinds of a room into one icon |
| `group_openings` | bool | `true` | Combine several windows/doors of a room into one icon (red when one is open) |
| `detect_leaks` | bool | `true` | Detect water leak sensors (moisture) |
| `include_floors` / `exclude_floors` | list | – | Floor ids to show / hide |
| `include_areas` / `exclude_areas` | list | – | Area ids to show (in this order) / hide |
| `rooms` | map | – | Per-room settings, key = area id (see below) |
| `extras` | list | – | Extra tiles (same options as a room, plus required `name`) |
| `extras_title` | string | “Other” | Heading of the extra tiles |
| `thresholds` | map | see below | Colour steps per metric |
| `background` | string \| object | – | Image URL, or `{image, dim (0–1), blur (px), size, position}` |
| `opening_classes` | list | window, door, opening, garage_door | Device classes counted as windows |
| `ac_levels` / `ac_level_max` | map / number | built-in | Map AC fan modes to fill levels |

### Room options (`rooms.<area_id>` and `extras[]`)

| Option | Description |
|---|---|
| `name`, `icon` | Override name and icon |
| `temperature`, `humidity`, `co2` | Sensor entities (`""` switches a detected one off) |
| `absolute_humidity` | Sensor with the absolute humidity (otherwise calculated) |
| `heaters` | Thermostats; entries can be `{entity, valve}` to set the valve sensor |
| `climates`, `fans`, `openings`, `covers`, `leaks` | Air conditioners, fans (fan or switch), windows/doors, blinds, leak sensors |
| `extra` | Extra values: entity or `{entity, name}` |
| `indicators` | Extra icons: entity or `{entity, icon, name, color, active_states}` |
| `metrics` | Metrics the room is shown for, e.g. `[temperature]` |
| `thresholds` | Own colour steps |
| `icon_tap_action` | Action for a tap on this room's icon |
| `hide` | Hide the room |

### Thresholds

The first step whose `below` is larger than the value sets the colour. The last step has no `below`.

Own steps are compared in the sensor's unit. The default temperature steps are 18/20/22/24/29 °C; with a °F sensor they become 64/68/72/75/84 °F automatically.

```yaml
thresholds:
  temperature:
    - below: 18
      color: ["#0D47A1", "#42A5F5"]
    - below: 22
      color: ["#1B5E20", "#66BB6A"]
    - color: ["#BF360C", "#FF7043"]
```

## Development

```bash
npm ci
npm run check   # type check
npm run build   # dist/climate-heatmap-card.js (+ lazily loaded editor) and dist/single/ (one file, used for releases)
```

The `test/` folder contains a headless-browser test bench with Home Assistant stand-ins, see [test/README.md](test/README.md).

Releases are published deliberately: raise the version in `package.json`, then push `main` to the `release` branch (`git push origin main:release`). GitHub Actions builds the card and creates the release `vX.Y.Z` with `climate-heatmap-card.js`.

## License

[MIT](LICENSE)

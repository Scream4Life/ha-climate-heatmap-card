# Changelog

## 0.8.1

### Fixed
- **Fahrenheit**: the default temperature steps were Celsius values compared with the raw sensor value, so on a °F system a 70 °F room showed the hottest colour. With a °F sensor the defaults are now converted (64/68/72/75/84 °F), the trend threshold is scaled, and the editor suggests and labels steps in °F when Home Assistant uses Fahrenheit. Your own steps are kept as written, in the sensor's unit. Thanks for the suggestion in the HACS review.

## 0.8.0

### New
- **Maximum columns** (`max_columns`): caps the number of tiles per row. Combined with a smaller `tile_min_width` (e.g. 320) a phone in landscape gets two columns while wide screens still show no more than two. Editor: *General → Maximum columns* (0 = as many as fit).

### Fixed
- Empty extra values and indicators (left over in the editor) are no longer written to the configuration.

## 0.7.0

### New
- **Windows and doors grouped per room**: several windows/doors of a room are shown as one icon with the count. As soon as one is open the group turns red and shows how many are open (e.g. `2/3`). A tap shows them all, like the blinds group.
- Card option `group_openings` (default `true`); editor: *Rooms → Group windows and doors per room*.

## 0.6.0

### New
- **Leak sensors**: water sensors (`binary_sensor` with device class *moisture*) of an area are detected automatically. In the humidity view they show as a drop (dry) or with “?” (state unknown). When water is detected they appear in every view as a red, pulsing drop and the whole tile flashes red.
- Room option `leaks` (list of sensors), card option `detect_leaks` (default `true`); editor: *Rooms → Detect leak sensors* and a field per room.

## 0.5.1

### New
- **Absolute humidity** in the humidity view (g/m³), calculated per room from temperature and relative humidity (Magnus formula, same as the Thermal Comfort integration) – or taken from a sensor per room (`absolute_humidity`).
- **Ventilation hint** in the humidity view: a wind icon when the room air holds clearly more water than the outside air – yellow from +2 g/m³, red from +4 g/m³ (adjustable). Hidden while a window of the room is open. Outdoor value from a sensor (e.g. Thermal Comfort), from outdoor temperature + humidity, or from a weather entity.
- Editor: new section *General → Ventilation hint*.

### Changed
- **Trend arrow** follows the recent movement: a change of at least half the threshold within the last 20 minutes decides the direction; otherwise the change within the last hour (full threshold) counts. Before, a value that had dropped and was rising again could still show a falling arrow.

## 0.4.1

First release.

- Room heatmap for temperature, humidity and CO₂ with automatic setup from areas and floors
- Heaters (valve opening), air conditioners (fan speed), fans, windows/doors and blinds (grouped per room)
- Open window warning, target temperature, trend arrow, configurable tap action on the room icon (per room)
- Extra tiles, own colour thresholds, background image
- Visual editor (English/German)

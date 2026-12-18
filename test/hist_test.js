// GästeWC like this morning (sensor reports every ~20 min), now 45.7
window.HIST = {
  "sensor.temperatur_sensor_gastewc_humidity": [[60, 49.34], [47, 43.24], [27, 40.34], [8, 45.7]],
  // steady rise over the hour, little recent movement: +3.2 in 60 min, +0.6 in 20 min -> up (long window)
  "sensor.temperatur_sensor_flur_humidity": [[60, 45.0], [40, 46.5], [20, 47.6], [5, 48.2]],
  // no real change -> no arrow
  "sensor.temperatur_abstellraum_humidity": [[60, 45.2], [30, 45.6], [10, 45.3]],
};

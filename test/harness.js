import "./stubs.js";
import "../src/climate-heatmap-card.ts";
window.LANG = new URLSearchParams(location.search).get("lang") || "de";
window.TREND = window.TREND || { "sensor.temperatur_sensor_kuche_temperature": -0.8, "sensor.temperatur_schlafzimmer_avg": 0.7, "sensor.wohnzimmer_meter_pro_co2_d99c_temperatur": 0.1 };
try { await import("./hist_test.js"); } catch (e) {}
const mock = await (await fetch("mock.json")).json();
window.render = (cfg, dark) => {
  document.body.style.background = dark ? "#111" : "#e8e8e8";
  document.body.style.setProperty("--primary-text-color", dark ? "#e1e1e1" : "#212121");
  document.body.style.setProperty("--ha-card-background", dark ? "#1c1c1c" : "#fff");
  document.body.style.setProperty("--card-background-color", dark ? "#1c1c1c" : "#fff");
  const host = document.getElementById("host"); host.innerHTML = "";
  const el = document.createElement("climate-heatmap-card");
  el.setConfig(cfg);
  el.hass = { ...mock, locale: { language: window.LANG || "de" }, language: window.LANG || "de", callWS: async (m) => (m.type === "history/history_during_period" ? Object.fromEntries((m.entity_ids || []).map((id) => [id, window.HIST?.[id] ? window.HIST[id].map(([ago, v]) => ({ s: String(v), lu: (Date.now() - ago * 60000) / 1000 })) : [{ s: String((parseFloat(mock.states[id]?.state) || 0) + (window.TREND?.[id] ?? 0)), lu: (Date.now() - 60 * 60000) / 1000 }]])) : []) };
  host.appendChild(el);
  window.card = el;
};
window.ready = true;

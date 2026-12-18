import "./stubs.js";
import "./editor-stubs.js";
import "../src/climate-heatmap-card.ts";
import "../src/editor.ts";
window.TREND = window.TREND || { "sensor.temperatur_sensor_kuche_temperature": -0.8, "sensor.temperatur_schlafzimmer_avg": 0.7, "sensor.wohnzimmer_meter_pro_co2_d99c_temperatur": 0.1 };
const mock = await (await fetch("mock.json")).json();
const hass = () => ({ ...mock, locale: { language: "de" }, language: "de", callWS: async (m) => (m.type === "history/history_during_period" ? Object.fromEntries((m.entity_ids || []).map((id) => [id, window.HIST?.[id] ? window.HIST[id].map(([ago, v]) => ({ s: String(v), lu: (Date.now() - ago * 60000) / 1000 })) : [{ s: String((parseFloat(mock.states[id]?.state) || 0) + (window.TREND?.[id] ?? 0)), lu: (Date.now() - 60 * 60000) / 1000 }]])) : []) });
window.deep = (sel, root = document) => {
  const out = [];
  const walk = (r) => { r.querySelectorAll("*").forEach((el) => { if (el.matches(sel)) out.push(el); if (el.shadowRoot) walk(el.shadowRoot); }); };
  walk(root); return out;
};
window.setTheme = (dark) => {
  const s = document.body.style;
  document.body.style.background = dark ? "#111" : "#e8e8e8";
  s.setProperty("--primary-text-color", dark ? "#e1e1e1" : "#212121");
  s.setProperty("--secondary-text-color", dark ? "#9b9b9b" : "#727272");
  s.setProperty("--primary-color", "#03a9f4");
  s.setProperty("--divider-color", dark ? "rgba(225,225,225,.15)" : "rgba(0,0,0,.14)");
  s.setProperty("--ha-card-background", dark ? "#1c1c1c" : "#fff");
  s.setProperty("--card-background-color", dark ? "#1c1c1c" : "#fff");
  document.body.style.color = dark ? "#e1e1e1" : "#212121";
};
window.cfgs = [];
window.edit = async (cfg, dark) => {
  setTheme(dark);
  const host = document.getElementById("host"); host.innerHTML = "";
  const Card = customElements.get("climate-heatmap-card");
  const ed = await Card.getConfigElement();
  ed.hass = hass();
  ed.setConfig(cfg);
  ed.addEventListener("config-changed", (e) => { window.cfgs.push(e.detail.config); ed.setConfig(e.detail.config); window.renderPreview && renderPreview(e.detail.config); });
  const wrap = document.createElement("div"); wrap.className = "panel"; wrap.appendChild(ed);
  host.appendChild(wrap);
  window.ed = ed;
  await ed.updateComplete;
};
// card picker emulation: stub config + preview
window.picker = (dark) => {
  setTheme(dark);
  const Card = customElements.get("climate-heatmap-card");
  const cfg = { type: "custom:climate-heatmap-card", ...Card.getStubConfig(hass()) };
  const host = document.getElementById("host"); host.innerHTML = "";
  const el = document.createElement("climate-heatmap-card");
  el.setConfig(cfg); el.hass = hass(); host.appendChild(el);
  window.stub = cfg;
};
window.sr = () => ed.shadowRoot;
window.forms = () => deep("ha-form", ed.shadowRoot);
window.formSet = async (i, key, val) => {
  const f = forms()[i];
  f.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...f.data, [key]: val } } }));
  await ed.updateComplete; await new Promise((r) => setTimeout(r, 50));
};
window.formByLabel = (label) => forms().findIndex((f) => JSON.stringify(f.schema).includes(label));
window.click = async (sel, idx = 0) => { deep(sel, ed.shadowRoot)[idx].click(); await ed.updateComplete; await new Promise((r) => setTimeout(r, 50)); };
window.tab = async (n) => { const b = [...sr().querySelectorAll(".tab")][n]; b.click(); await ed.updateComplete; };
window.last = () => cfgs[cfgs.length - 1];
window.CFG = await (await fetch("cfg.json")).json();
window.ready = true;

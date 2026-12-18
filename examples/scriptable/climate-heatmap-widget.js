// Climate Heatmap widget for Scriptable (iOS)
// Companion to https://github.com/Scream4Life/ha-climate-heatmap-card
//
// Shows rooms as coloured tiles – the same colour steps as the card.
// Widget parameter (long-press the widget → Edit → Parameter):
//   temp (default) · hum · co2
// Tap: reloads the data and opens your dashboard in the Home Assistant app.
//
// Setup: paste this into a new Scriptable script, adjust the CONFIG block,
// run it once in the app (it asks for a long-lived access token and stores it
// in the iOS Keychain), then add a Scriptable widget and choose this script.

// ───────── CONFIG ─────────
const HA_URLS = [
  "http://homeassistant.local:8123", // tried first (at home)
  // "https://your-remote-address", // then this one (Nabu Casa, Tailscale, …)
];
const DASHBOARD = "lovelace"; // dashboard path opened on tap, e.g. "dashboard-climate"
// Optional outdoor values in the header (medium and large widget); leave empty to hide.
const OUTDOOR = { temperature: "sensor.outdoor_temperature", humidity: "sensor.outdoor_humidity" };

// Rooms: sizes = in which widget sizes the room appears (s = small, m = medium, l = large).
// icon = SF Symbol name (https://developer.apple.com/sf-symbols/).
const ROOMS = [
  { name: "Living room", icon: "sofa.fill", sizes: "sml", temperature: "sensor.living_room_temperature", humidity: "sensor.living_room_humidity", co2: "sensor.living_room_co2" },
  { name: "Office", icon: "desktopcomputer", sizes: "sml", temperature: "sensor.office_temperature", humidity: "sensor.office_humidity" },
  { name: "Kids room", icon: "teddybear.fill", sizes: "ml", temperature: "sensor.kids_room_temperature", humidity: "sensor.kids_room_humidity" },
  { name: "Bedroom", icon: "bed.double.fill", sizes: "ml", temperature: "sensor.bedroom_temperature", humidity: "sensor.bedroom_humidity" },
  { name: "Bathroom", icon: "shower.fill", sizes: "l", temperature: "sensor.bathroom_temperature", humidity: "sensor.bathroom_humidity" },
  { name: "Kitchen", icon: "frying.pan.fill", sizes: "l", temperature: "sensor.kitchen_temperature", humidity: "sensor.kitchen_humidity" },
];

// Colour steps – identical to the card defaults. The first step whose "below"
// is larger than the value wins; the last step has no "below".
const THRESHOLDS = {
  temperature: [
    { below: 18, color: ["#0D47A1", "#42A5F5"] },
    { below: 20, color: ["#006064", "#4DD0E1"] },
    { below: 22, color: ["#1B5E20", "#66BB6A"] },
    { below: 24, color: ["#E65100", "#FFA726"] },
    { below: 29, color: ["#BF360C", "#FF7043"] },
    { color: ["#4A0E0E", "#B71C1C"] },
  ],
  humidity: [
    { below: 30, color: ["#E65100", "#FFB74D"] },
    { below: 40, color: ["#00838F", "#80DEEA"] },
    { below: 60, color: ["#01579B", "#4FC3F7"] },
    { below: 70, color: ["#0D47A1", "#5C6BC0"] },
    { color: ["#311B92", "#7B1FA2"] },
  ],
  co2: [
    { below: 800, color: ["#1B5E20", "#66BB6A"] },
    { below: 1000, color: ["#827717", "#C0CA33"] },
    { below: 1500, color: ["#E65100", "#FFA726"] },
    { below: 2000, color: ["#BF360C", "#FF7043"] },
    { color: ["#4A0E0E", "#B71C1C"] },
  ],
};
const REFRESH_MINUTES = 10;
// ───────── end of CONFIG ─────────

const TOKEN_KEY = "climate_heatmap_ha_token";
const CACHE_FILE = "climate-heatmap-cache.json";
const MODES = { temp: "temperature", hum: "humidity", co2: "co2" };
const HEADER = {
  temperature: { title: "Temperature", icon: "thermometer.medium" },
  humidity: { title: "Humidity", icon: "humidity.fill" },
  co2: { title: "CO₂", icon: "aqi.medium" },
};
const ACCENT = new Color("#7BC67E");
const UNIT = { temperature: "°", humidity: " %", co2: " ppm" };
const GREY = ["#555555", "#888888"];

const param = (args.widgetParameter || "temp").trim().toLowerCase();
const metric = MODES[param] || "temperature";

// ---------- data ----------
function allEntities() {
  const ids = [];
  for (const r of ROOMS) for (const k of ["temperature", "humidity", "co2"]) if (r[k]) ids.push(r[k]);
  for (const k of ["temperature", "humidity"]) if (OUTDOOR[k]) ids.push(OUTDOOR[k]);
  return [...new Set(ids)];
}

async function fetchStates(token) {
  // One request for all values: a template that returns {entity_id: state}.
  const ids = allEntities();
  const template = "{{ {" + ids.map((id) => `'${id}': states('${id}')`).join(", ") + "} | tojson }";
  let lastError;
  for (const base of HA_URLS) {
    try {
      const req = new Request(base.replace(/\/$/, "") + "/api/template");
      req.method = "POST";
      req.timeoutInterval = 6;
      req.headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
      req.body = JSON.stringify({ template });
      const text = await req.loadString();
      if (req.response && req.response.statusCode && req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode);
      return { states: JSON.parse(text), time: Date.now() };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error("no Home Assistant URL configured");
}

function cache() {
  const fm = FileManager.local();
  return { fm, path: fm.joinPath(fm.documentsDirectory(), CACHE_FILE) };
}

async function loadData() {
  const { fm, path } = cache();
  const token = Keychain.contains(TOKEN_KEY) ? Keychain.get(TOKEN_KEY) : null;
  if (token) {
    try {
      const data = await fetchStates(token);
      fm.writeString(path, JSON.stringify(data));
      return { ...data, stale: false };
    } catch (e) {
      console.warn("Home Assistant not reachable: " + e);
    }
  }
  if (fm.fileExists(path)) return { ...JSON.parse(fm.readString(path)), stale: true };
  return { states: {}, time: 0, stale: true, error: token ? "Home Assistant not reachable" : "Run the script once to set the token" };
}

// ---------- helpers ----------
const num = (v) => (v === undefined || v === null || v === "" ? NaN : parseFloat(v));

function colours(m, value) {
  if (isNaN(value)) return GREY;
  const steps = THRESHOLDS[m];
  const step = steps.find((s) => s.below === undefined || value < s.below) || steps[steps.length - 1];
  return step.color;
}

function fmt(m, value) {
  if (isNaN(value)) return "–";
  const digits = m === "temperature" ? 1 : 0;
  return value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits }) + UNIT[m];
}

function roomsFor(family) {
  const key = family === "small" ? "s" : family === "medium" ? "m" : "l";
  return ROOMS.filter((r) => (r.sizes || "sml").includes(key) && (metric === "temperature" || r[metric]));
}

// ---------- layout ----------
function buildWidget(data, family) {
  const w = new ListWidget();
  w.backgroundColor = Color.dynamic(new Color("#f2f2f7"), new Color("#1c1c1e"));
  w.setPadding(12, 12, 12, 12);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000);
  w.url = URLScheme.forRunningScript() + "?refresh=1";

  const rooms = roomsFor(family);
  const cols = family === "small" ? 1 : 2;
  const maxRows = family === "small" ? 2 : family === "medium" ? 2 : 5;
  const shown = rooms.slice(0, cols * maxRows);
  const rows = Math.max(1, Math.ceil(shown.length / cols));

  if (family !== "small") {
    const head = w.addStack();
    head.centerAlignContent();
    const hi = head.addImage(SFSymbol.named(HEADER[metric].icon).image);
    hi.imageSize = new Size(16, 16);
    hi.tintColor = ACCENT;
    head.addSpacer(6);
    const t = head.addText(HEADER[metric].title);
    t.font = Font.semiboldSystemFont(15);
    t.textColor = ACCENT;
    head.addSpacer();
    const out = [];
    const ot = num(data.states[OUTDOOR.temperature]);
    const oh = num(data.states[OUTDOOR.humidity]);
    if (!isNaN(ot)) out.push(fmt("temperature", ot));
    if (!isNaN(oh)) out.push(fmt("humidity", oh));
    if (out.length) {
      const o = head.addText("Outside " + out.join(" · "));
      o.font = Font.mediumSystemFont(12);
      o.textColor = Color.dynamic(new Color("#3a3a3c"), new Color("#e5e5ea"));
      o.lineLimit = 1;
      head.addSpacer(8);
    }
    if (data.time) {
      const d = head.addDate(new Date(data.time));
      d.applyTimeStyle();
      d.font = Font.systemFont(12);
      d.textColor = data.stale ? Color.orange() : Color.gray();
    }
    w.addSpacer(6);
  }

  if (data.error && !shown.some((r) => !isNaN(num(data.states[r[metric]])))) {
    const e = w.addText(data.error);
    e.font = Font.systemFont(12);
    e.textColor = Color.gray();
  }

  const size = Device.screenSize();
  const widgetW = family === "small" ? size.width * 0.36 : size.width * 0.78;
  const tileW = (widgetW - 24 - (cols - 1) * 8) / cols;
  const wide = tileW > 120;

  for (let r = 0; r < rows; r++) {
    const row = w.addStack();
    row.layoutHorizontally();
    row.spacing = 8;
    for (let c = 0; c < cols; c++) {
      const room = shown[r * cols + c];
      if (!room) {
        row.addSpacer();
        continue;
      }
      addTile(row, room, data.states, wide);
    }
    if (r < rows - 1) w.addSpacer(8);
  }
  if (rows < maxRows) w.addSpacer();
  return w;
}

function addTile(row, room, states, wide) {
  const value = num(states[room[metric]]);
  const [c1, c2] = colours(metric, value);
  const tile = row.addStack();
  tile.layoutVertically();
  tile.cornerRadius = 12;
  tile.setPadding(7, 10, 7, 10);
  const g = new LinearGradient();
  g.colors = [new Color(c1), new Color(c2)];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  tile.backgroundGradient = g;
  tile.size = new Size(0, 0); // stretch

  // other two metrics, small and grey
  const others = Object.values(MODES)
    .filter((m) => m !== metric && room[m])
    .map((m) => fmt(m, num(states[room[m]])))
    .filter((t) => t !== "–");

  const top = tile.addStack();
  top.centerAlignContent();
  if (room.icon) {
    const img = top.addImage(SFSymbol.named(room.icon).image);
    img.imageSize = new Size(14, 14);
    img.tintColor = Color.white();
    top.addSpacer(5);
  }
  const name = top.addText(room.name);
  name.font = Font.semiboldSystemFont(wide ? 14 : 12);
  name.textColor = Color.white();
  name.lineLimit = 1;
  if (wide && others[0]) {
    top.addSpacer();
    const o = top.addText(others[0]);
    o.font = Font.semiboldSystemFont(13);
    o.textColor = new Color("#E8E8E8", 0.72);
    o.lineLimit = 1;
  }

  tile.addSpacer();
  const bottom = tile.addStack();
  bottom.bottomAlignContent();
  const v = bottom.addText(fmt(metric, value));
  v.font = Font.regularRoundedSystemFont(wide ? 26 : 20);
  v.textColor = Color.white();
  v.lineLimit = 1;
  v.minimumScaleFactor = 0.7;
  const rest = wide ? others.slice(1) : others;
  if (rest.length) {
    bottom.addSpacer();
    const o = bottom.addText(rest.join(" · "));
    o.font = Font.semiboldSystemFont(wide ? 15 : 12);
    o.textColor = new Color("#E8E8E8", 0.72);
    o.lineLimit = 1;
    o.minimumScaleFactor = 0.8;
  }
}

// ---------- token ----------
async function askToken() {
  const a = new Alert();
  a.title = "Home Assistant token";
  a.message = "Profile → Security → Long-lived access tokens → Create token. It is stored in the iOS Keychain.";
  a.addSecureTextField("Token", "");
  a.addAction("Save");
  a.addCancelAction("Cancel");
  if ((await a.present()) === 0) Keychain.set(TOKEN_KEY, a.textFieldValue(0).trim());
}

// ---------- main ----------
if (config.runsInWidget) {
  Script.setWidget(buildWidget(await loadData(), config.widgetFamily));
} else if (args.queryParameters && args.queryParameters.refresh) {
  // tap on the widget: refresh, then open the dashboard in the HA app
  await loadData();
  Safari.open("homeassistant://navigate/" + DASHBOARD);
} else {
  if (!Keychain.contains(TOKEN_KEY)) await askToken();
  const m = new Alert();
  m.title = "Climate Heatmap";
  ["Preview small", "Preview medium", "Preview large", "Change token"].forEach((x) => m.addAction(x));
  m.addCancelAction("Done");
  const i = await m.present();
  if (i === 3) await askToken();
  else if (i >= 0) {
    const fam = ["small", "medium", "large"][i];
    const wd = buildWidget(await loadData(), fam);
    if (fam === "small") await wd.presentSmall();
    else if (fam === "medium") await wd.presentMedium();
    else await wd.presentLarge();
  }
}
Script.complete();

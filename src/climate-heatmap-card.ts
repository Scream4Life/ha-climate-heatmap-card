import { LitElement, html, css, nothing, PropertyValues, TemplateResult } from "lit";
import {
  DEFAULT_AC_LEVELS,
  DEFAULT_AC_LEVEL_MAX,
  defaultThresholds,
  MODE_RGB,
  STRINGS,
  UNAVAILABLE_COLOR,
} from "./defaults";
import { AreaInfo, discover, loadAreaRegistry, mergedAreas, needsAreaRegistry, valveFromAttributes } from "./discovery";
declare const __SPLIT__: boolean;
import type { CardConfig, FloorGroup, Indicator, Metric, Room, ThresholdStep } from "./types";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ !== "undefined" ? __VERSION__ : "dev";

const METRICS: Metric[] = ["temperature", "humidity", "co2"];
const BAD = ["unavailable", "unknown"];
const OFF = ["off", "unavailable", "unknown"];
const INACTIVE = ["off", "closed", "idle", "standby", "unavailable", "unknown", "false", "0", "", "not_home", "paused"];

/** Minimum change within the trend window that shows an arrow. */
const TREND_DELTA: Record<Metric, number> = { temperature: 0.3, humidity: 3, co2: 100 };
const num = (s: any): number => (s === undefined || s === null ? NaN : parseFloat(s.state ?? s));

class ClimateHeatmapCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _metric: { state: true },
    _areaReg: { state: true },
    _openCovers: { state: true },
    _trend: { state: true },
  };

  declare hass: any;
  declare _config: CardConfig;
  declare _metric: Metric;
  declare _areaReg?: Record<string, AreaInfo>;
  declare _openCovers: Set<string>;
  /** entity_id → recorded [time ms, value] pairs within the trend window (oldest first). */
  declare _trend?: Record<string, [number, number][]>;
  private _trendKey?: string;
  private _trendAt = 0;

  constructor() {
    super();
    this._metric = "temperature";
    this._openCovers = new Set();
  }
  private _areaRegLoading = false;
  private _cache?: {
    key: unknown[];
    value: { groups: FloorGroup[]; extras: Room[] };
  };
  private _holdTimer?: number;
  private _held = false;

  static async getConfigElement() {
    if (!customElements.get("climate-heatmap-card-editor") && typeof __SPLIT__ !== "undefined" && __SPLIT__) {
      // The editor lives in its own file next to the card and is only loaded when needed.
      await import(new URL(`./climate-heatmap-card-editor.js?v=${VERSION}`, import.meta.url).href);
    }
    return document.createElement("climate-heatmap-card-editor");
  }

  /** Start configuration for the card picker: everything is detected automatically. */
  static getStubConfig(hass?: any) {
    const lang = (hass?.locale?.language || hass?.language || "en").slice(0, 2);
    return {
      title: lang === "de" ? "Raumklima" : "Room climate",
      metric: "temperature",
      metric_switch: true,
      group_by_floor: Object.keys(hass?.floors || {}).length > 0,
      show_secondary: true,
    };
  }

  setConfig(config: CardConfig) {
    if (!config) throw new Error("Invalid configuration");
    if (config.metric && !METRICS.includes(config.metric)) {
      throw new Error(`metric must be one of ${METRICS.join(", ")}`);
    }
    this._config = { group_by_floor: true, metric_switch: true, show_secondary: true, ...config };
    this._metric = config.metric || "temperature";
    this._cache = undefined;
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  private _t(key: string): string {
    const lang = (this.hass?.locale?.language || this.hass?.language || "en").slice(0, 2);
    return (STRINGS[lang] || STRINGS.en)[key] ?? STRINGS.en[key] ?? key;
  }

  // ---------- area registry (temperature/humidity entity per area) ----------
  private _areas(): AreaInfo[] {
    if (needsAreaRegistry(this.hass) && !this._areaReg && !this._areaRegLoading) {
      this._areaRegLoading = true;
      loadAreaRegistry(this.hass).then((m) => (this._areaReg = m));
    }
    return mergedAreas(this.hass, this._areaReg);
  }

  private _data() {
    const h = this.hass;
    const key = [h.entities, h.devices, h.areas, h.floors, this._config, this._areaReg];
    if (this._cache && this._cache.key.every((k, i) => k === key[i])) {
      return this._cache.value;
    }
    const value = discover(h, this._config, this._areas(), this._t("no_floor"));
    this._cache = { key, value };
    return value;
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (!this._config) return false;
    if (changed.size > 1 || !changed.has("hass")) return true;
    const old = changed.get("hass");
    if (!old) return true;
    if (old.entities !== this.hass.entities || old.areas !== this.hass.areas || old.floors !== this.hass.floors)
      return true;
    // Only re-render when one of the watched entities changed.
    const { groups, extras } = this._data();
    const v = this._config.ventilation || {};
    for (const id of [v.outdoor_absolute_humidity, v.outdoor_temperature, v.outdoor_humidity, v.weather]) {
      if (id && old.states[id] !== this.hass.states[id]) return true;
    }
    for (const room of [...groups.flatMap((g) => g.rooms), ...extras]) {
      for (const id of this._watched(room)) {
        if (old.states[id] !== this.hass.states[id]) return true;
      }
    }
    return false;
  }

  private _watched(r: Room): string[] {
    return [
      r.temperature,
      r.humidity,
      r.co2,
      r.absoluteHumidity,
      ...r.heaters.flatMap((h) => [h.entity, h.valve]),
      ...r.climates,
      ...r.fans,
      ...r.openings,
      ...r.covers,
      ...r.leaks,
      ...r.indicators.map((i) => i.entity),
      ...r.extra.map((e) => e.entity),
    ].filter(Boolean) as string[];
  }

  // ---------- helpers ----------
  private _fmt(entityId: string | undefined, digits?: number): string | undefined {
    if (!entityId) return undefined;
    const s = this.hass.states[entityId];
    if (!s || BAD.includes(s.state)) return undefined;
    const v = parseFloat(s.state);
    if (isNaN(v)) return s.state;
    const unit = s.attributes?.unit_of_measurement || "";
    const d = digits ?? (unit.includes("°") ? 1 : 0);
    const lang = this.hass?.locale?.language || "de";
    const txt = v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
    return unit ? `${txt} ${unit}` : txt;
  }

  private _steps(room: Room, metric: Metric): ThresholdStep[] {
    // Own steps are written in the sensor's unit; the defaults follow a °F sensor.
    const unit = this.hass.states[room[metric] as string]?.attributes?.unit_of_measurement;
    return room.thresholds?.[metric] || this._config.thresholds?.[metric] || defaultThresholds(metric, unit === "°F");
  }

  private _background(room: Room, metric: Metric): string {
    const v = num(this.hass.states[room[metric] as string]);
    let col: string[] = UNAVAILABLE_COLOR;
    if (!isNaN(v)) {
      const steps = this._steps(room, metric);
      const step = steps.find((s) => s.below === undefined || v < s.below) || steps[steps.length - 1];
      col = Array.isArray(step.color) ? step.color : [step.color, step.color];
      if (col.length === 1) col = [col[0], col[0]];
    }
    return `linear-gradient(145deg, ${col[0]}, ${col[1]})`;
  }

  private _fire(type: string, detail: any) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  private _moreInfo(entityId?: string) {
    if (entityId) this._fire("hass-more-info", { entityId });
  }

  private _down(holdEntity?: string) {
    this._held = false;
    clearTimeout(this._holdTimer);
    if (!holdEntity) return;
    this._holdTimer = window.setTimeout(() => {
      this._held = true;
      this._moreInfo(holdEntity);
    }, 500);
  }

  private _up(ev: Event, tapEntity?: string, tap?: () => void) {
    ev.stopPropagation();
    clearTimeout(this._holdTimer);
    if (this._held) {
      this._held = false;
      return;
    }
    if (tap) tap();
    else this._moreInfo(tapEntity);
  }

  // ---------- indicators ----------
  private _box(
    opts: {
      entity: string;
      hold?: string;
      icon: TemplateResult;
      background: string;
      glow?: string;
      label?: string;
      title: string;
      tap?: () => void;
      cls?: string;
    }
  ) {
    return html`<div
      class="ind ${opts.cls || ""}"
      title=${opts.title}
      style="background:${opts.background};box-shadow:${opts.glow || "none"}"
      @pointerdown=${(e: Event) => {
        e.stopPropagation();
        this._down(opts.hold);
      }}
      @pointerup=${(e: Event) => this._up(e, opts.entity, opts.tap)}
      @pointerleave=${() => clearTimeout(this._holdTimer)}
      @click=${(e: Event) => e.stopPropagation()}
    >
      ${opts.icon}${opts.label ? html`<span class="lbl">${opts.label}</span>` : nothing}
    </div>`;
  }

  private _icon(icon: string, color: string, stateObj?: any) {
    return stateObj && !icon
      ? html`<ha-state-icon .hass=${this.hass} .stateObj=${stateObj} style="color:${color}"></ha-state-icon>`
      : html`<ha-icon .icon=${icon} style="color:${color}"></ha-icon>`;
  }

  private _heater(entity: string, valve?: string) {
    const c = this.hass.states[entity];
    const name = c?.attributes?.friendly_name || entity;
    const { heating, pct: p } = this._heatState(entity, valve);
    const hasValve = !isNaN(p);
    const pct = hasValve ? Math.max(0, Math.min(100, p)) : heating ? 100 : 0;
    const active = hasValve ? pct > 0 : heating;
    const bg =
      active && pct > 0
        ? `linear-gradient(to top, rgba(255,82,82,0.9) ${pct}%, rgba(255,255,255,0.12) ${pct}%)`
        : "rgba(255,255,255,0.12)";
    const glow = heating ? "0 0 7px 2px rgba(255,82,82,0.85)" : undefined;
    const title = hasValve ? `${name}: ${Math.round(pct)} %` : name;
    return this._box({
      entity,
      hold: valve,
      icon: this._icon("mdi:radiator", active || heating ? "#ffffff" : "rgba(255,255,255,0.40)"),
      background: bg,
      glow,
      title,
    });
  }

  private _ac(entity: string) {
    const e = this.hass.states[entity];
    const name = e?.attributes?.friendly_name || entity;
    if (!e || OFF.includes(e.state)) {
      return this._box({
        entity,
        icon: this._icon("mdi:air-conditioner", "rgba(255,255,255,0.40)"),
        background: "rgba(255,255,255,0.12)",
        title: name,
      });
    }
    const levels = { ...DEFAULT_AC_LEVELS, ...(this._config.ac_levels || {}) };
    const max = this._config.ac_level_max || DEFAULT_AC_LEVEL_MAX;
    const rgb = MODE_RGB[e.state] || MODE_RGB.heat_cool;
    const fm = String(e.attributes?.fan_mode ?? "").toLowerCase();
    const auto = fm === "auto";
    const n = auto ? max : levels[fm] ?? 0;
    const p = ((n / max) * 100).toFixed(2);
    const a = auto ? 0.35 : 0.9;
    const bg =
      `repeating-linear-gradient(to top, transparent 0 4px, rgba(0,0,0,0.30) 4px 5px), ` +
      `linear-gradient(to top, rgba(${rgb},${a}) ${p}%, rgba(255,255,255,0.12) ${p}%)`;
    return this._box({
      entity,
      icon: this._icon("mdi:air-conditioner", "#ffffff"),
      background: bg,
      glow: `0 0 7px 2px rgba(${rgb},0.85)`,
      label: auto ? "A" : undefined,
      title: `${name}: ${e.state}${fm ? ` · ${fm}` : ""}`,
    });
  }

  private _fan(entity: string) {
    const s = this.hass.states[entity];
    const on = s?.state === "on";
    // Switches/plugs used as fans get a fan icon instead of the generic toggle icon.
    const icon = s?.attributes?.icon || (entity.startsWith("fan.") ? "" : "mdi:fan");
    return this._box({
      entity,
      icon: this._icon(icon, on ? "#4DD0E1" : "rgba(255,255,255,0.40)", s),
      background: on ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)",
      glow: on ? "0 0 7px 2px rgba(77,208,225,0.85)" : undefined,
      title: s?.attributes?.friendly_name || entity,
    });
  }

  /** Water leak sensor: always shown when wet (red, pulsing), otherwise only in the humidity view. */
  private _leak(entity: string, metric: Metric) {
    const s = this.hass.states[entity];
    const st = s?.state ?? "unavailable";
    const name = s?.attributes?.friendly_name || entity;
    if (st === "on") {
      return this._box({
        entity,
        icon: this._icon("mdi:water-alert", "#ffffff"),
        background: "#E53935",
        glow: "0 0 8px 2px rgba(229,57,53,0.9)",
        title: `${name}: ${this._t("leak")}`,
        cls: "pulse",
      });
    }
    if (metric !== "humidity") return nothing;
    const unknown = st !== "off";
    return this._box({
      entity,
      icon: this._icon(unknown ? "mdi:water-off-outline" : "mdi:water-outline", "rgba(255,255,255,0.45)"),
      background: "rgba(255,255,255,0.12)",
      label: unknown ? "?" : undefined,
      title: `${name}: ${unknown ? this._t("leak_unknown") : this._t("leak_dry")}`,
    });
  }

  /** All windows/doors of a room as one icon (red if any is open); a tap shows the single ones. */
  private _openings(room: Room) {
    const list = room.openings;
    if (list.length <= 1 || this._config.group_openings === false) return list.map((o) => this._opening(o));
    const key = "o:" + room.id;
    const expanded = this._openCovers.has(key);
    const openCount = list.filter((o) => this.hass.states[o]?.state === "on").length;
    const doors = list.every((o) => this.hass.states[o]?.attributes?.device_class === "door");
    const icon = expanded
      ? "mdi:chevron-left"
      : doors
      ? openCount ? "mdi:door-open" : "mdi:door-closed"
      : openCount ? "mdi:window-open-variant" : "mdi:window-closed-variant";
    const toggle = () => {
      const s = new Set(this._openCovers);
      s.has(key) ? s.delete(key) : s.add(key);
      this._openCovers = s;
    };
    const names = list.map((o) => {
      const st = this.hass.states[o];
      return `${st?.attributes?.friendly_name || o}: ${st?.state === "on" ? this._t("open") : this._t("closed")}`;
    });
    const group = this._box({
      entity: list[0],
      icon: this._icon(icon, openCount || expanded ? "#ffffff" : "rgba(255,255,255,0.40)"),
      background: expanded ? "rgba(255,255,255,0.22)" : openCount ? "#E53935" : "rgba(255,255,255,0.12)",
      glow: openCount && !expanded ? "0 0 8px 2px rgba(229,57,53,0.9)" : undefined,
      label: expanded ? undefined : openCount ? `${openCount}/${list.length}` : String(list.length),
      title: names.join("\n"),
      tap: toggle,
      cls: expanded ? "grp open" : "grp",
    });
    return expanded ? [group, ...list.map((o) => this._opening(o))] : [group];
  }

  private _opening(entity: string) {
    const s = this.hass.states[entity];
    const open = s?.state === "on";
    const cls = s?.attributes?.device_class;
    const icons: Record<string, [string, string]> = {
      door: ["mdi:door-open", "mdi:door-closed"],
      garage_door: ["mdi:garage-open-variant", "mdi:garage-variant"],
    };
    const [iOpen, iClosed] = icons[cls] || ["mdi:window-open-variant", "mdi:window-closed-variant"];
    return this._box({
      entity,
      icon: this._icon(open ? iOpen : iClosed, open ? "#ffffff" : "rgba(255,255,255,0.40)"),
      background: open ? "#E53935" : "rgba(255,255,255,0.12)",
      glow: open ? "0 0 8px 2px rgba(229,57,53,0.9)" : undefined,
      title: s?.attributes?.friendly_name || entity,
    });
  }

  /** Share of the window covered by a blind: 0 = fully open, 100 = closed. */
  private _covered(entity: string): number {
    const s = this.hass.states[entity];
    const st = s?.state ?? "unavailable";
    const pos = Number(s?.attributes?.current_position);
    if (s?.attributes?.current_position !== undefined && !isNaN(pos)) return 100 - Math.max(0, Math.min(100, pos));
    return st === "closed" ? 100 : st === "open" ? 0 : 50;
  }

  private _coverBg(covered: number): string {
    return covered > 0
      ? `repeating-linear-gradient(to bottom, transparent 0 3px, rgba(0,0,0,0.25) 3px 4px) 0 0/100% ${covered}% no-repeat, ` +
          `linear-gradient(to bottom, rgba(255,255,255,0.30) ${covered}%, rgba(255,255,255,0.12) ${covered}%)`
      : "rgba(255,255,255,0.12)";
  }

  private _coverIcon(covered: number, garage = false): string {
    if (garage) return covered < 100 ? "mdi:garage-open-variant" : "mdi:garage-variant";
    return covered >= 100 ? "mdi:window-shutter" : covered <= 0 ? "mdi:window-shutter-open" : "mdi:window-shutter-alert";
  }

  private _cover(entity: string) {
    const s = this.hass.states[entity];
    const name = s?.attributes?.friendly_name || entity;
    const st = s?.state ?? "unavailable";
    const covered = this._covered(entity);
    const moving = st === "opening" || st === "closing";
    const dc = s?.attributes?.device_class;
    return this._box({
      entity,
      icon: this._icon(this._coverIcon(covered, dc === "garage" || dc === "gate"), moving || covered < 100 ? "#ffffff" : "rgba(255,255,255,0.75)"),
      background: this._coverBg(covered),
      glow: moving ? "0 0 7px 2px rgba(255,213,79,0.85)" : undefined,
      title: s?.attributes?.current_position !== undefined ? `${name}: ${Math.round(100 - covered)} %` : `${name}: ${st}`,
    });
  }

  /** All blinds of a room as one icon (average); a tap shows the single blinds for control. */
  private _covers(room: Room) {
    const list = room.covers;
    if (list.length <= 1 || this._config.group_covers === false) return list.map((c) => this._cover(c));
    const open = this._openCovers.has("c:" + room.id);
    const avg = list.reduce((a, c) => a + this._covered(c), 0) / list.length;
    const moving = list.some((c) => ["opening", "closing"].includes(this.hass.states[c]?.state));
    const toggle = () => {
      const s = new Set(this._openCovers);
      s.has("c:" + room.id) ? s.delete("c:" + room.id) : s.add("c:" + room.id);
      this._openCovers = s;
    };
    const group = this._box({
      entity: list[0],
      icon: this._icon(open ? "mdi:chevron-left" : this._coverIcon(avg), avg < 100 || moving || open ? "#ffffff" : "rgba(255,255,255,0.75)"),
      background: open ? "rgba(255,255,255,0.22)" : this._coverBg(avg),
      glow: moving ? "0 0 7px 2px rgba(255,213,79,0.85)" : undefined,
      label: open ? undefined : String(list.length),
      title: list.map((c) => this.hass.states[c]?.attributes?.friendly_name || c).join("\n"),
      tap: toggle,
      cls: open ? "grp open" : "grp",
    });
    return open ? [group, ...list.map((c) => this._cover(c))] : [group];
  }

  private _indicator(ind: Indicator) {
    const s = this.hass.states[ind.entity];
    const st = String(s?.state ?? "unavailable").toLowerCase();
    const active = ind.active_states ? ind.active_states.map((x) => x.toLowerCase()).includes(st) : !INACTIVE.includes(st);
    const color = ind.color || "#4DD0E1";
    const rgb = hexToRgb(color);
    return this._box({
      entity: ind.entity,
      icon: this._icon(ind.icon || "", active ? color : "rgba(255,255,255,0.40)", s),
      background: active ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)",
      glow: active && rgb ? `0 0 7px 2px rgba(${rgb},0.85)` : undefined,
      title: ind.name || s?.attributes?.friendly_name || ind.entity,
    });
  }

  // ---------- phase 4 helpers ----------
  /** Valve opening in % (NaN when unknown) and whether the thermostat is heating. */
  private _heatState(entity: string, valve?: string): { on: boolean; heating: boolean; pct: number } {
    const c = this.hass.states[entity];
    const on = !!c && !OFF.includes(c.state);
    const action = c?.attributes?.hvac_action;
    const heating = on && (action === "heating" || action === "preheating" || (action == null && c.state === "heat"));
    let pct = NaN;
    if (on) {
      pct = valve ? num(this.hass.states[valve]) : NaN;
      if (isNaN(pct)) pct = valveFromAttributes(c) ?? NaN;
    }
    return { on, heating, pct };
  }

  /** A window/door is open while the room is heated or cooled. */
  private _windowWarning(room: Room): boolean {
    if (!room.openings.some((o) => this.hass.states[o]?.state === "on")) return false;
    const heating = room.heaters.some((h) => {
      const s = this._heatState(h.entity, h.valve);
      return isNaN(s.pct) ? s.heating : s.pct > 0;
    });
    const cooling = room.climates.some((c) => {
      const s = this.hass.states[c];
      return !!s && !OFF.includes(s.state);
    });
    return heating || cooling;
  }

  /** Target temperature(s) of the running thermostats and air conditioners. */
  private _targetLabel(room: Room) {
    if (this._config.show_target === false) return nothing;
    const vals: number[] = [];
    for (const id of [...room.heaters.map((h) => h.entity), ...room.climates]) {
      const s = this.hass.states[id];
      if (!s || OFF.includes(s.state)) continue;
      const t = Number(s.attributes?.temperature);
      // A setpoint at the thermostat's minimum (frost protection, e.g. 5 °C) means "off" in practice.
      const min = Number(s.attributes?.min_temp ?? 5);
      if (s.attributes?.temperature != null && !isNaN(t) && t > min + 0.5) vals.push(t);
    }
    if (!vals.length) return nothing;
    const lang = this.hass?.locale?.language || "de";
    const f = (v: number) => v.toLocaleString(lang, { maximumFractionDigits: 1 });
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const txt = lo === hi ? f(lo) : `${f(lo)}–${f(hi)}`;
    return html`<span class="tgt" title=${this._t("target")}>→ ${txt}°</span>`;
  }

  /**
   * Trend direction: the recent movement wins. If the value moved by at least half the
   * threshold within the last 20 minutes, that direction is shown; otherwise the change
   * over the whole trend window (default 60 min) must reach the full threshold.
   */
  private _trendIcon(entity: string | undefined, metric: Metric) {
    if (this._config.show_trend === false || !entity || !this._trend) return nothing;
    const rows = this._trend[entity];
    const now = num(this.hass.states[entity]);
    if (!rows?.length || isNaN(now)) return nothing;
    const at = (t: number) => {
      let v = rows[0][1];
      for (const [ts, x] of rows) {
        if (ts > t) break;
        v = x;
      }
      return v;
    };
    const isF = this.hass.states[entity]?.attributes?.unit_of_measurement === "°F";
    const limit = TREND_DELTA[metric] * (metric === "temperature" && isF ? 1.8 : 1);
    const mins = this._config.trend_minutes || 60;
    const shortMins = Math.min(20, mins);
    let d = now - at(Date.now() - shortMins * 60000);
    let span = shortMins;
    if (Math.abs(d) < limit / 2) {
      d = now - rows[0][1];
      span = mins;
      if (Math.abs(d) < limit) return nothing;
    }
    const lang = this.hass?.locale?.language || "de";
    const unit = this.hass.states[entity]?.attributes?.unit_of_measurement || "";
    const delta = `${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString(lang, { maximumFractionDigits: metric === "co2" ? 0 : 1 })} ${unit}`;
    return html`<ha-icon
      class="trend"
      .icon=${d > 0 ? "mdi:arrow-top-right" : "mdi:arrow-bottom-right"}
      title=${`${delta} / ${span} min`}
    ></ha-icon>`;
  }

  /** Loads the recorded values of the trend window (refreshed every 5 minutes). */
  private _loadTrend(entities: string[]) {
    if (this._config.show_trend === false || !this.hass?.callWS || !entities.length) return;
    const key = entities.join(",");
    if (key === this._trendKey && Date.now() - this._trendAt < 300000) return;
    this._trendKey = key;
    this._trendAt = Date.now();
    const mins = this._config.trend_minutes || 60;
    this.hass
      .callWS({
        type: "history/history_during_period",
        start_time: new Date(Date.now() - mins * 60000).toISOString(),
        entity_ids: entities,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
      .then((res: Record<string, { s: string; lu?: number; lc?: number }[]>) => {
        const out: Record<string, [number, number][]> = {};
        for (const [id, rows] of Object.entries(res || {})) {
          const list: [number, number][] = [];
          for (const r of rows || []) {
            const v = parseFloat(r.s);
            const t = (r.lu ?? r.lc ?? 0) * 1000;
            if (!isNaN(v)) list.push([t, v]);
          }
          if (list.length) out[id] = list;
        }
        this._trend = out;
      })
      .catch(() => {
        /* no recorder access: no trend */
      });
  }

  // ---------- absolute humidity / ventilation ----------
  private _num(v: number, d: number): string {
    const lang = this.hass?.locale?.language || "de";
    return v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /** Temperature in °C (converts °F). */
  private _celsius(id?: string): number {
    const s = id ? this.hass.states[id] : undefined;
    const v = num(s);
    return s?.attributes?.unit_of_measurement === "°F" ? ((v - 32) * 5) / 9 : v;
  }

  /** Absolute humidity in g/m³ from temperature (°C) and relative humidity (%) – Magnus formula. */
  private _ah(t: number, rh: number): number {
    if (isNaN(t) || isNaN(rh)) return NaN;
    return (6.112 * Math.exp((17.67 * t) / (t + 243.5)) * rh * 2.1674) / (273.15 + t);
  }

  private _roomAH(room: Room): number {
    if (room.absoluteHumidity) return num(this.hass.states[room.absoluteHumidity]);
    return this._ah(this._celsius(room.temperature), num(this.hass.states[room.humidity as string]));
  }

  private _outdoorAH(): number {
    const v = this._config.ventilation || {};
    if (v.outdoor_absolute_humidity) return num(this.hass.states[v.outdoor_absolute_humidity]);
    if (v.outdoor_temperature && v.outdoor_humidity)
      return this._ah(this._celsius(v.outdoor_temperature), num(this.hass.states[v.outdoor_humidity]));
    const wid = v.weather || Object.keys(this.hass.states).find((id) => id.startsWith("weather."));
    const w = wid ? this.hass.states[wid] : undefined;
    if (!w) return NaN;
    let t = Number(w.attributes?.temperature);
    if (w.attributes?.temperature_unit === "°F") t = ((t - 32) * 5) / 9;
    return this._ah(t, Number(w.attributes?.humidity));
  }

  /** "Ventilate" hint: much more water in the room air than outside (only in the humidity view). */
  private _ventilation(room: Room, metric: Metric) {
    if (metric !== "humidity" || this._config.ventilation_hint === false || !room.humidity) return nothing;
    const v = this._config.ventilation || {};
    if (room.humidity === v.outdoor_humidity) return nothing;
    if (room.openings.some((o) => this.hass.states[o]?.state === "on")) return nothing;
    const inside = this._roomAH(room);
    const outside = this._outdoorAH();
    const d = inside - outside;
    if (isNaN(d) || d <= (v.warn ?? 2)) return nothing;
    const red = d > (v.alert ?? 4);
    const rgb = red ? "229,57,53" : "255,179,0";
    return this._box({
      entity: room.humidity,
      icon: this._icon("mdi:weather-windy", "#ffffff"),
      background: `rgb(${rgb})`,
      glow: `0 0 8px 2px rgba(${rgb},0.9)`,
      title: `${this._t("ventilate")}: ${this._t("inside")} ${this._num(inside, 1)} g/m³ · ${this._t("outside")} ${this._num(outside, 1)} g/m³ (+${this._num(d, 1)})`,
    });
  }

  private _iconTap(room: Room, entity?: string) {
    const action = room.iconTapAction ?? this._config.icon_tap_action;
    if (!action) {
      this._moreInfo(entity);
      return;
    }
    this._fire("hass-action", { config: { entity, tap_action: action }, action: "tap" });
  }

  // ---------- rendering ----------
  private _secondary(room: Room, metric: Metric): TemplateResult | typeof nothing {
    const parts: string[] = [];
    if (metric === "humidity" && this._config.show_absolute_humidity !== false) {
      const ah = this._roomAH(room);
      if (!isNaN(ah)) parts.push(`${this._num(ah, 1)} g/m³`);
    }
    if (this._config.show_secondary !== false) {
      for (const m of METRICS) {
        if (m === metric) continue;
        const v = this._fmt(room[m]);
        if (v) parts.push(v);
      }
    }
    for (const x of room.extra) {
      const v = this._fmt(x.entity);
      if (v) parts.push(x.name ? `${v} ${x.name}` : v);
    }
    if (!parts.length) return nothing;
    return html`<span class="sec">${parts.join(" · ")}</span>`;
  }

  private _tile(room: Room, metric: Metric) {
    const entity = room[metric];
    const value = this._fmt(entity) ?? "–";
    const leak = room.leaks.some((l) => this.hass.states[l]?.state === "on");
    const warn = leak || (this._config.window_warning !== false && this._windowWarning(room));
    return html`<div
      class="tile ${warn ? "warn" : ""}"
      style="background:${this._background(room, metric)}"
      title=${leak ? this._t("leak") : warn ? this._t("window_warning") : ""}
      @click=${() => this._moreInfo(entity || room.temperature)}
    >
      <ha-icon
        class="ricon"
        .icon=${leak ? "mdi:water-alert" : warn ? "mdi:window-open-variant" : room.icon || "mdi:home-thermometer-outline"}
        @click=${(e: Event) => {
          e.stopPropagation();
          this._iconTap(room, entity || room.temperature);
        }}
      ></ha-icon>
      <div class="txt">
        <div class="name">${room.name}</div>
        <div class="val"><span class="main">${value}${this._trendIcon(entity, metric)}</span>${metric === "temperature" ? this._targetLabel(room) : nothing}${this._secondary(room, metric)}</div>
      </div>
      <div class="inds">
        ${this._ventilation(room, metric)} ${room.heaters.map((h) => this._heater(h.entity, h.valve))}
        ${room.climates.map((c) => this._ac(c))} ${room.fans.map((f) => this._fan(f))}
        ${room.indicators.map((i) => this._indicator(i))} ${this._openings(room)}
        ${this._covers(room)} ${room.leaks.map((l) => this._leak(l, metric))}
      </div>
    </div>`;
  }

  private _visible(rooms: Room[], metric: Metric) {
    rooms = rooms.filter((r) => !r.metrics || r.metrics.includes(metric));
    if (metric === "temperature" || this._config.hide_rooms_without_metric === false) return rooms;
    return rooms.filter((r) => !!r[metric]);
  }

  private _background_style(): string {
    const bg = this._config.background;
    if (!bg) return "";
    const cfg = typeof bg === "string" ? { image: bg } : bg;
    if (!cfg.image) return "";
    const dim = cfg.dim ?? 0.35;
    return [
      `--chm-bg-image:url("${cfg.image}")`,
      `--chm-bg-dim:${dim}`,
      `--chm-bg-blur:${cfg.blur ?? 0}px`,
      `--chm-bg-size:${cfg.size || "cover"}`,
      `--chm-bg-position:${cfg.position || "center"}`,
    ].join(";");
  }

  protected render() {
    if (!this._config || !this.hass) return nothing;
    const { groups, extras } = this._data();
    const metric = this._metric;
    const minW = this._config.tile_min_width || 360;
    const hasBg = !!this._background_style();
    const available = METRICS.filter((m) =>
      [...groups.flatMap((g) => g.rooms), ...extras].some((r) => !!r[m] && (!r.metrics || r.metrics.includes(m)))
    );
    const visibleGroups = groups
      .map((g) => ({ ...g, rooms: this._visible(g.rooms, metric) }))
      .filter((g) => g.rooms.length);
    const visibleExtras = this._visible(extras, metric);
    this._loadTrend(
      [...visibleGroups.flatMap((g) => g.rooms), ...visibleExtras].map((r) => r[metric]).filter(Boolean) as string[]
    );
    const showHeadings = this._config.group_by_floor !== false;

    const maxCols = Math.max(0, Math.floor(this._config.max_columns || 0));
    // With a column limit the tile minimum grows so that no more than max_columns fit in a row.
    const colStyle = maxCols ? `;--chm-maxw:calc((100% - ${(maxCols - 1) * 8}px) / ${maxCols})` : "";
    return html`<ha-card class=${hasBg ? "has-bg" : ""} style="${this._background_style()};--chm-min:${minW}px${colStyle}">
      ${hasBg ? html`<div class="bg"></div>` : nothing}
      <div class="content">
        ${this._config.title || (this._config.metric_switch && available.length > 1)
          ? html`<div class="head">
              ${this._config.title ? html`<div class="title">${this._config.title}</div>` : html`<span></span>`}
              ${this._config.metric_switch && available.length > 1
                ? html`<div class="switch">
                    ${available.map(
                      (m) => html`<button
                        class=${m === metric ? "on" : ""}
                        @click=${() => (this._metric = m)}
                      >
                        ${this._t(m)}
                      </button>`
                    )}
                  </div>`
                : nothing}
            </div>`
          : nothing}
        ${!visibleGroups.length && !visibleExtras.length
          ? html`<div class="empty">${this._t("no_rooms")}</div>`
          : nothing}
        ${visibleGroups.map(
          (g) => html`${showHeadings && g.name
              ? html`<div class="floor">${g.icon ? html`<ha-icon .icon=${g.icon}></ha-icon>` : nothing}${g.name}</div>`
              : nothing}
            <div class="grid">${g.rooms.map((r) => this._tile(r, metric))}</div>`
        )}
        ${visibleExtras.length
          ? html`<div class="floor">${this._config.extras_title || this._t("other")}</div>
              <div class="grid">${visibleExtras.map((r) => this._tile(r, metric))}</div>`
          : nothing}
      </div>
    </ha-card>`;
  }

  static styles = css`
    ha-card {
      position: relative;
      overflow: hidden;
      padding: 12px;
    }
    .bg {
      position: absolute;
      inset: calc(var(--chm-bg-blur, 0px) * -2);
      background-image: var(--chm-bg-image);
      background-size: var(--chm-bg-size, cover);
      background-position: var(--chm-bg-position, center);
      filter: blur(var(--chm-bg-blur, 0px));
      z-index: 0;
    }
    .bg::after {
      content: "";
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, var(--chm-bg-dim, 0.35));
    }
    .content {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .title {
      font-size: 20px;
      font-weight: 500;
      color: var(--primary-text-color);
    }
    .has-bg .title,
    .has-bg .floor {
      color: #fff;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
    }
    .switch {
      display: inline-flex;
      background: rgba(127, 127, 127, 0.18);
      border-radius: 10px;
      padding: 3px;
      gap: 2px;
    }
    .switch button {
      border: none;
      background: transparent;
      color: var(--primary-text-color);
      font: inherit;
      font-size: 13px;
      padding: 5px 12px;
      border-radius: 8px;
      cursor: pointer;
      opacity: 0.75;
    }
    .has-bg .switch button {
      color: #fff;
    }
    .switch button.on {
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
      opacity: 1;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    }
    .floor {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 16px;
      font-weight: 500;
      margin: 6px 2px 0;
      color: var(--primary-text-color);
    }
    .floor ha-icon {
      --mdc-icon-size: 20px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(max(var(--chm-min, 300px), var(--chm-maxw, 0px)), 100%), 1fr));
      gap: 8px;
    }
    .tile {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0.65rem 1rem;
      border-radius: 14px;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.18);
      cursor: pointer;
      min-height: 52px;
      color: #fff;
      transition: background 0.6s ease;
      container-type: inline-size;
    }
    .ricon {
      --mdc-icon-size: 28px;
      color: rgba(255, 255, 255, 0.55);
      flex: 0 0 32px;
      display: flex;
      justify-content: center;
      border-radius: 50%;
      padding: 2px 0;
    }
    .ricon:hover {
      color: rgba(255, 255, 255, 0.9);
    }
    .tile.warn {
      outline: 2px solid #ff5252;
      outline-offset: -2px;
      animation: chm-warn 1.6s ease-in-out infinite;
    }
    .tile.warn .ricon {
      color: #fff;
    }
    @keyframes chm-warn {
      0%,
      100% {
        box-shadow: 0 3px 12px rgba(0, 0, 0, 0.18), 0 0 0 0 rgba(255, 82, 82, 0.7);
      }
      50% {
        box-shadow: 0 3px 12px rgba(0, 0, 0, 0.18), 0 0 10px 3px rgba(255, 82, 82, 0.55);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .tile.warn {
        animation: none;
      }
    }
    .trend {
      --mdc-icon-size: 16px;
      display: inline-flex;
      vertical-align: middle;
      margin-left: 2px;
      opacity: 0.85;
    }
    .main {
      white-space: nowrap;
    }
    .tgt {
      font-size: 14px;
      font-weight: 400;
      color: rgba(255, 255, 255, 0.62);
      white-space: nowrap;
    }
    .txt {
      flex: 1 1 auto;
      /* keep room for "23,4 °C ↗" – the indicators wrap into a second row instead */
      min-width: 104px;
    }
    .name {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.75);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .val {
      font-size: 22px;
      font-weight: 500;
      line-height: 1.2;
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 6px;
      min-width: 0;
    }
    .sec {
      font-size: 12px;
      font-weight: 400;
      opacity: 0.75;
      flex: 1 1 0;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @container (max-width: 440px) {
      .sec {
        flex-basis: 100%;
      }
    }
    .inds {
      min-width: 0;
      display: flex;
      gap: 6px;
      flex: 0 1 auto;
      flex-wrap: wrap;
      justify-content: flex-end;
      max-width: 60%;
    }
    .ind {
      position: relative;
      width: 30px;
      height: 30px;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      cursor: pointer;
      transition: background 0.4s ease, box-shadow 0.4s ease;
      --mdc-icon-size: 18px;
      user-select: none;
      -webkit-user-select: none;
    }
    .ind ha-icon,
    .ind ha-state-icon {
      --mdc-icon-size: 18px;
      display: flex;
    }
    .ind.grp.open {
      outline: 1px solid rgba(255, 255, 255, 0.6);
    }
    .ind.pulse {
      animation: chm-pulse 1.2s ease-in-out infinite;
    }
    @keyframes chm-pulse {
      50% {
        transform: scale(1.12);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .ind.pulse {
        animation: none;
      }
    }
    .lbl {
      position: absolute;
      top: 1px;
      right: 3px;
      font-size: 9px;
      font-weight: 700;
      line-height: 1;
      color: #fff;
    }
    .empty {
      padding: 16px;
      color: var(--secondary-text-color);
    }
  `;
}

function hexToRgb(hex: string): string | undefined {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return undefined;
  return `${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)}`;
}

// Shared with the separately loaded editor file (split build).
(window as any).__chmLit = { LitElement, html, css, nothing };

if (!customElements.get("climate-heatmap-card")) {
  customElements.define("climate-heatmap-card", ClimateHeatmapCard);
}

(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: "climate-heatmap-card",
  name: "Climate Heatmap Card",
  description: "Raum-Heatmap für Temperatur, Feuchte und CO₂ mit Heizung, Klima, Lüftern und Fenstern",
  preview: true,
  documentationURL: "https://github.com/Scream4Life/ha-climate-heatmap-card",
});

console.info(
  `%c CLIMATE-HEATMAP-CARD %c ${VERSION} `,
  "color:#fff;background:#E65100;font-weight:700",
  "color:#E65100;background:#fff;font-weight:700"
);

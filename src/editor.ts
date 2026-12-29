import { LitElement, html, css, nothing, TemplateResult } from "lit";
import { defaultThresholds } from "./defaults";
import {
  AreaInfo,
  buildIndex,
  discoverRoom,
  loadAreaRegistry,
  mergedAreas,
  needsAreaRegistry,
} from "./discovery";
import { EDITOR_STRINGS } from "./editor-strings";
import type {
  BackgroundConfig,
  CardConfig,
  VentilationConfig,
  ExtraRoomConfig,
  ExtraValueConfig,
  HeaterConfig,
  IndicatorConfig,
  Metric,
  Room,
  RoomConfig,
  ThresholdStep,
} from "./types";

const METRICS: Metric[] = ["temperature", "humidity", "co2"];
const OPENING_CLASSES = ["window", "door", "opening", "garage_door"];
const METRIC_DC: Record<Metric, string> = {
  temperature: "temperature",
  humidity: "humidity",
  co2: "carbon_dioxide",
};
const STEP_DELTA: Record<Metric, number> = { temperature: 2, humidity: 10, co2: 200 };
const LIST_KEYS = ["heaters", "climates", "fans", "openings", "covers", "leaks"] as const;

type Tab = "general" | "rooms" | "thresholds" | "other";

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === "" || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v as object).length);

const heaterId = (h: string | HeaterConfig) => (typeof h === "string" ? h : h.entity);
const normColor = (c: ThresholdStep["color"]): [string, string] => {
  const a = Array.isArray(c) ? c : [c, c];
  return [a[0] ?? "#888888", a[1] ?? a[0] ?? "#888888"];
};
const toHex = (c: string): string => {
  const s = (c || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
  return "#888888";
};

/** Make sure the HA form elements are registered (they are lazy loaded by the frontend). */
let _loading: Promise<void> | undefined;
async function loadHaComponents(): Promise<void> {
  if (customElements.get("ha-form") && customElements.get("ha-switch")) return;
  if (!_loading) {
    _loading = (async () => {
      try {
        const helpers = await (window as any).loadCardHelpers?.();
        if (!helpers) return;
        // The entities card editor pulls in ha-form, the selectors and ha-switch.
        const card = await helpers.createCardElement({ type: "entities", entities: [] });
        await card?.constructor?.getConfigElement?.();
        await customElements.whenDefined("ha-form");
      } catch (_e) {
        /* fall back to plain inputs where possible */
      }
    })();
  }
  return _loading;
}

class ClimateHeatmapCardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _tab: { state: true },
    _open: { state: true },
    _thMetric: { state: true },
    _areaReg: { state: true },
    _ready: { state: true },
  };

  declare hass: any;
  declare _config: CardConfig;
  declare _tab: Tab;
  declare _open: Set<string>;
  declare _thMetric: Metric;
  declare _areaReg?: Record<string, AreaInfo>;
  declare _ready: boolean;

  private _regRequested = false;
  private _idxCache?: { key: unknown; value: ReturnType<typeof buildIndex> };

  constructor() {
    super();
    this._tab = "general";
    this._open = new Set();
    this._thMetric = "temperature";
    this._ready = !!customElements.get("ha-form");
  }

  connectedCallback() {
    super.connectedCallback();
    if (!this._ready) loadHaComponents().then(() => (this._ready = true));
  }

  setConfig(config: CardConfig) {
    this._config = clone(config);
  }

  // ------------------------------------------------------------------ helpers
  private _t(key: string, x?: string): string {
    const lang = (this.hass?.locale?.language || this.hass?.language || "en").slice(0, 2);
    const s = (EDITOR_STRINGS[lang] || EDITOR_STRINGS.en)[key] ?? EDITOR_STRINGS.en[key] ?? key;
    return x !== undefined ? s.replace("{x}", x) : s;
  }

  private _commit(config: CardConfig) {
    // Drop empty top-level keys so the YAML stays tidy.
    for (const k of Object.keys(config) as (keyof CardConfig)[]) {
      const v = config[k] as unknown;
      if (k !== "type" && (isEmpty(v) || (Array.isArray(v) && !v.length && k !== "extras"))) delete config[k];
    }
    if (Array.isArray(config.extras) && !config.extras.length) delete config.extras;
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  private _toggleOpen(key: string) {
    const s = new Set(this._open);
    s.has(key) ? s.delete(key) : s.add(key);
    this._open = s;
  }

  private _name(id?: string): string {
    if (!id) return "";
    return this.hass?.states?.[id]?.attributes?.friendly_name || id;
  }

  private _fmtState(id?: string): string | undefined {
    const s = id && this.hass?.states?.[id];
    if (!s || ["unavailable", "unknown"].includes(s.state)) return undefined;
    const v = parseFloat(s.state);
    if (isNaN(v)) return s.state;
    const unit = s.attributes?.unit_of_measurement || "";
    const d = unit.includes("°") ? 1 : 0;
    const lang = this.hass?.locale?.language || "de";
    return `${v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d })}${unit ? " " + unit : ""}`;
  }

  private _areas(): AreaInfo[] {
    if (needsAreaRegistry(this.hass) && !this._areaReg && !this._regRequested) {
      this._regRequested = true;
      loadAreaRegistry(this.hass).then((m) => (this._areaReg = m));
    }
    return mergedAreas(this.hass, this._areaReg);
  }

  private _index() {
    const key = this.hass.entities;
    if (!this._idxCache || this._idxCache.key !== key || this._idxCache.value === undefined) {
      this._idxCache = { key, value: buildIndex(this.hass) };
    }
    return this._idxCache.value;
  }

  private _form(
    data: Record<string, unknown>,
    schema: any[],
    onChange: (v: Record<string, any>) => void,
    helpers: Record<string, string> = {}
  ): TemplateResult {
    return html`<ha-form
      .hass=${this.hass}
      .data=${data}
      .schema=${schema}
      .computeLabel=${(s: any) => (s.label !== undefined ? s.label : this._t(s.name))}
      .computeHelper=${(s: any) => helpers[s.name] ?? (s.helper ? this._t(s.helper) : undefined)}
      @value-changed=${(ev: CustomEvent) => {
        ev.stopPropagation();
        onChange(ev.detail.value || {});
      }}
    ></ha-form>`;
  }

  private _switch(checked: boolean, onChange: (v: boolean) => void, label?: string) {
    const handler = (ev: Event) => {
      ev.stopPropagation();
      onChange((ev.target as any).checked);
    };
    return customElements.get("ha-switch")
      ? html`<ha-switch .checked=${checked} aria-label=${label || ""} @change=${handler} @click=${(e: Event) => e.stopPropagation()}></ha-switch>`
      : html`<input type="checkbox" .checked=${checked} aria-label=${label || ""} @change=${handler} @click=${(e: Event) => e.stopPropagation()} />`;
  }

  private _iconBtn(icon: string, label: string, onClick: () => void, disabled = false) {
    return html`<button
      class="icon-btn"
      title=${label}
      aria-label=${label}
      ?disabled=${disabled}
      @click=${(e: Event) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <ha-icon .icon=${icon}></ha-icon>
    </button>`;
  }

  // ------------------------------------------------------------------ render
  protected render() {
    if (!this.hass || !this._config) return nothing;
    if (!this._ready) return html`<div class="hint">…</div>`;
    const tabs: [Tab, string][] = [
      ["general", "mdi:cog-outline"],
      ["rooms", "mdi:floor-plan"],
      ["thresholds", "mdi:palette-outline"],
      ["other", "mdi:shape-plus-outline"],
    ];
    return html`
      <div class="tabs" role="tablist">
        ${tabs.map(
          ([t, icon]) => html`<button
            role="tab"
            class=${this._tab === t ? "tab on" : "tab"}
            aria-selected=${this._tab === t}
            @click=${() => (this._tab = t)}
          >
            <ha-icon .icon=${icon}></ha-icon><span>${this._t("tab_" + t)}</span>
          </button>`
        )}
      </div>
      <div class="body">
        ${this._tab === "general"
          ? this._renderGeneral()
          : this._tab === "rooms"
          ? this._renderRooms()
          : this._tab === "thresholds"
          ? this._renderThresholds()
          : this._renderOther()}
      </div>
    `;
  }

  // ------------------------------------------------------------------ 1. general
  private _renderGeneral() {
    const c = this._config;
    const data = {
      title: c.title ?? "",
      metric: c.metric ?? "temperature",
      metric_switch: c.metric_switch ?? true,
      group_by_floor: c.group_by_floor ?? true,
      show_secondary: c.show_secondary ?? true,
      hide_rooms_without_metric: c.hide_rooms_without_metric ?? true,
      window_warning: c.window_warning ?? true,
      show_target: c.show_target ?? true,
      show_trend: c.show_trend ?? true,
      tile_min_width: c.tile_min_width ?? 360,
      max_columns: c.max_columns ?? 0,
      icon_tap_action: c.icon_tap_action,
    };
    const schema = [
      { name: "title", selector: { text: {} } },
      {
        name: "metric",
        selector: {
          select: {
            mode: "dropdown",
            options: METRICS.map((m) => ({ value: m, label: this._t(m) })),
          },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "metric_switch", selector: { boolean: {} } },
          { name: "group_by_floor", selector: { boolean: {} } },
          { name: "show_secondary", selector: { boolean: {} } },
          { name: "hide_rooms_without_metric", helper: "hide_rooms_without_metric_helper", selector: { boolean: {} } },
          { name: "window_warning", helper: "window_warning_helper", selector: { boolean: {} } },
          { name: "show_target", helper: "show_target_helper", selector: { boolean: {} } },
          { name: "show_trend", helper: "show_trend_helper", selector: { boolean: {} } },
        ],
      },
      {
        name: "tile_min_width",
        selector: { number: { min: 200, max: 600, step: 10, mode: "slider", unit_of_measurement: "px" } },
      },
      { name: "max_columns", helper: "max_columns_helper", selector: { number: { min: 0, max: 6, step: 1, mode: "box" } } },
      { name: "icon_tap_action", helper: "icon_tap_action_helper", selector: { ui_action: {} } },
    ];
    const bgRaw = c.background;
    const bg: BackgroundConfig = typeof bgRaw === "string" ? { image: bgRaw } : { ...(bgRaw || {}) };
    const bgData = {
      image: bg.image ?? "",
      dim: Math.round((bg.dim ?? 0.35) * 100),
      blur: bg.blur ?? 0,
    };
    const bgSchema = [
      { name: "image", helper: "image_helper", selector: { text: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "dim", selector: { number: { min: 0, max: 90, step: 5, mode: "slider", unit_of_measurement: "%" } } },
          { name: "blur", selector: { number: { min: 0, max: 20, step: 1, mode: "slider", unit_of_measurement: "px" } } },
        ],
      },
    ];
    return html`
      ${this._form(data, schema, (v) => {
        const n = clone(this._config);
        for (const k of Object.keys(data) as (keyof typeof data)[]) {
          if (same(v[k], data[k])) continue;
          (n as any)[k] =
            k === "title"
              ? (v[k] || "").trim() || undefined
              : k === "max_columns"
              ? Number(v[k]) > 0 ? Math.floor(Number(v[k])) : undefined
              : isEmpty(v[k]) ? undefined : v[k];
        }
        this._commit(n);
      })}
      ${this._renderVentilation()}
      <div class="section">
        <div class="section-title"><ha-icon .icon=${"mdi:image-outline"}></ha-icon>${this._t("background")}</div>
        ${this._form(bgData, bgSchema, (v) => {
          const n = clone(this._config);
          const image = (v.image || "").trim();
          if (!image) {
            delete n.background;
          } else {
            const nb: BackgroundConfig = { ...bg, image };
            if (!same(v.dim, bgData.dim) || bg.dim !== undefined) nb.dim = Math.round(Number(v.dim ?? 35)) / 100;
            if (!same(v.blur, bgData.blur) || bg.blur !== undefined) nb.blur = Number(v.blur ?? 0);
            n.background = nb;
          }
          this._commit(n);
        })}
      </div>
    `;
  }

  private _renderVentilation() {
    const c = this._config;
    const v: VentilationConfig = c.ventilation || {};
    const data = {
      ventilation_hint: c.ventilation_hint ?? true,
      show_absolute_humidity: c.show_absolute_humidity ?? true,
      outdoor_absolute_humidity: v.outdoor_absolute_humidity ?? "",
      outdoor_temperature: v.outdoor_temperature ?? "",
      outdoor_humidity: v.outdoor_humidity ?? "",
      weather: v.weather ?? "",
      warn: v.warn ?? 2,
      alert: v.alert ?? 4,
    };
    const gm3 = { number: { min: 0.5, max: 10, step: 0.5, mode: "box", unit_of_measurement: "g/m³" } };
    const schema = [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "ventilation_hint", helper: "ventilation_hint_helper", selector: { boolean: {} } },
          { name: "show_absolute_humidity", helper: "show_absolute_humidity_helper", selector: { boolean: {} } },
        ],
      },
      {
        name: "outdoor_absolute_humidity",
        helper: "outdoor_absolute_humidity_helper",
        selector: { entity: { filter: { domain: "sensor" } } },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "outdoor_temperature", selector: { entity: { filter: { domain: "sensor", device_class: "temperature" } } } },
          { name: "outdoor_humidity", selector: { entity: { filter: { domain: "sensor", device_class: "humidity" } } } },
        ],
      },
      { name: "weather", helper: "weather_helper", selector: { entity: { filter: { domain: "weather" } } } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "warn", selector: gm3 },
          { name: "alert", selector: gm3 },
        ],
      },
    ];
    return html`<div class="section">
      <div class="section-title"><ha-icon .icon=${"mdi:weather-windy"}></ha-icon>${this._t("ventilation")}</div>
      <div class="hint">${this._t("ventilation_intro")}</div>
      ${this._form(data, schema, (nv) => {
        const n = clone(this._config);
        if (!same(nv.ventilation_hint, data.ventilation_hint)) n.ventilation_hint = nv.ventilation_hint ? undefined : false;
        if (!same(nv.show_absolute_humidity, data.show_absolute_humidity))
          n.show_absolute_humidity = nv.show_absolute_humidity ? undefined : false;
        const vent: VentilationConfig = { ...(n.ventilation || {}) };
        for (const k of ["outdoor_absolute_humidity", "outdoor_temperature", "outdoor_humidity", "weather"] as const) {
          if (same(nv[k] ?? "", data[k])) continue;
          if (nv[k]) vent[k] = nv[k];
          else delete vent[k];
        }
        for (const k of ["warn", "alert"] as const) {
          if (same(nv[k], data[k])) continue;
          const x = Number(nv[k]);
          if (nv[k] === undefined || nv[k] === "" || isNaN(x) || x === (k === "warn" ? 2 : 4)) delete vent[k];
          else vent[k] = x;
        }
        n.ventilation = Object.keys(vent).length ? vent : undefined;
        this._commit(n);
      })}
    </div>`;
  }

  // ------------------------------------------------------------------ 2. rooms
  private _renderRooms() {
    const c = this._config;
    const filterData = {
      auto_detect: c.auto_detect ?? true,
      detect_covers: c.detect_covers ?? true,
      group_covers: c.group_covers ?? true,
      group_openings: c.group_openings ?? true,
      detect_leaks: c.detect_leaks ?? true,
      include_floors: c.include_floors ?? [],
      include_areas: c.include_areas ?? [],
    };
    const filterSchema = [
      { name: "auto_detect", helper: "auto_detect_helper", selector: { boolean: {} } },
      { name: "detect_covers", helper: "detect_covers_helper", selector: { boolean: {} } },
      { name: "group_covers", helper: "group_covers_helper", selector: { boolean: {} } },
      { name: "group_openings", helper: "group_openings_helper", selector: { boolean: {} } },
      { name: "detect_leaks", helper: "detect_leaks_helper", selector: { boolean: {} } },
      { name: "include_floors", helper: "include_floors_helper", selector: { floor: { multiple: true } } },
      { name: "include_areas", helper: "include_areas_helper", selector: { area: { multiple: true } } },
    ];

    const areas = this._areas();
    const floors: any[] = Object.values(this.hass.floors || {});
    let list = areas;
    if (c.include_areas?.length) {
      const byId = new Map(areas.map((a) => [a.area_id, a]));
      list = c.include_areas.map((id) => byId.get(id)).filter(Boolean) as AreaInfo[];
    }
    if (c.include_floors?.length) list = list.filter((a) => c.include_floors!.includes(a.floor_id || ""));

    const groups: { name: string; icon?: string; areas: AreaInfo[] }[] = [];
    if (c.include_areas?.length) {
      groups.push({ name: "", areas: list });
    } else {
      for (const f of floors) {
        const a = list.filter((x) => x.floor_id === f.floor_id);
        if (a.length) groups.push({ name: f.name, icon: f.icon, areas: a });
      }
      const rest = list.filter((x) => !x.floor_id || !floors.some((f) => f.floor_id === x.floor_id));
      if (rest.length) groups.push({ name: floors.length ? this._t("no_floor") : "", areas: rest });
    }

    return html`
      <div class="section">
        <div class="section-title"><ha-icon .icon=${"mdi:filter-outline"}></ha-icon>${this._t("filter")}</div>
        ${this._form(filterData, filterSchema, (v) => {
          const n = clone(this._config);
          if (!same(v.auto_detect, filterData.auto_detect)) n.auto_detect = v.auto_detect ? undefined : false;
          if (!same(v.detect_covers, filterData.detect_covers)) n.detect_covers = v.detect_covers ? undefined : false;
          if (!same(v.group_covers, filterData.group_covers)) n.group_covers = v.group_covers ? undefined : false;
          if (!same(v.group_openings, filterData.group_openings)) n.group_openings = v.group_openings ? undefined : false;
          if (!same(v.detect_leaks, filterData.detect_leaks)) n.detect_leaks = v.detect_leaks ? undefined : false;
          if (!same(v.include_floors, filterData.include_floors)) n.include_floors = v.include_floors?.length ? v.include_floors : undefined;
          if (!same(v.include_areas, filterData.include_areas)) n.include_areas = v.include_areas?.length ? v.include_areas : undefined;
          this._commit(n);
        })}
      </div>
      <div class="section">
        <div class="section-title"><ha-icon .icon=${"mdi:floor-plan"}></ha-icon>${this._t("rooms_list")}</div>
        <div class="hint">${this._t("rooms_hint")}</div>
        ${!areas.length ? html`<div class="hint">${this._t("no_areas")}</div>` : nothing}
        ${groups.map(
          (g) => html`${g.name
              ? html`<div class="group">${g.icon ? html`<ha-icon .icon=${g.icon}></ha-icon>` : nothing}${g.name}</div>`
              : nothing}
            <div class="list">${g.areas.map((a) => this._renderRoomRow(a))}</div>`
        )}
      </div>
    `;
  }

  private _detected(area: AreaInfo): Room {
    return discoverRoom(this.hass, this._index(), area, { ...this._config, rooms: {} }, {});
  }

  private _summary(r: Room): string {
    const parts: string[] = [];
    const v = this._fmtState(r.temperature) || this._fmtState(r.humidity) || this._fmtState(r.co2);
    if (v) parts.push(v);
    const count = (n: number, key: string) => n && parts.push(`${n} ${this._t(key)}`);
    count(r.heaters.length, "sum_heaters");
    count(r.climates.length, "sum_ac");
    count(r.fans.length, "sum_fans");
    count(r.openings.length, "sum_openings");
    count(r.covers.length, "sum_covers");
    count(r.leaks.length, "sum_leaks");
    if (r.metrics) parts.push(this._t("only") + " " + r.metrics.map((m) => this._t(m)).join(", "));
    return parts.join(" · ");
  }

  private _renderRoomRow(area: AreaInfo) {
    const c = this._config;
    const id = area.area_id;
    const ov: RoomConfig = c.rooms?.[id] || {};
    const room = discoverRoom(this.hass, this._index(), area, c, ov);
    const enabled = !(c.exclude_areas || []).includes(id) && !ov.hide;
    const hasMetric = !!(room.temperature || room.humidity || room.co2);
    const customized = Object.keys(ov).some((k) => k !== "hide");
    const open = this._open.has("room:" + id);
    const sub = !enabled || (room.metrics && !room.metrics.length) ? this._t("hidden") : hasMetric ? this._summary(room) : this._t("no_metric");

    return html`<div class="item ${open ? "open" : ""} ${enabled && hasMetric ? "" : "dim"}">
      <div class="item-head" @click=${() => this._toggleOpen("room:" + id)}>
        <ha-icon class="item-icon" .icon=${room.icon || "mdi:home-thermometer-outline"}></ha-icon>
        <div class="item-txt">
          <div class="item-name">
            ${room.name}${customized ? html`<span class="badge">${this._t("customized")}</span>` : nothing}
          </div>
          <div class="item-sub">${sub}</div>
        </div>
        ${this._switch(enabled, (on) => this._setRoomEnabled(id, on), room.name)}
        <ha-icon class="chev" .icon=${open ? "mdi:chevron-up" : "mdi:chevron-down"}></ha-icon>
      </div>
      ${open
        ? html`<div class="item-body">
            ${this._renderRoomBody(ov, this._detected(area), area, (nov) => this._setRoom(id, nov))}
            <div class="actions">
              <button class="text-btn" ?disabled=${!customized} @click=${() => this._setRoom(id, ov.hide ? { hide: true } : {})}>
                <ha-icon .icon=${"mdi:backup-restore"}></ha-icon>${this._t("reset_room")}
              </button>
            </div>
          </div>`
        : nothing}
    </div>`;
  }

  private _setRoomEnabled(id: string, on: boolean) {
    const n = clone(this._config);
    const ex = new Set(n.exclude_areas || []);
    on ? ex.delete(id) : ex.add(id);
    n.exclude_areas = ex.size ? [...ex] : undefined;
    if (on && n.rooms?.[id]?.hide) {
      delete n.rooms[id].hide;
    }
    this._cleanRooms(n);
    this._commit(n);
  }

  private _setRoom(id: string, ov: RoomConfig) {
    const n = clone(this._config);
    n.rooms = { ...(n.rooms || {}), [id]: ov };
    this._cleanRooms(n);
    this._commit(n);
  }

  private _cleanRooms(n: CardConfig) {
    if (!n.rooms) return;
    for (const [k, v] of Object.entries(n.rooms)) {
      if (v.thresholds && !Object.keys(v.thresholds).length) delete v.thresholds;
      if (!Object.keys(v).length) delete n.rooms[k];
    }
    if (!Object.keys(n.rooms).length) delete n.rooms;
  }

  /**
   * Shared body for room overrides and extra tiles.
   * With `detected` the shown values default to the auto detection and only
   * changed fields are written to the override.
   */
  private _renderRoomBody(
    value: RoomConfig,
    detected: Room | undefined,
    area: AreaInfo | undefined,
    onChange: (v: RoomConfig) => void
  ) {
    const auto = !!detected;
    const autoVal = (k: string): unknown => {
      if (!detected) return undefined;
      if (k === "name") return area?.name ?? detected.name;
      if (k === "icon") return area?.icon ?? undefined;
      if (k === "heaters") return detected.heaters.map((h) => h.entity);
      return (detected as any)[k];
    };
    const cur = (k: string): unknown => {
      const v = (value as any)[k];
      if (k === "heaters" && v !== undefined) return (v as (string | HeaterConfig)[]).map(heaterId);
      return v !== undefined ? v : autoVal(k);
    };
    const keys = ["name", "icon", "temperature", "humidity", "co2", ...LIST_KEYS];
    const data: Record<string, unknown> = {};
    keys.forEach((k) => (data[k] = cur(k) ?? (LIST_KEYS.includes(k as any) ? [] : "")));

    const helpers: Record<string, string> = {};
    if (auto) {
      for (const k of ["temperature", "humidity", "co2"]) {
        const a = autoVal(k) as string | undefined;
        if ((value as any)[k] !== undefined) helpers[k] = a ? this._t("auto_value", this._name(a)) : this._t("auto_none");
      }
    }

    const sensorSel = (m: Metric) => ({
      entity: { filter: [{ domain: "sensor", device_class: METRIC_DC[m] }, { domain: "input_number" }] },
    });
    const headSchema = [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "name", selector: { text: {} } },
          { name: "icon", selector: { icon: { placeholder: (autoVal("icon") as string) || "mdi:home-thermometer-outline" } } },
        ],
      },
    ];
    const schema = [
      { name: "temperature", label: this._t("temperature"), selector: sensorSel("temperature") },
      { name: "humidity", label: this._t("humidity"), selector: sensorSel("humidity") },
      { name: "co2", label: this._t("co2"), selector: sensorSel("co2") },
      { name: "heaters", selector: { entity: { multiple: true, filter: { domain: "climate" } } } },
      { name: "climates", selector: { entity: { multiple: true, filter: { domain: "climate" } } } },
      { name: "fans", selector: { entity: { multiple: true, filter: [{ domain: "fan" }, { domain: "switch" }, { domain: "input_boolean" }] } } },
      {
        name: "openings",
        selector: { entity: { multiple: true, filter: { domain: "binary_sensor", device_class: OPENING_CLASSES } } },
      },
      { name: "covers", selector: { entity: { multiple: true, filter: { domain: "cover" } } } },
      { name: "leaks", selector: { entity: { multiple: true, filter: { domain: "binary_sensor", device_class: "moisture" } } } },
    ];

    const isList = (k: string) => (LIST_KEYS as readonly string[]).includes(k);
    const norm = (k: string, v: any) => (isList(k) ? (Array.isArray(v) ? v : v ? [v] : []) : typeof v === "string" ? v.trim() : v ?? "");
    const onForm = (v: Record<string, any>) => {
      const n: RoomConfig = clone(value) || {};
      for (const k of keys) {
        const nv = norm(k, v[k]);
        if (same(nv, norm(k, data[k]))) continue;
        const setVal = (x: any) => {
          if (k === "heaters") {
            const old = new Map(((value.heaters || []) as (string | HeaterConfig)[]).map((h) => [heaterId(h), h]));
            n.heaters = (x as string[]).map((id) => old.get(id) ?? id);
          } else (n as any)[k] = x;
        };
        if (auto) {
          if (same(nv, norm(k, autoVal(k)))) delete (n as any)[k];
          else if (nv === "" && (k === "name" || k === "icon")) delete (n as any)[k];
          else setVal(nv); // "" for a sensor switches the detected one off
        } else if (nv === "" || (Array.isArray(nv) && !nv.length)) {
          delete (n as any)[k];
        } else setVal(nv);
      }
      onChange(n);
    };

    // --- valves
    const heaterList = (cur("heaters") as string[]) || [];
    const heaterCfg = new Map(
      ((value.heaters || []) as (string | HeaterConfig)[]).map((h) => [heaterId(h), typeof h === "string" ? {} : h])
    );
    const autoValve = (id: string) =>
      detected?.heaters.find((h) => h.entity === id)?.valve ??
      // extra tiles / manual heaters: detection happens at runtime
      undefined;

    const setValve = (heater: string, valve: string | undefined) => {
      const n: RoomConfig = clone(value) || {};
      n.heaters = heaterList.map((id) => {
        const old = heaterCfg.get(id) as HeaterConfig | undefined;
        const v = id === heater ? valve : old?.valve;
        return v ? { entity: id, valve: v } : id;
      });
      if (auto && same(n.heaters, autoVal("heaters")) && !n.heaters.some((h) => typeof h !== "string")) delete n.heaters;
      onChange(n);
    };

    // --- extra values / indicators
    const extras: ExtraValueConfig[] = (value.extra || []).map((e) => (typeof e === "string" ? { entity: e } : { ...e }));
    const setExtras = (list: ExtraValueConfig[]) => {
      const n: RoomConfig = clone(value) || {};
      const out = list.filter((e) => e.entity).map((e) => (e.name ? e : e.entity));
      if (out.length) n.extra = out;
      else delete n.extra;
      onChange(n);
    };
    const inds: IndicatorConfig[] = (value.indicators || []).map((i) => (typeof i === "string" ? { entity: i } : { ...i }));
    const setInds = (list: IndicatorConfig[]) => {
      const n: RoomConfig = clone(value) || {};
      const out = list.filter((i) => i.entity).map((i) => {
        const o: IndicatorConfig = { entity: i.entity };
        if (i.name) o.name = i.name;
        if (i.icon) o.icon = i.icon;
        if (i.color) o.color = i.color;
        if (i.active_states?.length) o.active_states = i.active_states;
        return Object.keys(o).length === 1 ? o.entity : o;
      });
      if (out.length) n.indicators = out;
      else delete n.indicators;
      onChange(n);
    };

    // --- thresholds
    const setTh = (m: Metric, steps: ThresholdStep[] | undefined) => {
      const n: RoomConfig = clone(value) || {};
      const th = { ...(n.thresholds || {}) };
      if (steps) th[m] = steps;
      else delete th[m];
      if (Object.keys(th).length) n.thresholds = th;
      else delete n.thresholds;
      onChange(n);
    };

    const shownFor = value.metrics ?? METRICS;
    const toggleMetric = (m: Metric) => {
      const n: RoomConfig = clone(value) || {};
      const set = new Set(shownFor);
      set.has(m) ? set.delete(m) : set.add(m);
      const list = METRICS.filter((x) => set.has(x));
      if (list.length === METRICS.length) delete n.metrics;
      else n.metrics = list;
      onChange(n);
    };

    return html`
      ${auto ? html`<div class="hint">${this._t("shown_auto")}</div>` : nothing}
      <div class="show-for">
        <span>${this._t("show_for")}</span>
        <div class="chips">
          ${METRICS.map(
            (m) => html`<button class=${shownFor.includes(m) ? "chip on" : "chip"} @click=${() => toggleMetric(m)}>
              <ha-icon .icon=${shownFor.includes(m) ? "mdi:check" : "mdi:close"}></ha-icon>${this._t(m)}
            </button>`
          )}
        </div>
      </div>
      ${this._form({ name: data.name, icon: data.icon }, headSchema, (v) => onForm({ ...data, ...v }), helpers)}
      ${this._form(
        { icon_tap_action: value.icon_tap_action },
        [{ name: "icon_tap_action", label: this._t("room_icon_tap"), helper: "room_icon_tap_helper", selector: { ui_action: {} } }],
        (v) => {
          const n: RoomConfig = clone(value) || {};
          if (isEmpty(v.icon_tap_action)) delete n.icon_tap_action;
          else n.icon_tap_action = v.icon_tap_action;
          onChange(n);
        }
      )}
      ${this._form(data, schema, onForm, helpers)}
      ${heaterList.length
        ? html`<div class="sub">
            <div class="sub-title"><ha-icon .icon=${"mdi:valve"}></ha-icon>${this._t("valves")}</div>
            ${heaterList.map((h) => {
              const explicit = (heaterCfg.get(h) as HeaterConfig | undefined)?.valve;
              const av = autoValve(h);
              const helper = explicit
                ? undefined
                : av
                ? this._t("valve_auto", this._name(av))
                : auto
                ? this._t("valve_none")
                : undefined;
              return this._form(
                { valve: typeof explicit === "string" ? explicit : "" },
                [
                  {
                    name: "valve",
                    label: `${this._t("valve_for")}: ${this._name(h)}`,
                    selector: { entity: { filter: { domain: "sensor" } } },
                  },
                ],
                (v) => setValve(h, v.valve || undefined),
                helper ? { valve: helper } : {}
              );
            })}
          </div>`
        : nothing}

      <div class="sub">
        <div class="sub-title"><ha-icon .icon=${"mdi:numeric"}></ha-icon>${this._t("extra")}</div>
        <div class="hint">${this._t("extra_helper")}</div>
        ${extras.map(
          (e, i) => html`<div class="row-card">
            <div class="grow">
              ${this._form(
                { entity: e.entity, name: e.name ?? "" },
                [
                  {
                    type: "grid",
                    name: "",
                    schema: [
                      { name: "entity", selector: { entity: {} } },
                      { name: "name", label: this._t("label"), selector: { text: {} } },
                    ],
                  },
                ],
                (v) => {
                  const l = clone(extras);
                  l[i] = { entity: v.entity || "", name: (v.name || "").trim() || undefined };
                  setExtras(l);
                }
              )}
            </div>
            ${this._iconBtn("mdi:delete-outline", this._t("delete"), () => setExtras(extras.filter((_, j) => j !== i)))}
          </div>`
        )}
        <div class="sel-add">
          ${this._form(
            { add: "" },
            [{ name: "add", label: "+ " + this._t("add_extra"), selector: { entity: { filter: { domain: ["sensor", "input_number", "number"] } } } }],
            (v) => v.add && setExtras([...extras, { entity: v.add }])
          )}
        </div>
      </div>

      <div class="sub">
        <div class="sub-title"><ha-icon .icon=${"mdi:toggle-switch-outline"}></ha-icon>${this._t("indicators")}</div>
        <div class="hint">${this._t("indicators_helper")}</div>
        ${inds.map((ind, i) => this._renderIndicator(ind, (ni) => {
          const l = clone(inds);
          if (ni) l[i] = ni;
          else l.splice(i, 1);
          setInds(l);
        }))}
        <div class="sel-add">
          ${this._form(
            { add: "" },
            [{ name: "add", label: "+ " + this._t("add_indicator"), selector: { entity: {} } }],
            (v) => v.add && setInds([...inds, { entity: v.add }])
          )}
        </div>
      </div>

      <div class="sub">
        <div class="sub-title"><ha-icon .icon=${"mdi:palette-outline"}></ha-icon>${this._t("own_thresholds")}</div>
        ${METRICS.map((m) => {
          const own = value.thresholds?.[m];
          const base = this._config.thresholds?.[m] || defaultThresholds(m, this._fahrenheit);
          return html`<div class="th-room">
            <label class="switch-row">
              ${this._switch(!!own, (on) => setTh(m, on ? clone(base) : undefined))}
              <span>${this._t("use_own", this._t(m))}</span>
            </label>
            ${own ? this._renderSteps(m, own, (s) => setTh(m, s)) : nothing}
          </div>`;
        })}
      </div>
    `;
  }

  private _renderIndicator(ind: IndicatorConfig, onChange: (v: IndicatorConfig | undefined) => void) {
    const data = {
      entity: ind.entity,
      name: ind.name ?? "",
      icon: ind.icon ?? "",
      active_states: (ind.active_states || []).join(", "),
    };
    const schema = [
      { name: "entity", selector: { entity: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "name", label: this._t("label"), selector: { text: {} } },
          { name: "icon", selector: { icon: {} }, context: { icon_entity: "entity" } },
        ],
      },
      { name: "active_states", helper: "active_states_helper", selector: { text: {} } },
    ];
    const color = ind.color || "#26C6DA";
    return html`<div class="row-card">
      <div class="grow">
        ${this._form(data, schema, (v) =>
          onChange({
            ...ind,
            entity: v.entity || "",
            name: (v.name || "").trim() || undefined,
            icon: v.icon || undefined,
            active_states: String(v.active_states || "")
              .split(",")
              .map((s: string) => s.trim())
              .filter(Boolean),
          })
        )}
        <div class="color-row">
          <span>${this._t("color")}</span>
          ${this._colorInput(color, (c) => onChange({ ...ind, color: c }))}
        </div>
      </div>
      ${this._iconBtn("mdi:delete-outline", this._t("delete"), () => onChange(undefined))}
    </div>`;
  }

  /** Home Assistant is set to °F: suggest temperature steps in °F. */
  private get _fahrenheit(): boolean {
    return (this.hass as any)?.config?.unit_system?.temperature === "°F";
  }

  // ------------------------------------------------------------------ 3. thresholds
  private _renderThresholds() {
    const m = this._thMetric;
    const own = this._config.thresholds?.[m];
    const steps = own || defaultThresholds(m, this._fahrenheit);
    const set = (s: ThresholdStep[] | undefined) => {
      const n = clone(this._config);
      const th = { ...(n.thresholds || {}) };
      if (s) th[m] = s;
      else delete th[m];
      n.thresholds = Object.keys(th).length ? th : undefined;
      this._commit(n);
    };
    return html`
      <div class="chips">
        ${METRICS.map(
          (x) => html`<button class=${x === m ? "chip on" : "chip"} @click=${() => (this._thMetric = x)}>
            ${this._t(x)}${this._config.thresholds?.[x] ? html`<span class="dot"></span>` : nothing}
          </button>`
        )}
      </div>
      <div class="hint">${this._t("th_intro")}</div>
      <div class="th-state">
        <span class="badge ${own ? "" : "muted"}">${own ? this._t("is_custom") : this._t("is_default")}</span>
        <button class="text-btn" ?disabled=${!own} @click=${() => set(undefined)}>
          <ha-icon .icon=${"mdi:backup-restore"}></ha-icon>${this._t("reset_default")}
        </button>
      </div>
      ${this._renderSteps(m, steps, set)}
    `;
  }

  private _unit(m: Metric) {
    return m === "temperature" ? (this._fahrenheit ? "°F" : "°C") : m === "humidity" ? "%" : "ppm";
  }

  /** Step list editor ("below X" + two gradient colours). */
  private _renderSteps(m: Metric, steps: ThresholdStep[], onChange: (s: ThresholdStep[]) => void) {
    const rows = steps.map((s) => ({ below: s.below, color: normColor(s.color) }));
    const emit = (r: typeof rows, sort = false) => {
      let out = r.map((x, i) => {
        const st: ThresholdStep = { color: [x.color[0], x.color[1]] };
        if (i < r.length - 1 && x.below !== undefined && !isNaN(x.below)) st.below = x.below;
        return st;
      });
      if (sort) {
        const last = out[out.length - 1];
        const head = out.slice(0, -1).sort((a, b) => (a.below ?? Infinity) - (b.below ?? Infinity));
        out = [...head, last];
      }
      onChange(out);
    };
    const limits = rows.slice(0, -1).map((r) => r.below);
    const unsorted = limits.some((b, i) => i > 0 && b !== undefined && limits[i - 1] !== undefined && b <= limits[i - 1]!);
    const unit = this._unit(m);

    return html`<div class="steps">
      <div class="bar">
        ${rows.map(
          (r, i) => html`<div class="bar-seg" style="background:linear-gradient(90deg, ${r.color[0]}, ${r.color[1]})">
            <span>${i < rows.length - 1 ? `< ${r.below ?? "?"}` : `≥ ${rows[i - 1]?.below ?? ""}`}</span>
          </div>`
        )}
      </div>
      ${rows.map((r, i) => {
        const last = i === rows.length - 1;
        return html`<div class="step">
          <div class="step-limit">
            ${last
              ? html`<span class="lbl">${this._t("above")}</span>`
              : html`<span class="lbl">${this._t("below")}</span>
                  <input
                    class="num"
                    type="number"
                    step="any"
                    .value=${r.below === undefined ? "" : String(r.below)}
                    @change=${(e: Event) => {
                      const l = clone(rows);
                      const v = parseFloat((e.target as HTMLInputElement).value);
                      l[i].below = isNaN(v) ? undefined : v;
                      emit(l, true);
                    }}
                  /><span class="unit">${unit}</span>`}
          </div>
          <div class="step-colors">
            ${[0, 1].map((ci) =>
              this._colorInput(r.color[ci], (c) => {
                const l = clone(rows);
                l[i].color[ci] = c;
                emit(l);
              })
            )}
            <span class="swatch" style="background:linear-gradient(145deg, ${r.color[0]}, ${r.color[1]})"></span>
          </div>
          ${this._iconBtn(
            "mdi:delete-outline",
            this._t("delete"),
            () => emit(rows.filter((_, j) => j !== i)),
            rows.length <= 1
          )}
        </div>`;
      })}
      ${unsorted ? html`<div class="warn">${this._t("unsorted")}</div>` : nothing}
      <button
        class="text-btn"
        @click=${() => {
          const l = clone(rows);
          const prevIdx = l.length - 2;
          const prev = prevIdx >= 0 ? l[prevIdx] : undefined;
          const below = (prev?.below ?? (m === "co2" ? 400 : 0)) + STEP_DELTA[m];
          const color = clone((prev || l[l.length - 1]).color) as [string, string];
          l.splice(l.length - 1, 0, { below, color });
          emit(l);
        }}
      >
        <ha-icon .icon=${"mdi:plus"}></ha-icon>${this._t("add_step")}
      </button>
    </div>`;
  }

  private _colorInput(value: string, onChange: (c: string) => void) {
    return html`<span class="color">
      <input
        type="color"
        .value=${toHex(value)}
        @input=${(e: Event) => onChange((e.target as HTMLInputElement).value.toUpperCase())}
      />
      <input
        class="hex"
        type="text"
        spellcheck="false"
        .value=${value}
        @change=${(e: Event) => {
          const v = (e.target as HTMLInputElement).value.trim();
          if (v) onChange(v);
        }}
      />
    </span>`;
  }

  // ------------------------------------------------------------------ 4. other
  private _renderOther() {
    const c = this._config;
    const extras: ExtraRoomConfig[] = c.extras || [];
    const setExtras = (list: ExtraRoomConfig[]) => {
      const n = clone(this._config);
      n.extras = list.length ? list : undefined;
      this._commit(n);
    };
    const move = (i: number, d: number) => {
      const l = clone(extras);
      const [x] = l.splice(i, 1);
      l.splice(i + d, 0, x);
      // keep the open state with the moved tile
      const s = new Set(this._open);
      const a = s.has("extra:" + i), b = s.has("extra:" + (i + d));
      s.delete("extra:" + i); s.delete("extra:" + (i + d));
      if (a) s.add("extra:" + (i + d));
      if (b) s.add("extra:" + i);
      this._open = s;
      setExtras(l);
    };

    return html`
      ${this._form(
        { extras_title: c.extras_title ?? "" },
        [{ name: "extras_title", helper: "extras_title_helper", selector: { text: {} } }],
        (v) => {
          const n = clone(this._config);
          n.extras_title = (v.extras_title || "").trim() || undefined;
          this._commit(n);
        }
      )}
      <div class="section">
        <div class="section-title"><ha-icon .icon=${"mdi:shape-plus-outline"}></ha-icon>${this._t("extras_list")}</div>
        <div class="hint">${this._t("extras_hint")}</div>
        ${!extras.length ? html`<div class="hint">${this._t("no_extras")}</div>` : nothing}
        <div class="list">
          ${extras.map((e, i) => {
            const key = "extra:" + i;
            const open = this._open.has(key);
            const v = this._fmtState(e.temperature) || this._fmtState(e.humidity) || this._fmtState(e.co2);
            return html`<div class="item ${open ? "open" : ""}">
              <div class="item-head" @click=${() => this._toggleOpen(key)}>
                <ha-icon class="item-icon" .icon=${e.icon || "mdi:home-thermometer-outline"}></ha-icon>
                <div class="item-txt">
                  <div class="item-name">${e.name || this._t("new_tile")}</div>
                  <div class="item-sub">${v || this._t("no_sensor")}</div>
                </div>
                ${this._iconBtn("mdi:arrow-up", this._t("move_up"), () => move(i, -1), i === 0)}
                ${this._iconBtn("mdi:arrow-down", this._t("move_down"), () => move(i, 1), i === extras.length - 1)}
                ${this._iconBtn("mdi:delete-outline", this._t("delete"), () => {
                  const s = new Set<string>();
                  this._open.forEach((k) => {
                    if (!k.startsWith("extra:")) return s.add(k);
                    const j = Number(k.slice(6));
                    if (j < i) s.add(k);
                    else if (j > i) s.add("extra:" + (j - 1));
                  });
                  this._open = s;
                  setExtras(extras.filter((_, j) => j !== i));
                })}
                <ha-icon class="chev" .icon=${open ? "mdi:chevron-up" : "mdi:chevron-down"}></ha-icon>
              </div>
              ${open
                ? html`<div class="item-body">
                    ${this._renderRoomBody(e, undefined, undefined, (nv) => {
                      const l = clone(extras);
                      l[i] = { ...(nv as ExtraRoomConfig), name: nv.name || e.name || this._t("new_tile") };
                      setExtras(l);
                    })}
                  </div>`
                : nothing}
            </div>`;
          })}
        </div>
        <button
          class="text-btn"
          @click=${() => {
            const s = new Set(this._open);
            s.add("extra:" + extras.length);
            this._open = s;
            setExtras([...extras, { name: this._t("new_tile"), icon: "mdi:thermometer" }]);
          }}
        >
          <ha-icon .icon=${"mdi:plus"}></ha-icon>${this._t("add_tile")}
        </button>
      </div>
    `;
  }

  static styles = css`
    :host {
      display: block;
      --chm-ed-border: var(--divider-color, rgba(127, 127, 127, 0.3));
    }
    ha-icon {
      --mdc-icon-size: 20px;
      display: inline-flex;
    }
    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--chm-ed-border);
      margin-bottom: 16px;
      overflow-x: auto;
    }
    .tab {
      flex: 1 1 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 10px 6px;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--secondary-text-color);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }
    .tab.on {
      color: var(--primary-color);
      border-bottom-color: var(--primary-color);
    }
    @media (max-width: 450px) {
      .tab span {
        display: none;
      }
      .tab.on span {
        display: inline;
      }
    }
    .section {
      margin-top: 20px;
    }
    .section-title,
    .sub-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 500;
      margin-bottom: 8px;
      color: var(--primary-text-color);
    }
    .sub {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px dashed var(--chm-ed-border);
    }
    .sub-title {
      font-size: 14px;
    }
    .hint {
      color: var(--secondary-text-color);
      font-size: 13px;
      margin: 0 0 8px;
    }
    .warn {
      color: var(--warning-color, #ffa600);
      font-size: 13px;
      margin: 6px 0;
    }
    .group {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 14px 0 6px;
      font-size: 13px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--secondary-text-color);
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .item {
      border: 1px solid var(--chm-ed-border);
      border-radius: 10px;
      overflow: hidden;
    }
    .item.open {
      border-color: var(--primary-color);
    }
    .item-head {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      cursor: pointer;
      min-height: 40px;
    }
    .item.dim .item-icon,
    .item.dim .item-name {
      opacity: 0.5;
    }
    .item-icon {
      color: var(--state-icon-color, var(--secondary-text-color));
    }
    .item-txt {
      flex: 1;
      min-width: 0;
    }
    .item-name {
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .item-sub {
      font-size: 12px;
      color: var(--secondary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .chev {
      color: var(--secondary-text-color);
    }
    .item-body {
      padding: 4px 12px 12px;
      border-top: 1px solid var(--chm-ed-border);
    }
    .item-body > .hint:first-child {
      margin-top: 10px;
    }
    .badge {
      font-size: 11px;
      font-weight: 500;
      padding: 1px 7px;
      border-radius: 10px;
      background: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .badge.muted {
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.2));
      color: var(--secondary-text-color);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
    button {
      font: inherit;
    }
    .text-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: none;
      border: none;
      color: var(--primary-color);
      font-weight: 500;
      padding: 8px 4px;
      cursor: pointer;
    }
    .text-btn[disabled] {
      color: var(--disabled-text-color, #999);
      cursor: default;
    }
    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      flex: 0 0 36px;
      border-radius: 50%;
      border: none;
      background: none;
      color: var(--secondary-text-color);
      cursor: pointer;
    }
    .icon-btn:hover:not([disabled]) {
      background: rgba(127, 127, 127, 0.15);
    }
    .icon-btn[disabled] {
      opacity: 0.35;
      cursor: default;
    }
    .row-card {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      padding: 8px;
      margin-bottom: 8px;
      border: 1px solid var(--chm-ed-border);
      border-radius: 8px;
    }
    .grow {
      flex: 1;
      min-width: 0;
    }
    .sel-add {
      margin-top: 4px;
    }
    .color-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 8px;
      font-size: 14px;
      color: var(--secondary-text-color);
    }
    .chips {
      display: flex;
      gap: 6px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .chip {
      position: relative;
      padding: 6px 14px;
      border-radius: 16px;
      border: 1px solid var(--chm-ed-border);
      background: none;
      color: var(--primary-text-color);
      cursor: pointer;
    }
    .chip.on {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .dot {
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      margin-left: 6px;
      vertical-align: middle;
    }
    .show-for {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin: 8px 0 4px;
      font-size: 14px;
      color: var(--secondary-text-color);
    }
    .show-for .chips {
      margin: 0;
    }
    .show-for .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px 4px 6px;
      --mdc-icon-size: 16px;
    }
    .show-for .chip ha-icon {
      --mdc-icon-size: 16px;
    }
    .th-state {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .th-room {
      margin-bottom: 6px;
    }
    .switch-row {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
      cursor: pointer;
    }
    .steps {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .bar {
      display: flex;
      height: 26px;
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 6px;
    }
    .bar-seg {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
    }
    .bar-seg span {
      font-size: 11px;
      font-weight: 500;
      color: #fff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
      white-space: nowrap;
    }
    .step {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      padding: 6px 8px;
      border: 1px solid var(--chm-ed-border);
      border-radius: 8px;
    }
    .step-limit {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 150px;
      flex: 0 0 auto;
    }
    .lbl {
      font-size: 13px;
      color: var(--secondary-text-color);
      width: 52px;
    }
    .unit {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .step-colors {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
    }
    input.num,
    input.hex {
      font: inherit;
      font-size: 14px;
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid var(--chm-ed-border);
      background: var(--card-background-color, transparent);
      color: var(--primary-text-color);
      box-sizing: border-box;
    }
    input.num {
      width: 64px;
    }
    input.hex {
      width: 84px;
      font-family: monospace;
      font-size: 13px;
    }
    .color {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    input[type="color"] {
      width: 30px;
      height: 30px;
      padding: 0;
      border: 1px solid var(--chm-ed-border);
      border-radius: 6px;
      background: none;
      cursor: pointer;
    }
    input[type="color"]::-webkit-color-swatch-wrapper {
      padding: 2px;
    }
    input[type="color"]::-webkit-color-swatch {
      border: none;
      border-radius: 4px;
    }
    .swatch {
      width: 30px;
      height: 30px;
      border-radius: 6px;
      flex: 0 0 30px;
      margin-left: auto;
    }
    ha-form {
      display: block;
    }
  `;
}

if (!customElements.get("climate-heatmap-card-editor")) {
  customElements.define("climate-heatmap-card-editor", ClimateHeatmapCardEditor);
}

export type Metric = "temperature" | "humidity" | "co2";

export interface ThresholdStep {
  /** Upper bound (exclusive). Omit on the last step. */
  below?: number;
  /** One colour or two colours for a gradient. */
  color: string | [string, string] | string[];
}

export type Thresholds = Partial<Record<Metric, ThresholdStep[]>>;

export interface HeaterConfig {
  entity: string;
  /** Sensor (in %) with the valve opening. Detected automatically when omitted. */
  valve?: string | false;
}

export interface IndicatorConfig {
  entity: string;
  icon?: string;
  name?: string;
  /** Colour when active (default cyan). */
  color?: string;
  /** States that count as active. Default: everything except off/closed/idle/unavailable… */
  active_states?: string[];
}

export interface ExtraValueConfig {
  entity: string;
  name?: string;
}

export interface RoomConfig {
  name?: string;
  icon?: string;
  temperature?: string;
  humidity?: string;
  co2?: string;
  /** Sensor with the absolute humidity (g/m³). Calculated from temperature and humidity when omitted. */
  absolute_humidity?: string;
  heaters?: (string | HeaterConfig)[];
  climates?: string[];
  fans?: string[];
  openings?: string[];
  /** Water leak sensors (binary_sensor, device class moisture). */
  leaks?: string[];
  /** Blinds/shutters/garage doors (cover entities). */
  covers?: string[];
  indicators?: (string | IndicatorConfig)[];
  extra?: (string | ExtraValueConfig)[];
  thresholds?: Thresholds;
  /** Show the room only for these metrics (default: all with a sensor). */
  metrics?: Metric[];
  /** Home Assistant action for a tap on the room icon (tap_action format). */
  icon_tap_action?: Record<string, unknown>;
  hide?: boolean;
}

export interface ExtraRoomConfig extends RoomConfig {
  id?: string;
  name: string;
}

export interface VentilationConfig {
  /** Outdoor absolute humidity sensor (g/m³), e.g. from Thermal Comfort. */
  outdoor_absolute_humidity?: string;
  /** Outdoor temperature and relative humidity sensors (used when no absolute sensor is set). */
  outdoor_temperature?: string;
  outdoor_humidity?: string;
  /** Weather entity used when no outdoor sensors are set (default: the first weather entity). */
  weather?: string;
  /** Difference inside − outside in g/m³ for the yellow / red hint (default 2 / 4). */
  warn?: number;
  alert?: number;
}

export interface BackgroundConfig {
  image?: string;
  /** 0..1 – how much the image is darkened. */
  dim?: number;
  blur?: number;
  size?: string;
  position?: string;
}

export interface CardConfig {
  type: string;
  title?: string;
  metric?: Metric;
  metric_switch?: boolean;
  group_by_floor?: boolean;
  include_areas?: string[];
  exclude_areas?: string[];
  include_floors?: string[];
  exclude_floors?: string[];
  rooms?: Record<string, RoomConfig>;
  extras?: ExtraRoomConfig[];
  extras_title?: string;
  thresholds?: Thresholds;
  opening_classes?: string[];
  ac_levels?: Record<string, number>;
  ac_level_max?: number;
  background?: string | BackgroundConfig;
  tile_min_width?: number;
  show_secondary?: boolean;
  hide_rooms_without_metric?: boolean;
  auto_detect?: boolean;
  /** Detect covers (blinds) in the areas. Default true. */
  detect_covers?: boolean;
  /** Detect water leak sensors (moisture) in the areas. Default true. */
  detect_leaks?: boolean;
  /** Show several blinds of a room as one icon (default true). */
  group_covers?: boolean;
  /** Show several windows/doors of a room as one icon (default true). */
  group_openings?: boolean;
  /** At most this many tiles per row (0/unset = as many as fit). */
  max_columns?: number;
  /** Highlight a room when a window is open while heating/cooling runs (default true). */
  window_warning?: boolean;
  /** Show the target temperature of thermostats/ACs next to the value (default true). */
  show_target?: boolean;
  /** Show a trend arrow (default true). */
  show_trend?: boolean;
  /** Period for the trend in minutes (default 60). */
  trend_minutes?: number;
  /** Default action for a tap on a room icon (tap_action format). */
  icon_tap_action?: Record<string, unknown>;
  /** Show the absolute humidity in the humidity view (default true). */
  show_absolute_humidity?: boolean;
  /** Show the "ventilate" hint in the humidity view (default true). */
  ventilation_hint?: boolean;
  ventilation?: VentilationConfig;
}

export interface Heater {
  entity: string;
  valve?: string;
}

export interface Indicator {
  entity: string;
  icon?: string;
  name?: string;
  color?: string;
  active_states?: string[];
}

export interface Room {
  id: string;
  name: string;
  icon?: string;
  floorId?: string;
  temperature?: string;
  humidity?: string;
  co2?: string;
  absoluteHumidity?: string;
  heaters: Heater[];
  climates: string[];
  fans: string[];
  openings: string[];
  covers: string[];
  leaks: string[];
  indicators: Indicator[];
  extra: ExtraValueConfig[];
  thresholds?: Thresholds;
  metrics?: Metric[];
  iconTapAction?: Record<string, unknown>;
}

export interface FloorGroup {
  id: string;
  name: string;
  icon?: string;
  rooms: Room[];
}

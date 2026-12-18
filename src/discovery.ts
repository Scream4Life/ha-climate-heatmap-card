import {
  DEFAULT_OPENING_CLASSES,
  VALVE_ATTRIBUTES,
  VALVE_PATTERN,
} from "./defaults";
import type {
  CardConfig,
  FloorGroup,
  Heater,
  HeaterConfig,
  Indicator,
  IndicatorConfig,
  Room,
  RoomConfig,
} from "./types";

type Hass = any;

export interface AreaInfo {
  area_id: string;
  name: string;
  icon?: string | null;
  floor_id?: string | null;
  temperature_entity_id?: string | null;
  humidity_entity_id?: string | null;
}

interface Index {
  /** area_id → entity ids (effective area: entity area or device area). */
  byArea: Map<string, string[]>;
  /** device_id → entity ids */
  byDevice: Map<string, string[]>;
}

const isUsable = (hass: Hass, entityId: string): boolean => {
  const reg = hass.entities?.[entityId];
  if (reg?.hidden) return false;
  if (reg?.entity_category) return false;
  return true;
};

export function buildIndex(hass: Hass): Index {
  const byArea = new Map<string, string[]>();
  const byDevice = new Map<string, string[]>();
  const entities: Record<string, any> = hass.entities || {};
  const devices: Record<string, any> = hass.devices || {};
  for (const [entityId, reg] of Object.entries(entities)) {
    if (!hass.states[entityId]) continue;
    const areaId = reg.area_id || (reg.device_id ? devices[reg.device_id]?.area_id : undefined);
    if (areaId) {
      if (!byArea.has(areaId)) byArea.set(areaId, []);
      byArea.get(areaId)!.push(entityId);
    }
    if (reg.device_id) {
      if (!byDevice.has(reg.device_id)) byDevice.set(reg.device_id, []);
      byDevice.get(reg.device_id)!.push(entityId);
    }
  }
  return { byArea, byDevice };
}

const domain = (id: string) => id.split(".")[0];
const dc = (hass: Hass, id: string) => hass.states[id]?.attributes?.device_class;

function pickSensor(
  hass: Hass,
  idx: Index,
  candidates: string[],
  deviceClass: string,
  preferWith?: string,
  strict = false
): string | undefined {
  const list = candidates.filter(
    (id) => domain(id) === "sensor" && dc(hass, id) === deviceClass && isUsable(hass, id)
  );
  if (!list.length) return undefined;
  if (preferWith && strict) {
    // Strict: only a dedicated climate sensor (same device also measures `preferWith`).
    return list.find((id) => {
      const dev = hass.entities?.[id]?.device_id;
      return !!dev && (idx.byDevice.get(dev) || []).some(
        (o) => o !== id && domain(o) === "sensor" && dc(hass, o) === preferWith
      );
    });
  }
  if (preferWith) {
    // Prefer a dedicated climate sensor: a device that also measures `preferWith`.
    const preferred = list.find((id) => {
      const dev = hass.entities?.[id]?.device_id;
      if (!dev) return false;
      return (idx.byDevice.get(dev) || []).some(
        (o) => o !== id && domain(o) === "sensor" && dc(hass, o) === preferWith
      );
    });
    if (preferred) return preferred;
  }
  return list[0];
}

export function isAirConditioner(hass: Hass, entityId: string): boolean {
  const modes: string[] = hass.states[entityId]?.attributes?.hvac_modes || [];
  return modes.some((m) => m === "cool" || m === "dry" || m === "fan_only");
}

export function findValve(hass: Hass, idx: Index, climateId: string): string | undefined {
  const dev = hass.entities?.[climateId]?.device_id;
  if (!dev) return undefined;
  const siblings = idx.byDevice.get(dev) || [];
  return siblings.find((id) => {
    if (domain(id) !== "sensor") return false;
    const st = hass.states[id];
    if (!st || st.attributes?.unit_of_measurement !== "%") return false;
    const name = `${id} ${st.attributes?.friendly_name || ""}`;
    return VALVE_PATTERN.test(name) && !/battery|batterie|humid|feucht/i.test(name);
  });
}

export function valveFromAttributes(stateObj: any): number | undefined {
  if (!stateObj) return undefined;
  for (const key of VALVE_ATTRIBUTES) {
    const v = stateObj.attributes?.[key];
    if (v !== undefined && v !== null && !isNaN(Number(v))) return Number(v);
  }
  return undefined;
}

const normHeaters = (
  hass: Hass,
  idx: Index,
  list: (string | HeaterConfig)[]
): Heater[] =>
  list.map((h) => {
    const cfg: HeaterConfig = typeof h === "string" ? { entity: h } : h;
    const valve =
      cfg.valve === false ? undefined : cfg.valve || findValve(hass, idx, cfg.entity);
    return { entity: cfg.entity, valve };
  });

const normIndicators = (list: (string | IndicatorConfig)[] = []): Indicator[] =>
  list.map((i) => (typeof i === "string" ? { entity: i } : { ...i }));

const normExtra = (list: RoomConfig["extra"] = []) =>
  list.map((e) => (typeof e === "string" ? { entity: e } : e));

export function discoverRoom(
  hass: Hass,
  idx: Index,
  area: AreaInfo,
  config: CardConfig,
  override: RoomConfig = {}
): Room {
  const auto = config.auto_detect !== false;
  const ents = auto ? idx.byArea.get(area.area_id) || [] : [];
  const openingClasses = config.opening_classes || DEFAULT_OPENING_CLASSES;

  const areaTemp =
    area.temperature_entity_id && hass.states[area.temperature_entity_id]
      ? area.temperature_entity_id
      : undefined;
  const areaHum =
    area.humidity_entity_id && hass.states[area.humidity_entity_id]
      ? area.humidity_entity_id
      : undefined;

  const temperature =
    override.temperature ??
    (auto ? areaTemp ?? pickSensor(hass, idx, ents, "temperature", "humidity", true) : undefined);
  const humidity =
    override.humidity ??
    (auto ? areaHum ?? pickSensor(hass, idx, ents, "humidity", "temperature", true) : undefined);
  const co2 = override.co2 ?? (auto ? pickSensor(hass, idx, ents, "carbon_dioxide") : undefined);

  const climates = ents.filter((id) => domain(id) === "climate" && isUsable(hass, id));
  const heaters = override.heaters
    ? normHeaters(hass, idx, override.heaters)
    : normHeaters(
        hass,
        idx,
        climates.filter((id) => !isAirConditioner(hass, id))
      );
  const acs = override.climates ?? climates.filter((id) => isAirConditioner(hass, id));

  const fans =
    override.fans ?? ents.filter((id) => domain(id) === "fan" && isUsable(hass, id));
  const openings =
    override.openings ??
    ents.filter(
      (id) =>
        domain(id) === "binary_sensor" &&
        openingClasses.includes(dc(hass, id)) &&
        isUsable(hass, id)
    );

  const leaks =
    override.leaks ??
    (config.detect_leaks === false
      ? []
      : ents.filter((id) => domain(id) === "binary_sensor" && dc(hass, id) === "moisture" && isUsable(hass, id)));

  const covers =
    override.covers ??
    (config.detect_covers === false ? [] : pickCovers(hass, ents));

  return {
    id: area.area_id,
    name: override.name ?? area.name,
    icon: override.icon ?? area.icon ?? undefined,
    floorId: area.floor_id ?? undefined,
    temperature,
    humidity,
    co2,
    absoluteHumidity: override.absolute_humidity,
    heaters,
    climates: acs,
    fans,
    openings,
    covers,
    leaks,
    indicators: normIndicators(override.indicators),
    extra: normExtra(override.extra),
    thresholds: override.thresholds,
    metrics: override.metrics,
    iconTapAction: override.icon_tap_action,
  };
}

/**
 * Covers of an area. When some of them report a position (e.g. "Cover Time Based"
 * wrappers around simple up/down covers), only those are used to avoid duplicates.
 */
export function pickCovers(hass: Hass, ents: string[]): string[] {
  const list = ents.filter((id) => domain(id) === "cover" && isUsable(hass, id));
  const withPos = list.filter((id) => hass.states[id]?.attributes?.current_position !== undefined);
  return withPos.length ? withPos : list;
}

export function discover(
  hass: Hass,
  config: CardConfig,
  areas: AreaInfo[],
  noFloorName: string
): { groups: FloorGroup[]; extras: Room[] } {
  const idx = buildIndex(hass);
  const rooms = config.rooms || {};
  const include = config.include_areas;
  const exclude = new Set(config.exclude_areas || []);
  const incFloors = config.include_floors ? new Set(config.include_floors) : undefined;
  const excFloors = new Set(config.exclude_floors || []);

  let list = areas;
  if (include?.length) {
    const byId = new Map(areas.map((a) => [a.area_id, a]));
    list = include.map((id) => byId.get(id)).filter(Boolean) as AreaInfo[];
  }

  const result: Room[] = [];
  for (const area of list) {
    if (exclude.has(area.area_id)) continue;
    const ov = rooms[area.area_id] || {};
    if (ov.hide) continue;
    const floor = area.floor_id || "";
    if (incFloors && !incFloors.has(floor)) continue;
    if (excFloors.has(floor)) continue;
    const room = discoverRoom(hass, idx, area, config, ov);
    if (!room.temperature && !room.humidity && !room.co2) continue;
    if (room.metrics && !room.metrics.length) continue;
    result.push(room);
  }

  // Group by floor in the floor registry order (level first).
  // Keep the order of the floor registry (as arranged by the user).
  const floors: any[] = Object.values(hass.floors || {});
  const groups: FloorGroup[] = [];
  if (config.group_by_floor === false) {
    groups.push({ id: "_all", name: "", rooms: result });
  } else {
    for (const f of floors) {
      const r = result.filter((x) => x.floorId === f.floor_id);
      if (r.length) groups.push({ id: f.floor_id, name: f.name, icon: f.icon, rooms: r });
    }
    const rest = result.filter(
      (x) => !x.floorId || !floors.some((f) => f.floor_id === x.floorId)
    );
    if (rest.length) groups.push({ id: "_none", name: noFloorName, rooms: rest });
  }

  const extras: Room[] = (config.extras || []).map((e, i) => ({
    id: e.id || `extra_${i}`,
    name: e.name,
    icon: e.icon,
    temperature: e.temperature,
    humidity: e.humidity,
    co2: e.co2,
    absoluteHumidity: e.absolute_humidity,
    heaters: normHeaters(hass, idx, e.heaters || []),
    climates: e.climates || [],
    fans: e.fans || [],
    openings: e.openings || [],
    covers: e.covers || [],
    leaks: e.leaks || [],
    indicators: normIndicators(e.indicators),
    extra: normExtra(e.extra),
    thresholds: e.thresholds,
    metrics: e.metrics,
    iconTapAction: e.icon_tap_action,
  }));

  return { groups, extras };
}

let _areaRegPromise: Promise<Record<string, AreaInfo>> | undefined;
/** Area registry incl. temperature/humidity entity (not part of hass.areas). Shared by card and editor. */
export function loadAreaRegistry(hass: Hass): Promise<Record<string, AreaInfo>> {
  if (!_areaRegPromise) {
    _areaRegPromise = hass
      .callWS({ type: "config/area_registry/list" })
      .then((list: AreaInfo[]) => {
        const m: Record<string, AreaInfo> = {};
        (list || []).forEach((a) => (m[a.area_id] = a));
        return m;
      })
      .catch(() => {
        _areaRegPromise = undefined;
        return {};
      });
  }
  return _areaRegPromise!;
}

/** hass.areas merged with the registry details (if loaded). */
export function mergedAreas(hass: Hass, reg?: Record<string, AreaInfo>): AreaInfo[] {
  const areas: any[] = Object.values(hass.areas || {});
  return areas.map((a) => ({ ...a, ...(reg?.[a.area_id] || {}) }));
}

/** True when hass.areas lacks the per-area temperature/humidity entity. */
export function needsAreaRegistry(hass: Hass): boolean {
  const areas: any[] = Object.values(hass.areas || {});
  return areas.length > 0 && !areas.some((a) => "temperature_entity_id" in a);
}

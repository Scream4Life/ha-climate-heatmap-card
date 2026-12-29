import type { Metric, ThresholdStep } from "./types";

export const DEFAULT_THRESHOLDS: Record<Metric, ThresholdStep[]> = {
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

/** Celsius → Fahrenheit, rounded to whole degrees. */
const toF = (c: number) => Math.round((c * 9) / 5 + 32);

/** Default steps for a metric; temperature steps in °F when `fahrenheit` is set. */
export function defaultThresholds(metric: Metric, fahrenheit = false): ThresholdStep[] {
  const steps = DEFAULT_THRESHOLDS[metric];
  if (metric !== "temperature" || !fahrenheit) return steps;
  return steps.map((s) => (s.below === undefined ? s : { ...s, below: toF(s.below) }));
}

export const UNAVAILABLE_COLOR: [string, string] = ["#555555", "#888888"];

/** fan_mode → level (1..AC_LEVEL_MAX). "auto" is handled separately. */
export const DEFAULT_AC_LEVELS: Record<string, number> = {
  quiet: 1,
  silence: 1,
  "1": 2,
  low: 2,
  "2": 3,
  "3": 4,
  middle: 4,
  medium: 4,
  mid: 4,
  "4": 5,
  "5": 6,
  high: 6,
  max: 6,
  turbo: 6,
  powerful: 6,
};
export const DEFAULT_AC_LEVEL_MAX = 6;

/** hvac mode → RGB triple used for the AC indicator. */
export const MODE_RGB: Record<string, string> = {
  cool: "41,182,246",
  heat: "255,82,82",
  dry: "38,198,218",
  fan_only: "77,182,172",
  heat_cool: "171,71,188",
  auto: "255,213,79",
};

export const DEFAULT_OPENING_CLASSES = ["window", "door", "opening", "garage_door"];

export const VALVE_PATTERN = /valve|ventil|pi_heating|heating_demand|position/i;
export const VALVE_ATTRIBUTES = [
  "valve_position",
  "valve",
  "pi_heating_demand",
  "heating_demand",
  "valve_opening",
];

export const STRINGS: Record<string, Record<string, string>> = {
  de: {
    temperature: "Temperatur",
    humidity: "Feuchte",
    co2: "CO₂",
    other: "Sonstiges",
    no_floor: "Weitere Räume",
    no_rooms: "Keine Räume gefunden. Prüfe die Bereiche oder die Kartenkonfiguration.",
    window_warning: "Fenster offen, während geheizt oder gekühlt wird",
    target: "Solltemperatur",
    ventilate: "Lüften empfohlen",
    leak: "Wasser erkannt!",
    open: "offen",
    closed: "geschlossen",
    leak_dry: "trocken",
    leak_unknown: "Zustand unbekannt",
    inside: "innen",
    outside: "außen",
  },
  en: {
    temperature: "Temperature",
    humidity: "Humidity",
    co2: "CO₂",
    other: "Other",
    no_floor: "Other rooms",
    no_rooms: "No rooms found. Check your areas or the card configuration.",
    window_warning: "Window open while heating or cooling",
    target: "Target temperature",
    ventilate: "Ventilation recommended",
    leak: "Water detected!",
    open: "open",
    closed: "closed",
    leak_dry: "dry",
    leak_unknown: "state unknown",
    inside: "inside",
    outside: "outside",
  },
};

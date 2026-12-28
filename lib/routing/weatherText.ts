import type { WeatherAt } from "./types";

const PLAIN: Record<string, string> = {
  clearsky: "klar",
  fair: "heiter",
  partlycloudy: "teils bewölkt",
  cloudy: "bewölkt",
  fog: "Nebel",
};

/** "-2 °C, starker Schneefall, Wind 35 km/h" */
export function describeWeather({ temperature, windKmh, symbol }: WeatherAt) {
  const kind = symbol.includes("sleet")
    ? "Schneeregen"
    : symbol.includes("snow")
      ? "Schneefall"
      : symbol.includes("shower")
        ? "Schauer"
        : "Regen";
  const strength = symbol.startsWith("light")
    ? "leichter "
    : symbol.startsWith("heavy")
      ? "starker "
      : "";
  const sky =
    PLAIN[symbol] ??
    `${strength}${kind}${symbol.includes("thunder") ? " mit Gewitter" : ""}`;
  return `${temperature} °C, ${sky}, Wind ${windKmh} km/h`;
}

/** Winter road, fog or wind that matters to a truck. */
export const isRoughWeather = ({ temperature, windKmh, symbol }: WeatherAt) =>
  windKmh >= 60 ||
  /snow|sleet|thunder|fog/.test(symbol) ||
  (temperature <= 1 && /rain/.test(symbol));

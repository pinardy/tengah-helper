import { getJson, usePolled } from "./usePolled";

// NEA air quality via data.gov.sg (public, CORS-enabled, no key). Readings are
// regional; Tengah is in the west region.
const PSI_URL = "https://api-open.data.gov.sg/v2/real-time/api/psi";
const PM25_URL = "https://api-open.data.gov.sg/v2/real-time/api/pm25";
const REGION = "west";
const POLL_MS = 15 * 60_000; // readings update hourly

type RegionReadings = Record<string, number>;

interface PsiResponse {
  data: { items: { readings: { psi_twenty_four_hourly?: RegionReadings } }[] };
}

interface Pm25Response {
  data: { items: { readings: { pm25_one_hourly?: RegionReadings } }[] };
}

export type AirLevel = "good" | "moderate" | "unhealthy" | "very-unhealthy" | "hazardous";

export interface AirQuality {
  /** 24-hour PSI for the west region. */
  psi: number;
  /** 1-hour PM2.5 (µg/m³) for the west region; null if that feed is down. */
  pm25: number | null;
  level: AirLevel;
  label: string;
  advice: string;
  /** Worth interrupting the header for: PSI unhealthy or PM2.5 elevated. */
  hazy: boolean;
}

// NEA's 24-hour PSI bands and its advice for healthy persons.
const BANDS: { max: number; level: AirLevel; label: string; advice: string }[] = [
  { max: 50, level: "good", label: "Good", advice: "Normal activities." },
  { max: 100, level: "moderate", label: "Moderate", advice: "Normal activities." },
  {
    max: 200,
    level: "unhealthy",
    label: "Unhealthy",
    advice: "Cut back on long or strenuous outdoor exercise; keep windows closed.",
  },
  {
    max: 300,
    level: "very-unhealthy",
    label: "Very unhealthy",
    advice: "Avoid long or strenuous outdoor exercise; keep windows closed.",
  },
  {
    max: Infinity,
    level: "hazardous",
    label: "Hazardous",
    advice: "Stay indoors where you can; keep windows closed.",
  },
];

/** NEA's 1-hour PM2.5 bands (µg/m³): the quicker-moving haze indicator. */
export function pm25Band(pm25: number): string {
  if (pm25 <= 55) return "Normal";
  if (pm25 <= 150) return "Elevated";
  if (pm25 <= 250) return "High";
  return "Very high";
}

async function loadAirQuality(): Promise<AirQuality> {
  const [psiBody, pmBody] = await Promise.all([
    getJson<PsiResponse>(PSI_URL),
    getJson<Pm25Response>(PM25_URL).catch(() => null),
  ]);
  const psi = psiBody.data.items[0]?.readings.psi_twenty_four_hourly?.[REGION];
  if (typeof psi !== "number") throw new Error("no PSI reading");
  const pmRaw = pmBody?.data.items[0]?.readings.pm25_one_hourly?.[REGION];
  const pm25 = typeof pmRaw === "number" ? pmRaw : null;
  const band = BANDS.find((b) => psi <= b.max) ?? BANDS[BANDS.length - 1];
  return {
    psi,
    pm25,
    level: band.level,
    label: band.label,
    advice: band.advice,
    hazy: psi > 100 || (pm25 !== null && pm25 > 55),
  };
}

export function useAirQuality(): AirQuality | null {
  return usePolled(loadAirQuality, POLL_MS);
}

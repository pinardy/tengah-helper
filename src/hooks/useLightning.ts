import { distanceKm, HOME } from "../lib/geo";
import { getJson, usePolled } from "./usePolled";

// NEA lightning observations via data.gov.sg (public, CORS-enabled, no key).
const LIGHTNING_URL = "https://api-open.data.gov.sg/v2/real-time/api/weather?api=lightning";
const POLL_MS = 2 * 60_000;
/** NEA's own lightning-risk radius: strikes this close mean seek shelter. */
const NEAR_KM = 8;
const RECENT_MS = 20 * 60_000;

interface LightningReading {
  // The feed spells it "longtitude"; accept the correct spelling too.
  location?: { latitude?: string | number; longtitude?: string | number; longitude?: string | number };
  datetime?: string;
}

interface LightningResponse {
  data: { records: { item?: { readings?: LightningReading[] } }[] };
}

export interface LightningState {
  /** Strikes within 8 km of home in the last 20 minutes. */
  strikes: number;
  nearestKm: number;
}

async function loadLightning(): Promise<LightningState | null> {
  const body = await getJson<LightningResponse>(LIGHTNING_URL);
  const cutoff = Date.now() - RECENT_MS;
  let strikes = 0;
  let nearestKm = Infinity;
  for (const record of body.data.records ?? []) {
    for (const r of record.item?.readings ?? []) {
      const lat = Number(r.location?.latitude);
      const lng = Number(r.location?.longtitude ?? r.location?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const at = r.datetime ? new Date(r.datetime).getTime() : NaN;
      if (!Number.isNaN(at) && at < cutoff) continue;
      const km = distanceKm(HOME, { lat, lng });
      if (km > NEAR_KM) continue;
      strikes += 1;
      nearestKm = Math.min(nearestKm, km);
    }
  }
  return strikes > 0 ? { strikes, nearestKm } : null;
}

/** Recent lightning near home, or null when there is none (or no data). */
export function useLightning(): LightningState | null {
  return usePolled(loadLightning, POLL_MS);
}

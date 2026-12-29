import { getJson, usePolled } from "./usePolled";

// NEA 24-hour forecast via data.gov.sg (public, CORS-enabled, no key). It is
// split into ~6-hour periods with a forecast per region; Tengah is west.
const URL_24H = "https://api-open.data.gov.sg/v2/real-time/api/twenty-four-hr-forecast";
const REGION = "west";
const POLL_MS = 30 * 60_000;

interface DayForecastResponse {
  data: {
    records: {
      periods: {
        timePeriod: { start: string; end: string };
        regions: Record<string, { text: string } | undefined>;
      }[];
    }[];
  };
}

export interface WetPeriod {
  start: Date;
  end: Date;
  /** e.g. "Thundery Showers" */
  text: string;
}

async function loadWetPeriods(): Promise<WetPeriod[]> {
  const body = await getJson<DayForecastResponse>(URL_24H);
  const periods = body.data.records[0]?.periods ?? [];
  return periods
    .map((p) => ({
      start: new Date(p.timePeriod.start),
      end: new Date(p.timePeriod.end),
      text: p.regions[REGION]?.text ?? "",
    }))
    .filter(
      (p) =>
        !Number.isNaN(p.start.getTime()) &&
        !Number.isNaN(p.end.getTime()) &&
        /rain|shower|thundery/i.test(p.text),
    );
}

function hourLabel(d: Date): string {
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`;
}

function partOfDay(start: Date, now: Date): string {
  if (start <= now) return "now";
  const sameDay = start.toDateString() === now.toDateString();
  const h = start.getHours();
  if (h < 6) return sameDay ? "early this morning" : "early tomorrow morning";
  const part = h < 12 ? "morning" : h < 18 ? "afternoon" : "night";
  if (!sameDay) return `tomorrow ${part}`;
  return part === "night" ? "tonight" : `this ${part}`;
}

/**
 * "Thundery Showers this afternoon (12pm–6pm)" for the next wet period in the
 * west still ahead of us within ~18h, or null when it looks dry.
 */
export function umbrellaOutlook(periods: WetPeriod[] | null, now: Date): string | null {
  if (!periods) return null;
  const horizon = now.getTime() + 18 * 3600_000;
  const next = periods.find((p) => p.end > now && p.start.getTime() < horizon);
  if (!next) return null;
  const when = partOfDay(next.start, now);
  const window =
    when === "now"
      ? `until ${hourLabel(next.end)}`
      : `${when} (${hourLabel(next.start)}–${hourLabel(next.end)})`;
  return `${next.text} ${window}`;
}

export function useDayForecast(): WetPeriod[] | null {
  return usePolled(loadWetPeriods, POLL_MS);
}

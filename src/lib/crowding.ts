import type { NextBus } from "../../shared/lta-types";
import { minutesUntil } from "./time";

const RANK: Record<string, number> = { SEA: 0, SDA: 1, LSD: 2 };
/** Don't suggest waiting longer than this for a roomier bus. */
const MAX_EXTRA_WAIT_MINS = 15;

/**
 * When the next bus you can catch is crowded and a later one is roomier, say
 * so: "👥 crowded · seats in 9m". Null when there's nothing better to wait
 * for (the badge colours already show each bus's load).
 */
export function crowdHint(
  buses: (NextBus | undefined)[],
  now: Date,
  walkMins?: number,
): string | null {
  const catchable: { rank: number | undefined; mins: number }[] = [];
  for (const bus of buses) {
    const mins = minutesUntil(bus?.EstimatedArrival ?? "", now);
    if (mins === null || (walkMins != null && mins < walkMins)) continue;
    catchable.push({ rank: RANK[bus?.Load ?? ""] as number | undefined, mins });
  }
  const first = catchable[0];
  const firstRank = first?.rank;
  if (!first || firstRank === undefined || firstRank === 0) return null;

  const better = catchable
    .slice(1)
    .find(
      (b) =>
        b.rank !== undefined &&
        b.rank < firstRank &&
        b.mins - first.mins <= MAX_EXTRA_WAIT_MINS,
    );
  if (!better) return null;

  const what = better.rank === 0 ? "seats" : "more room";
  return firstRank === 2
    ? `👥 crowded · ${what} in ${better.mins}m`
    : `💺 seats in ${better.mins}m`;
}

import { useMemo } from "react";
import { LastUpdated } from "../components/LastUpdated";
import { Legend } from "../components/Legend";
import { PinnedCard } from "../components/PinnedCard";
import { PullToRefresh } from "../components/PullToRefresh";
import { StopCard } from "../components/StopCard";
import { NEARBY_STOPS } from "../config/stops";
import { useBusArrivals } from "../hooks/useBusArrivals";
import { useFavourites } from "../hooks/useFavourites";
import { useHomeStop } from "../hooks/useHomeStop";
import { useNow } from "../hooks/useNow";

interface Props {
  onSelectService: (serviceNo: string) => void;
  /** Rain now / rain likely — leave hints show ☔ instead of 🚶. */
  umbrella?: boolean;
  /** Next wet spell from the 24-hour forecast, e.g. "Showers this afternoon (12pm–6pm)". */
  outlook?: string | null;
}

export function HomeScreen({ onSelectService, umbrella, outlook }: Props) {
  const stopCodes = useMemo(() => NEARBY_STOPS.map((s) => s.code), []);
  const { data, lastUpdated, isFetching, error, refresh } = useBusArrivals(stopCodes);
  const { keys, toggle, isFavourite } = useFavourites();
  const { homeStop, selectHomeStop } = useHomeStop();
  const now = useNow();

  // Home stop first, the rest in config order.
  const orderedStops = useMemo(
    () => [
      ...NEARBY_STOPS.filter((s) => s.code === homeStop),
      ...NEARBY_STOPS.filter((s) => s.code !== homeStop),
    ],
    [homeStop],
  );

  return (
    <PullToRefresh onRefresh={refresh}>
      <LastUpdated
        lastUpdated={lastUpdated}
        now={now}
        isFetching={isFetching}
        error={error}
        onRefresh={() => void refresh()}
      />
      {outlook && (
        <p className="outlook-line" role="status">
          ☔ Bring an umbrella — {outlook}
        </p>
      )}
      <label className="home-stop-picker">
        <span>📍 Your stop</span>
        <select value={homeStop} onChange={(e) => selectHomeStop(e.target.value)}>
          {NEARBY_STOPS.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name} ({s.walkMins} min)
            </option>
          ))}
        </select>
      </label>
      <Legend />
      {keys.length === 0 && (
        <p className="pin-hint">Tip: tap ☆ next to a bus to pin it to the top.</p>
      )}
      <PinnedCard
        favouriteKeys={keys}
        data={data}
        now={now}
        umbrella={umbrella}
        onToggle={toggle}
        onSelectService={onSelectService}
      />
      {orderedStops.map((stop) => (
        <StopCard
          key={stop.code}
          stop={stop}
          arrivals={data[stop.code]}
          now={now}
          isHomeStop={stop.code === homeStop}
          connectionError={!!error}
          umbrella={umbrella}
          isFavourite={isFavourite}
          onToggleFavourite={toggle}
          onSelectService={onSelectService}
        />
      ))}
    </PullToRefresh>
  );
}

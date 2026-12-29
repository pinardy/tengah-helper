import { useState } from "react";
import { AroundScreen } from "./screens/AroundScreen";
import { DestinationsScreen } from "./screens/DestinationsScreen";
import { GoingHomeScreen } from "./screens/GoingHomeScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { useAirQuality } from "./hooks/useAirQuality";
import { AlertsContext, useArrivalAlerts } from "./hooks/useArrivalAlerts";
import { umbrellaOutlook, useDayForecast } from "./hooks/useDayForecast";
import { useForecast } from "./hooks/useForecast";
import { useLightning } from "./hooks/useLightning";
import { useNow } from "./hooks/useNow";
import { useRain } from "./hooks/useRain";
import { useTheme } from "./hooks/useTheme";
import { useTrafficIncidents } from "./hooks/useTrafficIncidents";
import { useTrainAlerts } from "./hooks/useTrainAlerts";

const THEME_ICON: Record<string, string> = { auto: "🌗", light: "☀️", dark: "🌙" };

type Tab = "home" | "return" | "destinations" | "around";

// Manifest shortcuts (long-press app icon) open the app with ?tab=...
function initialTab(): Tab {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab === "destinations" || tab === "return" || tab === "around" ? tab : "home";
}

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab);
  const rain = useRain();
  const forecast = useForecast();
  const trainAlert = useTrainAlerts();
  const incidents = useTrafficIncidents();
  const air = useAirQuality();
  const lightning = useLightning();
  const wetPeriods = useDayForecast();
  const alerts = useArrivalAlerts();
  const now = useNow(60_000);
  const outlook = umbrellaOutlook(wetPeriods, now);
  const { mode: themeMode, cycle: cycleTheme } = useTheme();

  // One weather pill: lightning nearby beats rain now, which beats a
  // rain-soon forecast.
  const weather = lightning
    ? {
        label: "⚡ Lightning",
        title: `${lightning.strikes} strike${lightning.strikes === 1 ? "" : "s"} within 8 km in the last 20 min (nearest ${lightning.nearestKm.toFixed(1)} km) — stay under shelter`,
      }
    : rain?.raining
    ? { label: "🌧️ Raining", title: `${rain.mm} mm in the last 5 min at ${rain.station}` }
    : forecast?.willRain
      ? { label: "🌦️ Rain likely", title: `${forecast.forecast} near ${forecast.area} (next 2h)` }
      : null;
  // Set when a bus number is tapped on the Nearby screen; the Destinations
  // screen scrolls to and highlights where that service goes.
  const [focusServiceNo, setFocusServiceNo] = useState<string | null>(null);

  const showServiceDestinations = (serviceNo: string) => {
    setFocusServiceNo(serviceNo);
    setTab("destinations");
  };

  const switchTab = (next: Tab) => {
    setFocusServiceNo(null);
    setTab(next);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>Tengah Helper</h1>
        <span className="app-sub">Parc Meadow</span>
        <div className="header-actions">
          {air?.hazy && (
            <span
              className="rain-pill haze-pill"
              title={`${air.label} air (west): 24h PSI ${air.psi}${
                air.pm25 !== null ? `, 1h PM2.5 ${air.pm25}` : ""
              }. ${air.advice}`}
            >
              😷 PSI {air.psi}
            </span>
          )}
          {weather && (
            <span className="rain-pill" title={weather.title}>
              {weather.label}
            </span>
          )}
          <button
            className="theme-toggle"
            onClick={cycleTheme}
            aria-label={`Theme: ${themeMode}. Tap to switch.`}
            title={`Theme: ${themeMode}`}
          >
            <span aria-hidden="true">{THEME_ICON[themeMode]}</span>
          </button>
        </div>
      </header>
      {trainAlert?.disrupted && (
        <div className="alert-banner" role="alert">
          ⚠️ Train disruption
          {trainAlert.lines.length > 0 && `: ${trainAlert.lines.join(", ")}`}
          {trainAlert.message && ` — ${trainAlert.message}`}
        </div>
      )}
      {alerts.fired && (
        <div className="bus-alert-banner" role="alert">
          <span>🔔 {alerts.fired}</span>
          <button onClick={alerts.dismiss} aria-label="Dismiss alert">
            ✕
          </button>
        </div>
      )}
      {lightning && (
        <div className="traffic-banner" role="status">
          ⚡ Lightning within {Math.max(1, Math.round(lightning.nearestKm))} km — wait under
          shelter, the walk to the stops is exposed
        </div>
      )}
      {incidents && incidents.length > 0 && (
        <div
          className="traffic-banner"
          role="status"
          title={incidents.map((i) => i.message).join("\n")}
        >
          🚧 {incidents[0].message}
          {incidents.length > 1 && ` (+${incidents.length - 1} more)`}
        </div>
      )}
      <main className="app-main">
        {tab === "home" && (
          <AlertsContext.Provider value={alerts}>
            <HomeScreen
              onSelectService={showServiceDestinations}
              umbrella={!!weather}
              outlook={outlook}
            />
          </AlertsContext.Provider>
        )}
        {tab === "return" && <GoingHomeScreen />}
        {tab === "destinations" && (
          <DestinationsScreen focusServiceNo={focusServiceNo} umbrella={!!weather} />
        )}
        {tab === "around" && <AroundScreen air={air} />}
      </main>
      <nav className="tab-bar" aria-label="Main">
        <button
          className={tab === "home" ? "tab active" : "tab"}
          aria-current={tab === "home" ? "page" : undefined}
          onClick={() => switchTab("home")}
        >
          <span className="tab-icon" aria-hidden="true">
            🚌
          </span>
          Nearby
        </button>
        <button
          className={tab === "return" ? "tab active" : "tab"}
          aria-current={tab === "return" ? "page" : undefined}
          onClick={() => switchTab("return")}
        >
          <span className="tab-icon" aria-hidden="true">
            🏠
          </span>
          Going Home
        </button>
        <button
          className={tab === "destinations" ? "tab active" : "tab"}
          aria-current={tab === "destinations" ? "page" : undefined}
          onClick={() => switchTab("destinations")}
        >
          <span className="tab-icon" aria-hidden="true">
            🧭
          </span>
          Destinations
        </button>
        <button
          className={tab === "around" ? "tab active" : "tab"}
          aria-current={tab === "around" ? "page" : undefined}
          onClick={() => switchTab("around")}
        >
          <span className="tab-icon" aria-hidden="true">
            🗺️
          </span>
          Around
        </button>
      </nav>
    </div>
  );
}

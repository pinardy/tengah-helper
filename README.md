# Tengah Helper

A personal PWA for Parc Meadow @ Tengah: live bus arrivals for nearby stops and
"best bus" recommendations to Jurong East, Bukit Batok, CBD, Lakeside, and
Beauty World. Powered by the LTA DataMall v3 BusArrival API via a Cloudflare
Pages Function proxy (LTA's API has no CORS support, and the proxy keeps your
AccountKey secret).

## One-time setup

1. **Get an LTA DataMall AccountKey** (free): register at
   <https://datamall.lta.gov.sg> → *Request for API Access*. The key arrives by
   email.
2. Copy `.dev.vars.example` to `.dev.vars` and paste your key.
3. `npm install`

## Local development

```sh
npm run build          # build once so wrangler has a dist/ to serve
npm run dev:functions  # terminal 1: Pages Function + static app on :8788
npm run dev            # terminal 2: Vite dev server (proxies /api to :8788)
```

Open the Vite URL for hot-reload development, or `http://localhost:8788` to
test the production build + service worker.

## Deploy to Cloudflare Pages (app + API)

```sh
npx wrangler login
npx wrangler pages project create tengah-helper
npx wrangler pages secret put LTA_ACCOUNT_KEY   # paste your key
npm run deploy
```

Then open `https://tengah-helper.pages.dev` on your phone and *Install app*
(Android Chrome) or *Share → Add to Home Screen* (iOS Safari).

## GitHub Pages (app only)

Every push to `main` triggers `.github/workflows/deploy.yml`, which builds the
app and publishes it to <https://pinardy.github.io/tengah-helper/>.

GitHub Pages is static-only, so that copy of the app calls the **Cloudflare**
API (`VITE_API_BASE`, default `https://tengah-helper.pages.dev`) — the
Cloudflare deployment above must exist for live data, and its function allows
CORS from `https://pinardy.github.io`. Set a `VITE_API_BASE` repository
variable if the Cloudflare project uses a different URL.

## Customising

- **Nearby stops**: `src/config/stops.ts`
- **Destinations & best buses**: `src/config/destinations.ts` — boarding
  directions were verified against businterchange.net (July 2026); stop 40451
  (Tengah Blvd, Blk 306B) is the outbound side for most services. If a route
  gets amended, edit this file.
- **Around-tab amenities**: `src/config/amenities.ts`
- **"Getting around Tengah" info** (JRL, car-lite, EV, road updates):
  `src/config/estateInfo.ts` — static facts from LTA's Parc Meadow travel
  guide; update the dates as the estate and the Jurong Region Line progress.

## Weather, haze and alerts

- **Haze**: a 😷 pill appears in the header when the west region's 24-hour PSI
  is above 100 or 1-hour PM2.5 is above 55; the Around tab always shows both
  readings (NEA via data.gov.sg, thresholds in `src/hooks/useAirQuality.ts`).
- **Umbrella outlook**: the Nearby tab shows the next wet spell for the west
  from NEA's 24-hour forecast.
- **Lightning**: a ⚡ pill and banner show when NEA records strikes within
  8 km of home in the last 20 minutes.
- **Crowding hints**: when the next bus you can catch is crowded and a roomier
  one is within 15 minutes, rows say so (e.g. "👥 crowded · seats in 9m").
- **Arrival alerts**: pin a bus, then tap "🔕 alert me" to get a one-shot
  buzz, sound and notification when it's time to leave (walk time + 2 min).
  Alerts only run while the app is open — the screen is kept awake while one
  is armed — and iOS Safari has no vibration.

## Notes

- Arrival data is never cached by the service worker (stale timings are worse
  than none); the Pages Function has a 15s edge cache to stay well within LTA
  rate limits.
- Weekday-only services (97e, 452, 453, 674, 871A) show no arrivals on
  weekends and public holidays — that's the schedule, not a bug. Singapore
  public holidays are listed in `src/config/holidays.ts` (update yearly).
- 2026 network changes (LTA, from 8 Mar 2026): Tengah's first town feeders
  **831G/831W** loop the estate from Tengah Int to serve the Parc Point
  neighbourhood centre (they appear live on the Nearby tab and under the
  "Parc Point / around Tengah" destination); services **97/97e** now originate
  at Tengah Int, so boarding there gives a better shot at a seat to the CBD.

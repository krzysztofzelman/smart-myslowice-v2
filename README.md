# Smart Mysłowice — City Dashboard

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite)](https://vitejs.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![.NET](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet)](https://dotnet.microsoft.com)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet)](https://leafletjs.com)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

**Smart Mysłowice** is a responsive dashboard aggregating real-time municipal data for Mysłowice, Poland: air quality, weather, water levels, AED locations, public toilets and waste collection points. The application is available in **Polish and English**.

🌐 **[smart-myslowice.pl](https://smart-myslowice.pl)**

**Project status:** an ongoing learning project. The backend runs on ASP.NET Core 10 (.NET 10). The former Express backend, public transport and the old AI assistant have been removed — transport and the assistant will be rebuilt from scratch. Production deployment (ASP.NET Core + static React frontend behind Nginx) is planned but not yet performed.

---

## Features

| Module | Description | Data source |
|---|---|---|
| Air quality | GIOŚ and Airly stations with PM2.5, PM10, CAQI index and 24-hour history charts (Chart.js) | [GIOŚ](https://powietrze.gios.gov.pl) + [Airly](https://airly.org) |
| Weather | Temperature, apparent temperature, humidity, wind, sunrise and sunset, with automatic day/dusk/night theme | [OpenWeatherMap](https://openweathermap.org) |
| Water levels | Leaflet map and IMGW station list with safe/warning/alarm classification and nearest-station geolocation | [IMGW](https://danepubliczne.imgw.pl) |
| AED locations | Map and list of 14 defibrillators with locations, availability hours, nearest-device geolocation and a 112 emergency call button | Static data |
| Public toilets | Municipal toilets with information about availability and fees | Static data |
| Recycling points | Municipal waste collection, medicines, electronic waste, batteries and textiles, grouped by category | Static data |

### Cross-cutting features

- Automatic light, dusk and dark themes based on sunrise and sunset, with manual switching available.
- Polish and English translations, browser language detection, preferences stored in `localStorage`, and dynamic SEO metadata.
- Leaflet maps with theme-adapted CartoDB layers and city boundaries from Nominatim.
- Installable PWA with a service worker using stale-while-revalidate and offline access to previously visited resources.
- Responsive desktop map/list layout and stacked mobile layout.
- Geolocation to find the nearest AED or water-level station using the Haversine formula.
- Automated tests: Vitest for the frontend and xUnit for the .NET API.

---

## Technology stack

| Layer | Technology | Version |
|---|---|---|
| UI | [React](https://react.dev) | ^19.0.0 |
| Bundler | [Vite](https://vitejs.dev) | ^6.3.0 |
| Language | [TypeScript](https://www.typescriptlang.org) | ^6.0.3 |
| Routing | [React Router](https://reactrouter.com) | ^7.15.0 |
| Maps | [Leaflet](https://leafletjs.com) + [react-leaflet](https://react-leaflet.js.org) | ^1.9.4 / ^5.0.0 |
| Charts | [Chart.js](https://www.chartjs.org) + [react-chartjs-2](https://react-chartjs-2.js.org) | ^4.5.1 / ^5.3.1 |
| Backend API | ASP.NET Core Web API, C# 14 | .NET 10 LTS |
| Backend tests | xUnit + `WebApplicationFactory` | .NET 10 |
| Frontend tests | [Vitest](https://vitest.dev) + [React Testing Library](https://testing-library.com) | ^4.1.5 / ^16.3.2 |
| Linter | [ESLint](https://eslint.org) (flat config) + [typescript-eslint](https://typescript-eslint.io) | ^10.3.0 / ^8.59.2 |
| Formatter | [Prettier](https://prettier.io) | ^3.8.3 |
| Git hooks | [Husky](https://typicode.github.io/husky) + [lint-staged](https://github.com/lint-staged/lint-staged) | ^9.1.7 / ^17.0.4 |
| Error monitoring | [Sentry](https://sentry.io) (optional) | ^10.52.0 |
| Styling | CSS Modules + CSS custom properties | — |
| Deployment (planned) | Nginx serving static `dist/` and proxying `/api` + `/health` to Kestrel | Ubuntu 22.04 |

---

## Local setup

Requirements: .NET 10 SDK, Node.js (24 or 26 recommended) and npm. The `global.json` file selects an installed 10.0 SDK even when .NET 11 is also present. The first package restore requires access to NuGet and the npm registry.

### Visual Studio Community 2026

1. Install the **ASP.NET and web development** workload. Make sure `node` and `npm` are on the PATH visible to the IDE.
2. Open **SmartMyslowice.slnx** from the repository root. Select **Debug**, the **SmartMyslowice.Api** startup project and the **Dashboard** launch profile.
3. Press **F5**. The Debug build runs `npm ci` if the local Vite package is missing. This profile starts the API and Vite. After the servers start, Vite opens the [dashboard](http://localhost:5173/). That is why `launchBrowser` is disabled in Visual Studio.
4. Set a breakpoint at `return service.GetAll();` in `Controllers/AedController.cs` and open the [AED page](http://localhost:5173/aed). Resume with **F5**. **Shift+F5** stops debugging. The external browser tab may remain open.

The **Api** profile starts only the .NET application. Do not start a second set of servers on the same ports. Vite uses `strictPort`. If a port is occupied, release it and restart the profile.

### Terminal mode

Run commands from the repository root. Choose one startup method.

```bash
dotnet run --project backend/SmartMyslowice.Api --launch-profile Dashboard
# Equivalent shortcut
npm --prefix frontend run dev:all
```

You can also run the processes separately: `npm --prefix frontend run dev` (Vite) and `dotnet run --project backend/SmartMyslowice.Api --launch-profile Api`. After lockfile changes, reinstall the dependencies using `npm --prefix frontend ci`.

On Windows, if the path contains `#`, the `vite-root.mjs` script creates a directory junction to `frontend` in the user's temporary directory. The Dashboard profile and npm scripts run Vite through `run-vite.mjs` with Node's `--preserve-symlinks` flag. This also loads Vite client files in `node_modules` through the junction. Setting `resolve.preserveSymlinks` in Vite alone does not affect how Node imports the Vite package.

## Architecture

| Local URL | Role |
|---|---|
| http://localhost:5173 | React + TypeScript with HMR and Vite proxy |
| http://127.0.0.1:5274 | Kestrel: `/api/*`, `/health` and [OpenAPI in Development](http://127.0.0.1:5274/openapi/v1.json) |

React sends relative requests. Vite proxies every `/api/*` route to ASP.NET Core on port 5274. All seven modules (`aed`, `water-level`, `air`, `air-history`, `eco`, `toilets`, `weather`) are implemented in ASP.NET Core; the only backend is .NET. The API does not serve the frontend — the production build of Vite (`dist/`) is meant to be served by Nginx, which also proxies `/api` and `/health` to Kestrel.

The AED controller obtains a singleton `AedService` with 14 locations via dependency injection. The DTO preserves the `AedLocation` contract from `frontend/src/types/api.ts`. The API uses built-in logging and ProblemDetails, and does not require a database. `/health` checks the API process itself.

Only in Development does the Dashboard profile enable `DashboardService`. One Node process runs Vite. Once it is running, it sends a readiness signal to .NET. The `ApplicationStarted` event allows the browser to open. Closing the input pipe after the API process exits stops Node, including when debugging is interrupted.

## Environment variables

API keys are optional. Backend keys are read by ASP.NET Core from `appsettings.json`, the API project's User Secrets in Development, and then environment variables. In Visual Studio, select **Manage User Secrets** on the API project. `frontend/.env.example` is the template for local `.env.local` (frontend `VITE_*` variables) and for backend environment variables. Keep only public configuration in the repository.

| Variable | Required | Source | Description |
|---|---|---|---|
| `OWM_API_KEY` | No (mock) | [OpenWeatherMap](https://openweathermap.org/api) | Current weather (backend) |
| `AIRLY_API_KEY` | No (no data) | [Airly](https://developer.airly.org) | Air quality and history (backend) |
| `VITE_SENTRY_DSN` | No | [Sentry](https://sentry.io) | Error monitoring (public in the browser) |
| `VITE_MAP_TILE_URL` | No | — | Optional custom map tile URL |
| `VITE_MAP_TILE_ATTRIBUTION` | No | — | Optional map tile attribution |

`VITE_*` variables are public in the browser. Never put API keys in `VITE_*` variables.

## Deployment (planned — not yet performed)

The target architecture is:

- Nginx serves the static Vite build (`frontend/dist`) and proxies `/api/*` and `/health` to Kestrel.
- ASP.NET Core runs as a service (for example a `systemd` unit).
- Production secrets are supplied by environment variables; they are never committed.
- Security headers (CSP compatible with the Leaflet tiles) and rate limiting are to be configured at the Nginx layer.

The former Express/PM2 deployment (`server.js`, `ecosystem.config.cjs`) has been removed. Deployment to the VPS has not been performed yet.

---

## Project structure

```
smart-myslowice/
├── SmartMyslowice.slnx
├── global.json
├── backend/
│   ├── SmartMyslowice.Api/         # Controllers, Services, Models, DTOs, Properties
│   └── SmartMyslowice.Tests/       # xUnit, WebApplicationFactory
├── frontend/
│   ├── public/                     # Static assets, PWA
│   │   ├── manifest.json           # PWA manifest
│   │   ├── sw.js                   # Service worker
│   │   ├── icon-*.svg              # PWA icons
│   │   └── robots.txt / sitemap.xml
│   ├── src/
│   │   ├── main.tsx                # Entry point
│   │   ├── App.tsx                 # Routing + layout
│   │   ├── index.css               # Global styles + themes
│   │   ├── ThemeContext.tsx         # Theme context
│   │   ├── i18n/                   # Internationalization
│   │   │   ├── translations.ts     # PL/EN dictionary
│   │   │   └── LanguageContext.tsx  # Provider + useLanguage hook
│   │   ├── types/api.ts            # TypeScript API types
│   │   ├── hooks/
│   │   │   ├── useFetch.ts         # Fetch with timeout and abort
│   │   │   └── useTheme.ts         # Automatic theme
│   │   ├── utils/
│   │   │   ├── geo.ts              # Haversine
│   │   │   └── waterStatus.ts      # Water-level classification
│   │   ├── data/
│   │   │   └── stationCoordinates.ts # Station coordinates (fallback)
│   │   ├── components/
│   │   │   ├── Header.tsx          # Header, language and theme switcher
│   │   │   ├── Nav.tsx             # Tab navigation
│   │   │   ├── Card.tsx            # Card component
│   │   │   ├── Badge.tsx           # Status badge component
│   │   │   ├── CityBorder.tsx      # City boundaries (Nominatim GeoJSON)
│   │   │   ├── WaterMap.tsx        # Leaflet water-level map
│   │   │   ├── AirHistoryModal.tsx # 24h chart modal
│   │   │   └── ErrorBoundary.tsx   # React error boundary
│   │   ├── pages/
│   │   │   ├── OverviewPage.tsx    # Overview
│   │   │   ├── AirPage.tsx         # Air quality
│   │   │   ├── AedPage.tsx         # AED locations
│   │   │   ├── WeatherPage.tsx     # Weather
│   │   │   ├── ToiletsPage.tsx     # Public toilets
│   │   │   ├── EcoPage.tsx         # Recycling points
│   │   │   └── WaterPage.tsx       # Water levels
│   │   └── tests/                  # Vitest tests
│   │       ├── setup.js
│   │       ├── useFetch.test.jsx
│   │       ├── Card.test.jsx
│   │       ├── Badge.test.jsx
│   │       ├── ErrorBoundary.test.jsx
│   │       ├── AedPage.test.jsx
│   │       └── AirPage.test.jsx
│   ├── dev-dashboard.mjs           # Vite dev server controlled by .NET Dashboard profile
│   ├── check-api.mjs               # HTTP API smoke comparison via Vite and Kestrel
│   ├── run-vite.mjs                # Vite launcher (junction safe)
│   ├── vite-root.mjs               # Windows junction helper
│   ├── run-tests.mjs               # Vitest launcher
│   ├── eslint.config.js            # ESLint v10 flat config
│   ├── vitest.config.js
│   ├── tsconfig.json               # Strict mode
│   ├── vite.config.js
│   ├── .env.example
│   └── package.json
├── .gitignore
├── package.json
├── LICENSE
└── README.md
```

---

## API endpoints

| Endpoint | Method | Source | Key | Cache | Description |
|---|---|---|---|---|---|
| `/api/air` | GET | GIOŚ + Airly | Optional | 30 min | Sensors within 20 km of Mysłowice |
| `/api/air-history` | GET | Airly | Optional | — | PM2.5/PM10 history (`?installationId=`) |
| `/api/weather` | GET | OpenWeatherMap | Optional | — | Current weather in Mysłowice |
| `/api/water-level` | GET | IMGW | No | 15 min | Hydrological stations within 50 km |
| `/api/water-level/analysis` | GET | — | No | — | Status/trend/change classification |
| `/api/aed` | GET | Static | No | — | 14 AED locations |
| `/api/toilets` | GET | Static | No | — | Public toilets with availability and fees |
| `/api/eco` | GET | Static | No | — | Recycling points |

Public transport endpoints and the AI assistant endpoint were removed; both features will be rebuilt from scratch.

---

## Tests

```bash
dotnet restore
dotnet build
dotnet test
npm --prefix frontend run build
npm --prefix frontend test -- --run

# While the Dashboard profile is running
npm --prefix frontend run check:api
```

xUnit covers the AED contract, health, OpenAPI, ProblemDetails, air-quality logic, air-quality history and water levels. There are no unit tests yet for Weather, Eco and Toilets. The `check:api` script checks that `/@vite/client`, `/@vite/env` and `/src/main.tsx` return JavaScript, verifies AED response bytes via .NET and Vite, and exercises the remaining `/api/*` routes (including `air`, `air-history`, `water-level`, `eco`, `toilets`, `weather`). All API responses must come from Kestrel; there is no Express server. The script requires the Dashboard profile running and network access (IMGW/GIOŚ/Airly).

The following describes the Vitest suites. Verify current results using the commands above.

| File | Tests | Scope |
|---|---|---|
| `useFetch.test.jsx` | 6 | Fetch hook: loading, data, errors, timeout, cleanup |
| `Card.test.jsx` | 5 | Rendering, accents, classes |
| `Badge.test.jsx` | 3 | Content, variants, CSS classes |
| `ErrorBoundary.test.jsx` | 3 | Error handling, fallback |
| `AedPage.test.jsx` | 1 | AED page rendering |
| `AirPage.test.jsx` | 2 | Air-quality page rendering |

---

## Security

- **Secrets** — `.env`, `secrets.json`, `appsettings.*.local.json` and certificates are ignored by `.gitignore`; API keys are read only by the backend.
- **Errors** — in Production, unhandled errors return ProblemDetails without exception details.
- **Rate limiting and security headers** — the old Express server provided Helmet CSP and rate limiting. They are not implemented in ASP.NET Core; they must be configured at the Nginx layer during deployment (planned), keeping the CSP compatible with Leaflet map tiles (`tile.openstreetmap.org`, `basemaps.cartocdn.com`, `nominatim.openstreetmap.org`).
- **SSL** — Let's Encrypt (planned at deployment).

---

## Data sources

| Source | Data | Licence |
|---|---|---|
| [GIOŚ](https://powietrze.gios.gov.pl) | Air quality | Open public data |
| [Airly](https://developer.airly.org) | Air quality (API) | Developer API |
| [OpenWeatherMap](https://openweathermap.org) | Weather | CC BY-SA 4.0 |
| [IMGW-PIB](https://danepubliczne.imgw.pl) | Water levels | Open public data |
| [OpenStreetMap](https://www.openstreetmap.org) | City boundaries, map basemap | ODbL |
| [CartoDB](https://carto.com/attributions) | Map tiles | CC BY |

---

## Contributing

### Possible future improvements

- **TypeScript** — convert remaining `.jsx` files to `.tsx`.
- **Transport** — recreate the GTFS/GTFS-RT module from scratch.
- **AI assistant** — recreate from scratch.
- **Optimization** — lazy-load CityBorder.
- **PWA** — extend offline caching.
- **Tests** — add coverage for WeatherPage, ToiletsPage, EcoPage and WaterPage.

### Getting started

```bash
git clone https://github.com/krzysztofzelman/smart-myslowice-v2.git
cd smart-myslowice-v2/frontend
npm ci
npm run dev:all

# Before submitting a PR:
npm run lint && npm test -- --run && npx tsc --noEmit
```

---

## License

MIT — see [LICENSE](LICENSE).

External data is subject to the separate licences of their providers (see [Data sources](#data-sources)).

---

## About

A city dashboard aggregating open public data for Mysłowice. An educational project combining React 19, Vite 6 and TypeScript 6 with ASP.NET Core 10 and planned Nginx deployment on Ubuntu.

**[smart-myslowice.pl](https://smart-myslowice.pl)** — your city, one click away.

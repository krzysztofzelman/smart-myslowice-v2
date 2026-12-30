# Smart Mysłowice — City Dashboard

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite)](https://vitejs.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![.NET](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet)](https://dotnet.microsoft.com)
[![Express](https://img.shields.io/badge/Express-5-000?logo=express)](https://expressjs.com)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet)](https://leafletjs.com)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

**Smart Mysłowice** is a responsive dashboard aggregating real-time municipal data for Mysłowice, Poland: air quality, weather, water levels, AED locations, public toilets and waste collection points. The application is available in **Polish and English**.

🌐 **[smart-myslowice.pl](https://smart-myslowice.pl)**

**Project status:** an ongoing learning project. The backend is being migrated incrementally from Express to ASP.NET Core Web API (.NET 10); both backends still run in parallel. Local changes are not automatically deployed to production.

---

## Features

| Module | Description | Data source |
|---|---|---|
| Air quality | GIOŚ and Airly stations with PM2.5, PM10, CAQI index and 24-hour history charts (Chart.js) | [GIOŚ](https://powietrze.gios.gov.pl) + [Airly](https://airly.org) |
| Weather | Temperature, humidity, wind, apparent temperature, pressure, UV, sunrise and sunset, with automatic day/dusk/night theme | [OpenWeatherMap](https://openweathermap.org) |
| Water levels | Leaflet map and IMGW station list with safe/warning/alarm classification and nearest-station geolocation | [IMGW](https://danepubliczne.imgw.pl) |
| AED locations | Map and list of 14 defibrillators with locations, availability hours, nearest-device geolocation and a 112 emergency call button | Static data |
| Public toilets | Municipal toilets with information about fees and access | Static data |
| Recycling points | Municipal waste collection, medicines, electronic waste, batteries and textiles, grouped by category | Static data |
| AI assistant | Chat widget that understands natural-language questions about modules; works offline using rules or with an LLM (OpenAI/Anthropic/Ollama) | Rules engine + optional LLM |

### Cross-cutting features

- Automatic light, dusk and dark themes based on sunrise and sunset, with manual switching available.
- Polish and English translations, browser language detection, preferences stored in `localStorage`, and dynamic SEO metadata.
- Leaflet maps with theme-adapted CartoDB layers and city boundaries from Nominatim.
- Installable PWA with a service worker using stale-while-revalidate and offline access to previously visited resources.
- Responsive desktop map/list layout and stacked mobile layout.
- Geolocation to find the nearest AED or water-level station using the Haversine formula.
- Helmet CSP and X-Frame-Options headers; rate limiting (60/min for the API, 200/min overall).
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
| Local API | ASP.NET Core Web API, C# 14, xUnit | .NET 10 LTS |
| Express | [Express](https://expressjs.com) | ^5.2.1 |
| Security | [Helmet](https://helmetjs.github.io) + [express-rate-limit](https://express-rate-limit.mintlify.app) | ^8.2.0 / ^8.5.2 |
| Tests | [Vitest](https://vitest.dev) + [React Testing Library](https://testing-library.com) | ^4.1.5 / ^16.3.2 |
| Linter | [ESLint](https://eslint.org) (flat config) + [typescript-eslint](https://typescript-eslint.io) | ^10.3.0 / ^8.59.2 |
| Formatter | [Prettier](https://prettier.io) | ^3.8.3 |
| Git hooks | [Husky](https://typicode.github.io/husky) + [lint-staged](https://github.com/lint-staged/lint-staged) | ^9.1.7 / ^17.0.4 |
| Error monitoring | [Sentry](https://sentry.io) (optional) | ^10.52.0 |
| Process manager | [PM2](https://pm2.keymetrics.io) | ^5.x |
| Reverse proxy | [Nginx](https://nginx.org) + Certbot (SSL) | Ubuntu 22.04 |
| Styling | CSS Modules + CSS custom properties | — |

---

## Local setup

Requirements: .NET 10 SDK, Node.js (24 or 26 recommended) and npm. The `global.json` file selects an installed 10.0 SDK even when .NET 11 is also present. The first package restore requires access to NuGet and the npm registry.

### Visual Studio Community 2026

1. Install the **ASP.NET and web development** workload. Make sure `node` and `npm` are on the PATH visible to the IDE.
2. Open **SmartMyslowice.slnx** from the repository root. Select **Debug**, the **SmartMyslowice.Api** startup project and the **Dashboard** launch profile.
3. Press **F5**. The Debug build runs `npm ci` if the local Vite package is missing. This profile starts the API, Express and Vite. After the servers start, Vite opens the [dashboard](http://localhost:5173/). That is why `launchBrowser` is disabled in Visual Studio.
4. Set a breakpoint at `return service.GetAll();` in `Controllers/AedController.cs` and open the [AED page](http://localhost:5173/aed). Resume with **F5**. **Shift+F5** stops debugging. The external browser tab may remain open.

The **Api** profile starts only the .NET application. Do not start a second set of servers on the same ports. Vite uses `strictPort`. If a port is occupied, release it and restart the profile.

### Terminal mode

Run commands from the repository root. Choose one startup method.

```bash
dotnet run --project backend/SmartMyslowice.Api --launch-profile Dashboard
# Equivalent shortcut
npm --prefix frontend run dev:all
```

You can also run the processes separately: `npm --prefix frontend run dev` (Vite), `npm --prefix frontend run dev:api` (Express) and `dotnet run --project backend/SmartMyslowice.Api --launch-profile Api`. After lockfile changes, reinstall the dependencies using `npm --prefix frontend ci`.

On Windows, if the path contains `#`, the `vite-root.mjs` script creates a directory junction to `frontend` in the user's temporary directory. The Dashboard profile and npm scripts run Vite through `run-vite.mjs` with Node's `--preserve-symlinks` flag. This also loads Vite client files in `node_modules` through the junction. Setting `resolve.preserveSymlinks` in Vite alone does not affect how Node imports the Vite package.

## Architecture and API migration

| Local URL | Role |
|---|---|
| http://localhost:5173 | React + TypeScript with HMR and Vite proxy |
| http://127.0.0.1:5274 | Kestrel, `GET /api/aed`, [health](http://127.0.0.1:5274/health) and [OpenAPI in Development](http://127.0.0.1:5274/openapi/v1.json) |
| http://localhost:3001 | Express, dynamically loading `frontend/api/*.js` |

React sends relative requests. Vite proxies selected routes to .NET and the remaining `/api/*` requests to Express. The React route `/aed` displays the AED page.

| Modules | Local migration status |
|---|---|
| `aed`, `water-level`, `air`, `air-history`, `eco`, `toilets` | Proxy rules direct requests to ASP.NET Core |
| `weather` | DTOs, models and conversion methods are being implemented; the route remains in Express |
| `ai-assistant`, remaining routes | Express; public transport routes remain disabled |

The AED controller obtains a singleton `AedService` with 14 locations via dependency injection. The DTO preserves the `AedLocation` contract from `frontend/src/types/api.ts`. The API uses built-in logging and ProblemDetails, and does not require a database. `/health` checks the API process itself.

Only in Development does the Dashboard profile enable `DashboardService`. One Node process runs Express and Vite. Once both are running, it sends a readiness signal to .NET. The `ApplicationStarted` event allows the browser to open. Closing the input pipe after the API process exits stops Node, including when debugging is interrupted.

**Migration scope:** Vite traffic. Production `frontend/server.js` and internal AI assistant calls still use JavaScript, including `api/aed.js`. Keep both AED datasets consistent until those consumers are switched over.

Next steps: complete the weather migration, verify API-key configuration and migration tests, and then decide whether to migrate the assistant and transport routes.

Before each migration, record the JavaScript contract and failure cases. Add the controller and xUnit tests, compare responses, and only then place a precise proxy rule before the catch-all rule. Update `check-api.mjs` and check the React page. The proxy rule can be rolled back while the Express handler remains available.

## Environment variables

API keys are optional. For local development, copy `frontend/.env.example` to `frontend/.env.local` if integrations are needed. Do not overwrite an existing file. `VITE_*` variables are public in the browser. Production Express uses `frontend/.env`.

.NET reads `appsettings.json`, the API project's User Secrets in Development, and then environment variables. In Visual Studio, select **Manage User Secrets** on the API project. AED does not require secrets. Keep only public configuration in the repository.

| Variable | Required | Source | Description |
|---|---|---|---|
| `OWM_API_KEY` | No (mock) | [OpenWeatherMap](https://openweathermap.org/api) | Current weather |
| `AIRLY_API_KEY` | No (mock) | [Airly](https://developer.airly.org) | Air quality |
| `VITE_SENTRY_DSN` | No | [Sentry](https://sentry.io) | Error monitoring |
| `AI_API_KEY` | No (rules) | OpenAI / Anthropic | AI assistant (LLM) |
| `AI_MODEL` | No | — | For example, `gpt-4`, `claude-3-haiku` |
| `AI_API_URL` | No | — | LLM endpoint |
| `API_DEV_PORT` | No | Local | Express port in Development (default 3001) |
| `PORT` | No | — | Express port (default 3001) |

---

## Deployment (VPS Ubuntu 22.04)

```bash
# On the server
cd /var/www/smart-myslowice/frontend
git pull
npm install
npm run build
pm2 restart smart-myslowice
```

Detailed instructions: **[frontend/DEPLOY.md](frontend/DEPLOY.md)**

| Component | Details |
|---|---|
| Process manager | PM2 (fork mode, 1 instance, max 512 MB) |
| Reverse proxy | Nginx (ports 80/443 → 3001) |
| SSL | Let's Encrypt (Certbot) |
| Domain | [smart-myslowice.pl](https://smart-myslowice.pl) |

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
│   ├── api/                        # API endpoints (Node.js ESM)
│   │   ├── aed.js                  # AED (static)
│   │   ├── ai-assistant.js         # AI assistant (rules + LLM)
│   │   ├── air.js                  # Air quality (GIOŚ + Airly)
│   │   ├── air-history.js          # 24h history (Airly)
│   │   ├── eco.js                  # Recycling points (static)
│   │   ├── toilets.js              # Toilets (static)
│   │   ├── transit-stops.js        # GTFS stops (disabled)
│   │   ├── transit-vehicles.js     # GTFS-RT vehicles (disabled)
│   │   ├── water-level.js          # Water levels (IMGW)
│   │   └── weather.js              # Weather (OpenWeatherMap)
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
│   │   │   ├── translations.ts     # PL/EN dictionary (200+ keys)
│   │   │   └── LanguageContext.tsx  # Provider + useLanguage hook
│   │   ├── types/api.ts            # TypeScript types
│   │   ├── hooks/
│   │   │   ├── useFetch.ts         # Fetch with timeout and abort
│   │   │   ├── useTheme.ts         # Automatic theme
│   │   │   └── useAIAssistant.ts   # Assistant communication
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
│   │   │   ├── AIAssistant.tsx     # AI assistant chat
│   │   │   └── ErrorBoundary.tsx   # React error boundary
│   │   ├── pages/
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
│   │       ├── AirPage.test.jsx
│   │       ├── AIAssistant.test.tsx
│   │       └── api/
│   │           └── ai-assistant.test.js
│   ├── server.js                   # Production Express server
│   ├── dev-dashboard.mjs           # Express + Vite controlled by .NET
│   ├── check-api.mjs               # HTTP API comparison
│   ├── dev-api-server.mjs          # Local API server (dev)
│   ├── ecosystem.config.cjs        # PM2 configuration
│   ├── eslint.config.js            # ESLint v10 flat config
│   ├── tsconfig.json               # Strict mode
│   ├── vite.config.js
│   ├── vitest.config.js
│   ├── DEPLOY.md                   # Deployment instructions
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
| `/api/aed` | GET | Static | No | — | 14 AED locations |
| `/api/toilets` | GET | Static | No | — | Public toilets with availability and fees |
| `/api/eco` | GET | Static | No | — | Recycling points |
| `/api/ai-assistant` | POST | Rules + LLM | Optional | IP rate 10/min | Natural-language AI assistant |
| `/api/transit-stops` | GET | GTFS | No | 24h | **Disabled (HTTP 410)** |
| `/api/transit-vehicles` | GET | GTFS-RT | No | 15s | **Disabled (HTTP 410)** |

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

xUnit covers the AED contract, health, OpenAPI, ProblemDetails, air-quality logic, air-quality history and water levels. The `check:api` script checks whether `/@vite/client`, `/@vite/env` and `/src/main.tsx` return JavaScript. It also compares AED response bytes across Node, .NET and Vite and checks other routes. It requires IMGW access for the first water-level read. If Express uses a non-default port, set `API_DEV_PORT` in the script's environment.

The following describes the Vitest suites. Verify current results using the commands above.

| File | Tests | Scope |
|---|---|---|
| `useFetch.test.jsx` | 6 | Fetch hook: loading, data, errors, timeout, cleanup |
| `Card.test.jsx` | 5 | Rendering, accents, classes |
| `Badge.test.jsx` | 3 | Content, variants, CSS classes |
| `ErrorBoundary.test.jsx` | 3 | Error handling, fallback |
| `AedPage.test.jsx` | 1 | AED page rendering |
| `AirPage.test.jsx` | 1 | Air-quality page rendering |
| `AIAssistant.test.tsx` | 10 | UI, message submission, responses, accessibility |
| `api/ai-assistant.test.js` | 14 | Validation, intents, rate limiting |

---

## Security

- **Helmet** — CSP, X-Frame-Options and X-Content-Type-Options headers.
- **Rate limiting** — 60 API requests/min, 200/min overall.
- **Express** — 10 KB JSON request body limit.
- **npm audit** — run to check the current dependency status.
- **.env** — protected by `.gitignore` and `chmod 600` on the server.
- **SSL** — Let's Encrypt with automatic renewal.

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
| [GZM Transport](https://www.metropoliaztm.pl) | GTFS (disabled) | Open data |

---

## Contributing

### Possible future improvements

- **TypeScript** — convert remaining `.jsx` files to `.tsx`.
- **Transport** — restore GTFS-RT (currently returns 410).
- **Optimization** — lazy-load CityBorder (155 KB GeoJSON).
- **PWA** — extend offline caching.
- **Tests** — add coverage for WeatherPage, ToiletsPage, EcoPage and WaterPage.
- **AI assistant** — add intents for transport, events and landmarks.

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

External data is subject to the separate licences of its providers (see [Data sources](#data-sources)).

---

## About

A city dashboard aggregating open public data for Mysłowice. An educational project combining React 19, Vite 6 and TypeScript 6 with ASP.NET Core, Express and VPS deployment on Ubuntu with PM2 and Nginx.

**[smart-myslowice.pl](https://smart-myslowice.pl)** — your city, one click away.

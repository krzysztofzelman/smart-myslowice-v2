# Audyt przedwdrożeniowy — Smart Mysłowice v2 (migracja Express → ASP.NET Core)

> Audyt wyłącznie w trybie odczytu. Nie modyfikowano ani nie usuwano plików, nie instalowano zależności, nie wykonywano commitów/push i nie łączono się z VPS.
> Data: 2026-12-31.

---

## 1. Podsumowanie wykonawcze

Migracja **7 modułów backendu do ASP.NET Core 10 jest w kodzie ukończona**: `aed`, `water-level`, `air`, `air-history`, `eco`, `toilets`, `weather` mają kontrolery, serwisy, modele i DTO, a `vite.config.js` kieruje ich ruch do Kestrela (port 5274). **Pogoda była migrowana jako ostatnia** (commit `23314f2`).

Repozytorium **nie jest jednak spójne z tym stanem**: `README.md`, `check-api.mjs` i `DEPLOY.md` wciąż opisują pogodę (i częściowo toalety/eko) jako „obsługiwane przez Express", a produkcyjny `server.js` + `ecosystem.config.cjs` + cały katalog `frontend/api/*.js` nadal istnieją jako backend Express. Do tego doszło do **dryfu danych statycznych** między wersją JS a C# (najpoważniej w toaletach — utrata informacji `paid`).

Nie stwierdzono wycieku sekretów. Gotowość do publikacji jest **częściowa**: brak plików wdrożeniowych dla nowego stacku (Dockerfile/publish/systemd/nginx), a zabezpieczenia produkcyjnego Expressa (Helmet/CSP + rate limiting) nie mają jeszcze odpowiednika po stronie ASP.NET + Nginx.

---

## 2. Stan migracji (potwierdzony w kodzie)

| Moduł | Kontroler ASP.NET | Reguła proxy w `vite.config.js` | Status |
|---|---|---|---|
| `/api/aed` | `AedController` | ✅ → 5274 | Zmigrowany (14 pkt, identyczne z JS) |
| `/api/water-level` (+`/analysis`) | `WaterLevelController` | ✅ → 5274 | Zmigrowany |
| `/api/air` | `AirQualityController` | ✅ → 5274 | Zmigrowany |
| `/api/air-history` | `AirHistoryController` | ✅ → 5274 | Zmigrowany |
| `/api/eco` | `EcoController` | ✅ → 5274 | Zmigrowany (**dane inne niż JS**) |
| `/api/toilets` | `ToiletController` | ✅ → 5274 | Zmigrowany (**dane inne + utrata `paid`**) |
| `/api/weather` | `WeatherController` | ✅ → 5274 | Zmigrowany (najnowszy commit) |
| `/api/ai-assistant` | — | ❌ → Express | **Poza zakresem** (do odtworzenia) |
| `/api/transit-stops` / `-vehicles` | — | ❌ → Express | **Poza zakresem**, zwracają 410 |

---

## 3. Pozostałości backendu Express

Kompletny, działający backend Express nadal istnieje i jest **nieodróżnialny** w repo od tego sprzed migracji:

1. **`frontend/server.js`** — produkcyjny serwer Express. Serwuje `dist/` **oraz dynamicznie ładuje wszystkie pliki `api/*.js`** (czyli nadal wystawia `/api/aed`, `/api/air`, … obok ASP.NET). To centralna pozostałość.
2. **`frontend/api/*.js`** — 10 handlerów Express:
   - 7 zmigrowanych (`aed.js`, `air.js`, `air-history.js`, `eco.js`, `toilets.js`, `water-level.js`, `weather.js`) — w dev są martwe (proxy → Kestrel), ale w produkcji `server.js` nadal je serwuje.
   - 3 niezmigrowane: `ai-assistant.js` (aktywny), `transit-stops.js`, `transit-vehicles.js` (obydwa zwracają 410).
3. **`frontend/dev-api-server.mjs`** — deweloperski serwer Express (wciąż potrzebny w dev dla `ai-assistant` i `transit`).
4. **`frontend/dev-dashboard.mjs`** — orkiestrator Express + Vite dla profilu „Dashboard" (tylko dev).
5. **`frontend/ecosystem.config.cjs`** — konfiguracja PM2 dla produkcyjnego `server.js`.
6. **`frontend/DEPLOY.md`** — instrukcja wdrożenia wyłącznie dla Express + PM2 + Nginx→3001 (nieaktualna dla nowego stacku).

---

## 4. Zależności npm i skrypty

**Zależności produkcyjne związane tylko z Expressem** (do usunięcia po wycofaniu `server.js`):
- `express`, `express-rate-limit`, `helmet`, `dotenv` (`dotenv` importuje wyłącznie `server.js`).

**DevDependencies związane tylko z transportem (nieużywanym, 410):**
- `adm-zip`, `gtfs-realtime-bindings` — importowane tylko przez `transit-stops.js`/`transit-vehicles.js`.

**Prawdopodobnie nieużywane:** `concurrently` (nie występuje w żadnym skrypcie; tylko w `package-lock.json`).

**Skrypty — kluczowe:**
- `start` → `node server.js` — **to jest skrypt produkcyjny Expressa** (należy usunąć/zastąpić).
- `dev:all` → `dotnet run ... --launch-profile Dashboard` — poprawnie łączy .NET + Express + Vite (dev).
- `build` → `vite build` — OK, zostaje.
- `check:api` → `node check-api.mjs` — **aktualnie wadliwy** (patrz §10.1).

---

## 5. Analiza wskazanych plików

### `frontend/server.js`
Poprawny serwer produkcyjny Express, ale cały jego sens znika po migracji: serwuje statyki (`dist`) **oraz** `/api/*` z `api/*.js`. Zawiera też Helmet CSP (z listą kafelków OSM/Carto/Nominatim/OpenWeather/Airly) i rate limiting (60/min API, 200/min ogólny). **Te zabezpieczenia nie mają odpowiednika w ASP.NET** (patrz §10.4). SPA-fallback (`sendFile index.html` dla każdej ścieżki) maskuje prawdziwe 404.

### `frontend/api/`
10 plików — stan opisany w §3. Zmigrowane handler-y to martwy kod w dev i duplikat w produkcji.

### `vite.config.js`
- Reguły proxy dla 7 modułów → `127.0.0.1:5274`, catch-all `/api` → `localhost:3001` (Express dev). Kolejność poprawna.
- **Wada kosmetyczna:** na końcu pliku (linia 46) jest zbłąkany znak `6` po `}));` — syntaktycznie nieszkodliwy (wyrażenie), ale ewidentnie przypadkowy.
- Formatowanie niejednolite (wcięcia), nieblokujące.

### `DashboardService.cs`
Poprawny `IHostedService`: w trybie Development (gdy `Dashboard:Enabled`) startuje `node --preserve-symlinks run-vite.mjs dev-dashboard.mjs`, czeka na sygnał `DASHBOARD_READY`, po `ApplicationStarted` otwiera przeglądarkę, a przy `StopAsync` zamyka pipe. Dobrze rozwiązany problem życia procesów przy `Shift+F5`. Zostaje.

---

## 6. Odwołania do niezmigrowanych endpointów

**Frontend nadal realnie wywołuje `/api/ai-assistant`:**
- `src/components/AIAssistant.tsx` (renderowany w `App.tsx`),
- `src/hooks/useAIAssistant.ts` (`fetch('/api/ai-assistant', { method: 'POST' })`).

**Transport jest w pełni martwy w UI** (brak strony Transit, brak fetch do transit w `src/`), ale pozostały:
- typy `TransitVehicle`/`TransitStop` w `src/types/api.ts` (martwy kod),
- handler-y `transit-stops.js`/`transit-vehicles.js` (410).

**Asystent AI w produkcji zależy od Expressa podwójnie:** `ai-assistant.js` wywołuje wewnętrznie `/api/air`, `/api/aed`, `/api/weather`, `/api/toilets`, `/api/eco`, `/api/water-level` przez `http://localhost:${API_DEV_PORT}` (w `server.js` ustawiane na `PORT`=3001). Wycofanie Expressa bez decyzji o asystencie = zepsuty czat.

---

## 7. Konfiguracja Visual Studio

- `SmartMyslowice.slnx` — poprawnie zawiera oba projekty .NET + folder „Frontend" z plikami narzędziowymi.
- `launchSettings.json` — profile **Dashboard** (startuje .NET + Express + Vite; `Dashboard__Enabled=true`) i **Api** (tylko .NET). Poprawne.
- `SmartMyslowice.Api.csproj` — `net10.0`, `UserSecretsId` ustawiony, target `RestoreDashboard` uruchamia `npm ci` tylko przy braku `node_modules/vite` (Debug). OK.
- `global.json` — SDK `10.0.100`, `rollForward: latestFeature`. OK.

Konfiguracja VS jest **poprawna i gotowa**. Nic tu nie wymaga zmiany poza ewentualną aktualizacją dokumentacji.

---

## 8. Klucze API i ryzyko ujawnienia sekretów

**Stan dobry — nie znaleziono wycieku:**
- Brak pliku `.env` w repo (jest tylko `frontend/.env.example` z pustymi wartościami).
- `appsettings.json` — czysty (tylko Logging + `AllowedHosts`), **bez kluczy**.
- Klucze czytane z konfiguracji: `AIRLY_API_KEY`, `OWM_API_KEY` (w `AirlyClient.cs` / `WeatherService.cs`); w produkcji mają iść przez **zmienne środowiskowe** (ASP.NET czyta: appsettings → User Secrets [dev] → env vars).
- `.gitignore` poprawnie wyklucza: `.env`, `.env.*`, `secrets.json`, `appsettings.*.local.json`, `*.pfx/*.pem/*.key`.
- `UserSecretsId` = `SmartMyslowice.Api-4cc7dfd8-…` — sekrety poza repo.

**Drobne uwagi:**
- `frontend/api/air.js` loguje pierwsze 6 znaków `AIRLY_API_KEY` (`USTAWIONY (xxxxxx...)`) — niskie ryzyko, ale to kolejny powód, by usunąć martwy handler.
- `frontend/.env.example` wciąż opisuje zmienne Express (`PORT`, `API_DEV_PORT`, `AI_*`). Po migracji warto go zaktualizować/rozdzielić (frontend `VITE_*` vs backend `OWM_API_KEY`/`AIRLY_API_KEY`).

---

## 9. Gotowość do publikacji

**Brakujące elementy do wdrożenia nowego stacku:**
1. **Brak serwowania statyków w ASP.NET** — `Program.cs` nie ma `UseStaticFiles`/`UseDefaultFiles`, więc API **nie serwuje** frontendu. Cel: **Nginx serwuje `dist/`, a `/api/*` + `/health` proxy do Kestrela.**
2. **Brak plików wdrożeniowych:** nie ma `Dockerfile`, profilu publish (`.pubxml`), unita `systemd`, ani konfiguracji nginx w repo. `DEPLOY.md` opisuje tylko Express/PM2.
3. **`AllowedHosts` = `"localhost;127.0.0.1;[::1]"`** (`appsettings.json`) — **do weryfikacji**: w produkcji za Nginx, jeśli `proxy_set_header Host $host`, Kestrel może odrzucić żądania z `Host: smart-myslowice.pl` (HTTP 400 „Invalid Hostname"). Wymaga ustawienia domeny/`*` i/lub `UseForwardedHeaders`.
4. **Brak CORS** — OK dla architektury „Nginx = jeden origin" (statyk + `/api` na tej samej domenie), więc nie jest konieczny.

---

## 10. Problemy, regresje, bezpieczeństwo

### 10.1 `check-api.mjs` jest nieaktualny (regresja testu)
Pętla nadal oczekuje `x-powered-by: Express` dla `/api/toilets`, `/api/eco`, `/api/weather`, ale te trasy są już proxy na Kestrela. Skutek: **`npm run check:api` kończy się niepowodzeniem** (pierwsza asercja `toilets`). Poprawnie sprawdzane są tylko `ai-assistant`/`transit-*`/`aed-other` (te faktycznie chodzą przez Express).

### 10.2 Dryf danych statycznych (toalety i eko)
- **Toalety:** `api/toilets.js` (Express) = **8** punktów z `paid: true/false`. `ToiletService.cs` = **14** punktów, wszystkie `paid = null` oraz inne nazwy/adresy/godziny.
- **Eko:** `api/eco.js` ≠ `EcoService.cs` (inne nazwy, adresy, godziny, telefony, `accepts`).
- **Efekt widoczny dla użytkownika** (`ToiletsPage.tsx`): przy `paid === null` każda toaleta dostaje badge „opłata nieznana", a filtry „Bezpłatne"/„Płatne" zawsze pokazują **0**. To **regresja funkcjonalna** względem starej produkcji.
- AED jest wiernie zmigrowany (14=14, test to potwierdza bajt-po-bajcie).

> To prawdopodobnie celowe rozszerzenie danych w trakcie migracji, ale wymaga świadomej akceptacji — zmienia zawartość i zachowanie modułów Toalety/Eko względem wersji produkcyjnej.

### 10.3 Brak testów xUnit dla części modułów
xUnit pokrywa: AED, `/health`, OpenAPI, ProblemDetails, air, air-history, water-level (+`analysis`). **Brak** testów dla: **Weather, Eco, Toilets** (Weather to czysta logika mapowania — dobrze by było dodać test jednostkowy `MapWeather`/`ConvertWindSpeed`, jak w przypadku `WaterLevelService`).

### 10.4 Utrata zabezpieczeń Expressa
Produkcyjny `server.js` dostarcza **Helmet CSP + rate limiting**. ASP.NET nie ma ich odpowiednika. Po przejściu na „Nginx + Kestrel" te zabezpieczenia **znikną**, jeśli nie zostaną odtworzone:
- **CSP** jest tu krytyczne — mapa Leaflet ładuje kafelki z `tile.openstreetmap.org` / `basemaps.cartocdn.com` i geokodowanie `nominatim.openstreetmap.org`; zaostrzenie CSP w Nginx bez tych źródeł **zepsuje mapy**.
- Rate limiting (`60/min API`) trzeba przenieść do Nginx (`limit_req`) lub dodać jako middleware ASP.NET.

### 10.5 `README.md` i dokumentacja są nieaktualne
`README.md` nadal mówi: „weather … route remains in Express", „both backends still run in parallel", oraz zawiera całą sekcję wdrożenia PM2/3001. Sekcja „Features" obiecuje „pressure, UV" dla pogody, czego nie zwraca ani Express (`weather.js`), ani C# (`WeatherDto`).

---

## 11. Pliki do usunięcia (z uzasadnieniem)

| Plik | Uzasadnienie |
|---|---|
| `frontend/server.js` | Produkcyjny Express — zastąpiony przez ASP.NET + Nginx. |
| `frontend/ecosystem.config.cjs` | PM2 dla `server.js` — zbędny po wycofaniu Expressa. |
| `frontend/api/aed.js`, `air.js`, `air-history.js`, `eco.js`, `toilets.js`, `water-level.js`, `weather.js` | Martwe handlery — w dev proxy → Kestrel; w produkcji duplikują ASP.NET. |
| `frontend/api/transit-stops.js`, `transit-vehicles.js` | Transport poza zakresem, zwraca 410; do odtworzenia od zera. |
| `frontend/DEPLOY.md` | Instrukcja wyłącznie dla Express/PM2 — nieaktualna. |

**Decyzja do podjęcia — `frontend/api/ai-assistant.js`:** asystent AI jest poza zakresem i „zostanie stworzony od nowa". Obecnie frontend nadal go wywołuje. Usunięcie go wymaga wcześniejszego usunięcia/wyłączenia widgetu w UI (inaczej czat będzie zwracał błędy).

**Po usunięciu handlerów — zależności do wykreślenia z `package.json`:** `express`, `express-rate-limit`, `helmet`, `dotenv` (deps), `adm-zip`, `gtfs-realtime-bindings`, `concurrently` (devDeps).

---

## 12. Pliki do zmodyfikowania

| Plik | Zmiana |
|---|---|
| `frontend/check-api.mjs` | Usuń `toilets`/`eco`/`weather` z pętli „Express" i dodaj dla nich asercje `Server: Kestrel` (analogicznie do `water-level`). |
| `README.md` | Zaktualizuj: tabela migracji (weather = zmigrowany), usuń/oznacz Express+PM2 jako historyczne, dodaj sekcję wdrożenia .NET+Nginx, popraw „Features" (pressure/UV). |
| `frontend/vite.config.js` | Usuń zbłąkany `6` na końcu; wyrównaj formatowanie (kosmetyka). |
| `frontend/.env.example` | Rozdziel zmienne: `VITE_*` (frontend, publiczne) vs `OWM_API_KEY`/`AIRLY_API_KEY` (backend ASP.NET, zmienne środowiskowe). Usuń `PORT`/`API_DEV_PORT` z kontekstu produkcyjnego. |
| `backend/SmartMyslowice.Api/appsettings.json` | Ustaw `AllowedHosts` na `*` lub dopisz domenę produkcyjną (i rozważ `ForwardedHeaders`). |
| `frontend/package.json` | Usuń zależności Express/transport (patrz §11). |
| `backend/SmartMyslowice.Api/Services/ToiletService.cs` | (opcjonalnie, po decyzji) przywróć pole `paid` (true/false) — obecnie wszystkie `null` psują filtry i badge. |
| `frontend/src/types/api.ts` | Usuń martwe typy `TransitVehicle`/`TransitStop`. |
| **Nowy plik** (np. `DEPLOY-ASPNET.md` + `nginx.conf`/`smart-myslowice.service`) | Dokumentacja i konfiguracja wdrożenia: Nginx (statyk `dist` + proxy `/api`→Kestrel + CSP + `limit_req`) oraz systemd unit dla Kestrela. |

---

## 13. Elementy do zachowania

- Cały **backend ASP.NET** (`backend/SmartMyslowice.Api`) — 7 kontrolerów + serwisy + DTO + `Program.cs` + `DashboardService.cs`.
- **Testy** `backend/SmartMyslowice.Tests` (xUnit) i `frontend/src/tests` (Vitest).
- **Narzędzia deweloperskie:** `run-vite.mjs`, `vite-root.mjs`, `run-tests.mjs`, `dev-dashboard.mjs`, `dev-api-server.mjs` (ostatnie dwa tylko dopóki `ai-assistant`/`transit` nie zostaną odtworzone — patrz §14).
- `global.json`, `SmartMyslowice.slnx`, `launchSettings.json`, `.gitignore`, `.env.example` (po aktualizacji), `.husky/pre-commit`, eslint/prettier.
- Pliki raportów migracji (`AirQuality_*.md`, `WaterLevel_Migration_Report.md`) jako historia decyzji (nieblokujące).
- Frontend `src/` (React) w całości — z zastrzeżeniem decyzji o asystencie AI i typach transit.

---

## 14. Ryzyka związane z porządkowaniem

1. **Asystent AI się zepsuje** — frontend nadal wywołuje `/api/ai-assistant`; usunięcie `server.js`/`dev-api-server.mjs` bez decyzji o UI = czat zwraca błędy. Należy **najpierw** wyłączyć/ukryć widget, **potem** usuwać endpoint.
2. **Utrata CSP/rate limitingu** — po wycofaniu Expressa brak zabezpieczeń; przy błędnym CSP z Nginx **pękną kafelki mapy**.
3. **`AllowedHosts`** może wywołać 400 w produkcji — do zweryfikowania przed wdrożeniem.
4. **Dryf danych toalet/eko** — wdrożenie .NET zmieni widoczne dane (14 toalet, wszystkie „opłata nieznana"; inny eko). To nie skutek porządkowania, ale wyjdzie na jaw przy wdrożeniu.
5. **`check-api.mjs` czerwony** — jeżeli usuniesz Express **przed** poprawką testu, stracisz jedyne porównawcze narzędzie weryfikacji; popraw test w tym samym kroku co proxy.
6. **Martwe handler-y są „zaworem bezpieczeństwa"** — `README.md` celowo trzymał je, by można było cofnąć regułę proxy. Po pełnej akceptacji migracji ich usunięcie jest bezpieczne, ale uczyń to **ostatnim krokiem**, po potwierdzeniu parity.
7. **Brak plików wdrożeniowych** — ryzyko opóźnienia: trzeba stworzyć nginx.conf, unit systemd i (opcjonalnie) Dockerfile/publish od zera.

---

## 15. Kolejność wykonania zmian (propozycja)

1. **Napraw testy/dokumentację przy samym kodzie:** `check-api.mjs` (toilets/eco/weather → Kestrel), `vite.config.js` (usunięcie `6`), `README.md` (migracja ukończona).
2. **Decyzja o asystencie AI.** Jeśli „wyłączamy" → ukryj widget w `App.tsx`, usuń `useAIAssistant` z UI, potem `ai-assistant.js` + `AIAssistant.test.tsx`.
3. **Dane statyczne:** potwierdź, czy nowe dane toalet/eko zostają; jeśli nie — przywróć `paid` w `ToiletService` i/lub uzgodnij zbiory.
4. **Usuń martwe handlery i zależności:** `server.js`, `ecosystem.config.cjs`, pliki `api/*.js`, `DEPLOY.md`, deps Express/transit z `package.json` (+ `package-lock`), typy transit w `types/api.ts`.
5. **Uzupełnij testy** xUnit dla Weather (i ewentualnie Eco/Toilets) — zgodnie z regułą „najpierw kontrakt, potem usuwanie".
6. **Utwórz pliki wdrożeniowe nowego stacku:** `nginx.conf` (statyk `dist` + proxy `/api`→Kestrel + CSP z listą kafelków + `limit_req`), unit `systemd` dla Kestrela, zaktualizowana instrukcja `DEPLOY-ASPNET.md`.
7. **Popraw `appsettings.json`** (`AllowedHosts`) i zweryfikuj forwarding nagłówków.
8. **Build + testy** (`dotnet build/test`, `npm run build`, `npm test`, `check:api`) przed wdrożeniem.

---

## 16. Kluczowe decyzje do zatwierdzenia

1. **Asystent AI w tym wdrożeniu:** (a) wyłączyć widget i usunąć `ai-assistant.js`, (b) zostawić minimalny Express tylko dla `/api/ai-assistant`, czy (c) zostawić wszystko jak jest (dwa backendy) i odtworzyć asystenta później?
2. **Dane toalet/eko:** nowe dane C# (14 toalet / nowy eko) zostają, czy przywracamy dane i `paid` z wersji Express?
3. **Zakres sprzątania:** usuwamy od razu `server.js` + `api/*.js` (pełne odcięcie Expressa), czy zostawiamy na czas wdrożenia jako fallback?

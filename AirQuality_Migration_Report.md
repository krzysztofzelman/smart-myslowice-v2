# Raport migracji modułu jakości powietrza (Express → ASP.NET Core)

Data: 2026-12-26
Projekt: Smart Mysłowice v2
Zakres: migracja `GET /api/air` oraz `GET /api/air-history` z Express do ASP.NET Core 10

## 1. Stan projektu przed migracją

- Gałąź `main`, ostatni commit `8b6080b` (`Complete water level migration with caching and IMGW error handling`), drzewo robocze czyste.
- ASP.NET Core udostępniał wyłącznie:
  - `GET /api/aed` (dane statyczne),
  - `GET /api/water-level` i `GET /api/water-level/analysis`,
  - `/health`, OpenAPI w Development.
- `GET /api/air` i `GET /api/air-history` były nadal obsługiwane przez Express (`frontend/api/air.js`, `frontend/api/air-history.js`).
- Express dla `/api/air`:
  - centrum wyszukiwania: `{ lat: 50.2395, lon: 19.1366 }`,
  - GIOŚ: stacje w promieniu 20 km, maksymalnie 8 najbliższych, równoległe pobieranie sensorów, indeksu i pomiarów,
  - Airly: instalacje w promieniu 5 km, maksymalnie 10, identyfikatory `airly-{id}`,
  - cache 30 minut oddzielnie dla GIOŚ i Airly,
  - w przypadku całkowitego braku danych zwracał HTTP 200 z danymi mockowymi.
- Express dla `/api/air-history`:
  - walidował obecność `installationId` (HTTP 400),
  - pobierał historię z Airly,
  - przy braku klucza lub błędzie zwracał HTTP 200 z 24 godzinami danych mockowych.
- `frontend/vite.config.js` przekierowywał do .NET tylko `/api/aed` i `/api/water-level`; pozostałe `/api/*` trafiały do Express.
- Konfiguracja .NET: brak `AIRLY_API_KEY` w zmiennych środowiskowych i User Secrets; `frontend/.env.local` zawierał wyłącznie klucze konfiguracyjne asystenta AI (bez `AIRLY_API_KEY`).
- Testy przed zmianą: 18 testów xUnit, 44 testy Vitest (8 plików). README podaje starszą liczbę 43.

## 2. Lista utworzonych i zmodyfikowanych plików

### Utworzone pliki aplikacji

| Plik | Rola |
|---|---|
| `backend/SmartMyslowice.Api/Controllers/AirQualityController.cs` | endpoint `GET /api/air` |
| `backend/SmartMyslowice.Api/Controllers/AirHistoryController.cs` | endpoint `GET /api/air-history` |
| `backend/SmartMyslowice.Api/Services/GiosClient.cs` | klient HTTP GIOŚ z limitem czasu i ograniczeniem równoległości |
| `backend/SmartMyslowice.Api/Services/AirlyClient.cs` | klient HTTP Airly z obsługą `AIRLY_API_KEY`, timeoutem i limitem równoległości |
| `backend/SmartMyslowice.Api/Services/AirQualityService.cs` | łączenie GIOŚ i Airly, mapowanie, filtrowanie, cache, obsługa awarii |
| `backend/SmartMyslowice.Api/Services/AirHistoryService.cs` | historia pomiarów Airly, walidacja zakresu odpowiedzi, cache per instalacja |
| `backend/SmartMyslowice.Api/Services/AirQualityRules.cs` | wspólne reguły klasyfikacji jakości i zaokrąglania pomiarów |
| `backend/SmartMyslowice.Api/Services/GeoDistance.cs` | wspólny wzór Haversine wydzielony z `WaterLevelService` |
| `backend/SmartMyslowice.Api/Models/GiosModels.cs` | modele odpowiedzi GIOŚ |
| `backend/SmartMyslowice.Api/Models/AirlyModels.cs` | modele odpowiedzi Airly |
| `backend/SmartMyslowice.Api/Models/AirHistoryResult.cs` | wynik historii (`Ok`, `NotConfigured`, `Unavailable`) |
| `backend/SmartMyslowice.Api/DTOs/AirSensorDto.cs` | kontrakt JSON stacji jakości powietrza |
| `backend/SmartMyslowice.Api/DTOs/AirHistoryPointDto.cs` | kontrakt JSON punktu historii |

### Utworzone pliki testów

| Plik |
|---|
| `backend/SmartMyslowice.Tests/AirQualityTestSupport.cs` |
| `backend/SmartMyslowice.Tests/AirQualityServiceTests.cs` |
| `backend/SmartMyslowice.Tests/AirHistoryServiceTests.cs` |
| `backend/SmartMyslowice.Tests/AirApiTests.cs` |

### Zmodyfikowane pliki

| Plik | Zmiana |
|---|---|
| `backend/SmartMyslowice.Api/Program.cs` | rejestracja klientów i serwisów powietrza w DI |
| `backend/SmartMyslowice.Api/Services/WaterLevelService.cs` | delegacja Haversine do wspólnego `GeoDistance` |
| `frontend/vite.config.js` | proxy `/api/air` i `/api/air-history` do `127.0.0.1:5274` |
| `frontend/check-api.mjs` | weryfikacja nowych tras przez Vite/.NET i porównanie GIOŚ z Express |
| `AirQuality_Migration_Report.md` | ten raport (nowy plik) |

Nie zmieniano `frontend/api/air.js`, `frontend/api/air-history.js`, pozostałych modułów Express, komponentów frontendu, sekretów ani konfiguracji VPS.

## 3. Opis architektury po migracji

- `Controllers/`:
  - `AirQualityController` przyjmuje `CancellationToken`, wywołuje `AirQualityService` i zwraca `200 OK` z listą albo `502 Bad Gateway` z bezpiecznym komunikatem `{ "error": "Air quality data is temporarily unavailable." }`.
  - `AirHistoryController` waliduje `installationId` (dodatnia liczba całkowita), mapuje wynik serwisu na `200`, `503`, `502` lub `400`.
- `Services/`:
  - `GiosClient` i `AirlyClient` obsługują wyłącznie HTTP i deserializację odpowiedzi zewnętrznych API.
  - `AirQualityService` zawiera filtrowanie, mapowanie, klasyfikację, łączenie źródeł, cache i obsługę awarii.
  - `AirHistoryService` mapuje historię Airly i utrzymuje cache per instalacja.
  - `AirQualityRules` grupuje reguły klasyfikacji (`indexValToQuality`, progi PM2.5, poziomy Airly).
  - `GeoDistance` jest wspólnym miejscem obliczeń odległości dla `AirQualityService` i `WaterLevelService`; moduły powietrza i wody nie zależą od siebie nawzajem.
- `Models/` zawierają modele JSON zewnętrznych API i wynik historii; `DTOs/` zawierają kontrakty zwracane frontendowi.
- DI w `Program.cs`: `GiosClient`, `AirlyClient`, `AirQualityService`, `AirHistoryService` jako singletony; wykorzystywane są istniejące `IHttpClientFactory`, `IMemoryCache` i `ILogger<T>`.
- Nie dodano interfejsów, MediatR, CQRS, AutoMapper, repozytoriów ani nowych bibliotek.

## 4. Sposób działania GIOŚ i Airly

### GIOŚ

- Klient pobiera `https://api.gios.gov.pl/pjp-api/v1/rest/station/findAll?size=500&page=0`.
- `AirQualityService`:
  - parsuje współrzędne w kulturze `InvariantCulture` i odrzuca wartości niepoprawne,
  - liczy odległość Haversine od `50.2395, 19.1366`, filtruje `<= 20 km`, sortuje rosnąco i wybiera maksymalnie 8 stacji.
- Dla każdej stacji równolegle pobiera sensory (`/station/sensors/{stationId}`) i indeks (`/aqindex/getIndex/{stationId}`); awaria indeksu nie usuwa stacji.
- Dla pierwszego czujnika `PM2.5` i `PM10` pobiera `/data/getData/{sensorId}` i wybiera pierwszy wpis z niepustą `Wartość`.
- Mapowanie:
  - `Pm25`, `Pm10`: zaokrąglenie `Math.Round(..., AwayFromZero)` lub `null`,
  - `Quality`: najpierw indeks dla PM2.5 (`<=1 good`, `<=3 moderate`, `>3 poor`), potem ogólny indeks, a gdy brak indeksu — progi PM2.5 (`<25 good`, `<50 moderate`, inaczej `poor`, `null` → `unknown`),
  - `UpdatedAt`: data obliczenia indeksu, w braku — data pomiaru PM2.5, w braku — `null`,
  - `Source`: `"gios"`, `Id`: identyfikator stacji jako `string`.
- Awaria pojedynczej stacji (sensory, pomiary, indeks, błędny JSON, timeout) powoduje pominięcie tej stacji, ale nie blokuje pozostałych.

### Airly

- Klient sprawdza obecność `AIRLY_API_KEY`; brak klucza oznacza pominięcie źródła bez wysyłania żądań.
- Pobiera `/installations/nearest?lat=50.2395&lng=19.1366&maxDistanceKM=5&maxResults=10` z nagłówkami `apikey` i `Accept-Language: pl`; dodatkowo ogranicza listę do 10 instalacji po stronie serwisu.
- Dla każdej instalacji pobiera `/measurements/installation?installationId={id}`.
- Mapowanie:
  - `Id`: `airly-{id}`,
  - `Name`: `displayAddress1`, `displayAddress2` połączone `, `,
  - `Address`: `street` i `number` połączone spacją,
  - `City`: `city`,
  - `Pm25`/`Pm10`: wartości `PM25`/`PM10` zaokrąglone lub `null`,
  - `Quality`: `VERY_LOW`/`LOW` → `good`, `MEDIUM` → `moderate`, `HIGH`/`VERY_HIGH` → `poor`, w pozostałych przypadkach progi PM2.5,
  - `UpdatedAt`: `tillDateTime` z `T` zamienionym na spację i obciętym do 16 znaków,
  - `Source`: `"airly"`.
- Awaria pomiarów jednej instalacji pomija ją, nie blokując pozostałych.
- Oba źródła są pobierane równolegle (`Task.WhenAll`), a każdy klient ogranicza jednoczesne żądania HTTP do 4 przez `SemaphoreSlim`.

## 5. Mechanizm cache i obsługi awarii

- `IMemoryCache` z niezależnymi kluczami:
  - GIOŚ: `AirQuality:Gios` (30 min) i `AirQuality:Gios:LastGood`,
  - Airly: `AirQuality:Airly` (30 min) i `AirQuality:Airly:LastGood`,
  - historia: `AirHistory:{installationId}` (10 min) i `AirHistory:{installationId}:LastGood`.
- Każde źródło ma własny `SemaphoreSlim(1, 1)` i ponownie sprawdza cache po wejściu do sekcji krytycznej, więc równoległe żądania nie powielają pobierania.
- Poprawny wynik trafia do cache 30-minutowego i do wpisu „last good”; awaria nie nadpisuje żadnego z nich.
- Po wygaśnięciu cache i awarii źródła zwracany jest ostatni poprawny wynik z oryginalnym czasem pomiaru w `updatedAt`.
- Obsługiwane są: błędy HTTP, HTTP 429 (osobny log ostrzegawczy), timeouty (`OperationCanceledException` przy anulowaniu tylko przez timeout oraz `TimeoutException`), nieprawidłowy JSON (`JsonException`) i anulowanie żądania przez klienta.
- Gdy po awarii nie ma poprawnego cache:
  - `/api/air` zwraca `502` z bezpiecznym komunikatem,
  - `/api/air-history` zwraca `503` przy braku klucza Airly albo `502` przy awarii Airly,
  - odpowiedzi nie zawierają szczegółów wyjątków ani danych konfiguracyjnych.
- .NET nie generuje danych mockowych. Frontend reaguje na błędy przez istniejące ścieżki `useResource`/`AirPage` (komunikat błędu z przyciskiem ponowienia) oraz `AirHistoryModal` (komunikat błędu zamiast wykresu).

## 6. Zasady obsługi kluczy API

- `AirlyClient` odczytuje wyłącznie `IConfiguration["AIRLY_API_KEY"]`. W .NET oznacza to standardowe źródła: `appsettings.json`, User Secrets w Development i zmienne środowiskowe.
- Klucz jest wysyłany wyłącznie w nagłówku `apikey` żądania do Airly; nie występuje w URL, logach ani odpowiedziach.
- Nie umieszczono kluczy w kodzie źródłowym, testach (testy używają wartości `"test-key"` dla stubów) ani raporcie.
- Stan przed migracją i po niej: `AIRLY_API_KEY` nie jest ustawiony w środowisku ani User Secrets; `frontend/.env.local` nie zawiera tego klucza.
- `frontend/.env.local` jest ładowany tylko przez Node/Express (`dev-api-server.mjs`), nie przez .NET. Aby włączyć Airly przy F5, należy dodać wpis tajny użytkownika projektu API (`dotnet user-secrets set "AIRLY_API_KEY" "..."` w `backend/SmartMyslowice.Api`) albo ustawić zmienną środowiskową `AIRLY_API_KEY` przed uruchomieniem.
- Klucz nie jest przekazywany do frontendu. Pliki `.env*` pozostały poza Git; nie dodano nowych plików środowiskowych.

## 7. Porównanie Express i ASP.NET Core

Weryfikacja na żywo przy osobnym uruchomieniu .NET (5274), Express dev (3001) i Vite (5173), przy braku `AIRLY_API_KEY`:

| Element | Express | ASP.NET Core |
|---|---|---|
| `GET /api/air` | `200`, 5 stacji GIOŚ | `200`, 5 stacji GIOŚ |
| źródła w odpowiedzi | tylko `gios` (brak klucza Airly) | tylko `gios` (brak klucza Airly) |
| pola obiektu | `id, name, address, city, pm25, pm10, quality, updatedAt, source` | identyczne nazwy i kolejność |
| wartości pól poza typem `id` | wzorcowe | **0 różnic** w tym pomiarze |
| `Content-Type` | `application/json; charset=utf-8` | `application/json; charset=utf-8` |
| nagłówki | `X-Powered-By: Express` | `Server: Kestrel` |
| `GET /api/air-history?installationId=1` | `200`, 24 punkty mockowe (brak klucza) | `503`, `{ "error": "Air quality history is not configured." }` |
| `GET /api/air-history` bez parametru | `400` | `400` |
| `GET /api/air-history?installationId=abc` | `400` | `400` |
| `GET /api/air-history?installationId=0` | brak walidacji liczby | `400` |

Przykład stacji GIOŚ (ten sam pomiar po obu stronach):

- Express: `{"id":837,"name":"Sosnowiec, ul. Lubelska","address":"ul. Lubelska 51","city":"Sosnowiec","pm25":null,"pm10":17,"quality":"good","updatedAt":"2026-12-26 14:20:30","source":"gios"}`
- .NET: `{"id":"837",...}` — pozostałe wartości identyczne.

Pozostałe moduły po zmianie:

- `GET /api/aed` przez Vite: `200`, 14 obiektów, `Server: Kestrel`.
- `GET /api/water-level` przez Vite: `200`, 21 stacji, `Server: Kestrel`.
- `GET /api/toilets`, `/api/eco`, `/api/weather`: `200`, `X-Powered-By: Express`.
- `GET /api/water-level/analysis`: `200` przez Vite.

## 8. Wszystkie świadome różnice względem Express

1. **Brak danych mockowych.** Express zwracał HTTP 200 z fikcyjnymi stacjami/punktami historii; .NET zwraca `502`/`503` z bezpiecznym komunikatem, zgodnie z wymaganiami.
2. **Typ `id` stacji GIOŚ.** Express zwracał liczbę (`837`), .NET zwraca `string` (`"837"`), aby zachować typ `AirSensor.id: string` z `frontend/src/types/api.ts`. Identyfikator Airly nadal ma format `airly-{id}`.
3. **Brak klucza Airly.** Express próbował pobierać dane i przy błędzie zapisywał pustą tablicę w cache na 30 min; .NET nie wykonuje żądań do Airly, nie cache'uje awarii i zwraca wyłącznie dane GIOŚ. Dla historii zwraca `503` zamiast mocka.
4. **Cache historii.** Express nie cache'ował historii; .NET stosuje cache 10 minut na konkretny `installationId` z ostatnim poprawnym wynikiem.
5. **Ostatnie poprawne dane.** .NET utrzymuje oddzielne wpisy `LastGood` dla GIOŚ i Airly oraz historii, nie nadpisując ich nieudanym odświeżeniem.
6. **Walidacja `installationId`.** .NET wymaga dodatniej liczby całkowitej i zwraca `400` dla `0`, liczb ujemnych, ułamków i tekstu; Express sprawdzał tylko obecność parametru.
7. **Kody błędów i komunikaty.** Zamiast surowych komunikatów wyjątków Express .NET zwraca ustalone komunikaty JSON (`502`/`503`), bez ujawniania szczegółów.
8. **Ograniczenie równoległości.** Klienci .NET ograniczają liczbę jednoczesnych żądań do 4; Express wysyłał wszystkie żądania `Promise.all` bez limitu.
9. **Limit instalacji Airly.** .NET dodatkowo wymusza maksymalnie 10 instalacji po stronie serwisu, nawet gdy API zwróci więcej.
10. **Limity czasu.** GIOŚ: 30 s na żądanie; Airly bieżące: 30 s; historia: 10 s (jak w Express); każdy klient używa `CancellationToken`.
11. **Centrum wyszukiwania i progi jakości** pozostały bez zmian: `50.2395, 19.1366`, GIOŚ 20 km / 8 stacji, Airly 5 km / 10 instalacji, progi `<=1 / <=3`, `<25 / <50` oraz mapowanie poziomów Airly.
12. **Format czasu Airly** pozostał `yyyy-MM-dd HH:mm` (zamiana `T` na spację i obcięcie do 16 znaków); format czasu GIOŚ pozostaje tekstem z API.

## 9. Wyniki kompilacji

- `dotnet build SmartMyslowice.slnx --nologo` → **powodzenie**, 0 błędów, 0 ostrzeżeń.
- `npm --prefix frontend run build` → **powodzenie** (Vite 6.4.2), `frontend/dist` wygenerowany (m.in. `index.html`, `assets/AirPage-*.js`).

## 10. Wyniki testów

- `dotnet test backend/SmartMyslowice.Tests/SmartMyslowice.Tests.csproj` → **46/46 zaliczonych, 0 niepowodzeń**.
  - Zachowano wszystkie 18 istniejących testów (w tym WaterLevel i ApiTests).
  - Dodano 28 przypadków testowych: reguły klasyfikacji, filtrowanie GIOŚ, mapowanie GIOŚ i Airly, brakujące pomiary, brak klucza Airly, awaria jednego źródła, awaria obu źródeł, HTTP 429, cache 30 min i jego niezależność, last-good, brak równoległego powielania, historia pomiarów, cache per instalacja, `NotConfigured`/`Unavailable`, walidacja `installationId` (400) oraz kontrakt JSON/UTF-8 endpointów.
  - Wszystkie testy używają stubów `HttpMessageHandler` i nie łączą się z internetem ani nie wymagają prawdziwych kluczy.
- `npm --prefix frontend test -- --run` → **44/44 zaliczonych w 8 plikach** (bez zmian w testach frontendu; obecny stan repozytorium ma 44 testy, mimo starszej liczby w README).
- `npm --prefix frontend run check:api` → **powodzenie**.

## 11. Wyniki weryfikacji rzeczywistych endpointów

Przy działających lokalnie procesach `dotnet run --launch-profile Api`, `npm --prefix frontend run dev:api` i `npm --prefix frontend run dev`:

- `GET http://127.0.0.1:5274/health` → `200 Healthy`.
- `GET http://127.0.0.1:5274/api/air` → `200`, 5 stacji GIOŚ.
- `GET http://localhost:5173/api/air` → `200`, `Server: Kestrel`, te same 5 stacji co Express (po normalizacji `id`).
- `GET http://localhost:3001/api/air` → `200`, 5 stacji GIOŚ, `X-Powered-By: Express`.
- Porównanie pól GIOŚ: identyczne zbiory `id` (po konwersji na tekst), identyczne wartości `name`, `address`, `city`, `pm25`, `pm10`, `quality`, `updatedAt`, `source`; różnica wyłącznie w typie `id` (opisana w sekcji 8).
- `GET http://localhost:5173/api/air-history` → `400`, `Server: Kestrel`, `{ "error": "Invalid or missing installationId." }`.
- `GET http://localhost:5173/api/air-history?installationId=abc` → `400`, `Server: Kestrel`.
- `GET http://localhost:5173/api/air-history?installationId=1` → `503`, `Server: Kestrel`, `{ "error": "Air quality history is not configured." }` (brak klucza Airly w konfiguracji .NET).
- `GET http://localhost:3001/api/air-history?installationId=1` → `200`, 24 punkty mockowe Express (różnica celowa).
- `GET http://localhost:5173/api/aed` → `200`, 14 obiektów, `Server: Kestrel`.
- `GET http://localhost:5173/api/water-level` → `200`, 21 stacji, `Server: Kestrel`.
- `GET http://localhost:5173/api/water-level/analysis?...` → `200`, `Server: Kestrel`.
- `GET http://localhost:5173/api/toilets`, `/api/eco`, `/api/weather` → `200`, `X-Powered-By: Express`.
- `GET http://localhost:5173/api/transit-stops` i `/api/transit-vehicles` → `410`, Express.
- `GET http://localhost:5173/api/aed-other` → `404`, Express.
- `GET http://localhost:5173/api/ai-assistant` (POST bez `query`) → `400`, Express.

Rzeczywiste zapytania do Airly nie zostały wykonane z powodu braku klucza; Airly zweryfikowano testami ze stubami i zachowaniem przy braku klucza.

## 12. Potwierdzenie działania proxy Vite

`frontend/vite.config.js` zawiera przed ogólną regułą `/api` reguły:

- `^/api/air-history(?:/|\\?|$)` → `http://127.0.0.1:5274`,
- `^/api/air(?:/|\\?|$)` → `http://127.0.0.1:5274`,
- wcześniejsze `^/api/aed/?(?:[?]|$)` i `^/api/water-level(?:/|\\?|$)` → `http://127.0.0.1:5274`.

Weryfikacja przez `check:api` i ręczne sprawdzenie nagłówków potwierdziła:

- `/api/air` i `/api/air-history` przez Vite mają `Server: Kestrel` i nie mają `X-Powered-By: Express`.
- `/api/aed` i `/api/water-level` nadal trafiają do Kestrela.
- `/api/toilets`, `/api/eco`, `/api/weather`, `/api/ai-assistant`, trasy `transit-*` i nieznane `/api/*` nadal trafiają do Express.
- Profil `Dashboard`, `launchSettings.json`, `DashboardService` i skrypty startowe nie zostały zmienione; nadal uruchamiają API, Express i Vite jednym startem.

## 13. Liczba dodanych i usuniętych linii kodu

Na podstawie `git diff --numstat` dla plików śledzonych i liczenia linii nowych plików (bez tego raportu):

| Kategoria | Dodane | Usunięte |
|---|---:|---:|
| Kod aplikacji backendu (nowe pliki + `Program.cs`, `WaterLevelService.cs`) | 1012 | 22 |
| Konfiguracja proxy frontendu (`vite.config.js`) | 8 | 0 |
| **Kod aplikacji razem** | **1020** | **22** |
| Testy xUnit (4 nowe pliki) | 940 | 0 |
| Weryfikacja frontendu (`check-api.mjs`) | 62 | 3 |
| **Testy i weryfikacja razem** | **1002** | **3** |
| **Razem** | **2022** | **25** |

Szczegółowo nowe pliki aplikacji: `AirQualityService.cs` 429, `AirHistoryService.cs` 134, `AirlyClient.cs` 72, `GiosClient.cs` 65, `AirQualityRules.cs` 61, `GeoDistance.cs` 29, modele 130, DTO 20, kontrolery 66. Testy: `AirQualityServiceTests.cs` 547, `AirApiTests.cs` 232, `AirHistoryServiceTests.cs` 114, `AirQualityTestSupport.cs` 47.

## 14. Potencjalne problemy i ograniczenia

- `AIRLY_API_KEY` nie jest obecnie skonfigurowany dla .NET, więc lokalnie działa tylko GIOŚ, a historia zwraca `503`. Klucz w `frontend/.env.local` nie jest czytany przez .NET; trzeba użyć User Secrets lub zmiennej środowiskowej.
- Brak mocków oznacza, że przy niedostępnych źródłach użytkownik zobaczy komunikat błędu zamiast danych demonstracyjnych (zamierzone).
- Cache jest procesowy (`IMemoryCache`), znika po restarcie i nie jest współdzielony między instancjami; dla obecnego jednego procesu API jest wystarczający.
- Wpis `LastGood` nie wygasa, więc długotrwała awaria źródła może zwracać stare dane; frontend nadal pokazuje ich oryginalny czas pomiaru. Jest to zgodne z wymaganiem zachowania ostatnich poprawnych danych.
- Historia i bieżące pomiary mają osobne cache i osobno wywołują endpoint Airly; otwarcie historii po odświeżeniu bieżących danych może wykonać dodatkowe zapytanie do Airly (ograniczane cache'em 10 min).
- Brak retry/backoff po HTTP 429; zdarzenie jest logowane i następuje fallback do ostatniego poprawnego cache lub błąd HTTP.
- Stacja GIOŚ bez czujników PM nadal pojawia się z `pm25`/`pm10` równymi `null` i `quality: "unknown"` — tak samo jak w Express.
- `README.md` nie był aktualizowany w ramach zadania i nadal opisuje starszy stan migracji oraz liczbę 43 testów frontendu.

## 15. Czego nie udało się zweryfikować

- Rzeczywistych wywołań Airly (instalacje, bieżące pomiary, historia) z poprawnym kluczem — brak `AIRLY_API_KEY` w środowisku i User Secrets. Kontrakt Airly zweryfikowano testami na stubach oraz zachowaniem przy braku klucza (HTTP 503/tylko GIOŚ).
- Rzeczywistych odpowiedzi Airly 429, timeoutów i uszkodzonego JSON z zewnętrznego serwisu — obsłużone i przetestowane na stubach.
- Wizualnego działania interfejsu w przeglądarce (wygląd kart, wykresów, modala) — zweryfikowano build, testy komponentów i żądania HTTP przez Vite; nie uruchamiano przeglądarki z ręcznym sprawdzaniem ekranu.
- Interaktywnego F5 w Visual Studio z profilem `Dashboard` — weryfikacja przez osobne procesy i `check:api`; pliki profilu i `DashboardService` nie były zmieniane.
- Wdrożenia produkcyjnego, VPS, reverse proxy Nginx i konfiguracji serwera — poza zakresem zadania.

## 16. Instrukcja ręcznego sprawdzenia aplikacji

1. W Visual Studio otwórz `SmartMyslowice.slnx`, wybierz `Debug`, projekt startowy `SmartMyslowice.Api`, profil `Dashboard` i naciśnij **F5** (albo uruchom `dotnet run --project backend/SmartMyslowice.Api --launch-profile Dashboard`).
2. Poczekaj na otwarcie `http://localhost:5173/`; sprawdź, że strona główna i pozostałe moduły działają.
3. Otwórz stronę **Jakość powietrza** (`/air`). Bez klucza Airly powinny być widoczne stacje GIOŚ; w DevTools → Network żądanie `GET /api/air` powinno mieć status `200` i nagłówek `Server: Kestrel`.
4. Sprawdź bezpośrednio:
   - `http://127.0.0.1:5274/api/air` → tablica stacji GIOŚ,
   - `http://127.0.0.1:5274/api/air-history` → `400` z `{ "error": ... }`,
   - `http://127.0.0.1:5274/api/air-history?installationId=abc` → `400`,
   - bez klucza: `http://127.0.0.1:5274/api/air-history?installationId=1` → `503` z bezpiecznym komunikatem,
   - `http://127.0.0.1:5274/api/aed` → 14 obiektów,
   - `http://127.0.0.1:5274/api/water-level` → lista stacji IMGW.
5. Opcjonalnie skonfiguruj Airly wyłącznie po stronie .NET:
   - w katalogu `backend/SmartMyslowice.Api` wykonaj `dotnet user-secrets set "AIRLY_API_KEY" "TWÓJ_KLUCZ"` lub ustaw zmienną środowiskową `AIRLY_API_KEY` przed F5,
   - nie wpisuj klucza do repozytorium ani do raportu,
   - po skonfigurowaniu sprawdź `/api/air` (powinny pojawić się stacje z `id` `airly-...`) oraz `/api/air-history?installationId=...` (wykres w modalu historii).
6. Sprawdź strony **AED** i **Stan wód** — nadal działają i korzystają z Kestrela; sprawdź np. **Toalety**, **Eko**, **Pogoda** — nadal korzystają z Express.
7. W terminalu w katalogu głównym przy uruchomionym Dashboardzie uruchom `npm --prefix frontend run check:api`.
8. Uruchom testy: `dotnet test` (46 testów) i `npm --prefix frontend test -- --run` (44 testy).

## 17. Proponowana nazwa commita

`Migrate air quality and air history API to ASP.NET Core with caching`

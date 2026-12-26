# Raport migracji modułu poziomu wody (Express → ASP.NET Core)

Data: 2026-12-26
Projekt: Smart Mysłowice v2
Zakres: dokończenie migracji `GET /api/water-level` z Express do ASP.NET Core 10

## 1. Stan przed rozpoczęciem prac

- `ImgwClient.cs` pobierał dane z `https://danepubliczne.imgw.pl/api/data/hydro/` przez `IHttpClientFactory` i `GetFromJsonAsync`, bez własnego limitu czasu (domyślne 100 s `HttpClient`).
- `WaterLevelController.cs` zawierał całą logikę biznesową: pobieranie danych z `ImgwClient`, parsowanie współrzędnych, walidację zakresów, filtrowanie rzek i 50 km, wyjątek stacji `150190070`, mapowanie `WaterLevelDto`, statusy i sortowanie po odległości. Kontroler miał bezpośrednią zależność od `ImgwClient`.
- `WaterLevelService.cs` miał już wstrzyknięty `ImgwClient` i metody pomocnicze, ale `GetWaterLevelsAsync()` zwracała pustą listę.
- W DI zarejestrowany był `ImgwClient` i `WaterLevelService` jako singletony; brak `IMemoryCache`.
- `frontend/vite.config.js` przekierał tylko `/api/aed` do `127.0.0.1:5274`, a całe pozostałe `/api` (w tym `/api/water-level`) do Express na porcie 3001.
- `frontend/api/water-level.js` (Express) miał cache 15 min, timeout 12 s, zwracał ostatni poprawny wynik po awarii IMGW i HTTP 502 `{ error: e.message }`, gdy cache był pusty.
- Testy: 7 przypadków xUnit (2 testy `WaterLevelService` + testy `ApiTests`) przechodziło. Testy serwisu budowały osobny `ServiceCollection` w każdej metodzie.

## 2. Lista zmienionych plików

| Plik | Rodzaj |
|---|---|
| `backend/SmartMyslowice.Api/Services/ImgwClient.cs` | modyfikacja |
| `backend/SmartMyslowice.Api/Services/WaterLevelService.cs` | modyfikacja |
| `backend/SmartMyslowice.Api/Controllers/WaterLevelController.cs` | modyfikacja |
| `backend/SmartMyslowice.Api/Program.cs` | modyfikacja |
| `backend/SmartMyslowice.Tests/WaterLevelServiceTests.cs` | modyfikacja |
| `backend/SmartMyslowice.Tests/ApiTests.cs` | modyfikacja |
| `backend/SmartMyslowice.Tests/WaterLevelTestSupport.cs` | nowy |
| `frontend/vite.config.js` | modyfikacja |
| `frontend/check-api.mjs` | modyfikacja |
| `WaterLevel_Migration_Report.md` | nowy (ten raport) |

Nie modyfikowano `frontend/api/water-level.js`, `frontend/server.js`, konfiguracji VPS, sekretów ani pozostałych modułów.

## 3. Opis wykonanych zmian

### 3.1 `ImgwClient`

- Dodano limit czasu żądania 12 sekund przez `CancellationTokenSource(TimeSpan.FromSeconds(12))` przekazany do `GetFromJsonAsync`.
- Klient nadal zwraca `List<ImgwStation>`; błędy HTTP (`HttpRequestException`), timeout (`OperationCanceledException` / `TimeoutException`) i nieprawidłowy JSON (`JsonException`) lecą do wywołującego serwisu, który je loguje i obsługuje.

### 3.2 `WaterLevelService`

- Konstruktor przyjmuje `ImgwClient`, `IMemoryCache` i `ILogger<WaterLevelService>`.
- `GetWaterLevelsAsync()`:
  - zwraca wynik z `IMemoryCache` (klucz `WaterLevels`), jeśli jest świeży (15 minut),
  - przy braku świeżego wpisu używa `SemaphoreSlim(1, 1)` i ponownie sprawdza cache po wejściu do sekcji krytycznej — równoległe żądania nie powielają zapytania do IMGW,
  - po poprawnym pobraniu zapisuje wynik w `WaterLevels` z ważnością 15 minut oraz w `WaterLevelsLastGood` bez terminu ważności,
  - w `try/catch` obsługuje osobno błąd HTTP, timeout, `TimeoutException` i nieprawidłowy JSON, logując błąd przez `ILogger`,
  - po awarii zwraca ostatni poprawny wynik z `WaterLevelsLastGood` (z ostrzeżeniem w logu), a gdy go nie ma — `null` (nie generuje danych zastępczych).
- Przeniesiono z kontrolera całą logikę przetwarzania stacji do prywatnej metody `BuildWaterLevels(...)` wywoływanej przez `GetWaterLevelsAsync()`: parsowanie i walidacja współrzędnych, odległość Haversine, filtr rzek (`Wisła`, `Przemsza`, `Brynica`) i promienia 50 km, wyjątek stacji `150190070` z rzeką `Brynica`, parsowanie poziomów, statusy, mapowanie `WaterLevelDto` i sortowanie po `Dist`.
- Zachowano istniejące metody walidacyjne i obliczeniowe bez zmian reguł biznesowych.
- Zaokrąglanie odległości zmieniono na `Math.Round(distanceKm, MidpointRounding.AwayFromZero)`, aby odpowiadać `Math.round` z Express.

### 3.3 `WaterLevelController`

- Usunięto zależność od `ImgwClient`; kontroler przyjmuje tylko `WaterLevelService`.
- Endpoint `GET /api/water-level` wywołuje `GetWaterLevelsAsync()` i zwraca `200 OK` z listą albo `502 Bad Gateway` z bezpiecznym komunikatem `{ "error": "Water level data is temporarily unavailable." }`.
- Endpoint `GET /api/water-level/analysis` pozostał bez zmian (analiza statusu, trendu i zmiany poziomu).

### 3.4 `Program.cs`

- Dodano `builder.Services.AddMemoryCache();` dla `IMemoryCache`.

### 3.5 Frontend

- `vite.config.js`: dodano regułę proxy `"^/api/water-level(?:/|\\?|$)"` → `http://127.0.0.1:5274` przed ogólną regułą `/api`. Obejmuje `/api/water-level`, `/api/water-level/analysis` i parametry zapytania. Pozostałe moduły nadal trafiają do Express na porcie 3001. Profil `Dashboard` i wygląd frontendu niezmienione.
- `check-api.mjs`: usunięto `water-level` z pętli sprawdzającej nagłówek Express, dodano weryfikację, że `/api/water-level` przez Vite i bezpośrednio z .NET zwraca Kestrela i listę stacji o tych samych identyfikatorach co Express; dodano sprawdzenie `/api/water-level/analysis` przez Vite.

### 3.6 Testy

- Dodano `WaterLevelTestSupport.cs` z testowymi pomocnikami: `StubHttpMessageHandler` (z licznikiem wywołań), `FakeHttpClientFactory`, `FakeMemoryCache` (z przesuwalnym zegarem) i fabryką `WaterLevelService`. Usunięto powielane budowanie `ServiceCollection` z testów serwisu.
- Zachowano oba istniejące testy `WaterLevelServiceTests` (odległość dla tych samych współrzędnych, zakres 0–50 km).
- Dodano testy logiki i awarii: filtrowanie rzek/promienia/współrzędnych, mapowanie DTO, wyjątek `150190070` i override rzeki, wartości null, statusy, sortowanie, cache 15 min, zwrot ostatniego poprawnego wyniku po awarii, `null` przy błędzie HTTP / złym JSON / timeout bez cache, brak powielania równoległych zapytań do IMGW.
- `ApiTests`: dodano test odpowiedzi `GET /api/water-level` (kontrakt JSON, UTF-8, null-e, kolejność pól, Kestrel), test `502` z bezpiecznym komunikatem oraz test `/api/water-level/analysis`.
- Wszystkie testy automatyczne używają stubów HTTP i nie zależą od dostępności IMGW.

## 4. Porównanie Express i ASP.NET Core

Weryfikacja na żywo przy uruchomionych osobno: API .NET (5274), Express dev (3001) i Vite (5173). Oba backendy pobrały dane z IMGW o tym samym czasie:

- Liczba stacji: Express **21**, ASP.NET Core **21** (913 rekordów źródłowych).
- Pola statyczne (`id`, `name`, `river`, `province`, `coordinates`, `dist`) oraz kolejność: **identyczne**.
- Wartości pomiarowe (`level`, `warningLevel`, `alarmLevel`, `status`, `measuredAt`): **identyczne w tym pomiarze**.
- Odpowiedź przez Vite `/api/water-level` miała nagłówek `Server: Kestrel` i była identyczna z odpowiedzią `.NET` (cache).
- Stacja `150190070` (Szabelnia): `river` = `Brynica`, jak w Express.
- Statusy: reguły bez zmian (`null` → `unknown`, `>= alarm` → `danger`, `>= warning` → `warning`, inaczej `safe`).
- Różnica celowa: Express przy błędzie bez cache zwraca `502` z surowym `e.message`; .NET zwraca `502` z ustalonym bezpiecznym komunikatem, zgodnie z wymaganiami.
- Drobna różnica brzegowa (nie występująca w danych IMGW): Express `parseInt` obciąłby tekst dziesiętny (np. `"12.5"` → `12`), a `int.TryParse` w C# zwraca `null`; zachowano dotychczasową implementację C#. Analogicznie brak `rzeka` w Express dałby `null`/brak pola, a w C# `""` — zachowano obecny DTO.

## 5. Wyniki kompilacji

- `dotnet build SmartMyslowice.slnx --nologo` → **powodzenie**, 0 błędów, 0 ostrzeżeń.
- `npm --prefix frontend run build` → **powodzenie** (Vite 6.4.2, 2684 moduły, zbudowano w ~2,5 s).

## 6. Wyniki testów

- `dotnet test backend/SmartMyslowice.Tests/SmartMyslowice.Tests.csproj` → **18/18 zaliczonych, 0 niepowodzeń** (wcześniej 7; dodano 11 przypadków).
- Testy nie zależą od IMGW. W logach testu `502` widoczne jest zamierzone logowanie błędu `503 Service Unavailable` z `WaterLevelService` (test symuluje awarię IMGW).

## 7. Wyniki weryfikacji endpointów

- `GET http://127.0.0.1:5274/health` → `200 Healthy`.
- `GET http://127.0.0.1:5274/api/water-level` → `200`, 21 stacji, `Content-Type: application/json; charset=utf-8`.
- `GET http://localhost:5173/api/water-level` → `200`, `Server: Kestrel`, dane identyczne z `.NET`.
- `GET http://localhost:5173/api/water-level/analysis?previousLevel=100&currentLevel=120&warningLevel=110&alarmLevel=150` → `200`, `Server: Kestrel`, `{"previousLevel":100,"currentLevel":120,"status":"warning","trend":"Rising","change":20}`.
- `npm --prefix frontend run check:api` → **powodzenie**: sprawdzenie Vite, AED (14 lokalizacji, identyczne 3000 bajtów UTF-8 z Node), `toilets`, `eco`, `air`, `air-history`, `weather`, `ai-assistant`, `transit-*` (410), `aed-other` (404), `water-level` (21 stacji, te same ID co Express) oraz `analysis`.
- Bezpośrednie porównanie Express vs .NET: 21 vs 21 stacji, brak różnic w polach i wartościach.

## 8. Liczba dodanych i usuniętych linii kodu

- Zmodyfikowane pliki śledzone przez git (`git diff --numstat`): **+601 / -89** w 8 plikach.
- Nowy plik `WaterLevelTestSupport.cs`: **+145** linii.
- Razem (bez tego raportu): **+746 / -89** linii.

Szczegółowo:

| Plik | + | - |
|---|---|---|
| `WaterLevelController.cs` | 8 | 62 |
| `Program.cs` | 1 | 0 |
| `ImgwClient.cs` | 4 | 1 |
| `WaterLevelService.cs` | 142 | 7 |
| `ApiTests.cs` | 126 | 0 |
| `WaterLevelServiceTests.cs` | 302 | 18 |
| `WaterLevelTestSupport.cs` (nowy) | 145 | 0 |
| `check-api.mjs` | 14 | 1 |
| `vite.config.js` | 4 | 0 |

## 9. Pozostałe problemy i ograniczenia

- `frontend/api/water-level.js`, `frontend/server.js` i pozostałe moduły Express pozostają bez zmian — produkcyjny Express nadal obsługuje poziom wody do czasu pełnej migracji (zgodnie z zakresem zadania).
- `README.md` nie był aktualizowany; nadal opisuje `/api/water-level` jako kolejny etap migracji i wymienia tylko `/api/aed` w opisie Kestrela.
- `frontend/check-api.mjs` przy porównaniu Express vs .NET zakłada, że oba źródła zwrócą ten sam zbiór stacji (identyfikatory); przy zmianie danych pomiarowych wartości mogą się różnić i skrypt celowo porównuje tylko ID.
- Różnice brzegowe parsowania opisane w sekcji 4 nie były zmieniane, aby nie modyfikować reguł biznesowych.

## 10. Czego nie udało się zweryfikować

- Nie uruchomiono interaktywnie F5 w Visual Studio z profilem `Dashboard` (weryfikacja przez osobne procesy: `dotnet run --launch-profile Api`, `npm --prefix frontend run dev:api`, `npm --prefix frontend run dev`). Sam `DashboardService`, `launchSettings.json` i skrypty startowe nie były zmieniane; pełny profil Dashboard nie był testowany w IDE.
- Nie zasymulowano na żywo rzeczywistego 12-sekundowego timeoutu sieciowego IMGW (testy jednostkowe symulują wyjątek timeoutu; sam limit 12 s jest ustawiony w `ImgwClient` i widoczny w kodzie).
- Nie sprawdzono wizualnie interfejsu przeglądarki ani nie uruchomiono testów Vitest (nie zmieniano kodu stron ani komponentów; przeszedł build frontendu i `check:api`).
- Nie weryfikowano wdrożenia produkcyjnego ani konfiguracji VPS (poza zakresem zadania).

## 11. Instrukcja ręcznego sprawdzenia

1. W Visual Studio otwórz `SmartMyslowice.slnx`, wybierz `Debug`, projekt startowy `SmartMyslowice.Api` i profil `Dashboard`, naciśnij **F5**. Poczekaj na otwarcie `http://localhost:5173/`.
2. Otwórz stronę **Stan wód** (albo `http://localhost:5173/water`) — powinna pokazać listę i mapę stacji (ok. 21).
3. Sprawdź w DevTools (Network), że żądanie `GET /api/water-level` wraca z nagłówkiem `Server: Kestrel` (nie Express) i statusem `200`.
4. Sprawdź bezpośrednio:
   - `http://127.0.0.1:5274/api/water-level` → tablica stacji,
   - `http://127.0.0.1:5274/api/water-level/analysis?previousLevel=100&currentLevel=120&warningLevel=110&alarmLevel=150` → `status: warning`, `trend: Rising`, `change: 20`.
5. Otwórz stronę **AED** — 14 punktów nadal działa (proxy `/api/aed` → .NET), oraz np. **Toalety**/**Eko** — nadal z Express.
6. W terminalu w katalogu głównym (przy uruchomionym Dashboardzie) można uruchomić `npm --prefix frontend run check:api`.
7. Testy: `dotnet test` w katalogu głównym (18 testów, bez zależności od IMGW).

## 12. Proponowana nazwa commita

`Complete water level migration with caching and IMGW error handling`

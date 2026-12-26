# Raport poprawek po code review — moduł jakości powietrza

Data: 2026-12-26
Zakres: poprawki do migracji `GET /api/air` i `GET /api/air-history` (ASP.NET Core 10)

## 1. Przyczyna i rozwiązanie problemu: utrata last-good cache

### Przyczyna

`AirQualityService` traktował pustą listę wyników budowania stacji jako poprawny wynik źródła. Gdy GIOŚ zwracał poprawną listę stacji, ale wszystkie żądania szczegółów stacji kończyły się błędem HTTP 503, `BuildGiosSensorsAsync` zwracał pustą listę. Serwis zapisywał ją do cache 30-minutowego i do wpisu `LastGood`, nadpisując wcześniejsze poprawne dane. Analogiczny problem istniał dla Airly, gdy wszystkie żądania pomiarów instalacji kończyły się błędem, oraz dla historii Airly, gdy odpowiedź nie zawierała tablicy `history` (np. `{}` lub `null`).

### Rozwiązanie

- `BuildGiosSensorsAsync` zwraca teraz `GiosFetchResult` z liczbą wybranych stacji, liczbą nieudanych stacji i listą udanych wyników.
- Jeśli wybrano co najmniej jedną stację i wszystkie żądania szczegółów zawiodły, serwis loguje błąd i zwraca ostatni poprawny cache **bez** nadpisywania cache bieżącego i `LastGood`.
- Prawidłowa pusta odpowiedź GIOŚ (brak stacji w promieniu 20 km) nadal zwraca pustą listę i jest zapisywana w cache — jest rozróżniana od awarii wszystkich wybranych stacji.
- Częściowo dostępne źródło nadal zwraca udane stacje. Cache bieżący dostaje wynik częściowy, a `LastGood` jest nadpisywany tylko przy kompletnym sukcesie albo gdy nie istniał wcześniejszy wpis (dzięki temu awaria wszystkich stacji nie niszczy ostatniego pełnego wyniku).
- Airly: analogiczna logika — jeśli lista instalacji była niepusta, a wszystkie pomiary instalacji zawiodły, zwracany jest `LastGood` bez nadpisania cache. Częściowy sukces nadal zwraca dostępne instalacje.
- `AirHistoryService.BuildHistory` zwraca `null` dla odpowiedzi bez tablicy `history` (brak właściwości, `null`, pusty body). Taki wynik jest traktowany jako niepełna odpowiedź Airly i powoduje fallback do `LastGood` bez nadpisania cache. Prawidłowa pusta tablica `history: []` nadal jest poprawną pustą odpowiedzią.

## 2. Przyczyna i rozwiązanie problemu: limity czasu

### Przyczyna

Klienci GIOŚ i Airly mieli 30-sekundowy timeout pojedynczego żądania, a cała operacja pobierania mogła trwać dłużej niż 15 s. Frontend (`frontend/src/data/resources.ts`) przerywa żądanie `/api/air` po 15 s, więc mógł nie doczekać odpowiedzi z danymi lub cache.

### Rozwiązanie

- Timeout pojedynczego żądania w `GiosClient` i `AirlyClient` zmniejszono z 30 s do 10 s; historia nadal ma 10 s na żądanie.
- `AirQualityService` ma limit całej operacji odświeżenia jednego źródła wynoszący 12 s (`CancellationTokenSource.CreateLinkedTokenSource` + `CancelAfter`), obejmujący także oczekiwanie na blokadę odświeżania. GIOŚ i Airly są pobierane równolegle, więc całe żądanie `/api/air` mieści się poniżej 15 s.
- Po przekroczeniu limitu źródło zwraca ostatni poprawny cache (albo `null`, jeśli go nie ma), a drugie źródło może nadal zwrócić swoje dane.
- `AirHistoryService` ma analogiczny limit 12 s całej operacji (żądanie do Airly ma 10 s), z fallbackiem do `LastGood`.
- Nie zwiększano frontendowego timeoutu 15 s ani nie zmieniano timeoutów innych modułów (`ImgwClient`, `AedService`).

## 3. Przyczyna i rozwiązanie problemu: HTTP 429 / Retry-After

### Przyczyna

Kod HTTP 429 był tylko logowany. Kolejne żądania mogły natychmiast ponownie uderzać w ograniczone API, zużywając limit Airly.

### Rozwiązanie

- Dodano `RateLimitExceededException` z `RetryAfter` oraz metodą `FromResponse`, która odczytuje nagłówek `Retry-After` w postaci liczby sekund (`Delta`) lub daty HTTP (`Date`). Wartości zerowe/ujemne są ignorowane.
- `GiosClient` i `AirlyClient` rzucają `RateLimitExceededException` przy odpowiedzi HTTP 429.
- `AirQualityService` i `AirHistoryService` zapisują cooldown w `IMemoryCache`:
  - GIOŚ: klucz `AirQuality:Gios:RateLimit`,
  - Airly: wspólny klucz `Airly:RateLimit` dla bieżących pomiarów i historii.
- Domyślny cooldown bez poprawnego `Retry-After` to 5 minut; podany `Retry-After` jest respektowany.
- Podczas aktywnego cooldownu serwisy nie wysyłają żądań do źródła i zwracają `LastGood` lub wynik drugiego źródła. Wspólny klucz Airly oznacza, że 429 z `/api/air` blokuje też natychmiastowe żądania `/api/air-history`.
- Nie dodano automatycznych, agresywnych ponowień; po wygaśnięciu cooldownu następne żądanie może ponownie spróbować pobrać dane.
- 429 w pojedynczych stacjach/instalacjach w ramach jednej partii również ustawia cooldown (kolejne odświeżenia go respektują); trwające już żądania tej samej partii nie są przerywane.

## 4. Przyczyna i rozwiązanie problemu: nieograniczony cache historii

### Przyczyna

`AirHistoryService` zapisywał wpisy `AirHistory:{installationId}` oraz `AirHistory:{installationId}:LastGood` dla dowolnej liczby identyfikatorów, a wpis `LastGood` nie miał terminu ważności. Przy wielu różnych `installationId` cache mógł rosnąć bez ograniczeń i przechowywać dane bezterminowo.

### Rozwiązanie

- Wpisy historii są ograniczone do maksymalnie 32 instalacji (`MaxCachedInstallations`). `AirHistoryService` prowadzi listę ostatnio zapisanych identyfikatorów; przy przekroczeniu limitu usuwa z cache zarówno wpis bieżący, jak i `LastGood` najstarszej instalacji.
- `LastGood` historii ma teraz 24-godzinny termin ważności (`LastGoodDurationHours = 24`), a cache bieżący nadal 10 minut.
- Indywidualny identyfikator instalacji nadal jest częścią klucza cache (`AirHistory:{installationId}`), więc dane różnych instalacji nie mieszają się.

## 5. Zachowanie architektury i zakres zmian

- Zachowano podział na Controllers / Services / Models / DTOs oraz istniejące DI (`IHttpClientFactory`, `IMemoryCache`, `ILogger<T>`).
- Dodano tylko jedną małą klasę `RateLimitExceededException` (wspólna obsługa 429 i `Retry-After`).
- Nie dodano bibliotek ani nie zmieniano innych modułów.
- Zmienione pliki w tej poprawce:
  - `backend/SmartMyslowice.Api/Services/RateLimitExceededException.cs` (nowy),
  - `backend/SmartMyslowice.Api/Services/GiosClient.cs`,
  - `backend/SmartMyslowice.Api/Services/AirlyClient.cs`,
  - `backend/SmartMyslowice.Api/Services/AirQualityService.cs`,
  - `backend/SmartMyslowice.Api/Services/AirHistoryService.cs`,
  - `backend/SmartMyslowice.Tests/AirQualityTestSupport.cs`,
  - `backend/SmartMyslowice.Tests/AirQualityServiceTests.cs`,
  - `backend/SmartMyslowice.Tests/AirHistoryServiceTests.cs`,
  - `AirQuality_CodeReview_Fixes.md` (ten raport).
- Nie zmieniano sekretów, konfiguracji VPS ani plików frontendu w tej rundzie.

## 6. Dodane testy regresyjne i ich wyniki

Dodano 9 nowych przypadków testowych (oraz rozszerzono istniejący test historii o sprawdzenie cooldownu):

- GIOŚ:
  - `GetAirQualityAsync_PreservesLastGoodGiosDataWhenAllStationRequestsFail` — po wygaśnięciu cache wszystkie żądania stacji zwracają 503; serwis zwraca poprzednie dane zamiast pustej listy.
  - `GetAirQualityAsync_ReturnsEmptyListForValidEmptyGiosResponse` — prawidłowa pusta lista stacji nadal zwraca `[]`.
- Airly:
  - `GetAirQualityAsync_PreservesLastGoodAirlyDataWhenAllMeasurementsFail` — po wygaśnięciu cache wszystkie pomiary instalacji zwracają 503; zachowany jest poprzedni wynik Airly.
- Limit czasu:
  - `GetAirQualityAsync_ReturnsLastGoodWithinRefreshTimeout` — źródło zawiesza się, operacja kończy się w skonfigurowanym krótkim limicie testowym i zwraca `LastGood`.
- HTTP 429:
  - `GetAirQualityAsync_BacksOffAfterGios429UsingRetryAfter` — pierwsze 429 z `Retry-After: 120` blokuje kolejne żądanie, a po 121 s następuje ponowna próba.
  - `GetAirQualityAsync_SharesAirlyRateLimitCooldownWithAirHistory` — 429 Airly z `/api/air` blokuje także żądanie `/api/air-history` (wspólny cooldown).
  - `GetHistoryAsync_ReturnsUnavailableWhenAirlyFailsWithoutCache` — rozszerzony: drugie żądanie w trakcie cooldownu nie wykonuje kolejnego wywołania HTTP.
- Historia:
  - `GetHistoryAsync_PreservesLastGoodWhenResponseIsIncomplete` — odpowiedź `{}` bez `history` nie nadpisuje ostatniego poprawnego wyniku.
  - `GetHistoryAsync_LimitsCachedInstallations` — po 33 instalacjach najstarszy wpis jest usuwany, a najnowsze pozostają w cache.
  - `GetHistoryAsync_ExpiresLastGoodCache` — `LastGood` historii wygasa po 24 godzinach.

Rzeczywiste wyniki uruchomienia:

- `dotnet test backend/SmartMyslowice.Tests/SmartMyslowice.Tests.csproj` → **55/55 zaliczonych, 0 niepowodzeń** (wcześniej 46/46; dodano 9 testów).
- `dotnet build SmartMyslowice.slnx --nologo` → **powodzenie**, 0 błędów, 0 ostrzeżeń.
- `npm --prefix frontend test -- --run` → **44/44 zaliczonych w 8 plikach**.
- `npm --prefix frontend run build` → **powodzenie** (Vite 6.4.2).

Nie wykonano git commit ani git push; zmiany pozostają do ponownego niezależnego code review.

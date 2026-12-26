# Raport końcowej poprawki — jakość powietrza

Data: 2026-12-26
Zakres: przypadek brzegowy w `AirQualityService.cs` (GIOŚ/Airly)

## Przyczyna

`TryGetLatestMeasurementAsync` i `TryGetAirIndexAsync` zamieniały każdy błąd pobierania na `null`. `BuildGiosSensorAsync` tworzył więc poprawny obiekt `AirSensorDto` z `pm25 = null`, `pm10 = null` i `updatedAt = null`, mimo że wszystkie żądania `getData` i `getIndex` zakończyły się HTTP 503. Po wygaśnięciu cache taki obiekt nadpisywał poprzednie poprawne dane (PM2.5 = 20, PM10 = 25) i ich czas pomiaru.

## Zastosowana poprawka

- Pomocnicze metody GIOŚ zwracają teraz `(bool Success, Value)` i rozróżniają prawidłowy brak pomiaru/indeksu od awarii HTTP, timeoutu lub nieprawidłowego JSON.
- `BuildGiosSensorAsync` liczy próby pobrania pomiarów i indeksu oraz liczbę nieudanych prób. Jeśli istniały czujniki PM i wszystkie próby (pomiary oraz indeks) zawiodły, stacja jest zwracana jako `null` — wtedy zewnętrzna logika `AirQualityService` zachowuje ostatnie poprawne dane (łącznie z oryginalnym `updatedAt`).
- Prawidłowe brakujące pomiary nadal pozostają `null` (nie są zastępowane fikcyjnymi wartościami). Częściowy sukces (np. PM10 działa, PM2.5 i indeks zawodzą) nadal zwraca obiekt z dostępnymi danymi.
- Analogiczny przypadek w Airly: odpowiedź HTTP 200 bez obiektu `current` (`null` lub `current: null`) jest traktowana jako niepełna odpowiedź i nie nadpisuje ostatniego poprawnego wyniku Airly. Obiekt `current` z pustymi wartościami nadal jest prawidłowym wynikiem częściowym z `null`.

Zmienione pliki:
- `backend/SmartMyslowice.Api/Services/AirQualityService.cs`
- `backend/SmartMyslowice.Tests/AirQualityServiceTests.cs`
- `AirQuality_Final_Fix.md` (ten raport)

Nie zmieniano innych modułów, sekretów ani konfiguracji VPS.

## Testy regresyjne

- `GetAirQualityAsync_PreservesLastGoodWhenAllGiosMeasurementAndIndexRequestsFail` — dokładny scenariusz z review: pierwszy odczyt PM2.5 = 20, PM10 = 25, po 31 min wszystkie `getData` i `getIndex` zwracają 503; wynik zachowuje PM2.5 = 20, PM10 = 25, jakość `moderate` i `updatedAt = "2026-12-26 14:20:30"`.
- `GetAirQualityAsync_KeepsPartialGiosMeasurementsWhenOtherRequestsFail` — PM2.5 i indeks zawodzą, PM10 działa; zwracany jest obiekt z `pm25 = null`, `pm10 = 25`, jakość `unknown`.
- `GetAirQualityAsync_PreservesLastGoodAirlyDataWhenCurrentIsMissing` — po 31 min Airly zwraca `current: null`; zachowane są poprzednie PM2.5 = 20, PM10 = 25 i `updatedAt = "2026-12-26 14:00"`.

## Rzeczywiste wyniki

- `dotnet test backend/SmartMyslowice.Tests/SmartMyslowice.Tests.csproj` → **58/58 zaliczonych, 0 niepowodzeń** (wcześniej 55/55; dodano 3 testy).
- `dotnet build SmartMyslowice.slnx --nologo` → **powodzenie**, 0 błędów, 0 ostrzeżeń.

Nie wykonano git commit ani git push; zmiany pozostają do niezależnego code review.

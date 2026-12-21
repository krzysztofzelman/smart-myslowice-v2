# Raport końcowy — redesign Smart Mysłowice

## 1. Jak wyglądała aplikacja przed zmianami

- Nagłówek zajmował ok. 300 px wysokości (duży serifowy tytuł, osobny pasek nawigacji, zegar w karcie).
- Interfejs opierał się na `Space Grotesk` / `DM Serif Display`, dekoracyjnych emoji i przypadkowych gradientach.
- Mapy korzystały z kafelków CARTO, które zwracały **„API KEY REQUIRED”** — podkład mapy był bezużyteczny w AED i Wodach.
- Pogoda z `/api/weather` zwracała `_mock: true`, ale była prezentowana jak dane aktualne (także w nagłówku i na stronie głównej).
- `AirPage.tsx` liczył aktywne stacje przez `validPm25.length`, choć lista pokazywała też stacje z samym PM10 — licznik nie zgadzał się z listą.
- Asystent AI miał pływający przycisk z emoji robota, który zasłaniał treść i dolną nawigację na telefonie.
- Na stronie powietrza ostatnia karta bywała wyśrodkowana osobno, a błędy/braki danych nie były spójnie oznaczone.
- Zrzuty „przed” zapisane w `.ui-report/shots-before/`.

## 2. Koncepcja wizualna

Nowoczesny, spokojny system Smart City oparty na:

- głębokim granacie, chłodnej bieli i subtelnych szarościach,
- turkusie jako kolorze przewodnim, szmaragdzie i błękicie jako kolorach uzupełniających,
- semantycznych kolorach ostrzeżeń i błędów,
- typografii **Inter** (pełne polskie znaki, `tabular-nums` dla liczb),
- siatce odstępów 4/8 px, wspólnych tokenach CSS dla kolorów, typografii, promieni, cieni i animacji,
- ikonach **Lucide React** zamiast dekoracyjnych emoji,
- oryginalnym znaku graficznym SVG (`BrandMark`) inspirowanym zbiegiem rzek — bez herbu miasta.

Nowy układ to kompaktowy, sticky nagłówek (ok. 68 px na desktopie, 56 px na telefonie) z nawigacją desktopową oraz dolną nawigacją mobilną.

## 3. Co zmieniono w modułach

- **Przegląd (`/`)**: nowy dashboard Bento z pogodą (dominujący panel), mapą Mysłowic z AED, jakością powietrza, stanem wód, kartą AED z szybkim wyszukiwaniem najbliższego defibrylatora i skrótami do usług. Routing: `/` = Przegląd, `/air` = Jakość Powietrza.
- **Jakość powietrza (`/air`)**: naprawiony licznik stacji (jedna definicja: PM2.5 lub PM10), podsumowanie PM2.5/PM10, skala jakości, karty stacji w siatce bez „osieroconej” karty, czytelne `Brak danych`, jednostki µg/m³, czas pomiaru, źródło, modal historii 24 h z Chart.js i motywami.
- **Pogoda (`/weather`)**: duża temperatura, animowane ikony pogodowe, odczuwalna, wilgotność, wiatr, wschód/zachód słońca, pasek położenia słońca. Pola ciśnienia/widoczności/UV pojawiają się tylko, gdy są w danych; w przeciwnym razie jest uczciwa informacja o braku tych danych w źródle. Wyraźne oznaczenie `_mock`.
- **AED (`/aed`)**: czytelny baner 112, statystyki (w tym uczciwe „Brak danych o dostępie” zamiast fikcyjnych 100% publicznie dostępnych), mapa + lista obok siebie na desktopie, przełącznik mapa/lista na telefonie, wyszukiwanie, filtr 24/7, geolokalizacja, odległości, powiązanie wyboru z markerem.
- **Wody (`/water`)**: wspólna mapa i lista, wybór stacji powiązany z markerem, geolokalizacja, wyszukiwanie, filtry statusu, legenda, poziomy w cm, progi ostrzegawcze/alarmowe, czas pomiaru, oznaczenie przybliżonej lokalizacji. Trendy nie są pokazywane bez wiarygodnych danych historycznych.
- **Eko (`/eco`)**: ikony kategorii, wyszukiwanie, filtr kategorii, karty z godzinami, telefonem, listą przyjmowanych odpadów, mapa punktów z współrzędnymi i nawigacja zewnętrzna.
- **Toalety (`/toilets`)**: wyszukiwanie, filtry 24/7 / bezpłatne / płatne, czytelne godziny i opłaty, nawigacja zewnętrzna. Brak mapy, bo dane źródłowe nie zawierają współrzędnych.
- **Asystent AI**: usunięte emoji robota, elegancka ikona, panel rozmowy w stylu aplikacji, przycisk przeniesiony do nagłówka (nie zasłania treści ani nawigacji), obsługa telefonu i czytelny komunikat błędu przy niedostępnej usłudze. Backend asystenta nietknięty.
- **Motywy**: Dzień / Zmierzch / Noc / Auto, ręczne przełączanie w nagłówku, automatyczne na podstawie wschodu/zachodu słońca (dla `_mock` — lokalny zegar zamiast fikcyjnych godzin).
- **Dostępność**: skip link, semantyczne nagłówki, widoczne `focus-visible`, `aria-*`, `prefers-reduced-motion`, kontrast i responsywność 320–1920 px.

## 4. Komponenty współdzielone

Nowe lub przebudowane: `BrandMark`, `WeatherIcon`, `PageHeader`, `Notice`, `Button`, `SearchInput`, `SegmentedControl`, `MapView`, `MapFlyTo`, `ClusteredMarkers`, `CityBorder` (z cache GeoJSON), `AirHistoryModal`, `AssistantContext`, a także:

- `src/data/resources.ts` — wspólny cache i deduplikacja pobrań (`useWeather`, `useAir`, `useWater`, `useAed`, `useToilets`, `useEco`) — brak wielokrotnego pobierania tych samych danych,
- `utils/air.ts`, `utils/weather.ts`, `utils/water.ts`, `utils/format.ts`, `utils/errors.ts`, `utils/mapConfig.ts`, `utils/mapIcons.ts`.

## 5. Rozwiązanie problemu map CARTO

- Domyślny podkład to teraz **OpenStreetMap** (`tile.openstreetmap.org`) z poprawną atrybucją, bez wymaganego klucza API.
- Możliwość nadpisania dostawcy przez opcjonalne `VITE_MAP_TILE_URL` / `VITE_MAP_TILE_ATTRIBUTION` (opisane w `.env.example`).
- Wspólny `MapView` + `MapFlyTo` + `ClusteredMarkers` (grupowanie nakładających się markerów, wybrany marker zawsze widoczny osobno).
- Profesjonalne markery SVG, ostylowane popupy, kontrolki i motywy ciemne przez filtr kafelków.
- Obsługa błędu kafelków z przyciskiem ponownego ładowania.
- Poprawiony CSP w `server.js` (`https://tile.openstreetmap.org`) oraz `sw.js` — service worker pomija żądania cross-origin, dzięki czemu kafelki nie są blokowane przez `connect-src` i nie są cache’owane przez SW (zgodnie z zasadami OSM).
- Granica miasta pobierana raz i cache’owana.
- Zweryfikowano wizualnie: kafelki OSM zawierają ulice, nazwy miejscowości i drogi (brak CARTO).

## 6. Zależności

Dodano wyłącznie `lucide-react` (`^1.94.0`) w `frontend/package.json` / `package-lock.json`. Playwright posłużył wyłącznie do lokalnej weryfikacji (bez dodawania go do zależności projektu). Pozostałe zależności bez zmian.

## 7. Wyniki testów

- `npm --prefix frontend run build` — **OK** (build produkcyjny).
- `npm --prefix frontend test -- --run` — **44/44 testów** (w tym nowy test regresji licznika stacji powietrza).
- `npx tsc --noEmit` — **0 błędów**.
- `npx eslint .` — **0 błędów i ostrzeżeń**.
- `npm --prefix frontend run check:api` — **OK** (AED 14 lokalizacji, 3000 identycznych bajtów, wszystkie trasy i kody HTTP).
- `dotnet build SmartMyslowice.slnx` — bezpośredni build nie mógł nadpisać plików w `bin/` (proces API uruchomiony przez F5, PID 12224); build z osobnym `OutDir` — **powodzenie**. Nie zatrzymywałem procesu Visual Studio.
- `dotnet test SmartMyslowice.slnx --no-build` — **5/5 zaliczonych**.
- Weryfikacja Playwright: **49/49 sprawdzeń** + weryfikacja produkcyjna pod Express/Helmet **4/4**; zero błędów konsoli; wszystkie szerokości 320–1920 px bez poziomego przewijania; brak obciętych tekstów; geolokalizacja i odmowa uprawnień; wszystkie motywy na wszystkich trasach; PL/EN; stany błędów API; dane demo; błąd kafelków; wykresy z tooltipami; działanie istniejącej instancji F5.

## 8. Zrzuty ekranów

Wszystkie zrzuty przed i po są w lokalnym katalogu wykluczonym z Git (`.ui-report/` w `.gitignore`):

- `.ui-report/shots-before/` — stan przed redesignem (desktop + mobile).
- `.ui-report/shots-final/` — zrzuty końcowe desktop/mobile, m.in.:
  - `desktop-overview.png`, `desktop-air.png`, `desktop-weather.png`, `desktop-aed.png`, `desktop-water.png`, `desktop-eco.png`, `desktop-toilets.png`,
  - `mobile-overview.png`, `mobile-air.png`, `mobile-weather.png`, `mobile-aed.png`, `mobile-water.png`, `mobile-eco.png`, `mobile-toilets.png`, `mobile-view-*.png`,
  - `theme-light-desktop.png`, `theme-dusk-desktop.png`, `theme-dark-desktop.png`,
  - `desktop-overview-en.png`, `mobile-overview-en.png`, `mobile-overview-light.png`,
  - `desktop-air-chart-dark.png`, `desktop-air-chart-light.png`, `desktop-ai-assistant.png`, `mobile-ai-assistant.png`,
  - `desktop-map-error.png`, `desktop-api-error.png`, `prod-overview-csp.png`, `prod-aed-csp.png`,
  - `verify-report.json` z wynikami 49 sprawdzeń.
- `.ui-report/shots-iter1/` i `.ui-report/shots-iter2/` — iteracje robocze.

## 9. Pozostałe problemy i ograniczenia

- `/api/weather` (OpenWeatherMap) nie zwraca obecnie kierunku wiatru, ciśnienia, widoczności ani UV — UI pokazuje tylko dostępne dane i jawnie informuje o braku reszty.
- Brak `OWM_API_KEY` i `AIRLY_API_KEY` w lokalnym środowisku powoduje dane demonstracyjne pogody (wyraźnie oznaczone w nagłówku, na Przeglądzie i Pogodzie) oraz brak stacji Airly (historia 24 h była weryfikowana na danych przechwyconych przez Playwright).
- `/api/air` nadal może zwracać `_mock` jako tablicę (JSON gubi właściwość `_mock` na tablicy) — mock wykrywany po nazwach `(mock)` i oznaczany jako dane demonstracyjne.
- Brak wiarygodnych danych historycznych wód — trendy nie są wyświetlane (zgodnie z wymaganiem).
- Bezpośredni `dotnet build` na działającym API z F5 nadal napotka blokadę pliku w `bin/` — to zachowanie środowiska, nie błąd kodu.
- README nadal opisuje częściowo stary stan (np. nawigację i kafelki CARTO) — nie zmieniałem go, aby nie naruszać istniejących niezacommitowanych zmian.
- Nie wykonywano commitów, push ani wdrożenia na VPS; nie sterowałem otwartymi oknami Chrome ani Visual Studio.

## 10. Rekomendacje dalszego rozwoju

- Dodać prawdziwe klucze `OWM_API_KEY` i `AIRLY_API_KEY`, aby korzystać z pełnych danych i historii 24 h.
- Rozszerzyć kontrakt `/api/weather` o ciśnienie, widoczność, UV i kierunek wiatru — UI jest już przygotowane na te pola.
- Dopisać testy jednostkowe dla `weather`/`water`/`eco`/`toilets`, `mapConfig` i `ClusteredMarkers`.
- Rozważyć lazy-loading Leafleta i Chart.js poza ścieżką krytyczną oraz dalszy podział dużych stron na mniejsze sekcje.
- Zaktualizować README/DEPLOY o nowe trasy (`/` = Przegląd, `/air` = Powietrze), OSM i service worker v3.
- Wdrożyć weryfikację E2E (Playwright) w CI oraz audyt WCAG (np. axe-core) jako stały element pipeline.

import { useEffect, useState } from 'react';
import { useWeather } from '../data/resources';

export type Theme = 'light' | 'dusk' | 'dark';
export type ThemeMode = 'auto' | Theme;

function fallbackThemeByHour(now: Date): Theme {
  const hour = now.getHours();
  if (hour >= 7 && hour < 19) return 'light';
  if (hour >= 5 && hour < 7) return 'dusk';
  if (hour >= 19 && hour < 21) return 'dusk';
  return 'dark';
}

/**
 * Automatyczny motyw na podstawie rzeczywistego wschodu/zachodu słońca.
 * Dane demonstracyjne (_mock) mają sztuczne godziny wschodu/zachodu,
 * więc w ich przypadku używamy lokalnego zegara zamiast fikcyjnych wartości.
 */
export function useTheme(): Theme {
  const { data: weather } = useWeather();
  const [theme, setTheme] = useState<Theme>(() => fallbackThemeByHour(new Date()));

  useEffect(() => {
    const sunTimes =
      weather && !weather._mock && weather.sunrise && weather.sunset
        ? { sunrise: weather.sunrise * 1000, sunset: weather.sunset * 1000 }
        : null;

    function computeTheme() {
      const now = Date.now();
      if (!sunTimes) {
        setTheme(fallbackThemeByHour(new Date(now)));
        return;
      }
      const DUSK_MS = 30 * 60 * 1000;
      const isDawn = now >= sunTimes.sunrise - DUSK_MS && now < sunTimes.sunrise + DUSK_MS;
      const isDusk = now >= sunTimes.sunset - DUSK_MS && now < sunTimes.sunset + DUSK_MS;
      const isDay = now >= sunTimes.sunrise + DUSK_MS && now < sunTimes.sunset - DUSK_MS;

      if (isDay) setTheme('light');
      else if (isDawn || isDusk) setTheme('dusk');
      else setTheme('dark');
    }

    computeTheme();
    const id = setInterval(computeTheme, 60 * 1000);
    return () => clearInterval(id);
  }, [weather]);

  return theme;
}

import type { Translations } from '../i18n/translations';

export type WeatherKind =
  | 'clear'
  | 'night'
  | 'partly'
  | 'nightCloudy'
  | 'cloudy'
  | 'showers'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'fog';

export function getWeatherKind(iconCode?: string | null): WeatherKind {
  if (!iconCode) return 'cloudy';
  const prefix = iconCode.slice(0, 2);
  const isNight = iconCode.endsWith('n');
  switch (prefix) {
    case '01':
      return isNight ? 'night' : 'clear';
    case '02':
      return isNight ? 'nightCloudy' : 'partly';
    case '03':
    case '04':
      return 'cloudy';
    case '09':
      return 'showers';
    case '10':
      return 'rain';
    case '11':
      return 'storm';
    case '13':
      return 'snow';
    case '50':
      return 'fog';
    default:
      return 'cloudy';
  }
}

export function getWeatherLabel(kind: WeatherKind, t: Translations): string {
  const labels: Record<WeatherKind, string> = {
    clear: t.weatherConditions.clear,
    night: t.weatherConditions.night,
    partly: t.weatherConditions.partly,
    nightCloudy: t.weatherConditions.nightCloudy,
    cloudy: t.weatherConditions.cloudy,
    showers: t.weatherConditions.showers,
    rain: t.weatherConditions.rain,
    storm: t.weatherConditions.storm,
    snow: t.weatherConditions.snow,
    fog: t.weatherConditions.fog,
  };
  return labels[kind];
}

export function getWindDirectionLabel(deg: number): string {
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const normalized = ((deg % 360) + 360) % 360;
  return directions[Math.round(normalized / 45) % 8];
}

export function isWeatherMock(data: { _mock?: boolean } | null | undefined): boolean {
  return Boolean(data?._mock);
}

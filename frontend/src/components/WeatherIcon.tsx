import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun } from 'lucide-react';
import type { WeatherKind } from '../utils/weather';
import { getWeatherKind } from '../utils/weather';
import styles from './WeatherIcon.module.css';

const ICONS: Record<WeatherKind, typeof Sun> = {
  clear: Sun,
  night: Moon,
  partly: CloudSun,
  nightCloudy: CloudMoon,
  cloudy: Cloud,
  showers: CloudRain,
  rain: CloudRain,
  storm: CloudLightning,
  snow: CloudSnow,
  fog: CloudFog,
};

const ANIMATION: Record<WeatherKind, string> = {
  clear: styles.sun,
  night: styles.moon,
  partly: styles.sun,
  nightCloudy: styles.moon,
  cloudy: styles.cloud,
  showers: styles.rain,
  rain: styles.rain,
  storm: styles.storm,
  snow: styles.snow,
  fog: styles.cloud,
};

interface WeatherIconProps {
  code?: string | null;
  size?: number;
  animated?: boolean;
  className?: string;
}

export default function WeatherIcon({ code, size = 24, animated = false, className = '' }: WeatherIconProps) {
  const kind = getWeatherKind(code);
  const Icon = ICONS[kind];
  return (
    <span
      className={`${styles.wrap} ${animated ? ANIMATION[kind] : ''} ${className}`}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      <Icon size={size} strokeWidth={1.75} />
    </span>
  );
}

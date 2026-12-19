import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cloud, Languages, Moon, Sparkles, Sun, Sunrise, SunMoon, type LucideIcon } from 'lucide-react';
import BrandMark from './BrandMark';
import { useAssistantContext } from '../AssistantContext';
import WeatherIcon from './WeatherIcon';
import { DesktopNav } from './Nav';
import { useThemeContext } from '../ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { useWeather } from '../data/resources';
import { getWeatherKind, getWeatherLabel } from '../utils/weather';
import { formatDateLong, formatDateNumeric, formatTime } from '../utils/format';
import type { ThemeMode } from '../hooks/useTheme';
import styles from './Header.module.css';

const THEME_ICON: Record<ThemeMode, LucideIcon> = {
  auto: SunMoon,
  light: Sun,
  dusk: Sunrise,
  dark: Moon,
};

export default function Header() {
  const [now, setNow] = useState(() => new Date());
  const { data: weather, loading: weatherLoading } = useWeather();
  const { mode, cycleTheme } = useThemeContext();
  const { t, lang, toggleLang } = useLanguage();
  const assistant = useAssistantContext();

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = formatTime(now, lang);
  const dateLong = formatDateLong(now, lang);
  const dateShort = formatDateNumeric(now, lang);

  const modeLabel = mode === 'auto'
    ? t.header.themeAuto
    : mode === 'light'
      ? t.header.themeDay
      : mode === 'dusk'
        ? t.header.themeDusk
        : t.header.themeNight;
  const ThemeIcon = THEME_ICON[mode];

  const weatherLabel = weather ? getWeatherLabel(getWeatherKind(weather.icon), t) : null;
  const tempLabel = weather ? `${Math.round(weather.temp)}°` : '--°';
  const weatherAria = weather
    ? `${t.weatherPage.title}: ${tempLabel}, ${weatherLabel}${weather._mock ? ` (${t.common.demoData})` : ''}`
    : t.header.loadingWeather;

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to="/" className={styles.brand} aria-label={t.header.title}>
          <BrandMark size={30} />
          <span className={styles.brandText}>
            <span className={styles.brandName}>{t.header.title}</span>
            <span className={styles.brandSubMobile}>{timeStr} · {dateShort}</span>
            <span className={styles.brandSubDesktop}>{t.app.brandSubtitle}</span>
          </span>
        </Link>

        <DesktopNav />

        <div className={styles.controls}>
          <Link
            to="/weather"
            className={styles.weatherChip}
            aria-label={weatherAria}
            title={weatherLabel ?? t.header.loadingWeather}
          >
            {weather ? (
              <WeatherIcon code={weather.icon} size={19} />
            ) : (
              <Cloud size={18} strokeWidth={1.9} aria-hidden="true" />
            )}
            <span className={styles.weatherTemp}>
              {weatherLoading && !weather ? '…' : tempLabel}
            </span>
            {weather?._mock && (
              <span className={styles.demoTag} title={t.common.demoData}>
                {t.common.demoShort}
              </span>
            )}
          </Link>

          <div className={styles.clock} title={dateLong}>
            <span className={styles.clockTime}>{timeStr}</span>
            <span className={styles.clockDate}>{dateLong}</span>
            <span className="srOnly">{t.header.clockLabel}</span>
          </div>

          <button
            type="button"
            className={styles.langSwitch}
            onClick={toggleLang}
            aria-label={`${t.header.languageSwitchTitle}: ${t.header.languageSwitch}`}
            title={`${t.header.languageSwitchTitle}: ${t.header.languageSwitch}`}
          >
            <Languages size={15} strokeWidth={2} aria-hidden="true" />
            <span>{lang === 'pl' ? 'EN' : 'PL'}</span>
          </button>

          <button
            type="button"
            className={styles.themeBtn}
            onClick={cycleTheme}
            title={`${t.header.themeTitle}: ${modeLabel}`}
            aria-label={`${t.header.themeTitle}: ${modeLabel}`}
          >
            <ThemeIcon size={17} strokeWidth={2} aria-hidden="true" />
            <span className={styles.themeLabel}>{modeLabel}</span>
          </button>

          <button
            type="button"
            className={`${styles.themeBtn} ${assistant?.open ? styles.assistantActive : ''}`}
            onClick={() => assistant?.toggle()}
            title={assistant?.open ? t.aiAssistant.close : t.aiAssistant.title}
            aria-label={assistant?.open ? t.aiAssistant.close : t.aiAssistant.open}
            aria-pressed={assistant?.open ?? false}
          >
            <Sparkles size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

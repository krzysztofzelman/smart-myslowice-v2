import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  CloudSun,
  Droplets,
  Eye,
  Gauge,
  MapPin,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import Button from '../components/Button';
import WeatherIcon from '../components/WeatherIcon';
import { useWeather } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import {
  getWeatherKind,
  getWeatherLabel,
  getWindDirectionLabel,
  isWeatherMock,
  type WeatherKind,
} from '../utils/weather';
import { formatDateTimeShort, formatDateLong, formatTime, formatTimeFromValue } from '../utils/format';
import { formatResourceError } from '../utils/errors';
import styles from './WeatherPage.module.css';

const HERO_TINT: Record<WeatherKind, string> = {
  clear: 'color-mix(in srgb, var(--color-sun) 22%, transparent)',
  night: 'color-mix(in srgb, var(--color-accent) 18%, transparent)',
  partly: 'color-mix(in srgb, var(--color-sun) 14%, transparent)',
  nightCloudy: 'color-mix(in srgb, var(--color-accent) 12%, transparent)',
  cloudy: 'color-mix(in srgb, var(--color-neutral) 14%, transparent)',
  showers: 'color-mix(in srgb, var(--color-accent) 20%, transparent)',
  rain: 'color-mix(in srgb, var(--color-accent) 22%, transparent)',
  storm: 'color-mix(in srgb, var(--color-warning) 18%, transparent)',
  snow: 'color-mix(in srgb, var(--color-accent) 16%, transparent)',
  fog: 'color-mix(in srgb, var(--color-neutral) 16%, transparent)',
};

function formatDaylight(ms: number): string {
  if (ms <= 0) return '--';
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} h ${minutes} min`;
}

export default function WeatherPage() {
  const { data: weather, loading, error, updatedAt, refresh } = useWeather();
  const { t, lang } = useLanguage();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const kind = getWeatherKind(weather?.icon);
  const conditionLabel = weather ? getWeatherLabel(kind, t) : null;
  const mock = isWeatherMock(weather);

  const sunInfo = useMemo(() => {
    if (!weather || !weather.sunrise || !weather.sunset) return null;
    const sunrise = weather.sunrise * 1000;
    const sunset = weather.sunset * 1000;
    const span = sunset - sunrise;
    const current = now.getTime();
    const ratio = span > 0 ? Math.min(Math.max((current - sunrise) / span, 0), 1) : 0;
    const before = current < sunrise;
    const after = current > sunset;
    return { sunrise, sunset, span, ratio, before, after };
  }, [weather, now]);

  const updatedLabel = formatDateTimeShort(updatedAt, lang);
  const hasPressure = weather?.pressure !== undefined && weather?.pressure !== null;
  const hasVisibility = weather?.visibility !== undefined && weather?.visibility !== null;
  const hasUv = weather?.uvIndex !== undefined && weather?.uvIndex !== null;
  const hasWindDir = weather?.windDeg !== undefined && weather?.windDeg !== null;

  return (
    <div className={styles.page}>
      <PageHeader
        title={t.weatherPage.title}
        subtitle={t.weatherPage.subtitle}
        icon={CloudSun}
        actions={
          updatedLabel ? (
            <span className={styles.updatedChip}>
              <Clock size={14} strokeWidth={2} aria-hidden="true" />
              {t.common.updated}: {updatedLabel}
            </span>
          ) : undefined
        }
      />

      {mock && (
        <Notice variant="demo" title={t.common.demoData}>
          {t.weatherPage.mockNotice}
        </Notice>
      )}

      <section
        className={styles.hero}
        style={{ '--hero-tint': HERO_TINT[kind] } as React.CSSProperties}
        aria-labelledby="weather-hero-title"
      >
        <div className={styles.heroTop}>
          <div>
            <p className={styles.location}>
              <MapPin size={14} strokeWidth={2} aria-hidden="true" />
              {t.weatherPage.location}
            </p>
            <p className={styles.date}>
              {formatDateLong(now, lang)} · {formatTime(now, lang)}
            </p>
          </div>
          {mock && <span className={styles.demoBadge}>{t.common.demoData}</span>}
        </div>

        {loading && !weather && (
          <div className={styles.heroSkeleton} aria-hidden="true">
            <div className="skeleton" style={{ width: 104, height: 104, borderRadius: 999 }} />
            <div>
              <div className="skeleton" style={{ width: 170, height: 80, marginBottom: 10 }} />
              <div className="skeleton skeletonText" style={{ width: 180 }} />
            </div>
          </div>
        )}

        {error && !weather && (
          <Notice
            variant="danger"
            title={t.weatherPage.errorFetch}
            action={
              <Button size="sm" variant="secondary" onClick={refresh}>
                {t.common.retry}
              </Button>
            }
          >
            {formatResourceError(error, t)}
          </Notice>
        )}

        {weather && (
          <div className={styles.heroMain}>
            <WeatherIcon code={weather.icon} size={108} animated className={styles.heroIcon} />
            <div className={styles.heroText}>
              <h2 id="weather-hero-title" className={styles.temp}>
                {Math.round(weather.temp)}
                <span className={styles.tempUnit}>°C</span>
              </h2>
              <p className={styles.condition}>{conditionLabel}</p>
              <p className={styles.feels}>
                <Thermometer size={15} strokeWidth={2} aria-hidden="true" />
                {t.weatherPage.feelsLike}: {Math.round(weather.feelsLike)}°C
              </p>
            </div>
          </div>
        )}
      </section>

      {weather && (
        <>
          <section className={styles.detailsSection} aria-labelledby="weather-details-title">
            <h2 id="weather-details-title" className={styles.sectionTitle}>
              {t.weatherPage.detailsTitle}
            </h2>
            <dl className={styles.detailsGrid}>
              <div className={styles.detailCard}>
                <dt>
                  <span className={styles.detailIcon} aria-hidden="true">
                    <Thermometer size={17} strokeWidth={2} />
                  </span>
                  {t.weatherPage.feelsLike}
                </dt>
                <dd>{Math.round(weather.feelsLike)}°C</dd>
              </div>
              <div className={styles.detailCard}>
                <dt>
                  <span className={styles.detailIcon} aria-hidden="true">
                    <Droplets size={17} strokeWidth={2} />
                  </span>
                  {t.weatherPage.humidity}
                </dt>
                <dd>{weather.humidity}%</dd>
              </div>
              <div className={styles.detailCard}>
                <dt>
                  <span className={styles.detailIcon} aria-hidden="true">
                    <Wind size={17} strokeWidth={2} />
                  </span>
                  {t.weatherPage.wind}
                </dt>
                <dd>
                  {weather.windKmh} km/h
                  {hasWindDir && (
                    <span className={styles.detailSub}>
                      {getWindDirectionLabel(weather.windDeg ?? 0)}
                    </span>
                  )}
                </dd>
              </div>
              <div className={styles.detailCard}>
                <dt>
                  <span className={styles.detailIcon} aria-hidden="true">
                    <Sunrise size={17} strokeWidth={2} />
                  </span>
                  {t.weatherPage.sunrise}
                </dt>
                <dd>{formatTimeFromValue(weather.sunrise * 1000, lang) ?? '--'}</dd>
              </div>
              <div className={styles.detailCard}>
                <dt>
                  <span className={styles.detailIcon} aria-hidden="true">
                    <Sunset size={17} strokeWidth={2} />
                  </span>
                  {t.weatherPage.sunset}
                </dt>
                <dd>{formatTimeFromValue(weather.sunset * 1000, lang) ?? '--'}</dd>
              </div>
              {hasPressure && (
                <div className={styles.detailCard}>
                  <dt>
                    <span className={styles.detailIcon} aria-hidden="true">
                      <Gauge size={17} strokeWidth={2} />
                    </span>
                    {t.weatherPage.pressure}
                  </dt>
                  <dd>{weather.pressure} hPa</dd>
                </div>
              )}
              {hasVisibility && (
                <div className={styles.detailCard}>
                  <dt>
                    <span className={styles.detailIcon} aria-hidden="true">
                      <Eye size={17} strokeWidth={2} />
                    </span>
                    {t.weatherPage.visibility}
                  </dt>
                  <dd>{weather.visibility} km</dd>
                </div>
              )}
              {hasUv && (
                <div className={styles.detailCard}>
                  <dt>
                    <span className={styles.detailIcon} aria-hidden="true">
                      <Sun size={17} strokeWidth={2} />
                    </span>
                    {t.weatherPage.uvIndex}
                  </dt>
                  <dd>{weather.uvIndex}</dd>
                </div>
              )}
            </dl>
          </section>

          {sunInfo && (
            <section className={styles.sunCard} aria-labelledby="weather-sun-title">
              <div className={styles.sunHead}>
                <h2 id="weather-sun-title" className={styles.sectionTitle}>
                  {t.weatherPage.sunTitle}
                </h2>
                <span className={styles.daylight}>
                  {t.weatherPage.daylight}: {formatDaylight(sunInfo.span)}
                </span>
              </div>
              <div
                className={styles.sunTrack}
                role="img"
                aria-label={`${t.weatherPage.sunProgress}: ${Math.round(sunInfo.ratio * 100)}%`}
              >
                <span className={styles.sunLine} />
                <span
                  className={styles.sunDot}
                  style={{ left: `${sunInfo.ratio * 100}%` }}
                  aria-hidden="true"
                >
                  <Sun size={16} strokeWidth={2.2} />
                </span>
              </div>
              <div className={styles.sunLabels}>
                <span>
                  <Sunrise size={14} strokeWidth={2} aria-hidden="true" />
                  {formatTimeFromValue(sunInfo.sunrise, lang)}
                </span>
                <span className={styles.sunStatus}>
                  {sunInfo.before
                    ? t.weatherPage.beforeSunrise
                    : sunInfo.after
                      ? t.weatherPage.afterSunset
                      : `${Math.round(sunInfo.ratio * 100)}%`}
                </span>
                <span>
                  {formatTimeFromValue(sunInfo.sunset, lang)}
                  <Sunset size={14} strokeWidth={2} aria-hidden="true" />
                </span>
              </div>
            </section>
          )}
        </>
      )}

      {weather && !hasPressure && !hasVisibility && !hasUv && (
        <Notice variant="neutral">{t.weatherPage.additionalUnavailable}</Notice>
      )}

      {!weather && !loading && !error && <Notice variant="neutral">{t.weatherPage.noData}</Notice>}

      <p className={styles.sourceNote}>
        <strong>{t.common.source}</strong> OpenWeatherMap · {t.weatherPage.sourceText}{' '}
        {t.weatherPage.hourlyUnavailable}
      </p>
    </div>
  );
}

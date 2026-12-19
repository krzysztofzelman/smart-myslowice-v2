import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Droplets,
  HeartPulse,
  LocateFixed,
  MapPin,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import WeatherIcon from '../components/WeatherIcon';
import MapView from '../components/MapView';
import ClusteredMarkers from '../components/ClusteredMarkers';
import Button from '../components/Button';
import { useAed, useAir, useWater, useWeather } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import { getWeatherKind, getWeatherLabel, isWeatherMock } from '../utils/weather';
import { averagePm, getActiveSensors, getQualityMeta, isMockAirData } from '../utils/air';
import { getWaterStatus } from '../utils/waterStatus';
import { haversineKm } from '../utils/geo';
import { formatDateTimeShort, formatDistance, formatTimeFromValue } from '../utils/format';
import { formatResourceError } from '../utils/errors';
import { createMapMarkerIcon } from '../utils/mapIcons';
import { MAP_CENTER } from '../utils/mapConfig';
import { NAV_TABS } from '../navigation';
import type { AedLocation } from '../types/api';
import styles from './OverviewPage.module.css';

const OVERVIEW_SHORTCUTS = NAV_TABS.filter((tab) => tab.id !== 'overview');

export default function OverviewPage() {
  const { t, lang } = useLanguage();
  const weatherRes = useWeather();
  const airRes = useAir();
  const waterRes = useWater();
  const aedRes = useAed();

  const weather = weatherRes.data;
  const sensors = airRes.data;
  const waterStations = waterRes.data;
  const aedLocations = aedRes.data;

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const sunProgress = useMemo(() => {
    if (!weather || !weather.sunrise || !weather.sunset) return null;
    const sunrise = weather.sunrise * 1000;
    const sunset = weather.sunset * 1000;
    const span = sunset - sunrise;
    const ratio = span > 0 ? Math.min(Math.max((now.getTime() - sunrise) / span, 0), 1) : 0;
    return { sunrise, sunset, ratio };
  }, [weather, now]);

  const activeSensors = getActiveSensors(sensors);
  const avgPm25 = averagePm(activeSensors, 'pm25');
  const avgPm10 = averagePm(activeSensors, 'pm10');
  const qualityMeta = getQualityMeta(
    avgPm25 === null ? 'unknown' : avgPm25 < 25 ? 'good' : avgPm25 < 50 ? 'moderate' : 'poor',
  );

  const waterStatuses = (waterStations ?? []).map((s) =>
    getWaterStatus(s.level, s.warningLevel, s.alarmLevel),
  );
  const safeCount = waterStatuses.filter((s) => s === 'safe').length;
  const warningCount = waterStatuses.filter((s) => s === 'warning').length;
  const dangerCount = waterStatuses.filter((s) => s === 'danger').length;

  const aed247 = (aedLocations ?? []).filter((l) => l.access.includes('24/7')).length;
  const nearestToCenter = [...(aedLocations ?? [])]
    .map((loc) => ({
      loc,
      dist: haversineKm(MAP_CENTER[0], MAP_CENTER[1], loc.coordinates.lat, loc.coordinates.lng),
    }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 2);

  const weatherKind = weather ? getWeatherKind(weather.icon) : 'cloudy';
  const weatherLabel = weather ? getWeatherLabel(weatherKind, t) : null;
  const weatherMock = isWeatherMock(weather);
  const airMock = isMockAirData(sensors);

  const updatedTimestamps = [
    weatherRes.updatedAt,
    airRes.updatedAt,
    waterRes.updatedAt,
    aedRes.updatedAt,
  ].filter((v): v is number => typeof v === 'number');
  const lastUpdated = updatedTimestamps.length > 0 ? Math.max(...updatedTimestamps) : null;

  const demoMessages = [
    weatherMock ? t.weatherPage.mockNotice : null,
    airMock ? t.airPage.mockNotice : null,
  ].filter((v): v is string => Boolean(v));

  const aedPoints = (aedLocations ?? []).map((loc) => ({
    id: String(loc.id),
    lat: loc.coordinates.lat,
    lng: loc.coordinates.lng,
    loc,
  }));

  function updatedLabel(timestamp: number | null): string {
    const formatted = formatDateTimeShort(timestamp, lang);
    return formatted ? `${t.common.updated}: ${formatted}` : '';
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={t.overview.title}
        subtitle={t.overview.subtitle}
        actions={
          lastUpdated ? (
            <span className={styles.lastUpdated}>
              <Clock size={14} strokeWidth={2} aria-hidden="true" />
              {t.overview.updatedAt}: {formatDateTimeShort(lastUpdated, lang)}
            </span>
          ) : undefined
        }
      />

      {demoMessages.length > 0 && (
        <Notice variant="demo" title={t.common.demoData}>
          {demoMessages.join(' ')}
        </Notice>
      )}

      <div className={styles.grid}>
        {/* Pogoda — dominujący panel */}
        <section className={`${styles.card} ${styles.weatherCard}`} aria-labelledby="ov-weather-title">
          <div className={styles.cardHead}>
            <h2 id="ov-weather-title" className={styles.cardTitle}>
              {t.overview.weatherTitle}
            </h2>
            {weatherMock && <span className={styles.demoBadge}>{t.common.demoShort}</span>}
          </div>

          {weatherRes.loading && !weather && (
            <div className={styles.weatherSkeleton} aria-hidden="true">
              <div className="skeleton" style={{ width: 72, height: 72, borderRadius: 999 }} />
              <div className="skeleton" style={{ width: 140, height: 64, marginTop: 16 }} />
              <div className="skeleton skeletonText" style={{ width: 170, marginTop: 12 }} />
            </div>
          )}

          {weatherRes.error && !weather && (
            <Notice
              variant="danger"
              action={
                <Button size="sm" variant="secondary" onClick={weatherRes.refresh}>
                  {t.common.retry}
                </Button>
              }
            >
              {formatResourceError(weatherRes.error, t)}
            </Notice>
          )}

          {weather && (
            <>
              <div className={styles.weatherMain} data-kind={weatherKind}>
                <WeatherIcon code={weather.icon} size={68} animated />
                <div className={styles.weatherTempGroup}>
                  <p className={styles.weatherTemp}>
                    {Math.round(weather.temp)}
                    <span className={styles.weatherUnit}>°C</span>
                  </p>
                  <p className={styles.weatherDesc}>{weatherLabel}</p>
                </div>
              </div>

              <dl className={styles.weatherStats}>
                <div className={styles.weatherStat}>
                  <dt>
                    <Thermometer size={15} strokeWidth={2} aria-hidden="true" />
                    {t.weatherPage.feelsLike}
                  </dt>
                  <dd>{Math.round(weather.feelsLike)}°C</dd>
                </div>
                <div className={styles.weatherStat}>
                  <dt>
                    <Droplets size={15} strokeWidth={2} aria-hidden="true" />
                    {t.weatherPage.humidity}
                  </dt>
                  <dd>{weather.humidity}%</dd>
                </div>
                <div className={styles.weatherStat}>
                  <dt>
                    <Wind size={15} strokeWidth={2} aria-hidden="true" />
                    {t.weatherPage.wind}
                  </dt>
                  <dd>{weather.windKmh} km/h</dd>
                </div>
              </dl>

              {sunProgress && (
                <div className={styles.sunProgress}>
                  <div className={styles.sunProgressHead}>
                    <span>
                      <Sunrise size={14} strokeWidth={2} aria-hidden="true" />
                      {formatTimeFromValue(sunProgress.sunrise, lang)}
                    </span>
                    <span className={styles.sunProgressLabel}>{t.weatherPage.sunProgress}</span>
                    <span>
                      {formatTimeFromValue(sunProgress.sunset, lang)}
                      <Sunset size={14} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </div>
                  <div
                    className={styles.sunTrack}
                    role="img"
                    aria-label={`${t.weatherPage.sunProgress}: ${Math.round(sunProgress.ratio * 100)}%`}
                  >
                    <span className={styles.sunTrackLine} />
                    <span
                      className={styles.sunTrackDot}
                      style={{ left: `${sunProgress.ratio * 100}%` }}
                      aria-hidden="true"
                    >
                      <Sun size={12} strokeWidth={2.2} />
                    </span>
                  </div>
                </div>
              )}

              <div className={styles.cardFoot}>
                <span className={styles.meta}>{updatedLabel(weatherRes.updatedAt)}</span>
                <Link to="/weather" className={styles.cardLink}>
                  {t.overview.weatherLink}
                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </section>

        {/* Mapa miasta */}
        <section className={`${styles.card} ${styles.mapCard}`} aria-labelledby="ov-map-title">
          <div className={styles.cardHead}>
            <div>
              <h2 id="ov-map-title" className={styles.cardTitle}>
                {t.overview.mapTitle}
              </h2>
              <p className={styles.cardSub}>{t.overview.mapSubtitle}</p>
            </div>
            <Link to="/aed" className={styles.cardLink}>
              {t.overview.aedLink}
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
          <div className={styles.mapBody}>
            {aedRes.loading && !aedLocations ? (
              <div className="skeleton skeletonMap" />
            ) : (
              <MapView ariaLabel={t.overview.mapTitle} center={MAP_CENTER} zoom={12}>
                <ClusteredMarkers
                  points={aedPoints}
                  iconFor={() => createMapMarkerIcon('aed')}
                  popupFor={(point: { loc: AedLocation }) => (
                    <div className={styles.mapPopup}>
                      <p className={styles.mapPopupTitle}>{point.loc.name}</p>
                      <p className={styles.mapPopupMeta}>
                        <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                        {point.loc.address}
                      </p>
                      <Link to={`/aed?focus=${point.loc.id}`} className={styles.mapPopupLink}>
                        {t.overview.aedLink}
                        <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                />
              </MapView>
            )}
          </div>
        </section>

        {/* Jakość powietrza */}
        <section className={`${styles.card} ${styles.airCard}`} aria-labelledby="ov-air-title">
          <div className={styles.cardHead}>
            <h2 id="ov-air-title" className={styles.cardTitle}>
              {t.overview.airTitle}
            </h2>
            {airMock && <span className={styles.demoBadge}>{t.common.demoShort}</span>}
          </div>

          {airRes.loading && !sensors && (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonText" style={{ width: '70%' }} />
            </div>
          )}

          {airRes.error && !sensors && (
            <Notice
              variant="danger"
              action={
                <Button size="sm" variant="secondary" onClick={airRes.refresh}>
                  {t.common.retry}
                </Button>
              }
            >
              {formatResourceError(airRes.error, t)}
            </Notice>
          )}

          {sensors && (
            <>
              <div className={styles.airMain}>
                <div>
                  <p className={styles.metricValue} style={{ color: qualityMeta.color }}>
                    {avgPm25 ?? '--'}
                    <span className={styles.metricUnit}>{t.airPage.unit}</span>
                  </p>
                  <p className={styles.metricLabel}>PM2.5 · {t.airPage.average}</p>
                </div>
                <span
                  className={styles.qualityBadge}
                  style={{
                    color: qualityMeta.color,
                    background: `color-mix(in srgb, ${qualityMeta.color} 12%, transparent)`,
                    borderColor: `color-mix(in srgb, ${qualityMeta.color} 30%, transparent)`,
                  }}
                >
                  {t.airPage[qualityMeta.labelKey]}
                </span>
              </div>

              <div className={styles.airBars}>
                <div>
                  <div className={styles.barHead}>
                    <span>PM2.5</span>
                    <strong>{avgPm25 !== null ? `${avgPm25} ${t.airPage.unit}` : t.airPage.missing}</strong>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={styles.barFill}
                      style={{
                        width: `${avgPm25 !== null ? Math.min(avgPm25 / 75, 1) * 100 : 0}%`,
                        background: qualityMeta.color,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className={styles.barHead}>
                    <span>PM10</span>
                    <strong>{avgPm10 !== null ? `${avgPm10} ${t.airPage.unit}` : t.airPage.missing}</strong>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={styles.barFill}
                      style={{
                        width: `${avgPm10 !== null ? Math.min(avgPm10 / 75, 1) * 100 : 0}%`,
                        background: 'var(--color-accent)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className={styles.cardFoot}>
                <span className={styles.meta}>
                  {activeSensors.length} {t.overview.activeStations}
                </span>
                <Link to="/air" className={styles.cardLink}>
                  {t.overview.airLink}
                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </section>

        {/* Stan wód */}
        <section className={`${styles.card} ${styles.waterCard}`} aria-labelledby="ov-water-title">
          <div className={styles.cardHead}>
            <h2 id="ov-water-title" className={styles.cardTitle}>
              {t.overview.waterTitle}
            </h2>
            <Link to="/water" className={styles.iconLink} aria-label={t.overview.waterLink}>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {waterRes.loading && !waterStations && (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonText" style={{ width: '65%' }} />
            </div>
          )}

          {waterRes.error && !waterStations && (
            <Notice variant="danger">
              {formatResourceError(waterRes.error, t)}
            </Notice>
          )}

          {waterStations && (
            <>
              <div className={styles.waterMain}>
                <span className={styles.waterIcon} aria-hidden="true">
                  <ShieldCheck size={20} strokeWidth={2} />
                </span>
                <div>
                  <p className={styles.metricValue} style={{ color: 'var(--color-success)' }}>
                    {safeCount}
                    <span className={styles.metricUnit}>/ {waterStations.length}</span>
                  </p>
                  <p className={styles.metricLabel}>{t.overview.safeStations}</p>
                </div>
              </div>

              <div className={styles.waterBreakdown}>
                <span className={styles.statusDot} style={{ color: 'var(--color-warning)' }}>
                  {t.overview.warnings}: {warningCount}
                </span>
                <span className={styles.statusDot} style={{ color: 'var(--color-danger)' }}>
                  {t.overview.alerts}: {dangerCount}
                </span>
              </div>

              <div className={styles.cardFoot}>
                <span className={styles.meta}>
                  <Waves size={13} strokeWidth={2} aria-hidden="true" />
                  {waterStations.length} {t.overview.waterStations}
                </span>
              </div>
            </>
          )}
        </section>

        {/* AED */}
        <section className={`${styles.card} ${styles.aedCard}`} aria-labelledby="ov-aed-title">
          <div className={styles.cardHead}>
            <h2 id="ov-aed-title" className={styles.cardTitle}>
              {t.overview.aedTitle}
            </h2>
            <Link to="/aed" className={styles.cardLink}>
              {t.overview.aedLink}
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {aedRes.loading && !aedLocations && (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonText" style={{ width: '65%' }} />
            </div>
          )}

          {aedRes.error && !aedLocations && (
            <Notice variant="danger">
              {formatResourceError(aedRes.error, t)}
            </Notice>
          )}

          {aedLocations && (
            <>
              <div className={styles.aedStats}>
                <div>
                  <p className={styles.metricValue}>
                    {aedLocations.length}
                    <span className={styles.metricUnit}>{t.overview.aedLocations}</span>
                  </p>
                </div>
                <span className={styles.qualityBadge} style={{ color: 'var(--color-success)' }}>
                  <HeartPulse size={13} strokeWidth={2} aria-hidden="true" />
                  {aed247} · {t.overview.aed247}
                </span>
              </div>

              {nearestToCenter.length > 0 && (
                <div className={styles.nearestList}>
                  <p className={styles.nearestTitle}>{t.overview.nearestCenter}</p>
                  {nearestToCenter.map(({ loc, dist }) => (
                    <Link key={loc.id} to={`/aed?focus=${loc.id}`} className={styles.nearestItem}>
                      <span className={styles.nearestName}>{loc.name}</span>
                      <span className={styles.nearestDist}>
                        {formatDistance(dist, lang)} {t.overview.fromCenter}
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              <Button
                to="/aed?find=nearest"
                variant="primary"
                size="md"
                icon={LocateFixed}
                fullWidth
                className={styles.aedAction}
              >
                {t.overview.findNearestAed}
              </Button>
            </>
          )}
        </section>

        {/* Skróty */}
        <section className={`${styles.card} ${styles.shortcutsCard}`} aria-labelledby="ov-shortcuts-title">
          <div className={styles.cardHead}>
            <div>
              <h2 id="ov-shortcuts-title" className={styles.cardTitle}>
                {t.overview.shortcutsTitle}
              </h2>
              <p className={styles.cardSub}>{t.overview.shortcutsSubtitle}</p>
            </div>
          </div>
          <div className={styles.shortcutsGrid}>
            {OVERVIEW_SHORTCUTS.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link key={tab.id} to={tab.path} className={styles.shortcut}>
                  <span className={styles.shortcutIcon} aria-hidden="true">
                    <Icon size={18} strokeWidth={1.9} />
                  </span>
                  <span className={styles.shortcutLabel}>{t.app[tab.labelKey]}</span>
                  <ArrowUpRight className={styles.shortcutArrow} size={15} strokeWidth={2} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

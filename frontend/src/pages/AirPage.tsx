import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  Check,
  Clock,
  History,
  MapPin,
  Wind,
  X,
} from 'lucide-react';
import type { AirSensor } from '../types/api';
import { useAir } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import PageHeader from '../components/PageHeader';
import Badge from '../components/Badge';
import Notice from '../components/Notice';
import Button from '../components/Button';
import AirHistoryModal from '../components/AirHistoryModal';
import {
  averagePm,
  getActiveSensors,
  getQualityMeta,
  isMockAirData,
  isMockAirSensor,
  qualityFromPm25,
} from '../utils/air';
import { formatDateTimeShort } from '../utils/format';
import { formatResourceError } from '../utils/errors';
import styles from './AirPage.module.css';

const SCALE_MAX = 75;
const WHO_PM25 = 15;
const WHO_PM10 = 45;

function SensorCard({
  sensor,
  onSelect,
}: {
  sensor: AirSensor;
  onSelect: (sensor: AirSensor) => void;
}) {
  const { t, lang } = useLanguage();
  const meta = getQualityMeta(sensor.quality);
  const isAirly = sensor.source === 'airly';
  const updated = formatDateTimeShort(sensor.updatedAt, lang);
  const pmValues = [
    { key: 'pm25' as const, label: t.airPage.pm25, value: sensor.pm25, color: meta.color, norm: WHO_PM25, normLabel: t.airPage.whoNormLabel },
    { key: 'pm10' as const, label: t.airPage.pm10, value: sensor.pm10, color: 'var(--color-accent)', norm: WHO_PM10, normLabel: t.airPage.whoNormLabelPm10 },
  ];

  return (
    <article className={styles.stationCard}>
      <div className={styles.stationHead}>
        <div className={styles.stationIdentity}>
          <h3 className={styles.stationName}>{sensor.name}</h3>
          {(sensor.city || sensor.address) && (
            <p className={styles.stationAddress}>
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              {[sensor.address, sensor.city].filter(Boolean).join(', ')}
            </p>
          )}
        </div>
        <div className={styles.stationBadges}>
          <Badge variant={meta.variant}>{t.airPage[meta.labelKey]}</Badge>
          <span className={styles.sourceTag}>
            {isAirly ? t.airPage.sourceAirly : t.airPage.sourceGios}
          </span>
        </div>
      </div>

      <div className={styles.pmBars}>
        {pmValues.map((pm) => {
          const value = pm.value;
          const hasValue = value !== null;
          const pct = value !== null ? Math.min(value / SCALE_MAX, 1) * 100 : 0;
          return (
            <div key={pm.key} className={styles.pmRow}>
              <div className={styles.pmHead}>
                <span className={styles.pmLabel}>{pm.label}</span>
                <span
                  className={styles.pmValue}
                  style={{ color: hasValue ? pm.color : 'var(--color-text-muted)' }}
                >
                  {value !== null ? `${value} ${t.airPage.unit}` : t.airPage.missing}
                </span>
              </div>
              <div
                className={`${styles.pmTrack} ${hasValue ? '' : styles.pmTrackMissing}`}
                role="meter"
                aria-label={`${sensor.name} ${pm.label}`}
                aria-valuemin={0}
                aria-valuemax={SCALE_MAX}
                aria-valuenow={value ?? undefined}
                aria-valuetext={value !== null ? `${value} ${t.airPage.unit}` : t.airPage.missing}
              >
                {hasValue && (
                  <div
                    className={styles.pmFill}
                    style={{ width: `${pct}%`, background: pm.color }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.whoList}>
        {pmValues.map((pm) => {
          const value = pm.value;
          const inNorm = value !== null && value <= pm.norm;
          return (
            <div key={pm.key} className={styles.whoRow}>
              <span className={styles.whoLabel}>
                {pm.label} · {pm.normLabel}
              </span>
              {value !== null ? (
                <span
                  className={styles.whoStatus}
                  style={{ color: inNorm ? 'var(--color-success)' : 'var(--color-danger)' }}
                >
                  {inNorm ? (
                    <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                  ) : (
                    <X size={13} strokeWidth={2.4} aria-hidden="true" />
                  )}
                  {inNorm
                    ? t.airPage.withinNorm
                    : `${t.airPage.exceededBy} ${value - pm.norm}`}
                </span>
              ) : (
                <span className={styles.whoMissing}>{t.airPage.missing}</span>
              )}
            </div>
          );
        })}
      </div>

      <div className={styles.stationFoot}>
        {updated ? (
          <span className={styles.updated}>
            <Clock size={12} strokeWidth={2} aria-hidden="true" />
            {t.airPage.measurementTime}: {updated}
          </span>
        ) : (
          <span className={styles.updated}>{t.airPage.missing}</span>
        )}
        {isAirly && (
          <button
            type="button"
            className={styles.historyBtn}
            onClick={() => onSelect(sensor)}
            aria-label={`${t.airPage.viewHistory}: ${sensor.name}`}
          >
            <History size={14} strokeWidth={2} aria-hidden="true" />
            {t.airPage.viewHistory}
          </button>
        )}
      </div>
    </article>
  );
}

export default function AirPage() {
  const { data: sensors, loading, error, refresh } = useAir();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedStation, setSelectedStation] = useState<AirSensor | null>(null);
  const { t, lang } = useLanguage();

  const activeSensors = useMemo(() => getActiveSensors(sensors), [sensors]);
  const avgPm25 = useMemo(() => averagePm(activeSensors, 'pm25'), [activeSensors]);
  const avgPm10 = useMemo(() => averagePm(activeSensors, 'pm10'), [activeSensors]);
  const avgQuality = qualityFromPm25(avgPm25);
  const avgMeta = getQualityMeta(avgQuality);
  const mockData = isMockAirData(sensors);

  const latestMeasurement = useMemo(() => {
    let latest: number | null = null;
    for (const sensor of activeSensors) {
      if (!sensor.updatedAt) continue;
      const normalized = sensor.updatedAt.includes(' ') && !sensor.updatedAt.includes('T')
        ? sensor.updatedAt.replace(' ', 'T')
        : sensor.updatedAt;
      const time = new Date(normalized).getTime();
      if (!Number.isNaN(time) && (latest === null || time > latest)) latest = time;
    }
    return latest;
  }, [activeSensors]);

  useEffect(() => {
    const stationId = searchParams.get('stationId');
    if (stationId && sensors && sensors.length > 0) {
      const station = sensors.find(
        (s) => s.id === stationId || s.id === `airly-${stationId}`,
      );
      if (station && station.source === 'airly') {
        setSelectedStation(station);
      }
    }
  }, [searchParams, sensors]);

  function handleSelect(station: AirSensor) {
    setSelectedStation(station);
    setSearchParams({ stationId: station.id.replace('airly-', '') }, { replace: true });
  }

  function handleClose() {
    setSelectedStation(null);
    setSearchParams({}, { replace: true });
  }

  const scalePos = avgPm25 !== null ? Math.min(avgPm25 / SCALE_MAX, 1) * 100 : null;

  return (
    <div className={styles.page}>
      <PageHeader title={t.airPage.title} subtitle={t.airPage.subtitle} icon={Wind} />

      {mockData && (
        <Notice variant="demo" title={t.common.demoData}>
          {t.airPage.mockNotice}
        </Notice>
      )}

      {error && !sensors && (
        <Notice
          variant="danger"
          title={t.airPage.errorLoading}
          action={
            <Button size="sm" variant="secondary" onClick={refresh}>
              {t.airPage.retry}
            </Button>
          }
        >
          {formatResourceError(error, t)}
        </Notice>
      )}

      <div className={styles.summary}>
        <div className={styles.metrics}>
          <div className={styles.metricCard}>
            <span className={styles.metricIcon} aria-hidden="true">
              <Activity size={18} strokeWidth={2} />
            </span>
            {loading && !sensors ? (
              <div aria-hidden="true">
                <div className="skeleton skeletonStat" />
                <div className="skeleton skeletonStatLbl" />
              </div>
            ) : (
              <>
                <p className={styles.metricValue} data-testid="active-stations-count">
                  {activeSensors.length}
                </p>
                <p className={styles.metricLabel}>{t.airPage.activeStations}</p>
              </>
            )}
          </div>

          <div className={styles.metricCard}>
            <span className={styles.metricIcon} aria-hidden="true">
              <Wind size={18} strokeWidth={2} />
            </span>
            {loading && !sensors ? (
              <div aria-hidden="true">
                <div className="skeleton skeletonStat" />
                <div className="skeleton skeletonStatLbl" />
              </div>
            ) : (
              <>
                <p className={styles.metricValue} style={{ color: avgMeta.color }}>
                  {avgPm25 ?? '--'}
                  <span className={styles.metricUnit}>{t.airPage.unit}</span>
                </p>
                <p className={styles.metricLabel}>{t.airPage.avgPm25}</p>
              </>
            )}
          </div>

          <div className={styles.metricCard}>
            <span className={styles.metricIcon} aria-hidden="true">
              <Wind size={18} strokeWidth={2} />
            </span>
            {loading && !sensors ? (
              <div aria-hidden="true">
                <div className="skeleton skeletonStat" />
                <div className="skeleton skeletonStatLbl" />
              </div>
            ) : (
              <>
                <p className={styles.metricValue}>
                  {avgPm10 ?? '--'}
                  <span className={styles.metricUnit}>{t.airPage.unit}</span>
                </p>
                <p className={styles.metricLabel}>{t.airPage.avgPm10}</p>
              </>
            )}
          </div>

          <div className={styles.metricCard}>
            <span className={styles.metricIcon} aria-hidden="true">
              <Clock size={18} strokeWidth={2} />
            </span>
            {loading && !sensors ? (
              <div aria-hidden="true">
                <div className="skeleton skeletonStat" />
                <div className="skeleton skeletonStatLbl" />
              </div>
            ) : (
              <>
                <p className={styles.metricTime}>
                  {latestMeasurement ? formatDateTimeShort(latestMeasurement, lang) ?? '--' : '--'}
                </p>
                <p className={styles.metricLabel}>{t.airPage.measurementTime}</p>
              </>
            )}
          </div>
        </div>

        <div className={styles.qualityPanel}>
          <div className={styles.qualityHead}>
            <span className={styles.qualityTitle}>{t.airPage.average} · PM2.5</span>
            <span
              className={styles.qualityPill}
              style={{
                color: avgMeta.color,
                background: `color-mix(in srgb, ${avgMeta.color} 12%, transparent)`,
                borderColor: `color-mix(in srgb, ${avgMeta.color} 30%, transparent)`,
              }}
            >
              {t.airPage[avgMeta.labelKey]}
            </span>
          </div>
          <div
            className={styles.scale}
            role="meter"
            aria-label={t.airPage.scaleLabel}
            aria-valuemin={0}
            aria-valuemax={SCALE_MAX}
            aria-valuenow={avgPm25 ?? undefined}
          >
            <div className={styles.scaleTrack}>
              <span className={styles.scaleGood} />
              <span className={styles.scaleModerate} />
              <span className={styles.scalePoor} />
            </div>
            {scalePos !== null && (
              <span className={styles.scaleMarker} style={{ left: `${scalePos}%` }} aria-hidden="true" />
            )}
          </div>
          <div className={styles.scaleTicks} aria-hidden="true">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75 µg/m³</span>
          </div>
          <p className={styles.scaleLabel}>{t.airPage.scaleLabel}</p>
        </div>
      </div>

      <section className={styles.stationsSection} aria-labelledby="air-stations-title">
        <div className={styles.sectionHead}>
          <h2 id="air-stations-title" className={styles.sectionTitle}>
            {t.airPage.stationsTitle}
          </h2>
          {sensors && (
            <span className={styles.sectionCount}>
              {activeSensors.length} {t.airPage.stationCount}
            </span>
          )}
        </div>

        {loading && !sensors && (
          <div className={styles.grid}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="skeleton" style={{ height: '17rem' }} />
            ))}
          </div>
        )}

        {sensors && activeSensors.length === 0 && (
          <Notice variant="neutral">{t.airPage.noStation}</Notice>
        )}

        <div className={styles.grid}>
          {activeSensors.map((sensor) => (
            <SensorCard key={sensor.id} sensor={sensor} onSelect={handleSelect} />
          ))}
        </div>
      </section>

      {selectedStation && (
        <AirHistoryModal
          station={selectedStation}
          isDemo={isMockAirSensor(selectedStation)}
          onClose={handleClose}
        />
      )}

      <p className={styles.sourceNote}>
        <strong>{t.airPage.source}:</strong> {t.airPage.sourceText}
      </p>
    </div>
  );
}

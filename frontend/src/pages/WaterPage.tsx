import { useCallback, useMemo, useState } from 'react';
import {
  Clock,
  Droplets,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  List,
  Waves,
} from 'lucide-react';
import type { WaterLevel } from '../types/api';
import type { MapFlyTarget } from '../components/MapFlyTo';
import { useWater } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import { haversineKm } from '../utils/geo';
import { getWaterStatus, WATER_STATUS, type WaterRiskStatus } from '../utils/waterStatus';
import { resolveWaterCoords } from '../utils/water';
import { formatDateTimeShort, formatDistance } from '../utils/format';
import { formatResourceError } from '../utils/errors';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import Badge from '../components/Badge';
import Button from '../components/Button';
import SearchInput from '../components/SearchInput';
import SegmentedControl, { type SegmentedOption } from '../components/SegmentedControl';
import WaterMap from '../components/WaterMap';
import styles from './WaterPage.module.css';

type StatusFilter = 'all' | WaterRiskStatus;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export default function WaterPage() {
  const { data: stations, loading, error, refresh } = useWater();
  const { t, lang } = useLanguage();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [view, setView] = useState<'map' | 'list'>('map');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<MapFlyTarget | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const statusOf = useCallback(
    (station: WaterLevel) => getWaterStatus(station.level, station.warningLevel, station.alarmLevel),
    [],
  );

  const counts = useMemo(() => {
    const list = stations ?? [];
    return {
      all: list.length,
      safe: list.filter((s) => statusOf(s) === 'safe').length,
      warning: list.filter((s) => statusOf(s) === 'warning').length,
      danger: list.filter((s) => statusOf(s) === 'danger').length,
      unknown: list.filter((s) => statusOf(s) === 'unknown').length,
    };
  }, [stations, statusOf]);

  const selectStation = useCallback((station: WaterLevel) => {
    const coords = resolveWaterCoords(station);
    setSelectedId(String(station.id));
    if (coords) {
      setFlyTarget({ coords, tick: Date.now() });
    }
  }, []);

  const handleFindNearest = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError(t.waterPage.geoErrorNotSupported);
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        setGeoLoading(false);
        const withCoords = (stations ?? [])
          .map((station) => ({ station, coords: resolveWaterCoords(station) }))
          .filter((item): item is { station: WaterLevel; coords: [number, number] } => item.coords !== null)
          .sort(
            (a, b) =>
              haversineKm(coords.lat, coords.lng, a.coords[0], a.coords[1]) -
              haversineKm(coords.lat, coords.lng, b.coords[0], b.coords[1]),
          );
        if (withCoords.length > 0) {
          const nearest = withCoords[0];
          setSelectedId(String(nearest.station.id));
          setFlyTarget({ coords: nearest.coords, tick: Date.now() });
          setView('map');
        }
      },
      (err) => {
        setGeoLoading(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError(t.waterPage.geoErrorDenied);
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError(t.waterPage.geoErrorUnavailable);
            break;
          case err.TIMEOUT:
            setGeoError(t.waterPage.geoErrorTimeout);
            break;
          default:
            setGeoError(t.waterPage.geoErrorDefault);
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [stations, t]);

  const filteredStations = useMemo(() => {
    const term = normalize(query.trim());
    let list = (stations ?? []).filter((station) => {
      if (statusFilter !== 'all' && statusOf(station) !== statusFilter) return false;
      if (!term) return true;
      return normalize(`${station.name} ${station.river}`).includes(term);
    });
    if (userPos) {
      list = [...list].sort((a, b) => {
        const ca = resolveWaterCoords(a);
        const cb = resolveWaterCoords(b);
        if (!ca && !cb) return 0;
        if (!ca) return 1;
        if (!cb) return -1;
        return (
          haversineKm(userPos.lat, userPos.lng, ca[0], ca[1]) -
          haversineKm(userPos.lat, userPos.lng, cb[0], cb[1])
        );
      });
    }
    return list;
  }, [stations, query, statusFilter, userPos, statusOf]);

  const nearestInfo = useMemo(() => {
    if (!userPos || filteredStations.length === 0) return null;
    const first = filteredStations[0];
    const coords = resolveWaterCoords(first);
    if (!coords) return null;
    return {
      station: first,
      distance: haversineKm(userPos.lat, userPos.lng, coords[0], coords[1]),
    };
  }, [filteredStations, userPos]);

  const filterOptions: SegmentedOption<StatusFilter>[] = [
    { value: 'all', label: t.common.all, count: counts.all },
    { value: 'safe', label: t.waterStatus.safe, count: counts.safe },
    { value: 'warning', label: t.waterStatus.warning, count: counts.warning },
    { value: 'danger', label: t.waterStatus.danger, count: counts.danger },
  ];
  if (counts.unknown > 0) {
    filterOptions.push({ value: 'unknown', label: t.waterStatus.noData, count: counts.unknown });
  }

  return (
    <div className={styles.page}>
      <PageHeader title={t.waterPage.title} subtitle={t.waterPage.subtitle} icon={Waves} />

      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <span className={styles.statDot} style={{ background: 'var(--color-success)' }} aria-hidden="true" />
          {loading && !stations ? (
            <div className="skeleton skeletonStat" aria-hidden="true" />
          ) : (
            <p className={styles.statNum}>{counts.safe}</p>
          )}
          <p className={styles.statLbl}>{t.waterStatus.safe}</p>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statDot} style={{ background: 'var(--color-warning)' }} aria-hidden="true" />
          {loading && !stations ? (
            <div className="skeleton skeletonStat" aria-hidden="true" />
          ) : (
            <p className={styles.statNum}>{counts.warning}</p>
          )}
          <p className={styles.statLbl}>{t.waterStatus.warning}</p>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statDot} style={{ background: 'var(--color-danger)' }} aria-hidden="true" />
          {loading && !stations ? (
            <div className="skeleton skeletonStat" aria-hidden="true" />
          ) : (
            <p className={styles.statNum}>{counts.danger}</p>
          )}
          <p className={styles.statLbl}>{t.waterStatus.danger}</p>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statDot} style={{ background: 'var(--color-neutral)' }} aria-hidden="true" />
          {loading && !stations ? (
            <div className="skeleton skeletonStat" aria-hidden="true" />
          ) : (
            <p className={styles.statNum}>{counts.all}</p>
          )}
          <p className={styles.statLbl}>{t.overview.waterStations}</p>
        </div>
      </div>

      {error && !stations && (
        <Notice
          variant="danger"
          title={t.waterPage.dataError}
          action={
            <Button size="sm" variant="secondary" onClick={refresh}>
              {t.common.retry}
            </Button>
          }
        >
          {formatResourceError(error, t)}
        </Notice>
      )}

      <div className={styles.actionBar}>
        <Button
          variant="primary"
          size="lg"
          icon={LocateFixed}
          onClick={handleFindNearest}
          disabled={geoLoading || loading || !stations}
          className={styles.findBtn}
        >
          {geoLoading ? t.waterPage.geoBtnLoading : t.waterPage.geoBtnText}
        </Button>
        <SegmentedControl
          ariaLabel={t.waterPage.title}
          value={view}
          onChange={setView}
          className={styles.mobileViewSwitch}
          options={[
            { value: 'map', label: t.common.map, icon: MapIcon },
            { value: 'list', label: t.common.list, icon: List, count: filteredStations.length },
          ]}
        />
      </div>

      {geoError && (
        <Notice variant="danger" role="alert">
          {geoError}
        </Notice>
      )}

      {nearestInfo && (
        <Notice variant="success" title={t.waterPage.nearestFound}>
          {nearestInfo.station.name} · {formatDistance(nearestInfo.distance, lang)}
        </Notice>
      )}

      <div className={styles.filtersRow}>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t.waterPage.searchPlaceholder}
          ariaLabel={t.waterPage.searchPlaceholder}
        />
        <SegmentedControl
          ariaLabel={t.waterPage.status}
          value={statusFilter}
          onChange={setStatusFilter}
          options={filterOptions}
        />
      </div>

      <div className={styles.legend} aria-label={t.waterPage.legendTitle}>
        <span className={styles.legendTitle}>{t.waterPage.legendTitle}</span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: 'var(--color-success-bright)' }} />
          {t.waterStatus.safe}
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: 'var(--color-warning-bright)' }} />
          {t.waterStatus.warning}
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: 'var(--color-danger-bright)' }} />
          {t.waterStatus.danger}
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: 'var(--color-neutral)' }} />
          {t.waterStatus.noData}
        </span>
        <span className={styles.legendDesc}>{t.waterPage.legendDescription}</span>
      </div>

      <div className={styles.layout}>
        <div
          className={`${styles.pane} ${styles.mapPane} ${view === 'map' ? '' : styles.paneHiddenMobile}`}
        >
          {loading && !stations ? (
            <div className={`skeleton ${styles.mapSkeleton}`} />
          ) : stations && stations.length > 0 ? (
            <div className={styles.mapWrap}>
              <WaterMap
                stations={filteredStations}
                selectedId={selectedId}
                onSelect={setSelectedId}
                flyTo={flyTarget}
              />
            </div>
          ) : (
            <Notice variant="neutral">{t.common.noData}</Notice>
          )}
        </div>

        <div
          className={`${styles.pane} ${styles.listPane} ${view === 'list' ? '' : styles.paneHiddenMobile}`}
        >
          <div className={styles.listPanel}>
            <div className={styles.listHead}>
              <h2 className={styles.listTitle}>{t.waterPage.listTitle}</h2>
              <span className={styles.listCount}>
                {filteredStations.length} {t.waterPage.stationsCount}
              </span>
            </div>
            <div className={styles.listBody}>
              {loading && !stations && (
                <div className={styles.list}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="skeleton" style={{ height: '6rem' }} />
                  ))}
                </div>
              )}

              {stations && filteredStations.length === 0 && (
                <Notice variant="neutral" title={t.common.noResults}>
                  {t.common.noResultsHint}
                </Notice>
              )}

              <div className={styles.list}>
                {filteredStations.map((station) => {
                  const status = statusOf(station);
                  const meta = WATER_STATUS[status];
                  const coords = resolveWaterCoords(station);
                  const selected = selectedId === String(station.id);
                  const measured = formatDateTimeShort(station.measuredAt, lang);
                  return (
                    <article
                      key={station.id}
                      className={`${styles.listItem} ${selected ? styles.listItemSelected : ''}`}
                    >
                      <button
                        type="button"
                        className={styles.itemSelect}
                        aria-pressed={selected}
                        aria-label={`${t.waterPage.selectStation}: ${station.name}`}
                        onClick={() => selectStation(station)}
                        disabled={!coords}
                      >
                        <span className={styles.itemTop}>
                          <span className={styles.itemName}>{station.name}</span>
                          <span className={styles.itemRiver}>
                            <Droplets size={12} strokeWidth={2} aria-hidden="true" />
                            {station.river}
                          </span>
                        </span>
                        <span className={styles.itemMeta}>
                          <Badge variant={meta.variant}>
                            {t.waterStatus[status as keyof typeof t.waterStatus]}
                          </Badge>
                          {measured && (
                            <span className={styles.itemTime}>
                              <Clock size={12} strokeWidth={2} aria-hidden="true" />
                              {measured}
                            </span>
                          )}
                        </span>
                        {(station.warningLevel !== null || station.alarmLevel !== null) && (
                          <span className={styles.thresholds}>
                            {station.warningLevel !== null && (
                              <span>
                                {t.waterPage.warningShort} {station.warningLevel} cm
                              </span>
                            )}
                            {station.alarmLevel !== null && (
                              <span>
                                {t.waterPage.alarmShort} {station.alarmLevel} cm
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                      <div className={styles.itemLevel}>
                        <span
                          className={styles.levelValue}
                          style={{ color: meta.color }}
                        >
                          {station.level !== null ? `${station.level}` : '--'}
                          {station.level !== null && <small> cm</small>}
                        </span>
                        <span className={styles.levelCaption}>
                          {station.level !== null ? t.waterPage.level : t.waterPage.noMeasurement}
                        </span>
                        <button
                          type="button"
                          className={styles.mapBtn}
                          onClick={() => {
                            selectStation(station);
                            setView('map');
                          }}
                          disabled={!coords}
                          aria-label={`${t.waterPage.selectStation}: ${station.name}`}
                          title={t.waterPage.selectStation}
                        >
                          <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <p className={styles.sourceNote}>
        <strong>{t.common.source}</strong> {t.waterPage.source} · {t.waterPage.sourceRefresh}{' '}
        {t.waterPage.trendUnavailable}
      </p>
    </div>
  );
}

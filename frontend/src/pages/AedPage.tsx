import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  ExternalLink,
  HeartPulse,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
} from 'lucide-react';
import type { AedLocation } from '../types/api';
import { useAed } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import { haversineKm } from '../utils/geo';
import { formatDistance } from '../utils/format';
import { formatResourceError } from '../utils/errors';
import { createMapMarkerIcon } from '../utils/mapIcons';
import { MAP_CENTER } from '../utils/mapConfig';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import Badge from '../components/Badge';
import Button from '../components/Button';
import SearchInput from '../components/SearchInput';
import SegmentedControl from '../components/SegmentedControl';
import MapView from '../components/MapView';
import ClusteredMarkers from '../components/ClusteredMarkers';
import MapFlyTo, { type MapFlyTarget } from '../components/MapFlyTo';
import styles from './AedPage.module.css';

type FlyTarget = MapFlyTarget;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function is247(access: string): boolean {
  return access.includes('24/7');
}

function isAccessUnknown(access: string): boolean {
  return /brak danych/i.test(access);
}

export default function AedPage() {
  const { data: locations, loading, error, refresh } = useAed();
  const { t, lang } = useLanguage();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [only247, setOnly247] = useState(false);
  const [view, setView] = useState<'map' | 'list'>('map');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const autoFindRef = useRef(false);
  const autoFocusRef = useRef(false);

  const selectLocation = useCallback((loc: AedLocation, zoom = 16) => {
    setSelectedId(String(loc.id));
    setFlyTarget({
      coords: [loc.coordinates.lat, loc.coordinates.lng],
      zoom,
      tick: Date.now(),
    });
  }, []);

  const handleFindNearest = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError(t.aedPage.geoErrorGeneric);
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        setGeoLoading(false);
        const list = locations ?? [];
        if (list.length > 0) {
          const nearest = [...list].sort(
            (a, b) =>
              haversineKm(coords.lat, coords.lng, a.coordinates.lat, a.coordinates.lng) -
              haversineKm(coords.lat, coords.lng, b.coordinates.lat, b.coordinates.lng),
          )[0];
          selectLocation(nearest, 16);
          setView('map');
        }
      },
      (err) => {
        setGeoLoading(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError(t.aedPage.geoErrorDenied);
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError(t.aedPage.geoErrorUnavailable);
            break;
          case err.TIMEOUT:
            setGeoError(t.aedPage.geoErrorTimeout);
            break;
          default:
            setGeoError(t.aedPage.geoErrorDefault);
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [locations, selectLocation, t]);

  useEffect(() => {
    if (autoFindRef.current) return;
    if (searchParams.get('find') !== 'nearest') return;
    if (!locations || locations.length === 0) return;
    autoFindRef.current = true;
    handleFindNearest();
  }, [searchParams, locations, handleFindNearest]);

  useEffect(() => {
    if (autoFocusRef.current) return;
    const focusId = searchParams.get('focus');
    if (!focusId || !locations || locations.length === 0) return;
    const found = locations.find((loc) => String(loc.id) === focusId);
    if (found) {
      autoFocusRef.current = true;
      selectLocation(found, 15);
    }
  }, [searchParams, locations, selectLocation]);

  const total = locations?.length ?? 0;
  const count247 = (locations ?? []).filter((l) => is247(l.access)).length;
  const countScheduled = (locations ?? []).filter(
    (l) => !is247(l.access) && !isAccessUnknown(l.access),
  ).length;
  const countUnknown = (locations ?? []).filter((l) => isAccessUnknown(l.access)).length;

  const filteredLocations = useMemo(() => {
    const term = normalize(query.trim());
    const list = (locations ?? []).filter((loc) => {
      if (only247 && !is247(loc.access)) return false;
      if (!term) return true;
      const haystack = normalize(
        [loc.name, loc.address, loc.description ?? ''].filter(Boolean).join(' '),
      );
      return haystack.includes(term);
    });
    if (!userPos) return list;
    return [...list].sort(
      (a, b) =>
        haversineKm(userPos.lat, userPos.lng, a.coordinates.lat, a.coordinates.lng) -
        haversineKm(userPos.lat, userPos.lng, b.coordinates.lat, b.coordinates.lng),
    );
  }, [locations, only247, query, userPos]);

  const nearestInfo = useMemo(() => {
    if (!userPos || filteredLocations.length === 0) return null;
    const first = filteredLocations[0];
    const distance = haversineKm(
      userPos.lat,
      userPos.lng,
      first.coordinates.lat,
      first.coordinates.lng,
    );
    return { location: first, distance };
  }, [filteredLocations, userPos]);

  const points = filteredLocations.map((loc) => ({
    id: String(loc.id),
    lat: loc.coordinates.lat,
    lng: loc.coordinates.lng,
    loc,
  }));

  function distanceLabel(loc: AedLocation): string | null {
    if (!userPos) return null;
    return formatDistance(
      haversineKm(userPos.lat, userPos.lng, loc.coordinates.lat, loc.coordinates.lng),
      lang,
    );
  }

  function navigateUrl(loc: AedLocation): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${loc.coordinates.lat},${loc.coordinates.lng}`;
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={t.aedPage.title}
        subtitle={t.aedPage.subtitle}
        icon={HeartPulse}
      />

      <section className={styles.emergency} aria-label={t.aedPage.alertTitle}>
        <div className={styles.emergencyText}>
          <span className={styles.emergencyIcon} aria-hidden="true">
            <HeartPulse size={22} strokeWidth={2} />
          </span>
          <div>
            <p className={styles.emergencyTitle}>{t.aedPage.alertTitle}</p>
            <p className={styles.emergencySub}>{t.aedPage.alertSub}</p>
          </div>
        </div>
        <Button href="tel:112" variant="danger" size="lg" icon={Phone} className={styles.emergencyBtn}>
          {t.aedPage.alertBtn}
        </Button>
      </section>

      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <span className={styles.statIcon} aria-hidden="true">
            <HeartPulse size={18} strokeWidth={2} />
          </span>
          {loading && !locations ? (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonStatLbl" />
            </div>
          ) : (
            <>
              <p className={styles.statNum}>{total}</p>
              <p className={styles.statLbl}>{t.aedPage.aedLabel}</p>
            </>
          )}
        </div>
        <div className={styles.statCard}>
          <span className={`${styles.statIcon} ${styles.statIconSuccess}`} aria-hidden="true">
            <Clock size={18} strokeWidth={2} />
          </span>
          {loading && !locations ? (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonStatLbl" />
            </div>
          ) : (
            <>
              <p className={styles.statNum}>{count247}</p>
              <p className={styles.statLbl}>{t.aedPage.available247}</p>
            </>
          )}
        </div>
        <div className={styles.statCard}>
          <span className={`${styles.statIcon} ${styles.statIconAccent}`} aria-hidden="true">
            <Clock size={18} strokeWidth={2} />
          </span>
          {loading && !locations ? (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonStatLbl" />
            </div>
          ) : (
            <>
              <p className={styles.statNum}>{countScheduled}</p>
              <p className={styles.statLbl}>{t.aedPage.scheduledHours}</p>
            </>
          )}
        </div>
        <div className={styles.statCard}>
          <span className={`${styles.statIcon} ${styles.statIconMuted}`} aria-hidden="true">
            <Clock size={18} strokeWidth={2} />
          </span>
          {loading && !locations ? (
            <div aria-hidden="true">
              <div className="skeleton skeletonStat" />
              <div className="skeleton skeletonStatLbl" />
            </div>
          ) : (
            <>
              <p className={styles.statNum}>{countUnknown}</p>
              <p className={styles.statLbl}>{t.aedPage.accessUnknown}</p>
            </>
          )}
        </div>
      </div>

      {error && !locations && (
        <Notice
          variant="danger"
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
          disabled={geoLoading || loading || !locations}
          className={styles.findBtn}
        >
          {geoLoading ? t.aedPage.geoBtnLoading : t.aedPage.geoBtnText}
        </Button>
        <SegmentedControl
          ariaLabel={t.aedPage.title}
          value={view}
          onChange={setView}
          className={styles.mobileViewSwitch}
          options={[
            { value: 'map', label: t.aedPage.mapTab, icon: MapIcon },
            { value: 'list', label: t.aedPage.listTab, icon: List, count: filteredLocations.length },
          ]}
        />
      </div>

      {geoError && (
        <Notice variant="danger" role="alert">
          {geoError}
        </Notice>
      )}

      {nearestInfo && (
        <Notice variant="success" title={t.aedPage.nearestFound}>
          {nearestInfo.location.name} ·{' '}
          {formatDistance(nearestInfo.distance, lang)} {t.aedPage.distanceFromYou.toLowerCase()}
        </Notice>
      )}

      <div className={styles.layout}>
        <div className={`${styles.pane} ${styles.mapPane} ${view === 'map' ? '' : styles.paneHiddenMobile}`}>
          {loading && !locations ? (
            <div className={`skeleton ${styles.mapSkeleton}`} />
          ) : (
            <MapView ariaLabel={t.aedPage.title} center={MAP_CENTER} zoom={13} className={styles.mapWrap}>
              <MapFlyTo target={flyTarget} defaultZoom={16} />
              <ClusteredMarkers
                points={points}
                selectedId={selectedId}
                onSelect={setSelectedId}
                iconFor={(_point, selected) => createMapMarkerIcon('aed', selected)}
                popupFor={(point) => {
                  const loc = point.loc;
                  return (
                    <div className={styles.popup}>
                      <p className={styles.popupTitle}>{loc.name}</p>
                      <p className={styles.popupRow}>
                        <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                        {loc.address}
                      </p>
                      {loc.description && <p className={styles.popupDesc}>{loc.description}</p>}
                      <p className={styles.popupRow}>
                        <Clock size={13} strokeWidth={2} aria-hidden="true" />
                        {loc.access}
                      </p>
                      <a
                        href={navigateUrl(loc)}
                        target="_blank"
                        rel="noreferrer"
                        className={styles.popupLink}
                      >
                        {t.aedPage.navigateBtn}
                        <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
                      </a>
                    </div>
                  );
                }}
              />
            </MapView>
          )}
        </div>

        <div className={`${styles.pane} ${styles.listPane} ${view === 'list' ? '' : styles.paneHiddenMobile}`}>
          <div className={styles.listPanel}>
            <div className={styles.listControls}>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder={t.aedPage.searchPlaceholder}
                ariaLabel={t.aedPage.searchPlaceholder}
              />
              <button
                type="button"
                className={`${styles.filterChip} ${only247 ? styles.filterActive : ''}`}
                aria-pressed={only247}
                onClick={() => setOnly247((v) => !v)}
              >
                <Clock size={14} strokeWidth={2} aria-hidden="true" />
                {t.aedPage.only247}
              </button>
            </div>
            <p className={styles.listCount}>
              {filteredLocations.length} / {total} {t.aedPage.locationsCount}
            </p>
            <div className={styles.listBody}>
              {loading && !locations && (
                <div className={styles.list}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="skeleton" style={{ height: '6.5rem' }} />
                  ))}
                </div>
              )}

              {!loading && error && !locations && (
                <Notice variant="danger">{t.aedPage.dataErrorMsg}</Notice>
              )}

              {locations && filteredLocations.length === 0 && (
                <Notice variant="neutral" title={t.common.noResults}>
                  {t.aedPage.noResults}
                </Notice>
              )}

              <div className={styles.list}>
                {filteredLocations.map((loc) => {
                  const selected = selectedId === String(loc.id);
                  const dist = distanceLabel(loc);
                  const accessVariant = is247(loc.access)
                    ? 'green'
                    : isAccessUnknown(loc.access)
                      ? 'muted'
                      : 'amber';
                  return (
                    <article
                      key={loc.id}
                      className={`${styles.listItem} ${selected ? styles.listItemSelected : ''}`}
                    >
                      <button
                        type="button"
                        className={styles.itemSelect}
                        aria-pressed={selected}
                        aria-label={`${t.aedPage.selectedOnMap}: ${loc.name}`}
                        onClick={() => selectLocation(loc)}
                      >
                        <span className={styles.itemName}>{loc.name}</span>
                        <span className={styles.itemAddress}>
                          <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                          {loc.address}
                        </span>
                        {loc.description && (
                          <span className={styles.itemDesc}>{loc.description}</span>
                        )}
                        <span className={styles.itemMeta}>
                          <Badge variant={accessVariant}>
                            <Clock size={11} strokeWidth={2.2} aria-hidden="true" />
                            {loc.access}
                          </Badge>
                          {dist && (
                            <span className={styles.dist}>
                              <LocateFixed size={12} strokeWidth={2} aria-hidden="true" />
                              {dist}
                            </span>
                          )}
                        </span>
                      </button>
                      <div className={styles.itemActions}>
                        <button
                          type="button"
                          className={styles.itemActionBtn}
                          onClick={() => {
                            selectLocation(loc);
                            setView('map');
                          }}
                          aria-label={`${t.aedPage.selectedOnMap}: ${loc.name}`}
                          title={t.aedPage.selectedOnMap}
                        >
                          <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <a
                          href={navigateUrl(loc)}
                          target="_blank"
                          rel="noreferrer"
                          className={styles.itemActionBtn}
                          aria-label={`${t.aedPage.navigateTo}: ${loc.name}`}
                          title={t.aedPage.navigateBtn}
                        >
                          <Navigation size={15} strokeWidth={2} aria-hidden="true" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <p className={styles.sourceNote}>{t.aedPage.emergencyInfo}</p>
    </div>
  );
}

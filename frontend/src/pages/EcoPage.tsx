import { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Building2,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Pill,
  PlugZap,
  Recycle,
  Shirt,
  type LucideIcon,
} from 'lucide-react';
import type { EcoPoint } from '../types/api';
import { useEco } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import { createMapMarkerIcon } from '../utils/mapIcons';
import { MAP_CENTER } from '../utils/mapConfig';
import { formatResourceError } from '../utils/errors';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import Badge from '../components/Badge';
import Button from '../components/Button';
import SearchInput from '../components/SearchInput';
import SegmentedControl, { type SegmentedOption } from '../components/SegmentedControl';
import MapView from '../components/MapView';
import ClusteredMarkers from '../components/ClusteredMarkers';
import MapFlyTo, { type MapFlyTarget } from '../components/MapFlyTo';
import directory from './Directory.module.css';
import styles from './EcoPage.module.css';

interface CategoryMeta {
  labelKey: 'categoryPszok' | 'categoryPharmacy' | 'categoryEwaste' | 'categoryTextiles' | 'categoryBatteries' | 'categoryOther';
  icon: LucideIcon;
  tone: string;
}

const CATEGORY_META: Record<string, CategoryMeta> = {
  PSZOK: { labelKey: 'categoryPszok', icon: Building2, tone: directory.iconSuccess },
  Apteki: { labelKey: 'categoryPharmacy', icon: Pill, tone: directory.iconAccent },
  Elektroodpady: { labelKey: 'categoryEwaste', icon: PlugZap, tone: directory.iconWarning },
  Tekstylia: { labelKey: 'categoryTextiles', icon: Shirt, tone: '' },
  Baterie: { labelKey: 'categoryBatteries', icon: BatteryCharging, tone: directory.iconWarning },
};

function getCategoryMeta(type: string): CategoryMeta {
  return CATEGORY_META[type] ?? { labelKey: 'categoryOther', icon: Recycle, tone: '' };
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function mapUrl(point: EcoPoint): string {
  if (point.coordinates) {
    return `https://www.google.com/maps/search/?api=1&query=${point.coordinates.lat},${point.coordinates.lng}`;
  }
  if (point.address && point.address !== 'różne lokalizacje w mieście') {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(point.address)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${point.name}, Mysłowice`)}`;
}

function isPhone(value: string): boolean {
  return Boolean(value) && value !== '—' && /\d/.test(value);
}


export default function EcoPage() {
  const { data: points, loading, error, refresh } = useEco();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<MapFlyTarget | null>(null);

  const types = useMemo(() => {
    const set = new Set<string>();
    for (const point of points ?? []) set.add(point.type ?? 'Inne');
    return Array.from(set);
  }, [points]);

  const mappedPoints = useMemo(
    () => (points ?? []).filter((p): p is EcoPoint & { coordinates: { lat: number; lng: number } } => Boolean(p.coordinates)),
    [points],
  );

  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    return (points ?? []).filter((point) => {
      const type = point.type ?? 'Inne';
      if (category !== 'all' && type !== category) return false;
      if (!term) return true;
      const haystack = normalize(
        [point.name, point.address, point.accepts, type].filter(Boolean).join(' '),
      );
      return haystack.includes(term);
    });
  }, [points, query, category]);

  const mapPoints = filtered
    .filter((p): p is EcoPoint & { coordinates: { lat: number; lng: number } } => Boolean(p.coordinates))
    .map((p) => ({
      id: String(p.id),
      lat: p.coordinates.lat,
      lng: p.coordinates.lng,
      point: p,
    }));

  const categoryOptions: SegmentedOption<string>[] = [
    { value: 'all', label: t.ecoPage.allCategories, count: points?.length ?? 0 },
    ...types.map((type) => ({
      value: type,
      label: t.ecoPage[getCategoryMeta(type).labelKey],
      count: (points ?? []).filter((p) => (p.type ?? 'Inne') === type).length,
    })),
  ];

  function selectOnMap(point: EcoPoint) {
    if (!point.coordinates) return;
    setSelectedId(String(point.id));
    setFlyTarget({
      coords: [point.coordinates.lat, point.coordinates.lng],
      tick: Date.now(),
    });
  }

  return (
    <div className={directory.page}>
      <PageHeader title={t.ecoPage.title} subtitle={t.ecoPage.subtitle} icon={Recycle} />

      <div className={directory.toolbar}>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t.ecoPage.searchPlaceholder}
          ariaLabel={t.ecoPage.searchPlaceholder}
        />
        <SegmentedControl
          ariaLabel={t.ecoPage.title}
          value={category}
          onChange={setCategory}
          options={categoryOptions}
        />
      </div>

      {error && !points && (
        <Notice
          variant="danger"
          title={t.ecoPage.errorLoad}
          action={
            <Button size="sm" variant="secondary" onClick={refresh}>
              {t.common.retry}
            </Button>
          }
        >
          {formatResourceError(error, t)}
        </Notice>
      )}

      {loading && !points && (
        <div className={directory.grid}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: '11rem' }} />
          ))}
        </div>
      )}

      {points && points.length > 0 && (
        <div className={styles.content}>
          {mappedPoints.length > 0 && (
            <section className={styles.mapPanel} aria-labelledby="eco-map-title">
              <div className={styles.mapHead}>
                <h2 id="eco-map-title" className={styles.mapTitle}>
                  {t.ecoPage.mapTitle}
                </h2>
                <span className={styles.mapCount}>
                  {mapPoints.length} / {mappedPoints.length} {t.ecoPage.pointsCount}
                </span>
              </div>
              <div className={styles.mapWrap}>
                <MapView
                  ariaLabel={t.ecoPage.mapTitle}
                  center={MAP_CENTER}
                  zoom={12}
                  className={styles.map}
                >
                  <MapFlyTo target={flyTarget} defaultZoom={15} />
                  <ClusteredMarkers
                    points={mapPoints}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    iconFor={(_point, selected) => createMapMarkerIcon('eco', selected)}
                    popupFor={(entry) => (
                      <div className={styles.popup}>
                        <p className={styles.popupTitle}>{entry.point.name}</p>
                        <p className={styles.popupRow}>
                          <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                          {entry.point.address}
                        </p>
                        {entry.point.hours && (
                          <p className={styles.popupRow}>
                            <Clock size={13} strokeWidth={2} aria-hidden="true" />
                            {entry.point.hours}
                          </p>
                        )}
                        <a
                          href={mapUrl(entry.point)}
                          target="_blank"
                          rel="noreferrer"
                          className={styles.popupLink}
                        >
                          {t.common.openInMaps}
                          <Navigation size={12} strokeWidth={2} aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  />
                </MapView>
              </div>
            </section>
          )}

          <div className={styles.listColumn}>
            {filtered.length === 0 && (
              <Notice variant="neutral" title={t.common.noResults}>
                {t.ecoPage.noResults}
              </Notice>
            )}
            <div className={styles.list}>
              {filtered.map((point) => {
                const type = point.type ?? 'Inne';
                const meta = getCategoryMeta(type);
                const Icon = meta.icon;
                const rawAccepts = point.accepts
                  ? point.accepts.split(',').map((v) => v.trim()).filter(Boolean)
                  : [];
                const useChips = rawAccepts.length > 0 && rawAccepts.every((item) => item.length <= 32);
                return (
                  <article key={point.id} className={directory.card}>
                    <div className={directory.cardHead}>
                      <div className={directory.titleGroup}>
                        <span className={`${directory.iconTile} ${meta.tone}`} aria-hidden="true">
                          <Icon size={19} strokeWidth={1.9} />
                        </span>
                        <div>
                          <h2 className={directory.cardTitle}>{point.name}</h2>
                          <p className={directory.cardSub}>{t.ecoPage[meta.labelKey]}</p>
                        </div>
                      </div>
                      <div className={directory.badges}>
                        <Badge variant={type === 'PSZOK' ? 'green' : 'blue'}>
                          {t.ecoPage[meta.labelKey]}
                        </Badge>
                      </div>
                    </div>

                    <div className={directory.metaList}>
                      {point.address && (
                        <p className={directory.metaRow}>
                          <MapPin size={14} strokeWidth={2} aria-hidden="true" />
                          <span>{point.address}</span>
                        </p>
                      )}
                      {point.hours && (
                        <p className={directory.metaRow}>
                          <Clock size={14} strokeWidth={2} aria-hidden="true" />
                          <span>
                            {t.ecoPage.hours}: {point.hours}
                          </span>
                        </p>
                      )}
                      {isPhone(point.phone) && (
                        <p className={directory.metaRow}>
                          <Phone size={14} strokeWidth={2} aria-hidden="true" />
                          <a href={`tel:${point.phone.replace(/\s+/g, '')}`} className={directory.metaLink}>
                            {point.phone}
                          </a>
                        </p>
                      )}
                    </div>

                    {point.accepts && (
                      <div className={styles.acceptsBlock}>
                        <span className={styles.acceptsLabel}>{t.ecoPage.accepts}</span>
                        {useChips ? (
                          <div className={styles.acceptsList}>
                            {rawAccepts.map((item) => (
                              <span key={item} className={styles.acceptChip}>
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className={styles.acceptsText}>{point.accepts}</p>
                        )}
                      </div>
                    )}

                    <div className={directory.cardFooter}>
                      <div className={styles.cardActions}>
                        {point.coordinates && (
                          <Button
                            variant="subtle"
                            size="sm"
                            icon={MapPin}
                            onClick={() => selectOnMap(point)}
                          >
                            {t.ecoPage.selectedOnMap}
                          </Button>
                        )}
                        <Button
                          href={mapUrl(point)}
                          target="_blank"
                          rel="noreferrer"
                          variant="secondary"
                          size="sm"
                          icon={Navigation}
                        >
                          {t.common.openInMaps}
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Notice variant="info">{t.ecoPage.info}</Notice>
    </div>
  );
}

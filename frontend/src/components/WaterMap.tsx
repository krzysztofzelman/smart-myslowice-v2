import { Clock, Droplets, Waves } from 'lucide-react';
import type { WaterLevel } from '../types/api';
import { useLanguage } from '../i18n/LanguageContext';
import { getWaterStatus, WATER_STATUS } from '../utils/waterStatus';
import { resolveWaterCoords } from '../utils/water';
import { createMapMarkerIcon, type MapMarkerVariant } from '../utils/mapIcons';
import { formatDateTimeShort } from '../utils/format';
import { MAP_CENTER } from '../utils/mapConfig';
import Badge from './Badge';
import MapView from './MapView';
import ClusteredMarkers from './ClusteredMarkers';
import MapFlyTo, { type MapFlyTarget } from './MapFlyTo';
import styles from './WaterMap.module.css';

interface WaterMapProps {
  stations: WaterLevel[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  flyTo?: MapFlyTarget | null;
}

function variantForStatus(status: string): MapMarkerVariant {
  if (status === 'safe') return 'water-safe';
  if (status === 'warning') return 'water-warning';
  if (status === 'danger') return 'water-danger';
  return 'water-unknown';
}

export default function WaterMap({ stations, selectedId, onSelect, flyTo }: WaterMapProps) {
  const { t, lang } = useLanguage();

  const points = stations
    .map((station) => {
      const coords = resolveWaterCoords(station);
      if (!coords) return null;
      return {
        id: String(station.id),
        lat: coords[0],
        lng: coords[1],
        station,
        approx: !station.coordinates,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return (
    <MapView
      ariaLabel={t.waterPage.title}
      center={MAP_CENTER}
      zoom={11}
      className={styles.map}
    >
      <MapFlyTo target={flyTo ?? null} defaultZoom={12} />
      <ClusteredMarkers
        points={points}
        selectedId={selectedId}
        onSelect={onSelect}
        iconFor={(point, selected) => {
          const status = getWaterStatus(
            point.station.level,
            point.station.warningLevel,
            point.station.alarmLevel,
          );
          return createMapMarkerIcon(variantForStatus(status), selected);
        }}
        popupFor={(point) => {
          const station = point.station;
          const status = getWaterStatus(
            station.level,
            station.warningLevel,
            station.alarmLevel,
          );
          const meta = WATER_STATUS[status];
          const measured = formatDateTimeShort(station.measuredAt, lang);
          return (
            <div className={styles.popup}>
              <p className={styles.popupTitle}>
                <Waves size={14} strokeWidth={2} aria-hidden="true" />
                {station.name}
              </p>
              <p className={styles.popupRiver}>
                <Droplets size={12} strokeWidth={2} aria-hidden="true" />
                {station.river}
                {point.approx && (
                  <span className={styles.approx}> · {t.waterMap.approxLocation}</span>
                )}
              </p>
              <p className={styles.popupLevel} style={{ color: meta.color }}>
                {station.level !== null ? `${station.level} cm` : t.waterPage.noMeasurement}
              </p>
              {station.warningLevel !== null && (
                <p className={styles.popupRow}>
                  {t.waterMap.warning} {station.warningLevel} cm
                </p>
              )}
              {station.alarmLevel !== null && (
                <p className={styles.popupRow}>
                  {t.waterMap.alarm} {station.alarmLevel} cm
                </p>
              )}
              {measured && (
                <p className={styles.popupRow}>
                  <Clock size={12} strokeWidth={2} aria-hidden="true" />
                  {t.waterMap.measured} {measured}
                </p>
              )}
              <div className={styles.popupBadge}>
                <Badge variant={meta.variant}>
                  {t.waterStatus[status as keyof typeof t.waterStatus]}
                </Badge>
              </div>
            </div>
          );
        }}
      />
    </MapView>
  );
}

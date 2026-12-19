import { useEffect, useState, type ReactNode } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { CloudOff } from 'lucide-react';
import CityBorder from './CityBorder';
import { useThemeContext } from '../ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { BORDER_COLOR, MAP_CENTER, MAP_TILES } from '../utils/mapConfig';
import styles from './MapView.module.css';

function MapResizeHandler() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer?.();
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (container.clientWidth > 0 && typeof map.invalidateSize === 'function') {
        map.invalidateSize({ animate: false });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

interface MapViewProps {
  center?: [number, number];
  zoom?: number;
  className?: string;
  ariaLabel: string;
  showBorder?: boolean;
  children?: ReactNode;
}

export default function MapView({
  center = MAP_CENTER,
  zoom = 12,
  className = '',
  ariaLabel,
  showBorder = true,
  children,
}: MapViewProps) {
  const { theme } = useThemeContext();
  const { t } = useLanguage();
  const [tileAttempt, setTileAttempt] = useState(0);
  const [tileError, setTileError] = useState(false);

  function retryTiles() {
    setTileError(false);
    setTileAttempt((v) => v + 1);
  }

  return (
    <div className={`${styles.wrap} ${className}`} role="region" aria-label={ariaLabel}>
      <MapContainer
        key={tileAttempt}
        center={center}
        zoom={zoom}
        minZoom={MAP_TILES.minZoom}
        maxZoom={MAP_TILES.maxZoom}
        scrollWheelZoom={false}
        className={styles.map}
      >
        <TileLayer
          key={tileAttempt}
          url={MAP_TILES.url}
          attribution={MAP_TILES.attribution}
          maxZoom={MAP_TILES.maxZoom}
          updateWhenIdle
          keepBuffer={2}
          eventHandlers={{
            tileerror: () => setTileError(true),
          }}
        />
        <MapResizeHandler />
        {showBorder && <CityBorder borderColor={BORDER_COLOR[theme]} />}
        {children}
      </MapContainer>

      {tileError && (
        <div className={styles.tileError} role="status">
          <CloudOff size={16} strokeWidth={2} aria-hidden="true" />
          <span>{t.common.mapError}</span>
          <button type="button" className={styles.retry} onClick={retryTiles}>
            {t.common.mapReload}
          </button>
        </div>
      )}
    </div>
  );
}

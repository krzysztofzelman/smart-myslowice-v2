import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

export interface MapFlyTarget {
  coords: [number, number];
  tick: number;
  zoom?: number;
}

interface MapFlyToProps {
  target: MapFlyTarget | null;
  defaultZoom?: number;
}

function canInteractWithMap(map: ReturnType<typeof useMap>): boolean {
  const container = map.getContainer?.();
  if (!container || !container.isConnected) return false;
  return container.clientWidth > 0 && container.clientHeight > 0;
}

export default function MapFlyTo({ target, defaultZoom = 15 }: MapFlyToProps) {
  const map = useMap();

  useEffect(() => {
    if (!target) return;

    const tryFly = (): boolean => {
      if (!canInteractWithMap(map)) return false;
      if (typeof map.invalidateSize === 'function') {
        map.invalidateSize({ animate: false });
      }
      if (typeof map.flyTo === 'function') {
        try {
          map.flyTo(target.coords, target.zoom ?? defaultZoom, { duration: 0.9 });
        } catch (err) {
          console.warn('[MapFlyTo]', err);
        }
      }
      return true;
    };

    if (tryFly()) return;

    const container = map.getContainer?.();
    if (!container || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (tryFly()) observer.disconnect();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [target, map, defaultZoom]);

  return null;
}

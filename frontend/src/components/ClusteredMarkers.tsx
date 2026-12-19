import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Marker, Popup, useMap } from 'react-leaflet';
import type L from 'leaflet';
import { createClusterIcon } from '../utils/mapIcons';

export interface ClusterPoint {
  id: string;
  lat: number;
  lng: number;
}

interface ClusteredMarkersProps<T extends ClusterPoint> {
  points: T[];
  iconFor: (point: T, selected: boolean) => L.DivIcon;
  popupFor?: (point: T) => ReactNode;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  clusterRadius?: number;
}

interface Cluster<T> {
  key: string;
  points: T[];
  center: [number, number];
}

function buildClusters<T extends ClusterPoint>(
  points: T[],
  zoom: number,
  radius: number,
  selectedId: string | null | undefined,
  project: ((lat: number, lng: number, zoom: number) => { x: number; y: number }) | null,
): Cluster<T>[] {
  if (!project) {
    return points.map((p) => ({ key: p.id, points: [p], center: [p.lat, p.lng] }));
  }

  const projected = points.map((p) => ({ point: p, pixel: project(p.lat, p.lng, zoom) }));
  const used = new Set<number>();
  const clusters: Cluster<T>[] = [];

  for (let i = 0; i < projected.length; i++) {
    if (used.has(i)) continue;
    const current = projected[i];
    if (!current.pixel || current.point.id === selectedId) {
      used.add(i);
      clusters.push({ key: current.point.id, points: [current.point], center: [current.point.lat, current.point.lng] });
      continue;
    }
    const group: typeof projected = [current];
    used.add(i);
    for (let j = i + 1; j < projected.length; j++) {
      if (used.has(j)) continue;
      const other = projected[j];
      if (!other.pixel || other.point.id === selectedId) continue;
      const dx = current.pixel.x - other.pixel.x;
      const dy = current.pixel.y - other.pixel.y;
      if (Math.hypot(dx, dy) <= radius) {
        group.push(other);
        used.add(j);
      }
    }
    if (group.length === 1) {
      clusters.push({
        key: current.point.id,
        points: [current.point],
        center: [current.point.lat, current.point.lng],
      });
    } else {
      const lat = group.reduce((sum, item) => sum + item.point.lat, 0) / group.length;
      const lng = group.reduce((sum, item) => sum + item.point.lng, 0) / group.length;
      clusters.push({
        key: `cluster-${group.map((g) => g.point.id).join('-')}`,
        points: group.map((g) => g.point),
        center: [lat, lng],
      });
    }
  }
  return clusters;
}

export default function ClusteredMarkers<T extends ClusterPoint>({
  points,
  iconFor,
  popupFor,
  selectedId,
  onSelect,
  clusterRadius = 42,
}: ClusteredMarkersProps<T>) {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof map.getZoom === 'function') return map.getZoom();
    return 13;
  });

  useEffect(() => {
    if (typeof map.on !== 'function' || typeof map.getZoom !== 'function') return;
    const handleZoom = () => setZoom(map.getZoom());
    map.on('zoomend', handleZoom);
    map.on('resize', handleZoom);
    return () => {
      if (typeof map.off === 'function') {
        map.off('zoomend', handleZoom);
        map.off('resize', handleZoom);
      }
    };
  }, [map]);

  const clusters = useMemo(() => {
    const project =
      typeof map.project === 'function'
        ? (lat: number, lng: number, z: number) => {
            const pt = map.project([lat, lng], z);
            return { x: pt.x, y: pt.y };
          }
        : null;
    return buildClusters(points, zoom, clusterRadius, selectedId, project);
  }, [points, zoom, clusterRadius, selectedId, map]);

  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.points.length > 1) {
          return (
            <Marker
              key={cluster.key}
              position={cluster.center}
              icon={createClusterIcon(cluster.points.length)}
              eventHandlers={{
                click: () => {
                  if (typeof map.flyTo === 'function') {
                    map.flyTo(cluster.center, Math.min(zoom + 2, 18), { duration: 0.6 });
                  }
                },
              }}
            />
          );
        }

        const point = cluster.points[0];
        const isSelected = selectedId === point.id;
        return (
          <Marker
            key={point.id}
            position={[point.lat, point.lng]}
            icon={iconFor(point, isSelected)}
            eventHandlers={{
              click: () => onSelect?.(point.id),
            }}
          >
            {popupFor && <Popup>{popupFor(point)}</Popup>}
          </Marker>
        );
      })}
    </>
  );
}

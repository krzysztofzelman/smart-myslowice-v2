import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

interface CityBorderProps {
  borderColor: string;
}

let borderGeometryPromise: Promise<GeoJSON.Geometry | null> | null = null;

function loadCityBorder(): Promise<GeoJSON.Geometry | null> {
  if (!borderGeometryPromise) {
    const url =
      'https://nominatim.openstreetmap.org/search?' +
      new URLSearchParams({
        q: 'Mysłowice, Poland',
        polygon_geojson: '1',
        format: 'json',
        limit: '1',
      });
    borderGeometryPromise = fetch(url)
      .then((r) => r.json())
      .then((data: Record<string, unknown>[]) => {
        const geo = (data?.[0] as Record<string, unknown> | undefined)?.geojson;
        return (geo as GeoJSON.Geometry | undefined) ?? null;
      })
      .catch((err: Error) => {
        console.warn('[CityBorder]', err);
        borderGeometryPromise = null;
        return null;
      });
  }
  return borderGeometryPromise;
}

export default function CityBorder({ borderColor }: CityBorderProps) {
  const map = useMap();
  const layerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    let cancelled = false;

    void loadCityBorder().then((geometry) => {
      if (cancelled || !geometry) return;
      const layer = L.geoJSON(
        { type: 'Feature', geometry } as GeoJSON.Feature,
        {
          style: {
            color: borderColor,
            weight: 1.6,
            opacity: 0.7,
            fillColor: borderColor,
            fillOpacity: 0.03,
          },
        },
      ).addTo(map);
      layerRef.current = layer;
    });

    return () => {
      cancelled = true;
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, borderColor]);

  useEffect(() => {
    layerRef.current?.setStyle({ color: borderColor, fillColor: borderColor });
  }, [borderColor]);

  return null;
}

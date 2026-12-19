import L from 'leaflet';

export type MapMarkerVariant = 'aed' | 'water-safe' | 'water-warning' | 'water-danger' | 'water-unknown' | 'eco';

const AED_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/><path d="M8.5 12h2l1.2-2.4 1.6 4.4 1.1-2h1.6"/></svg>';

const WATER_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6 6.7 8a7.5 7.5 0 1 0 10.6 0L12 2.6z"/></svg>';

const ECO_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

function iconForVariant(variant: MapMarkerVariant): string {
  if (variant === 'aed') return AED_SVG;
  if (variant === 'eco') return ECO_SVG;
  return WATER_SVG;
}

export function createMapMarkerIcon(
  variant: MapMarkerVariant,
  selected = false,
): L.DivIcon {
  return L.divIcon({
    className: 'map-marker',
    html: `<div class="sm-marker sm-marker--${variant}${selected ? ' is-selected' : ''}"><span class="sm-marker-pin">${iconForVariant(variant)}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -20],
  });
}

export function createClusterIcon(count: number): L.DivIcon {
  return L.divIcon({
    className: 'map-cluster',
    html: `<div class="sm-cluster-pin">${count}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

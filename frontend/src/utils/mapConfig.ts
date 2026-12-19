const env = import.meta.env as Record<string, string | undefined>;

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const customTileUrl = env.VITE_MAP_TILE_URL?.trim();
const customAttribution = env.VITE_MAP_TILE_ATTRIBUTION?.trim();

export const MAP_CENTER: [number, number] = [50.2406, 19.1378];

export const MAP_TILES = {
  url: customTileUrl || OSM_TILE_URL,
  attribution: customAttribution || OSM_ATTRIBUTION,
  maxZoom: 19,
  minZoom: 9,
} as const;

export const BORDER_COLOR = {
  light: '#0c1a2c',
  dusk: '#f5effb',
  dark: '#dbeafe',
} as const;

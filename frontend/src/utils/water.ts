import type { WaterLevel } from '../types/api';
import { getStationCoordinates } from '../data/stationCoordinates';

export function resolveWaterCoords(station: WaterLevel): [number, number] | null {
  if (station.coordinates) return station.coordinates;
  const fallback = getStationCoordinates(station.name);
  if (fallback) return [fallback.lat, fallback.lng];
  return null;
}

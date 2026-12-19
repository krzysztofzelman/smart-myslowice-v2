import type { AirSensor } from '../types/api';

export type AirQuality = 'good' | 'moderate' | 'poor' | 'unknown';

export interface QualityMeta {
  variant: 'green' | 'amber' | 'red' | 'muted';
  color: string;
  labelKey:
    | 'qualityGood'
    | 'qualityModerate'
    | 'qualityPoor'
    | 'qualityUnknown';
}

export const QUALITY_META: Record<AirQuality, QualityMeta> = {
  good: { variant: 'green', color: 'var(--color-success)', labelKey: 'qualityGood' },
  moderate: { variant: 'amber', color: 'var(--color-warning)', labelKey: 'qualityModerate' },
  poor: { variant: 'red', color: 'var(--color-danger)', labelKey: 'qualityPoor' },
  unknown: { variant: 'muted', color: 'var(--color-neutral)', labelKey: 'qualityUnknown' },
};

export function getQualityMeta(quality: string): QualityMeta {
  if (quality === 'good' || quality === 'moderate' || quality === 'poor') {
    return QUALITY_META[quality];
  }
  return QUALITY_META.unknown;
}

/**
 * Stacja jest aktywna, gdy raportuje przynajmniej jeden wskaźnik (PM2.5 lub PM10).
 * Ta sama definicja decyduje o liczniku i o liście prezentowanej użytkownikowi.
 */
export function hasAirMeasurement(sensor: AirSensor): boolean {
  return sensor.pm25 !== null || sensor.pm10 !== null;
}

export function getActiveSensors(sensors: AirSensor[] | null | undefined): AirSensor[] {
  return (sensors ?? []).filter(hasAirMeasurement);
}

export function averagePm(
  sensors: AirSensor[],
  key: 'pm25' | 'pm10',
): number | null {
  const values = sensors
    .map((s) => s[key])
    .filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** Spójne progi jak w dotychczasowej interpretacji średniej PM2.5 (25 / 50 µg/m³). */
export function qualityFromPm25(value: number | null): AirQuality {
  if (value === null) return 'unknown';
  if (value < 25) return 'good';
  if (value < 50) return 'moderate';
  return 'poor';
}

export function isMockAirSensor(sensor: AirSensor): boolean {
  return /\(mock\)/i.test(sensor.name);
}

export function isMockAirData(sensors: AirSensor[] | null | undefined): boolean {
  return (sensors ?? []).some(isMockAirSensor);
}

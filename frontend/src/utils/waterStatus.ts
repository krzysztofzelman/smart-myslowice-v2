/**
 * Współdzielone stałe i funkcje dla statusu stacji hydrologicznych.
 * Używane w WaterPage i WaterMap.
 */

export type WaterRiskStatus = 'safe' | 'warning' | 'danger' | 'unknown';

export const WATER_STATUS: Record<
  string,
  { variant: 'green' | 'amber' | 'red' | 'muted'; color: string }
> = {
  safe: {
    variant: 'green',
    color: 'var(--color-success)',
  },
  warning: {
    variant: 'amber',
    color: 'var(--color-warning)',
  },
  danger: {
    variant: 'red',
    color: 'var(--color-danger)',
  },
  unknown: {
    variant: 'muted',
    color: 'var(--color-neutral)',
  },
};

export function getWaterStatus(
  level: number | null,
  warning: number | null,
  alarm: number | null,
): WaterRiskStatus {
  if (level === null) return 'unknown';
  if (alarm !== null && level >= alarm) return 'danger';
  if (warning !== null && level >= warning) return 'warning';
  return 'safe';
}

export function getRiskColor(
  level: number | null,
  warning: number | null,
  alarm: number | null,
): string {
  const status = getWaterStatus(level, warning, alarm);
  return WATER_STATUS[status].color;
}

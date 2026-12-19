import type { Lang } from '../i18n/translations';

function toDate(value: Date | string | number): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const normalized = value.includes(' ') && !value.includes('T') ? value.replace(' ', 'T') : value;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const LOCALE: Record<Lang, string> = { pl: 'pl-PL', en: 'en-GB' };

export function formatTime(date: Date, lang: Lang, withSeconds = false): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(date);
}

export function formatDateLong(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateNumeric(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

export function formatDateTimeShort(value: string | number | null | undefined, lang: Lang): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = toDate(value);
  if (!date) return null;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatTimeFromValue(value: string | number | null | undefined, lang: Lang): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = toDate(value);
  if (!date) return null;
  return formatTime(date, lang);
}

export function formatDistance(km: number, lang: Lang): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  const formatted = new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 }).format(km);
  return `${formatted} km`;
}

export function formatNumber(value: number, lang: Lang, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits }).format(value);
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

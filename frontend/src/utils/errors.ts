import type { Translations } from '../i18n/translations';

export function formatResourceError(error: string | null, t: Translations): string | null {
  if (!error) return null;
  if (error === 'timeout') return t.errors.timeout;
  if (error === 'server') return t.errors.server;
  if (error === 'network') return t.errors.network;
  if (error.startsWith('http:')) {
    return `${t.errors.http} ${error.slice(5)}`;
  }
  return error;
}

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { AedLocation, AirSensor, EcoPoint, ToiletLocation, WaterLevel, WeatherData } from '../types/api';

export interface ResourceSnapshot<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  updatedAt: number | null;
}

export interface ResourceResult<T> extends ResourceSnapshot<T> {
  refresh: () => void;
}

interface Entry {
  snapshot: ResourceSnapshot<unknown>;
  listeners: Set<() => void>;
  promise: Promise<void> | null;
  expiresAt: number;
}

const store = new Map<string, Entry>();
const TIMEOUT_MS = 15000;

export const RESOURCE_TTL = {
  weather: 10 * 60 * 1000,
  air: 30 * 60 * 1000,
  water: 5 * 60 * 1000,
  staticData: 60 * 60 * 1000,
} as const;

function getEntry(url: string): Entry {
  let entry = store.get(url);
  if (!entry) {
    entry = {
      snapshot: { data: null, loading: true, error: null, updatedAt: null },
      listeners: new Set(),
      promise: null,
      expiresAt: 0,
    };
    store.set(url, entry);
  }
  return entry;
}

function notify(entry: Entry) {
  entry.listeners.forEach((listener) => listener());
}

function setSnapshot(entry: Entry, next: ResourceSnapshot<unknown>) {
  entry.snapshot = next;
  notify(entry);
}

function fetchShared<T>(url: string, ttlMs: number): Promise<void> {
  const entry = getEntry(url);
  const now = Date.now();

  if (entry.snapshot.data !== null && now < entry.expiresAt) {
    return Promise.resolve();
  }
  if (entry.promise) return entry.promise;

  setSnapshot(entry, {
    ...entry.snapshot,
    loading: entry.snapshot.data === null,
    error: null,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  entry.promise = fetch(url, { signal: controller.signal })
    .then((response) => {
      if (!response.ok) {
        const code = response.status >= 500 ? 'server' : `http:${response.status}`;
        throw Object.assign(new Error(code), { code });
      }
      return response.json() as Promise<T>;
    })
    .then((data) => {
      entry.expiresAt = Date.now() + ttlMs;
      setSnapshot(entry, {
        data,
        loading: false,
        error: null,
        updatedAt: Date.now(),
      });
    })
    .catch((err: Error & { code?: string }) => {
      const code = err.name === 'AbortError' ? 'timeout' : (err.code ?? 'network');
      setSnapshot(entry, {
        ...entry.snapshot,
        loading: false,
        error: code,
      });
    })
    .finally(() => {
      clearTimeout(timer);
      entry.promise = null;
    });

  return entry.promise;
}

function subscribe(url: string, listener: () => void): () => void {
  const entry = getEntry(url);
  entry.listeners.add(listener);
  return () => entry.listeners.delete(listener);
}

function getSnapshot<T>(url: string): ResourceSnapshot<T> {
  return getEntry(url).snapshot as ResourceSnapshot<T>;
}

export function useResource<T>(url: string, ttlMs: number): ResourceResult<T> {
  const subscribeCb = useCallback((listener: () => void) => subscribe(url, listener), [url]);
  const snapshotCb = useCallback(() => getSnapshot<T>(url), [url]);
  const snapshot = useSyncExternalStore(subscribeCb, snapshotCb, snapshotCb);

  useEffect(() => {
    void fetchShared<T>(url, ttlMs);
  }, [url, ttlMs]);

  const refresh = useCallback(() => {
    const entry = getEntry(url);
    entry.expiresAt = 0;
    void fetchShared<T>(url, ttlMs);
  }, [url, ttlMs]);

  return { ...snapshot, refresh };
}

export function useWeather(): ResourceResult<WeatherData> {
  return useResource<WeatherData>('/api/weather', RESOURCE_TTL.weather);
}

export function useAir(): ResourceResult<AirSensor[]> {
  return useResource<AirSensor[]>('/api/air', RESOURCE_TTL.air);
}

export function useWater(): ResourceResult<WaterLevel[]> {
  return useResource<WaterLevel[]>('/api/water-level', RESOURCE_TTL.water);
}

export function useAed(): ResourceResult<AedLocation[]> {
  return useResource<AedLocation[]>('/api/aed', RESOURCE_TTL.staticData);
}

export function useToilets(): ResourceResult<ToiletLocation[]> {
  return useResource<ToiletLocation[]>('/api/toilets', RESOURCE_TTL.staticData);
}

export function useEco(): ResourceResult<EcoPoint[]> {
  return useResource<EcoPoint[]>('/api/eco', RESOURCE_TTL.staticData);
}

/** Czyści cache — używane w testach. */
export function resetResourceCache(): void {
  store.clear();
}

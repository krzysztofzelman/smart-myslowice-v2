import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  type ChartOptions,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { X } from 'lucide-react';
import type { AirHistoryPoint } from '../types/api';
import { useLanguage } from '../i18n/LanguageContext';
import { useThemeContext } from '../ThemeContext';
import Notice from './Notice';
import styles from './AirHistoryModal.module.css';

interface AirHistoryModalProps {
  station: { id: string; name: string };
  onClose: () => void;
  isDemo?: boolean;
}

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

function formatHour(isoStr: string, lang: 'pl' | 'en'): string {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

const CHART_PALETTE = {
  light: {
    ticks: '#5a6a7e',
    grid: 'rgba(12, 30, 55, 0.08)',
    tooltipBg: '#ffffff',
    tooltipTitle: '#0c1a2c',
    tooltipBody: '#3c4c61',
    tooltipBorder: 'rgba(12, 30, 55, 0.14)',
    pm25: '#0f766e',
    pm10: '#2563eb',
  },
  dark: {
    ticks: '#8b9bb0',
    grid: 'rgba(148, 163, 184, 0.12)',
    tooltipBg: '#0f1826',
    tooltipTitle: '#e9eff7',
    tooltipBody: '#b5c2d4',
    tooltipBorder: 'rgba(148, 163, 184, 0.22)',
    pm25: '#2dd4bf',
    pm10: '#60a5fa',
  },
  dusk: {
    ticks: '#b4a6c8',
    grid: 'rgba(255, 255, 255, 0.1)',
    tooltipBg: '#261f36',
    tooltipTitle: '#f5effb',
    tooltipBody: '#d6c9e5',
    tooltipBorder: 'rgba(255, 255, 255, 0.16)',
    pm25: '#5eead4',
    pm10: '#93c5fd',
  },
} as const;

export default function AirHistoryModal({ station, onClose, isDemo = false }: AirHistoryModalProps) {
  const { t, lang } = useLanguage();
  const { theme } = useThemeContext();
  const [history, setHistory] = useState<AirHistoryPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const installationId = station.id.replace('airly-', '');

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/air-history?installationId=${encodeURIComponent(installationId)}`, {
      signal: ctrl.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<AirHistoryPoint[]>;
      })
      .then((data) => {
        const points = data
          .filter((p) => p.pm25 !== null || p.pm10 !== null)
          .map((p) => ({ ...p, label: formatHour(p.time, lang) }));
        setHistory(points);
      })
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => ctrl.abort();
  }, [installationId, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const palette = CHART_PALETTE[theme];

  const chartData = useMemo(() => {
    if (!history || history.length === 0) return null;
    return {
      labels: history.map((p) => (p as AirHistoryPoint & { label: string }).label),
      datasets: [
        {
          label: 'PM2.5',
          data: history.map((p) => p.pm25),
          borderColor: palette.pm25,
          backgroundColor: 'transparent',
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: palette.pm25,
          tension: 0.35,
          spanGaps: true,
        },
        {
          label: 'PM10',
          data: history.map((p) => p.pm10),
          borderColor: palette.pm10,
          backgroundColor: 'transparent',
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: palette.pm10,
          tension: 0.35,
          spanGaps: true,
        },
      ],
    };
  }, [history, palette]);

  const options: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            usePointStyle: true,
            padding: 16,
            color: palette.ticks,
            font: { size: 12, family: 'Inter, system-ui, sans-serif' },
          },
        },
        tooltip: {
          backgroundColor: palette.tooltipBg,
          titleColor: palette.tooltipTitle,
          bodyColor: palette.tooltipBody,
          borderColor: palette.tooltipBorder,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          titleFont: { size: 12, family: 'Inter, system-ui, sans-serif' },
          bodyFont: { size: 12, family: 'Inter, system-ui, sans-serif' },
          callbacks: {
            label: (ctx) => {
              const value = ctx.parsed.y;
              return `${ctx.dataset.label ?? ''}: ${value === null ? t.airPage.missing : `${value} ${t.airPage.unit}`}`;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: {
            font: { size: 10, family: 'Inter, system-ui, sans-serif' },
            color: palette.ticks,
            maxTicksLimit: 8,
            maxRotation: 0,
          },
          grid: { display: false },
          border: { display: false },
        },
        y: {
          beginAtZero: true,
          ticks: {
            font: { size: 10, family: 'Inter, system-ui, sans-serif' },
            color: palette.ticks,
            callback: (value) => `${value} µg`,
          },
          grid: { color: palette.grid },
          border: { display: false },
        },
      },
    }),
    [palette, t.airPage.missing, t.airPage.unit],
  );

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="air-history-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <h3 id="air-history-title" className={styles.title}>
              {station.name}
            </h3>
            <p className={styles.sub}>{t.airHistoryModal.title}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label={t.airHistoryModal.close}
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {isDemo && (
          <Notice variant="demo" className={styles.demoNotice}>
            {t.airHistoryModal.mockNotice}
          </Notice>
        )}

        <div className={styles.chartWrap}>
          {!history && !error && (
            <div className={styles.loading} role="status">
              <div className="skeleton" style={{ width: '100%', height: 220 }} />
              <p className={styles.info}>{t.airHistoryModal.loading}</p>
            </div>
          )}

          {error && (
            <Notice variant="danger">
              {t.airHistoryModal.error} {error}
            </Notice>
          )}

          {history && history.length === 0 && (
            <Notice variant="neutral">{t.airHistoryModal.noData}</Notice>
          )}

          {history && history.length > 0 && chartData && (
            <div className={styles.chartBox}>
              <Line key={theme} data={chartData} options={options} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

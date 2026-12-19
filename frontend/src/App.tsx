import { useEffect, useCallback, lazy, Suspense, useState, useMemo } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AssistantContext } from './AssistantContext';
import Header from './components/Header';
import { MobileNav } from './components/Nav';
import ErrorBoundary from './components/ErrorBoundary';
import AIAssistant from './components/AIAssistant';
import BrandMark from './components/BrandMark';
import { useTheme } from './hooks/useTheme';
import type { ThemeMode } from './hooks/useTheme';
import { ThemeContext } from './ThemeContext';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import styles from './App.module.css';

const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const AirPage = lazy(() => import('./pages/AirPage'));
const AedPage = lazy(() => import('./pages/AedPage'));
const WeatherPage = lazy(() => import('./pages/WeatherPage'));
const ToiletsPage = lazy(() => import('./pages/ToiletsPage'));
const EcoPage = lazy(() => import('./pages/EcoPage'));
const WaterPage = lazy(() => import('./pages/WaterPage'));

const THEME_MODES: ThemeMode[] = ['auto', 'light', 'dusk', 'dark'];
const THEME_STORAGE_KEY = 'smart-myslowice-theme';

function getInitialMode(): ThemeMode {
  if (typeof window === 'undefined') return 'auto';
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'auto' || stored === 'light' || stored === 'dusk' || stored === 'dark') {
    return stored;
  }
  return 'auto';
}

function PageFallback({ label }: { label: string }) {
  return (
    <div className={styles.fallback} role="status">
      <div className={styles.fallbackSpinner} />
      <p className={styles.fallbackText}>{label}</p>
    </div>
  );
}

function InnerApp() {
  const autoTheme = useTheme();
  const [mode, setModeState] = useState<ThemeMode>(getInitialMode);
  const theme = mode === 'auto' ? autoTheme : mode;
  const location = useLocation();
  const { t } = useLanguage();
  const [assistantOpen, setAssistantOpen] = useState(false);

  const assistantValue = useMemo(
    () => ({
      open: assistantOpen,
      setOpen: setAssistantOpen,
      toggle: () => setAssistantOpen((v) => !v),
    }),
    [assistantOpen],
  );

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const cycleTheme = useCallback(() => {
    setModeState((prev) => {
      const next = THEME_MODES[(THEME_MODES.indexOf(prev) + 1) % THEME_MODES.length];
      localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f2f5f9' : theme === 'dusk' ? '#1a1526' : '#070d16');
    }
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <ThemeContext.Provider value={{ theme, mode, setMode, cycleTheme }}>
      <AssistantContext.Provider value={assistantValue}>
      <div className={styles.app}>
        <a href="#main" className={styles.skipLink}>
          {t.app.skipToContent}
        </a>
        <Header />
        <main id="main" className={styles.main} tabIndex={-1}>
          <ErrorBoundary>
            <Suspense fallback={<PageFallback label={t.common.loading} />}>
              <div key={location.pathname} className={styles.pageEnter}>
                <Routes>
                  <Route path="/" element={<OverviewPage />} />
                  <Route path="/air" element={<AirPage />} />
                  <Route path="/aed" element={<AedPage />} />
                  <Route path="/weather" element={<WeatherPage />} />
                  <Route path="/toilets" element={<ToiletsPage />} />
                  <Route path="/eco" element={<EcoPage />} />
                  <Route path="/water" element={<WaterPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <BrandMark size={24} />
              <span>
                <strong>Smart Mysłowice</strong> — {t.app.footer}
              </span>
            </div>
            <p className={styles.footerNote}>
              {t.app.footerNote} · {new Date().getFullYear()}
            </p>
          </div>
        </footer>
        <MobileNav />
        <AIAssistant />
      </div>
      </AssistantContext.Provider>
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <InnerApp />
    </LanguageProvider>
  );
}

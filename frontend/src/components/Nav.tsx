import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';
import { NAV_TABS } from '../navigation';
import styles from './Nav.module.css';

export function DesktopNav() {
  const { t } = useLanguage();
  return (
    <nav className={styles.desktopNav} aria-label={t.nav.ariaLabel}>
      {NAV_TABS.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.id}
            to={tab.path}
            end={tab.path === '/'}
            className={({ isActive }) => `${styles.desktopTab} ${isActive ? styles.active : ''}`}
          >
            <Icon size={16} strokeWidth={2} aria-hidden="true" />
            <span>{t.app[tab.labelKey]}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  const { t } = useLanguage();
  const location = useLocation();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const target = active.offsetLeft - container.clientWidth / 2 + active.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [location.pathname]);

  return (
    <nav className={styles.mobileNav} aria-label={t.nav.mobileLabel}>
      <div className={styles.mobileInner} ref={scrollRef}>
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const label = t.app[tab.shortLabelKey ?? tab.labelKey];
          return (
            <NavLink
              key={tab.id}
              to={tab.path}
              end={tab.path === '/'}
              className={({ isActive }) => `${styles.mobileTab} ${isActive ? styles.active : ''}`}
              aria-label={t.app[tab.labelKey]}
            >
              <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
              <span className={styles.mobileLabel}>{label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

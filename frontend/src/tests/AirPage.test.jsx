import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../i18n/LanguageContext';
import { resetResourceCache } from '../data/resources';
import AirPage from '../pages/AirPage';

const renderAirPage = () =>
  render(
    <LanguageProvider defaultLang="pl">
      <MemoryRouter>
        <AirPage />
      </MemoryRouter>
    </LanguageProvider>,
  );

beforeEach(() => {
  resetResourceCache();
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve([]),
    }),
  );
});

describe('AirPage', () => {
  it('should render the component title', () => {
    renderAirPage();
    expect(screen.getByText(/Jakość Powietrza/)).toBeInTheDocument();
  });

  it('counts active stations using the same rule as the rendered list (PM2.5 or PM10)', async () => {
    const sensors = [
      {
        id: '1',
        name: 'Stacja PM10 tylko',
        address: 'ul. Testowa 1',
        city: 'Mysłowice',
        pm25: null,
        pm10: 24,
        quality: 'unknown',
        updatedAt: '2026-12-19 21:20:27',
        source: 'gios',
      },
      {
        id: '2',
        name: 'Stacja PM2.5 tylko',
        address: 'ul. Testowa 2',
        city: 'Mysłowice',
        pm25: 12,
        pm10: null,
        quality: 'good',
        updatedAt: '2026-12-19 21:20:27',
        source: 'gios',
      },
      {
        id: '3',
        name: 'Stacja bez pomiarów',
        address: 'ul. Testowa 3',
        city: 'Mysłowice',
        pm25: null,
        pm10: null,
        quality: 'unknown',
        updatedAt: null,
        source: 'gios',
      },
    ];
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(sensors),
      }),
    );

    renderAirPage();

    await waitFor(() => {
      expect(screen.getByTestId('active-stations-count')).toHaveTextContent('2');
    });
    expect(screen.getByText('Stacja PM10 tylko')).toBeInTheDocument();
    expect(screen.getByText('Stacja PM2.5 tylko')).toBeInTheDocument();
    expect(screen.queryByText('Stacja bez pomiarów')).not.toBeInTheDocument();
    expect(screen.getByText(/2 stacji z pomiarami/)).toBeInTheDocument();
  });
});

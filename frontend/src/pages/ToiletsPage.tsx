import { useMemo, useState } from 'react';
import { Clock, MapPin, Navigation, Toilet } from 'lucide-react';
import type { ToiletLocation } from '../types/api';
import { useToilets } from '../data/resources';
import { useLanguage } from '../i18n/LanguageContext';
import { formatResourceError } from '../utils/errors';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import Badge from '../components/Badge';
import Button from '../components/Button';
import SearchInput from '../components/SearchInput';
import SegmentedControl, { type SegmentedOption } from '../components/SegmentedControl';
import directory from './Directory.module.css';

type ToiletFilter = 'all' | '247' | 'free' | 'paid';

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function mapUrl(toilet: ToiletLocation): string {
  const query = toilet.address || `${toilet.name}, Mysłowice`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default function ToiletsPage() {
  const { data: toilets, loading, error, refresh } = useToilets();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ToiletFilter>('all');

  const counts = useMemo(() => {
    const list = toilets ?? [];
    return {
      all: list.length,
      '247': list.filter((item) => item.access.includes('24/7')).length,
      free: list.filter((item) => item.paid === false).length,
      paid: list.filter((item) => item.paid === true).length,
    };
  }, [toilets]);

  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    return (toilets ?? []).filter((toilet) => {
      if (filter === '247' && !toilet.access.includes('24/7')) return false;
      if (filter === 'free' && toilet.paid !== false) return false;
      if (filter === 'paid' && toilet.paid !== true) return false;
      if (!term) return true;
      return normalize(`${toilet.name} ${toilet.address} ${toilet.access}`).includes(term);
    });
  }, [toilets, query, filter]);

  const filterOptions: SegmentedOption<ToiletFilter>[] = [
    { value: 'all', label: t.common.all, count: counts.all },
    { value: '247', label: t.toiletsPage.filter247, count: counts['247'] },
    { value: 'free', label: t.toiletsPage.filterFree, count: counts.free },
    { value: 'paid', label: t.toiletsPage.filterPaid, count: counts.paid },
  ];

  return (
    <div className={directory.page}>
      <PageHeader
        title={t.toiletsPage.title}
        subtitle={t.toiletsPage.subtitle}
        icon={Toilet}
      />

      <div className={directory.toolbar}>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t.toiletsPage.searchPlaceholder}
          ariaLabel={t.toiletsPage.searchPlaceholder}
        />
        <SegmentedControl
          ariaLabel={t.toiletsPage.title}
          value={filter}
          onChange={setFilter}
          options={filterOptions}
        />
      </div>

      {error && !toilets && (
        <Notice
          variant="danger"
          title={t.toiletsPage.error}
          action={
            <Button size="sm" variant="secondary" onClick={refresh}>
              {t.common.retry}
            </Button>
          }
        >
          {formatResourceError(error, t)}
        </Notice>
      )}

      {loading && !toilets && (
        <div className={directory.grid}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="skeleton" style={{ height: '10.5rem' }} />
          ))}
        </div>
      )}

      {toilets && filtered.length === 0 && (
        <Notice variant="neutral" title={t.common.noResults}>
          {t.toiletsPage.noResults}
        </Notice>
      )}

      {toilets && (
        <div className={directory.grid}>
          {filtered.map((toilet) => {
            const is247 = toilet.access.includes('24/7');
            return (
              <article key={toilet.id} className={directory.card}>
                <div className={`${directory.cardHead} ${directory.cardHeadStack}`}>
                  <div className={directory.titleGroup}>
                    <span className={`${directory.iconTile} ${is247 ? directory.iconSuccess : ''}`} aria-hidden="true">
                      <Toilet size={19} strokeWidth={1.9} />
                    </span>
                    <div>
                      <h2 className={directory.cardTitle}>{toilet.name}</h2>
                      <p className={directory.cardSub}>{t.toiletsPage.title}</p>
                    </div>
                  </div>
                  <div className={directory.badges}>
                    {is247 && <Badge variant="green">{t.toiletsPage.filter247}</Badge>}
                    <Badge variant={toilet.paid === null ? 'muted' : toilet.paid ? 'amber' : 'green'}>
                      {toilet.paid === null
                        ? t.toiletsPage.unknownFee
                        : toilet.paid
                          ? t.toiletsPage.paid
                          : t.toiletsPage.free}
                    </Badge>
                  </div>
                </div>

                <div className={directory.metaList}>
                  <p className={directory.metaRow}>
                    <MapPin size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{toilet.address}</span>
                  </p>
                  <p className={directory.metaRow}>
                    <Clock size={14} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {t.toiletsPage.access}: {toilet.access}
                    </span>
                  </p>
                </div>

                <div className={`${directory.cardFooter} ${directory.cardFooterEnd}`}>
                  <Button
                    href={mapUrl(toilet)}
                    target="_blank"
                    rel="noreferrer"
                    variant="secondary"
                    size="sm"
                    icon={Navigation}
                  >
                    {t.common.openInMaps}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className={directory.sourceNote}>{t.toiletsPage.tip}</p>
    </div>
  );
}

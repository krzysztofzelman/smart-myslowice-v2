import { CloudSun, HeartPulse, LayoutDashboard, Recycle, Toilet, Waves, Wind, type LucideIcon } from 'lucide-react';

export type AppTabId = 'overview' | 'air' | 'weather' | 'aed' | 'water' | 'eco' | 'toilets';

type AppLabelKey =
  | 'tabOverview'
  | 'tabAir'
  | 'tabAirShort'
  | 'tabWeather'
  | 'tabAed'
  | 'tabWater'
  | 'tabEco'
  | 'tabToilets';

export interface NavTab {
  id: AppTabId;
  path: string;
  labelKey: AppLabelKey;
  shortLabelKey?: AppLabelKey;
  icon: LucideIcon;
}

export const NAV_TABS: NavTab[] = [
  { id: 'overview', path: '/', labelKey: 'tabOverview', icon: LayoutDashboard },
  { id: 'air', path: '/air', labelKey: 'tabAir', shortLabelKey: 'tabAirShort', icon: Wind },
  { id: 'weather', path: '/weather', labelKey: 'tabWeather', icon: CloudSun },
  { id: 'aed', path: '/aed', labelKey: 'tabAed', icon: HeartPulse },
  { id: 'water', path: '/water', labelKey: 'tabWater', icon: Waves },
  { id: 'eco', path: '/eco', labelKey: 'tabEco', icon: Recycle },
  { id: 'toilets', path: '/toilets', labelKey: 'tabToilets', icon: Toilet },
];

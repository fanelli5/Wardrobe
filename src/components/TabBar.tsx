import { TodayIcon, ClosetIcon, HistoryIcon, SettingsIcon } from './Icons';

export type Tab = 'today' | 'closet' | 'history' | 'settings';

const TABS: { id: Tab; label: string; Icon: () => React.JSX.Element }[] = [
  { id: 'today', label: 'Today', Icon: TodayIcon },
  { id: 'closet', label: 'Closet', Icon: ClosetIcon },
  { id: 'history', label: 'History', Icon: HistoryIcon },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon },
];

export function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" role="tablist" aria-label="Sections">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          role="tab"
          aria-selected={active === id}
          aria-label={label}
          className={'tab' + (active === id ? ' on' : '')}
          onClick={() => onChange(id)}
        >
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

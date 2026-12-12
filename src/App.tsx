import { useState } from 'react';
import { TabBar, type Tab } from './components/TabBar';

const TITLES: Record<Tab, string> = { today: 'Today', closet: 'Closet', history: 'History', settings: 'Settings' };

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  return (
    <div className="app">
      <main className="screen" key={tab}>
        <header className="nav"><h1 className="lt">{TITLES[tab]}</h1></header>
      </main>
      <TabBar active={tab} onChange={setTab} />
    </div>
  );
}

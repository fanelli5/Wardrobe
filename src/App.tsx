import { useEffect, useMemo, useState } from 'react';
import { TabBar, type Tab } from './components/TabBar';
import { AddItemContext } from './app/AddItemContext';
import { AddItemSheet } from './screens/AddItemSheet';
import Closet from './screens/Closet';
import Today from './screens/Today';
import History from './screens/History';
import { ensureSeeded } from './db/db';
import { processPending } from './images/bg';

const TITLES: Record<Tab, string> = { today: 'Today', closet: 'Closet', history: 'History', settings: 'Settings' };

function Placeholder({ title }: { title: string }) {
  return <header className="nav"><h1 className="lt">{title}</h1></header>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [add, setAdd] = useState<{ open: boolean; slot?: string }>({ open: false });
  const api = useMemo(() => ({ open: (slot?: string) => setAdd({ open: true, slot }) }), []);

  useEffect(() => {
    ensureSeeded().then(() => { if (typeof Worker !== 'undefined') processPending(); });
  }, []);

  return (
    <AddItemContext.Provider value={api}>
      <div className="app">
        <main className="screen" key={tab}>
          {tab === 'today' ? <Today /> : tab === 'closet' ? <Closet /> : tab === 'history' ? <History /> : <Placeholder title={TITLES[tab]} />}
        </main>
        <TabBar active={tab} onChange={setTab} />
      </div>
      <AddItemSheet open={add.open} initialSlot={add.slot} onClose={() => setAdd({ open: false })} />
    </AddItemContext.Provider>
  );
}

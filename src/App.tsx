import { useEffect, useMemo, useState } from 'react';
import { TabBar, type Tab } from './components/TabBar';
import { AddItemContext } from './app/AddItemContext';
import { AddItemSheet } from './screens/AddItemSheet';
import Closet from './screens/Closet';
import Today from './screens/Today';
import History from './screens/History';
import Settings from './screens/Settings';
import { isStandalone } from './components/InstallHint';
import { getSettings, patchSettings } from './db/db';
import { ensureSeeded } from './db/db';
import { processPending } from './images/bg';


export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [add, setAdd] = useState<{ open: boolean; slot?: string }>({ open: false });
  const api = useMemo(() => ({ open: (slot?: string) => setAdd({ open: true, slot }) }), []);

  useEffect(() => {
    ensureSeeded().then(async () => {
      if (typeof Worker !== 'undefined') {
        // Give the first screen a moment before heavy work, and resume when the connection returns.
        setTimeout(() => processPending(), 3000);
        window.addEventListener('online', () => processPending());
      }
      // Ask iOS to keep our data; only granted reliably for Home Screen apps.
      if (isStandalone() && navigator.storage?.persist && !(await getSettings()).persisted) {
        const ok = await navigator.storage.persist().catch(() => false);
        await patchSettings({ persisted: ok });
      }
    }).catch(() => { /* database closed or unavailable; screens show their own empty states */ });
  }, []);

  return (
    <AddItemContext.Provider value={api}>
      <div className="app">
        <main className="screen" key={tab}>
          {tab === 'today' ? <Today /> : tab === 'closet' ? <Closet /> : tab === 'history' ? <History /> : <Settings />}
        </main>
        <TabBar active={tab} onChange={setTab} />
      </div>
      <AddItemSheet open={add.open} initialSlot={add.slot} onClose={() => setAdd({ open: false })} />
    </AddItemContext.Provider>
  );
}

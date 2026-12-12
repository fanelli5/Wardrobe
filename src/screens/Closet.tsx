import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useItems, useLogs, useSlots, wearCounts } from '../hooks/useData';
import { useAddItem } from '../app/AddItemContext';
import { ItemTile } from '../components/ItemImage';
import { ItemSheet } from './ItemSheet';
import { plural, wornLabel } from '../domain/text';
import type { Item } from '../domain/types';

export default function Closet() {
  const slots = useSlots();
  const items = useItems();
  const logs = useLogs();
  const add = useAddItem();
  const [filter, setFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState<Item | null>(null);
  const worn = useMemo(() => wearCounts(logs), [logs]);

  if (!slots || !items) return <Header count={0} onAdd={() => add.open()} />;

  const visible = items.filter((i) => i.archived === showArchived);
  const active = items.filter((i) => !i.archived);
  const groups = slots
    .map((s) => ({ slot: s, items: visible.filter((i) => i.slotId === s.id) }))
    .filter((g) => g.items.length && (filter === 'all' || filter === g.slot.id));

  return (
    <>
      <Header count={active.length} onAdd={() => add.open(filter === 'all' ? undefined : filter)} />
      {active.length === 0 && !showArchived ? (
        <div className="emptystate">
          <h2>Your closet is empty</h2>
          <p>Add your clothes one photo at a time. Lay each piece flat or hang it up for the cleanest cutout.</p>
          <button className="btn btn-primary" onClick={() => add.open()}>Add your first item</button>
        </div>
      ) : (
        <>
          <div className="pills" role="toolbar" aria-label="Filter">
            <button className={'pill' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All</button>
            {slots.filter((s) => visible.some((i) => i.slotId === s.id)).map((s) => (
              <button key={s.id} className={'pill' + (filter === s.id ? ' on' : '')} onClick={() => setFilter(s.id)}>{plural(s.name)}</button>
            ))}
          </div>
          {groups.map(({ slot, items: its }) => (
            <section className="group" key={slot.id} aria-label={plural(slot.name)}>
              <div className="gh"><h2>{plural(slot.name)}</h2><span>{its.length}</span></div>
              <div className="grid">
                {its.map((i) => (
                  <button className="cell" key={i.id} onClick={() => setOpen(i)}>
                    <ItemTile item={i} />
                    <p>{i.name || slot.name}</p>
                    <small>{i.cutoutStatus === 'pending' ? 'Removing background' : wornLabel(worn.get(i.id) ?? 0)}</small>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {items.some((i) => i.archived) && (
            <div style={{ padding: '24px 20px 0' }}>
              <button className="link" onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? 'Back to closet' : `Show archived (${items.length - active.length})`}
              </button>
            </div>
          )}
        </>
      )}
      <ItemSheet item={open} onClose={() => setOpen(null)} />
    </>
  );
}

function Header({ count, onAdd }: { count: number; onAdd: () => void }) {
  return (
    <header className="nav">
      <div>
        <h1 className="lt">Closet</h1>
        <div className="meta">{count === 1 ? '1 item' : `${count} items`}</div>
      </div>
      <button className="navbtn" aria-label="Add item" onClick={onAdd}><Plus size={26} strokeWidth={2} /></button>
    </header>
  );
}

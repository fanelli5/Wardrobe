import { useMemo, useState } from 'react';
import { useItems, useLogs, useSlots } from '../hooks/useData';
import { ItemThumb, ItemTile } from '../components/ItemImage';
import { Sheet } from '../components/Sheet';
import { stats } from '../domain/stats';
import { db, localDate } from '../db/db';
import { saveLog } from '../db/logs';
import { describe } from '../domain/weather';
import type { Item, OutfitLog } from '../domain/types';

const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, opts);
};

export default function History() {
  const logs = useLogs();
  const items = useItems();
  const slots = useSlots(true);
  const [open, setOpen] = useState<OutfitLog | null>(null);
  const [msg, setMsg] = useState('');
  const today = localDate();
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const st = useMemo(() => (items && logs ? stats(items, logs, today) : null), [items, logs, today]);

  const slotName = (id: string) => slots?.find((s) => s.id === id)?.name ?? 'Item';
  const label = (i: Item) => i.name || slotName(i.slotId);
  const ordered = (l: OutfitLog): Item[] =>
    (slots ?? []).map((s) => l.picks[s.id]).filter((id): id is string => !!id).map((id) => byId.get(id)).filter((i): i is Item => !!i);

  async function wearAgain(l: OutfitLog) {
    if ((await db.logs.get(today)) && !confirm('Replace the outfit you logged for today?')) return;
    await saveLog({ date: today, picks: l.picks, source: 'manual' });
    setOpen(null);
    setMsg('Logged for today');
    setTimeout(() => setMsg(''), 1800);
  }

  const count = logs?.length ?? 0;
  return (
    <>
      <header className="nav"><div><h1 className="lt">History</h1><div className="meta">{count === 1 ? '1 outfit logged' : `${count} outfits logged`}</div></div></header>
      {count === 0 ? (
        <div className="emptystate"><h2>No outfits yet</h2><p>When you tap Wear this outfit on Today, it shows up here. Wardrobe learns your taste from what you log.</p></div>
      ) : (
        <>
          {st && st.mostWorn.length > 0 && <Strip title="Most worn" items={st.mostWorn.map((m) => m.item)} label={label} sub={(i) => `Worn ${st.mostWorn.find((m) => m.item.id === i.id)!.count}×`} />}
          {st && st.idle.length > 0 && <Strip title="Not worn in 2 months" items={st.idle} label={label} />}
          {st && st.never.length > 0 && <Strip title="Never worn" items={st.never} label={label} />}
          <section className="group" aria-label="Outfits"><div className="gh"><h2>Outfits</h2></div></section>
          <div>
            {(logs ?? []).map((l) => (
              <button className="log" key={l.date} onClick={() => setOpen(l)}>
                <h3>{l.date === today ? 'Today' : fmt(l.date, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>
                <div className="thumbs">{ordered(l).map((i) => <span key={i.id}><ItemThumb item={i} /></span>)}</div>
              </button>
            ))}
          </div>
        </>
      )}
      <Sheet open={!!open} title={open ? fmt(open.date, { weekday: 'long', month: 'long', day: 'numeric' }) : ''} onClose={() => setOpen(null)}
        right={<button className="link" style={{ fontWeight: 600 }} onClick={() => setOpen(null)}>Done</button>}>
        {open && (
          <>
            {open.weather && <p className="note">{open.weather.high}° and {describe(open.weather.code)}, low of {open.weather.low}°</p>}
            <div className="grid" style={{ marginBottom: 20 }}>
              {(slots ?? []).filter((s) => open.picks[s.id] && byId.get(open.picks[s.id]!)).map((s) => {
                const i = byId.get(open.picks[s.id]!)!;
                return <div className="cell" key={s.id}><ItemTile item={i} /><p>{i.name || s.name}</p><small>{s.name}</small></div>;
              })}
            </div>
            {open.date !== today && <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => wearAgain(open)}>Wear again today</button>}
          </>
        )}
      </Sheet>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}

function Strip({ title, items, sub, label }: { title: string; items: Item[]; sub?: (i: Item) => string; label: (i: Item) => string }) {
  return (
    <section aria-label={title}>
      <div className="group" style={{ paddingBottom: 0 }}><div className="gh"><h2>{title}</h2><span>{items.length}</span></div></div>
      <div className="stat">
        {items.slice(0, 12).map((i) => (
          <div className="cell" key={i.id}><ItemTile item={i} /><p>{label(i)}</p>{sub && <small>{sub(i)}</small>}</div>
        ))}
      </div>
    </section>
  );
}

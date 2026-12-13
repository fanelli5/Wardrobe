import { useEffect, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { SlotChips, DetailFields, type Fields } from '../components/ItemFields';
import { useSlots } from '../hooks/useData';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { makeThumb } from '../images/process';
import { processPending } from '../images/bg';
import type { Item } from '../domain/types';

const toFields = (i: Item): Fields => ({ slotId: i.slotId, alsoSlotIds: i.alsoSlotIds, name: i.name ?? '', color: i.color ?? '', seasons: i.seasons, notes: i.notes ?? '', occasions: i.occasions ?? [] });

export function ItemSheet({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const slots = useSlots(true);
  const live = useLiveQuery(() => (item ? db.items.get(item.id) : undefined), [item?.id]);
  const cur = live ?? item;
  const [f, setF] = useState<Fields | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  useEffect(() => { if (item) { setF(toFields(item)); setShowOriginal(false); } }, [item?.id]);
  const img = useObjectUrl(cur ? (showOriginal || !cur.cutout ? cur.original : cur.cutout) : null);

  if (!cur || !f) return <Sheet open={false} title="" onClose={onClose}>{null}</Sheet>;

  async function update(p: Partial<Fields>) {
    const next = { ...f!, ...p };
    setF(next);
    await db.items.update(cur!.id, {
      slotId: next.slotId, alsoSlotIds: next.alsoSlotIds.filter((s) => s !== next.slotId),
      name: next.name.trim() || undefined, color: next.color.trim() || undefined,
      seasons: next.seasons, notes: next.notes.trim() || undefined, occasions: next.occasions.length ? next.occasions : undefined, updatedAt: Date.now(),
    });
  }
  async function redo() {
    await db.items.update(cur!.id, { cutoutStatus: 'pending', cutoutAttempts: 0, updatedAt: Date.now() });
    processPending();
  }
  async function useOriginal() {
    await db.items.update(cur!.id, { cutout: undefined, cutoutStatus: 'skipped', thumb: await makeThumb(cur!.original), updatedAt: Date.now() });
  }
  async function remove() {
    if (!confirm('Delete this item? It will also be removed from past outfits.')) return;
    await db.transaction('rw', db.items, db.logs, async () => {
      await db.items.delete(cur!.id);
      await db.logs.toCollection().modify((l) => { for (const k of Object.keys(l.picks)) if (l.picks[k] === cur!.id) l.picks[k] = null; });
    });
    onClose();
  }

  return (
    <Sheet open={!!item} title={cur.name || 'Item'} onClose={onClose} right={<button className="link" style={{ fontWeight: 600 }} onClick={onClose}>Done</button>}>
      <button className="stage" style={{ width: '100%' }} onClick={() => cur.cutout && setShowOriginal((v) => !v)} aria-label={showOriginal ? 'Show cutout' : 'Show original photo'}>
        {img && <img src={img} alt="" />}
        {cur.cutoutStatus === 'pending' && <div className="status"><span className="dot" />Removing background…</div>}
      </button>
      <p className="note">{cur.cutout ? (showOriginal ? 'Original photo. Tap to see the cutout.' : 'Tap to see the original photo.') : cur.cutoutStatus === 'failed' ? 'Background removal didn’t work on this photo.' : ' '}</p>
      {slots && <SlotChips slots={slots} value={f.slotId} onChange={(slotId) => update({ slotId })} />}
      {slots && <DetailFields slots={slots} f={f} set={update} startOpen />}
      <div className="list">
        <button className="li action" onClick={redo} disabled={cur.cutoutStatus === 'pending'}>Redo cutout</button>
        {cur.cutout && <button className="li action" onClick={useOriginal}>Use original photo</button>}
        <button className="li action" onClick={() => db.items.update(cur.id, { archived: !cur.archived, updatedAt: Date.now() })}>{cur.archived ? 'Move back to closet' : 'Archive'}</button>
        <button className="li danger" onClick={remove}>Delete item</button>
      </div>
      <p className="foot">Archived items stay in your history but aren’t suggested.</p>
    </Sheet>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Camera, Images } from 'lucide-react';
import { Sheet } from '../components/Sheet';
import { SlotChips, DetailFields, type Fields } from '../components/ItemFields';
import { useSlots } from '../hooks/useData';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { db, getSettings, newId, patchSettings } from '../db/db';
import { makeThumb, prepareOriginal } from '../images/process';
import { cutoutJob, processPending, ModelUnavailableError } from '../images/bg';

const blank = (slotId = ''): Fields => ({ slotId, alsoSlotIds: [], name: '', color: '', seasons: [], notes: '', occasions: [] });

type Cut = { state: 'idle' } | { state: 'working' } | { state: 'done'; blob: Blob } | { state: 'offline' } | { state: 'failed' };

export function AddItemSheet({ open, initialSlot, onClose }: { open: boolean; initialSlot?: string; onClose: () => void }) {
  const slots = useSlots();
  const [id, setId] = useState(newId);
  const [original, setOriginal] = useState<Blob | null>(null);
  const [cut, setCut] = useState<Cut>({ state: 'idle' });
  const [f, setF] = useState<Fields>(blank(initialSlot));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(0);
  const live = useRef(id);

  const reset = (slotId?: string) => {
    const nid = newId();
    live.current = nid;
    setId(nid); setOriginal(null); setCut({ state: 'idle' }); setF(blank(slotId)); setErr('');
  };
  useEffect(() => { if (open) { reset(initialSlot); setSaved(0); } }, [open, initialSlot]);

  const preview = useObjectUrl(cut.state === 'done' ? cut.blob : original);

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(''); setBusy(true);
    try {
      const o = await prepareOriginal(file);
      setOriginal(o);
      setCut({ state: 'working' });
      const forId = id;
      cutoutJob(forId, o).then(
        (blob) => { if (live.current === forId) setCut({ state: 'done', blob }); },
        (e) => { if (live.current === forId) setCut({ state: e instanceof ModelUnavailableError ? 'offline' : 'failed' }); },
      );
    } catch {
      setErr('That photo could not be opened. Try another one.');
    } finally { setBusy(false); }
  }

  async function save(another: boolean) {
    if (!original || !f.slotId) return;
    setBusy(true);
    try {
      const done = cut.state === 'done';
      const now = Date.now();
      await db.items.add({
        id, slotId: f.slotId, alsoSlotIds: f.alsoSlotIds.filter((s) => s !== f.slotId),
        name: f.name.trim() || undefined, color: f.color.trim() || undefined,
        seasons: f.seasons, notes: f.notes.trim() || undefined, occasions: f.occasions.length ? f.occasions : undefined,
        original, cutout: done ? cut.blob : undefined,
        thumb: await makeThumb(done ? cut.blob : original),
        cutoutStatus: done ? 'done' : cut.state === 'failed' ? 'failed' : 'pending',
        archived: false, createdAt: now, updatedAt: now,
      });
      const s = await getSettings();
      await patchSettings({ itemsSinceBackup: s.itemsSinceBackup + 1 });
      if (!done) processPending();
      setSaved((n) => n + 1);
      if (another) reset(f.slotId); else onClose();
    } catch {
      setErr('Could not save. Your phone may be out of storage.');
    } finally { setBusy(false); }
  }

  const canSave = !!original && !!f.slotId && !busy;
  const status =
    cut.state === 'working' ? 'Removing background…' :
    cut.state === 'offline' ? 'Background will be removed when you’re online.' :
    cut.state === 'failed' ? 'Background removal didn’t work on this photo. The photo will be used as is.' :
    cut.state === 'done' ? 'Background removed on your phone.' : '';

  return (
    <Sheet open={open} title="New item" onClose={onClose}
      left={<button className="link" onClick={onClose}>{saved ? 'Done' : 'Cancel'}</button>}
      right={<button className="link" style={{ fontWeight: 600 }} disabled={!canSave} onClick={() => save(false)}>Save</button>}>
      {!original ? (
        <div className="pickers">
          <label className="picker"><Camera size={28} strokeWidth={1.6} />Take photo
            <input type="file" accept="image/*" capture="environment" onChange={(e) => pick(e.target.files?.[0])} aria-label="Take photo" />
          </label>
          <label className="picker"><Images size={28} strokeWidth={1.6} />Choose photo
            <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} aria-label="Choose photo" />
          </label>
        </div>
      ) : (
        <div className="stage">
          {preview && <img src={preview} alt="New item" />}
          {cut.state === 'working' && <div className="status"><span className="dot" />Removing background…</div>}
        </div>
      )}
      <p className="note" role="status">{err || status || (saved ? `${saved} added. Add another or tap Done.` : 'Lay it flat or hang it up. Store photos and screenshots work too.')}</p>
      {slots && <SlotChips slots={slots} value={f.slotId} onChange={(slotId) => setF({ ...f, slotId })} />}
      {slots && <DetailFields slots={slots} f={f} set={(p) => setF({ ...f, ...p })} />}
      <button className="btn btn-secondary" style={{ width: '100%' }} disabled={!canSave} onClick={() => save(true)}>Save and add another</button>
    </Sheet>
  );
}

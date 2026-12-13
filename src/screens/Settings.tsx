import { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronUp, MapPin } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDate, newId, patchSettings } from '../db/db';
import { useSettings, useSlots } from '../hooks/useData';
import { geocode } from '../domain/weather';
import { BackupError, exportBackup, importBackup, markBackedUp } from '../domain/backup';
import { downloadModel, modelStore, processPending, refreshModelState } from '../images/bg';
import type { Place, Slot } from '../domain/types';
import { parseColor } from '../domain/color';

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n > 100 * 1024 * 1024 ? 0 : 1)} MB`;

export default function Settings() {
  const s = useSettings();
  const slots = useSlots(true);
  const pending = useLiveQuery(() => db.items.where('cutoutStatus').anyOf('pending', 'failed').count(), []);
  // Color text the color tips can't read, so it can be reworded.
  const unreadColors = useLiveQuery(async () => {
    const texts = (await db.items.toArray()).filter((i) => !i.archived).map((i) => i.color?.trim()).filter((c): c is string => !!c);
    return [...new Set(texts)].filter((c) => !parseColor(c).known).sort();
  }, []);
  const model = useSyncExternalStore(modelStore.subscribe, modelStore.get);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [finding, setFinding] = useState(false);
  const [ready, setReady] = useState<File | null>(null);

  useEffect(() => {
    refreshModelState();
    navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
  }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t); }, [msg]);

  // Step 1: build the file (slow). Step 2: share it from a fresh tap, because iOS only
  // lets share() run right after a tap.
  async function doExport() {
    setBusy(true);
    try {
      const blob = await exportBackup();
      const d = new Date();
      const name = `Wardrobe backup ${localDate(d)}.zip`;
      setReady(new File([blob], name, { type: 'application/zip' }));
    } catch {
      setMsg('Export failed. Try again with more free space.');
    } finally { setBusy(false); }
  }

  function shareReady() {
    if (!ready) return;
    const file = ready;
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: 'Wardrobe backup' }).then(
        async () => { await markBackedUp(); setReady(null); setMsg('Backup saved'); },
        (e: Error) => {
          if (e.name === 'AbortError') return;
          setMsg(e.name === 'NotAllowedError' ? 'Tap Share backup again to save it.' : 'Sharing failed. Try again.');
        },
      );
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      markBackedUp().then(() => { setReady(null); setMsg('Backup downloaded'); });
    }
  }

  async function doImport(file: File | undefined, mode: 'merge' | 'replace') {
    if (!file) return;
    const q = mode === 'replace'
      ? 'Replace everything on this phone with this backup? Items and history not in the backup will be deleted.'
      : 'Add the items and history from this backup to your closet?';
    if (!confirm(q)) return;
    setBusy(true);
    try {
      const r = await importBackup(file, mode);
      setMsg(`Restored ${r.items} items and ${r.logs} outfits`);
      processPending();
    } catch (e) {
      setMsg(e instanceof BackupError ? e.message : 'Restore failed. Nothing was changed.');
    } finally { setBusy(false); }
  }

  if (!s || !slots) return <header className="nav"><h1 className="lt">Settings</h1></header>;

  const modelLine =
    model.kind === 'ready' ? 'Ready, works offline' :
    model.kind === 'downloading' ? `Downloading ${Math.round(model.progress * 100)}%` :
    model.kind === 'error' ? 'Download failed' :
    model.kind === 'absent' ? 'Not downloaded yet (46 MB)' : 'Checking…';

  return (
    <>
      <header className="nav"><h1 className="lt">Settings</h1></header>
      <div className="settings">
        <div className="lbl">Weather</div>
        <div className="list">
          <button className="li" onClick={() => setFinding((v) => !v)}>Location<span className="v">{s.location?.name ?? 'Not set'}</span></button>
          <div className="li">Units
            <span style={{ display: 'flex', gap: 6 }}>
              {(['F', 'C'] as const).map((u) => (
                <button key={u} className={'pill accent' + (s.units === u ? ' on' : '')} aria-pressed={s.units === u} onClick={() => patchSettings({ units: u })}>°{u}</button>
              ))}
            </span>
          </div>
        </div>
        {finding && <LocationFinder onPick={async (p) => { await patchSettings({ location: p, lastForecast: undefined }); setFinding(false); }} />}

        <div className="lbl">Slots</div>
        <SlotEditor slots={slots} />

        {!!unreadColors?.length && (
          <>
            <div className="lbl">Colors</div>
            <div className="list">
              <div className="li" style={{ display: 'block', lineHeight: 1.4 }}>{unreadColors.join(', ')}</div>
            </div>
            <p className="foot">Color tips can’t read these, so they’re skipped. Try a plain color name like navy, olive or light blue.</p>
          </>
        )}

        <div className="lbl">Backup</div>
        <div className="list">
          {ready
            ? <button className="li action" aria-label="Share backup" onClick={shareReady} style={{ fontWeight: 600 }}>Share backup<span className="v">{mb(ready.size)}</span></button>
            : <button className="li action" onClick={doExport} disabled={busy}>{busy ? 'Preparing backup…' : 'Export backup'}</button>}
          <label className="li action" style={{ cursor: 'pointer' }}>Restore and add to closet
            <input type="file" accept=".zip,application/zip" hidden onChange={(e) => { doImport(e.target.files?.[0], 'merge'); e.target.value = ''; }} />
          </label>
          <label className="li danger" style={{ cursor: 'pointer' }}>Restore and replace everything
            <input type="file" accept=".zip,application/zip" hidden onChange={(e) => { doImport(e.target.files?.[0], 'replace'); e.target.value = ''; }} />
          </label>
        </div>
        <p className="foot">{s.lastBackupAt ? `Last backup ${new Date(s.lastBackupAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.` : 'No backup yet.'} Your closet is stored only on this phone, so keep a backup in Files or iCloud Drive.</p>

        <div className="lbl">Background removal</div>
        <div className="list">
          <div className="li">Model<span className="v">{modelLine}</span></div>
          {model.kind !== 'ready' && model.kind !== 'downloading' && (
            <button className="li action" onClick={() => downloadModel().then(() => processPending()).catch(() => {})}>Download now</button>
          )}
          {!!pending && (
            <button className="li action" onClick={async () => { await db.items.where('cutoutStatus').equals('failed').modify({ cutoutStatus: 'pending', cutoutAttempts: 0 }); processPending(); }}>
              Retry waiting items ({pending})
            </button>
          )}
        </div>
        <p className="foot">Runs on your phone. Photos never leave it. Download once on Wi-Fi.</p>

        <div className="lbl">Storage</div>
        <div className="list">
          <div className="li">Used<span className="v">{usage ? mb(usage.used) : '–'}</span></div>
          <div className="li">Protected from cleanup<span className="v">{s.persisted ? 'Yes' : 'Not yet'}</span></div>
        </div>
        {!s.persisted && <p className="foot">Open Wardrobe from your Home Screen so iOS keeps its data.</p>}

        <div className="lbl">About</div>
        <div className="list">
          <div className="li">Version<span className="v">{__APP_VERSION__}</span></div>
          <a className="li action" href="https://github.com/fanelli5/Wardrobe" target="_blank" rel="noreferrer">Source code on GitHub</a>
        </div>
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}

function LocationFinder({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Place[] | null>(null);
  const [err, setErr] = useState('');
  async function search() {
    setErr('');
    try { setRes(await geocode(q)); } catch { setErr('Search needs an internet connection.'); }
  }
  function here() {
    setErr('');
    if (!navigator.geolocation) { setErr('Location isn’t available on this device.'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => onPick({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'Current location' }),
      () => setErr('Location permission was denied. Search for your city instead.'),
      { maximumAge: 3600_000, timeout: 15_000 },
    );
  }
  return (
    <>
      <div className="list">
        <button className="li action" onClick={here}><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><MapPin size={18} />Use my current location</span></button>
        <form className="li" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <input style={{ textAlign: 'left', color: 'var(--ink)' }} value={q} placeholder="Search for a city" aria-label="City" onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          <button type="submit" className="link" disabled={!q.trim()}>Search</button>
        </form>
        {res?.map((p) => <button key={`${p.lat},${p.lon}`} className="li" onClick={() => onPick(p)}>{p.name}</button>)}
        {res && !res.length && <div className="li"><span className="v">No places found</span></div>}
      </div>
      {err && <p className="foot">{err}</p>}
    </>
  );
}

function SlotEditor({ slots }: { slots: Slot[] }) {
  async function move(i: number, d: -1 | 1) {
    const a = slots[i], b = slots[i + d];
    if (!b) return;
    await db.transaction('rw', db.slots, async () => {
      await db.slots.update(a.id, { order: b.order });
      await db.slots.update(b.id, { order: a.order });
    });
  }
  async function addSlot() {
    const name = prompt('Name of the new slot, like Scarf or Bag')?.trim();
    if (!name) return;
    const order = Math.max(...slots.map((s) => s.order)) + 1;
    await db.slots.add({ id: `custom-${newId().slice(0, 8)}`, name, order, hidden: false, isCustom: true, core: false });
  }
  return (
    <>
      <div className="list">
        {slots.map((s, i) => (
          <div className="li" key={s.id}>
            <input style={{ textAlign: 'left', color: s.hidden ? 'var(--ink2)' : 'var(--ink)' }} defaultValue={s.name} aria-label={`Rename ${s.name}`}
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== s.name) db.slots.update(s.id, { name: v }); else e.target.value = s.name; }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 'none' }}>
              <button className="link" style={{ fontSize: 15 }} onClick={() => db.slots.update(s.id, { hidden: !s.hidden })}>{s.hidden ? 'Show' : 'Hide'}</button>
              <button className="navbtn" style={{ width: 36 }} aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ChevronUp size={18} /></button>
              <button className="navbtn" style={{ width: 36 }} aria-label={`Move ${s.name} down`} disabled={i === slots.length - 1} onClick={() => move(i, 1)}><ChevronDown size={18} /></button>
            </span>
          </div>
        ))}
        <button className="li action" onClick={addSlot}>Add a slot</button>
      </div>
      <p className="foot">Hidden slots don’t appear on Today. Every slot can be left empty.</p>
    </>
  );
}

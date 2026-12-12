import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Shuffle, ThumbsDown } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDate } from '../db/db';
import { commitDeltas } from '../db/affinity';
import { useItems, useLogs, useSettings, useSlots } from '../hooks/useData';
import { useForecast, type ForecastState } from '../hooks/useForecast';
import { useAddItem } from '../app/AddItemContext';
import { SlotRow } from '../components/SlotRow';
import { BackupBanner } from '../components/BackupBanner';
import { suggest } from '../domain/suggest';
import { applyLog, applyReject } from '../domain/learn';
import { bandFor, describe, isClear, toUnits } from '../domain/weather';
import { seasonFor } from '../domain/season';
import type { Outfit, OutfitLog } from '../domain/types';

export default function Today() {
  const slots = useSlots();
  const items = useItems();
  const logs = useLogs();
  const settings = useSettings();
  const affinityRows = useLiveQuery(() => db.affinity.toArray(), []);
  const fc = useForecast(settings);
  const add = useAddItem();
  const today = localDate();

  const [picks, setPicks] = useState<Outfit>({});
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [source, setSource] = useState<OutfitLog['source']>('manual');
  const [lastSuggestion, setLastSuggestion] = useState<Outfit | null>(null);
  const [stagger, setStagger] = useState(false);
  const [toast, setToast] = useState('');
  const queue = useRef<Outfit[]>([]);
  const initialised = useRef(false);

  const active = useMemo(() => (items ?? []).filter((i) => !i.archived), [items]);
  const units = settings?.units ?? 'F';
  const weather = fc.kind === 'ok' ? fc.f : null;
  const band = weather ? bandFor(weather.apparentHigh) : null;

  const runSuggest = useCallback(
    (keptSlots: Set<string>, base: Outfit, refill: boolean): Outfit | null => {
      if (!slots || !logs || !affinityRows) return null;
      if (refill || !queue.current.length) {
        const keptOutfit: Outfit = {};
        for (const s of keptSlots) keptOutfit[s] = base[s] ?? null;
        queue.current = suggest({
          slots, items: active, logs, today,
          affinity: new Map(affinityRows.map((a) => [a.key, a.score])),
          band, spread: weather ? weather.high - weather.low : 0,
          season: seasonFor(new Date(), settings?.location?.lat ?? 40),
          clear: weather ? isClear(weather.code) : false,
          kept: keptOutfit, count: 12,
        });
      }
      return queue.current.shift() ?? null;
    },
    [slots, logs, affinityRows, active, today, band, weather, settings?.location?.lat],
  );

  // First load: today's log if any, else the top suggestion.
  useEffect(() => {
    if (initialised.current || !slots || !items || !logs || !affinityRows || !settings || fc.kind === 'loading') return;
    initialised.current = true;
    const mine = logs.find((l) => l.date === today);
    if (mine) { setPicks(mine.picks); setSource(mine.source); return; }
    const o = runSuggest(new Set(), {}, true);
    if (o) { setPicks(o); setSource('suggestion'); }
  }, [slots, items, logs, affinityRows, settings, fc.kind, today, runSuggest]);

  // Fresh suggestions whenever the closet or forecast changes.
  useEffect(() => { queue.current = []; }, [active.length, band]);

  const hasPick = Object.values(picks).some((v) => !!v && active.some((i) => i.id === v));

  function onSuggest() {
    const o = runSuggest(kept, picks, false);
    if (!o) { if (!active.length) setToast('Add a few items first.'); return; }
    setStagger(true);
    setPicks(o);
    setLastSuggestion(o);
    setSource('suggestion');
  }

  async function onReject() {
    if (!lastSuggestion) return;
    const keptOutfit: Outfit = {};
    for (const s of kept) keptOutfit[s] = picks[s] ?? null;
    await commitDeltas(applyReject(lastSuggestion, keptOutfit));
    setLastSuggestion(null);
    queue.current = [];
    onSuggest();
  }

  async function onWear() {
    if (!hasPick) return;
    const prev = await db.logs.get(today);
    if (prev && !confirm('Replace the outfit you logged for today?')) return;
    const clean: Outfit = {};
    for (const s of slots ?? []) clean[s.id] = picks[s.id] && active.some((i) => i.id === picks[s.id]) ? picks[s.id] : null;
    const next: OutfitLog = {
      date: today, picks: clean, source,
      weather: weather && band ? { band, high: weather.high, low: weather.low, code: weather.code } : undefined,
    };
    await db.transaction('rw', db.logs, db.affinity, async () => {
      await db.logs.put(next);
      await commitDeltas(applyLog(prev, next));
    });
    setLastSuggestion(null);
    setToast('Logged for today');
  }

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t); }, [toast]);
  const flash = toast === 'Logged for today';

  function pickFor(slotId: string, id: string | null) {
    setStagger(false);
    setPicks((p) => ({ ...p, [slotId]: id }));
    setLastSuggestion(null);
    if (source === 'suggestion') setSource('edited-suggestion');
  }

  return (
    <>
      <header className="nav">
        <div>
          <h1 className="lt">Today</h1>
          <WeatherLine fc={fc} units={units} />
        </div>
        <button className="navbtn" aria-label="Add item" onClick={() => add.open()}><Plus size={26} strokeWidth={2} /></button>
      </header>
      <BackupBanner hasItems={active.length > 0} />
      <div className="rows" style={{ paddingBottom: 96 }}>
        {(slots ?? []).map((s, i) => (
          <SlotRow
            key={s.id}
            slot={s}
            items={active.filter((it) => it.slotId === s.id || it.alsoSlotIds.includes(s.id))}
            pick={picks[s.id] ?? null}
            kept={kept.has(s.id)}
            delay={stagger ? i * 55 : 0}
            onPick={(id) => pickFor(s.id, id)}
            onKeep={() => setKept((k) => { const n = new Set(k); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
            onAdd={() => add.open(s.id)}
          />
        ))}
      </div>
      {lastSuggestion && (
        <button className="notthis" onClick={onReject}><ThumbsDown size={14} />Not this</button>
      )}
      <div className="dock">
        <button className="btn btn-secondary" onClick={onSuggest} aria-label="Suggest"><Shuffle size={18} />Suggest</button>
        <button className={'btn btn-primary' + (flash ? ' done' : '')} onClick={onWear} disabled={!hasPick}>
          {flash ? 'Logged for today' : 'Wear this outfit'}
        </button>
      </div>
      {toast && toast !== 'Logged for today' && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function WeatherLine({ fc, units }: { fc: ForecastState; units: 'F' | 'C' }) {
  if (fc.kind === 'ok') {
    const f = fc.f;
    return <div className="meta"><b>{toUnits(f.high, units)}°</b> and {describe(f.code)}, low of {toUnits(f.low, units)}°</div>;
  }
  if (fc.kind === 'nolocation') return <div className="meta">Set your location in Settings for weather</div>;
  if (fc.kind === 'unavailable') return <div className="meta">Weather unavailable</div>;
  return <div className="meta">&nbsp;</div>;
}

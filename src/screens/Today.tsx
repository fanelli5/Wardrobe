import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Lightbulb, Palette, Plus, Shuffle, ThumbsDown } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDate } from '../db/db';
import { getDraft, resetDraft, setDraft, useDraft } from '../app/draft';
import { useToday } from '../hooks/useToday';
import { commitDeltas } from '../db/affinity';
import { useItems, useLogs, useSettings, useSlots } from '../hooks/useData';
import { useForecast, type ForecastState } from '../hooks/useForecast';
import { useAddItem } from '../app/AddItemContext';
import { SlotRow } from '../components/SlotRow';
import { BackupBanner } from '../components/BackupBanner';
import { InstallHint } from '../components/InstallHint';
import { explain, suggest, type SuggestInput } from '../domain/suggest';
import { hardConflicts } from '../domain/rules';
import { OCCASIONS, occasionDef, occasionFit } from '../domain/occasion';
import { colorReport } from '../domain/color';
import { applyReject } from '../domain/learn';
import { saveLog } from '../db/logs';
import { bandFor, describe, isClear, isSnow, isWet, toUnits } from '../domain/weather';
import { seasonFor } from '../domain/season';
import type { Occasion, Outfit, OutfitLog } from '../domain/types';

export default function Today() {
  const slots = useSlots();
  const items = useItems();
  const logs = useLogs();
  const settings = useSettings();
  const affinityRows = useLiveQuery(() => db.affinity.toArray(), []);
  const fc = useForecast(settings);
  const add = useAddItem();
  const today = useToday();
  const draft = useDraft();
  const { picks, source, lastSuggestion, occasion } = draft;
  const kept = useMemo(() => new Set(draft.kept), [draft.kept]);

  const [stagger, setStagger] = useState(false);
  const [toast, setToast] = useState('');
  const [waitedForWeather, setWaitedForWeather] = useState(false);

  const active = useMemo(() => (items ?? []).filter((i) => !i.archived), [items]);
  const units = settings?.units ?? 'F';
  const wx = fc.kind === 'ok' ? fc.f : null;
  // A short reason for an untouched suggestion.
  const why = useMemo(() => {
    if (!lastSuggestion || JSON.stringify(lastSuggestion) !== JSON.stringify(picks) || !slots || !logs || !affinityRows) return '';
    const inp: SuggestInput = {
      slots, items: active, logs, today, affinity: new Map(affinityRows.map((a) => [a.key, a.score])),
      band: wx ? bandFor(wx.apparentHigh) : null, spread: wx ? wx.high - wx.low : 0,
      season: seasonFor(new Date(), settings?.location?.lat ?? 40),
      clear: wx ? isClear(wx.code) : false, wet: wx ? isWet(wx.code) : false, snow: wx ? isSnow(wx.code) : false,
      kept: {}, count: 1, occasion,
    };
    return explain(inp, picks);
  }, [lastSuggestion, picks, slots, logs, affinityRows, active, today, wx, settings?.location?.lat, occasion]);
  // Advice for whatever is on screen: personal rules first, then color clashes.
  const colorTip = useMemo(() => {
    const byId = new Map(active.map((i) => [i.id, i]));
    const pieces = Object.entries(picks).filter(([, id]) => id && byId.has(id)).map(([slotId, id]) => ({ slotId, item: byId.get(id!)! }));
    const misfit = occasion !== 'everyday' ? pieces.find((p) => !occasionFit(p.item, occasion, new Map()).allowed)?.item : undefined;
    const misfitTip = misfit ? `${misfit.name ?? 'This piece'} ${/s$/i.test(misfit.name ?? '') ? 'don’t' : 'doesn’t'} fit ${occasionDef(occasion).label}` : '';
    return hardConflicts(pieces)[0] ?? (misfitTip || colorReport(pieces.map((p) => ({ slotId: p.slotId, color: p.item.color }))).issues[0]) ?? '';
  }, [picks, active, occasion]);
  const weather = fc.kind === 'ok' ? fc.f : null;
  const band = weather ? bandFor(weather.apparentHigh) : null;

  // A new day starts a fresh draft.
  useEffect(() => { if (getDraft().date !== today) resetDraft(today); }, [today]);
  // Don't hold the first suggestion hostage to a slow forecast.
  useEffect(() => { const t = setTimeout(() => setWaitedForWeather(true), 1500); return () => clearTimeout(t); }, []);

  const runSuggest = useCallback(
    (keptSlots: Set<string>, base: Outfit): Outfit | null => {
      if (!slots || !logs || !affinityRows) return null;
      const keptOutfit: Outfit = {};
      for (const s of [...keptSlots].sort()) keptOutfit[s] = base[s] ?? null;
      const occ = getDraft().occasion;
      const key = JSON.stringify([keptOutfit, band, active.map((i) => i.id), today, occ]);
      let { queue } = getDraft();
      if (getDraft().queueKey !== key || !queue.length) {
        queue = suggest({
          slots, items: active, logs, today,
          affinity: new Map(affinityRows.map((a) => [a.key, a.score])),
          band, spread: weather ? weather.high - weather.low : 0,
          season: seasonFor(new Date(), settings?.location?.lat ?? 40),
          clear: weather ? isClear(weather.code) : false,
          wet: weather ? isWet(weather.code) : false,
          snow: weather ? isSnow(weather.code) : false,
          kept: keptOutfit, count: 12, occasion: occ,
        });
      }
      const [next, ...rest] = queue;
      setDraft({ queue: rest, queueKey: key });
      return next ?? null;
    },
    [slots, logs, affinityRows, active, today, band, weather, settings?.location?.lat],
  );

  // First look of the day: today's log if any, else the top suggestion.
  useEffect(() => {
    const d = getDraft();
    if (d.date !== today || !slots || !items || !logs || !affinityRows || !settings) return;
    if (fc.kind === 'loading' && !waitedForWeather) return;
    const basis = active.map((i) => i.id).join(',');
    const mine = logs.find((l) => l.date === today);
    // Fill once per day. Until the person touches it, refresh when the closet changes
    // (for example while they add their first items).
    if (d.initialised && (d.touched || mine || d.basis === basis)) return;
    if (mine) { setDraft({ initialised: true, basis, picks: mine.picks, source: mine.source, occasion: mine.occasion ?? 'everyday' }); return; }
    const o = runSuggest(new Set(), {});
    setDraft({ initialised: true, basis, ...(o ? { picks: o, source: 'suggestion' as const, lastSuggestion: o } : {}) });
  }, [slots, items, logs, affinityRows, settings, fc.kind, waitedForWeather, today, runSuggest, draft.date, draft.initialised, active]);

  const hasPick = Object.values(picks).some((v) => !!v && active.some((i) => i.id === v));

  function onSuggest() {
    const o = runSuggest(kept, picks);
    if (!o) { setToast(active.length ? 'Nothing else fits today. Try un-keeping a slot.' : 'Add a few items first.'); return; }
    setStagger(true);
    setDraft({ initialised: true, picks: o, lastSuggestion: o, source: 'suggestion' });
  }

  async function onReject() {
    if (!lastSuggestion) return;
    const keptOutfit: Outfit = {};
    for (const s of kept) keptOutfit[s] = picks[s] ?? null;
    await commitDeltas(applyReject(lastSuggestion, keptOutfit));
    setDraft({ lastSuggestion: null, queue: [], queueKey: '' });
    onSuggest();
  }

  async function onWear() {
    if (!hasPick) return;
    const date = localDate(); // the moment of the tap, not when the screen last drew
    const prev = await db.logs.get(date);
    if (prev && !confirm('Replace the outfit you logged for today?')) return;
    const clean: Outfit = {};
    for (const s of slots ?? []) clean[s.id] = picks[s.id] && active.some((i) => i.id === picks[s.id]) ? picks[s.id] : null;
    const next: OutfitLog = {
      date, picks: clean, source,
      weather: weather && band && weather.date === date ? { band, high: weather.high, low: weather.low, code: weather.code } : undefined,
      ...(occasion !== 'everyday' ? { occasion } : {}),
    };
    await saveLog(next);
    if (getDraft().date !== date) setDraft({ date });
    setDraft({ lastSuggestion: null, initialised: true });
    setToast('Logged for today');
  }

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t); }, [toast]);
  const flash = toast === 'Logged for today';

  function pickFor(slotId: string, id: string | null) {
    setStagger(false);
    setDraft((d) => ({
      initialised: true, touched: true, picks: { ...d.picks, [slotId]: id }, lastSuggestion: null, queue: [], queueKey: '',
      source: d.source === 'suggestion' ? 'edited-suggestion' : d.source,
    }));
  }

  function chooseOccasion(next: Occasion) {
    setDraft({ occasion: next, queue: [], queueKey: '' });
    // An outfit the person hasn't changed by hand is re-suggested for the new occasion.
    if (getDraft().touched) return;
    const o = runSuggest(kept, picks);
    if (o) { setStagger(true); setDraft({ initialised: true, picks: o, lastSuggestion: o, source: 'suggestion' }); }
  }

  function toggleKeep(slotId: string) {
    setDraft((d) => ({ touched: true, kept: d.kept.includes(slotId) ? d.kept.filter((k) => k !== slotId) : [...d.kept, slotId], queue: [], queueKey: '' }));
  }

  return (
    <>
      <header className="nav">
        <div>
          <h1 className="lt">Today</h1>
          <WeatherLine fc={fc} units={units} />
          <label className={'occ' + (occasion !== 'everyday' ? ' set' : '')}>
            <select aria-label="Occasion" value={occasion} onChange={(e) => chooseOccasion(e.target.value as Occasion)}>
              {OCCASIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
        </div>
        <button className="navbtn" aria-label="Add item" onClick={() => add.open()}><Plus size={26} strokeWidth={2} /></button>
      </header>
      <InstallHint />
      <BackupBanner hasItems={active.length > 0} />
      <div className="rows" style={{ paddingBottom: colorTip || why ? 124 : 96 }}>
        {(slots ?? []).map((s, i) => (
          <SlotRow
            key={s.id}
            slot={s}
            items={active.filter((it) => it.slotId === s.id || it.alsoSlotIds.includes(s.id))}
            loading={!items}
            pick={picks[s.id] ?? null}
            kept={kept.has(s.id)}
            delay={stagger ? i * 55 : 0}
            onPick={(id) => pickFor(s.id, id)}
            onKeep={() => toggleKeep(s.id)}
            onAdd={() => add.open(s.id)}
          />
        ))}
      </div>
      {lastSuggestion && (
        <button className={'notthis' + (colorTip || why ? ' up' : '')} onClick={onReject}><ThumbsDown size={14} />Not this</button>
      )}
      <div className="dock">
        {colorTip
          ? <div className="tip" role="status" aria-atomic="true" aria-label="Outfit tip"><Palette size={14} aria-hidden="true" />{colorTip}</div>
          : why && <div className="tip" role="status" aria-atomic="true" aria-label="Why this outfit"><Lightbulb size={14} aria-hidden="true" />{why}</div>}
        <button className="btn btn-secondary" onClick={onSuggest} aria-label="Suggest"><Shuffle size={18} />Suggest</button>
        <button className={'btn btn-primary' + (flash ? ' done' : '')} onClick={onWear} disabled={!hasPick}>
          {flash ? 'Logged for today' : 'Wear this outfit'}
        </button>
      </div>
      {toast && !flash && <div className="toast" role="status">{toast}</div>}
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

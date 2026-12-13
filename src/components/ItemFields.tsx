import { useState } from 'react';
import type { Occasion, Season, Slot } from '../domain/types';
import { OCCASIONS } from '../domain/occasion';
import { SEASONS } from '../domain/types';

export interface Fields {
  slotId: string;
  alsoSlotIds: string[];
  name: string;
  color: string;
  seasons: Season[];
  notes: string;
  occasions: Occasion[];
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function SlotChips({ slots, value, onChange }: { slots: Slot[]; value: string; onChange: (id: string) => void }) {
  return (
    <>
      <div className="lbl" id="slot-lbl">Slot</div>
      <div className="chips" role="radiogroup" aria-labelledby="slot-lbl">
        {slots.map((s) => (
          <button key={s.id} role="radio" aria-checked={value === s.id} className={'pill accent' + (value === s.id ? ' on' : '')} onClick={() => onChange(s.id)}>{s.name}</button>
        ))}
      </div>
    </>
  );
}

export function DetailFields({ slots, f, set, startOpen = false }: { slots: Slot[]; f: Fields; set: (p: Partial<Fields>) => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <div className="list">
        <button className="li" onClick={() => setOpen(true)}>More details<span className="v">Name, color, seasons ›</span></button>
      </div>
    );
  }
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  return (
    <>
      <div className="list">
        <label className="li">Name<input value={f.name} placeholder="Green bomber" onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="li">Color<input value={f.color} placeholder="Olive" onChange={(e) => set({ color: e.target.value })} /></label>
      </div>
      <div className="lbl">Seasons</div>
      <div className="chips">
        {SEASONS.map((s) => {
          const on = f.seasons.length === 0 || f.seasons.includes(s);
          return (
            <button key={s} aria-pressed={on} className={'pill accent' + (on ? ' on' : '')}
              onClick={() => {
                const cur = f.seasons.length === 0 ? [...SEASONS] : f.seasons;
                const next = toggle(cur, s) as Season[];
                set({ seasons: next.length === SEASONS.length ? [] : next });
              }}>{cap(s)}</button>
          );
        })}
      </div>
      <div className="lbl">Good for</div>
      <div className="chips">
        {OCCASIONS.filter((o) => o.id !== 'everyday').map((o) => (
          <button key={o.id} aria-pressed={f.occasions.includes(o.id)} className={'pill accent' + (f.occasions.includes(o.id) ? ' on' : '')}
            onClick={() => set({ occasions: toggle(f.occasions, o.id) as Occasion[] })}>{o.label}</button>
        ))}
      </div>
      <p className="foot">Leave these off and the app decides from the name. Pick any, and the item is only suggested for those occasions.</p>
      <div className="lbl">Also works as</div>
      <div className="chips">
        {slots.filter((s) => s.id !== f.slotId).map((s) => (
          <button key={s.id} aria-pressed={f.alsoSlotIds.includes(s.id)} className={'pill accent' + (f.alsoSlotIds.includes(s.id) ? ' on' : '')}
            onClick={() => set({ alsoSlotIds: toggle(f.alsoSlotIds, s.id) })}>{s.name}</button>
        ))}
      </div>
      <div className="list">
        <label className="li">Notes<input value={f.notes} placeholder="Optional" onChange={(e) => set({ notes: e.target.value })} /></label>
      </div>
    </>
  );
}

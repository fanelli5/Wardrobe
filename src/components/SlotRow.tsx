import { useEffect, useLayoutEffect, useRef } from 'react';
import { Lock, Plus } from 'lucide-react';
import type { Item, Slot } from '../domain/types';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { addLabel } from '../domain/text';

interface Props {
  slot: Slot;
  items: Item[];
  loading?: boolean;
  pick: string | null;
  kept: boolean;
  delay: number; // ms, for staggered suggestion animation
  onPick: (id: string | null) => void;
  onKeep: () => void;
  onAdd: () => void;
}

function Cutout({ item, sel }: { item: Item; sel: boolean }) {
  const url = useObjectUrl(item.thumb);
  return <div className={'it' + (sel ? ' sel' : '')}>{url && <img src={url} alt={item.name || ''} loading="lazy" decoding="async" />}</div>;
}

export function SlotRow({ slot, items, loading, pick, kept, delay, onPick, onKeep, onAdd }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const list: (Item | null)[] = [null, ...items];
  const idx = Math.max(0, list.findIndex((i) => (i ? i.id : null) === pick));
  const settleUntil = useRef(0);
  const first = useRef(true);
  // Latest values for the scroll listener, which is attached once.
  const live = useRef({ list, pick, onPick });
  live.current = { list, pick, onPick };

  const centerOn = (i: number, smooth: boolean) => {
    const s = strip.current;
    const el = s?.querySelectorAll<HTMLElement>('.it')[i];
    if (!s || !el) return;
    const left = el.offsetLeft - s.offsetLeft - s.clientWidth / 2 + el.offsetWidth / 2;
    settleUntil.current = Date.now() + (smooth ? 450 : 50);
    if (typeof s.scrollTo === 'function') s.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  };

  useLayoutEffect(() => {
    if (first.current) { first.current = false; centerOn(idx, false); return; }
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => centerOn(idx, !reduce), reduce ? 0 : delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, items.length]);

  useEffect(() => {
    const s = strip.current;
    if (!s) return;
    let t: ReturnType<typeof setTimeout>;
    const commit = () => {
      const wait = settleUntil.current - Date.now();
      if (wait > 0) { t = setTimeout(commit, wait + 20); return; } // re-check once the programmatic scroll ends
      const mid = s.scrollLeft + s.offsetLeft + s.clientWidth / 2;
      let best = 0, bd = Infinity;
      s.querySelectorAll<HTMLElement>('.it').forEach((c, i) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < bd) { bd = d; best = i; }
      });
      const { list: l, pick: p, onPick: op } = live.current;
      const id = l[best]?.id ?? null;
      if (id !== p) op(id);
    };
    const onScroll = () => { clearTimeout(t); t = setTimeout(commit, 90); };
    s.addEventListener('scroll', onScroll, { passive: true });
    return () => { s.removeEventListener('scroll', onScroll); clearTimeout(t); };
  }, [items.length > 0]);

  const selected = list[idx];
  if (!items.length) {
    return (
      <div className="row">
        <div className="side"><div className="slotname">{slot.name}</div><div className="itemname none">{loading ? '' : 'Nothing yet'}</div></div>
        {!loading && <div className="empty"><button className="link" onClick={onAdd}><Plus size={16} strokeWidth={2.4} />{addLabel(slot.name)}</button></div>}
      </div>
    );
  }
  return (
    <div className="row">
      <div className="side">
        <div className="slotname">{slot.name}</div>
        <div className={'itemname' + (selected ? '' : ' none')}>{selected ? selected.name || slot.name : 'None'}</div>
        <button className={'keep' + (kept ? ' on' : '')} aria-pressed={kept} aria-label={`Keep ${slot.name.toLowerCase()}`} onClick={onKeep}>
          <Lock size={12} strokeWidth={2.4} />{kept ? 'Kept' : 'Keep'}
        </button>
      </div>
      <div className="strip" ref={strip} aria-label={`${slot.name} choices`}>
        <div className="strip-pad" />
        {list.map((it, i) =>
          it ? <Cutout key={it.id} item={it} sel={i === idx} /> : <div key="none" className={'it nil' + (i === idx ? ' sel' : '')}><span>None</span></div>,
        )}
        <div className="strip-pad" />
      </div>
    </div>
  );
}

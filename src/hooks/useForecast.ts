import { useEffect, useState } from 'react';
import { fetchForecast } from '../domain/weather';
import { localDate, patchSettings } from '../db/db';
import type { Forecast, Settings } from '../domain/types';

export type ForecastState =
  | { kind: 'loading' }
  | { kind: 'nolocation' }
  | { kind: 'ok'; f: Forecast }
  | { kind: 'unavailable' };

const FRESH_MS = 3 * 60 * 60 * 1000;

export function useForecast(settings: Settings | undefined): ForecastState {
  const [st, setSt] = useState<ForecastState>({ kind: 'loading' });
  const loc = settings?.location;
  useEffect(() => {
    if (!settings) return;
    if (!loc) { setSt({ kind: 'nolocation' }); return; }
    const today = localDate();
    const cached = settings.lastForecast;
    const usable = cached && cached.date === today ? cached : undefined;
    if (usable && Date.now() - usable.fetchedAt < FRESH_MS) { setSt({ kind: 'ok', f: usable }); return; }
    if (usable) setSt({ kind: 'ok', f: usable });
    let alive = true;
    fetchForecast(loc.lat, loc.lon)
      .then((f) => { if (!alive) return; setSt({ kind: 'ok', f }); patchSettings({ lastForecast: f }); })
      .catch(() => { if (alive && !usable) setSt({ kind: 'unavailable' }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!settings, loc?.lat, loc?.lon]);
  return st;
}

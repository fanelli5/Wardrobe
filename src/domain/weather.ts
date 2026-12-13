import type { Band, Forecast, Place } from './types';

export function bandFor(apparentHighF: number): Band {
  if (apparentHighF >= 80) return 'hot';
  if (apparentHighF >= 65) return 'warm';
  if (apparentHighF >= 50) return 'cool';
  if (apparentHighF >= 35) return 'cold';
  return 'freezing';
}

export async function fetchForecast(lat: number, lon: number, f: typeof fetch = fetch): Promise<Forecast> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
    '&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,weather_code,precipitation_sum' +
    '&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=1';
  const res = await f(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  const d = (await res.json()).daily;
  if (!d?.time?.length) throw new Error('Weather response had no forecast');
  return {
    fetchedAt: Date.now(),
    date: d.time[0],
    high: Math.round(d.temperature_2m_max[0]),
    low: Math.round(d.temperature_2m_min[0]),
    apparentHigh: Math.round(d.apparent_temperature_max[0]),
    code: d.weather_code[0],
    precip: d.precipitation_sum[0] ?? 0,
  };
}

export async function geocode(q: string, f: typeof fetch = fetch): Promise<Place[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
  const res = await f(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const j = await res.json();
  return (j.results ?? []).map((r: { latitude: number; longitude: number; name: string; admin1?: string; country?: string }) => ({
    lat: r.latitude,
    lon: r.longitude,
    name: [r.name, r.admin1].filter(Boolean).join(', '),
  }));
}

const CODES: [number[], string][] = [
  [[0], 'clear'],
  [[1], 'mostly clear'],
  [[2], 'partly cloudy'],
  [[3], 'cloudy'],
  [[45, 48], 'foggy'],
  [[51, 53, 55, 56, 57], 'drizzle'],
  [[61, 80], 'light rain'],
  [[63, 81], 'rain'],
  [[65, 82], 'heavy rain'],
  [[66, 67], 'freezing rain'],
  [[71, 85], 'light snow'],
  [[73, 77], 'snow'],
  [[75, 86], 'heavy snow'],
  [[95, 96, 99], 'thunderstorms'],
];

export function describe(code: number): string {
  return CODES.find(([c]) => c.includes(code))?.[1] ?? 'mixed weather';
}

export function isClear(code: number): boolean {
  return code === 0 || code === 1;
}

/** Drizzle, rain, freezing rain, snow, showers or thunderstorms. */
export function isWet(code: number): boolean {
  return (code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 86) || code >= 95;
}

export function isSnow(code: number): boolean {
  return (code >= 71 && code <= 77) || code === 85 || code === 86;
}

export function toUnits(f: number, units: 'F' | 'C'): number {
  return units === 'F' ? Math.round(f) : Math.round(((f - 32) * 5) / 9);
}

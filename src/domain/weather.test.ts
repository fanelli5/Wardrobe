import { bandFor, fetchForecast, describe as describeCode, isClear, geocode, toUnits } from './weather';
import { seasonFor } from './season';

test('bandFor uses the apparent-high thresholds', () => {
  expect(bandFor(80)).toBe('hot');
  expect(bandFor(79.9)).toBe('warm');
  expect(bandFor(65)).toBe('warm');
  expect(bandFor(64.9)).toBe('cool');
  expect(bandFor(50)).toBe('cool');
  expect(bandFor(49)).toBe('cold');
  expect(bandFor(35)).toBe('cold');
  expect(bandFor(34)).toBe('freezing');
});

test('seasonFor is meteorological and flips south of the equator', () => {
  expect(seasonFor(new Date(2026, 11, 12), 40)).toBe('winter');
  expect(seasonFor(new Date(2026, 11, 12), -33)).toBe('summer');
  expect(seasonFor(new Date(2026, 2, 1), 40)).toBe('spring');
  expect(seasonFor(new Date(2026, 5, 1), 40)).toBe('summer');
  expect(seasonFor(new Date(2026, 8, 1), 40)).toBe('fall');
});

test('describe and isClear map WMO codes', () => {
  expect(describeCode(0)).toBe('clear');
  expect(describeCode(3)).toBe('cloudy');
  expect(describeCode(71)).toBe('light snow');
  expect(isClear(1)).toBe(true);
  expect(isClear(3)).toBe(false);
});

test('fetchForecast maps the Open-Meteo daily response', async () => {
  const json = { daily: { time: ['2026-12-12'], temperature_2m_max: [34.2], temperature_2m_min: [21.6], apparent_temperature_max: [26.1], weather_code: [3], precipitation_sum: [0] } };
  const f = vi.fn(async (url: string) => {
    expect(url).toContain('latitude=40.11');
    expect(url).toContain('temperature_unit=fahrenheit');
    return new Response(JSON.stringify(json));
  });
  const r = await fetchForecast(40.11, -88.24, f as unknown as typeof fetch);
  expect(r).toMatchObject({ date: '2026-12-12', high: 34, low: 22, apparentHigh: 26, code: 3, precip: 0 });
});

test('fetchForecast rejects on HTTP error', async () => {
  const f = vi.fn(async () => new Response('nope', { status: 500 }));
  await expect(fetchForecast(1, 2, f as unknown as typeof fetch)).rejects.toThrow();
});

test('geocode returns named places', async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ results: [{ latitude: 39.74, longitude: -104.99, name: 'Denver', admin1: 'Colorado', country_code: 'US' }] })));
  expect(await geocode('Denver', f as unknown as typeof fetch)).toEqual([{ lat: 39.74, lon: -104.99, name: 'Denver, Colorado' }]);
});

test('toUnits converts for display', () => {
  expect(toUnits(32, 'C')).toBe(0);
  expect(toUnits(50, 'F')).toBe(50);
});

test('fetchForecast gives up instead of hanging', async () => {
  let seen: AbortSignal | undefined;
  const f = vi.fn(async (_u: string, init?: RequestInit) => { seen = init?.signal ?? undefined; return new Response('{}', { status: 500 }); });
  await expect(fetchForecast(1, 2, f as unknown as typeof fetch)).rejects.toThrow('Weather request failed');
  expect(seen).toBeInstanceOf(AbortSignal);
});

test('isWet covers drizzle, rain, snow and storms, not clouds or fog', async () => {
  const { isWet } = await import('./weather');
  for (const c of [51, 61, 63, 65, 66, 71, 75, 80, 82, 85, 95]) expect(isWet(c)).toBe(true);
  for (const c of [0, 1, 2, 3, 45, 48]) expect(isWet(c)).toBe(false);
});

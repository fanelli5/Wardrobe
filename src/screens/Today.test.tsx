import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, ensureSeeded, localDate } from '../db/db';
import Today from './Today';
import { resetDraft } from '../app/draft';
import type { Item } from '../domain/types';

const blob = new Blob(['x'], { type: 'image/png' });
const it = (id: string, slotId: string, name: string): Item => ({ id, slotId, name, alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutout: blob, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1 });

beforeEach(async () => { resetDraft(); await db.delete(); await db.open(); await ensureSeeded(); });

test('empty closet shows empty rows, Suggest is harmless, Wear is disabled', async () => {
  render(<Today />);
  expect((await screen.findAllByText('Nothing yet')).length).toBe(12);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest' }));
  expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(true);
  expect(await db.logs.count()).toBe(0);
});

test('Wear logs today, and a second Wear replaces it after confirming', async () => {
  await db.items.bulkAdd([it('s1', 'shirt', 'White oxford'), it('p1', 'pants', 'Raw denim'), it('f1', 'shoes', 'White sneakers')]);
  render(<Today />);
  await screen.findByText('White oxford');
  const wear = screen.getByRole('button', { name: 'Wear this outfit' });
  await waitFor(() => expect((wear as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(wear);
  await waitFor(async () => expect(await db.logs.get(localDate())).toBeTruthy());
  const log = await db.logs.get(localDate());
  expect(log!.picks).toMatchObject({ shirt: 's1', pants: 'p1', shoes: 'f1' });
  expect(await db.affinity.count()).toBeGreaterThan(0);

  const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await screen.findByRole('button', { name: 'Wear this outfit' }, { timeout: 3000 });
  fireEvent.click(screen.getByRole('button', { name: 'Wear this outfit' }));
  await waitFor(() => expect(confirmSpy).toHaveBeenCalled());
  expect(await db.logs.count()).toBe(1);
});

test('Keep holds a slot across Suggest presses', async () => {
  await db.items.bulkAdd([it('s1', 'shirt', 'White oxford'), it('s2', 'shirt', 'Denim shirt'), it('s3', 'shirt', 'Flannel'), it('p1', 'pants', 'Raw denim'), it('p2', 'pants', 'Chinos'), it('f1', 'shoes', 'White sneakers')]);
  render(<Today />);
  await waitFor(() => expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(false));
  const shirtName = () => screen.getByRole('button', { name: 'Keep shirt' }).parentElement!.querySelector('.itemname')!.textContent;
  const before = shirtName();
  fireEvent.click(screen.getByRole('button', { name: 'Keep shirt' }));
  for (let i = 0; i < 6; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'Suggest' }));
    await new Promise((r) => setTimeout(r, 10));
    expect(shirtName()).toBe(before);
  }
});

test('Wear uses the date at the moment of the tap', async () => {
  await db.items.bulkAdd([it('s1', 'shirt', 'White oxford'), it('p1', 'pants', 'Raw denim'), it('f1', 'shoes', 'White sneakers')]);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 12, 23, 50) });
  try {
    render(<Today />);
    const wear = await screen.findByRole('button', { name: 'Wear this outfit' });
    await waitFor(() => expect((wear as HTMLButtonElement).disabled).toBe(false));
    vi.setSystemTime(new Date(2026, 11, 13, 7, 30));
    fireEvent.click(wear);
    await waitFor(async () => expect(await db.logs.get('2026-12-13')).toBeTruthy());
    expect(await db.logs.get('2026-12-12')).toBeUndefined();
  } finally { vi.useRealTimers(); }
});

test('after adding first items to an empty closet, Today fills itself in', async () => {
  render(<Today />);
  expect((await screen.findAllByText('Nothing yet')).length).toBe(12);
  await db.items.bulkAdd([it('s1', 'shirt', 'White oxford'), it('p1', 'pants', 'Raw denim'), it('f1', 'shoes', 'White sneakers')]);
  await waitFor(() => expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(false));
});

test('an untouched suggestion refreshes when more items are added', async () => {
  await db.items.bulkAdd([it('p1', 'pants', 'Raw denim')]);
  render(<Today />);
  await waitFor(() => expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(false));
  await db.items.add(it('s1', 'shirt', 'White oxford'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Keep shirt' }).parentElement!.querySelector('.itemname')!.textContent).toBe('White oxford'));
});

const colored = (id: string, slotId: string, color: string): Item => ({ ...it(id, slotId, `${color} ${slotId}`), color });

test('a clashing outfit shows a quiet color hint', async () => {
  await db.items.bulkAdd([colored('s1', 'shirt', 'Red'), colored('p1', 'pants', 'Kelly green'), colored('f1', 'shoes', 'White')]);
  render(<Today />);
  const hint = await screen.findByRole('status', { name: 'Outfit tip' });
  expect(hint.textContent).toContain('Red and green can clash');
});

test('an outfit without clashes shows no color hint', async () => {
  await db.items.bulkAdd([colored('s1', 'shirt', 'White'), colored('p1', 'pants', 'Navy'), colored('f1', 'shoes', 'Brown')]);
  render(<Today />);
  await waitFor(() => expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByRole('status', { name: 'Outfit tip' })).toBeNull();
});

test('a suggestion comes with a short reason', async () => {
  await db.items.bulkAdd([colored('s1', 'shirt', 'White'), colored('p1', 'pants', 'Navy'), colored('f1', 'shoes', 'Brown'), colored('b1', 'belt', 'Brown')]);
  render(<Today />);
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest' }));
  const why = await screen.findByRole('status', { name: 'Why this outfit' });
  expect(why.textContent!.length).toBeGreaterThan(5);
});

test('a hand-built quarter zip with fleece gets a hint', async () => {
  await db.items.bulkAdd([it('q', 'sweater', 'Quarter zip'), it('f', 'jacket', 'Fleece'), it('p1', 'pants', 'Jeans')]);
  const { setDraft } = await import('../app/draft');
  setDraft({ date: localDate(), initialised: true, touched: true, picks: { sweater: 'q', jacket: 'f', pants: 'p1' }, source: 'manual' });
  render(<Today />);
  expect((await screen.findByRole('status', { name: 'Outfit tip' })).textContent).toContain('Quarter zips don’t go with fleece');
});

test('choosing an occasion re-suggests and Wear logs it', async () => {
  await db.items.bulkAdd([it('tee', 'shirt', 'White tee'), it('ds', 'shirt', 'Blue dress shirt'), it('sw', 'pants', 'Gray sweatpants'), it('sl', 'pants', 'Charcoal dress pants'),
    it('rn', 'shoes', 'Running shoes'), it('lf', 'shoes', 'Brown loafers')]);
  render(<Today />);
  const picker = await screen.findByRole('combobox', { name: 'Occasion' });
  expect((picker as HTMLSelectElement).value).toBe('everyday');
  fireEvent.change(picker, { target: { value: 'formal' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Keep pants' }).parentElement!.querySelector('.itemname')!.textContent).toBe('Charcoal dress pants'));
  fireEvent.click(screen.getByRole('button', { name: 'Wear this outfit' }));
  await waitFor(async () => expect((await db.logs.get(localDate()))?.occasion).toBe('formal'));
});

test('a hand-built piece that does not fit the occasion gets a hint', async () => {
  await db.items.bulkAdd([it('sw', 'pants', 'Gray sweatpants'), it('ds', 'shirt', 'Blue dress shirt')]);
  const { setDraft } = await import('../app/draft');
  setDraft({ date: localDate(), initialised: true, touched: true, picks: { shirt: 'ds', pants: 'sw' }, source: 'manual', occasion: 'formal' });
  render(<Today />);
  expect((await screen.findByRole('status', { name: 'Outfit tip' })).textContent).toContain('Gray sweatpants don’t fit Formal');
});

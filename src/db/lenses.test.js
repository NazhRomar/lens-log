import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../platform/notifications', () => ({ ensurePermission: async () => true, cancelAll: async () => {} }));
vi.mock('../platform/reminders', () => ({ syncReminders: async () => {} }));
vi.mock('../platform/widget', () => ({ syncWidget: async () => {}, clearWidget: async () => {} }));

const { db, migrateToLenses } = await import('./db');
const { addLens, deleteLens, openLenses, putIn, selectLens, setStock, updateLens } = await import('./actions');
const { resolveWidgetLens } = await vi.importActual('../platform/widget');

async function resetDb() {
  for (const t of db.tables) await t.clear();
  await db.settings.put({ id: 'settings', onboarded: true, maxWearHours: 10 });
}

beforeEach(resetDb);

describe('upgrading single-lens data (v1 or an old backup)', () => {
  it('turns the old settings, stock and prescription into the first lens', async () => {
    await db.settings.update('settings', { lensType: 'monthly', replacementDays: 30, cosmetic: false, brand: 'Acme' });
    await db.stock.bulkPut([{ eye: 'left', count: 5 }, { eye: 'right', count: 1 }]);
    await db.prescriptions.bulkPut([{ eye: 'left', power: -2.25 }, { eye: 'right', power: -2.75 }]);
    const cycleId = await db.cycles.add({ eye: 'left', openedAt: 1, replacementDays: 30, closedAt: null });
    const sessionId = await db.sessions.add({ startedAt: 1, endedAt: 2 });

    await migrateToLenses();

    const lenses = await db.lenses.toArray();
    expect(lenses).toHaveLength(1);
    expect(lenses[0]).toMatchObject({ name: 'Regular', lensType: 'monthly', replacementDays: 30, brand: 'Acme' });
    const id = lenses[0].id;
    expect((await db.lensStock.get([id, 'left'])).count).toBe(5);
    expect((await db.lensStock.get([id, 'right'])).count).toBe(1);
    expect((await db.lensRx.get([id, 'right'])).power).toBe(-2.75);
    expect((await db.cycles.get(cycleId)).lensId).toBe(id);
    expect((await db.sessions.get(sessionId)).lensId).toBe(id);
    expect((await db.settings.get('settings')).activeLensId).toBe(id);
  });

  it('names colour-only lenses "Colour"', async () => {
    await db.settings.update('settings', { cosmetic: true, lensType: 'yearly', replacementDays: 365 });
    await migrateToLenses();
    expect((await db.lenses.toArray())[0].name).toBe('Colour');
  });

  it('runs once: a second run changes nothing', async () => {
    await migrateToLenses();
    await migrateToLenses();
    expect(await db.lenses.count()).toBe(1);
  });

  it('does nothing before setup is finished', async () => {
    await db.settings.update('settings', { onboarded: false });
    await migrateToLenses();
    expect(await db.lenses.count()).toBe(0);
  });
});

describe('lens sets', () => {
  it('each lens has its own countdown and spares', async () => {
    const regular = await addLens({ name: 'Regular', lensType: 'monthly', replacementDays: 30 });
    const hazel = await addLens({ name: 'Hazel', lensType: 'yearly', replacementDays: 365, cosmetic: true });
    await setStock(regular, 'left', 4);
    await setStock(hazel, 'left', 2);

    await openLenses({ lensId: hazel, eyes: ['left', 'right'], openedAt: Date.now() });

    expect((await db.lensStock.get([hazel, 'left'])).count).toBe(1); // took one
    expect((await db.lensStock.get([regular, 'left'])).count).toBe(4); // untouched
    const open = await db.cycles.filter((c) => c.closedAt == null).toArray();
    expect(open.every((c) => c.lensId === hazel && c.replacementDays === 365)).toBe(true);
  });

  it('a new lens is selected', async () => {
    await addLens({ name: 'Regular' });
    const hazel = await addLens({ name: 'Hazel' });
    expect((await db.settings.get('settings')).activeLensId).toBe(hazel);
  });

  it('changing a schedule updates that lens’s open cycles only', async () => {
    const a = await addLens({ name: 'A', replacementDays: 14 });
    const b = await addLens({ name: 'B', replacementDays: 14 });
    await openLenses({ lensId: a, eyes: ['left'], openedAt: Date.now() });
    await openLenses({ lensId: b, eyes: ['left'], openedAt: Date.now() });
    await updateLens(a, { lensType: 'monthly', replacementDays: 30 });
    const open = await db.cycles.filter((c) => c.closedAt == null).toArray();
    expect(open.find((c) => c.lensId === a).replacementDays).toBe(30);
    expect(open.find((c) => c.lensId === b).replacementDays).toBe(14);
  });

  it('Put in records which lens', async () => {
    const hazel = await addLens({ name: 'Hazel' });
    await putIn(hazel);
    expect((await db.sessions.toArray())[0].lensId).toBe(hazel);
  });

  it('removing a lens closes its lenses, ends its session, and moves the selection', async () => {
    const regular = await addLens({ name: 'Regular' });
    const hazel = await addLens({ name: 'Hazel' });
    await db.settings.update('settings', { widgetLensId: hazel });
    await openLenses({ lensId: hazel, eyes: ['left'], openedAt: Date.now() });
    await putIn(hazel);

    await deleteLens(hazel);

    expect(await db.lenses.get(hazel)).toBeUndefined();
    const cycle = (await db.cycles.toArray()).find((c) => c.lensId === hazel);
    expect(cycle.closeReason).toBe('removed');
    expect((await db.sessions.toArray()).every((s) => s.endedAt != null)).toBe(true);
    const settings = await db.settings.get('settings');
    expect(settings.activeLensId).toBe(regular);
    expect(settings.widgetLensId).toBe(null);
  });

  it('the last lens can’t be removed', async () => {
    const only = await addLens({ name: 'Regular' });
    await expect(deleteLens(only)).rejects.toThrow();
    expect(await db.lenses.count()).toBe(1);
  });

  it('selectLens changes the selected lens', async () => {
    const a = await addLens({ name: 'A' });
    await addLens({ name: 'B' });
    await selectLens(a);
    expect((await db.settings.get('settings')).activeLensId).toBe(a);
  });
});

describe('which lens the widgets use', () => {
  const lenses = [{ id: 1, name: 'Regular' }, { id: 2, name: 'Hazel' }, { id: 3, name: 'Blue' }];

  it('a lens chosen in Settings always wins', () => {
    expect(resolveWidgetLens({ widgetLensId: 3, activeLensId: 1 }, lenses, { lensId: 2 }).name).toBe('Blue');
  });

  it('Follow the app: the lens being worn first', () => {
    expect(resolveWidgetLens({ widgetLensId: null, activeLensId: 1 }, lenses, { lensId: 2 }).name).toBe('Hazel');
  });

  it('Follow the app: otherwise the selected lens', () => {
    expect(resolveWidgetLens({ widgetLensId: null, activeLensId: 3 }, lenses, null).name).toBe('Blue');
  });

  it('falls back to the first lens if the chosen one is gone', () => {
    expect(resolveWidgetLens({ widgetLensId: 9, activeLensId: 9 }, lenses, null).name).toBe('Regular');
  });
});

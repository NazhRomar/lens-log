import Dexie from 'dexie';

// All data lives on this device in IndexedDB. See PLAN.md for record shapes.
export const db = new Dexie('lenslog');

db.version(1).stores({
  settings: 'id',
  cycles: '++id, eye, openedAt, closedAt',
  sessions: '++id, startedAt, endedAt',
  supplies: 'id',
  stock: 'eye',
  prescriptions: 'eye',
  symptoms: '++id, at',
});

// v2: several lens sets ("Regular", "Hazel", ...). Each lens has its own
// schedule, cycles, spare stock and prescription / details. `stock` and
// `prescriptions` stay only so v1 data can be migrated (see migrateToLenses).
db.version(2).stores({
  cycles: '++id, eye, openedAt, closedAt, lensId',
  sessions: '++id, startedAt, endedAt, lensId',
  lenses: '++id, order',
  lensStock: '[lensId+eye], lensId',
  lensRx: '[lensId+eye], lensId',
});

export const DEFAULT_SETTINGS = {
  id: 'settings',
  // Defaults for the first lens (each lens keeps its own copy of these):
  lensType: 'biweekly',
  replacementDays: 14,
  brand: '',
  eyesLinked: true,
  cosmetic: false, // true = colour / cosmetic lenses with no vision correction
  // Shared by all lenses:
  maxWearHours: 10, // daily limit counts every lens: it's the same eyes
  bedtimeReminder: null, // "22:30", or null for off
  activeLensId: null, // lens selected on Home / Supplies
  widgetLensId: null, // lens the widgets show and put in; null = follow the app
  theme: 'system',
  onboarded: false,
};

export const LENS_TYPES = {
  daily: { label: 'Daily', days: 1 },
  biweekly: { label: '2-week', days: 14 },
  monthly: { label: 'Monthly', days: 30 },
  quarterly: { label: '3-month', days: 90 },
  yearly: { label: 'Yearly', days: 365 },
  custom: { label: 'Custom', days: null },
};

/** "2-week", "Yearly", or "45-day" for a custom schedule. Works on a lens (or legacy settings). */
export function lensTypeLabel(lens) {
  return lens.lensType === 'custom'
    ? `${lens.replacementDays}-day`
    : (LENS_TYPES[lens.lensType]?.label ?? `${lens.replacementDays}-day`);
}

export const LENS_NAME_SUGGESTIONS = ['Regular', 'Prescription', 'Colour', 'Hazel', 'Blue', 'Grey', 'Night out', 'Spare'];

/**
 * Upgrades single-lens data (v1, or an old backup) to lens sets: creates the
 * first lens from the old settings, moves its stock and prescription, and
 * tags cycles and sessions with it. Safe to run any time; does nothing once done.
 */
export async function migrateToLenses(d = db) {
  const settings = await d.settings.get('settings');
  if (!settings?.onboarded) return; // setup creates the first lens itself
  const tables = [d.settings, d.lenses, d.lensStock, d.lensRx, d.cycles, d.sessions, d.stock, d.prescriptions];
  await d.transaction('rw', tables, async () => {
    let first = await d.lenses.orderBy('order').first();
    if (!first) {
      const id = await d.lenses.add({
        name: settings.cosmetic ? 'Colour' : 'Regular',
        order: 0,
        lensType: settings.lensType ?? 'biweekly',
        replacementDays: settings.replacementDays ?? 14,
        eyesLinked: settings.eyesLinked ?? true,
        cosmetic: !!settings.cosmetic,
        brand: settings.brand ?? '',
      });
      first = await d.lenses.get(id);
      const oldStock = Object.fromEntries((await d.stock.toArray()).map((s) => [s.eye, s.count ?? 0]));
      for (const eye of ['left', 'right']) await d.lensStock.put({ lensId: id, eye, count: oldStock[eye] ?? 0 });
      for (const p of await d.prescriptions.toArray()) await d.lensRx.put({ ...p, lensId: id });
    }
    if (!settings.activeLensId || !(await d.lenses.get(settings.activeLensId))) {
      await d.settings.update('settings', { activeLensId: first.id });
    }
    await d.cycles.filter((c) => c.lensId == null).modify({ lensId: first.id });
    await d.sessions.filter((s) => s.lensId == null).modify({ lensId: first.id });
  });
}

db.on('populate', (tx) => {
  tx.table('settings').add(DEFAULT_SETTINGS);
});

// Runs before any query, every time the database opens.
db.on('ready', () => migrateToLenses(db));

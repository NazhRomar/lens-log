import { db, migrateToLenses } from './db';
import { planSessionRepair } from '../domain/wear';
import { cancelAll, ensurePermission } from '../platform/notifications';
import { syncReminders } from '../platform/reminders';
import { clearWidget, syncWidget } from '../platform/widget';

/** Deletes everything on this device, cancels reminders and restarts at setup. */
export async function resetAllData() {
  await cancelAll().catch(() => {});
  await clearWidget();
  db.close();
  await db.delete();
  window.location.replace('/');
}

// Every change that affects a reminder goes through here, so reminders are
// re-synced right after the database is updated.

// ---- Wear sessions ---------------------------------------------------------
// The "is a session open?" check and the write happen in ONE read-write
// transaction. IndexedDB runs overlapping read-write transactions on the same
// table one after another, so two Put ins arriving at the same moment (a
// widget tap delivered twice) can't both see "not wearing" and create two
// overlapping sessions that double the wear time.
// Only one lens can be in at a time: a session records which lens it was.

function openSessions() {
  return db.sessions.filter((s) => s.endedAt == null).toArray();
}

async function putInTx(now, lensId) {
  if ((await openSessions()).length > 0) return false;
  await db.sessions.add({ startedAt: now, endedAt: null, endedEstimated: false, lensId: lensId ?? null });
  return true;
}

async function takeOutTx(at, estimated) {
  const open = await openSessions();
  if (open.length === 0) return false;
  // Close every open session (normally exactly one).
  for (const s of open) {
    const endedAt = Math.min(Date.now(), Math.max(s.startedAt, at));
    await db.sessions.update(s.id, { endedAt, endedEstimated: estimated });
  }
  return true;
}

/** Starts a wear session now with the given lens. Does nothing if lenses are already in. */
export async function putIn(lensId) {
  const started = await db.transaction('rw', db.sessions, () => putInTx(Date.now(), lensId));
  if (!started) return;
  await ensurePermission().catch(() => false);
  await syncReminders();
}

/**
 * Ends the running wear session.
 * @param {number} [at] when the lenses came out (defaults to now; clamped between start and now)
 * @param {boolean} [estimated] true when the user filled in the time afterwards
 */
export async function takeOut(at = Date.now(), estimated = false) {
  const ended = await db.transaction('rw', db.sessions, () => takeOutTx(at, estimated));
  if (ended) await syncReminders();
}

/** Widget button: put `lensId` in if not wearing, otherwise take out — decided and written atomically. */
export async function toggleWear(lensId) {
  const result = await db.transaction('rw', db.sessions, async () => {
    if ((await openSessions()).length > 0) {
      await takeOutTx(Date.now(), false);
      return 'out';
    }
    await putInTx(Date.now(), lensId);
    return 'in';
  });
  await syncReminders();
  return result;
}

/**
 * Merges overlapping wear sessions left by the old double-tap bug, so totals
 * and history are right again. Runs at startup; does nothing when clean.
 * Returns how many duplicate sessions were removed.
 */
export async function repairSessions() {
  const removed = await db.transaction('rw', db.sessions, async () => {
    const { updates, removeIds } = planSessionRepair(await db.sessions.toArray());
    for (const u of updates) await db.sessions.update(u.id, { endedAt: u.endedAt });
    if (removeIds.length) await db.sessions.bulkDelete(removeIds);
    return removeIds.length;
  });
  if (removed) await syncReminders();
  return removed;
}

// ---- Lens sets -------------------------------------------------------------

/** Fields a lens set carries. */
function lensFields(data) {
  return {
    name: (data.name ?? '').trim() || 'Lenses',
    lensType: data.lensType ?? 'biweekly',
    replacementDays: data.replacementDays ?? 14,
    eyesLinked: data.eyesLinked ?? true,
    cosmetic: !!data.cosmetic,
    brand: data.brand ?? '',
  };
}

async function addLensTx(data) {
  const last = await db.lenses.orderBy('order').last();
  const id = await db.lenses.add({ ...lensFields(data), order: (last?.order ?? -1) + 1 });
  for (const eye of ['left', 'right']) await db.lensStock.put({ lensId: id, eye, count: 0 });
  return id;
}

/** Adds a lens set and selects it. Returns its id. */
export async function addLens(data) {
  const id = await db.transaction('rw', db.lenses, db.lensStock, db.settings, async () => {
    const newId = await addLensTx(data);
    await db.settings.update('settings', { activeLensId: newId });
    return newId;
  });
  await syncReminders();
  return id;
}

/**
 * Updates a lens set. A new schedule also applies to that lens's open
 * cycles, so fixing a wrong choice updates the countdown right away.
 */
export async function updateLens(id, changes) {
  await db.transaction('rw', db.lenses, db.cycles, async () => {
    await db.lenses.update(id, changes);
    if (changes.replacementDays) {
      await db.cycles
        .filter((c) => c.lensId === id && c.closedAt == null)
        .modify({ replacementDays: changes.replacementDays });
    }
  });
  await syncReminders();
}

/**
 * Removes a lens set (never the last one). Its open lenses are closed; past
 * lenses stay in History. If it's being worn, it's taken out first.
 */
export async function deleteLens(id) {
  await db.transaction('rw', [db.lenses, db.lensStock, db.lensRx, db.cycles, db.sessions, db.settings], async () => {
    const lenses = await db.lenses.orderBy('order').toArray();
    if (lenses.length <= 1) throw new Error('You need at least one lens.');
    const now = Date.now();
    await db.sessions.filter((s) => s.lensId === id && s.endedAt == null).modify({ endedAt: now });
    await db.cycles.filter((c) => c.lensId === id && c.closedAt == null).modify({ closedAt: now, closeReason: 'removed' });
    await db.lensStock.where('lensId').equals(id).delete();
    await db.lensRx.where('lensId').equals(id).delete();
    await db.lenses.delete(id);
    const settings = await db.settings.get('settings');
    const fallback = lenses.find((l) => l.id !== id).id;
    const changes = {};
    if (settings.activeLensId === id) changes.activeLensId = fallback;
    if (settings.widgetLensId === id) changes.widgetLensId = null;
    if (Object.keys(changes).length) await db.settings.update('settings', changes);
  });
  await syncReminders();
}

/** Chooses the lens shown on Home and Supplies (and put in with Put lenses in). */
export async function selectLens(id) {
  await db.settings.update('settings', { activeLensId: id });
  await syncWidget(); // widgets that follow the app show this lens
}

// ---- Cycles, stock, details --------------------------------------------------

/**
 * Starts new lenses for the given eyes of one lens set: closes each eye's
 * current lens, opens a new one, and takes one lens per eye from its stock.
 * @param {{lensId:number, eyes:('left'|'right')[], openedAt:number, reason?:'scheduled'|'damaged'|'lost', useStock?:boolean}} opts
 */
export async function openLenses({ lensId, eyes, openedAt, reason = 'scheduled', useStock = true }) {
  const now = Date.now();
  await db.transaction('rw', db.cycles, db.lensStock, db.lenses, async () => {
    const lens = await db.lenses.get(lensId);
    for (const eye of eyes) {
      const current = await db.cycles.filter((c) => c.lensId === lensId && c.eye === eye && c.closedAt == null).first();
      if (current) await db.cycles.update(current.id, { closedAt: now, closeReason: reason });
      await db.cycles.add({
        lensId,
        eye,
        openedAt,
        replacementDays: lens.replacementDays,
        closedAt: null,
        closeReason: null,
      });
      if (!useStock) continue;
      const stock = await db.lensStock.get([lensId, eye]);
      if (stock && stock.count > 0) await db.lensStock.put({ ...stock, count: stock.count - 1 });
    }
  });
  await ensurePermission().catch(() => false);
  await syncReminders();
}

/** Sets the spare-lens count for one eye of a lens set. */
export async function setStock(lensId, eye, count) {
  await db.lensStock.put({ lensId, eye, count: Math.max(0, count) });
  await syncWidget(); // spares show on the Supplies and Overview widgets
}

/**
 * Starts or corrects tracking of the lens case or solution bottle (shared by all lenses).
 * @param {'case'|'solution'} id
 * @param {{openedAt:number, discardAfterDays:number}} data
 */
export async function setSupply(id, { openedAt, discardAfterDays }) {
  await db.supplies.put({ id, openedAt, discardAfterDays });
  await syncReminders();
}

/**
 * Saves a lens set's prescription (or colour-lens details) for both eyes, and its brand.
 * @param {{lensId:number, left:object, right:object, brand:string}} data
 */
export async function savePrescriptions({ lensId, left, right, brand }) {
  await db.transaction('rw', db.lensRx, db.lenses, async () => {
    await db.lensRx.put({ ...left, lensId, eye: 'left' });
    await db.lensRx.put({ ...right, lensId, eye: 'right' });
    await db.lenses.update(lensId, { brand: brand.trim() });
  });
}

/**
 * Saves the onboarding answers and creates the first lens set. `onboarded`
 * is set last so Home appears with everything in place.
 * @param {{settings:object, lens:object, openedAt:number|null, stock:{left:number,right:number}}} answers
 */
export async function completeOnboarding({ settings, lens, openedAt, stock }) {
  const lensId = await db.transaction('rw', db.settings, db.lenses, db.lensStock, async () => {
    await db.settings.update('settings', settings);
    const id = await addLensTx(lens);
    await db.lensStock.put({ lensId: id, eye: 'left', count: stock.left });
    await db.lensStock.put({ lensId: id, eye: 'right', count: stock.right });
    await db.settings.update('settings', { activeLensId: id });
    return id;
  });
  if (openedAt) {
    // The lenses in your eyes are from an already-open pack, not from the spares counted in stock.
    await openLenses({ lensId, eyes: ['left', 'right'], openedAt, useStock: false });
  }
  await db.settings.update('settings', { onboarded: true });
  await syncReminders();
}

/** Re-runs the lens-set upgrade (after importing an old single-lens backup). */
export { migrateToLenses };

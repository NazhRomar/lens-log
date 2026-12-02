import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';

const DAY = 24 * 60 * 60 * 1000;

/**
 * All lens sets plus the one selected on Home / Supplies:
 * { lenses: [...], current }  — undefined while loading.
 */
export function useLensSets() {
  return useLiveQuery(async () => {
    const [settings, lenses] = await Promise.all([db.settings.get('settings'), db.lenses.orderBy('order').toArray()]);
    const current = lenses.find((l) => l.id === settings?.activeLensId) ?? lenses[0] ?? null;
    return { lenses, current };
  }, []);
}

/** Open lens cycles of one lens set, keyed by eye: { left, right }. undefined while loading. */
export function useActiveCycles(lensId) {
  return useLiveQuery(async () => {
    const open = await db.cycles.filter((c) => c.lensId === lensId && c.closedAt == null).toArray();
    return {
      left: open.find((c) => c.eye === 'left'),
      right: open.find((c) => c.eye === 'right'),
    };
  }, [lensId]);
}

/** Open cycles of every lens set: { [lensId]: { left, right } }. */
export function useAllActiveCycles() {
  return useLiveQuery(async () => {
    const out = {};
    for (const c of await db.cycles.filter((x) => x.closedAt == null).toArray()) {
      out[c.lensId] = { ...out[c.lensId], [c.eye]: c };
    }
    return out;
  }, []);
}

/** The session currently being worn, or null. undefined while loading. */
export function useActiveSession() {
  return useLiveQuery(async () => (await db.sessions.filter((s) => s.endedAt == null).first()) ?? null, []);
}

/** Sessions started in the last 2 days (enough to total up "today"). */
export function useRecentSessions() {
  return useLiveQuery(() => db.sessions.where('startedAt').above(Date.now() - 2 * DAY).toArray(), []);
}

/** { case, solution } supply rows (shared by all lenses; either may be undefined). */
export function useSupplies() {
  return useLiveQuery(async () => {
    const rows = await db.supplies.toArray();
    return Object.fromEntries(rows.map((r) => [r.id, r]));
  }, []);
}

/** { left, right } spare stock of one lens set. */
export function useStock(lensId) {
  return useLiveQuery(async () => {
    const rows = await db.lensStock.where('lensId').equals(lensId ?? -1).toArray();
    return Object.fromEntries(rows.map((r) => [r.eye, r]));
  }, [lensId]);
}

/** { left, right } prescription / details of one lens set. */
export function usePrescriptions(lensId) {
  return useLiveQuery(async () => {
    const rows = await db.lensRx.where('lensId').equals(lensId ?? -1).toArray();
    return Object.fromEntries(rows.map((r) => [r.eye, r]));
  }, [lensId]);
}

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Native-only side effects are no-ops in tests.
vi.mock('../platform/notifications', () => ({ ensurePermission: async () => true, cancelAll: async () => {} }));
vi.mock('../platform/reminders', () => ({ syncReminders: async () => {} }));
vi.mock('../platform/widget', () => ({ syncWidget: async () => {}, clearWidget: async () => {} }));

const { db } = await import('./db');
const { putIn, takeOut, toggleWear, repairSessions } = await import('./actions');
const { wornToday } = await import('../domain/wear');

const openCount = async () => (await db.sessions.toArray()).filter((s) => s.endedAt == null).length;

beforeEach(async () => {
  await db.sessions.clear();
});

describe('wear actions are safe against repeats', () => {
  it('two Put ins at the same moment create one session', async () => {
    await Promise.all([putIn(), putIn()]);
    expect(await db.sessions.count()).toBe(1);
    expect(await openCount()).toBe(1);
  });

  it('many Put ins at once still create one session', async () => {
    await Promise.all(Array.from({ length: 8 }, () => putIn()));
    expect(await db.sessions.count()).toBe(1);
  });

  it('two widget toggles at once run one after the other (in, then out)', async () => {
    const results = await Promise.all([toggleWear(), toggleWear()]);
    expect(results.sort()).toEqual(['in', 'out']);
    expect(await db.sessions.count()).toBe(1);
    expect(await openCount()).toBe(0);
  });

  it('Take out closes every open session', async () => {
    const now = Date.now();
    await db.sessions.bulkAdd([
      { startedAt: now - 60_000, endedAt: null },
      { startedAt: now - 60_000, endedAt: null },
    ]);
    await takeOut();
    expect(await openCount()).toBe(0);
  });

  it('a full in/out cycle records the real time, not double', async () => {
    const start = Date.now() - 6 * 60 * 60 * 1000;
    await db.sessions.add({ startedAt: start, endedAt: null });
    await Promise.all([takeOut(), takeOut()]);
    const total = wornToday(await db.sessions.toArray(), Date.now());
    const expected = Date.now() - Math.max(start, new Date().setHours(0, 0, 0, 0));
    expect(Math.abs(total - expected)).toBeLessThan(1000);
  });
});

describe('repairSessions', () => {
  it('merges duplicates saved by the old bug', async () => {
    const t = Date.now() - 10 * 60_000;
    await db.sessions.bulkAdd([
      { startedAt: t - 600_000, endedAt: t - 400_000 },
      { startedAt: t, endedAt: t + 286_000 },
      { startedAt: t, endedAt: t + 323_000 },
    ]);
    expect(await repairSessions()).toBe(1);
    const rows = await db.sessions.orderBy('startedAt').toArray();
    expect(rows).toHaveLength(2);
    expect(rows[1].endedAt).toBe(t + 323_000);
    expect(await repairSessions()).toBe(0); // second run changes nothing
  });
});

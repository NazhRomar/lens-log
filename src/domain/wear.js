import { addDays, startOfDay } from 'date-fns';

const HOUR = 60 * 60 * 1000;

/** Milliseconds a session has run (up to now if still open). */
export function sessionDuration(session, now) {
  const end = session.endedAt ?? now;
  return Math.max(0, end - session.startedAt);
}

/**
 * Time covered by the sessions inside [from, to). Overlapping sessions are
 * counted once (union of intervals), so a duplicated session can never
 * double the total.
 */
export function wornBetween(sessions, from, to, now) {
  const spans = sessions
    .map((s) => [Math.max(s.startedAt, from), Math.min(s.endedAt ?? now, to)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let total = 0;
  let curStart = null;
  let curEnd = null;
  for (const [a, b] of spans) {
    if (curEnd === null || a > curEnd) {
      if (curEnd !== null) total += curEnd - curStart;
      curStart = a;
      curEnd = b;
    } else if (b > curEnd) {
      curEnd = b;
    }
  }
  if (curEnd !== null) total += curEnd - curStart;
  return total;
}

/** Total wear time today, counting only the part of each session after midnight. */
export function wornToday(sessions, now) {
  return wornBetween(sessions, startOfDay(now).getTime(), now, now);
}

/** Wear time within one calendar day; sessions crossing midnight are split between days. */
export function wornOnDay(sessions, day, now) {
  const start = startOfDay(day).getTime();
  return wornBetween(sessions, start, Math.min(addDays(start, 1).getTime(), now), now);
}

/**
 * Finds sessions that overlap (e.g. two "Put in"s logged for the same tap)
 * and merges each overlapping group into its earliest session.
 * Returns { updates: [{id, endedAt}], removeIds: [id] } — empty when clean.
 * A merged group stays open if any session in it is still open.
 */
export function planSessionRepair(sessions) {
  const sorted = [...sessions].sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
  const updates = [];
  const removeIds = [];
  let keep = null;
  let keepEnd = null; // null = open
  let changed = false;

  const flush = () => {
    if (keep && changed) updates.push({ id: keep.id, endedAt: keepEnd });
  };

  for (const s of sorted) {
    const end = s.endedAt ?? null;
    const overlaps = keep && (keepEnd === null || s.startedAt < keepEnd);
    if (overlaps) {
      removeIds.push(s.id);
      if (keepEnd !== null && (end === null || end > keepEnd)) keepEnd = end;
      changed = true;
    } else {
      flush();
      keep = s;
      keepEnd = end;
      changed = false;
    }
  }
  flush();
  return { updates, removeIds };
}

/** 'ok' | 'near' (within 1h of max) | 'over' */
export function wearState(ms, maxHours) {
  if (ms >= maxHours * HOUR) return 'over';
  if (ms >= (maxHours - 1) * HOUR) return 'near';
  return 'ok';
}

/**
 * True when an open session has run well past the max (by `graceHours`):
 * the user probably took the lenses out and forgot to log it, or slept in them.
 */
export function isLikelyForgotten(session, now, maxHours, graceHours = 4) {
  return !session.endedAt && now - session.startedAt > (maxHours + graceHours) * HOUR;
}

export { HOUR };

/** "6h 42m" */
export function formatDuration(ms) {
  const totalMin = Math.floor(Math.max(0, ms) / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

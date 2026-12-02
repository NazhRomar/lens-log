import { addDays, setHours, setMinutes, startOfDay } from 'date-fns';
import { syncWidget } from './widget';
import { db } from '../db/db';
import { cycleStatus, sameSchedule } from '../domain/cycles';
import { supplyStatus } from '../domain/supplies';
import { HOUR, wornBetween } from '../domain/wear';
import { ACTIONS, IDS, REPLACEMENT_ID_BASE, cancel, cancelRange, schedule } from './notifications';
import { isNative } from './native';

const DUE_AT = { hour: 7, minute: 30 }; // morning of the replacement day
const SOON_AT = { hour: 20, minute: 0 }; // evening before

function atTime(day, { hour, minute }) {
  return setMinutes(setHours(startOfDay(day), hour), minute);
}

/** Notification ids for one lens set's replacement reminders (k: 0 left/both due, 1 right due, 2 left/both soon, 3 right soon). */
const replacementId = (lensId, k) => REPLACEMENT_ID_BASE + lensId * 4 + k;

/** Replacement reminders for every lens set: due morning and the evening before. */
async function syncReplacement(now) {
  // Clear all of them first: lens sets may have been removed or rescheduled.
  await cancel(IDS.replaceLeft, IDS.replaceRight, IDS.replaceLeftSoon, IDS.replaceRightSoon); // pre-0.5 ids
  await cancelRange(REPLACEMENT_ID_BASE, REPLACEMENT_ID_BASE + 1_000_000);

  const lenses = await db.lenses.toArray();
  const open = await db.cycles.filter((c) => c.closedAt == null).toArray();
  const named = lenses.length > 1; // name the lens in the text only when there are several

  for (const lens of lenses) {
    if (lens.replacementDays <= 1) continue; // daily lenses: nothing to count down
    const left = open.find((c) => c.lensId === lens.id && c.eye === 'left');
    const right = open.find((c) => c.lensId === lens.id && c.eye === 'right');
    const prefix = named ? `${lens.name} ` : '';

    // One notification for both eyes when they share a schedule, otherwise one per eye.
    const groups = sameSchedule(left, right)
      ? [{ cycle: left, k: [0, 2], what: `${prefix}lenses`, both: true }]
      : [
          left && { cycle: left, k: [0, 2], what: `${prefix}left lens` },
          right && { cycle: right, k: [1, 3], what: `${prefix}right lens` },
        ].filter(Boolean);

    for (const { cycle, k, what, both } of groups) {
      const { replaceBy } = cycleStatus(cycle, now);
      await schedule({
        id: replacementId(lens.id, k[0]),
        at: atTime(replaceBy, DUE_AT),
        title: `New ${what} today`,
        body: both ? 'They’re due. Open a fresh pair for both eyes.' : `It’s due. Open a fresh one.`,
        actionTypeId: ACTIONS.replace,
        extra: { lensId: lens.id },
      });
      if (lens.replacementDays > 2) {
        await schedule({
          id: replacementId(lens.id, k[1]),
          at: atTime(addDays(replaceBy, -1), SOON_AT),
          title: `New ${what} tomorrow`,
          body: 'Make sure you have a fresh pack ready.',
          extra: { lensId: lens.id },
        });
      }
    }
  }
}

/**
 * Wear reminders count the whole day: time already worn in earlier sessions
 * today is subtracted from the limit for the session that is running now.
 */
async function syncWear(settings, now) {
  await cancel(IDS.wearNear, IDS.wearMax, IDS.bedtime);
  const active = await db.sessions.filter((s) => s.endedAt == null).first();
  if (!active) return;

  const max = settings.maxWearHours;
  const dayStart = startOfDay(active.startedAt).getTime();
  const earlier = await db.sessions
    .where('startedAt')
    .between(dayStart - 24 * HOUR, active.startedAt)
    .filter((s) => s.id !== active.id && s.endedAt != null)
    .toArray();
  // Only time before this session started, so nothing is counted twice.
  const wornEarlier = wornBetween(earlier, dayStart, Math.max(dayStart, active.startedAt), now);
  const limitAt = active.startedAt + max * HOUR - wornEarlier;

  await schedule({
    id: IDS.wearNear,
    at: limitAt - HOUR,
    title: '1 hour of wear left',
    body: `You've worn your lenses for ${max - 1} hours today.`,
    actionTypeId: ACTIONS.wear,
  });
  await schedule({
    id: IDS.wearMax,
    at: limitAt,
    title: 'Time to take your lenses out',
    body: `You've reached your ${max}-hour limit for today.`,
    actionTypeId: ACTIONS.wear,
  });

  if (settings.bedtimeReminder) {
    const [h, m] = settings.bedtimeReminder.split(':').map(Number);
    let at = atTime(now, { hour: h, minute: m });
    if (at.getTime() <= now) at = addDays(at, 1);
    await schedule({
      id: IDS.bedtime,
      at,
      title: 'Lenses still in',
      body: 'Take your lenses out before you go to sleep.',
      actionTypeId: ACTIONS.wear,
    });
  }
}

const SUPPLY_AT = { hour: 9, minute: 0 };
const SUPPLY_TEXT = {
  case: { id: IDS.caseReplace, title: 'Time for a new lens case', body: 'Your lens case is due for replacement.' },
  solution: {
    id: IDS.solutionDiscard,
    title: 'Time for fresh solution',
    body: 'Your solution bottle has been open too long. Open a new one.',
  },
};

async function syncSupplies(now) {
  await cancel(IDS.caseReplace, IDS.solutionDiscard);
  for (const supply of await db.supplies.toArray()) {
    const text = SUPPLY_TEXT[supply.id];
    if (!text) continue;
    await schedule({ ...text, at: atTime(supplyStatus(supply, now).replaceBy, SUPPLY_AT) });
  }
}

/**
 * Rebuilds every scheduled reminder (and the home-screen widget) from what is
 * in the database. Safe to call any time; never throws (a failed reminder must
 * not break the app).
 */
export async function syncReminders() {
  if (!isNative) return;
  // Widgets first: they must never wait on (or be blocked by) the notification plugin.
  await syncWidget();
  try {
    const settings = await db.settings.get('settings');
    if (!settings) return;
    const now = Date.now();
    await syncReplacement(now);
    await syncWear(settings, now);
    await syncSupplies(now);
  } catch (err) {
    console.warn('Could not schedule reminders', err);
  }
}

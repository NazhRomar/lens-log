import { registerPlugin } from '@capacitor/core';
import { addDays, startOfDay } from 'date-fns';
import { db } from '../db/db';
import { cycleStatus, sameSchedule } from '../domain/cycles';
import { isLowStock } from '../domain/supplies';
import { wornBetween } from '../domain/wear';
import { isNative } from './native';

// Native side: android/app/src/main/java/com/nazhromar/lenslog/
//   WidgetBridgePlugin.java (receives this), WidgetData.java (reads it),
//   LensLogWidget / WearWidget / RingWidget / SuppliesWidget / OverviewWidget.
const WidgetBridge = registerPlugin('WidgetBridge');

const EYE_LABEL = { left: 'Left eye', right: 'Right eye' };
const NONE = -1;

function supplyDue(supply) {
  return supply ? startOfDay(addDays(supply.openedAt, supply.discardAfterDays)).getTime() : NONE;
}

/**
 * Which lens set the widgets show and put in: the one chosen in Settings, or
 * (Follow the app) the lens being worn, otherwise the one selected on Home.
 */
export function resolveWidgetLens(settings, lenses, activeSession) {
  const byId = (id) => lenses.find((l) => l.id === id);
  return (
    byId(settings?.widgetLensId) ??
    (activeSession ? byId(activeSession.lensId) : null) ??
    byId(settings?.activeLensId) ??
    lenses[0] ??
    null
  );
}

/** The lens id the widget's Put in button should log. */
export async function widgetLensId() {
  const [settings, lenses, active] = await Promise.all([
    db.settings.get('settings'),
    db.lenses.orderBy('order').toArray(),
    db.sessions.filter((s) => s.endedAt == null).first(),
  ]);
  return resolveWidgetLens(settings, lenses, active)?.id ?? null;
}

/**
 * Sends the home-screen widgets what they need. They get dates and numbers,
 * not finished text, so they can recount days after midnight and run a live
 * wear clock without the app open.
 */
export async function syncWidget() {
  if (!isNative) return;
  try {
    const now = Date.now();
    const today = startOfDay(now).getTime();
    const settings = await db.settings.get('settings');
    const lenses = await db.lenses.orderBy('order').toArray();
    const active = await db.sessions.filter((s) => s.endedAt == null).first();
    const lens = resolveWidgetLens(settings, lenses, active);
    const open = await db.cycles.filter((c) => c.closedAt == null && c.lensId === lens?.id).toArray();
    const ended = await db.sessions
      .where('startedAt')
      .above(today - 24 * 60 * 60 * 1000)
      .filter((s) => s.endedAt != null)
      .toArray();
    const supplies = Object.fromEntries((await db.supplies.toArray()).map((s) => [s.id, s]));
    const stock = Object.fromEntries(
      (await db.lensStock.where('lensId').equals(lens?.id ?? -1).toArray()).map((s) => [s.eye, s]),
    );
    const left = open.find((c) => c.eye === 'left');
    const right = open.find((c) => c.eye === 'right');

    // Countdown: both eyes together, or whichever eye is due first.
    let shown = null;
    let eyeLabel = '';
    if (sameSchedule(left, right)) {
      shown = left;
      eyeLabel = 'Both eyes';
    } else {
      shown = [left, right].filter(Boolean).sort(
        (a, b) => cycleStatus(a, now).replaceBy - cycleStatus(b, now).replaceBy,
      )[0];
      if (shown) eyeLabel = EYE_LABEL[shown.eye];
    }

    const days = lens?.replacementDays ?? 14;
    const stockLeft = stock.left?.count ?? 0;
    const stockRight = stock.right?.count ?? 0;

    await WidgetBridge.update({
      replaceBy: shown ? startOfDay(cycleStatus(shown, now).replaceBy).getTime() : NONE,
      totalDays: shown ? shown.replacementDays : days,
      eyeLabel,
      // Only named when there are several lens sets; otherwise the widgets look as before.
      lensName: lenses.length > 1 && lens ? lens.name : '',
      daily: lens?.lensType === 'daily',
      wearingSince: active ? active.startedAt : NONE,
      // Earlier today = before the running session starts, so the widget's
      // live clock (earlier + running) can never count the same time twice.
      wornEarlierMs: wornBetween(ended, today, active ? Math.max(today, active.startedAt) : now, now),
      wornDay: today,
      maxHours: settings?.maxWearHours ?? 10,
      caseDue: supplyDue(supplies.case),
      solutionDue: supplyDue(supplies.solution),
      stockLeft,
      stockRight,
      lowLeft: isLowStock({ count: stockLeft }, days),
      lowRight: isLowStock({ count: stockRight }, days),
    });
  } catch (err) {
    console.warn('Could not update widgets', err);
  }
}

export const WIDGET_TYPES = [
  { type: 'countdown', name: 'Countdown', size: '2×1', about: 'Days until new lenses, and whether they are in' },
  { type: 'wear', name: 'Wear timer', size: '2×1', about: "Today's wear time, live, with a Put in / Take out button" },
  { type: 'ring', name: 'Days left', size: '1×1', about: 'Just the countdown ring' },
  { type: 'supplies', name: 'Supplies', size: '2×1', about: 'Case, solution and spare lenses' },
  { type: 'overview', name: 'Overview', size: '4×2', about: 'Everything in one' },
];

/** Asks the launcher to add a widget (Android shows its own prompt). Throws with a message if it can't. */
export async function pinWidget(type) {
  await syncWidget();
  await WidgetBridge.pinWidget({ type });
}

/** Empties the widgets (after "Reset all data"). */
export async function clearWidget() {
  if (!isNative) return;
  await WidgetBridge.clear().catch(() => {});
}

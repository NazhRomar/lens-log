import { describe, expect, it } from 'vitest';
import { planSessionRepair, wornBetween, wornOnDay, wornToday } from './wear';

const H = 60 * 60 * 1000;
const M = 60 * 1000;
const day = new Date(2026, 10, 20).getTime(); // local midnight, Nov 20 2026
const at = (h, m = 0) => day + h * H + m * M;

describe('wear totals', () => {
  it('adds separate sessions', () => {
    const sessions = [
      { startedAt: at(7), endedAt: at(10) },
      { startedAt: at(12), endedAt: at(15) },
    ];
    expect(wornToday(sessions, at(20))).toBe(6 * H);
  });

  it('counts a duplicated session once (the widget double-tap bug)', () => {
    const sessions = [
      { startedAt: at(9), endedAt: at(15) },
      { startedAt: at(9), endedAt: at(15) }, // duplicate
    ];
    expect(wornToday(sessions, at(20))).toBe(6 * H); // not 12h
  });

  it('counts partly overlapping sessions as their union', () => {
    const sessions = [
      { startedAt: at(9), endedAt: at(12) },
      { startedAt: at(11), endedAt: at(14) },
    ];
    expect(wornToday(sessions, at(20))).toBe(5 * H);
  });

  it('counts two open duplicates once, up to now', () => {
    const sessions = [
      { startedAt: at(9), endedAt: null },
      { startedAt: at(9), endedAt: null },
    ];
    expect(wornToday(sessions, at(15))).toBe(6 * H);
  });

  it('splits a session across midnight', () => {
    const sessions = [{ startedAt: at(22), endedAt: at(25) }]; // 10 PM to 1 AM
    expect(wornOnDay(sessions, day, at(30))).toBe(2 * H);
    expect(wornOnDay(sessions, day + 24 * H, at(30))).toBe(1 * H);
  });

  it('only counts the window asked for', () => {
    const sessions = [{ startedAt: at(8), endedAt: at(12) }];
    expect(wornBetween(sessions, at(10), at(11), at(20))).toBe(1 * H);
  });
});

describe('session repair', () => {
  it('leaves clean history alone', () => {
    const sessions = [
      { id: 1, startedAt: at(7), endedAt: at(10) },
      { id: 2, startedAt: at(12), endedAt: at(15) },
    ];
    expect(planSessionRepair(sessions)).toEqual({ updates: [], removeIds: [] });
  });

  it('merges an exact duplicate into the first one', () => {
    const sessions = [
      { id: 2, startedAt: at(17, 37), endedAt: at(17, 41) },
      { id: 3, startedAt: at(17, 37), endedAt: at(17, 42) },
    ];
    expect(planSessionRepair(sessions)).toEqual({
      updates: [{ id: 2, endedAt: at(17, 42) }],
      removeIds: [3],
    });
  });

  it('keeps the merged session open if any duplicate is still open', () => {
    const sessions = [
      { id: 5, startedAt: at(9), endedAt: at(10) },
      { id: 6, startedAt: at(9), endedAt: null },
    ];
    expect(planSessionRepair(sessions)).toEqual({ updates: [{ id: 5, endedAt: null }], removeIds: [6] });
  });

  it('merges a chain of overlaps and keeps later separate sessions', () => {
    const sessions = [
      { id: 1, startedAt: at(8), endedAt: at(10) },
      { id: 2, startedAt: at(9), endedAt: at(11) },
      { id: 3, startedAt: at(10, 30), endedAt: at(12) },
      { id: 4, startedAt: at(14), endedAt: at(16) },
    ];
    expect(planSessionRepair(sessions)).toEqual({ updates: [{ id: 1, endedAt: at(12) }], removeIds: [2, 3] });
  });
});

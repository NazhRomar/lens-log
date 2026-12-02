import { describe, expect, it } from 'vitest';
import { TOPICS, getTopic, guideSections, topicSteps } from './content';
import { ILLUSTRATIONS } from './illustrations';

const titles = (settings) =>
  guideSections(settings).map((s) => `${s.title}: ${s.topics.map((t) => t.id).join(', ')}`);

describe('guide content', () => {
  it('every topic has a unique id, a summary and at least one step', () => {
    const ids = TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOPICS) {
      expect(t.summary, t.id).toBeTruthy();
      expect(t.steps.length, t.id).toBeGreaterThan(0);
      for (const s of t.steps) {
        expect(s.title, t.id).toBeTruthy();
        expect(s.body, `${t.id}: ${s.title}`).toBeTruthy();
      }
    }
  });

  it('every illustration a step names exists', () => {
    for (const t of TOPICS) for (const s of t.steps) if (s.art) expect(ILLUSTRATIONS[s.art], s.art).toBeDefined();
  });

  it('pages the app links to exist', () => {
    for (const id of ['red-flags', 'putting-in', 'sleep', 'storing', 'common']) expect(getTopic(id), id).toBeDefined();
  });

  it('monthly lenses: pack opening is its own section, storage guide shown', () => {
    expect(titles({ lensType: 'monthly', replacementDays: 30 })).toEqual([
      'Daily routine: before-you-start, putting-in, taking-out, cleaning',
      'Every month: opening-pack',
      'Safety: sleep, never, inside-out, makeup',
      'Good to know: storing, common',
    ]);
  });

  it('daily lenses: no cleaning or storage topics, pack opening is daily', () => {
    expect(titles({ lensType: 'daily', replacementDays: 1 })).toEqual([
      'Daily routine: before-you-start, opening-pack, putting-in, taking-out',
      'Safety: sleep, never, inside-out, makeup',
      'Good to know: common',
    ]);
  });

  it('yearly colour lenses: own section title and the colour lens topic', () => {
    expect(titles({ lensType: 'yearly', replacementDays: 365, cosmetic: true })).toEqual([
      'Daily routine: before-you-start, putting-in, taking-out, cleaning',
      'Every year: opening-pack',
      'Safety: sleep, never, inside-out, makeup',
      'Good to know: storing, cosmetic, common',
    ]);
  });

  it('colour lenses get colour wording, not power wording', () => {
    const steps = (s) => topicSteps(getTopic('opening-pack'), s).map((x) => x.body);
    expect(steps({ cosmetic: true })[0]).toMatch(/colour/);
    expect(steps({ cosmetic: false })[0]).toMatch(/power/);
    const common = (s) => topicSteps(getTopic('common'), s).map((x) => x.title);
    expect(common({ cosmetic: true })).not.toContain('Lenses and glasses prescriptions differ');
    expect(common({ cosmetic: false })).toContain('Lenses and glasses prescriptions differ');
  });
});

import { describe, expect, it } from 'vitest';
import { createLinkGate } from './linkGate';

const TOGGLE = 'com.nazhromar.lenslog://wear/toggle';

describe('createLinkGate', () => {
  it('lets the first tap through and drops the duplicate delivery', () => {
    let now = 1000;
    const allow = createLinkGate(3000, () => now);
    expect(allow(TOGGLE)).toBe(true); // launch link
    now += 40;
    expect(allow(TOGGLE)).toBe(false); // retained appUrlOpen for the same tap
  });

  it('allows the next tap after the window', () => {
    let now = 0;
    const allow = createLinkGate(3000, () => now);
    expect(allow(TOGGLE)).toBe(true);
    now += 3500;
    expect(allow(TOGGLE)).toBe(true);
  });

  it('does not block a different link', () => {
    const allow = createLinkGate(3000, () => 0);
    expect(allow(TOGGLE)).toBe(true);
    expect(allow('com.nazhromar.lenslog://open/supplies')).toBe(true);
  });
});

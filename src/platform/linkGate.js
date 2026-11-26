/**
 * Lets a deep link through once, then ignores the same link for `windowMs`.
 *
 * Android can deliver one widget tap twice on a cold start (as the launch
 * link AND as a retained appUrlOpen event), and a double-tap does the same.
 * Handling both used to toggle wear twice / create two overlapping sessions.
 */
export function createLinkGate(windowMs = 3000, clock = () => Date.now()) {
  let last = { url: null, at: -Infinity };
  return function allow(url) {
    const now = clock();
    if (last.url === url && now - last.at < windowMs) return false;
    last = { url, at: now };
    return true;
  };
}

// Fixed-window rate limiter kept in memory. Keys (client IPs) are never logged or persisted,
// and the map is cleared every window so it can't grow without bound.

export class RateLimiter {
  private counts = new Map<string, number>();
  private windowStart: number;
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;

  constructor(limit: number, windowMs = 60_000, maxKeys = 50_000, now = Date.now) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.now = now;
    this.windowStart = now();
  }

  /** True if the request is allowed. */
  hit(key: string): boolean {
    const t = this.now();
    if (t - this.windowStart >= this.windowMs) {
      this.counts.clear();
      this.windowStart = t;
    }
    const n = this.counts.get(key) ?? 0;
    if (n === 0 && this.counts.size >= this.maxKeys) return false; // under a flood, refuse new keys
    if (n >= this.limit) return false;
    this.counts.set(key, n + 1);
    return true;
  }
}

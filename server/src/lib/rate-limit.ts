/**
 * Tiny in-memory sliding-window limiter. Best effort only: on serverless every instance keeps its own
 * counters, so this slows down casual abuse but is not a hard guarantee.
 */
export function createRateLimiter(opts: { limit: number; windowMs: number; now?: () => number }) {
  const now = opts.now ?? Date.now;
  const hits = new Map<string, number[]>();
  return {
    /** Returns true if the request is allowed (and records it), false if the limit is exceeded. */
    allow(key: string): boolean {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((x) => t - x < opts.windowMs);
      if (recent.length >= opts.limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      // Keep the map from growing without bound.
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < opts.windowMs)) hits.delete(k);
      return true;
    },
  };
}

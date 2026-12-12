import type { Sender, SendResult } from './apns.ts';
import type { DeviceStore, Platform } from './store.ts';

export interface SchedulerOptions {
  intervalMinutes: number;
  staleDays: number;
  batchSize?: number;
  concurrency?: number;
  now?: () => number;
  random?: () => number;
  log?: (msg: string) => void;
}

export type Senders = Partial<Record<Platform, Sender>>;

const MIN = 60_000;

export interface RunStats { ok: number; unregistered: number; retry: number; skipped: number; pruned: number }

/** One pass: prune stale devices, then nudge everything that's due (up to batchSize). */
export async function runOnce(store: DeviceStore, senders: Senders, opts: SchedulerOptions): Promise<RunStats> {
  const now = (opts.now ?? Date.now)();
  const random = opts.random ?? Math.random;
  const interval = opts.intervalMinutes * MIN;
  const stats: RunStats = { ok: 0, unregistered: 0, retry: 0, skipped: 0, pruned: 0 };

  stats.pruned = store.pruneStale(now - opts.staleDays * 24 * 60 * MIN);

  const devices = store.due(now, opts.batchSize ?? 500);
  let next = 0;
  const worker = async () => {
    while (next < devices.length) {
      const d = devices[next++]!;
      const sender = senders[d.platform];
      if (!sender) {
        // Platform not configured yet: check again next interval.
        store.markFailed(d.token, now + interval);
        stats.skipped++;
        continue;
      }
      let result: SendResult;
      try {
        result = await sender.send(d.token);
      } catch {
        result = 'retry';
      }
      stats[result]++;
      if (result === 'ok') {
        // +/- 10% jitter so devices registered together don't stay in lockstep.
        store.markNudged(d.token, now, now + Math.round(interval * (0.9 + 0.2 * random())));
      } else if (result === 'unregistered') {
        store.remove(d.token);
      } else {
        // Back off 2, 4, 8 ... minutes, capped at the interval.
        const backoff = Math.min(interval, 2 * MIN * 2 ** Math.min(d.failures, 10));
        store.markFailed(d.token, now + backoff);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 20, devices.length) }, worker));
  return stats;
}

/** Runs a pass every minute. Returns a stop function that resolves once the current pass ends. */
export function startScheduler(store: DeviceStore, senders: Senders, opts: SchedulerOptions): () => Promise<void> {
  const log = opts.log ?? ((m) => console.log(m));
  let running: Promise<void> | null = null;
  const tick = () => {
    if (running) return; // previous pass still going
    running = runOnce(store, senders, opts)
      .then((s) => {
        if (s.ok + s.unregistered + s.retry + s.skipped + s.pruned > 0) {
          log(`nudge pass: ok=${s.ok} unregistered=${s.unregistered} retry=${s.retry} skipped=${s.skipped} pruned=${s.pruned}`);
        }
      })
      .catch((e: unknown) => log(`nudge pass failed: ${e instanceof Error ? e.message : 'unknown error'}`))
      .finally(() => { running = null; });
  };
  const timer = setInterval(tick, MIN);
  tick();
  return async () => {
    clearInterval(timer);
    await running;
  };
}

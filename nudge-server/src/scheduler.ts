import type { DeviceStore } from './store.ts';

/** Every minute, nudges devices that are due, in small batches with jitter. */
export function startScheduler(_store: DeviceStore, _intervalMinutes: number): () => void {
  // TODO: setInterval loop -> store.due(...) -> sendApnsNudge / sendFcmNudge
  //       -> markNudged(ok tokens), remove(unregistered tokens). Return a stop function.
  throw new Error('TODO: startScheduler');
}

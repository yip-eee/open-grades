// Entry point: loads config from env, opens the store, starts HTTP and the nudge scheduler.
import { createServer } from 'node:http';
import { ApnsSender } from './apns.ts';
import { loadConfig } from './config.ts';
import { FcmSender } from './fcm.ts';
import { createHandler } from './http.ts';
import { startScheduler, type Senders } from './scheduler.ts';
import { openStore } from './store.ts';

const config = loadConfig();
const store = openStore(config.dbPath);
const expirySeconds = config.intervalMinutes * 60;

const senders: Senders = {};
if (config.apns) senders.ios = new ApnsSender(config.apns, { expirySeconds });
if (config.fcm) senders.android = new FcmSender(config.fcm, { priority: config.fcmPriority, ttlSeconds: expirySeconds });
if (!senders.ios) console.warn('APNs not configured: iOS devices will register but not be nudged');
if (!senders.android) console.warn('FCM not configured: Android devices will register but not be nudged');

const server = createServer(createHandler(store, config));
server.requestTimeout = 10_000;
server.headersTimeout = 5_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 50;

const stopScheduler = startScheduler(store, senders, {
  intervalMinutes: config.intervalMinutes,
  staleDays: config.staleDays,
});

server.listen(config.port, config.host, () => console.log(`nudge server listening on ${config.host}:${config.port}`));

let stopping = false;
async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  server.close();
  await stopScheduler();
  senders.ios?.close();
  senders.android?.close();
  store.close();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

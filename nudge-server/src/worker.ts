// Cloudflare Worker entry: the HTTP API for the app, plus a cron trigger (every minute) that
// sends the silent pushes. No always-on server needed.
import type { Env } from './env.ts';
import { handle } from './http.ts';
import { runOnce } from './scheduler.ts';

interface ExecutionContext {
  waitUntil(p: Promise<unknown>): void;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env);
    } catch (e) {
      console.error('request failed:', e instanceof Error ? e.name : 'unknown');
      return new Response('error', { status: 500, headers: { 'cache-control': 'no-store' } });
    }
  },

  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runOnce(env).then((s) => {
        if (s.ok + s.unregistered + s.retry + s.skipped + s.pruned > 0) {
          console.log(`nudge pass: ok=${s.ok} unregistered=${s.unregistered} retry=${s.retry} skipped=${s.skipped} pruned=${s.pruned}`);
        }
      }),
    );
  },
};

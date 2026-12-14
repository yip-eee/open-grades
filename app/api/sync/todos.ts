// Vercel function: to-do sync (push changes, pull what other devices changed). See src/server/.
import { handleSync, json } from '../../src/server/sync-handlers';
import { neonStore } from '../../src/server/todo-db';

export function POST(request: Request): Promise<Response> {
  const url = process.env.DATABASE_URL;
  if (!url) return Promise.resolve(json(500, { error: 'not-configured' }));
  return handleSync(request, { secret: process.env.SYNC_SECRET, store: () => neonStore(url), fetch });
}

export function GET(): Response {
  return json(405, { error: 'method' });
}

// Vercel function: proves which student a device belongs to and returns a sync token.
// See src/server/sync-auth.ts. Never log the request: it carries portal session cookies.
import { handleLink, json } from '../../src/server/sync-handlers';
import { neonStore } from '../../src/server/todo-db';

export function POST(request: Request): Promise<Response> {
  return handleLink(request, {
    secret: process.env.SYNC_SECRET,
    store: () => neonStore(process.env.DATABASE_URL ?? ''),
    fetch,
  });
}

export function GET(): Response {
  return json(405, { error: 'method' });
}

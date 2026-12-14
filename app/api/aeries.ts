// Vercel serverless function: relays the web app's requests to a school's Aeries portal.
// See src/core/portal-proxy.ts for the rules (Aeries hosts only, nothing logged or stored).
// Never add console.log of the request or response here: they contain passwords and grades.
import { MAX_REQUEST_BYTES, parseRelayRequest, relay, RelayError } from '../src/core/portal-proxy';

const NO_STORE = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: NO_STORE });
}

export async function POST(request: Request): Promise<Response> {
  // Only this site's own pages may use the relay.
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) return json(403, { error: 'origin' });

  const raw = await request.text();
  if (raw.length > MAX_REQUEST_BYTES) return json(413, { error: 'too-large' });
  try {
    const req = parseRelayRequest(JSON.parse(raw));
    return json(200, await relay(req, fetch));
  } catch (e) {
    if (e instanceof RelayError) return json(e.httpStatus, { error: e.code });
    return json(400, { error: 'bad-request' });
  }
}

export function GET(): Response {
  return json(405, { error: 'method' });
}

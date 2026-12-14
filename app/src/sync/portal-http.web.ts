// Web version: portal requests go through /api/aeries (see core/portal-proxy.ts), and the portal's
// session cookies live in this tab's memory only.
import { createRelayClient, type HttpClient } from '@/core/http';

const jar: { current: Record<string, Record<string, string>> } = { current: {} };

export function portalHttp(timeoutMs?: number): HttpClient {
  return createRelayClient('/api/aeries', jar, timeoutMs ? timeoutMs + 10_000 : undefined);
}

export function resetPortalSession(): void {
  jar.current = {};
}

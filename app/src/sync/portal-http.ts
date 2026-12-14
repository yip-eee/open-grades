// The HTTP client portal requests use. Phones call the school's portal directly; the web version
// (portal-http.web.ts) goes through our relay instead.
import { createFetchClient, type HttpClient } from '@/core/http';

export function portalHttp(timeoutMs?: number): HttpClient {
  return createFetchClient(timeoutMs);
}

/** Forgets the portal session (web only; phones use the system cookie store). */
export function resetPortalSession(): void {}

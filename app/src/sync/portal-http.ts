// The HTTP client portal requests use. Phones call the school's portal directly; the web version
// (portal-http.web.ts) goes through our relay instead.
import { createFetchClient, type HttpClient } from '@/core/http';

export function portalHttp(timeoutMs?: number): HttpClient {
  return createFetchClient(timeoutMs);
}

/** Forgets the portal session (web only; phones use the system cookie store). */
export function resetPortalSession(): void {}

/**
 * The portal's session cookies on this phone, as cookie jars to try in order (plain sign-in
 * requests first, then the Google / Microsoft web view). Used only by to-do sync to prove who is
 * signed in; empty when the native module is missing (older builds).
 */
export async function portalCookieJars(baseUrl: string): Promise<Record<string, Record<string, string>>[]> {
  const { getPortalCookies } = await import('../../modules/portal-cookies');
  const host = new URL(baseUrl).host.toLowerCase();
  const { http, web } = await getPortalCookies(baseUrl);
  return [http, web].filter((c) => Object.keys(c).length).map((c) => ({ [host]: c }));
}

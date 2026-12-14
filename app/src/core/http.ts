// Minimal HTTP abstraction so adapters can be tested with a fake client.
// In the app, React Native's fetch keeps cookies in the native cookie store, so a portal session
// survives app restarts until the portal expires it.
// Note: RN fetch always follows redirects, so check `url` (the final URL) instead of a 302.

export interface HttpResponse {
  status: number;
  url: string; // final URL after redirects
  text(): Promise<string>;
}

export interface HttpClient {
  get(url: string, headers?: Record<string, string>): Promise<HttpResponse>;
  postForm(url: string, form: Record<string, string>, headers?: Record<string, string>): Promise<HttpResponse>;
  postJson(url: string, body: unknown, headers?: Record<string, string>): Promise<HttpResponse>;
}

export class NetworkError extends Error {}

const USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

export function createFetchClient(timeoutMs = 20_000, fetchImpl: typeof fetch = fetch): HttpClient {
  async function send(url: string, init: RequestInit): Promise<HttpResponse> {
    if (!url.startsWith('https://')) throw new NetworkError('Only https portals are allowed');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        ...init,
        credentials: 'include',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': USER_AGENT, ...(init.headers as Record<string, string>) },
      });
      const body = await res.text();
      return { status: res.status, url: res.url || url, text: async () => body };
    } catch (e) {
      throw new NetworkError(e instanceof Error ? e.message : String(e));
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    get: (url, headers) => send(url, { method: 'GET', headers }),
    postForm: (url, form, headers) =>
      send(url, {
        method: 'POST',
        body: new URLSearchParams(form).toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
      }),
    postJson: (url, body, headers) =>
      send(url, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
      }),
  };
}

/**
 * Web version: browsers can't call Aeries portals directly, so every request goes through our
 * relay (api/aeries.ts, see core/portal-proxy.ts). The portal's cookies are kept in `jar`, in this
 * tab's memory only, and sent back with each request so the portal session carries on.
 */
export function createRelayClient(
  endpoint: string,
  jar: { current: Record<string, Record<string, string>> },
  timeoutMs = 30_000,
  fetchImpl: typeof fetch = fetch,
): HttpClient {
  async function send(url: string, method: 'GET' | 'POST', body?: string, contentType?: string): Promise<HttpResponse> {
    if (!url.startsWith('https://')) throw new NetworkError('Only https portals are allowed');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, method, body, contentType, jar: jar.current }),
        signal: controller.signal,
      });
      if (!res.ok) throw new NetworkError(`relay ${res.status}`);
      const out = (await res.json()) as { status: number; url: string; body: string; jar: Record<string, Record<string, string>> };
      jar.current = out.jar ?? {};
      return { status: out.status, url: out.url, text: async () => out.body };
    } catch (e) {
      if (e instanceof NetworkError) throw e;
      throw new NetworkError(e instanceof Error ? e.message : String(e));
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    get: (url) => send(url, 'GET'),
    postForm: (url, form) => send(url, 'POST', new URLSearchParams(form).toString(), 'application/x-www-form-urlencoded'),
    postJson: (url, body) => send(url, 'POST', JSON.stringify(body), 'application/json; charset=utf-8'),
  };
}

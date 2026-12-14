import { describe, expect, it } from 'vitest';
import { createRelayClient } from './http';
import { allowedPortalUrl, cleanJar, parseRelayRequest, relay, RelayError, storeSetCookies, type CookieJar } from './portal-proxy';

function res(status: number, body = '', headers: Record<string, string | string[]> = {}): Response {
  const h = new Headers();
  for (const [k, v] of Object.entries(headers)) for (const one of [v].flat()) h.append(k, one);
  return new Response(status >= 300 && status < 400 ? null : body, { status, headers: h });
}

describe('allowedPortalUrl', () => {
  it('allows https Aeries portals only', () => {
    expect(allowedPortalUrl('https://fjuhsd.aeries.net/student/LoginParent.aspx')).not.toBeNull();
    expect(allowedPortalUrl('https://x.asp.aeries.net/student')).not.toBeNull();
    for (const bad of [
      'http://fjuhsd.aeries.net/student',
      'https://aeries.net/',
      'https://.aeries.net/',
      'https://evil.com/?x=.aeries.net',
      'https://fjuhsd.aeries.net.evil.com/',
      'https://user:pw@fjuhsd.aeries.net/',
      'https://fjuhsd.aeries.net:8443/',
      'https://169.254.169.254/',
      'not a url',
    ]) {
      expect(allowedPortalUrl(bad), bad).toBeNull();
    }
  });
});

describe('parseRelayRequest', () => {
  it('rejects odd shapes', () => {
    expect(() => parseRelayRequest(null)).toThrow(RelayError);
    expect(() => parseRelayRequest({ url: 'https://a.aeries.net/', method: 'DELETE' })).toThrow(RelayError);
    expect(() => parseRelayRequest({ url: 'https://a.aeries.net/', method: 'GET', body: 'x' })).toThrow(RelayError);
    expect(() => parseRelayRequest({ url: 'https://a.aeries.net/', method: 'POST', contentType: 'text/xml' })).toThrow(RelayError);
  });
  it('drops cookies for other hosts and bad cookie names', () => {
    const jar = cleanJar({ 'a.aeries.net': { ok: '1', 'bad name': '2', inj: 'x;y' }, 'evil.com': { s: '1' } });
    expect(jar).toEqual({ 'a.aeries.net': { ok: '1' } });
  });
});

describe('storeSetCookies', () => {
  it('adds, replaces and expires cookies', () => {
    const jar: CookieJar = { 'a.aeries.net': { old: '1', gone: '1' } };
    storeSetCookies(jar, 'a.aeries.net', ['ASP.NET_SessionId=abc; path=/; HttpOnly', 'old=2', 'gone=; Max-Age=0']);
    expect(jar['a.aeries.net']).toEqual({ old: '2', 'ASP.NET_SessionId': 'abc' });
  });
});

describe('relay', () => {
  it('refuses hosts outside Aeries', async () => {
    await expect(relay({ url: 'https://example.com/', method: 'GET' }, async () => res(200))).rejects.toMatchObject({ code: 'host-not-allowed' });
  });

  it('follows Aeries redirects with cookies, POST becomes GET after a 302', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (calls.length === 1) return res(302, '', { location: '/student/Dashboard.aspx', 'set-cookie': ['s=1; path=/', 't=2'] });
      return res(200, 'dashboard');
    };
    const out = await relay(
      { url: 'https://a.aeries.net/student/LoginParent.aspx', method: 'POST', body: 'u=1', contentType: 'application/x-www-form-urlencoded' },
      fetchImpl,
    );
    expect(out).toMatchObject({ status: 200, url: 'https://a.aeries.net/student/Dashboard.aspx', body: 'dashboard' });
    expect(out.jar['a.aeries.net']).toEqual({ s: '1', t: '2' });
    expect(calls[1].init.method).toBe('GET');
    expect(calls[1].init.body).toBeUndefined();
    expect((calls[1].init.headers as Record<string, string>).Cookie).toBe('s=1; t=2');
    expect(calls.every((c) => c.init.redirect === 'manual')).toBe(true);
  });

  it('stops at a redirect that leaves Aeries without fetching it', async () => {
    let n = 0;
    const out = await relay({ url: 'https://a.aeries.net/student/', method: 'GET' }, async () => {
      n++;
      return res(302, '', { location: 'https://accounts.google.com/o/oauth2' });
    });
    expect(n).toBe(1);
    expect(out).toMatchObject({ status: 302, url: 'https://accounts.google.com/o/oauth2', body: '' });
  });

  it('gives up on redirect loops', async () => {
    await expect(
      relay({ url: 'https://a.aeries.net/x', method: 'GET' }, async () => res(302, '', { location: '/x' })),
    ).rejects.toMatchObject({ code: 'too-many-redirects' });
  });
});

describe('createRelayClient', () => {
  it('sends requests through the relay and keeps the cookie jar between calls', async () => {
    const jar = { current: {} as CookieJar };
    const bodies: unknown[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ status: 200, url: 'https://a.aeries.net/final', body: 'ok', jar: { 'a.aeries.net': { s: String(bodies.length) } } }));
    }) as typeof fetch;
    const client = createRelayClient('/api/aeries', jar, 5000, fetchImpl);
    const first = await client.postForm('https://a.aeries.net/login', { u: 'me' });
    expect(first.url).toBe('https://a.aeries.net/final');
    expect(await first.text()).toBe('ok');
    await client.get('https://a.aeries.net/next');
    expect(bodies[0]).toMatchObject({ method: 'POST', body: 'u=me', contentType: 'application/x-www-form-urlencoded', jar: {} });
    expect(bodies[1]).toMatchObject({ method: 'GET', jar: { 'a.aeries.net': { s: '1' } } });
  });

  it('turns relay errors into NetworkError', async () => {
    const client = createRelayClient('/api/aeries', { current: {} }, 5000, (async () => new Response('{}', { status: 403 })) as typeof fetch);
    await expect(client.get('https://a.aeries.net/')).rejects.toThrow('relay 403');
  });
});

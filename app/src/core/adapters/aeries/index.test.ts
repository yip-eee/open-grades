import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HttpClient, HttpResponse } from '../../http';
import { LoginError } from '../../portal';
import { AeriesAdapter, portalErrorText } from './index';
import { portalUrls, resolvePortalLink, isPortalUrl, isAllowedWebViewUrl } from './urls';

const BASE = 'https://school.aeries.net/student';
const fixture = (name: string) => readFileSync(path.join(__dirname, '__fixtures__', name), 'utf8');
const summary = fixture('class-summary.json');

type Route = (method: string, url: string, body?: unknown) => { url?: string; status?: number; body: string } | undefined;

function fakeHttp(route: Route) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const respond = (method: string, url: string, body?: unknown): HttpResponse => {
    calls.push({ method, url, body });
    const r = route(method, url, body) ?? { status: 404, body: 'not found' };
    return { status: r.status ?? 200, url: r.url ?? url, text: async () => r.body };
  };
  const http: HttpClient = {
    get: async (url) => respond('GET', url),
    postForm: async (url, form) => respond('POST', url, form),
    postJson: async (url, body) => respond('POSTJSON', url, body),
  };
  return { http, calls };
}

const district = { id: 'x', name: 'X', portal: 'aeries' as const, baseUrl: BASE };

describe('aeries urls', () => {
  it('builds every portal URL from the base', () => {
    const u = portalUrls(`${BASE}/`);
    expect(u.login).toBe(`${BASE}/LoginParent.aspx`);
    expect(u.classSummary).toBe(`${BASE}/Widgets/ClassSummary/GetClassSummary?IsProfile=True`);
    expect(() => portalUrls('http://school.aeries.net/student')).toThrow();
  });

  it('resolves escaped relative links and checks the host', () => {
    const url = resolvePortalLink(BASE, 'Widgets/ClassSummary/RedirectToGradebook?GradebookNumber=1&amp;Term=F');
    expect(url).toBe(`${BASE}/Widgets/ClassSummary/RedirectToGradebook?GradebookNumber=1&Term=F`);
    expect(isPortalUrl(BASE, url)).toBe(true);
    expect(isPortalUrl(BASE, 'https://evil.example.com/student')).toBe(false);
    expect(isPortalUrl(BASE, url.replace('https:', 'http:'))).toBe(false);
  });

  it('only lets sign-in web views load https pages and blank frames', () => {
    expect(isAllowedWebViewUrl(`${BASE}/LoginParent.aspx`)).toBe(true);
    expect(isAllowedWebViewUrl('https://accounts.google.com/o/oauth2/auth')).toBe(true);
    expect(isAllowedWebViewUrl('about:blank')).toBe(true);
    for (const bad of ['http://school.aeries.net/student', 'javascript:alert(1)', 'file:///etc/passwd', 'intent://x#Intent;end', 'data:text/html,hi', 'not a url']) {
      expect(isAllowedWebViewUrl(bad)).toBe(false);
    }
  });
});

describe('AeriesAdapter', () => {
  it('signs in with a password and reports success when the portal leaves the login page', async () => {
    const { http, calls } = fakeHttp((method, url) => {
      if (method === 'GET' && url.endsWith('LoginParent.aspx')) return { body: '<form></form>' };
      if (method === 'POST') return { url: `${BASE}/Dashboard.aspx`, body: 'dashboard' };
    });
    await new AeriesAdapter(district, http).login({ kind: 'password', username: 'a@b.com', password: 'pw' });
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toMatchObject({ portalAccountUsername: 'a@b.com', portalAccountPassword: 'pw', checkCookiesEnabled: 'true' });
  });

  it('throws LoginError for a wrong password', async () => {
    const { http } = fakeHttp((method) =>
      method === 'POST' ? { url: `${BASE}/LoginParent.aspx`, body: 'The Username or Password entered are incorrect.' } : { body: '' },
    );
    await expect(
      new AeriesAdapter(district, http).login({ kind: 'password', username: 'a', password: 'b' }),
    ).rejects.toThrow(new LoginError('bad-password'));
  });

  it("passes on the portal's own error text and spots locked accounts", async () => {
    const page = (msg: string) => `<span id="errorMessage" class="error" data-pw-error="You must enter a password!">${msg}</span>`;
    expect(portalErrorText(page('The Username or Password entered are incorrect. Try again with Valid Credentials.'))).toBe(
      'The Username or Password entered are incorrect. Try again with Valid Credentials.',
    );
    expect(portalErrorText(page(''))).toBeUndefined();
    const { http } = fakeHttp((method) =>
      method === 'POST' ? { url: `${BASE}/LoginParent.aspx`, body: page('This account has been locked. Contact your school.') } : { body: '' },
    );
    const err = await new AeriesAdapter(district, http).login({ kind: 'password', username: 'a', password: 'b' }).catch((e) => e);
    expect(err).toBeInstanceOf(LoginError);
    expect(err.message).toBe('locked');
    expect(err.portalMessage).toBe('This account has been locked. Contact your school.');
  });

  it('opens the dashboard and asks again when the first class list is empty', async () => {
    let asked = 0;
    const { http, calls } = fakeHttp((_m, url) => {
      if (url.includes('GetClassSummary')) return { body: asked++ === 0 ? '[]' : summary };
      if (url.endsWith('Dashboard.aspx')) return { body: 'dashboard' };
      return { body: '' };
    });
    const data = await new AeriesAdapter(district, http).fetchAll();
    expect(calls.some((c) => c.url.endsWith('Dashboard.aspx'))).toBe(true);
    expect(data.classes.length).toBeGreaterThan(0);
  });

  it('refuses to sign in SSO accounts without a web view', async () => {
    const { http } = fakeHttp(() => ({ body: '' }));
    await expect(new AeriesAdapter(district, http).login({ kind: 'sso', username: 'a' })).rejects.toBeInstanceOf(LoginError);
  });

  it('reads the sign-in method for an email', async () => {
    const { http } = fakeHttp((_m, url) => (url.endsWith('GetIDPFromDomain') ? { body: '{"d":"OIDC"}' } : undefined));
    expect(await new AeriesAdapter(district, http).signInMethod('a@school.org')).toBe('sso');
  });

  it('treats a redirect to the login page as an expired session', async () => {
    const { http } = fakeHttp(() => ({ url: `${BASE}/LoginParent.aspx?page=x`, body: '<html>' }));
    const a = new AeriesAdapter(district, http);
    expect(await a.isSessionValid()).toBe(false);
    await expect(a.fetchAll()).rejects.toBeInstanceOf(LoginError);
  });

  it('fetches classes and every gradebook in one refresh', async () => {
    const pages = ['gradebook-points.html', 'gradebook-weighted.html', 'gradebook-extras.html'];
    const { http, calls } = fakeHttp((method, url) => {
      if (url.includes('GetClassSummary')) return { body: summary };
      const n = /GradebookNumber=(\d+)/.exec(url)?.[1];
      if (method === 'GET' && n) return { url: `${BASE}/GradebookDetails.aspx`, body: fixture(pages[Number(n) % 3]) };
    });
    const data = await new AeriesAdapter(district, http).fetchAll();
    expect(data.classes).toHaveLength(7);
    expect(data.terms[0]).toEqual({ id: 'F', name: 'Fall', current: true });
    expect(Object.keys(data.details)).toHaveLength(7);
    expect(data.failedClassIds).toEqual([]);
    expect(data.details[data.classes[0].id].assignments.length).toBeGreaterThan(0);
    // Gradebook requests go to the portal's own host only
    expect(calls.every((c) => c.url.startsWith(BASE))).toBe(true);
  });

  it('keeps going when one gradebook page fails to parse', async () => {
    const { http } = fakeHttp((_m, url) => {
      if (url.includes('GetClassSummary')) return { body: summary };
      if (url.includes('GradebookNumber=1000001')) return { body: '<html>maintenance</html>' };
      if (url.includes('RedirectToGradebook')) return { body: fixture('gradebook-points.html') };
    });
    const data = await new AeriesAdapter(district, http).fetchAll();
    expect(data.failedClassIds).toHaveLength(1);
    expect(Object.keys(data.details)).toHaveLength(6);
  });
});

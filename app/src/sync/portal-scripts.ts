// JavaScript that runs inside the portal web view. Each script reports back with
// window.ReactNativeWebView.postMessage(JSON.stringify(message)).
//
// Every message carries a per-session nonce that only our injected scripts know. On iOS the message
// bridge is reachable from every frame, so a frame inside a portal page could otherwise post fake
// grades or a fake sign-in. Scripts are injected into the main frame only, and the nonce lives in
// their closure, so other frames can't read it.
import { portalUrls } from '@/core/adapters/aeries/urls';

export type PortalMessage =
  | { type: 'credentials'; username: string; password: string | null } // password null = SSO account
  | { type: 'summary'; text: string }
  | { type: 'gradebook'; gradebookId: string; html: string }
  | { type: 'attendance'; html: string }
  | { type: 'login-failed'; reason: string }
  | { type: 'error'; where: string; message: string }
  | { type: 'done' };

const TYPES = new Set(['credentials', 'summary', 'gradebook', 'attendance', 'login-failed', 'error', 'done']);

/** A fresh nonce for one web view session (hex, 128 bits). */
export function newNonce(randomBytes: (n: number) => Uint8Array): string {
  return Array.from(randomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** JS for a send() that stamps the nonce on each message. */
function sender(nonce: string): string {
  return `function send(m) { m.n = ${JSON.stringify(nonce)}; window.ReactNativeWebView.postMessage(JSON.stringify(m)); }`;
}

/** Our message, or null for anything else: bad JSON, an unknown type, or a missing or wrong nonce. */
export function parsePortalMessage(data: string, nonce: string): PortalMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const { n, ...msg } = m as { n?: unknown; type?: unknown };
  if (typeof n !== 'string' || n.length < 32 || n !== nonce) return null;
  if (typeof msg.type !== 'string' || !TYPES.has(msg.type)) return null;
  return msg as PortalMessage;
}

/**
 * Watches the Aeries sign-in form and sends the username (and password, for Aeries accounts) to the
 * app when the person presses Sign In, so the app can keep them signed in. Nothing is sent anywhere else.
 */
export function captureLoginScript(nonce: string): string {
  return `
(function () {
  if (window.__ogCapture) return; window.__ogCapture = true;
  ${sender(nonce)}
  function grab() {
    var u = document.querySelector('input[name=portalAccountUsername]');
    var p = document.querySelector('input[name=portalAccountPassword]');
    if (!u || !u.value) return;
    var passwordShown = p && p.offsetParent !== null && p.value;
    send({ type: 'credentials', username: u.value.trim(), password: passwordShown ? p.value : null });
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('button[name=submit]');
    if (t) grab();
  }, true);
  document.addEventListener('submit', grab, true);
})();
true;
`;
}

/** Fills in the saved sign-in and presses Sign In (password accounts) or Continue (SSO accounts). */
export function autoLoginScript(nonce: string, username: string, password: string | null): string {
  // JSON.stringify makes the values safe to embed as JS string literals.
  return `
(function () {
  ${sender(nonce)}
  var tries = 0;
  function step() {
    tries++;
    var u = document.querySelector('input[name=portalAccountUsername]');
    var p = document.querySelector('input[name=portalAccountPassword]');
    var next = document.getElementById('next');
    var submit = document.querySelector('button[name=submit]');
    var err = document.getElementById('errorMessage');
    if (err && err.offsetParent !== null && err.textContent.trim()) { send({ type: 'login-failed', reason: 'rejected' }); return; }
    if (!u || !submit) { if (tries < 40) setTimeout(step, 250); else send({ type: 'login-failed', reason: 'no-form' }); return; }
    if (u.value !== ${JSON.stringify(username)}) {
      u.value = ${JSON.stringify(username)};
      u.dispatchEvent(new Event('input', { bubbles: true }));
      if (next) next.click();
      setTimeout(step, 600);
      return;
    }
    var pw = ${JSON.stringify(password)};
    if (pw !== null) {
      if (!p || p.offsetParent === null) { if (tries < 40) setTimeout(step, 250); else send({ type: 'login-failed', reason: 'no-password-box' }); return; }
      p.value = pw;
      p.dispatchEvent(new Event('input', { bubbles: true }));
    }
    submit.click();
  }
  step();
})();
true;
`;
}

/** Fetches the class summary and every class's gradebook page with the signed-in cookies. */
export function fetchAllScript(nonce: string, baseUrl: string): string {
  const { base, classSummary, attendance } = portalUrls(baseUrl);
  return `
(async function () {
  ${sender(nonce)}
  try {
    const res = await fetch(${JSON.stringify(classSummary)} + '&_=' + Date.now(), { credentials: 'include' });
    const text = await res.text();
    if (res.url.indexOf('LoginParent') >= 0 || text.trim()[0] !== '[') { send({ type: 'login-failed', reason: 'expired' }); return; }
    send({ type: 'summary', text });
    const rows = JSON.parse(text);
    for (const row of rows) {
      const m = /href="([^"]+)"/.exec(row.Gradebook || '');
      if (!m) continue;
      const url = new URL(m[1].replace(/&amp;/g, '&'), ${JSON.stringify(base + '/')});
      if (url.host !== location.host) continue;
      const gb = /GradebookNumber=(\\d+)/.exec(url.search);
      try {
        const html = await (await fetch(url.toString(), { credentials: 'include' })).text();
        send({ type: 'gradebook', gradebookId: gb ? gb[1] : '', html });
      } catch (e) {
        send({ type: 'error', where: 'gradebook', message: String(e) });
      }
    }
    try {
      const att = await fetch(${JSON.stringify(attendance)}, { credentials: 'include' });
      if (att.url.indexOf('LoginParent') < 0) send({ type: 'attendance', html: await att.text() });
    } catch (e) {
      send({ type: 'error', where: 'attendance', message: String(e) });
    }
    send({ type: 'done' });
  } catch (e) {
    send({ type: 'error', where: 'summary', message: String(e) });
  }
})();
true;
`;
}

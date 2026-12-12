import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { autoLoginScript, captureLoginScript, fetchAllScript, newNonce, parsePortalMessage } from './portal-scripts';

const nonce = newNonce((n) => new Uint8Array(randomBytes(n)));

describe('portal web view messages', () => {
  it('makes a 128-bit hex nonce, different each time', () => {
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(newNonce((n) => new Uint8Array(randomBytes(n)))).not.toBe(nonce);
  });

  it('accepts only messages stamped with this session nonce', () => {
    const ok = JSON.stringify({ type: 'summary', text: '[]', n: nonce });
    expect(parsePortalMessage(ok, nonce)).toEqual({ type: 'summary', text: '[]' });
    expect(parsePortalMessage(JSON.stringify({ type: 'summary', text: '[]' }), nonce)).toBeNull(); // no nonce (e.g. an iframe)
    expect(parsePortalMessage(JSON.stringify({ type: 'summary', text: '[]', n: 'f'.repeat(32) }), nonce)).toBeNull();
    expect(parsePortalMessage(JSON.stringify({ type: 'evil', n: nonce }), nonce)).toBeNull();
    expect(parsePortalMessage('not json', nonce)).toBeNull();
    expect(parsePortalMessage('null', nonce)).toBeNull();
    expect(parsePortalMessage(JSON.stringify({ type: 'done', n: '' }), '')).toBeNull(); // never an empty nonce
  });

  it('stamps the nonce from every injected script, and the scripts parse', () => {
    const scripts = [
      captureLoginScript(nonce),
      autoLoginScript(nonce, 'kid@school.org', 'p"w\'</script>'),
      fetchAllScript(nonce, 'https://school.aeries.net/student'),
    ];
    for (const js of scripts) {
      expect(js).toContain(`m.n = ${JSON.stringify(nonce)}`);
      expect(() => new Function(js)).not.toThrow();
    }
  });
});

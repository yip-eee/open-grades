// Minimal JWT signing with node:crypto (no dependencies).
import { createSign } from 'node:crypto';

const b64url = (v: string | Buffer) => Buffer.from(v).toString('base64url');

export function signJwt(
  alg: 'ES256' | 'RS256',
  header: Record<string, string>,
  claims: Record<string, string | number>,
  privateKeyPem: string,
): string {
  const input = `${b64url(JSON.stringify({ alg, typ: 'JWT', ...header }))}.${b64url(JSON.stringify(claims))}`;
  const signer = createSign('SHA256');
  signer.update(input);
  // ES256 JWTs use the raw r||s signature, not DER.
  const sig = alg === 'ES256'
    ? signer.sign({ key: privateKeyPem, dsaEncoding: 'ieee-p1363' })
    : signer.sign(privateKeyPem);
  return `${input}.${b64url(sig)}`;
}

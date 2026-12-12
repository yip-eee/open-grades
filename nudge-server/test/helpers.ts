import { generateKeyPairSync } from 'node:crypto';

export function ecKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey };
}

export function rsaKey() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey };
}

export const IOS_TOKEN = 'a'.repeat(64);
export const ANDROID_TOKEN = 'fGcM_token:' + 'x'.repeat(140);

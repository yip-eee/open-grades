// JS side of the local module that reads the school portal's session cookies (see README.md).
// Missing on web and in builds made before the module existed: then it returns no cookies.
import { requireOptionalNativeModule } from 'expo';

type Jar = Record<string, string>;

interface PortalCookiesNative {
  get(url: string): Promise<{ http: Jar; web: Jar }>;
}

const native = requireOptionalNativeModule<PortalCookiesNative>('PortalCookies');

export const hasPortalCookies = native != null;

/** The cookies the app holds for this portal URL, from plain requests (http) and the web view (web). */
export async function getPortalCookies(url: string): Promise<{ http: Jar; web: Jar }> {
  if (!native) return { http: {}, web: {} };
  try {
    return await native.get(url);
  } catch {
    return { http: {}, web: {} };
  }
}

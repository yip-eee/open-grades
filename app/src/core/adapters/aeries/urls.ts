// Every Aeries student portal uses the same paths under its base URL (e.g. https://x.aeries.net/student).

export interface PortalUrls {
  base: string;
  login: string;
  dashboard: string;
  idp: string; // tells whether an email signs in with a password ("Aeries") or SSO ("OIDC")
  classSummary: string;
  attendance: string;
}

export function portalUrls(baseUrl: string): PortalUrls {
  const base = baseUrl.replace(/\/+$/, '');
  if (!/^https:\/\/[^/]+/i.test(base)) throw new Error('Portal URL must start with https://');
  return {
    base,
    login: `${base}/LoginParent.aspx`,
    dashboard: `${base}/Dashboard.aspx`,
    idp: `${base}/GeneralFunctions.asmx/GetIDPFromDomain`,
    classSummary: `${base}/Widgets/ClassSummary/GetClassSummary?IsProfile=True`,
    attendance: `${base}/Attendance.aspx`,
  };
}

/** Absolute URL for a link found in a portal page (they are relative to the base, and HTML-escaped). */
export function resolvePortalLink(baseUrl: string, href: string): string {
  const clean = href.replace(/&amp;/g, '&');
  return new URL(clean, `${baseUrl.replace(/\/+$/, '')}/`).toString();
}

/** True when the URL is on the portal's own host (used to trust messages and links). */
export function isPortalUrl(baseUrl: string, url: string): boolean {
  try {
    return new URL(url).host.toLowerCase() === new URL(baseUrl).host.toLowerCase();
  } catch {
    return false;
  }
}

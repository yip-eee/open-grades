import type { HttpClient } from '../../http';
import { LoginError, ParseError, type PortalAdapter } from '../../portal';
import type { Assignment, AttendanceRecord, AttendanceTotals, Category, Credentials, District, SchoolClass, Term } from '../../types';
import { parseAttendancePage } from './attendance';
import { parseClassSummary, parseGradebookDetails, parseRecentAttendance, termCodeOf } from './parse';
import { isPortalUrl, portalUrls, resolvePortalLink, type PortalUrls } from './urls';

/*
 * Aeries student portal adapter (plain HTTPS, no web view). Used for:
 *  - signing in again with a saved Aeries password when the session cookie expires
 *  - background refresh (no UI is available there)
 * Google / Microsoft (OIDC) accounts can't sign in here: the app runs those in a hidden web view.
 *
 * Endpoints, relative to district.baseUrl (checked on a real portal, Dec 2026):
 *   GET  LoginParent.aspx                    login page (sets cookies)
 *   POST GeneralFunctions.asmx/GetIDPFromDomain  {"EM": email} -> {"d": "Aeries" | "OIDC" | ...}
 *   POST LoginParent.aspx                    form: checkCookiesEnabled, portalAccountUsername, portalAccountPassword
 *                                            success = redirected away from LoginParent.aspx
 *   GET  Widgets/ClassSummary/GetClassSummary?IsProfile=True   JSON array of classes
 *   GET  Widgets/ClassSummary/RedirectToGradebook?...          -> GradebookDetails.aspx (assignments)
 */

export type SignInMethod = 'password' | 'sso' | 'unknown';

export interface PortalData {
  terms: Term[];
  classes: SchoolClass[];
  details: Record<string, { assignments: Assignment[]; categories: Category[] }>;
  failedClassIds: string[];
  /** dates = school days the portal reported; their marks replace any older ones. */
  attendance: { records: AttendanceRecord[]; dates: string[]; totals?: AttendanceTotals };
}

export class AeriesAdapter implements PortalAdapter {
  private urls: PortalUrls;
  private gradebookLinks = new Map<string, string>(); // class id -> details page URL

  constructor(
    readonly district: District,
    private http: HttpClient,
  ) {
    this.urls = portalUrls(district.baseUrl);
  }

  /** Asks the portal how this email signs in. */
  async signInMethod(email: string): Promise<SignInMethod> {
    const res = await this.http.postJson(this.urls.idp, { EM: email });
    try {
      const d = (JSON.parse(await res.text()) as { d?: string }).d;
      if (d === 'Aeries') return 'password';
      if (d === 'OIDC') return 'sso';
      return d ? 'sso' : 'unknown';
    } catch {
      return 'unknown';
    }
  }

  async login(credentials: Credentials): Promise<void> {
    if (credentials.kind !== 'password') throw new LoginError('sso');
    await this.http.get(this.urls.login); // picks up the session cookie
    const res = await this.http.postForm(this.urls.login, {
      checkCookiesEnabled: 'true',
      portalAccountUsername: credentials.username,
      portalAccountPassword: credentials.password,
      portalAccountUsernameLabel: '',
      'g-recaptcha-request-token': '',
      submit: '',
    });
    if (/LoginParent\.aspx/i.test(res.url) || !isPortalUrl(this.urls.base, res.url)) {
      const html = await res.text();
      const shown = portalErrorText(html);
      // The portal shows "The Username or Password entered are incorrect" for bad passwords.
      if (/incorrect|invalid/i.test(shown ?? html)) throw new LoginError('bad-password', shown);
      if (shown && /lock|disabled|deactivat|too many|suspend/i.test(shown)) throw new LoginError('locked', shown);
      throw new LoginError('rejected', shown);
    }
  }

  async isSessionValid(): Promise<boolean> {
    try {
      return (await this.fetchSummaryJson()) !== null;
    } catch {
      return false;
    }
  }

  async listTerms(): Promise<Term[]> {
    const json = await this.requireSummary();
    const code = termCodeOf(json) ?? '';
    return [{ id: code, name: termName(code), current: true }];
  }

  async getClasses(termId?: string): Promise<SchoolClass[]> {
    const json = await this.requireSummary();
    return parseClassSummary(json, termId ?? termCodeOf(json) ?? '');
  }

  async getAssignments(classId: string): Promise<Assignment[]> {
    return (await this.getDetails(classId)).assignments;
  }

  async getDetails(classId: string): Promise<{ assignments: Assignment[]; categories: Category[] }> {
    const url = this.gradebookLinks.get(classId);
    if (!url) throw new ParseError('aeries.gradebook.no-link');
    const res = await this.http.get(url);
    if (/LoginParent\.aspx/i.test(res.url)) throw new LoginError('expired');
    return parseGradebookDetails(await res.text(), classId);
  }

  /** Everything for one refresh: classes plus each class's assignments (one request per class). */
  async fetchAll(): Promise<PortalData> {
    let json = await this.requireSummary();
    // Right after signing in, Aeries can answer with an empty list until a portal page has been
    // opened in the session (it picks the student then). Open the dashboard and ask again once.
    if (Array.isArray(json) && json.length === 0) {
      await this.http.get(this.urls.dashboard);
      json = await this.requireSummary();
    }
    const termId = termCodeOf(json) ?? '';
    const classes = parseClassSummary(json, termId);
    const details: PortalData['details'] = {};
    const failedClassIds: string[] = [];
    // One at a time: Aeries remembers the "current gradebook" in the session.
    for (const c of classes) {
      try {
        details[c.id] = await this.getDetails(c.id);
      } catch (e) {
        if (e instanceof LoginError) throw e;
        failedClassIds.push(c.id);
      }
    }
    // The full attendance page covers the whole year; the summary only has the last 5 days.
    let attendance: PortalData['attendance'] = parseRecentAttendance(json);
    try {
      attendance = await this.getAttendancePage(classes);
    } catch (e) {
      if (e instanceof LoginError) throw e;
    }
    return {
      terms: [{ id: termId, name: termName(termId), current: true }],
      classes,
      details,
      failedClassIds,
      attendance,
    };
  }

  /** Attendance.aspx: every school day this year, plus the year totals. */
  async getAttendancePage(classes: SchoolClass[]): Promise<PortalData['attendance']> {
    const res = await this.http.get(this.urls.attendance);
    if (/LoginParent\.aspx/i.test(res.url)) throw new LoginError('expired');
    const page = parseAttendancePage(await res.text(), { classes });
    return { records: page.records, dates: page.dates, totals: page.totals };
  }

  private async requireSummary(): Promise<unknown> {
    const json = await this.fetchSummaryJson();
    if (json === null) throw new LoginError('expired');
    return json;
  }

  /** The class summary JSON, or null when the session has expired (the portal sends the login page). */
  private async fetchSummaryJson(): Promise<unknown | null> {
    const res = await this.http.get(`${this.urls.classSummary}&_=${Date.now()}`, { Accept: 'application/json' });
    if (/LoginParent\.aspx/i.test(res.url) || res.status === 401 || res.status === 403) return null;
    const text = (await res.text()).trim();
    if (!text.startsWith('[')) return null;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ParseError('aeries.summary.bad-json');
    }
    this.rememberGradebookLinks(json);
    return json;
  }

  private rememberGradebookLinks(json: unknown) {
    if (!Array.isArray(json)) return;
    const classes = parseClassSummary(json, '');
    json.forEach((row, i) => {
      const href = /href="([^"]+)"/.exec(String((row as { Gradebook?: string }).Gradebook ?? ''))?.[1];
      if (!href || !classes[i]) return;
      const url = resolvePortalLink(this.urls.base, href);
      if (isPortalUrl(this.urls.base, url)) this.gradebookLinks.set(classes[i].id, url);
    });
  }
}

/** The text of the portal's error box on the sign-in page, if it shows one. */
export function portalErrorText(html: string): string | undefined {
  const m = /<[^>]+id="errorMessage"[^>]*>([^<]*)</i.exec(html);
  const text = m?.[1].replace(/&nbsp;|\s+/g, ' ').trim();
  return text || undefined;
}

/** "F" -> "Fall". Unknown codes are shown as they are. */
export function termName(code: string): string {
  const names: Record<string, string> = { F: 'Fall', S: 'Spring', W: 'Winter', Y: 'Year' };
  return names[code.toUpperCase()] ?? (code || 'Current term');
}

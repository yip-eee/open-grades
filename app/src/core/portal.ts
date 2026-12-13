import type { Assignment, AttendanceRecord, Credentials, District, SchoolClass, ScheduleEntry, Term } from './types';

/** Thrown when the portal rejects the login. The UI should ask the user to sign in again. */
export class LoginError extends Error {
  /** The portal's own error text, when it showed one (e.g. "The Username or Password entered are incorrect."). */
  constructor(message: string, public portalMessage?: string) {
    super(message);
  }
}
/** Thrown when a page no longer looks like we expect. Report the code, never the HTML. */
export class ParseError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}

/**
 * Every portal system (Aeries, Home Access Center, ...) implements this.
 * Adapters must be pure TypeScript: no React Native imports, so they run in Vitest.
 */
export interface PortalAdapter {
  readonly district: District;
  login(credentials: Credentials): Promise<void>;
  isSessionValid(): Promise<boolean>;
  listTerms(): Promise<Term[]>;
  getClasses(termId?: string): Promise<SchoolClass[]>;
  getAssignments(classId: string): Promise<Assignment[]>;
  getSchedule?(): Promise<ScheduleEntry[]>;
  getAttendance?(): Promise<AttendanceRecord[]>;
}

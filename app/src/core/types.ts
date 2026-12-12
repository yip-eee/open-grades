// Normalized data model shared by every portal adapter, the database and the UI.
// Adapters convert whatever their portal returns into these types.

export type PortalKind = 'aeries'; // add 'hac' | 'infinite-campus' | ... as adapters land

export interface District {
  id: string; // stable slug you choose, e.g. "fjuhsd"
  name: string;
  portal: PortalKind;
  baseUrl: string; // e.g. https://mystudent.fjuhsd.org/student
  ssoOnly?: boolean; // true when the district forces Google/Microsoft sign-in
}

export type Credentials =
  | { kind: 'password'; username: string; password: string } // Aeries account: we can sign in again by ourselves
  | { kind: 'sso'; username: string }; // Google / Microsoft (OIDC): re-sign-in runs in a hidden web view

export interface Term {
  id: string;
  name: string; // "Fall Semester", "Q2"
  current: boolean;
}

export interface Category {
  name: string;
  weight: number | null; // percent of grade, null when the class is points-based
  points: number;
  maxPoints: number;
}

export interface Assignment {
  id: string; // portal id if available, otherwise a hash of name + due date
  classId: string;
  name: string;
  category: string;
  points: number | null; // null = not graded yet
  maxPoints: number | null;
  dueDate?: string; // ISO date
  gradedDate?: string;
  gradingComplete: boolean;
  missing?: boolean;
  excused?: boolean; // teacher excused it: counts toward nothing
  extraCredit?: boolean; // points add to the earned side only; maxPoints ignored
  comment?: string;
}

export type GradeTrend = 'up' | 'down' | 'same';

// Aeries source keys refer to one item of the GetClassSummary JSON array.
export interface SchoolClass {
  id: string; // stable across refreshes. Aeries: `${SchoolNumber}-${CourseNumber}-${SectionNumber}`
  termId: string; // Aeries: the Term= value inside the Gradebook link, e.g. "F"
  name: string; // Aeries: CourseName
  teacher?: string; // Aeries: TeacherName
  teacherEmail?: string; // not in the class summary; filled when a portal page lists it
  period?: string; // Aeries: PeriodTitle ("0", "1", ...)
  room?: string; // Aeries: RoomNumber
  letter?: string; // "A-". Aeries: CurrentMark; undefined when blank (no grade yet)
  percent?: number; // 91.4. Aeries: Percent (a string); can go over 100 with extra credit
  missingCount?: number; // Aeries: NumMissingAssignments
  trend?: GradeTrend; // Aeries: gradebook-trend-up/down/same class inside Trend HTML
  lastUpdated?: string; // portal text as-is, e.g. "Dec 11" (no year). Aeries: LastUpdated
  gradebookId?: string; // needed to open the class's assignments. Aeries: GradebookNumber= in the Gradebook link
  // Not in the class summary; filled in later from the gradebook details page.
  weighted?: boolean; // category weights apply
  categories?: Category[];
}

export interface ScheduleEntry {
  period: string;
  classId?: string;
  name: string;
  room?: string;
  start: string; // "08:05"
  end: string; // "08:58"
  days?: number[]; // 0 = Sunday; omitted = every school day
}

export type AttendanceKind = 'absent' | 'tardy' | 'excused' | 'other';

/** One attendance mark that isn't "present". */
export interface AttendanceRecord {
  date: string; // ISO date
  classId?: string; // set when the mark is for one class period
  period?: string;
  kind: AttendanceKind;
  code?: string; // portal code, e.g. "U" or "T"
  description?: string;
}

export interface AttendanceTotals {
  daysEnrolled?: number;
  daysPresent?: number;
  presentPercent?: number;
  daysExcused?: number;
  daysUnexcused?: number;
  periodsTardy?: number;
}

export interface Snapshot {
  fetchedAt: string; // ISO timestamp
  terms: Term[];
  classes: SchoolClass[];
  assignments: Assignment[];
  attendance?: AttendanceRecord[]; // kept across refreshes, so it grows into a full history
  attendanceTotals?: AttendanceTotals; // year totals from the attendance page
}

export interface GradeChange {
  classId: string;
  kind: 'new-score' | 'score-changed' | 'class-grade-changed' | 'assignment-added';
  assignmentId?: string;
  before?: number | null;
  after?: number | null;
}

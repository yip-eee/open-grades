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
  | { kind: 'password'; username: string; password: string }
  | { kind: 'cookies'; cookies: string }; // from the web-view SSO sign-in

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
  comment?: string;
}

export interface SchoolClass {
  id: string; // stable across refreshes
  termId: string;
  name: string;
  teacher?: string;
  period?: string;
  room?: string;
  letter?: string; // "A-"
  percent?: number; // 91.4
  missingCount?: number;
  weighted: boolean; // category weights apply
  categories: Category[];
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

export interface Snapshot {
  fetchedAt: string; // ISO timestamp
  terms: Term[];
  classes: SchoolClass[];
  assignments: Assignment[];
}

export interface GradeChange {
  classId: string;
  kind: 'new-score' | 'score-changed' | 'class-grade-changed' | 'assignment-added';
  assignmentId?: string;
  before?: number | null;
  after?: number | null;
}

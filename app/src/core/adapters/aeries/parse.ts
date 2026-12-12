// Pure parsing helpers for Aeries pages. Use htmlparser2 + css-select + domutils
// (they run in React Native; cheerio does not without polyfills).
import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { getChildren, textContent } from 'domutils';
import type { AnyNode, Element } from 'domhandler'; // types only (comes with htmlparser2)
import { ParseError } from '../../portal';
import { classifyCode } from '../../attendance';
import type { Assignment, AttendanceRecord, Category, GradeTrend, SchoolClass } from '../../types';

// NEW (1): the shape of ONE item in the GetClassSummary array.
// List only the keys you use. This is just a description: no runtime code.
type RawClass = {
  CourseName: string;
  Percent: string;
  NumMissingAssignments: number;
  TeacherName: string;
  PeriodTitle: string;
  RoomNumber: string;
  CurrentMark: string;
  CourseNumber: string;
  SectionNumber: string;
  SchoolNumber: number;
  Gradebook: string;
  Trend: string;
  LastUpdated: string;
  LastATT?: string;
};

// NEW (2): helpers. "string | undefined" means it returns one or the other.
function blankToUndef(s: string): string | undefined {
  const t = s.trim();
  return t === '' ? undefined : t; // a ? b : c is a short if/else
}

function toNumber(s: string): number | undefined {
  if (s.trim() === '') return undefined; // Number('') would give 0
  const n = Number(s);
  return Number.isNaN(n) ? undefined : n;
}

/** Parses the JSON from Widgets/ClassSummary/GetClassSummary. */
// NEW (3): drop the "_" from the names now that you use them.
export function parseClassSummary(json: unknown, termId: string): SchoolClass[] {
  // "unknown" can't be used until you check it. After this line TS knows it's an array.
  if (!Array.isArray(json)) throw new Error('GetClassSummary: expected an array');

  // "as" is a cast: you tell TS what the rows look like (you checked the fixture).
  const rows = json as RawClass[];

  // .map runs the arrow function once per row and returns a new array.
  // The ( ) around { } means "return this object".
  return rows.map((row) => ({
    id: `${String(row.SchoolNumber)}-${row.CourseNumber}-${row.SectionNumber}`,
    termId, // shorthand for termId: termId
    name: row.CourseName,
    percent: toNumber(row.Percent), // string to number, "" to undefined
    teacher: blankToUndef(row.TeacherName),
    period: blankToUndef(row.PeriodTitle),
    room: blankToUndef(row.RoomNumber),
    letter: blankToUndef(row.CurrentMark),
    missingCount: row.NumMissingAssignments,
    gradebookId: /GradebookNumber=(\d+)/.exec(row.Gradebook)?.[1],
    trend: parseTrend(row.Trend),
    lastUpdated: blankToUndef(row.LastUpdated),
  }));
}

/**
 * Reads each class's attendance marks for the last school week from the class summary's LastATT
 * HTML: one <td title="Monday - 12/07/2026">CODE</td> per day ("-" = nothing recorded).
 * Returns only the marks that aren't "present", plus every date the portal covered.
 */
export function parseRecentAttendance(json: unknown): { records: AttendanceRecord[]; dates: string[] } {
  if (!Array.isArray(json)) return { records: [], dates: [] };
  const classes = parseClassSummary(json, '');
  const records: AttendanceRecord[] = [];
  const dates = new Set<string>();
  (json as RawClass[]).forEach((row, i) => {
    if (!row.LastATT) return;
    const doc = parseDocument(row.LastATT);
    for (const td of selectAll<AnyNode, Element>('td', doc)) {
      const title = td.attribs.title ?? '';
      const m = /(\d{1,2}\/\d{1,2}\/\d{4})/.exec(title);
      const date = m ? toIsoDate(m[1]) : undefined;
      if (!date) continue;
      dates.add(date);
      const code = clean(textContent(td));
      const kind = classifyCode(code);
      if (!kind) continue;
      // Some portals put the code's meaning in a tooltip on an inner element.
      const inner = selectOne<AnyNode, Element>('[title]', td);
      const description = inner?.attribs.title ? clean(inner.attribs.title) : undefined;
      records.push({ date, classId: classes[i]?.id, period: classes[i]?.period, kind, code, ...(description ? { description } : {}) });
    }
  });
  return { records, dates: [...dates].sort() };
}

/** Reads the term code ("F", "S", ...) from a GetClassSummary row's Gradebook link. */
export function termCodeOf(json: unknown): string | undefined {
  if (!Array.isArray(json) || json.length === 0) return undefined;
  const row = json[0] as RawClass;
  return /[?&;]Term=([A-Za-z0-9]+)/.exec(row.Gradebook)?.[1];
}

// Aeries marks the trend with an <img class="gradebook-trend-up|down|same">.
function parseTrend(html: string): GradeTrend | undefined {
  if (html.includes('gradebook-trend-up')) return 'up';
  if (html.includes('gradebook-trend-down')) return 'down';
  if (html.includes('gradebook-trend-same')) return 'same';
  return undefined;
}

/** Parses the GradebookDetails page HTML. */
export function parseGradebookDetails(html: string, classId: string): { assignments: Assignment[]; categories: Category[] } {
  const doc = parseDocument(html);

  // Category totals: rows whose id ends in "_trSummary". The "Perc of Grade" cell only exists
  // in weighted classes, so a points-based class gets weight: null.
  const categories: Category[] = [];
  for (const row of selectAll<AnyNode, Element>('tr[id$="_trSummary"]', doc)) {
    const cell = (suffix: string) => {
      const td = selectOne<AnyNode, Element>(`td[id$="_${suffix}"]`, row);
      return td ? clean(textContent(td)) : undefined;
    };
    const name = cell('tdDESC');
    if (!name || name === 'Total') continue;
    const weight = cell('tdPctOfGrade');
    categories.push({
      name,
      weight: weight ? toNumber(weight.replace('%', '')) ?? null : null,
      points: toNumber(cell('tdPTS') ?? '') ?? 0,
      maxPoints: toNumber(cell('tdMX') ?? '') ?? 0,
    });
  }

  const table = selectOne<AnyNode, Element>('table.GradebookDetailsTable', doc);
  if (!table) throw new ParseError('aeries.gradebook.no-table');

  const assignments: Assignment[] = [];
  // Only the "assignment-info" rows: the page repeats every assignment as a hidden phone card.
  for (const row of selectAll<AnyNode, Element>('tr.assignment-info', table)) {
    const cells = getChildren(row).filter((n): n is Element => n.type === 'tag' && (n as Element).name === 'td');
    if (cells.length < 10) continue;

    // Cell 0 holds the assignment number, then a hidden details block.
    const numberText = getChildren(cells[0])
      .filter((n) => n.type !== 'tag')
      .map((n) => textContent(n))
      .join(' ');
    const id = clean(numberText);
    const name = clean(textContent(cells[1]));
    const category = clean(textContent(cells[2]));

    // Score cell: a tiny table with [score, "/", max]. Score is blank when ungraded, "NA" when excused.
    const parts = selectAll<AnyNode, Element>('td', cells[3]).map((td) => clean(textContent(td)));
    const scoreText = parts[0] ?? '';
    const maxText = parts[2] ?? '';
    const excused = /^(NA|N\/A|EX|EXC|EXEMPT)$/i.test(scoreText);
    const points = excused ? null : toNumber(scoreText) ?? null;
    const maxPoints = toNumber(maxText) ?? null;
    const extraCredit = points != null && points > 0 && maxPoints === 0;

    const comment = clean(textContent(cells[6]));
    const assignment: Assignment = {
      id: id || `${name}|${clean(textContent(cells[8]))}`,
      classId,
      name,
      category,
      points,
      maxPoints,
      dueDate: toIsoDate(clean(textContent(cells[8]))),
      gradedDate: toIsoDate(clean(textContent(cells[7]))),
      gradingComplete: /^yes$/i.test(clean(textContent(cells[9]))),
    };
    if (excused) assignment.excused = true;
    if (extraCredit) assignment.extraCredit = true;
    if (comment) assignment.comment = comment;
    assignments.push(assignment);
  }
  return { assignments, categories };
}

// Collapses whitespace, including the &nbsp; Aeries uses for padding.
function clean(s: string): string {
  return s.replace(/[\s\u00a0]+/g, ' ').trim();
}

// "08/14/2026" -> "2026-08-14"; blank -> undefined
function toIsoDate(s: string): string | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!m) return undefined;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

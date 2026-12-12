// Parses the Aeries Attendance.aspx page: a calendar table (tblATT) with an all-day code and one
// code per period for every school day, the district's code legend, and year totals.
import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { textContent } from 'domutils';
import type { AnyNode, Element } from 'domhandler'; // types only
import { classifyCode, kindFromAeriesType } from '../../attendance';
import type { AttendanceKind, AttendanceRecord, AttendanceTotals, SchoolClass } from '../../types';
import { ParseError } from '../../portal';

export interface AttendanceCode {
  code: string;
  title: string; // "ILLNESS"
  type: string; // "Excused Abs"
  kind: AttendanceKind | null;
}

export interface AttendancePage {
  records: AttendanceRecord[];
  dates: string[]; // every school day in the calendar, ISO
  holidays: { date: string; description: string }[];
  codes: AttendanceCode[];
  totals?: AttendanceTotals;
}

const clean = (s: string) => s.replace(/[\s ]+/g, ' ').trim();

export function parseAttendancePage(
  html: string,
  opts: { classes?: SchoolClass[]; today?: Date } = {},
): AttendancePage {
  const doc = parseDocument(html);
  const calendar = selectOne<AnyNode, Element>('table#tblATT', doc);
  if (!calendar) throw new ParseError('aeries.attendance.no-table');

  // The district's code legend: rows with a td[id$=_tdCD] holding the code.
  const codes: AttendanceCode[] = [];
  for (const cd of selectAll<AnyNode, Element>('td[id$="_tdCD"]', doc)) {
    const cells = (cd.parent as Element).children.filter((n): n is Element => n.type === 'tag' && (n as Element).name === 'td');
    const i = cells.indexOf(cd);
    const code = clean(textContent(cd));
    const title = clean(textContent(cells[i + 1] ?? cd));
    const type = clean(textContent(cells[i + 3] ?? cd));
    if (code) codes.push({ code, title, type, kind: kindFromAeriesType(type) });
  }
  const overrides = Object.fromEntries(codes.map((c) => [c.code.toUpperCase(), c.kind]));
  const titles = Object.fromEntries(codes.map((c) => [c.code.toUpperCase(), c.title]));

  const startYear = schoolYearStart(doc, opts.today ?? new Date());
  const classByPeriod = new Map((opts.classes ?? []).filter((c) => c.period != null).map((c) => [c.period!, c.id]));

  const records: AttendanceRecord[] = [];
  const dates: string[] = [];
  const holidays: AttendancePage['holidays'] = [];
  for (const dt of selectAll<AnyNode, Element>('td[id$="_tdDT"]', calendar)) {
    const prefix = dt.attribs.id.replace(/_tdDT$/, '');
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(clean(textContent(dt)));
    if (!m) continue;
    const month = Number(m[1]);
    const year = month >= 7 ? startYear : startYear + 1; // school years run August to June
    const date = `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;

    const desc = selectOne<AnyNode, Element>(`span[id="${prefix}_lblAttDesc"]`, calendar);
    if (desc) {
      holidays.push({ date, description: clean(textContent(desc)) });
      continue;
    }
    dates.push(date);

    const describe = (code: string) => titles[code.toUpperCase()];
    const allDay = selectOne<AnyNode, Element>(`span[id="${prefix}_lblATT"]`, calendar);
    const allCode = allDay ? clean(textContent(allDay)) : '';
    const allKind = allCode ? classifyCode(allCode, overrides) : null;
    if (allKind) records.push({ date, kind: allKind, code: allCode, ...(describe(allCode) ? { description: describe(allCode) } : {}) });

    for (const span of selectAll<AnyNode, Element>(`span[id^="${prefix}_lblA"]`, calendar)) {
      const pm = new RegExp(`^${prefix}_lblA(\\d+)$`).exec(span.attribs.id);
      if (!pm) continue;
      const code = clean(textContent(span));
      const kind = classifyCode(code, overrides);
      if (!kind) continue;
      const period = pm[1];
      records.push({
        date,
        period,
        kind,
        code,
        ...(classByPeriod.get(period) ? { classId: classByPeriod.get(period) } : {}),
        ...(describe(code) ? { description: describe(code) } : {}),
      });
    }
  }

  return { records, dates, holidays, codes, totals: parseTotals(doc) };
}

// Year totals: the first "...tblNegAttTotals" table ("Days Enrolled: 82", "Days Present: 82 (100.0%)").
function parseTotals(doc: ReturnType<typeof parseDocument>): AttendanceTotals | undefined {
  const table = selectOne<AnyNode, Element>('table[id$="_tblNegAttTotals"]', doc);
  if (!table) return undefined;
  const text = clean(textContent(table));
  const num = (label: string) => {
    const m = new RegExp(`${label}:\\s*([\\d.]+)`).exec(text);
    return m ? Number(m[1]) : undefined;
  };
  const pct = /Days Present:\s*[\d.]+\s*\(([\d.]+)%\)/.exec(text);
  return {
    daysEnrolled: num('Days Enrolled'),
    daysPresent: num('Days Present'),
    presentPercent: pct ? Number(pct[1]) : undefined,
    daysExcused: num('Days Excused'),
    daysUnexcused: num('Days Unexcused'),
    periodsTardy: num('Periods Tardy'),
  };
}

// The calendar shows "MM/DD" only. Take the year from the enrollment date ("8/10/2026") when the
// page has one, otherwise from today (a school year starts in July or later).
function schoolYearStart(doc: ReturnType<typeof parseDocument>, today: Date): number {
  const text = textContent(doc);
  const m = /Current Attendance Enrollment[\s\S]*?(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
  if (m) return Number(m[1]) >= 7 ? Number(m[3]) : Number(m[3]) - 1;
  return today.getMonth() + 1 >= 7 ? today.getFullYear() : today.getFullYear() - 1;
}

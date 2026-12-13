// Collects what the portal web view sends (summary JSON, then one gradebook page per class)
// into the same shape the HTTP adapter returns.
import { termName, type PortalData } from './index';
import { parseAttendancePage } from './attendance';
import { parseClassSummary, parseGradebookDetails, parseRecentAttendance, termCodeOf } from './parse';

export class WebPortalCollector {
  private data: PortalData | null = null;

  addSummary(text: string): void {
    const json: unknown = JSON.parse(text);
    const termId = termCodeOf(json) ?? '';
    const classes = parseClassSummary(json, termId);
    this.data = {
      terms: [{ id: termId, name: termName(termId), current: true }],
      classes,
      details: {},
      failedClassIds: classes.map((c) => c.id), // removed as each gradebook arrives
      attendance: parseRecentAttendance(json),
    };
  }

  addGradebook(gradebookId: string, html: string): void {
    if (!this.data) return;
    const cls = this.data.classes.find((c) => c.gradebookId === gradebookId);
    if (!cls) return;
    try {
      this.data.details[cls.id] = parseGradebookDetails(html, cls.id);
      this.data.failedClassIds = this.data.failedClassIds.filter((id) => id !== cls.id);
    } catch {
      // stays in failedClassIds; the previous assignments are kept
    }
  }

  /** The full Attendance.aspx page; replaces the last-5-days marks from the summary. */
  addAttendance(html: string): void {
    if (!this.data) return;
    try {
      const page = parseAttendancePage(html, { classes: this.data.classes });
      this.data.attendance = { records: page.records, dates: page.dates, totals: page.totals };
    } catch {
      // keep the summary's recent marks
    }
  }

  result(): PortalData | null {
    return this.data;
  }
}

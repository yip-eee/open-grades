import type { HttpClient } from '../../http';
import type { PortalAdapter } from '../../portal';
import type { Assignment, Credentials, District, SchoolClass, Term } from '../../types';

/*
 * Aeries student portal adapter.
 *
 * Known portal endpoints (relative to district.baseUrl, e.g. https://x.aeries.net/student):
 *   POST LoginParent.aspx                         form: portalAccountUsername, portalAccountPassword
 *                                                 success = ends up on Default.aspx
 *   GET  Widgets/ClassSummary/GetClassSummary?IsProfile=True
 *                                                 JSON array: CourseName, TeacherName, PeriodTitle,
 *                                                 CurrentMarkAndScore ("A (93.2%)"), NumMissingAssignments,
 *                                                 Gradebook (HTML with an <a class="GradebookLink" href=...>)
 *   GET  GradebookSummary.aspx                    HTML class cards, grouped by term
 *   GET  GradebookDetails.aspx?...                HTML: tr.assignment-info rows + a categories table
 *
 * Districts configure their portals differently, so collect real (anonymized) fixtures
 * into ./__fixtures__ before writing the parsers.
 */
export class AeriesAdapter implements PortalAdapter {
  constructor(
    readonly district: District,
    private http: HttpClient,
  ) {}

  async login(_credentials: Credentials): Promise<void> {
    throw new Error('TODO: AeriesAdapter.login');
  }

  async isSessionValid(): Promise<boolean> {
    throw new Error('TODO: AeriesAdapter.isSessionValid');
  }

  async listTerms(): Promise<Term[]> {
    throw new Error('TODO: AeriesAdapter.listTerms');
  }

  async getClasses(_termId?: string): Promise<SchoolClass[]> {
    throw new Error('TODO: AeriesAdapter.getClasses');
  }

  async getAssignments(_classId: string): Promise<Assignment[]> {
    throw new Error('TODO: AeriesAdapter.getAssignments');
  }
}

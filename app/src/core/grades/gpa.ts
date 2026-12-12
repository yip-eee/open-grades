export interface GradeScale {
  // Lowest percent for each letter, e.g. { 'A': 93, 'A-': 90, ... }
  cutoffs: Record<string, number>;
  points: Record<string, number>; // 'A' -> 4.0
}

export interface GpaCourse {
  name: string;
  letter: string;
  credits: number;
  honors?: boolean; // AP / IB / honors bump
  countsForGpa?: boolean;
  gradeLevel?: number; // for UC GPA (10th and 11th grade only)
}

export type GpaMode = 'unweighted' | 'weighted' | 'uc';

export function letterFor(_percent: number, _scale: GradeScale): string {
  throw new Error('TODO: letterFor');
}

export function gpa(_courses: GpaCourse[], _mode: GpaMode, _scale: GradeScale): number | null {
  throw new Error('TODO: gpa (UC: cap of 8 honors semesters)');
}

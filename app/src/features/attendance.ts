// Attendance records for the Attendance tab. Filled from every refresh (sync/refresh.ts) and
// kept in the saved snapshot, so history builds up beyond the portal's last-week view.
import { create } from 'zustand';
import type { AttendanceKind, AttendanceRecord } from '@/core/types';

export type { AttendanceKind, AttendanceRecord };

interface AttendanceState {
  records: AttendanceRecord[];
  setRecords(r: AttendanceRecord[]): void;
}

export const useAttendance = create<AttendanceState>((set) => ({
  records: [],
  setRecords: (records) => set({ records }),
}));

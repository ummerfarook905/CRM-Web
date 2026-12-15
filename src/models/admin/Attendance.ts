
export type AttendanceStatus =
  | "Present"
  | "Absent"
  | "Late"
  | "On Leave"
  | "Half Day"
  | "Unknown";

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  name: string;
  department: string;
  designation: string;
  date: string;
  checkIn: string;
  checkOut: string;
  workingHours: string;
  /** Overtime left after making up the 8 h 30 min day. */
  overtime: string;
  /** Approved overtime that made up the 8 h 30 min day, or null. */
  overtimeMakesUp: string | null;
  pendingOvertime: string | null;
  status: AttendanceStatus;
  location: string;
  checkInLatitude: number | null;
  checkInLongitude: number | null;
  checkOutLatitude: number | null;
  checkOutLongitude: number | null;
  /** Closed automatically by the server (the staff member did not check out). */
  autoCheckedOut: boolean;
  /** For automatic check-outs: when the last known location was captured. */
  checkOutLocationAt: string | null;
  /** Database id of the staff member, for the monthly report. */
  staffRef: { kind: "employee" | "manager"; id: string } | null;
}

export interface ApiAttendanceRecord {
  id: string | number;
  employee?: {
    id?: string | null;
    employeeNo?: string | null;
    designation?: string | null;
    department?: { name?: string | null } | null;
    user?: { firstName?: string | null; lastName?: string | null } | null;
  } | null;
  manager?: {
    id?: string | null;
    title?: string | null;
    user?: { firstName?: string | null; lastName?: string | null } | null;
  } | null;
  employeeName?: string | null;
  managerId?: string | null;
  employeeNo?: string | null;
  employeeId?: string | null;
  name?: string | null;
  department?: string | null;
  designation?: string | null;
  date?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInLatitude?: number | null;
  checkInLongitude?: number | null;
  checkOutLatitude?: number | null;
  checkOutLongitude?: number | null;
  checkOutLocationSource?: string | null;
  checkOutLocationAt?: string | null;
  workingMinutes?: number | null;
  workingHours?: string | null;
  overtime?: string | null;
  approvedOvertimeMinutes?: number | null;
  pendingOvertimeMinutes?: number | null;
  overtimeUsedForShortfall?: number | null;
  netOvertimeMinutes?: number | null;
  status?: string | null;
  location?: string | null;
}

export interface AttendanceState {
  items: AttendanceRecord[];
  loading: boolean;
  error: string | null;
}

/**
 * Attendance timing rules, mirrored from the backend
 * (spectra: src/modules/attendance/attendance-policy.ts). The server enforces
 * them; the UI uses them to disable actions and explain why. Times are IST.
 */
const IST_OFFSET_MINUTES = 5 * 60 + 30;

export const CHECK_IN_WINDOWS = [
  { start: 9 * 60, end: 9 * 60 + 30 }, // 9:00 – 9:30 AM
  { start: 13 * 60 + 30, end: 14 * 60 + 15 }, // 1:30 – 2:15 PM
] as const;

export const WORKDAY_END_MINUTES = 17 * 60 + 30;
export const REQUIRED_DAILY_MINUTES = 8 * 60 + 30;
export const CHECK_IN_WINDOWS_TEXT = "9:00–9:30 AM and 1:30–2:15 PM";

export function minutesOfDayIst(date: Date = new Date()): number {
  const total = date.getUTCHours() * 60 + date.getUTCMinutes() + IST_OFFSET_MINUTES;
  return ((total % 1440) + 1440) % 1440;
}

/** Minutes after midnight of an "HH:mm" time, or null. */
export function timeToMinutes(value: string | null | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Today's check-in windows; an approved early start adds a 30-minute window at that time. */
export function checkInWindows(earlyStart?: number | null): { start: number; end: number }[] {
  return earlyStart == null ? [...CHECK_IN_WINDOWS] : [{ start: earlyStart, end: earlyStart + 30 }, ...CHECK_IN_WINDOWS];
}

export function checkInWindowsText(earlyStart?: number | null): string {
  if (earlyStart == null) return CHECK_IN_WINDOWS_TEXT;
  return `${clockLabel(earlyStart)}–${clockLabel(earlyStart + 30)}, ${CHECK_IN_WINDOWS_TEXT}`;
}

export function isCheckInOpen(date: Date = new Date(), earlyStart?: number | null): boolean {
  const minute = minutesOfDayIst(date);
  return checkInWindows(earlyStart).some((window) => minute >= window.start && minute <= window.end);
}

export function clockLabel(minutes: number): string {
  const hours24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${hours24 >= 12 ? "PM" : "AM"}`;
}

export function nextCheckInOpening(date: Date = new Date(), earlyStart?: number | null): string | null {
  const minute = minutesOfDayIst(date);
  const next = checkInWindows(earlyStart).find((window) => window.start > minute);
  return next ? clockLabel(next.start) : null;
}

export function checkInClosedMessage(date: Date = new Date(), earlyStart?: number | null): string {
  const next = nextCheckInOpening(date, earlyStart);
  const text = checkInWindowsText(earlyStart);
  return next
    ? `Check-in is closed. It opens again at ${next} (check-in is open ${text}).`
    : `Check-in is closed for today. Check-in is open ${text}.`;
}

/** An early start can be any time before the regular 9:00 check-in (mirrors the backend). */
export const EARLY_START_LATEST = "08:59";
export function isEarlyStartTime(value: string): boolean {
  const minutes = timeToMinutes(value);
  return minutes != null && minutes < 9 * 60;
}

/** The day an early start gives: 8 h 30 min from the start, 15-minute overtime window around the end. */
export function earlyDayFor(start: string): { checkIn: string; ends: string; overtime: string } {
  const minutes = timeToMinutes(start) ?? 9 * 60;
  const end = minutes + REQUIRED_DAILY_MINUTES;
  return { checkIn: `${clockLabel(minutes)}–${clockLabel(minutes + 30)}`, ends: clockLabel(end), overtime: `${clockLabel(end - 15)}–${clockLabel(end + 15)}` };
}

/** Hours and minutes, e.g. 8h 30m. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—";
  const value = Math.max(0, Math.round(minutes));
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

export function mapsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

/** Current browser position; rejects with a user-facing message. */
export function currentPosition(
  action: "check in" | "check out" = "check out",
): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error(`This browser cannot share your location, which is required to ${action}.`));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      (error) => reject(new Error(
        error.code === error.PERMISSION_DENIED
          ? `Location permission was denied. Allow location access for this site to ${action}.`
          : "Could not get your location. Check your connection and try again.",
      )),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

/** "Check-out", or "Check-out (last known 4:52 PM)" for automatic check-outs. */
export function checkOutLabel(autoCheckedOut: boolean, locationAt: string | null | undefined): string {
  if (!autoCheckedOut) return "Check-out";
  if (!locationAt) return "Check-out (last known)";
  const time = new Date(locationAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return `Check-out (last known ${time})`;
}

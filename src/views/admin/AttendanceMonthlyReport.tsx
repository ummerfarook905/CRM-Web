import { useEffect, useMemo, useState } from "react";
import { CalendarRange, ExternalLink, Loader2, MapPin, X } from "lucide-react";
import { api } from "../../api/axios";
import { checkOutLabel, formatMinutes, mapsUrl, REQUIRED_DAILY_MINUTES } from "../../utils/attendanceTiming";

/** A staff member the report can be opened for. */
export interface ReportStaff {
  kind: "employee" | "manager";
  id: string;
  name: string;
  employeeNo?: string;
}

interface ReportOvertime {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  workedMinutes?: number | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason?: string | null;
}

interface ReportDay {
  date: string;
  status: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInLatitude: number | null;
  checkInLongitude: number | null;
  checkOutLatitude: number | null;
  checkOutLongitude: number | null;
  autoCheckedOut: boolean;
  checkOutLocationAt: string | null;
  inProgress: boolean;
  regularMinutes: number;
  approvedOvertimeMinutes: number;
  pendingOvertimeMinutes: number;
  overtimeUsedForShortfall: number;
  remainingShortfallMinutes: number;
  netOvertimeMinutes: number;
  creditedMinutes: number;
  overtimes: ReportOvertime[];
}

interface MonthlyReport {
  month: string;
  totals: {
    daysPresent: number;
    regularMinutes: number;
    approvedOvertimeMinutes: number;
    pendingOvertimeMinutes: number;
    overtimeUsedForShortfall: number;
    remainingShortfallMinutes: number;
    netOvertimeMinutes: number;
    creditedMinutes: number;
  };
  days: ReportDay[];
}

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const timeLabel = (value: string | null) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : "—";

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", weekday: "short" });

function errorMessage(cause: unknown, fallback: string): string {
  const message = (cause as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(message) ? message.join(", ") : message || fallback;
}

function rowsFrom(body: unknown): Record<string, any>[] {
  const root = (body as Record<string, any>)?.data ?? body;
  if (Array.isArray(root)) return root;
  if (Array.isArray(root?.items)) return root.items;
  if (Array.isArray(root?.data)) return root.data;
  return [];
}

export function MapButton({
  latitude,
  longitude,
  label,
  showCoordinates = false,
  emptyText,
}: {
  latitude: number | null;
  longitude: number | null;
  label: string;
  /** Also print the latitude/longitude under the button. */
  showCoordinates?: boolean;
  /** Shown instead of "no location", e.g. for an automatic check-out. */
  emptyText?: string;
}) {
  if (latitude == null || longitude == null) {
    return (
      <span className="text-xs text-slate-400">
        {emptyText ?? (showCoordinates ? `${label}: no location` : "No location")}
      </span>
    );
  }
  const button = (
    <a
      href={mapsUrl(latitude, longitude)}
      target="_blank"
      rel="noopener noreferrer"
      title={`${label}: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
    >
      <MapPin size={13} />
      {label}
      <ExternalLink size={11} />
    </a>
  );
  if (!showCoordinates) return button;
  return (
    <div className="flex flex-col items-start gap-0.5">
      {button}
      <span className="select-all whitespace-nowrap font-mono text-[11px] text-slate-500">
        {latitude.toFixed(6)}, {longitude.toFixed(6)}
      </span>
    </div>
  );
}

export default function AttendanceMonthlyReport({
  initialStaff,
  onClose,
}: {
  initialStaff?: ReportStaff | null;
  onClose: () => void;
}) {
  const [staff, setStaff] = useState<ReportStaff[]>(initialStaff ? [initialStaff] : []);
  const [selected, setSelected] = useState<string>(initialStaff ? `${initialStaff.kind}:${initialStaff.id}` : "");
  const [month, setMonth] = useState(currentMonth);
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Staff list: employees plus managers (both check in under the same rules).
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      api.get("/employees", { params: { page: 1, limit: 100 } }),
      api.get("/managers", { params: { page: 1, limit: 100 } }),
    ]).then(([employees, managers]) => {
      if (cancelled) return;
      const name = (row: Record<string, any>) =>
        [row.user?.firstName, row.user?.lastName].filter(Boolean).join(" ") || row.name || row.user?.email || "Staff member";
      const list: ReportStaff[] = [
        ...(employees.status === "fulfilled" ? rowsFrom(employees.value.data) : []).map((row) => ({
          kind: "employee" as const, id: String(row.id), name: name(row), employeeNo: row.employeeNo,
        })),
        ...(managers.status === "fulfilled" ? rowsFrom(managers.value.data) : []).map((row) => ({
          kind: "manager" as const, id: String(row.id), name: `${name(row)} (Manager)`,
        })),
      ].filter((item) => item.id);
      if (initialStaff && !list.some((item) => item.kind === initialStaff.kind && item.id === initialStaff.id)) {
        list.unshift(initialStaff);
      }
      setStaff(list);
      setSelected((current) => current || (list[0] ? `${list[0].kind}:${list[0].id}` : ""));
    });
    return () => { cancelled = true; };
  }, [initialStaff]);

  useEffect(() => {
    if (!selected || !month) return;
    const [kind, id] = selected.split(":");
    let cancelled = false;
    setLoading(true);
    setError("");
    api.get("/attendance/monthly-report", {
      params: { month, ...(kind === "manager" ? { managerId: id } : { employeeId: id }) },
    })
      .then((response) => { if (!cancelled) setReport((response.data?.data ?? response.data) as MonthlyReport); })
      .catch((cause) => { if (!cancelled) { setReport(null); setError(errorMessage(cause, "Could not load the monthly report.")); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selected, month]);

  const totals = report?.totals;
  const cards = useMemo(() => totals ? [
    { label: "Days present", value: String(totals.daysPresent), tone: "text-slate-900" },
    { label: "Regular hours", value: formatMinutes(totals.regularMinutes), tone: "text-slate-900" },
    { label: "Approved overtime", value: formatMinutes(totals.approvedOvertimeMinutes), tone: "text-slate-900" },
    { label: "Used to cover short days", value: formatMinutes(totals.overtimeUsedForShortfall), tone: "text-amber-700" },
    { label: "Net overtime", value: formatMinutes(totals.netOvertimeMinutes), tone: "text-emerald-700" },
    { label: "Still short", value: formatMinutes(totals.remainingShortfallMinutes), tone: "text-rose-700" },
    { label: "Pending approval", value: formatMinutes(totals.pendingOvertimeMinutes), tone: "text-sky-700" },
  ] : [], [totals]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[2px] sm:p-6"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="monthly-report-title"
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Attendance</p>
            <h2 id="monthly-report-title" className="mt-1 flex items-center gap-2 text-xl font-bold text-slate-900">
              <CalendarRange size={20} /> Monthly report
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Required {formatMinutes(REQUIRED_DAILY_MINUTES)} a day (9:00 AM – 5:30 PM, or from an approved early start). Approved overtime first covers a short day; only the rest counts as overtime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Staff member"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              className="min-w-52 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {staff.length === 0 && <option value="">Loading staff…</option>}
              {staff.map((item) => (
                <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>
                  {item.name}{item.employeeNo ? ` · ${item.employeeNo}` : ""}
                </option>
              ))}
            </select>
            <input
              type="month"
              aria-label="Month"
              value={month}
              max={currentMonth()}
              onChange={(event) => setMonth(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          {loading && (
            <p className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading report…</p>
          )}

          {!loading && report && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                {cards.map((card) => (
                  <div key={card.label} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                    <p className={`mt-1 text-lg font-bold ${card.tone}`}>{card.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      {["Date", "Check in", "Check out", "Locations", "Regular", "Approved OT", "Covers short", "Net overtime", "Short", "OT requests"].map((heading) => (
                        <th key={heading} className="whitespace-nowrap px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.days.map((day) => (
                      <tr key={day.date} className="align-top">
                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-800">
                          {dayLabel(day.date)}
                          {day.status && <span className="mt-0.5 block text-[11px] font-normal text-slate-500">{day.status.replace("_", " ").toLowerCase()}</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">{timeLabel(day.checkInTime)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {day.inProgress ? <span className="text-emerald-700">Working</span> : timeLabel(day.checkOutTime)}
                          {day.autoCheckedOut && <span className="mt-0.5 block text-[11px] text-slate-400">automatic</span>}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col gap-1.5">
                            <MapButton label="Check-in" latitude={day.checkInLatitude} longitude={day.checkInLongitude} />
                            {day.checkOutTime && (
                              <MapButton
                                label={checkOutLabel(day.autoCheckedOut, day.checkOutLocationAt)}
                                latitude={day.checkOutLatitude}
                                longitude={day.checkOutLongitude}
                                emptyText={day.autoCheckedOut ? "Check-out: auto, no location known" : undefined}
                              />
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-700">{formatMinutes(day.regularMinutes)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-700">{day.approvedOvertimeMinutes ? formatMinutes(day.approvedOvertimeMinutes) : "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-amber-700">{day.overtimeUsedForShortfall ? formatMinutes(day.overtimeUsedForShortfall) : "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-emerald-700">{day.netOvertimeMinutes ? formatMinutes(day.netOvertimeMinutes) : "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-rose-700">
                          {day.inProgress || !day.checkInTime ? "—" : day.remainingShortfallMinutes ? formatMinutes(day.remainingShortfallMinutes) : "—"}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600">
                          {day.overtimes.length === 0 ? "—" : day.overtimes.map((overtime) => (
                            <span key={overtime.id} className="block whitespace-nowrap">
                              {overtime.startTime.slice(0, 5)}–{overtime.endTime.slice(0, 5)} · {formatMinutes(overtime.durationMinutes)}{overtime.workedMinutes != null && overtime.workedMinutes !== overtime.durationMinutes ? ` (worked ${formatMinutes(overtime.workedMinutes)})` : ""}{" "}
                              <span className={
                                overtime.status === "APPROVED" ? "font-semibold text-emerald-700"
                                  : overtime.status === "REJECTED" ? "text-rose-600" : "text-sky-700"
                              }>
                                {overtime.status.toLowerCase()}
                              </span>
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                    {report.days.length === 0 && (
                      <tr><td colSpan={10} className="px-3 py-10 text-center text-sm text-slate-500">No attendance recorded this month.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

import {
  Activity,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CircleHelp,
  Clock3,
  ClipboardList,
  FileCheck2,
  Headphones,
  UserRoundPlus,
  Wrench,
  UsersRound,
  ReceiptText,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/Hooks";
import { fetchWorkOrders, type MonitoredWorkOrder } from "../../services/WorkMonitoringSlice";
import OfficeWorkSummary from "../shared/OfficeWorkSummary";
import { useServiceReportPendingCount } from "../../hooks/useServiceReportPendingCount";
import { api } from "../../api/axios";
import { getWorkingCalendar } from "../../api/workingCalendar";

type CalendarHoliday = { date: string; name: string; isWorkingDay: boolean };
const rowsFromResponse = (value: unknown): Record<string, unknown>[] => {
  const root = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const data = root.data && typeof root.data === "object" ? root.data as Record<string, unknown> : undefined;
  const nested = data?.data && typeof data.data === "object" ? data.data as Record<string, unknown> : undefined;
  const rows = [root.items, root.data, root.expenses, root.leaves, data?.items, data?.data, data?.expenses, data?.leaves, nested?.items, nested?.expenses, nested?.leaves].find(Array.isArray);
  return Array.isArray(rows) ? rows.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object")) : [];
};
const totalFromResponse = (value: unknown) => {
  const root = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const data = root.data && typeof root.data === "object" ? root.data as Record<string, unknown> : undefined;
  const nested = data?.data && typeof data.data === "object" ? data.data as Record<string, unknown> : undefined;
  const pagination = (root.pagination && typeof root.pagination === "object" ? root.pagination : data?.pagination ?? nested?.pagination) as Record<string, unknown> | undefined;
  const total = Number(pagination?.total ?? pagination?.totalItems ?? pagination?.totalCount ?? nested?.total ?? data?.total ?? root.total);
  return Number.isFinite(total) && total >= 0 ? total : rowsFromResponse(value).length;
};

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const displayDate = (value?: string) => {
  if (!value) return "Date not set";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const statusTone = (status: string) => {
  const normalized = status.toLowerCase();
  if (["completed", "approved", "active"].includes(normalized)) return "bg-emerald-50 text-emerald-700";
  if (["scheduled", "assigned", "in progress"].includes(normalized)) return "bg-blue-50 text-blue-700";
  if (["rejected", "cancelled"].includes(normalized)) return "bg-rose-50 text-rose-700";
  return "bg-amber-50 text-amber-700";
};

const statusName = (work: MonitoredWorkOrder) => {
  if (work.status.toUpperCase() === "ASSIGNED" && work.scheduledDate) return "Scheduled";
  return work.status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
};

export default function ManagerDashboard() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { items: workOrders, loading, error } = useAppSelector((state) => state.workMonitoring);
  const reportReview = useServiceReportPendingCount("manager");
  const refreshReportReview = reportReview.refresh;
  const [now, setNow] = useState(() => new Date());
  const [pendingCounts, setPendingCounts] = useState<{ expenses: number | null; leave: number | null }>({ expenses: null, leave: null });
  const [upcomingHolidays, setUpcomingHolidays] = useState<CalendarHoliday[]>([]);
  const [managerDataLoading, setManagerDataLoading] = useState(true);
  const [managerDataError, setManagerDataError] = useState("");
  const currentYear = now.getFullYear();
  const currentDateKey = dateKey(now);

  useEffect(() => {
    let active = true;
    const refreshVisibleDashboard = () => {
      if (document.visibilityState !== "visible") return;
      void dispatch(fetchWorkOrders({ page: 1, limit: 100 }));
      void refreshReportReview();
      void loadManagerData();
    };
    const loadManagerData = async () => {
      setManagerDataLoading(true);
      setManagerDataError("");
      const results = await Promise.allSettled([
        api.get("/expenses", { params: { page: 1, limit: 100, status: "PENDING" } }),
        api.get("/leave", { params: { page: 1, limit: 100, status: "PENDING" } }),
        getWorkingCalendar(currentYear),
      ]);
      if (!active) return;
      const errors: string[] = [];
      const [expenses, leave, calendar] = results;
      if (expenses.status === "fulfilled") setPendingCounts((current) => ({ ...current, expenses: totalFromResponse(expenses.value.data) }));
      else errors.push("pending expenses");
      if (leave.status === "fulfilled") setPendingCounts((current) => ({ ...current, leave: totalFromResponse(leave.value.data) }));
      else errors.push("pending leave requests");
      if (calendar.status === "fulfilled") {
        const root = calendar.value.data && typeof calendar.value.data === "object" ? calendar.value.data as Record<string, unknown> : {};
        const data = root.data && typeof root.data === "object" ? root.data as Record<string, unknown> : root;
        const calendarEntries = Array.isArray(data.exceptions)
          ? data.exceptions
          : Array.isArray(data.holidays)
            ? data.holidays
            : [];
        const todayKey = currentDateKey;
        setUpcomingHolidays(calendarEntries.flatMap((value): CalendarHoliday[] => {
          if (!value || typeof value !== "object") return [];
          const holiday = value as Record<string, unknown>;
          const type = String(holiday.type ?? "").toUpperCase();
          const date = typeof holiday.date === "string" ? holiday.date.slice(0, 10) : "";
          if (!date || date < todayKey || (type ? type !== "HOLIDAY" : Boolean(holiday.isWorkingDay))) return [];
          return [{ date, name: String(holiday.title ?? holiday.name ?? "Holiday"), isWorkingDay: Boolean(holiday.isWorkingDay) }];
        }).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5));
      } else errors.push("upcoming holidays");
      if (!active) return;
      setManagerDataError(errors.length ? `Some manager data is unavailable: ${errors.join(", ")}.` : "");
      setManagerDataLoading(false);
    };
    const syncClock = () => setNow(new Date());
    refreshVisibleDashboard();
    const timer = window.setInterval(() => {
      syncClock();
      refreshVisibleDashboard();
    }, 60_000);
    window.addEventListener("focus", refreshVisibleDashboard);
    document.addEventListener("visibilitychange", refreshVisibleDashboard);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisibleDashboard);
      document.removeEventListener("visibilitychange", refreshVisibleDashboard);
    };
  }, [dispatch, currentYear, currentDateKey, refreshReportReview]);

  const today = dateKey(now);
  const scheduledToday = workOrders.filter((work) => work.scheduledDate?.slice(0, 10) === today);
  const completedCount = workOrders.filter((work) => work.status.toUpperCase() === "APPROVED").length;
  const completionRate = workOrders.length ? Math.round((completedCount / workOrders.length) * 100) : 0;
  const counts = useMemo(() => ({
    incoming: workOrders.filter((work) => ["REQUESTED", "PENDING", "NEW"].includes(work.status.toUpperCase())).length,
    assigned: workOrders.filter((work) => work.assignments.length > 0 && !["IN_PROGRESS", "COMPLETED", "APPROVED", "AWAITING REPORT", "UNDER REVIEW", "CORRECTION REQUIRED"].includes(work.status.toUpperCase())).length,
    inProgress: workOrders.filter((work) => work.status.toUpperCase() === "IN_PROGRESS").length,
    completed: completedCount,
  }), [workOrders, completedCount]);

  const week = useMemo(() => {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      const key = dateKey(date);
      const count = workOrders.filter((work) =>
        [work.createdAt, work.scheduledDate].some((value) => value?.slice(0, 10) === key),
      ).length;
      return { key, label: date.toLocaleDateString("en-IN", { weekday: "short" }), count };
    });
  }, [now, workOrders]);
  const maxWeekCount = Math.max(1, ...week.map((day) => day.count));
  const recentWorks = [...workOrders].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 4);
  const assignedEmployeeCount = new Set(workOrders.flatMap((work) => work.assignments.map((assignment) => assignment.employeeId)).filter(Boolean)).size;

  const miniStats = [
    { title: "Incoming work", value: counts.incoming, note: "Waiting for assignment", icon: UserRoundPlus, tone: "blue", path: "/manager/WorkAssignment" },
    { title: "Assigned work", value: counts.assigned, note: "Technicians assigned", icon: ClipboardList, tone: "green", path: "/manager/WorkAssignment" },
    { title: "In progress", value: counts.inProgress, note: "Active field work", icon: Wrench, tone: "sky", path: "/manager/WorkMonitoring" },
    { title: "Completed work", value: counts.completed, note: "Completed work orders", icon: Activity, tone: "teal", path: "/manager/WorkVerification" },
    { title: "Reports awaiting review", value: reportReview.count ?? "—", note: reportReview.loading ? "Loading submitted reports" : "Submitted service reports", icon: FileCheck2, tone: "blue", path: "/manager/WorkVerification" },
    { title: "Assigned staff", value: assignedEmployeeCount, note: "Staff assigned across loaded work orders", icon: UsersRound, tone: "green", path: "/manager/Employees" },
    { title: "Pending expenses", value: pendingCounts.expenses ?? "—", note: managerDataLoading ? "Loading expense requests" : "Awaiting review", icon: ReceiptText, tone: "sky", path: "/manager/Expenses" },
    { title: "Pending leave", value: pendingCounts.leave ?? "—", note: managerDataLoading ? "Loading leave requests" : "Awaiting review", icon: CalendarDays, tone: "teal", path: "/manager/LeaveApplications" },
  ];
  const toneClasses: Record<string, string> = {
    blue: "bg-blue-100 text-blue-700",
    green: "bg-emerald-100 text-emerald-700",
    sky: "bg-sky-100 text-sky-700",
    teal: "bg-teal-100 text-teal-700",
  };

  return (
    <div className="space-y-6 pb-5 text-slate-900">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Welcome back <span className="mx-1 text-blue-600">•</span>
            {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-[27px]">Service operations</h1>
        </div>
        <div className="flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm sm:self-auto">
          <span className={`h-2 w-2 rounded-full ${loading ? "animate-pulse bg-amber-400" : "bg-emerald-500"}`} />
          {loading ? "Syncing backend data" : "Backend data connected"}
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" onClick={() => window.dispatchEvent(new Event("crm:open-manager-attendance"))} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
            <Clock3 size={16} />
            Mark attendance
          </button>
          <button type="button" onClick={() => navigate("/manager/ApplyLeave")} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
            <CalendarPlus size={16} />
            Apply for leave
          </button>
        </div>
      </header>

      {(error || reportReview.error || managerDataError) && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{[error ? `Work orders: ${error}` : "", reportReview.error ? `Service reports: ${reportReview.error}` : "", managerDataError].filter(Boolean).join(" ")}</div>}

      <section aria-label="Manager operations overview" className="space-y-3 rounded-[26px] border border-blue-200/70 bg-gradient-to-br from-blue-100 via-blue-300 to-blue-600 p-3 shadow-[0_18px_50px_rgba(37,99,235,0.17)] sm:p-4">
        <div className="grid gap-3 xl:grid-cols-[minmax(178px,1fr)_minmax(220px,1.45fr)_minmax(165px,0.95fr)_minmax(210px,1.35fr)_minmax(180px,1fr)]">
          <article className="relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#3288f1] to-[#1559c2] p-5 text-white shadow-sm">
            <div className="absolute -right-10 -top-12 h-36 w-36 rounded-full border-[24px] border-white/10" />
            <div className="relative"><p className="text-sm font-semibold text-blue-50">Completion rate</p><p className="mt-5 text-[42px] font-bold leading-none tracking-tight">{loading ? "—" : `${completionRate}%`}</p></div>
            <div className="relative rounded-2xl bg-white/15 px-3.5 py-3 text-xs leading-5 text-white/95">{completedCount} completed from {workOrders.length} work orders</div>
          </article>

          <article className="flex min-h-[210px] flex-col rounded-[22px] bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-900">Work orders this week</h2><p className="mt-1 text-xs text-slate-500">Created and scheduled work</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">{week.reduce((sum, day) => sum + day.count, 0)} total</span></div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{week.reduce((sum, day) => sum + day.count, 0)}</p>
            <div className="mt-auto flex h-[74px] items-end justify-between gap-2 pt-4" aria-label="Work orders by weekday">
              {week.map((day) => <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"><div className="flex h-full w-full items-end justify-center"><div className={`w-2.5 rounded-full ${day.key === today ? "bg-blue-600" : "bg-slate-300"}`} style={{ height: `${Math.max(7, (day.count / maxWeekCount) * 48)}px` }} title={`${day.count} work order(s)`} /></div><span className={`text-[9px] font-semibold uppercase ${day.key === today ? "text-blue-700" : "text-slate-400"}`}>{day.label.slice(0, 1)}</span></div>)}
            </div>
          </article>

          <article className="flex min-h-[210px] flex-col items-center justify-center rounded-[22px] bg-white p-4 text-center shadow-sm">
            <p className="self-start text-left text-sm font-bold text-slate-900">Local time</p>
            <div className="relative mt-3 flex h-[134px] w-[134px] items-center justify-center rounded-full p-[7px]" style={{ background: "conic-gradient(#2563eb 0 72%, #e5eaf1 72% 100%)" }}><div className="flex h-full w-full flex-col items-center justify-center rounded-full border border-slate-100 bg-white"><Clock3 size={16} className="mb-1 text-blue-600" /><span className="text-xl font-bold tabular-nums text-slate-900">{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span><span className="mt-1 text-[10px] text-slate-500">{now.toLocaleDateString("en-IN", { weekday: "long" })}</span></div></div>
          </article>

          <article className="flex min-h-[210px] flex-col rounded-[22px] bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-900">Workload status</h2><p className="mt-1 text-xs text-slate-500">Current work order pipeline</p></div><Wrench size={19} className="text-blue-600" /></div>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center">{[{ label: "Incoming", value: counts.incoming, color: "text-amber-600" }, { label: "Active", value: counts.inProgress, color: "text-blue-600" }, { label: "Done", value: counts.completed, color: "text-emerald-600" }].map((item) => <div key={item.label} className="rounded-xl bg-slate-50 px-2 py-3"><p className={`text-xl font-bold ${item.color}`}>{item.value}</p><p className="mt-1 text-[10px] text-slate-500">{item.label}</p></div>)}</div>
            <div className="mt-auto pt-4"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${completionRate}%` }} /></div><p className="mt-2 text-[10px] text-slate-500">{completionRate}% of work orders completed</p></div>
          </article>

          <button type="button" onClick={() => navigate("/manager/WorkAssignment")} className="group relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#138968] to-[#087054] p-5 text-left text-white shadow-sm transition hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
            <div className="absolute -right-7 -top-8 h-32 w-32 rounded-full border-[22px] border-white/10" />
            <div className="relative flex items-start justify-between gap-2"><div><p className="text-sm font-semibold text-emerald-50">On schedule today</p><p className="mt-1 text-xs text-emerald-100/80">Work orders and field visits</p></div><CalendarDays size={19} className="text-emerald-100" /></div>
            <div className="relative"><p className="text-4xl font-bold">{scheduledToday.length}</p><p className="mt-2 text-xs leading-5 text-emerald-50/90">{scheduledToday.length ? `${scheduledToday.length} scheduled visit${scheduledToday.length === 1 ? "" : "s"} today` : "Nothing scheduled for today"}</p><span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white/90">Open assignments <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></span></div>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {miniStats.map((item) => { const Icon = item.icon; return <button type="button" key={item.title} onClick={() => navigate(item.path)} className="group min-w-0 rounded-[20px] bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><div className="flex items-center gap-2.5"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClasses[item.tone]}`}><Icon size={18} /></span><span className="truncate text-xs font-bold text-slate-700">{item.title}</span></div><p className="mt-3 text-[28px] font-bold leading-none tracking-tight text-slate-900">{loading ? "—" : item.value}</p><div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5"><span className="truncate text-[10px] text-slate-500">{item.note}</span><ArrowRight size={14} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-600" /></div></button>; })}
        </div>
      </section>

      <section className="overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-900">Upcoming public holidays</h2><p className="mt-1 text-xs text-slate-500">Company calendar entries for {currentYear}</p></div><button type="button" onClick={() => navigate("/manager/WorkingCalendar")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-emerald-300 hover:text-emerald-800">Open working calendar</button></header>
        {managerDataLoading ? <p role="status" className="p-5 text-sm text-slate-500">Loading upcoming holidays…</p> : upcomingHolidays.length ? <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">{upcomingHolidays.map((holiday) => <li key={holiday.date} className="rounded-xl border border-rose-100 bg-rose-50/60 p-3"><p className="text-xs font-bold text-slate-800">{holiday.name}</p><p className="mt-1 text-[10px] text-slate-600">{new Date(`${holiday.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" })}</p><p className="mt-1 text-[10px] font-semibold text-rose-700">{holiday.isWorkingDay ? "Working day" : "Holiday"}</p></li>)}</ul> : <p className="p-5 text-sm text-slate-500">No upcoming public holidays returned for this year.</p>}
      </section>

      <OfficeWorkSummary path="/manager/OfficeWork" />

      <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <section className="min-w-0 overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><Headphones size={19} /></span><div><h2 className="text-sm font-bold text-slate-900">Work activity</h2><p className="mt-0.5 text-xs text-slate-500">Recent work orders and their progress</p></div></div><button type="button" onClick={() => navigate("/manager/WorkAssignment")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700">View all <ArrowRight size={14} /></button></header>
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-50 p-5 text-center"><div className="relative flex h-36 w-36 items-center justify-center rounded-full p-3" style={{ background: `conic-gradient(#2563eb ${completionRate}%, #e2e8f0 ${completionRate}% 100%)` }}><div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-white"><span className="text-3xl font-bold text-slate-900">{completedCount}</span><span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Completed</span></div></div><p className="mt-4 text-xs font-semibold text-slate-700">{completionRate}% completion rate</p><p className="mt-1 text-[10px] text-slate-500">Across {workOrders.length} work orders</p></div>
            <div className="min-w-0"><div className="mb-2 flex items-center justify-between gap-2"><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Recent work orders</p><span className="text-[10px] text-slate-400">Latest first</span></div><div className="divide-y divide-slate-100">{recentWorks.map((work) => <div key={work.id} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-1"><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{work.customer || work.reference || "Work order"}</p><p className="mt-1 truncate text-[10px] text-slate-500">{work.reference} · {work.company !== "—" ? `${work.company} · ` : ""}{work.service}</p></div><div className="flex shrink-0 flex-col items-end gap-1.5"><span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${statusTone(statusName(work))}`}>{statusName(work)}</span><span className="text-[9px] text-slate-400">{displayDate(work.createdAt)}</span></div></div>)}{!loading && recentWorks.length === 0 && <p className="py-8 text-center text-xs text-slate-500">No work orders have been returned by the API.</p>}{loading && recentWorks.length === 0 && <p className="py-8 text-center text-xs text-slate-500">Loading work activity…</p>}</div></div>
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><CalendarRange size={19} /></span><div><h2 className="text-sm font-bold text-slate-900">Today’s schedule</h2><p className="mt-0.5 text-xs text-slate-500">Service visits and field work</p></div></header>
          <div className="space-y-3 p-5">{scheduledToday.slice(0, 4).map((work) => <div key={work.id} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><Clock3 size={16} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{work.customer || work.reference}</p><p className="mt-1 truncate text-[10px] text-slate-500">{work.company !== "—" ? `${work.company} · ` : ""}{work.service}</p></div><span className="shrink-0 text-[10px] font-semibold text-slate-500">{work.scheduledStartTime || "Time unset"}</span></div>)}{scheduledToday.length === 0 && <div className="flex min-h-[190px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center"><CalendarDays size={24} className="text-emerald-600" /><p className="mt-3 text-sm font-semibold text-slate-700">No visits scheduled today</p><p className="mt-1 max-w-[230px] text-xs leading-5 text-slate-500">Scheduled service work will appear here.</p></div>}<button type="button" onClick={() => navigate("/manager/WorkAssignment")} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100">Open work assignments <ArrowRight size={14} /></button></div>
        </section>
      </div>

      <footer className="flex items-center justify-between border-t border-slate-200 pt-4 text-[10px] text-slate-500"><span>Service Operations · Manager workspace</span><span className="inline-flex items-center gap-1"><CircleHelp size={12} /> Data refreshes from the backend</span></footer>
    </div>
  );
}

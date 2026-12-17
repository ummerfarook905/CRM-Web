import { ArrowRight, ClipboardCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/axios";

type TaskStatus = "STARTED" | "IN_PROGRESS" | "COMPLETED";
interface OfficeTask { id: string; title: string; status: TaskStatus; updatedAt: string; assignee: { firstName: string; lastName: string }; }

const statuses: { key: TaskStatus; label: string; count: string; badge: string }[] = [
  { key: "STARTED", label: "Not started", count: "text-blue-600", badge: "bg-blue-50 text-blue-700" },
  { key: "IN_PROGRESS", label: "In progress", count: "text-amber-600", badge: "bg-amber-50 text-amber-700" },
  { key: "COMPLETED", label: "Completed", count: "text-emerald-600", badge: "bg-emerald-50 text-emerald-700" },
];
const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Office work counts and latest changes for the admin and manager dashboards. */
export default function OfficeWorkSummary({ path }: { path: string }) {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<OfficeTask[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Reloads when a status change arrives as a notification, when the tab is
  // opened again, and every minute in case a notification was missed.
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await api.get("/office-tasks");
        const rows: unknown = response.data?.data;
        if (active) { setTasks(Array.isArray(rows) ? rows as OfficeTask[] : []); setFailed(false); }
      } catch { if (active) setFailed(true); }
    };
    const reload = () => { if (document.visibilityState === "visible") void load(); };
    void load();
    const timer = window.setInterval(reload, 60_000);
    window.addEventListener("crm:notifications-changed", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("crm:notifications-changed", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, []);

  const latest = [...(tasks ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);

  return (
    <section aria-label="Office work" className="overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><ClipboardCheck size={19} /></span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Office work</h2>
            <p className="mt-0.5 text-xs text-slate-500">Status of tasks assigned to staff and managers</p>
          </div>
        </div>
        <button type="button" onClick={() => navigate(path)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700">
          View all <ArrowRight size={14} />
        </button>
      </header>
      <div className="grid gap-5 p-5 md:grid-cols-[300px_1fr]">
        <div className="grid grid-cols-3 content-start gap-2 text-center">
          {statuses.map((item) => (
            <div key={item.key} className="rounded-xl bg-slate-50 px-2 py-4">
              <p className={`text-2xl font-bold ${item.count}`}>{tasks ? tasks.filter((task) => task.status === item.key).length : "—"}</p>
              <p className="mt-1 text-[11px] text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="min-w-0 divide-y divide-slate-100">
          {failed && <p role="status" className="pb-3 text-xs text-amber-700">Office work could not be refreshed.</p>}
          {latest.map((task) => {
            const status = statuses.find((item) => item.key === task.status);
            return (
              <div key={task.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">{task.title}</p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">{`${task.assignee.firstName} ${task.assignee.lastName}`.trim()} · {when(task.updatedAt)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${status?.badge ?? ""}`}>{status?.label ?? task.status}</span>
              </div>
            );
          })}
          {!failed && latest.length === 0 && <p className="py-6 text-center text-xs text-slate-500">{tasks ? "No office work assigned yet." : "Loading office work…"}</p>}
        </div>
      </div>
    </section>
  );
}

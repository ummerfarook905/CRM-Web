import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "../../api/axios";
import { useAppSelector } from "../../app/Hooks";
import { Check, ClipboardList, Plus, RefreshCw, UserRound, X } from "lucide-react";

type TaskStatus = "STARTED" | "IN_PROGRESS" | "COMPLETED";
type StaffRole = "EMPLOYEE" | "MANAGER";
interface Staff { id: string; firstName: string; lastName: string; email: string; role: StaffRole; }
interface OfficeTask { id: string; title: string; description: string | null; status: TaskStatus; dueDate: string | null; createdAt: string; completedAt: string | null; assignee: Staff; createdBy: { firstName: string; lastName: string }; }
const statuses: TaskStatus[] = ["STARTED", "IN_PROGRESS", "COMPLETED"];
const labels: Record<TaskStatus, string> = { STARTED: "Not started", IN_PROGRESS: "In progress", COMPLETED: "Completed" };
const tones: Record<TaskStatus, string> = { STARTED: "border-blue-200 bg-blue-50 text-blue-700", IN_PROGRESS: "border-amber-200 bg-amber-50 text-amber-800", COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800" };
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const unwrap = (value: unknown): unknown => { const root = asRecord(value); return root.data ?? value; };
const getArray = <T,>(value: unknown): T[] => { const data = unwrap(value); if (Array.isArray(data)) return data as T[]; const root = asRecord(data); return Array.isArray(root.items) ? root.items as T[] : Array.isArray(root.rows) ? root.rows as T[] : []; };
const nextStatus = (status: TaskStatus): TaskStatus | null => status === "STARTED" ? "IN_PROGRESS" : status === "IN_PROGRESS" ? "COMPLETED" : null;
const displayName = (person: Pick<Staff, "firstName" | "lastName">) => `${person.firstName} ${person.lastName}`.trim();

const errorMessage = (cause: unknown, fallback: string): string => {
  const message = (cause as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  return typeof message === "string" && message ? message : fallback;
};

export default function OfficeTasks() {
  const role = useAppSelector((state) => state.auth.user?.role);
  const canAssign = role === "admin" || role === "super_admin" || role === "manager";
  const [tasks, setTasks] = useState<OfficeTask[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<TaskStatus | "ALL">("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const loadTasks = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api.get("/office-tasks"); setTasks(getArray<OfficeTask>(response.data)); }
    catch (cause) { setError(errorMessage(cause, "Unable to load office tasks.")); }
    finally { setLoading(false); }
  }, []);

  // Quiet reload: keeps the list on screen and any message in place.
  const refreshTasks = useCallback(async () => {
    try { const response = await api.get("/office-tasks"); setTasks(getArray<OfficeTask>(response.data)); }
    catch { /* The list on screen stays until the next refresh. */ }
  }, []);

  useEffect(() => { void loadTasks(); }, [loadTasks]);
  // New office work, or progress on it, arrives as a notification.
  useEffect(() => {
    const reload = () => void refreshTasks();
    window.addEventListener("crm:notifications-changed", reload);
    return () => window.removeEventListener("crm:notifications-changed", reload);
  }, [refreshTasks]);
  useEffect(() => {
    if (!canAssign) return;
    void api.get("/office-tasks/assignees").then((response) => setStaff(getArray<Staff>(response.data))).catch(() => setStaff([]));
  }, [canAssign]);

  const visibleTasks = useMemo(() => filter === "ALL" ? tasks : tasks.filter((task) => task.status === filter), [filter, tasks]);
  const counts = useMemo(() => ({ ALL: tasks.length, STARTED: tasks.filter((task) => task.status === "STARTED").length, IN_PROGRESS: tasks.filter((task) => task.status === "IN_PROGRESS").length, COMPLETED: tasks.filter((task) => task.status === "COMPLETED").length }), [tasks]);

  const createTask = async (event: FormEvent) => {
    event.preventDefault(); if (!title.trim() || !assigneeId) return;
    setSaving(true); setError("");
    try {
      await api.post("/office-tasks", { title: title.trim(), description: description.trim() || undefined, assigneeId, dueDate: dueDate || undefined });
      setTitle(""); setDescription(""); setAssigneeId(""); setDueDate(""); setFormOpen(false); await loadTasks();
    } catch (cause) { setError(errorMessage(cause, "Unable to assign office task.")); }
    finally { setSaving(false); }
  };

  const advance = async (task: OfficeTask) => {
    const status = nextStatus(task.status); if (!status || advancingId) return;
    // "Mark completed" takes the place of "Start task", so a double click
    // would otherwise finish the task; completing also cannot be undone.
    if (status === "COMPLETED" && !window.confirm(`Mark "${task.title}" as completed? This cannot be undone.`)) return;
    setError(""); setAdvancingId(task.id);
    try { await api.patch(`/office-tasks/${encodeURIComponent(task.id)}/status`, { status }); }
    catch (cause) { setError(errorMessage(cause, "Unable to update task status.")); }
    await refreshTasks();
    setAdvancingId(null);
  };

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Office operations</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Office work</h1><p className="mt-1 text-sm text-slate-500">{canAssign ? "Assign tasks to staff and managers, then follow their progress." : "Tasks assigned to you. Update the status as you work on them."}</p></div><div className="flex gap-2">{canAssign && <button type="button" onClick={() => setFormOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"><Plus size={17}/>Assign office work</button>}<button type="button" aria-label="Refresh tasks" onClick={() => void loadTasks()} className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50"><RefreshCw size={17}/></button></div></header>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="flex flex-wrap gap-2">{(["ALL", ...statuses] as const).map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full border px-3.5 py-2 text-xs font-semibold ${filter === status ? "border-emerald-800 bg-emerald-800 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{status === "ALL" ? "All tasks" : labels[status]} <span className="ml-1 opacity-75">{counts[status]}</span></button>)}</div>
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading office tasks…</div> : visibleTasks.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><ClipboardList className="mx-auto text-slate-300" size={32}/><h2 className="mt-3 text-sm font-bold text-slate-800">No {filter === "ALL" ? "office tasks" : labels[filter].toLowerCase() + " tasks"} yet</h2><p className="mt-1 text-sm text-slate-500">{canAssign ? "Assign a task to a staff member or manager to get started." : "Assigned office work will appear here."}</p></div> : <div className="grid gap-3 lg:grid-cols-2">{visibleTasks.map((task) => { const next = nextStatus(task.status); return <article key={task.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="font-bold text-slate-900">{task.title}</h2>{task.description && <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-600">{task.description}</p>}</div><span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${tones[task.status]}`}>{labels[task.status]}</span></div><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><UserRound size={14}/>{displayName(task.assignee)} · {task.assignee.role === "MANAGER" ? "Manager" : "Staff"}</span>{task.dueDate && <span>Due {new Date(task.dueDate).toLocaleDateString()}</span>}<span>Assigned by {displayName(task.createdBy)}</span></div>{next && <button type="button" disabled={advancingId !== null} onClick={() => void advance(task)} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">{next === "COMPLETED" ? <Check size={15}/> : <ClipboardList size={15}/>}{next === "COMPLETED" ? "Mark completed" : "Start task"}</button>}{task.completedAt && <p className="mt-3 text-xs font-medium text-emerald-700">Completed {new Date(task.completedAt).toLocaleDateString()}</p>}</article>; })}</div>}
    {formOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="office-task-title" className="w-full max-w-xl rounded-2xl bg-white shadow-2xl"><header className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 id="office-task-title" className="font-bold text-slate-900">Assign office work</h2><p className="mt-1 text-xs text-slate-500">Choose a staff member or manager to own this task.</p></div><button type="button" aria-label="Close" onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></header><form onSubmit={(event) => void createTask(event)} className="space-y-4 p-5">{error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<label className="block text-sm font-semibold text-slate-700">Task title<input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" placeholder="e.g. Prepare monthly inventory report"/></label><label className="block text-sm font-semibold text-slate-700">Description <span className="font-normal text-slate-400">(optional)</span><textarea maxLength={5000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" placeholder="Add instructions or expected outcome"/></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold text-slate-700">Assign to<select required value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"><option value="">Choose a person</option>{staff.map((person) => <option key={person.id} value={person.id}>{displayName(person)} · {person.role === "MANAGER" ? "Manager" : "Staff"}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Due date <span className="font-normal text-slate-400">(optional)</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"/></label></div>{staff.length === 0 && <p className="text-xs text-amber-700">No active staff or managers are available to assign.</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" disabled={saving || staff.length === 0} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Assigning…" : "Assign task"}</button></div></form></section></div>}
  </div>;
}

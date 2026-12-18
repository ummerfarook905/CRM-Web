import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Plus, RefreshCw, Sunrise, X } from "lucide-react";
import { api } from "../../api/axios";
import { useAppSelector } from "../../app/Hooks";
import { earlyDayFor as dayFor, EARLY_START_LATEST, isEarlyStartTime } from "../../utils/attendanceTiming";

type Status = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
interface EarlyStart {
  id: string; date: string; startTime: string; reason: string | null; status: Status;
  staffName: string | null; employeeNo: string | null; decisionNote: string | null;
  checkInFrom: string; checkInUntil: string; dayEnds: string; overtimeApplyFrom: string; overtimeApplyUntil: string;
  decidedBy: { firstName: string; lastName: string } | null;
}

const labels: Record<Status, string> = { PENDING: "Waiting for approval", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled" };
const tones: Record<Status, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-800",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  CANCELLED: "border-slate-200 bg-slate-50 text-slate-600",
};
const errorMessage = (cause: unknown, fallback: string): string => {
  const message = (cause as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  return typeof message === "string" && message ? message : fallback;
};
const dayLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export default function EarlyCheckIn() {
  const role = useAppSelector((state) => state.auth.user?.role);
  const isReviewer = role === "admin" || role === "super_admin";
  const [items, setItems] = useState<EarlyStart[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "ALL">(isReviewer ? "PENDING" : "ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("07:00");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setLoading(true); setError(""); }
    try {
      const response = await api.get("/early-starts", { params: { limit: 100, ...(role === "manager" ? { mine: "true" } : {}) } });
      const rows: unknown = response.data?.data;
      setItems(Array.isArray(rows) ? rows as EarlyStart[] : []);
    } catch (cause) { if (!quiet) setError(errorMessage(cause, "Unable to load early check-in requests.")); }
    finally { if (!quiet) setLoading(false); }
  }, [role]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const reload = () => void load(true);
    window.addEventListener("crm:notifications-changed", reload);
    return () => window.removeEventListener("crm:notifications-changed", reload);
  }, [load]);

  const visible = useMemo(() => filter === "ALL" ? items : items.filter((item) => item.status === filter), [filter, items]);
  const count = (status: Status | "ALL") => status === "ALL" ? items.length : items.filter((item) => item.status === status).length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await api.post("/early-starts", { date, startTime, reason: reason.trim() || undefined });
      setFormOpen(false); setDate(""); setReason(""); setStartTime("07:00");
      await load(true);
    } catch (cause) { setError(errorMessage(cause, "Unable to send the request.")); }
    finally { setSaving(false); }
  };

  const act = async (item: EarlyStart, action: "APPROVED" | "REJECTED" | "CANCEL") => {
    let note: string | undefined;
    if (action === "REJECTED") {
      const answer = window.prompt(`Reject ${item.staffName ?? "this"}'s early check-in on ${dayLabel(item.date)}? Add a note for them (optional).`, "");
      if (answer === null) return;
      note = answer.trim() || undefined;
    }
    if (action === "CANCEL" && !window.confirm(`Cancel your early check-in on ${dayLabel(item.date)}? Your day will start at 9:00 AM.`)) return;
    setBusyId(item.id); setError("");
    try {
      if (action === "CANCEL") await api.patch(`/early-starts/${item.id}/cancel`);
      else await api.patch(`/early-starts/${item.id}/decision`, { decision: action, note });
    } catch (cause) { setError(errorMessage(cause, "Unable to update the request.")); }
    await load(true);
    setBusyId(null);
  };

  const startOk = isEarlyStartTime(startTime);
  const preview = dayFor(startTime);
  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Attendance</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Early check-in</h1>
        <p className="mt-1 text-sm text-slate-500">{isReviewer
          ? "Staff travelling to a distant site can start early. Approve a request and that day runs 8h 30m from the early start."
          : "Travelling to a distant site? Ask to start early. Once approved, your 8h 30m day and overtime window move with your start time."}</p>
      </div>
      <div className="flex gap-2">
        {!isReviewer && <button type="button" onClick={() => setFormOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"><Plus size={17}/>Request early check-in</button>}
        <button type="button" aria-label="Refresh" onClick={() => void load()} className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50"><RefreshCw size={17}/></button>
      </div>
    </header>
    {error && !formOpen && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="flex flex-wrap gap-2">{(["PENDING", "APPROVED", "ALL", "REJECTED", "CANCELLED"] as const).map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full border px-3.5 py-2 text-xs font-semibold ${filter === status ? "border-emerald-800 bg-emerald-800 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{status === "ALL" ? "All" : status === "PENDING" ? "Pending" : labels[status]} <span className="ml-1 opacity-75">{count(status)}</span></button>)}</div>
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading requests…</div>
      : visible.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><Sunrise className="mx-auto text-slate-300" size={32}/><h2 className="mt-3 text-sm font-bold text-slate-800">No requests here</h2><p className="mt-1 text-sm text-slate-500">{isReviewer ? "Requests from staff will appear here." : "Your early check-in requests will appear here."}</p></div>
      : <div className="grid gap-3 lg:grid-cols-2">{visible.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">{isReviewer ? `${item.staffName ?? "Staff"}${item.employeeNo ? ` · ${item.employeeNo}` : ""}` : dayLabel(item.date)}</h2>
            <p className="mt-1 text-sm text-slate-600">{isReviewer ? `${dayLabel(item.date)} · ` : ""}Start {item.checkInFrom}, day ends {item.dayEnds}</p>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${tones[item.status]}`}>{labels[item.status]}</span>
        </div>
        {item.reason && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">“{item.reason}”</p>}
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
          <div><dt className="text-slate-400">Check in</dt><dd className="font-semibold text-slate-700">{item.checkInFrom}–{item.checkInUntil}</dd></div>
          <div><dt className="text-slate-400">Day ends</dt><dd className="font-semibold text-slate-700">{item.dayEnds}</dd></div>
          <div><dt className="text-slate-400">Overtime apply</dt><dd className="font-semibold text-slate-700">{item.overtimeApplyFrom}–{item.overtimeApplyUntil}</dd></div>
        </dl>
        {item.decidedBy && item.status !== "CANCELLED" && <p className="mt-3 text-xs text-slate-500">{labels[item.status]} by {item.decidedBy.firstName} {item.decidedBy.lastName}{item.decisionNote ? `: ${item.decisionNote}` : ""}</p>}
        <div className="mt-4 flex gap-2">
          {isReviewer && item.status === "PENDING" && <>
            <button type="button" disabled={busyId !== null} onClick={() => void act(item, "APPROVED")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"><Check size={15}/>Approve</button>
            <button type="button" disabled={busyId !== null} onClick={() => void act(item, "REJECTED")} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><X size={15}/>Reject</button>
          </>}
          {!isReviewer && (item.status === "PENDING" || item.status === "APPROVED") && item.date >= todayIst() &&
            <button type="button" disabled={busyId !== null} onClick={() => void act(item, "CANCEL")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel request</button>}
        </div>
      </article>)}</div>}
    {formOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="early-title" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 id="early-title" className="font-bold text-slate-900">Request early check-in</h2><p className="mt-1 text-xs text-slate-500">An admin has to approve it before that day.</p></div><button type="button" aria-label="Close" onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></header>
        <form onSubmit={(event) => void submit(event)} className="space-y-4 p-5">
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">Date<input required type="date" min={todayIst()} value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"/></label>
            <label className="block text-sm font-semibold text-slate-700">Start time <span className="font-normal text-slate-400">(before 9:00 AM)</span><input required type="time" max={EARLY_START_LATEST} value={startTime} onChange={(event) => setStartTime(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"/></label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">Reason <span className="font-normal text-slate-400">(optional)</span><textarea maxLength={500} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" placeholder="e.g. Travelling to the Kochi site"/></label>
          {startOk
            ? <p className="rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">If approved: check in {preview.checkIn}. Your 8h 30m day ends at {preview.ends}. Apply for overtime {preview.overtime} if you need it.</p>
            : <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">Choose a start time before 9:00 AM, the usual check-in.</p>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" disabled={saving || !date || !startOk} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Sending…" : "Send request"}</button></div>
        </form>
      </section>
    </div>}
  </div>;
}

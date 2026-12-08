import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/axios";
import { useAppSelector } from "../../app/Hooks";
import { notificationPath, notifyNotificationsChanged } from "../../utils/notificationRouting";
import { enableWebPush, notificationPermission, pushRole, webPushSupported } from "../../utils/webPush";

type NotificationItem = {
  id: string;
  title?: string;
  message?: string;
  isRead?: boolean;
  type?: string | null;
  referenceType?: string | null;
};

const PROMPT_DISMISSED_KEY = "crm.webPush.promptDismissed";

export default function NotificationToast() {
  const navigate = useNavigate();
  const role = useAppSelector((state) => state.auth.user?.role);
  const knownIds = useRef<Set<string> | null>(null);
  const [notification, setNotification] = useState<NotificationItem | null>(null);
  const [showPushPrompt, setShowPushPrompt] = useState(false);

  const check = useCallback(async () => {
    try {
      const response = await api.get("/notifications", { params: { page: 1, limit: 20 } });
      const rows = response.data?.data;
      if (!Array.isArray(rows)) return;
      const unread = (rows as NotificationItem[]).filter((item) => !item.isRead);
      const currentIds = new Set(unread.map((item) => String(item.id)));
      if (knownIds.current !== null) {
        const incoming = unread.find((item) => !knownIds.current?.has(String(item.id)));
        if (incoming) {
          setNotification(incoming);
          notifyNotificationsChanged();
          window.setTimeout(() => setNotification((current) => current?.id === incoming.id ? null : current), 7000);
        }
      }
      knownIds.current = currentIds;
    } catch { /* Notification polling is best effort. */ }
  }, []);

  // Poll as a fallback; a push message from the service worker checks at once.
  useEffect(() => {
    void check();
    const interval = window.setInterval(() => void check(), 20000);
    const onPush = (event: MessageEvent) => {
      if (event.data?.type === "crm:push") void check();
    };
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      window.clearInterval(interval);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [check]);

  // Re-register an already allowed browser (new device token, new login);
  // otherwise offer to turn push on once.
  useEffect(() => {
    if (!role || !webPushSupported()) return;
    const permission = notificationPermission();
    if (permission === "granted") {
      void enableWebPush(pushRole(role)).catch(() => undefined);
    } else if (permission === "default" && localStorage.getItem(PROMPT_DISMISSED_KEY) !== "1") {
      setShowPushPrompt(true);
    }
  }, [role]);

  const turnOnPush = async () => {
    setShowPushPrompt(false);
    try {
      await enableWebPush(pushRole(role), true);
    } catch { /* The bell keeps working without push. */ }
  };

  const dismissPushPrompt = () => {
    localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
    setShowPushPrompt(false);
  };

  return (
    <>
      {showPushPrompt && (
        <aside role="dialog" aria-label="Enable desktop notifications" className="fixed bottom-4 right-4 z-[120] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:right-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BellRing size={19} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">Get desktop notifications</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">Be alerted about work, office work, attendance and overtime even when this tab is in the background.</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void turnOnPush()} className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900">Turn on</button>
                <button type="button" onClick={dismissPushPrompt} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">Not now</button>
              </div>
            </div>
          </div>
        </aside>
      )}
      {notification && (
        <aside role="status" aria-live="polite" className="fixed right-4 top-20 z-[120] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl sm:right-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BellRing size={19} /></span>
            <button
              type="button"
              onClick={() => { navigate(notificationPath(role, notification)); setNotification(null); }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">New notification</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{notification.title || "CRM notification"}</p>
              <p className="mt-1 text-sm leading-5 text-slate-600">{notification.message || "You have a new update."}</p>
            </button>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotification(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={17} /></button>
          </div>
        </aside>
      )}
    </>
  );
}

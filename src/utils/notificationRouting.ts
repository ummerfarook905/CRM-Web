import { pushRole } from "./webPush";

/** Page a notification is about, matching public/push-sw.js. */
export function notificationPath(role: string | undefined, item: { type?: string | null; referenceType?: string | null }): string {
  const portal = pushRole(role);
  const type = String(item.type ?? "").toUpperCase();
  const ref = String(item.referenceType ?? "").toLowerCase();
  const base = portal === "manager" ? "/manager" : "/admin";
  if (portal === "employee") {
    if (ref === "leave" || type === "LEAVE_DECISION") return "/leave-applications";
    if (ref === "earlystart" || type.startsWith("EARLY_START")) return "/early-check-in";
    return "/office-work";
  }
  if (ref === "officetask" || type.startsWith("OFFICE_TASK")) return `${base}/OfficeWork`;
  if (ref === "earlystart" || type.startsWith("EARLY_START")) return `${base}/EarlyCheckIn`;
  if (ref === "overtime" || type.startsWith("OVERTIME")) return portal === "manager" ? "/manager/Overtime1" : "/admin/Overtime";
  if (ref === "attendance" || type.startsWith("ATTENDANCE")) return `${base}/Attendance`;
  if (ref === "workorder" || type.startsWith("WORK_")) return `${base}/WorkMonitoring`;
  if (ref === "leave" || type === "LEAVE_DECISION") return `${base}/LeaveApplications`;
  return `${base}/dashboard`;
}

/** Tells the bell (TopNav) to reload its unread count. */
export const notifyNotificationsChanged = () =>
  window.dispatchEvent(new Event("crm:notifications-changed"));


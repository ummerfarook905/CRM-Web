/* SPECTERRA web push service worker: shows pushes and opens the right page. */
const ROUTES = {
  admin: {
    officeTask: "/admin/OfficeWork",
    earlyStart: "/admin/EarlyCheckIn",
    overtime: "/admin/Overtime",
    attendance: "/admin/Attendance",
    workOrder: "/admin/WorkMonitoring",
    leave: "/admin/LeaveApplications",
    fallback: "/admin/dashboard",
  },
  manager: {
    officeTask: "/manager/OfficeWork",
    earlyStart: "/manager/EarlyCheckIn",
    overtime: "/manager/Overtime1",
    attendance: "/manager/Attendance",
    workOrder: "/manager/WorkMonitoring",
    leave: "/manager/LeaveApplications",
    fallback: "/manager/dashboard",
  },
  employee: {
    officeTask: "/office-work",
    earlyStart: "/early-check-in",
    leave: "/leave-applications",
    fallback: "/office-work",
  },
};

function targetPath(data) {
  const role = new URL(self.location.href).searchParams.get("role") || "admin";
  const routes = ROUTES[role] || ROUTES.admin;
  const type = String(data.type || "").toUpperCase();
  const ref = String(data.referenceType || "").toLowerCase();
  if (ref === "officetask" || type.startsWith("OFFICE_TASK")) return routes.officeTask || routes.fallback;
  if (ref === "earlystart" || type.startsWith("EARLY_START")) return routes.earlyStart || routes.fallback;
  if (ref === "overtime" || type.startsWith("OVERTIME")) return routes.overtime || routes.fallback;
  if (ref === "attendance" || type.startsWith("ATTENDANCE")) return routes.attendance || routes.fallback;
  if (ref === "workorder" || type.startsWith("WORK_")) return routes.workOrder || routes.fallback;
  if (ref === "leave" || type === "LEAVE_DECISION") return routes.leave || routes.fallback;
  return routes.fallback;
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "SPECTERRA", body: event.data ? event.data.text() : "" };
  }
  const data = payload.data || {};
  event.waitUntil((async () => {
    await self.registration.showNotification(payload.title || "SPECTERRA update", {
      body: payload.body || "You have a new update.",
      icon: "/specterra.png",
      badge: "/specterra.png",
      tag: data.notificationId || undefined,
      data,
    });
    // Let open tabs refresh their bell and lists immediately.
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    tabs.forEach((tab) => tab.postMessage({ type: "crm:push", data }));
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(targetPath(event.notification.data || {}), self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find((client) => new URL(client.url).origin === self.location.origin);
    if (tab) {
      await tab.focus();
      return tab.navigate(url);
    }
    return self.clients.openWindow(url);
  })());
});

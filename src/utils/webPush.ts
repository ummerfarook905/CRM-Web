import { api } from "../api/axios";

/**
 * Browser push (Web Push / VAPID) for the web portal. The server sends to
 * every subscription registered here, alongside the mobile app's FCM tokens.
 */
export type PushRole = "admin" | "manager" | "employee";

const SUBSCRIPTION_KEY = "crm.webPush.subscription";

export const webPushSupported = (): boolean =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export const notificationPermission = (): NotificationPermission | "unsupported" =>
  webPushSupported() ? Notification.permission : "unsupported";

export const pushRole = (role: string | undefined | null): PushRole =>
  role === "manager" ? "manager" : role === "employee" ? "employee" : "admin";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

/**
 * Registers the service worker, subscribes and stores the subscription on the
 * server. Asks for permission only when `prompt` is true (call that from a
 * click). Returns false when push is unsupported, denied or not configured.
 */
export async function enableWebPush(role: PushRole, prompt = false): Promise<boolean> {
  if (!webPushSupported()) return false;
  if (Notification.permission === "denied") return false;
  if (Notification.permission === "default") {
    if (!prompt) return false;
    if ((await Notification.requestPermission()) !== "granted") return false;
  }
  const keyResponse = await api.get("/notifications/web-push/public-key");
  const publicKey = (keyResponse.data?.data ?? keyResponse.data)?.publicKey as string | null | undefined;
  if (!publicKey) return false; // Server has no VAPID keys configured.

  const registration = await navigator.serviceWorker.register(`/push-sw.js?role=${role}`, { scope: "/" });
  await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
  const token = JSON.stringify(subscription.toJSON());
  await api.patch("/notifications/devices", {
    token,
    platform: "WEB",
    deviceName: `Web · ${navigator.userAgent.slice(0, 150)}`,
  });
  localStorage.setItem(SUBSCRIPTION_KEY, token);
  return true;
}

/** Removes this browser's subscription (call before the session is cleared). */
export async function disableWebPush(accessToken?: string | null): Promise<void> {
  const token = localStorage.getItem(SUBSCRIPTION_KEY);
  localStorage.removeItem(SUBSCRIPTION_KEY);
  if (!webPushSupported()) return;
  try {
    if (token) {
      await api.post(
        "/notifications/devices/remove",
        { token },
        accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
      );
    }
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    // Best effort: the server also drops subscriptions the browser rejects.
  }
}

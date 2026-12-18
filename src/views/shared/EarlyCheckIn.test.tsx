import { configureStore } from "@reduxjs/toolkit";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../../api/axios";
import { earlyDayFor as dayFor } from "../../utils/attendanceTiming";
import EarlyCheckIn from "./EarlyCheckIn";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const button = (name: string) => [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === name);
const request = (status: string) => ({
  id: "r1", date: "2026-12-21", startTime: "07:00", reason: "Kochi site", status, staffName: "Asha K", employeeNo: "EMP-1",
  decisionNote: null, decidedBy: null, checkInFrom: "7:00 AM", checkInUntil: "7:30 AM", dayEnds: "3:30 PM",
  overtimeApplyFrom: "3:15 PM", overtimeApplyUntil: "3:45 PM",
});
let root: Root | undefined;
const render = async (role: string) => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const store = configureStore({ reducer: { auth: () => ({ user: { role } }) } });
  await act(async () => root!.render(<Provider store={store}><EarlyCheckIn /></Provider>));
};
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; document.body.innerHTML = ""; });

it("works out the day from the start time", () => {
  expect(dayFor("07:00")).toEqual({ checkIn: "7:00 AM–7:30 AM", ends: "3:30 PM", overtime: "3:15 PM–3:45 PM" });
  expect(dayFor("08:30")).toEqual({ checkIn: "8:30 AM–9:00 AM", ends: "5:00 PM", overtime: "4:45 PM–5:15 PM" });
});

it("lets an admin approve a pending request", async () => {
  let status = "PENDING";
  vi.spyOn(api, "get").mockImplementation(async () => ({ data: { data: [request(status)] } }));
  const patch = vi.spyOn(api, "patch").mockImplementation(async () => { status = "APPROVED"; return { data: {} }; });
  await render("admin");
  expect(document.body.textContent).toContain("Asha K");
  await act(async () => button("Approve")!.click());
  expect(patch).toHaveBeenCalledWith("/early-starts/r1/decision", { decision: "APPROVED", note: undefined });
  expect(button("Approve")).toBeUndefined();
});

it("lets staff send a request with a date and start time", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { data: [] } });
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} });
  await render("employee");
  expect(button("Approve")).toBeUndefined();
  await act(async () => button("Request early check-in")!.click());
  const set = (element: HTMLInputElement, value: string) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const dialog = document.querySelector('[role="dialog"]')!;
  await act(async () => set(dialog.querySelector('input[type="date"]')!, "2026-12-21"));
  const time = dialog.querySelector<HTMLInputElement>('input[type="time"]')!;
  await act(async () => set(time, "09:15"));
  expect(dialog.textContent).toContain("before 9:00 AM, the usual check-in");
  expect(button("Send request")!.disabled).toBe(true);
  await act(async () => set(time, "05:45"));
  expect(dialog.textContent).toContain("ends at 2:15 PM");
  await act(async () => button("Send request")!.click());
  expect(post).toHaveBeenCalledWith("/early-starts", { date: "2026-12-21", startTime: "05:45", reason: undefined });
});

import { configureStore } from "@reduxjs/toolkit";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../../api/axios";
import OfficeTasks from "./OfficeTasks";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const task = (status: string) => ({
  id: "t1", title: "File GST", description: null, status, dueDate: null, createdAt: "2026-12-18", completedAt: null,
  assignee: { id: "u2", firstName: "Asha", lastName: "K", email: "", role: "EMPLOYEE" },
  createdBy: { firstName: "Ravi", lastName: "M" },
});
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === name);
let root: Root;
const render = async () => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const store = configureStore({ reducer: { auth: () => ({ user: { role: "admin" } }) } });
  await act(async () => root.render(<Provider store={store}><OfficeTasks /></Provider>));
};
const serve = (current: () => string) => vi.spyOn(api, "get").mockImplementation(async (url) =>
  ({ data: { data: url === "/office-tasks" ? [task(current())] : [] } }));

afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; vi.restoreAllMocks(); });

it("starts then completes a task", async () => {
  let status = "STARTED";
  serve(() => status);
  const patch = vi.spyOn(api, "patch").mockImplementation(async (_url, body) => {
    status = (body as { status: string }).status;
    return { data: {} };
  });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await render();
  await act(async () => button("Start task")!.click());
  await act(async () => button("Mark completed")!.click());
  expect(patch).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true);
  await act(async () => button("Mark completed")!.click());
  expect(patch.mock.calls.map(([, body]) => body)).toEqual([{ status: "IN_PROGRESS" }, { status: "COMPLETED" }]);
  expect(button("Mark completed")).toBeUndefined();
});

it("shows the server's reason when an update is refused", async () => {
  serve(() => "STARTED");
  vi.spyOn(api, "patch").mockRejectedValue({ response: { data: { message: "Just updated by someone else" } } });
  await render();
  await act(async () => button("Start task")!.click());
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("Just updated by someone else");
});

it("reloads when a notification arrives", async () => {
  let status = "STARTED";
  serve(() => status);
  await render();
  status = "IN_PROGRESS";
  await act(async () => { window.dispatchEvent(new Event("crm:notifications-changed")); });
  expect(button("Mark completed")).toBeDefined();
});

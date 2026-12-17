import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { api } from "../../api/axios";
import OfficeWorkSummary from "./OfficeWorkSummary";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

it("shows a staff member's status change on the dashboard when the notification arrives", async () => {
  let status = "STARTED";
  vi.spyOn(api, "get").mockImplementation(async () => ({ data: { data: [
    { id: "t", title: "File GST", status, updatedAt: "2026-12-18T05:00:00.000Z", assignee: { firstName: "Asha", lastName: "K" } },
  ] } }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<MemoryRouter><OfficeWorkSummary path="/admin/OfficeWork" /></MemoryRouter>));
  expect(host.textContent).toContain("1Not started0In progress0Completed");
  status = "COMPLETED";
  await act(async () => { window.dispatchEvent(new Event("crm:notifications-changed")); });
  expect(host.textContent).toContain("0Not started0In progress1Completed");
  await act(async () => root.unmount());
});

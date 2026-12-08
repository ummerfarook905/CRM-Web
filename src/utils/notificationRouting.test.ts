import { describe, expect, it } from "vitest";
import { notificationPath } from "./notificationRouting";

describe("notificationPath", () => {
  it("routes admins to the page a notification is about", () => {
    expect(notificationPath("admin", { type: "OFFICE_TASK_UPDATED", referenceType: "officeTask" })).toBe("/admin/OfficeWork");
    expect(notificationPath("admin", { type: "OVERTIME_REQUESTED", referenceType: "overtime" })).toBe("/admin/Overtime");
    expect(notificationPath("admin", { type: "ATTENDANCE_EXCEPTION", referenceType: "attendance" })).toBe("/admin/Attendance");
    expect(notificationPath("super_admin", { type: "WORK_STATUS_UPDATED", referenceType: "workOrder" })).toBe("/admin/WorkMonitoring");
  });

  it("uses the manager and employee portals", () => {
    expect(notificationPath("manager", { type: "OVERTIME_REQUESTED" })).toBe("/manager/Overtime1");
    expect(notificationPath("manager", { type: "WORK_STATUS_UPDATED", referenceType: "workOrder" })).toBe("/manager/WorkMonitoring");
    expect(notificationPath("employee", { type: "OFFICE_TASK_ASSIGNED", referenceType: "officeTask" })).toBe("/office-work");
  });
});

// @vitest-environment jsdom
// US 20359: compliance follow-up tasks — create, one open task per item,
// task states, completing never removes the item, persistence and
// corrupt-data safety.
import { describe, expect, it } from "vitest";
import {
  COMPLIANCE_TASK_STORAGE_KEY,
  __reloadComplianceTasksForTest,
  __resetComplianceTasksForTest,
  createComplianceTask,
  getComplianceTasks,
  openTaskForItem,
  taskForItem,
  taskState,
  updateComplianceTaskStatus,
} from "./complianceTaskStore";
import { buildComplianceItems } from "./complianceItems";

const input = (itemKey = "physical:206") => ({
  itemKey,
  subject: "Physicals: Annual Physical Appointment – Michael Rodriguez – 01/01/2026",
  description: "Schedule and document",
  assignedTo: "Maria Santos",
  dueDate: "12/01/2026",
});
const tasks = () => {
  const r = getComplianceTasks();
  return r.status === "ok" ? r.tasks : [];
};

describe("create / duplicates / states", () => {
  it("creates an Open task with history", () => {
    __resetComplianceTasksForTest();
    const r = createComplianceTask(input());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.task.status).toBe("Open");
    expect(r.task.assignedTo).toBe("Maria Santos");
    expect(r.task.history.length).toBe(1);
    expect(taskState(tasks(), "physical:206")).toBe("Assigned / Open");
    expect(taskState(tasks(), "dental:208")).toBe("Not Assigned");
  });

  it("refuses a second open task for the same item", () => {
    __resetComplianceTasksForTest();
    expect(createComplianceTask(input()).ok).toBe(true);
    expect(createComplianceTask(input())).toMatchObject({ ok: false, reason: "duplicate" });
    expect(tasks().length).toBe(1);
  });

  it("In Progress / On Hold stay Assigned; Completed and Cancelled close it", () => {
    __resetComplianceTasksForTest();
    const r = createComplianceTask(input());
    if (!r.ok) throw new Error("create");
    updateComplianceTaskStatus(r.task.id, "On Hold");
    expect(taskState(tasks(), "physical:206")).toBe("Assigned / Open");
    updateComplianceTaskStatus(r.task.id, "Completed");
    expect(taskState(tasks(), "physical:206")).toBe("Completed");
    expect(openTaskForItem(tasks(), "physical:206")).toBe(undefined);
    // A new follow-up is allowed once none is open.
    const again = createComplianceTask(input());
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(taskForItem(tasks(), "physical:206")?.id).toBe(again.task.id);
    updateComplianceTaskStatus(again.task.id, "Cancelled");
    // Only Cancelled after a Completed one → still shows Completed.
    expect(taskState(tasks(), "physical:206")).toBe("Completed");
  });

  it("only Cancelled tasks → Not Assigned", () => {
    __resetComplianceTasksForTest();
    const r = createComplianceTask(input("dental:208"));
    if (!r.ok) throw new Error("create");
    updateComplianceTaskStatus(r.task.id, "Cancelled");
    expect(taskState(tasks(), "dental:208")).toBe("Not Assigned");
  });

  it("completing a task does not remove the compliance item", () => {
    __resetComplianceTasksForTest();
    const r = createComplianceTask(input());
    if (!r.ok) throw new Error("create");
    updateComplianceTaskStatus(r.task.id, "Completed");
    expect(buildComplianceItems([1]).some((i) => i.key === "physical:206")).toBe(true);
  });

  it("validates subject, assignee and due date", () => {
    __resetComplianceTasksForTest();
    expect(createComplianceTask({ ...input(), subject: " " }).ok).toBe(false);
    expect(createComplianceTask({ ...input(), assignedTo: "" }).ok).toBe(false);
    expect(createComplianceTask({ ...input(), dueDate: "12/1" }).ok).toBe(false);
  });
});

describe("persistence", () => {
  it("tasks survive a reload", () => {
    __resetComplianceTasksForTest();
    const r = createComplianceTask(input());
    if (!r.ok) throw new Error("create");
    expect(window.localStorage.getItem(COMPLIANCE_TASK_STORAGE_KEY)).toContain(r.task.id);
    __reloadComplianceTasksForTest();
    expect(tasks().map((t) => t.id)).toEqual([r.task.id]);
  });

  it("corrupt data is reported, left as found and never overwritten", () => {
    __resetComplianceTasksForTest();
    window.localStorage.setItem(COMPLIANCE_TASK_STORAGE_KEY, "{bad");
    __reloadComplianceTasksForTest();
    expect(getComplianceTasks().status).toBe("error");
    expect(createComplianceTask(input())).toMatchObject({ ok: false, reason: "unreadable" });
    expect(window.localStorage.getItem(COMPLIANCE_TASK_STORAGE_KEY)).toBe("{bad");
  });
});

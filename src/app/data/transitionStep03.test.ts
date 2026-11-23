// @vitest-environment jsdom
// US 20274 (Transitioning Step 03) — Phase 1: workflow fields, deadlines,
// Ready for Review rules, contributor / reviewer tasks, overdue.
import { describe, expect, it } from "vitest";
import {
  READY_FOR_REVIEW_DATE_MESSAGE,
  READY_FOR_REVIEW_REVIEWER_MESSAGE,
  __resetTransitionSummariesForTest,
  createTransitionSummary,
  effectiveTransition,
  getTransitionSummarySnapshot,
  updateTransitionSummaryContent,
  type TransitionWorkflowFields,
} from "./transitionSummaryStore";
import {
  __resetSummaryTasksForTest,
  getSummaryTasks,
  isSummaryTaskOverdue,
  type SummaryTask,
} from "./transitionSummaryTaskStore";
import {
  __resetTransitionRequestsForTest,
  createTransitionRequest,
  decideTransitionRequest,
} from "./transitionRequestStore";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import { getUnfinalizedTransitionSummariesForProgram } from "./mockYouthProgramData";
import { addDaysMdy, transitionDeadlines } from "../lib/transitionDeadlines";
import {
  planConnectionsInRange,
  planConnectionsOn,
  removePlanConnection,
} from "../lib/transitionPlanCalendar";
import { printTransitionPlan } from "../lib/printTransitionPlan";
import type { PlanConnection } from "./transitionSummaryStore";
import {
  TRANSITION_CHECKLIST_CODES,
  checklistGroups,
} from "./transitionChecklistCodes";
import {
  CHECKLIST_STATUS_OPTIONS,
  updateTransitionChecklist,
} from "./transitionSummaryStore";
import {
  advanceSummaryWorkflow,
  getReviewNotifications,
  summaryTaskState,
  syncContributorTasks,
} from "../lib/transitionTasks";

const YOUTH = "20"; // Daniel White — Bernardin (Program 3)
const staff = () => eligibleStaffOptions().map((o) => o.id);
let n = 0;
const newId = () => `TS-STEP03-${++n}`;

function reset() {
  window.localStorage.clear();
  __resetTransitionSummariesForTest();
  __resetSummaryTasksForTest();
}

function internal(transition?: TransitionWorkflowFields) {
  const id = newId();
  const r = createTransitionSummary({
    id,
    youthId: YOUTH,
    type: "Internal",
    content: { details: { plannedStatus: "Planned Transition" } },
    transition,
  });
  if (!r.ok) throw new Error(r.message);
  return id;
}
const rec = (id: string) => getTransitionSummarySnapshot().records[id];
const rev = (id: string) => rec(id).revision ?? 0;
function saveWorkflow(id: string, t: TransitionWorkflowFields) {
  const r = updateTransitionSummaryContent({
    id,
    youthId: YOUTH,
    type: "Internal",
    content: {},
    transition: t,
  });
  if (!r.ok) throw new Error(r.message);
  syncContributorTasks(r.record);
  return r.record;
}
const advance = (id: string, action: "Ready for Review" | "Finalized") =>
  advanceSummaryWorkflow({
    id,
    youthId: YOUTH,
    action,
    expectedRevision: rev(id),
    actor: "Tester",
  });
const tasks = (id: string) =>
  getSummaryTasks().filter((t: SummaryTask) => t.summaryId === id);

describe("Deadlines (AC-05) — from the Actual date only", () => {
  it("Planned +7 / +14, Unplanned +14 / +21", () => {
    expect(
      transitionDeadlines({ actualDate: "11/20/2026", plannedStatus: "Planned Transition" }),
    ).toEqual({ submitBy: "11/27/2026", finalizeBy: "12/04/2026" });
    expect(
      transitionDeadlines({ actualDate: "11/20/2026", plannedStatus: "Unplanned Transition" }),
    ).toEqual({ submitBy: "12/04/2026", finalizeBy: "12/11/2026" });
    expect(transitionDeadlines({ actualDate: "11/20/2026" })).toBe(null);
    expect(transitionDeadlines({ plannedStatus: "Planned Transition" })).toBe(null);
    expect(addDaysMdy("12/28/2026", 7)).toBe("01/04/2027");
  });

  it("the Expected date is never used", () => {
    reset();
    const id = internal({ expectedDate: "11/20/2026" });
    const t = effectiveTransition(rec(id));
    expect(t.expectedDate).toBe("11/20/2026");
    expect(t.actualDate).toBe(undefined);
    expect(transitionDeadlines(t)).toBe(null);
  });
});

describe("Create (AC-01 / AC-02)", () => {
  it("a summary can be created whatever the transition request status", () => {
    reset();
    __resetTransitionRequestsForTest();
    const req = createTransitionRequest({
      youthId: YOUTH,
      expectedTransitionDate: "12/01/2026",
      rationale: "Test",
      requester: "Tester",
      programId: 3,
      programName: "Bernardin",
      approver: "Approver",
      source: "Manual",
    });
    expect(req.ok).toBe(true);
    // Pending request → create OK.
    expect(internal().length > 0).toBe(true);
    if (req.ok)
      decideTransitionRequest(req.request.id, {
        status: "Rejected",
        comment: "No",
        by: "Approver",
      });
    // Rejected request → create OK.
    expect(internal().length > 0).toBe(true);
  });

  it("Expected Transition Date pre-fill is stored as Expected only, with createdBy", () => {
    reset();
    const id = internal({ expectedDate: "12/15/2026" });
    expect(rec(id).transition?.expectedDate).toBe("12/15/2026");
    expect(typeof rec(id).transition?.createdBy).toBe("string");
    expect(
      (rec(id).content as { details?: { transitionDate?: string } }).details
        ?.transitionDate,
    ).toBe(undefined);
  });

  it("the Actual date is written to the Internal Transition Date too", () => {
    reset();
    const id = internal();
    saveWorkflow(id, { actualDate: "11/20/2026", actualTime: "9:00 AM" });
    expect(
      (rec(id).content as { details?: { transitionDate?: string } }).details
        ?.transitionDate,
    ).toBe("11/20/2026");
    expect(
      getUnfinalizedTransitionSummariesForProgram(3).find((r) => r.id === id)
        ?.transitionDate,
    ).toBe("11/20/2026");
  });

  it("validates time format and staff ids", () => {
    reset();
    const id = internal();
    const bad = updateTransitionSummaryContent({
      id, youthId: YOUTH, type: "Internal", content: {},
      transition: { actualTime: "25:00" },
    });
    expect(bad.ok).toBe(false);
    const badStaff = updateTransitionSummaryContent({
      id, youthId: YOUTH, type: "Internal", content: {},
      transition: { reviewerId: 999999 },
    });
    expect(badStaff.ok).toBe(false);
  });
});

describe("Ready for Review (AC-03 / AC-04) and tasks (AC-04 / AC-06)", () => {
  it("is refused without the Actual date + time, then without a Reviewer", () => {
    reset();
    const id = internal();
    expect(advance(id, "Ready for Review")).toMatchObject({
      ok: false,
      message: READY_FOR_REVIEW_DATE_MESSAGE,
    });
    saveWorkflow(id, { actualDate: "11/20/2026" });
    expect(advance(id, "Ready for Review")).toMatchObject({
      ok: false,
      message: READY_FOR_REVIEW_DATE_MESSAGE,
    });
    saveWorkflow(id, { actualDate: "11/20/2026", actualTime: "9:00 AM" });
    expect(advance(id, "Ready for Review")).toMatchObject({
      ok: false,
      message: READY_FOR_REVIEW_REVIEWER_MESSAGE,
    });
    expect(rec(id).status).toBe("Draft");
  });

  it("creates the reviewer task + notification; Finalized completes every open task", () => {
    reset();
    const [c1, c2, reviewer] = staff();
    const id = internal();
    saveWorkflow(id, {
      actualDate: "11/20/2026",
      actualTime: "9:00 AM",
      contributorIds: [c1, c2],
      reviewerId: reviewer,
    });
    const contrib = tasks(id).filter((t) => t.kind === "Contribute to Transition Summary");
    expect(contrib.length).toBe(2);
    expect(contrib.every((t) => t.dueDate === "11/27/2026")).toBe(true);

    const before = getReviewNotifications().length;
    const r = advance(id, "Ready for Review");
    expect(r.ok).toBe(true);
    expect(rec(id).status).toBe("Ready for Review");
    const review = tasks(id).find((t) => t.kind === "Review Transition Summary");
    expect(review?.assignedTo.id).toBe(String(reviewer));
    expect(review?.dueDate).toBe("12/04/2026");
    expect(review?.status).toBe("Open");
    expect(getReviewNotifications().length).toBe(before + 1);

    // Internal has no Reviewed step.
    expect(advance(id, "Finalized").ok).toBe(true);
    expect(rec(id).status).toBe("Finalized");
    expect(tasks(id).every((t) => t.status === "Completed")).toBe(true);
  });

  it("removing a contributor cancels their open task", () => {
    reset();
    const [c1, c2] = staff();
    const id = internal();
    saveWorkflow(id, { actualDate: "11/20/2026", contributorIds: [c1, c2] });
    saveWorkflow(id, { actualDate: "11/20/2026", contributorIds: [c1] });
    const byAssignee = Object.fromEntries(
      tasks(id).map((t) => [t.assignedTo.id, t.status]),
    );
    expect(byAssignee[String(c1)]).toBe("Open");
    expect(byAssignee[String(c2)]).toBe("Cancelled");
  });
});

describe("Overdue (AC-07)", () => {
  it("an open task past its due date is overdue until completed", () => {
    reset();
    const [c1] = staff();
    const id = internal();
    saveWorkflow(id, { actualDate: "01/05/2026", contributorIds: [c1] });
    const t = tasks(id)[0];
    expect(t.dueDate).toBe("01/12/2026");
    expect(isSummaryTaskOverdue(t, "01/12/2026")).toBe(false);
    expect(isSummaryTaskOverdue(t, "01/13/2026")).toBe(true);
    expect(isSummaryTaskOverdue({ ...t, status: "Completed" }, "01/13/2026")).toBe(false);
    expect(summaryTaskState(id, getSummaryTasks(), "02/01/2026").overdue).toBe(true);
    expect(
      getUnfinalizedTransitionSummariesForProgram(3).find((r) => r.id === id)
        ?.overdue,
    ).toBe(true);
  });
});

describe("Checklist (Phase 2: AC-10 / AC-11 / AC-12 / FR-10)", () => {
  it("Internal: 10 manual / 4 automation / 3 non-blueprint tasks; External has no BPTPRGNW", () => {
    const internal = checklistGroups("Internal");
    expect(internal.map((g) => [g.title, g.tasks.length])).toEqual([
      ["Blueprint Tasks – Manual", 10],
      ["Blueprint Tasks – Automation", 4],
      ["Non-Blueprint Tasks", 3],
    ]);
    const external = checklistGroups("External");
    expect(external.map((g) => g.tasks.length)).toEqual([10, 3, 3]);
    expect(external[1].tasks.some((t) => t.code === "BPTPRGNW")).toBe(false);
    // Sorted by `sort`.
    expect(internal[1].tasks.map((t) => t.code)).toEqual([
      "BPTPRGMO", "BPTPRGNW", "BPTSTFED", "BPTPASSCH",
    ]);
  });

  it("exactly the 4 status values", () => {
    expect([...CHECKLIST_STATUS_OPTIONS]).toEqual([
      "Complete", "Incomplete", "Ongoing at Transition", "Not Applicable",
    ]);
  });

  it("is config driven: a new active row appears, an inactive one does not", () => {
    const codes = [
      ...TRANSITION_CHECKLIST_CODES,
      { sort: 99, code: "NBPTNEW", name: "New task", section: "nonBlueprint" as const, performedBy: "manual" as const, active: true },
      { sort: 98, code: "NBPTOFF", name: "Off task", section: "nonBlueprint" as const, performedBy: "manual" as const, active: false },
    ];
    const g = checklistGroups("Internal", codes)[2];
    expect(g.tasks.map((t) => t.code)).toEqual(["NBPTNOTP", "NBPTNOTAD", "NBPTTRMED", "NBPTNEW"]);
  });

  it("saves per summary; editable until Finalized, then only the system may record", () => {
    reset();
    const [, , reviewer] = staff();
    const id = internal();
    expect(
      updateTransitionChecklist({ id, youthId: YOUTH, checklist: { NBPTNOTP: { status: "Complete" } } }).ok,
    ).toBe(true);
    expect(rec(id).checklist?.NBPTNOTP.status).toBe("Complete");
    expect(
      updateTransitionChecklist({ id, youthId: YOUTH, checklist: { NBPTNOTP: { status: "Bogus" as never } } }).ok,
    ).toBe(false);
    saveWorkflow(id, { actualDate: "11/20/2026", actualTime: "9:00 AM", reviewerId: reviewer });
    advance(id, "Ready for Review");
    // Still editable in review.
    expect(
      updateTransitionChecklist({ id, youthId: YOUTH, checklist: { NBPTNOTAD: { status: "Not Applicable" } } }).ok,
    ).toBe(true);
    advance(id, "Finalized");
    expect(
      updateTransitionChecklist({ id, youthId: YOUTH, checklist: { NBPTNOTAD: { status: "Complete" } } }).ok,
    ).toBe(false);
    expect(
      updateTransitionChecklist({
        id, youthId: YOUTH, bySystem: true,
        checklist: { BPTPASSCH: { status: "Complete", completedBySystem: true, at: new Date().toISOString() } },
      }).ok,
    ).toBe(true);
  });
});

describe("Plan calendar (Phase 3)", () => {
  const conn = (id: string, startDate: string, type: string, extra: Partial<PlanConnection> = {}): PlanConnection =>
    ({ id, type: type as PlanConnection["type"], startDate, endDate: startDate, participantList: [], startTime: "10:00", ...extra }) as PlanConnection;

  it("places connections on their days and in a view range", () => {
    const list = [
      conn("A", "11/20/2026", "Transition Meeting"),
      conn("B", "11/21/2026", "Milieu meeting", { endDate: "11/23/2026" }),
      conn("C", "bad", "Transition Shadow"),
    ];
    expect(planConnectionsOn(list, "2026-11-20").map((c) => c.id)).toEqual(["A"]);
    expect(planConnectionsOn(list, "2026-11-22").map((c) => c.id)).toEqual(["B"]);
    expect(planConnectionsInRange(list, "2026-11-01", "2026-11-30").map((c) => c.id)).toEqual(["A", "B"]);
    expect(removePlanConnection(list, "B").map((c) => c.id)).toEqual(["A", "C"]);
  });

  it("add / edit / delete through the summary save (Milieu meeting and Therapy Session allowed)", () => {
    reset();
    const id = internal();
    const save = (planConnections: PlanConnection[]) =>
      updateTransitionSummaryContent({ id, youthId: YOUTH, type: "Internal", content: { planConnections } });
    const a = conn("PC-1", "11/20/2026", "Milieu meeting");
    expect(save([a]).ok).toBe(true);
    expect(save([a, conn("PC-2", "11/21/2026", "Therapy Session")]).ok).toBe(true);
    expect(save([{ ...a, startDate: "11/25/2026" }]).ok).toBe(true);
    const plan = (rec(id).content as { planConnections?: PlanConnection[] }).planConnections ?? [];
    expect(plan.map((c) => [c.id, c.startDate])).toEqual([["PC-1", "11/25/2026"]]);
    expect(save([conn("PC-3", "11/20/2026", "Family Visit")]).ok).toBe(false);
  });

  it("Print opens a print window with the plan", () => {
    const written: string[] = [];
    let printed = false;
    const fake = {
      document: { write: (h: string) => written.push(h), close: () => {} },
      focus: () => {},
      print: () => { printed = true; },
    };
    const w = window as unknown as { open: unknown };
    const orig = w.open;
    w.open = () => fake;
    try {
      expect(
        printTransitionPlan({
          youthName: "Daniel White",
          summaryId: "TS-1",
          period: "November 2026",
          events: [{ date: "11/20/2026", time: "10:00", type: "Transition Meeting", participants: "Ann (Therapist)", location: "" }],
        }),
      ).toBe(true);
      expect(printed).toBe(true);
      expect(written.join("").includes("Transition Plan — Daniel White")).toBe(true);
      expect(written.join("").includes("November 2026")).toBe(true);
    } finally {
      w.open = orig;
    }
  });
});

// @vitest-environment jsdom
// US 20274 (Transitioning Step 03) — Phase 1: workflow fields, deadlines,
// Ready for Review rules, contributor / reviewer tasks, overdue.
import { describe, expect, it, vi } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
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
  TransitionChecklistTab,
  checklistLinkRoute,
} from "../components/admissions/TransitionChecklistTab";
import {
  CHECKLIST_STATUS_OPTIONS,
  updateTransitionChecklist,
  type ChecklistEntry,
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
    // US 20519: the External list (see the US 20519 tests below).
    expect(external.map((g) => g.tasks.length)).toEqual([27, 5, 14]);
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

describe("US 20519: External Checklist", () => {
  const codes = (type: "Internal" | "External") =>
    checklistGroups(type).map((g) => [g.title, g.tasks.map((t) => t.code)]);

  it("External: HomeBase / Non HomeBase titles and exactly the ticket's tasks (BPTTUTSES hidden)", () => {
    expect(codes("External")).toEqual([
      ["HomeBase Tasks – Manual", [
        "BPTCONT", "BPTRESDET", "BPTRELED", "BPTTRNMTG", "BPTGBMIL", "BPTORGSYS",
        "BPTSCHLYR", "BPTGRADES", "BPTTUTCON", "BPTEMPLY", "BPTFINLIT", "BPTJPP",
        "BPTPSOEN", "BPTMEDDH", "BPTINCD", "BPTLEGAL", "BPTPTP", "BPTGOALS",
        "BPTSUPPL", "BPTTRANITP", "BPTSUBTST", "BPTSUBPOA", "BPTDCFSIN",
        "BPTSCHRLT", "SHOWRECCONN", "NBPTTEST", "NBPTSIXWK",
      ]],
      ["HomeBase Tasks – Automation", ["BPTROLE", "BPTPRGMO", "BPTSTFED", "BPTMEDS", "BPTPASSCH"]],
      ["Non HomeBase Tasks", [
        "NBPTFINACT", "NBPTHOMEN", "NBPTRECS", "NBPTNOTAC", "NBPTSCHLP",
        "NBPTNOTP", "NBPTNOTAD", "NBPTSCHOLA", "NBPTSCHLTR", "NBPTMHREF",
        "NBPTVOCPL", "NBPTTRMED", "NBPTNOTSC", "NBPTSCHWTH",
      ]],
    ]);
    expect(TRANSITION_CHECKLIST_CODES.find((c) => c.code === "BPTTUTSES")?.active).toBe(false);
    const external = checklistGroups("External").flatMap((g) => g.tasks);
    for (const c of ["BPTSTFNR", "BPTINDTH", "BPTFAMTH", "BPTSHADO", "BPTGOALPP", "BPTSCHTAS", "BPTPRGNW", "BPTTUTSES"])
      expect(external.some((t) => t.code === c)).toBe(false);
    expect(external.find((t) => t.code === "SHOWRECCONN")?.name).toBe("Show recurring Connections");
    // Codes stay unique keys.
    const all = TRANSITION_CHECKLIST_CODES.map((c) => c.code);
    expect(new Set(all).size).toBe(all.length);
  });

  it("Internal: the same tasks, titles and links as before", () => {
    const internal = checklistGroups("Internal").map((g) => [
      g.title,
      g.tasks.map((t) => [t.code, t.name, t.link ?? null]),
    ]);
    expect(internal).toEqual([
      ["Blueprint Tasks – Manual", [
        ["BPTCONT", "Update Contact Information (Address, Phone, Email, Website)", "contact"],
        ["BPTSTFNR", "Create Relationships for New Program Staff", "relationships"],
        ["BPTTRNMTG", "Schedule All Necessary Transition Related Meetings", "plan"],
        ["BPTGBMIL", "Schedule Goodbye Milieu Meeting", "plan"],
        ["BPTINDTH", "Schedule Transition Therapy Session - Individual", "plan"],
        ["BPTFAMTH", "Schedule Transition Therapy Session - Family", "plan"],
        ["BPTSHADO", "Schedule Transition Shadow Day", "plan"],
        ["BPTMEDDH", "Dispose Of/Hand Off Excess Medication Associated With Prescriptions", "medications"],
        ["BPTGOALPP", "Update Point Person on Open Goal Records", "goals"],
        ["BPTSCHTAS", "Schedule Transition Academy Session", "plan"],
      ]],
      ["Blueprint Tasks – Automation", [
        ["BPTPRGMO", "Set Move Out Date for Old Program Enrollment Record", "programEnrollment"],
        ["BPTPRGNW", "Create New Program Enrollment Record", "programEnrollment"],
        ["BPTSTFED", "Set End Date for Outgoing Program Staff", "relationships"],
        ["BPTPASSCH", "Cancel Any Open Pass Schedules", "pass"],
      ]],
      ["Non-Blueprint Tasks", [
        ["NBPTNOTP", "Notify Parents", null],
        ["NBPTNOTAD", "Notify Admissions", null],
        ["NBPTTRMED", "Order Medications Needed for Transition Period", null],
      ]],
    ]);
    // Internal routes unchanged.
    expect(
      (["contact", "relationships", "medications", "goals", "programEnrollment", "pass", "plan"] as const).map(
        (l) => checklistLinkRoute(l, "20"),
      ),
    ).toEqual([
      "/constituents/20",
      "/constituents/20?section=relationships",
      "/constituents/20?tab=healthOverview",
      "/constituents/20?tab=treatmentPlanning",
      "/constituents/20?tab=programEnrollment",
      "/constituents/20?section=pass",
      null,
    ]);
  });

  it("every External manual HomeBase link opens an existing screen, the Plan tab, or is plain text", () => {
    // ?tab= / ?section= values ConstituentLeadDetailPage honours.
    const TABS = [
      "programEnrollment", "treatmentPlanning", "healthOverview", "academics",
      "tutorMatches", "employment", "financialLiteracy", "postSecondaryOptions",
      "incidents", "itp", "testing",
    ];
    const SECTIONS = ["relationships", "pass", "connections", "cpi"];
    const manual = checklistGroups("External")[0].tasks;
    const targets = Object.fromEntries(
      manual.map((t) => [t.code, t.link ? checklistLinkRoute(t.link, "20") : "plain text"]),
    );
    for (const [code, route] of Object.entries(targets)) {
      if (route === null || route === "plain text" || route === "/constituents/20") continue;
      const q = new URLSearchParams(route.split("?")[1]);
      if (q.has("tab")) expect(TABS, code).toContain(q.get("tab"));
      if (q.has("section")) expect(SECTIONS, code).toContain(q.get("section"));
    }
    expect(targets).toMatchObject({
      BPTRESDET: "/constituents/20?section=cpi",
      BPTRELED: "/constituents/20?section=relationships",
      BPTORGSYS: "plain text",
      BPTSCHLYR: "/constituents/20?tab=academics",
      BPTGRADES: "/constituents/20?tab=academics",
      BPTTUTCON: "/constituents/20?tab=tutorMatches",
      BPTEMPLY: "/constituents/20?tab=employment",
      BPTFINLIT: "/constituents/20?tab=financialLiteracy",
      BPTJPP: "plain text",
      BPTPSOEN: "/constituents/20?tab=postSecondaryOptions",
      BPTINCD: "/constituents/20?tab=incidents",
      BPTLEGAL: "/constituents/20?tab=incidents",
      BPTPTP: "/constituents/20?tab=treatmentPlanning",
      BPTGOALS: "/constituents/20?tab=treatmentPlanning",
      BPTSUPPL: "/constituents/20?tab=treatmentPlanning",
      BPTTRANITP: "/constituents/20?tab=itp",
      BPTSUBTST: "/constituents/20?tab=healthOverview&health=substance",
      BPTSUBPOA: "/constituents/20?tab=healthOverview&health=substance",
      BPTDCFSIN: "/constituents/20?tab=incidents",
      BPTSCHRLT: "/constituents/20?tab=academics",
      SHOWRECCONN: "/constituents/20?section=connections&view=series",
      NBPTTEST: "/constituents/20?tab=testing",
      NBPTSIXWK: null, // this summary's Plan tab
      BPTTRNMTG: null,
      BPTGBMIL: null,
    });
    // Automation rows: Roles → Constituent Details; Prescriptions → Health.
    expect(checklistLinkRoute("roles", "20")).toBe("/constituents/20");
    expect(checklistLinkRoute("medications", "20")).toBe("/constituents/20?tab=healthOverview");
  });

  it("External statuses survive a reload; legacy codes not in the list are ignored safely", async () => {
    reset();
    const created = createTransitionSummary({
      id: "TS-20519-1",
      youthId: YOUTH,
      type: "External",
      content: {
        youthName: "", dateOfBirth: "", admissionDate: "", transitionDate: "",
        lengthOfStay: "", generatedDate: "", finalizedBy: "", finalizedDate: "",
        programHistory: [], keyStaffHistory: [], narratives: [],
      } as never,
    });
    expect(created.ok).toBe(true);
    expect(
      updateTransitionChecklist({
        id: "TS-20519-1",
        youthId: YOUTH,
        checklist: {
          BPTINCD: { status: "Complete" },
          SHOWRECCONN: { status: "Ongoing at Transition" },
          NBPTSCHWTH: { status: "Not Applicable" },
          BPTOLDCODE: { status: "Complete" }, // a legacy / retired code
        },
      }).ok,
    ).toBe(true);
    // Reload: a fresh store module reads the saved data.
    vi.resetModules();
    const fresh = await import("./transitionSummaryStore");
    const saved = fresh.getTransitionSummarySnapshot().records["TS-20519-1"];
    expect(saved.checklist).toMatchObject({
      BPTINCD: { status: "Complete" },
      SHOWRECCONN: { status: "Ongoing at Transition" },
      NBPTSCHWTH: { status: "Not Applicable" },
    });
    // The legacy code is kept in storage but never shown as a task.
    const shown = checklistGroups("External").flatMap((g) => g.tasks.map((t) => t.code));
    expect(shown.includes("BPTOLDCODE")).toBe(false);
  });

  describe("tab", () => {
    const setup = (width: number) => {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
      window.matchMedia ??= ((query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      })) as unknown as typeof window.matchMedia;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
      const host = document.createElement("div");
      document.body.appendChild(host);
      return { host, root: createRoot(host) };
    };
    let where = "";
    function Where() {
      const l = useLocation();
      where = l.pathname + l.search;
      return null;
    }
    const tab = (
      type: "Internal" | "External",
      value: Record<string, ChecklistEntry> = {},
      opts: { readOnly?: boolean; onOpenPlan?: () => void; header?: ReactNode } = {},
    ) =>
      createElement(
        MemoryRouter,
        { initialEntries: ["/start"] },
        createElement(TransitionChecklistTab, {
          type,
          youthId: "20",
          value,
          readOnly: opts.readOnly ?? false,
          onChange: () => {},
          onOpenPlan: opts.onOpenPlan ?? (() => {}),
          header: opts.header,
        }),
        createElement(Where),
      );
    const button = (host: HTMLElement, text: string) =>
      [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);

    it("External: section titles, links, plain text, automation result, legacy code ignored", () => {
      const { host, root } = setup(1280);
      try {
        let plan = 0;
        act(() =>
          root.render(
            tab(
              "External",
              {
                BPTROLE: { status: "Complete", completedBySystem: true, at: "2026-11-20T15:00:00.000Z" },
                BPTMEDS: { status: "Incomplete", reason: "Simulated failure." },
                BPTOLDCODE: { status: "Complete" },
              },
              { onOpenPlan: () => plan++, header: createElement("p", null, "Anticipated Move Out") },
            ),
          ),
        );
        const titles = [...host.querySelectorAll("h4")].map((h) => h.textContent);
        expect(titles).toEqual([
          "HomeBase Tasks – Manual",
          "HomeBase Tasks – Automation",
          "Non HomeBase Tasks",
        ]);
        expect(host.textContent?.indexOf("Anticipated Move Out")).toBe(0);
        // Plain text where no screen exists.
        expect(button(host, "Set End Date for Organizational Systems")).toBeUndefined();
        expect(host.textContent).toContain("Set End Date for Organizational Systems");
        expect(button(host, "Review JP2 Paths & Update As Needed")).toBeUndefined();
        // Links.
        act(() => button(host, "Close Any Open Incident Records")!.click());
        expect(where).toBe("/constituents/20?tab=incidents");
        act(() => button(host, "Show recurring Connections")!.click());
        expect(where).toBe("/constituents/20?section=connections&view=series");
        act(() => button(host, "Schedule Six Week Post Transition Check In Meetings")!.click());
        expect(plan).toBe(1);
        // Automation results.
        expect(host.textContent).toContain("Completed by system · ");
        expect(host.textContent).toContain("Simulated failure.");
        // Non HomeBase rows can be set (a Status select each); no legacy row.
        expect(host.querySelector('[aria-label="Status: School Withdrawal or Transfer"]')).not.toBeNull();
        expect(host.querySelectorAll("tbody tr").length).toBe(27 + 5 + 14);
      } finally {
        act(() => root.unmount());
        host.remove();
      }
    });

    it("Internal: today's titles; no header unless passed", () => {
      const { host, root } = setup(1280);
      try {
        act(() => root.render(tab("Internal")));
        expect([...host.querySelectorAll("h4")].map((h) => h.textContent)).toEqual([
          "Blueprint Tasks – Manual",
          "Blueprint Tasks – Automation",
          "Non-Blueprint Tasks",
        ]);
        expect(host.textContent).not.toContain("Anticipated Move Out");
        expect(host.querySelectorAll("tbody tr").length).toBe(10 + 4 + 3);
      } finally {
        act(() => root.unmount());
        host.remove();
      }
    });

    it("phone: cards with the task link as title and a full-width Status select", () => {
      const { host, root } = setup(390);
      try {
        act(() => root.render(tab("External")));
        expect(host.querySelector("table")).toBeNull();
        const lists = [...host.querySelectorAll("ul[aria-label]")].map((u) => u.getAttribute("aria-label"));
        expect(lists).toEqual([
          "HomeBase Tasks – Manual",
          "HomeBase Tasks – Automation",
          "Non HomeBase Tasks",
        ]);
        const trigger = host.querySelector('[aria-label="Status: Close Any Open Incident Records"]')!;
        expect(trigger.className).toContain("w-full");
        expect(trigger.className).toContain("h-11");
        act(() => button(host, "Close Any Open Incident Records")!.click());
        expect(where).toBe("/constituents/20?tab=incidents");
      } finally {
        act(() => root.unmount());
        host.remove();
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
      }
    });
  });
});

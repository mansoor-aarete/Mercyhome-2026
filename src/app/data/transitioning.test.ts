// Transitioning (Transition Planning, Step 0): role store, transition
// requests, approver / Advocate tasks and the Expected Transition Date.
import { describe, expect, it } from "vitest";
import { CONSTITUENTS, hasRole } from "./mockConstituents";
import {
  __resetTransitioningRoleStoreForTest,
  activeTransitioningYouthIds,
  isTransitioningRoleActive,
  removeTransitioningRole,
  transitioningRoleHistory,
} from "./transitioningRoleStore";
import {
  DEMO_EXPECTED_DATES,
  DEMO_SUMMARY_DATES,
  TRANSITIONING_DEMO_SEEDS,
} from "./transitioningDemoData";
import {
  currentProgramForYouth,
  transitionApproverForProgram,
} from "./transitionConfig";
import { getProgramById } from "./mockProgramsData";
import {
  __resetTransitionRequestsForTest,
  deletePendingTransitionRequest,
  transitionRequestsForYouth,
  updatePendingTransitionRequest,
  type TransitionRequest,
} from "./transitionRequestStore";
import {
  __resetTransitionSummariesForTest,
  advanceExternalSummary,
  createTransitionSummary,
  getTransitionSummarySnapshot,
  updateTransitionSummaryContent,
} from "./transitionSummaryStore";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import { getUnfinalizedTransitionSummariesForProgram } from "./mockYouthProgramData";
import {
  MSG_NO_APPROVER,
  addTransitioningRoleAndNotify,
  applyCarePlanningMeetingTransition,
  carePlanningMeetingTransitionMessages,
  createStartTransitionSummaryTask,
  decideTransitionRequestAndNotify,
  expectedTransitionDateForYouth,
  getTransitionTasks,
  resolveTransitionAdvocate,
  shouldApplyCarePlanningMeetingTransition,
  submitTransitionRequest,
  submitTransitionRequestAndAddRole,
  transitionRequestSubmittedMessages,
  withTransitionPlanningMeeting,
} from "../lib/transitionTasks";

// PROTOTYPE sample data (transitioningDemoData.ts) — checked first, on the
// stores' defaults; then every store is reset so the tests below start from
// no Transitioning data, as before.
describe("Sample Transitioning data (defaults)", () => {
  it("fills the role, requests, Expected Transition Dates and every Active Program's dashboard", () => {
    try {
      expect(activeTransitioningYouthIds().sort()).toEqual([
        "1", "12", "2", "25", "8", "9403", "9404", "9410",
      ]);
      expect(isTransitioningRoleActive("20")).toBe(false); // Daniel White: try it yourself
      // Robert: rejected first request, newer pending one → the newer date.
      expect(transitionRequestsForYouth("8").map((r) => r.status)).toEqual(["Pending", "Rejected"]);
      expect(transitionRequestsForYouth("2").map((r) => r.status)).toEqual(["Pending"]);
      for (const [id, date] of Object.entries(DEMO_EXPECTED_DATES))
        expect(expectedTransitionDateForYouth(id, [])).toBe(date);
      // Dashboard card per Program: [youth, status, Transition Date].
      const card = (programId: number) =>
        getUnfinalizedTransitionSummariesForProgram(programId).map((r) => [
          r.youthName,
          r.status,
          r.transitionDate,
        ]);
      expect(card(1)).toEqual([
        ["Emily Johnson", "Open", DEMO_EXPECTED_DATES["1"]],
        ["Michael Rodriguez", "Open", ""],
      ]);
      expect(card(3)).toEqual([["Patricia Lee", "Awaiting Review", DEMO_EXPECTED_DATES["12"]]]);
      // Couderc: Rachel's Finalized External drops off; her Internal Draft stays.
      expect(card(4)).toEqual([["Rachel Clark", "Open", DEMO_SUMMARY_DATES.rachel]]);
      expect(card(5)).toEqual([["Marcus Bell", "Awaiting Review", DEMO_EXPECTED_DATES["9403"]]]);
      expect(card(6)).toEqual([["Sofia Ramirez", "Open", DEMO_EXPECTED_DATES["9404"]]]);
      expect(card(8)).toEqual([["Grace Kim", "Awaiting Review", DEMO_EXPECTED_DATES["9410"]]]);
      // Inactive Programs (A Program #2, Campbell) have no active youth.
      expect(card(2)).toEqual([]);
      expect(card(7)).toEqual([]);
      // The new youth now have a Program, so their requests have an approver.
      expect(currentProgramForYouth("9403")?.name).toBe("Seton");
      expect(currentProgramForYouth("9401")).toBeNull(); // Jaylen Brooks: still none
    } finally {
      __resetTransitioningRoleStoreForTest();
      __resetTransitionRequestsForTest();
      __resetTransitionSummariesForTest();
    }
  });

  it("uses each Program's real name and configured approver on every sample request", () => {
    for (const seed of TRANSITIONING_DEMO_SEEDS)
      for (const r of seed.requests) {
        expect(r.programName).toBe(getProgramById(r.programId!)?.name);
        expect(r.approver).toBe(transitionApproverForProgram(r.programId!)?.name);
        // The youth is enrolled in that Program.
        expect(currentProgramForYouth(r.youthId)?.id).toBe(r.programId);
      }
  });

  it("adds each sample youth's role with what added it: the first request or a Care Planning Meeting", () => {
    const requests = TRANSITIONING_DEMO_SEEDS.flatMap((s) => s.requests);
    for (const seed of TRANSITIONING_DEMO_SEEDS)
      for (const e of seed.roleEvents) {
        const first = requests
          .filter((r) => r.youthId === e.youthId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
        expect(first).toBeDefined();
        // Same source, person and time as the request (no "Manual" entries).
        expect([e.source, e.by, e.at]).toEqual([
          first.source === "Care Planning Meeting"
            ? "Care Planning Meeting"
            : "Transition Request",
          first.requester,
          first.createdAt,
        ]);
      }
  });
});

const youth = (id: number) => {
  const c = CONSTITUENTS.find((x) => x.id === id)!;
  return { id: String(c.id), name: c.name };
};

describe("Transitioning role", () => {
  it("is an additional role: Youth stays, history is kept, no request is created", () => {
    const y = youth(2);
    const c = CONSTITUENTS.find((x) => x.id === 2)!;
    expect(hasRole(c, "Transitioning")).toBe(false);
    const r = addTransitioningRoleAndNotify({
      youth: y,
      by: "Tester",
      source: "Manual",
    });
    expect(r).toMatchObject({ ok: true, changed: true });
    // Community Care leadership = the Director(s) in communityCareTeam.ts.
    expect(r.ok && r.notified.map((n) => n.name)).toEqual([
      "Susan Whitfield",
    ]);
    expect(hasRole(c, "Transitioning")).toBe(true);
    expect(hasRole(c, "Youth")).toBe(true);
    expect(c.role).toBe("Youth");
    expect(transitionRequestsForYouth(y.id)).toHaveLength(0);

    // Adding again changes nothing and notifies no one.
    expect(
      addTransitioningRoleAndNotify({
        youth: y,
        by: "Tester",
        source: "Care Planning Meeting",
      }),
    ).toMatchObject({ ok: true, changed: false, notified: [] });

    expect(removeTransitioningRole({ youthId: y.id, by: "Tester" })).toEqual(
      { ok: true, changed: true },
    );
    expect(isTransitioningRoleActive(y.id)).toBe(false);
    expect(
      transitioningRoleHistory(y.id).map((e) => [e.action, e.source]),
    ).toEqual([
      ["Added", "Manual"],
      ["Removed", "Manual"],
    ]);
  });
});

describe("Transition requests", () => {
  it("saves a Pending request with auto requester / date and the program's approver, and creates the approver task", () => {
    const y = youth(1); // Emily Johnson, Self-Awareness
    const r = submitTransitionRequest({
      youth: y,
      expectedTransitionDate: "03/15/2027",
      rationale: "Ready for independent living.",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.request).toMatchObject({
      status: "Pending",
      requester: "Sohan Jadhavrao",
      programName: "Self-Awareness",
      approver: "Maya Bennett",
      expectedTransitionDate: "03/15/2027",
    });
    expect(r.request.requestDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    const task = getTransitionTasks().find(
      (t) => t.requestId === r.request.id,
    );
    expect(task).toMatchObject({
      kind: "Transition Request Decision",
      subject: "Transition request for Emily Johnson needs a decision",
      assignedTo: { name: "Maya Bennett" },
      dueAt: null,
    });
  });

  it("saves the request without an approver when the youth has no current program (no task)", () => {
    // Jaylen Brooks: a Youth with no active program enrollment.
    const noProgram = CONSTITUENTS.find(
      (c) => c.id === 9401 && c.role === "Youth",
    )!;
    const r = submitTransitionRequest({
      youth: { id: String(noProgram.id), name: noProgram.name },
      expectedTransitionDate: "05/01/2027",
      rationale: "",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    expect(r).toMatchObject({
      ok: true,
      approver: null,
      task: null,
      request: {
        status: "Pending",
        programId: null,
        programName: "",
        approver: "",
        expectedTransitionDate: "05/01/2027",
      },
    });
    expect(transitionRequestsForYouth("9401")).toHaveLength(1);
    expect(
      getTransitionTasks().filter((t) => t.youth.id === "9401"),
    ).toEqual([]);
  });

  it("rejection keeps the role and the Expected Transition Date; every request stays in history", () => {
    const y = youth(8); // Robert Anderson, Self-Awareness
    addTransitioningRoleAndNotify({
      youth: y,
      by: "Tester",
      source: "Manual",
    });
    const first = submitTransitionRequest({
      youth: y,
      expectedTransitionDate: "01/10/2027",
      rationale: "First",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    if (!first.ok) throw new Error(first.message);
    const rejected = decideTransitionRequestAndNotify({
      requestId: first.request.id,
      youth: y,
      status: "Rejected",
      comment: "Not yet.",
      by: "Maya Bennett",
    });
    expect(rejected).toMatchObject({
      ok: true,
      advocate: null,
      request: { status: "Rejected", decisionComment: "Not yet." },
    });
    expect(isTransitioningRoleActive(y.id)).toBe(true);
    expect(expectedTransitionDateForYouth(y.id, [])).toBe("01/10/2027");

    // A decided request can't be edited, deleted or decided again.
    expect(
      updatePendingTransitionRequest(first.request.id, {
        expectedTransitionDate: "",
        rationale: "x",
      }).ok,
    ).toBe(false);
    expect(deletePendingTransitionRequest(first.request.id).ok).toBe(false);
    expect(
      decideTransitionRequestAndNotify({
        requestId: first.request.id,
        youth: y,
        status: "Approved",
        comment: "",
        by: "Maya Bennett",
      }).ok,
    ).toBe(false);

    const second = submitTransitionRequest({
      youth: y,
      expectedTransitionDate: "",
      rationale: "Second",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    expect(second.ok).toBe(true);
    expect(
      transitionRequestsForYouth(y.id).map((r) => r.rationale).sort(),
    ).toEqual(["First", "Second"]);
    // The second request has no date, so the first one's date still shows.
    expect(expectedTransitionDateForYouth(y.id, [])).toBe("01/10/2027");
  });

  it("only a Pending request can be edited or deleted; the newest entered date wins", () => {
    const y = youth(20); // Daniel White, Bernardin
    const a = submitTransitionRequest({
      youth: y,
      expectedTransitionDate: "05/01/2027",
      rationale: "",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    if (!a.ok) throw new Error(a.message);
    expect(a.request.approver).toBe("Sophia Collins");
    const edited = updatePendingTransitionRequest(
      a.request.id,
      { expectedTransitionDate: "06/01/2027", rationale: "Updated" },
      new Date(Date.now() + 60_000),
    );
    expect(edited).toMatchObject({
      ok: true,
      request: { expectedTransitionDate: "06/01/2027", rationale: "Updated" },
    });
    expect(expectedTransitionDateForYouth(y.id, [])).toBe("06/01/2027");
    expect(
      updatePendingTransitionRequest(a.request.id, {
        expectedTransitionDate: "13/45/2027",
        rationale: "",
      }).ok,
    ).toBe(false);
    expect(deletePendingTransitionRequest(a.request.id).ok).toBe(true);
    expect(transitionRequestsForYouth(y.id)).toHaveLength(0);
    expect(expectedTransitionDateForYouth(y.id, [])).toBe("");
  });

  it("Create Transition Request adds the role right away, once; reject / delete keep it", () => {
    const y = youth(9403); // Marcus Bell, Seton → Olivia Brooks
    const input = {
      youth: y,
      expectedTransitionDate: "",
      rationale: "",
      requester: "Sohan Jadhavrao",
    };
    const first = submitTransitionRequestAndAddRole(input);
    expect(first).toMatchObject({
      ok: true,
      approver: { name: "Olivia Brooks" },
      request: { status: "Pending", approver: "Olivia Brooks" },
      role: { ok: true, changed: true },
    });
    if (!first.ok) throw new Error(first.message);
    expect(first.role.ok && first.role.notified.map((n) => n.name)).toEqual([
      "Susan Whitfield",
    ]);
    expect(
      transitioningRoleHistory(y.id).map((e) => [e.action, e.source]),
    ).toEqual([["Added", "Transition Request"]]);
    expect(transitionRequestSubmittedMessages(first)).toEqual([
      {
        kind: "success",
        title: "Transition request submitted",
        description:
          "Olivia Brooks was notified to approve or reject it. Transitioning role added. Community Care leadership notified.",
      },
    ]);

    // Role already active → no second entry or leadership notice.
    const second = submitTransitionRequestAndAddRole(input);
    expect(second).toMatchObject({
      ok: true,
      role: { ok: true, changed: false, notified: [] },
    });
    if (!second.ok) throw new Error(second.message);
    expect(transitioningRoleHistory(y.id)).toHaveLength(1);
    expect(transitionRequestSubmittedMessages(second)).toEqual([
      {
        kind: "success",
        title: "Transition request submitted",
        description: "Olivia Brooks was notified to approve or reject it.",
      },
    ]);
    expect(transitionRequestsForYouth(y.id)).toHaveLength(2);

    // Rejecting one and deleting the other (Pending) keeps the role.
    expect(
      decideTransitionRequestAndNotify({
        requestId: first.request.id,
        youth: y,
        status: "Rejected",
        comment: "",
        by: "Olivia Brooks",
      }).ok,
    ).toBe(true);
    expect(deletePendingTransitionRequest(second.request.id).ok).toBe(true);
    expect(isTransitioningRoleActive(y.id)).toBe(true);
  });
});

describe("Approval → Advocate task", () => {
  it("uses the exact text, includes the date when available, and falls back to the Program Therapist", () => {
    const y = youth(1); // no External summary → Program record Therapist
    const req = transitionRequestsForYouth(y.id).find(
      (r) => r.status === "Pending",
    )!;
    const r = decideTransitionRequestAndNotify({
      requestId: req.id,
      youth: y,
      status: "Approved",
      comment: "Approved.",
      by: "Maya Bennett",
    });
    expect(r).toMatchObject({
      ok: true,
      advocate: { name: "Dr. Brian Lowe", source: "Program Therapist" },
    });
    const task = getTransitionTasks().find(
      (t) =>
        t.requestId === req.id &&
        t.kind === "Schedule Transition Planning Meeting",
    )!;
    expect(task.subject).toBe(
      "Transition Request Approved – Action Required for Emily Johnson",
    );
    expect(task.dueAt).toBeNull();
    expect(task.body).toEqual([
      "Hi Dr. Brian Lowe,",
      "The transition request for Emily Johnson has been approved. Please coordinate and schedule the Transition Planning Meeting with the appropriate Therapist, Coach, and Community Care Coordinator.",
      "Transition Details:",
      "Youth: Emily Johnson",
      "Current Program: Self-Awareness",
      "Expected Transition Date: 03/15/2027",
      "Please use the Transition Planning Meeting connection in Homebase to schedule the meeting.",
    ]);
  });

  it("prefers a current Advocate from the latest External summary's Key Staff and leaves out a missing date", () => {
    const y = youth(12); // Patricia Lee, Bernardin
    const created = createTransitionSummary({
      id: "TS-TEST-ADVOCATE",
      youthId: y.id,
      type: "External",
      content: {
        youthName: y.name,
        dateOfBirth: "",
        admissionDate: "",
        transitionDate: "",
        lengthOfStay: "",
        generatedDate: "",
        finalizedBy: "",
        finalizedDate: "",
        programHistory: [],
        keyStaffHistory: [
          {
            role: "Advocate",
            staffMember: "Former Advocate",
            startDate: "01/01/2020",
            endDate: "01/01/2021",
          },
          {
            role: "Youth Advocate",
            staffMember: "Jordan Hale",
            startDate: "01/01/2024",
            endDate: "",
          },
        ],
        narratives: [],
      },
    });
    expect(created.ok).toBe(true);
    expect(resolveTransitionAdvocate(y.id, 3)).toMatchObject({
      name: "Jordan Hale",
      source: "Key Staff (Advocate)",
    });

    const sub = submitTransitionRequest({
      youth: y,
      expectedTransitionDate: "",
      rationale: "",
      requester: "Sohan Jadhavrao",
      source: "Manual",
    });
    if (!sub.ok) throw new Error(sub.message);
    decideTransitionRequestAndNotify({
      requestId: sub.request.id,
      youth: y,
      status: "Approved",
      comment: "",
      by: "Sophia Collins",
    });
    const task = getTransitionTasks().find(
      (t) =>
        t.requestId === sub.request.id &&
        t.kind === "Schedule Transition Planning Meeting",
    )!;
    expect(task.assignedTo.name).toBe("Jordan Hale");
    expect(
      task.body.some((l) => l.startsWith("Expected Transition Date")),
    ).toBe(false);
    expect(task.body).toContain("Current Program: Bernardin");
  });
});

describe("Care Planning Meeting → Add Transitioning Role (Step 01)", () => {
  const cpm = (over: Record<string, unknown> = {}) => ({
    type: "Care Planning Meeting",
    status: "Submitted/Finalized",
    addTransitioningRole: true,
    startDate: "11/10/2026",
    ...over,
  });

  it("applies only when a checked meeting moves INTO Submitted/Finalized", () => {
    const yes = { previousStatus: "Scheduled", connection: cpm() };
    expect(shouldApplyCarePlanningMeetingTransition(yes)).toBe(true);
    // Plain save (not finalized), unchecked box, already finalized, other type.
    for (const no of [
      { previousStatus: "Scheduled", connection: cpm({ status: "Scheduled" }) },
      { previousStatus: "Scheduled", connection: cpm({ addTransitioningRole: false }) },
      { previousStatus: "Submitted/Finalized", connection: cpm() },
      { previousStatus: "Scheduled", connection: cpm({ type: "Therapy Session" }) },
    ])
      expect(shouldApplyCarePlanningMeetingTransition(no)).toBe(false);
  });

  it("does nothing without a linked Youth constituent", () => {
    expect(
      applyCarePlanningMeetingTransition({
        previousStatus: "Scheduled",
        connection: cpm(),
        youthId: "aarete-test", // the form's sample youth
        organizer: "Sohan Jadhavrao",
      }),
    ).toBeNull();
    expect(
      applyCarePlanningMeetingTransition({
        previousStatus: "Scheduled",
        connection: cpm(),
        youthId: undefined,
        organizer: "Sohan Jadhavrao",
      }),
    ).toBeNull();
  });

  it("adds the role, creates the organizer's Pending request and notifies leadership once", () => {
    const y = youth(25); // Rachel Clark, Couderc → Noah Reed
    const r = applyCarePlanningMeetingTransition({
      previousStatus: "Scheduled",
      connection: cpm(),
      youthId: y.id,
      organizer: "Dana Organizer",
    });
    expect(r).toMatchObject({
      role: { ok: true, changed: true },
      request: {
        ok: true,
        approver: { name: "Noah Reed" },
        request: {
          status: "Pending",
          requester: "Dana Organizer",
          rationale: "Initiated from Care Planning Meeting on 11/10/2026",
          source: "Care Planning Meeting",
          expectedTransitionDate: "",
        },
      },
    });
    expect(r?.role.ok && r.role.notified.map((n) => n.name)).toEqual([
      "Susan Whitfield",
    ]);
    expect(isTransitioningRoleActive(y.id)).toBe(true);
    expect(transitioningRoleHistory(y.id).at(-1)?.source).toBe(
      "Care Planning Meeting",
    );
    expect(carePlanningMeetingTransitionMessages(r!)).toEqual([
      {
        kind: "success",
        title: "Transitioning role added from the Care Planning Meeting",
        description:
          "Community Care leadership notified. Transition request sent to Noah Reed.",
      },
    ]);

    // A second finalized meeting: role already active → no new leadership
    // notice, but its own request is still created (history is kept).
    const again = applyCarePlanningMeetingTransition({
      previousStatus: "Incomplete",
      connection: cpm({ startDate: "11/12/2026" }),
      youthId: y.id,
      organizer: "Dana Organizer",
    });
    expect(again).toMatchObject({
      role: { ok: true, changed: false, notified: [] },
      request: { ok: true },
    });
    expect(carePlanningMeetingTransitionMessages(again!)).toEqual([
      {
        kind: "info",
        title: "Transitioning role already active",
        description: "Transition request sent to Noah Reed.",
      },
    ]);
    expect(transitionRequestsForYouth(y.id)).toHaveLength(2);
    // Exactly one role entry: the first meeting's.
    expect(
      transitioningRoleHistory(y.id).map((e) => [e.action, e.source]),
    ).toEqual([["Added", "Care Planning Meeting"]]);
  });

  it("with no approver for the youth's program: role + notice, the request is still created, a warning", () => {
    const noProgram = CONSTITUENTS.find((c) => c.id === 9402)!;
    const r = applyCarePlanningMeetingTransition({
      previousStatus: "Scheduled",
      connection: cpm(),
      youthId: String(noProgram.id),
      organizer: "Sohan Jadhavrao",
    });
    expect(r).toMatchObject({
      role: { ok: true, changed: true },
      request: {
        ok: true,
        approver: null,
        task: null,
        request: { status: "Pending", approver: "", source: "Care Planning Meeting" },
      },
    });
    expect(transitionRequestsForYouth(String(noProgram.id))).toHaveLength(1);
    expect(carePlanningMeetingTransitionMessages(r!)).toEqual([
      {
        kind: "success",
        title: "Transitioning role added from the Care Planning Meeting",
        description: "Community Care leadership notified.",
      },
      {
        kind: "warning",
        title: "Transition request created",
        description: MSG_NO_APPROVER,
      },
    ]);
  });
});

describe("Transition Planning Meeting (Step 02)", () => {
  const T = (d: number) => `2026-0${d}-01T00:00:00.000Z`;
  const req = (over: Partial<TransitionRequest>): TransitionRequest =>
    ({
      id: "r",
      youthId: "77",
      expectedTransitionDate: "",
      createdAt: T(1),
      dateSetAt: T(1),
      ...over,
    }) as TransitionRequest;
  const tpm = (over: Record<string, unknown>) => ({
    type: "Transition Planning Meeting",
    ...over,
  });

  it("Expected Transition Date: the latest change wins across requests and meetings", () => {
    const r1 = req({ expectedTransitionDate: "03/15/2027" });
    const m1 = tpm({ expectedTransitionDate: "04/01/2027", expectedTransitionDateSetAt: T(2) });
    expect(expectedTransitionDateForYouth("77", [m1], [r1])).toBe("04/01/2027");
    // A later meeting that cleared its date → none ("—").
    const m2 = tpm({ expectedTransitionDate: "", expectedTransitionDateSetAt: T(3) });
    expect(expectedTransitionDateForYouth("77", [m1, m2], [r1])).toBe("");
    // A request or meeting saved without a date is not a change.
    const dateless = req({ id: "r2", createdAt: T(5), dateSetAt: T(5) });
    const m3 = tpm({ expectedTransitionDate: "", expectedTransitionDateSetAt: "" });
    expect(expectedTransitionDateForYouth("77", [m1, m3], [r1, dateless])).toBe("04/01/2027");
    // A request edited to clear its date, latest → none.
    const cleared = req({ id: "r3", createdAt: T(1), dateSetAt: T(6) });
    expect(expectedTransitionDateForYouth("77", [m1], [r1, cleared])).toBe("");
    // Other connection types never count.
    const other = { type: "Care Planning Meeting", expectedTransitionDate: "09/09/2027", expectedTransitionDateSetAt: T(9) };
    expect(expectedTransitionDateForYouth("77", [m1, other], [r1])).toBe("04/01/2027");
  });

  it("is offered right after Transition Meeting", () => {
    expect(withTransitionPlanningMeeting(["Therapy Session", "Transition Meeting", "Tutor Session"])).toEqual([
      "Therapy Session",
      "Transition Meeting",
      "Transition Planning Meeting",
      "Tutor Session",
    ]);
    expect(withTransitionPlanningMeeting(["A"])).toEqual(["A", "Transition Planning Meeting"]);
  });

  it("finalize → Organizer task to start the Transition Summary (date when available, no due date)", () => {
    const base = { previousStatus: "Scheduled", youthId: "1", organizer: "Dana Organizer" };
    const meeting = { id: "c-1", type: "Transition Planning Meeting", status: "Submitted/Finalized", expectedTransitionDate: "05/01/2027" };
    const task = createStartTransitionSummaryTask({ ...base, connection: meeting });
    expect(task).toMatchObject({
      kind: "Start Transition Summary",
      subject: "Start the Transition Summary for Emily Johnson",
      body: ["Start the Transition Summary for Emily Johnson", "Expected Transition Date: 05/01/2027"],
      assignedTo: { name: "Dana Organizer" },
      dueAt: null,
      connectionId: "c-1",
    });
    expect(
      createStartTransitionSummaryTask({ ...base, connection: { ...meeting, id: "c-2", expectedTransitionDate: "" } })?.body,
    ).toEqual(["Start the Transition Summary for Emily Johnson"]);
    // Not finalizing, already finalized, another type, or no verified youth → nothing.
    expect(createStartTransitionSummaryTask({ ...base, connection: { ...meeting, status: "Scheduled" } })).toBeNull();
    expect(createStartTransitionSummaryTask({ ...base, previousStatus: "Submitted/Finalized", connection: meeting })).toBeNull();
    expect(createStartTransitionSummaryTask({ ...base, connection: { ...meeting, type: "Transition Meeting" } })).toBeNull();
    expect(createStartTransitionSummaryTask({ ...base, youthId: "aarete-test", connection: meeting })).toBeNull();
  });

  it("the Advocate message uses the youth's current Expected Transition Date", () => {
    const y = youth(25); // Rachel Clark: two Pending requests from Step 01 tests
    const pending = transitionRequestsForYouth(y.id).filter((r) => r.status === "Pending");
    expect(pending.length).toBeGreaterThan(1);
    decideTransitionRequestAndNotify({
      requestId: pending[0].id,
      youth: y,
      status: "Approved",
      comment: "",
      by: "Noah Reed",
      expectedTransitionDate: "06/30/2027",
    });
    const withDate = getTransitionTasks().find(
      (t) => t.requestId === pending[0].id && t.kind === "Schedule Transition Planning Meeting",
    )!;
    expect(withDate.body).toContain("Expected Transition Date: 06/30/2027");
    decideTransitionRequestAndNotify({
      requestId: pending[1].id,
      youth: y,
      status: "Approved",
      comment: "",
      by: "Noah Reed",
      expectedTransitionDate: "",
    });
    const noDate = getTransitionTasks().find(
      (t) => t.requestId === pending[1].id && t.kind === "Schedule Transition Planning Meeting",
    )!;
    expect(noDate.body.some((l) => l.startsWith("Expected Transition Date"))).toBe(false);
  });
});

describe("Program dashboard → Transition Summaries (Step 04 partial)", () => {
  it("lists the active youth's summaries that aren't Finalized: Open / Awaiting Review, then drops Finalized", () => {
    // Bernardin (Program 3): Patricia Lee already has TS-TEST-ADVOCATE
    // (External, Draft, no date) from the Advocate test above.
    expect(
      createTransitionSummary({
        id: "TS-TEST-P5-INT",
        youthId: "20", // Daniel White
        type: "Internal",
        content: { details: { transitionDate: "04/01/2027" } },
      }).ok,
    ).toBe(true);
    const rows = () =>
      getUnfinalizedTransitionSummariesForProgram(3).map((r) => [
        r.youthName,
        r.programName,
        r.transitionDate,
        r.status,
      ]);
    // Dated first; a summary with no Transition Date last.
    expect(rows()).toEqual([
      ["Daniel White", "Bernardin", "04/01/2027", "Open"],
      ["Patricia Lee", "Bernardin", "", "Open"],
    ]);
    // Another Program never shows them.
    expect(
      getUnfinalizedTransitionSummariesForProgram(1).some((r) =>
        ["TS-TEST-P5-INT", "TS-TEST-ADVOCATE"].includes(r.id),
      ),
    ).toBe(false);

    // US 20274: Ready for Review needs the Actual Transition Date and Time
    // and a Reviewer — set them first. The Actual date is the report's
    // Transition Date, so the row now shows it (dated rows sort first).
    // US 20531: External also needs a Reason for Transition and a
    // Recommendation.
    expect(
      updateTransitionSummaryContent({
        id: "TS-TEST-ADVOCATE",
        youthId: "12",
        type: "External",
        content: {
          reasonForTransition: "Completed the program.",
          recommendations: [
            { id: "TR-T1", type: "Education", recommendation: "Enroll in school." },
          ],
        },
        transition: {
          actualDate: "05/01/2027",
          actualTime: "9:00 AM",
          reviewerId: eligibleStaffOptions()[0].id,
        },
      }).ok,
    ).toBe(true);
    const advance = (action: "Ready for Review" | "Reviewed" | "Finalized") =>
      advanceExternalSummary({
        id: "TS-TEST-ADVOCATE",
        youthId: "12",
        action,
        expectedRevision:
          getTransitionSummarySnapshot().records["TS-TEST-ADVOCATE"].revision ?? 0,
        snapshot: {},
        actor: "Tester",
      });
    expect(advance("Ready for Review").ok).toBe(true);
    expect(rows()[1]).toEqual(["Patricia Lee", "Bernardin", "05/01/2027", "Awaiting Review"]);
    expect(advance("Reviewed").ok).toBe(true);
    expect(rows()[1]).toEqual(["Patricia Lee", "Bernardin", "05/01/2027", "Awaiting Review"]);
    expect(advance("Finalized").ok).toBe(true);
    expect(rows()).toEqual([["Daniel White", "Bernardin", "04/01/2027", "Open"]]);
  });
});

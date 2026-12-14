// @vitest-environment jsdom
// US 20533: External Transition Summary review workflow — Not Started →
// In Progress → Ready for Review → Reviewed → Finalized, the reviewer's
// "Set to In Progress" (comment required), the Finalizing Director and the
// tasks of each step. Internal summaries behave exactly as before.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SET_TO_IN_PROGRESS_COMMENT_MESSAGE,
  __resetTransitionSummariesForTest,
  canActOnTransitionSummary,
  createTransitionSummary,
  getTransitionSummarySnapshot,
  isEditableSummaryStatus,
  latestReturn,
  latestReview,
  updateTransitionChecklist,
  updateTransitionSummaryContent,
  withCurrentStatuses,
  type TransitionSummaryRecord,
  type TransitionWorkflowFields,
  type WorkflowAction,
} from "./transitionSummaryStore";
import {
  __resetSummaryTasksForTest,
  getSummaryTasks,
  type SummaryTask,
} from "./transitionSummaryTaskStore";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import {
  currentStaffForProgram,
  getProgramStaffAssignments,
} from "./programStaffAssignmentStore";
import { outgoingProgramForYouth } from "./transitionConfig";
import { mdyTime } from "./externalReportModel";
import { localTodayIso } from "../lib/dateFormat";
import {
  advanceSummaryWorkflow,
  createCompleteSummaryTask,
  defaultFinalizingDirectorId,
} from "../lib/transitionTasks";

const YOUTH = "20"; // Daniel White — Bernardin (Program 3)
const staff = () => eligibleStaffOptions().map((o) => o.id);
let n = 0;
const newId = () => `TS-20533-${++n}`;

const externalContent = {
  youthName: "",
  dateOfBirth: "",
  admissionDate: "",
  transitionDate: "",
  lengthOfStay: "",
  generatedDate: "",
  finalizedBy: "",
  finalizedDate: "",
  programHistory: [],
  keyStaffHistory: [],
  narratives: [],
};

beforeEach(() => {
  window.localStorage.clear();
  __resetTransitionSummariesForTest();
  __resetSummaryTasksForTest();
});

const rec = (id: string) => getTransitionSummarySnapshot().records[id];
const rev = (id: string) => rec(id).revision ?? 0;
const tasks = (id: string, kind?: SummaryTask["kind"]) =>
  getSummaryTasks().filter(
    (t) => t.summaryId === id && (!kind || t.kind === kind),
  );

function external(transition?: TransitionWorkflowFields) {
  const id = newId();
  const r = createTransitionSummary({
    id,
    youthId: YOUTH,
    type: "External",
    content: externalContent,
    transition,
  });
  if (!r.ok) throw new Error(r.message);
  return id;
}
function internal() {
  const id = newId();
  const r = createTransitionSummary({
    id,
    youthId: YOUTH,
    type: "Internal",
    content: { details: { plannedStatus: "Planned Transition" } },
  });
  if (!r.ok) throw new Error(r.message);
  return id;
}
/** Ready-for-Review fields: Actual date/time + a Reviewer (+ Contributor,
 *  Finalizing Director). */
function workflowFields(): TransitionWorkflowFields {
  const [reviewer, contributor, director] = staff();
  return {
    actualDate: "12/01/2026",
    actualTime: "10:00 AM",
    plannedStatus: "Planned Transition",
    reviewerId: reviewer,
    contributorIds: [contributor],
    finalizingDirectorId: director,
  };
}
/** US 20531: Ready for Review also needs a Reason for Transition and a
 *  Recommendation on External summaries. */
const readyContent = {
  reasonForTransition: "Completed the program.",
  recommendations: [
    { id: "TR-1", type: "Education" as const, recommendation: "Enroll in school." },
  ],
};
function saveExternal(id: string, transition = workflowFields()) {
  const r = updateTransitionSummaryContent({
    id,
    youthId: YOUTH,
    type: "External",
    content: readyContent,
    transition,
  });
  if (!r.ok) throw new Error(r.message);
  return r.record;
}
const advance = (
  id: string,
  action: WorkflowAction,
  extra: { comment?: string; actor?: string } = {},
) =>
  advanceSummaryWorkflow({
    id,
    youthId: YOUTH,
    action,
    expectedRevision: rev(id),
    actor: extra.actor ?? "Reviewer Tester",
    ...(action === "Ready for Review" ? { snapshot: { schema: 1 } } : {}),
    ...(extra.comment !== undefined ? { comment: extra.comment } : {}),
  });

describe("Statuses (section 1)", () => {
  it("a new External summary is Not Started; the first Save makes it In Progress", () => {
    const id = external();
    expect(rec(id).status).toBe("Not Started");
    expect(isEditableSummaryStatus("Not Started")).toBe(true);
    saveExternal(id);
    expect(rec(id).status).toBe("In Progress");
    // Later saves keep In Progress.
    saveExternal(id);
    expect(rec(id).status).toBe("In Progress");
  });

  it("a Checklist save also starts the summary (Plan / Summary use the content save above)", () => {
    const id = external();
    const r = updateTransitionChecklist({
      id,
      youthId: YOUTH,
      checklist: {},
    });
    expect(r.ok).toBe(true);
    expect(rec(id).status).toBe("In Progress");
  });

  it("Ready for Review / Reviewed / Finalized are read-only", () => {
    for (const s of ["Ready for Review", "Reviewed", "Finalized"] as const)
      expect(isEditableSummaryStatus(s)).toBe(false);
    const id = external();
    saveExternal(id);
    expect(advance(id, "Ready for Review").ok).toBe(true);
    const r = updateTransitionSummaryContent({
      id,
      youthId: YOUTH,
      type: "External",
      content: {},
      transition: workflowFields(),
    });
    expect(r.ok).toBe(false);
  });

  it("the role check is one helper that allows every action today", () => {
    for (const a of [
      "Ready for Review",
      "Reviewed",
      "Set to In Progress",
      "Finalized",
    ] as const)
      expect(canActOnTransitionSummary(a, "Anyone")).toBe(true);
  });
});

describe("Legacy External Draft", () => {
  it("is shown as In Progress (in memory only); Internal Draft is unchanged", () => {
    const records = {
      A: { id: "A", type: "External", status: "Draft" },
      B: { id: "B", type: "Internal", status: "Draft" },
    } as unknown as Record<string, TransitionSummaryRecord>;
    const out = withCurrentStatuses(records);
    expect(out.A.status).toBe("In Progress");
    expect(out.B.status).toBe("Draft");
    expect(records.A.status).toBe("Draft");
  });

  it("loads from storage as In Progress without rewriting storage until the next save", async () => {
    const id = external();
    saveExternal(id);
    const key = "mh.transitionSummaries.v1";
    const stored = JSON.parse(window.localStorage.getItem(key)!);
    stored.records[id].status = "Draft";
    window.localStorage.setItem(key, JSON.stringify(stored));
    const raw = window.localStorage.getItem(key);

    vi.resetModules();
    const fresh = await import("./transitionSummaryStore");
    const loaded = fresh.getTransitionSummarySnapshot().records[id];
    expect(loaded.status).toBe("In Progress");
    expect(window.localStorage.getItem(key)).toBe(raw);
    // Still editable; the next save stores In Progress.
    const saved = fresh.updateTransitionSummaryContent({
      id,
      youthId: YOUTH,
      type: "External",
      content: {},
    });
    expect(saved.ok).toBe(true);
    expect(
      JSON.parse(window.localStorage.getItem(key)!).records[id].status,
    ).toBe("In Progress");
  });
});

describe("Return and resubmit (sections 3–5)", () => {
  it("Ready for Review keeps its existing checks", () => {
    const id = external();
    const r = advance(id, "Ready for Review");
    expect(r.ok).toBe(false);
    expect(rec(id).status).toBe("Not Started");
  });

  it("Set to In Progress needs a comment; with one it is saved in the history", () => {
    const id = external();
    saveExternal(id);
    expect(advance(id, "Ready for Review").ok).toBe(true);

    for (const comment of [undefined, "", "   "]) {
      const r = advance(id, "Set to In Progress", { comment });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toBe(SET_TO_IN_PROGRESS_COMMENT_MESSAGE);
    }
    expect(rec(id).status).toBe("Ready for Review");

    const at = new Date("2026-12-10T15:30:00");
    const r = advanceSummaryWorkflow(
      {
        id,
        youthId: YOUTH,
        action: "Set to In Progress",
        expectedRevision: rev(id),
        actor: "Reviewer Tester",
        comment: "  Add the school contact.  ",
      },
      at,
    );
    expect(r.ok).toBe(true);
    expect(rec(id).status).toBe("In Progress");
    const ret = latestReturn(rec(id));
    expect(ret).toMatchObject({
      action: "Set to In Progress",
      actor: "Reviewer Tester",
      comment: "Add the school contact.",
    });
    expect(mdyTime(ret!.at)).toBe("12/10/2026 3:30 PM");
    // Editable again.
    saveExternal(id);
    expect(rec(id).status).toBe("In Progress");
    // The return alert clears at the next Ready for Review.
    expect(advance(id, "Ready for Review").ok).toBe(true);
    expect(latestReturn(rec(id))).toBe(null);
  });

  it("Set to In Progress is only offered from Ready for Review", () => {
    const id = external();
    saveExternal(id);
    expect(advance(id, "Set to In Progress", { comment: "x" }).ok).toBe(false);
    advance(id, "Ready for Review");
    advance(id, "Reviewed");
    expect(advance(id, "Set to In Progress", { comment: "x" }).ok).toBe(false);
  });

  it("the full flow: return, resubmit, Reviewed (Reviewed By / On), Finalized", () => {
    const id = external();
    saveExternal(id);
    expect(advance(id, "Ready for Review").ok).toBe(true);
    expect(advance(id, "Set to In Progress", { comment: "Fix" }).ok).toBe(true);
    expect(advance(id, "Ready for Review").ok).toBe(true);
    expect(latestReview(rec(id))).toBe(null);
    expect(advance(id, "Reviewed", { actor: "Rita Reviewer" }).ok).toBe(true);
    expect(rec(id).status).toBe("Reviewed");
    expect(latestReview(rec(id))?.actor).toBe("Rita Reviewer");
    expect(advance(id, "Finalized").ok).toBe(true);
    expect(rec(id).status).toBe("Finalized");
    expect(rec(id).workflow?.events.map((e) => e.action)).toEqual([
      "Ready for Review",
      "Set to In Progress",
      "Ready for Review",
      "Reviewed",
      "Finalized",
    ]);
  });
});

describe("Tasks (sections 3, 4, 6, 8)", () => {
  it("a reviewer task on each Ready for Review (a new one on resubmit), a director task on Reviewed, all closed on Finalize", () => {
    const id = external();
    saveExternal(id);
    expect(createCompleteSummaryTask(rec(id), "Author Tester")).not.toBe(null);

    advance(id, "Ready for Review");
    const firstReview = tasks(id, "Review Transition Summary");
    expect(firstReview.map((t) => t.status)).toEqual(["Open"]);
    expect(tasks(id, "Contribute to Transition Summary")[0]?.status).toBe("Open");
    expect(tasks(id, "Complete Transition Summary")[0].status).toBe("Completed");

    advance(id, "Set to In Progress", { comment: "Fix" });
    expect(tasks(id, "Review Transition Summary").map((t) => t.status)).toEqual([
      "Completed",
    ]);

    advance(id, "Ready for Review");
    const reviews = tasks(id, "Review Transition Summary");
    expect(reviews.map((t) => t.status)).toEqual(["Completed", "Open"]);
    expect(reviews[1].id).not.toBe(reviews[0].id);

    const reviewed = advance(id, "Reviewed");
    expect(reviewed.ok).toBe(true);
    expect(
      tasks(id, "Review Transition Summary").every((t) => t.status === "Completed"),
    ).toBe(true);
    const director = tasks(id, "Finalize Transition Summary");
    expect(director).toHaveLength(1);
    expect(director[0]).toMatchObject({
      status: "Open",
      subject: "Finalize External Transition Summary – Daniel White",
      assignedTo: { id: String(workflowFields().finalizingDirectorId) },
    });
    if (reviewed.ok && "directorTask" in reviewed)
      expect(reviewed.directorTask?.id).toBe(director[0].id);

    advance(id, "Finalized");
    expect(tasks(id).filter((t) => t.status === "Open")).toEqual([]);
  });

  it("no director task when no Finalizing Director is chosen", () => {
    const id = external();
    const { finalizingDirectorId: _omit, ...rest } = workflowFields();
    saveExternal(id, rest);
    advance(id, "Ready for Review");
    advance(id, "Reviewed");
    expect(tasks(id, "Finalize Transition Summary")).toEqual([]);
  });

  it("Complete External Transition Summary: once per summary, due 7 days after the Actual date, External only", () => {
    const id = external({
      actualDate: "12/01/2026",
      actualTime: "10:00 AM",
    });
    const task = createCompleteSummaryTask(rec(id), "Author Tester");
    expect(task).toMatchObject({
      kind: "Complete Transition Summary",
      subject: "Complete External Transition Summary – Daniel White",
      dueDate: "12/08/2026",
      status: "Open",
    });
    expect(createCompleteSummaryTask(rec(id), "Author Tester")).toBe(null);
    expect(tasks(id, "Complete Transition Summary")).toHaveLength(1);

    const int = internal();
    expect(createCompleteSummaryTask(rec(int), "Author Tester")).toBe(null);
    expect(tasks(int)).toEqual([]);
  });
});

describe("Finalizing Director default (section 7)", () => {
  it("is the outgoing program's current Program Manager offered in the staff picker", () => {
    const program = outgoingProgramForYouth(YOUTH);
    const read = getProgramStaffAssignments();
    const offered = new Set(staff());
    const expected =
      program && read.status === "ok"
        ? currentStaffForProgram(read.assignments, program.id, localTodayIso())[
            "program-manager"
          ]
            ?.map((a) => a.constituentId)
            .find((x) => offered.has(x))
        : undefined;
    expect(defaultFinalizingDirectorId(YOUTH)).toBe(expected);
  });

  it("is empty for a youth without a program", () => {
    expect(defaultFinalizingDirectorId("no-such-youth")).toBe(undefined);
  });

  it("is saved with the workflow fields next to the Reviewer", () => {
    const id = external();
    const [, , director] = staff();
    saveExternal(id, { ...workflowFields(), finalizingDirectorId: director });
    expect(rec(id).transition?.finalizingDirectorId).toBe(director);
  });
});

describe("Internal summaries are unchanged", () => {
  it("Draft → Ready for Review → Finalized; no In Progress, Reviewed or Set to In Progress", () => {
    const id = internal();
    expect(rec(id).status).toBe("Draft");
    const r = updateTransitionSummaryContent({
      id,
      youthId: YOUTH,
      type: "Internal",
      content: {},
      transition: {
        actualDate: "12/01/2026",
        actualTime: "10:00 AM",
        reviewerId: staff()[0],
      },
    });
    expect(r.ok).toBe(true);
    expect(rec(id).status).toBe("Draft");
    expect(
      updateTransitionChecklist({ id, youthId: YOUTH, checklist: {} }).ok,
    ).toBe(true);
    expect(rec(id).status).toBe("Draft");

    expect(advance(id, "Ready for Review").ok).toBe(true);
    expect(rec(id).status).toBe("Ready for Review");
    expect(tasks(id, "Review Transition Summary")).toHaveLength(1);
    expect(advance(id, "Set to In Progress", { comment: "x" }).ok).toBe(false);
    expect(advance(id, "Reviewed").ok).toBe(false);
    expect(advance(id, "Finalized").ok).toBe(true);
    expect(rec(id).status).toBe("Finalized");
    expect(tasks(id, "Finalize Transition Summary")).toEqual([]);
    expect(tasks(id).filter((t) => t.status === "Open")).toEqual([]);
  });
});

/**
 * Transition Automation (US 20274, Phase 4) — runs once per Transition
 * Summary at its ACTUAL Transition Date and Time (the Expected date is never
 * used, AC-15). Every applicable action runs on its own (one failure never
 * stops the others, FR-15); the run is recorded (so it never runs again,
 * AC-19), the linked Checklist rows are updated, and ONE email goes to the
 * contributors (the transition owner gets the same result as a
 * notification).
 *
 * Integration points: useTransitionAutomation runs only while the app is
 * open (every 60 s) — replace with a scheduled backend job; the email and
 * notification go through not-configured stubs.
 *
 *   A1  External  end the Youth role (A1–A3 → BPTROLE, US 20519)
 *   A2  External  remove the Transitioning role
 *   A3  External  activate the Community Care Member role
 *   A4  both      outgoing program enrollment → inactive + move-out (BPTPRGMO)
 *   A5  Internal  new enrollment in the receiving program (BPTPRGNW)
 *   A6  both      end relationships with outgoing program staff (BPTSTFED);
 *                 never parent / guardian or other family relationships
 *   A7  —         not automated (BPTSTFNR stays manual)
 *   A8  External  end the youth's medication assignments (BPTMEDS, US 20519;
 *                 BPTMEDDH stays manual)
 *   A9  both      cancel the youth's future passes (BPTPASSCH)
 *   A10 Internal  nothing extra (the Youth role stays)
 */

import { useEffect } from "react";
import { sendInAppNotification } from "./academicSnapshotTask";
import { resolveYouthConstituent } from "./youthIdentity";
import {
  resolveTransitionAdvocate,
  summaryDeadlines,
  summaryLink,
} from "./transitionTasks";
import {
  buildTransitionAutomationEmail,
  sendTransitionAutomationEmail,
} from "./transitionAutomationEmail";
import {
  effectiveTransition,
  getTransitionSummarySnapshot,
  updateTransitionChecklist,
  type ChecklistEntry,
  type TransitionSummaryRecord,
} from "../data/transitionSummaryStore";
import {
  automationRunsReadable,
  getAutomationRuns,
  markAutomationEmailSent,
  recordAutomationRun,
  refreshAutomationRuns,
  runForSummary,
  type AutomationActionId,
  type AutomationActionResult,
  type AutomationEffects,
  type AutomationRun,
} from "../data/transitionAutomationStore";
import { applyRoleOverride } from "../data/constituentRoleOverrideStore";
import { removeTransitioningRole } from "../data/transitioningRoleStore";
import {
  PARENT_GUARDIAN_RELATIONSHIPS,
  getYouthProgramEnrollments,
  getYouthRelationships,
  setYouthProgramEnrollmentsData,
  setYouthRelationshipsData,
} from "../data/mockYouthProgramData";
import { getProgramById } from "../data/mockProgramsData";
import {
  currentStaffForProgram,
  getProgramStaffAssignments,
} from "../data/programStaffAssignmentStore";
import { YOUTH_MEDICATION_ASSIGNMENTS } from "../data/youthMedicationAssignments";
import { getPasses, savePass } from "../data/mockPassData";
import { eligibleStaffOptions } from "../data/programStaffAssignmentForm";
import { checklistGroups } from "../data/transitionChecklistCodes";

export const TRANSITION_AUTOMATION_SOURCE = "Transition Automation";
export const TRANSITION_AUTOMATION_INTERVAL_MS = 60 * 1000;

/** Family relationships automation never ends (FR-13). [Unclear in the
 *  story] the full list of family relationship types. */
export const FAMILY_RELATIONSHIPS = [
  ...PARENT_GUARDIAN_RELATIONSHIPS,
  "Grandparent",
  "Brother",
  "Sister",
  "Sibling",
  "Uncle",
  "Aunt",
  "Cousin",
  "Stepmother",
  "Stepfather",
  "Foster Parent",
  "Former Foster Parent",
];

/** Checklist row each action completes. US 20519: a row linked to several
 *  actions (BPTROLE ← A1 + A2 + A3) is Complete only when none of them
 *  failed; otherwise Incomplete with the reasons. */
export const CHECKLIST_ACTIONS: Readonly<Record<string, readonly AutomationActionId[]>> = {
  BPTROLE: ["A1", "A2", "A3"],
  BPTPRGMO: ["A4"],
  BPTPRGNW: ["A5"],
  BPTSTFED: ["A6"],
  BPTMEDS: ["A8"],
  BPTPASSCH: ["A9"],
};

const ACTION_LABEL: Record<AutomationActionId, string> = {
  A1: "End the Youth role",
  A2: "Remove the Transitioning role",
  A3: "Activate the Community Care Member role",
  A4: "Set Move Out Date for Old Program Enrollment Record",
  A5: "Create New Program Enrollment Record",
  A6: "Set End Date for Outgoing Program Staff",
  A7: "Create Relationships for New Program Staff",
  A8: "End medication / prescription records",
  A9: "Cancel Any Open Pass Schedules",
  A10: "Internal transition: no role change",
};

/** MM/DD/YYYY + h:mm AM/PM → local Date (null when either is unusable). */
export function actualDateTime(
  date?: string,
  time?: string,
): Date | null {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date ?? "");
  const t = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(time ?? "");
  if (!d || !t) return null;
  const h = (Number(t[1]) % 12) + (t[3] === "PM" ? 12 : 0);
  return new Date(Number(d[3]), Number(d[1]) - 1, Number(d[2]), h, Number(t[2]));
}

/** Summaries (any status) whose Actual Transition Date and Time has come
 *  and that have no run record. Nothing is due while run data is unreadable. */
export function dueSummaries(now: Date = new Date()): TransitionSummaryRecord[] {
  refreshAutomationRuns();
  if (!automationRunsReadable()) return [];
  return Object.values(getTransitionSummarySnapshot().records).filter((r) => {
    const t = effectiveTransition(r);
    const at = actualDateTime(t.actualDate, t.actualTime);
    return !!at && at.getTime() <= now.getTime() && !runForSummary(r.id);
  });
}

const staffNameNorm = (n: string) =>
  n.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").trim().toLowerCase();

/** Current staff of a program: program staff assignments (by Constituent
 *  ID) plus — prototype DEFAULT — the Program record's Therapist / Program
 *  Manager (by name, as the Advocate rule does). */
function outgoingStaff(programId: number, todayIso: string) {
  const ids = new Set<string>();
  const names = new Set<string>();
  const read = getProgramStaffAssignments();
  if (read.status === "ok")
    for (const list of Object.values(
      currentStaffForProgram(read.assignments, programId, todayIso),
    ))
      for (const a of list ?? []) ids.add(String(a.constituentId));
  const program = getProgramById(programId);
  for (const n of [program?.therapist, program?.programManager])
    if (n?.trim()) names.add(staffNameNorm(n));
  return { ids, names };
}

const isoDate = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Re-applies the in-memory effects of every saved run (after a reload). */
export function applyTransitionAutomationEffects(
  runs: readonly AutomationRun[] = getAutomationRuns(),
): void {
  for (const run of runs) applyEffects(run.effects);
}

function applyEffects(e: AutomationEffects): void {
  if (e.endedEnrollment || e.newEnrollment) {
    let list = getYouthProgramEnrollments();
    if (e.endedEnrollment) {
      const x = e.endedEnrollment;
      list = list.map((en) =>
        en.constituentId === x.constituentId &&
        en.programId === x.programId &&
        en.active
          ? { ...en, active: false, moveOutDateTime: x.moveOutDateTime }
          : en,
      );
    }
    if (
      e.newEnrollment &&
      !list.some(
        (en) =>
          en.constituentId === e.newEnrollment!.constituentId &&
          en.programId === e.newEnrollment!.programId &&
          en.active,
      )
    )
      list = [...list, { ...e.newEnrollment, active: true }];
    setYouthProgramEnrollmentsData(list);
  }
  if (e.endedRelationships?.length) {
    const ended = e.endedRelationships;
    setYouthRelationshipsData(
      getYouthRelationships().map((r) => {
        const hit = ended.find(
          (x) => x.youthId === r.youthId && x.constituentId === r.constituentId,
        );
        return hit && r.active ? { ...r, active: false, endDate: hit.endDate } : r;
      }),
    );
  }
  for (const m of e.endedMedications ?? []) {
    const a = YOUTH_MEDICATION_ASSIGNMENTS.find((x) => x.id === m.id);
    if (a && !a.endsAt) a.endsAt = m.endsAt;
  }
}

type ActionOutcome = { detail: string; effects?: AutomationEffects; skipped?: boolean };

/**
 * Runs the automation for one summary (once). Null when it has already run,
 * isn't due, or its youth can't be verified.
 */
export function runTransitionAutomation(
  summary: TransitionSummaryRecord,
  now: Date = new Date(),
  /** Test seam: make an action fail to prove the others continue. */
  failActions: readonly AutomationActionId[] = [],
): AutomationRun | null {
  refreshAutomationRuns();
  if (!automationRunsReadable() || runForSummary(summary.id)) return null;
  const youth = resolveYouthConstituent(summary.youthId);
  if (!youth) return null;
  const t = effectiveTransition(summary);
  const at = actualDateTime(t.actualDate, t.actualTime);
  if (!at || at.getTime() > now.getTime()) return null;

  const external = summary.type === "External";
  const youthNum = Number(summary.youthId);
  const actualText = `${t.actualDate} ${t.actualTime}`;
  // The outgoing program is read before anything changes.
  const outgoing = getYouthProgramEnrollments().find(
    (e) => e.constituentId === youthNum && e.active,
  );
  const receivingId =
    summary.type === "Internal" ? summary.content.details?.programId : undefined;

  const steps: [AutomationActionId, () => ActionOutcome][] = [];
  if (external) {
    steps.push(["A1", () => {
      if (!applyRoleOverride({ constituentId: youthNum, end: ["Youth"] }))
        throw new Error("The Youth role could not be saved.");
      return { detail: "Youth" };
    }]);
    steps.push(["A2", () => {
      const r = removeTransitioningRole(
        { youthId: summary.youthId, by: TRANSITION_AUTOMATION_SOURCE, source: "Transition Automation" },
        now,
      );
      if (!r.ok) throw new Error(r.message ?? "The Transitioning role could not be removed.");
      return { detail: r.changed ? "Transitioning" : "", skipped: !r.changed };
    }]);
    steps.push(["A3", () => {
      if (!applyRoleOverride({ constituentId: youthNum, add: ["Community Care Member"] }))
        throw new Error("The Community Care Member role could not be saved.");
      return { detail: "Community Care Member" };
    }]);
  }
  steps.push(["A4", () => {
    if (!outgoing) throw new Error("No active program enrollment was found.");
    const effects: AutomationEffects = {
      endedEnrollment: {
        constituentId: youthNum,
        programId: outgoing.programId,
        moveOutDateTime: actualText,
      },
    };
    applyEffects(effects);
    return {
      detail: `Moved out of ${getProgramById(outgoing.programId)?.name ?? `Program ${outgoing.programId}`}`,
      effects,
    };
  }]);
  if (!external)
    steps.push(["A5", () => {
      if (receivingId === undefined)
        throw new Error("The summary has no Associated Program to enroll the youth in.");
      if (outgoing && outgoing.programId === receivingId)
        throw new Error("The Associated Program is the youth's current program.");
      const effects: AutomationEffects = {
        newEnrollment: { constituentId: youthNum, programId: receivingId },
      };
      applyEffects(effects);
      return {
        detail: `Enrolled in ${getProgramById(receivingId)?.name ?? `Program ${receivingId}`}`,
        effects,
      };
    }]);
  steps.push(["A6", () => {
    if (!outgoing) throw new Error("No outgoing program to find staff for.");
    const staff = outgoingStaff(outgoing.programId, isoDate(now));
    const family = new Set(FAMILY_RELATIONSHIPS.map((x) => x.toLowerCase()));
    const ended = getYouthRelationships().filter(
      (r) =>
        r.youthId === summary.youthId &&
        r.active &&
        !family.has(r.relationship.toLowerCase()) &&
        (staff.ids.has(r.constituentId) ||
          staff.names.has(staffNameNorm(`${r.firstName} ${r.lastName}`))),
    );
    const effects: AutomationEffects = {
      endedRelationships: ended.map((r) => ({
        youthId: r.youthId,
        constituentId: r.constituentId,
        endDate: t.actualDate ?? "",
      })),
    };
    applyEffects(effects);
    return {
      detail: ended.map((r) => `${r.firstName} ${r.lastName} (${r.relationship})`).join(", "),
      effects,
    };
  }]);
  steps.push(["A7", () => ({ detail: "", skipped: true })]);
  if (external)
    steps.push(["A8", () => {
      const meds = YOUTH_MEDICATION_ASSIGNMENTS.filter(
        (a) => a.youthId === summary.youthId && !a.endsAt,
      );
      const effects: AutomationEffects = {
        endedMedications: meds.map((m) => ({ id: m.id, endsAt: at.toISOString() })),
      };
      applyEffects(effects);
      return { detail: meds.map((m) => m.medicationName).join(", "), effects };
    }]);
  steps.push(["A9", () => {
    const future = getPasses().filter((p) => {
      if (p.youthId !== summary.youthId || p.status === "Cancelled") return false;
      const start = actualDateTime(
        p.startDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$2/$3/$1"),
        p.departureTime,
      );
      return !!start && start.getTime() >= now.getTime();
    });
    for (const p of future) savePass({ ...p, status: "Cancelled" });
    return { detail: String(future.length) };
  }]);
  if (!external) steps.push(["A10", () => ({ detail: "", skipped: true })]);

  const actions: AutomationActionResult[] = [];
  let effects: AutomationEffects = {};
  for (const [id, run] of steps) {
    try {
      if (failActions.includes(id)) throw new Error("Simulated failure.");
      const out = run();
      actions.push({
        id,
        status: out.skipped ? "skipped" : "succeeded",
        detail: out.detail,
      });
      effects = { ...effects, ...(out.effects ?? {}) };
    } catch (err) {
      actions.push({
        id,
        status: "failed",
        detail: "",
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const run: AutomationRun = {
    summaryId: summary.id,
    youthId: summary.youthId,
    type: summary.type,
    ranAt: now.toISOString(),
    actions,
    effects,
    emailSent: false,
  };
  if (!recordAutomationRun(run)) return null;

  // Linked Checklist rows: success → Complete by system; failure → stays
  // Incomplete with the reason.
  const checklist = checklistResults(actions, run.ranAt);
  const saved = updateTransitionChecklist(
    { id: summary.id, youthId: summary.youthId, checklist, bySystem: true },
    now,
  );
  const latest = saved.ok ? saved.record : summary;

  sendRunEmail(latest, run, youth.name);
  return runForSummary(summary.id) ?? run;
}

/** Checklist rows from the run's action results (rows whose actions didn't
 *  run for this summary type are left alone). */
export function checklistResults(
  actions: readonly AutomationActionResult[],
  at: string,
): Record<string, ChecklistEntry> {
  const checklist: Record<string, ChecklistEntry> = {};
  for (const [code, ids] of Object.entries(CHECKLIST_ACTIONS)) {
    const results = actions.filter((a) => ids.includes(a.id));
    if (!results.length) continue;
    const failed = results.filter((a) => a.status === "failed");
    checklist[code] = failed.length
      ? {
          status: "Incomplete",
          at,
          reason: failed.map((a) => a.reason).filter(Boolean).join(" "),
        }
      : { status: "Complete", completedBySystem: true, at };
  }
  return checklist;
}

const done = (actions: AutomationActionResult[], id: AutomationActionId) =>
  actions.find((a) => a.id === id && a.status === "succeeded");

/** One email to every contributor + the owner notification (once). */
function sendRunEmail(
  summary: TransitionSummaryRecord,
  run: AutomationRun,
  youthName: string,
): void {
  const t = effectiveTransition(summary);
  const staff = eligibleStaffOptions();
  const recipients = (t.contributorIds ?? []).map((id) => ({
    id: String(id),
    name: staff.find((o) => o.id === id)?.label ?? `Staff ${id}`,
  }));
  const a = run.actions;
  const deadlines = summaryDeadlines(summary);
  const openTasks = checklistGroups(summary.type)
    .flatMap((g) => g.tasks)
    .filter((task) => {
      const s = summary.checklist?.[task.code]?.status ?? "Incomplete";
      return s !== "Complete" && s !== "Not Applicable";
    })
    .map((task) => task.name);
  const email = buildTransitionAutomationEmail({
    recipients,
    youthName,
    transitionType: `${summary.type} Transition`,
    actualDate: t.actualDate ?? "",
    actualDateTime: `${t.actualDate} ${t.actualTime}`,
    rolesEnded: [done(a, "A1")?.detail, done(a, "A2")?.detail].filter(
      (x): x is string => !!x,
    ),
    rolesActivated: [done(a, "A3")?.detail].filter((x): x is string => !!x),
    programChanges: [done(a, "A4")?.detail, done(a, "A5")?.detail].filter(
      (x): x is string => !!x,
    ),
    relationshipsEnded: (done(a, "A6")?.detail ?? "").split(", ").filter(Boolean),
    medicationsEnded: (done(a, "A8")?.detail ?? "").split(", ").filter(Boolean),
    passesCancelled: Number(done(a, "A9")?.detail ?? 0) || 0,
    manualFollowUp: a
      .filter((x) => x.status === "failed")
      .map((x) => `${ACTION_LABEL[x.id]}: ${x.reason ?? "failed"}`),
    openChecklistTasks: openTasks,
    contributorDue: deadlines?.submitBy ?? "-",
    reviewerDue: deadlines?.finalizeBy ?? "-",
    link: summaryLink(summary.youthId, summary.id),
  });
  if (recipients.length) sendTransitionAutomationEmail(email);
  // The transition owner (DEFAULT: the youth's Advocate, else the summary's
  // creator) gets the same result as an in-app notification.
  const owner = resolveTransitionAdvocate(summary.youthId, run.effects.endedEnrollment?.programId ?? null);
  const ownerName = owner?.name ?? t.createdBy ?? "";
  if (ownerName)
    void sendInAppNotification({
      channel: "in-app",
      recipient: { id: owner?.id ?? `name:${ownerName}`, name: ownerName, email: "" },
      content: {
        title: email.subject,
        subject: email.subject,
        youthName,
        details: [{ label: "Result", value: email.body }],
        ctaLabel: "Open the Checklist →",
      },
      link: summaryLink(summary.youthId, summary.id),
    });
  if (recipients.length) markAutomationEmailSent(summary.id);
}

/** Runs every due summary; returns the completed runs. */
export function runDueTransitionAutomation(now: Date = new Date()): AutomationRun[] {
  return dueSummaries(now)
    .map((s) => runTransitionAutomation(s, now))
    .filter((r): r is AutomationRun => r !== null);
}

/**
 * Mounted once in App.tsx: re-applies saved effects, then checks on mount
 * and every 60 seconds while the app is open (integration point: replace
 * with a scheduled backend job). `onRun` shows the prototype's toast.
 */
export function useTransitionAutomation(
  onRun?: (run: AutomationRun, youthName: string) => void,
): void {
  useEffect(() => {
    const tick = () => {
      for (const run of runDueTransitionAutomation())
        onRun?.(run, resolveYouthConstituent(run.youthId)?.name ?? "");
    };
    tick();
    const timer = setInterval(tick, TRANSITION_AUTOMATION_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

// Effects of earlier runs live in in-memory stores: re-apply on load.
applyTransitionAutomationEffects();

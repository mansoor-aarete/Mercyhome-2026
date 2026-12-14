// One resolved model of an External Transition Summary report (US 20103),
// used by both the screen and the printout so they always agree.
//
// Prototype interpretation (needs business confirmation):
//   • Draft reads the current verified ITPs/goals live.
//   • Ready for Review captures the complete report version (content + ITPs
//     + goals) in the same write as the status change.
//   • Ready for Review, Reviewed and Finalized show that captured version.
//   • A Finalized record saved before capture existed has no snapshot: its
//     saved content is shown, and historical ITP/goal data is reported as
//     unavailable — live data is never presented as the finalized version.
//   • A damaged snapshot is reported as an error; nothing falls back.

import type {
  TransitionSummaryNarrative,
  TransitionSummaryProgram,
  TransitionSummaryStaff,
  TransitionSummaryStatus,
} from "./mockTransitionSummary";
import {
  effectiveTransition,
  isEditableSummaryStatus,
  latestReview,
  type ExternalTransitionSummaryContent,
  type ExternalTransitionSummaryRecord,
  type WorkflowEvent,
} from "./transitionSummaryStore";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import {
  constituentLabel,
  youthPrimaryContact,
} from "./transitionSummaryDetailsSources";
import { isoToMdy } from "../lib/dateFormat";
import {
  goalsForItp,
  isItpGoalStorageUnreadable,
  itpsForYouth,
  orderGoalHierarchy,
  type ItpGoal,
} from "./itpGoalStore";

export interface ReportGoal {
  id: string;
  goal: string;
  outcomeDomain: string;
  startDate: string;
  targetEndDate: string;
  endDate: string;
  status: string;
  progress?: number;
  intermediate: boolean;
}

export interface ReportPlan {
  id: number;
  status: string;
  isFinalized: boolean;
  itpDate: string;
  startedDate: string;
  /** The plan points at a sample ITP workspace whose goals aren't linked. */
  hasUnlinkedWorkspace: boolean;
  goals: ReportGoal[];
}

export type ReportItp =
  | { state: "ok"; plans: ReportPlan[] }
  | { state: "unreadable" }
  | { state: "historical-unavailable" };

/** US 20531: Review assignment as shown on the report (names). */
export interface ReportAssignment {
  contributors: string;
  reviewer: string;
  finalizingDirector: string;
}

export interface ExternalReportModel {
  /** live = current data (Draft); captured = the version captured at Ready
   *  for Review; legacy = Finalized before capture existed. */
  source: "live" | "captured" | "legacy";
  status: TransitionSummaryStatus;
  content: ExternalTransitionSummaryContent;
  itp: ReportItp;
  capturedAt?: string;
  events: WorkflowEvent[];
  /** US 20531: Contributors / Reviewer / Finalizing Director. */
  assignment: ReportAssignment;
}

export type ResolvedReport =
  | { ok: true; model: ExternalReportModel }
  | { ok: false; message: string };

interface CapturedSnapshot {
  schema: 1;
  summaryId: string;
  youthId: string;
  capturedAt: string;
  content: ExternalTransitionSummaryContent;
  itp: { state: "ok"; plans: ReportPlan[] };
}

const toReportGoal = (g: ItpGoal, intermediate: boolean): ReportGoal => ({
  id: g.id,
  goal: g.goal,
  outcomeDomain: g.outcomeDomain,
  startDate: g.startDate,
  targetEndDate: g.targetEndDate,
  endDate: g.endDate,
  status: g.status,
  ...(typeof g.progress === "number" ? { progress: g.progress } : {}),
  intermediate,
});

/** Current verified ITPs and their goals for a youth. */
export function liveItp(
  goalSnapshot: Parameters<typeof goalsForItp>[0],
  youthId: string,
): ReportItp {
  if (isItpGoalStorageUnreadable()) return { state: "unreadable" };
  return {
    state: "ok",
    plans: itpsForYouth(youthId).map((i) => ({
      id: i.id,
      status: i.status,
      isFinalized: i.isFinalized || i.status === "Finalized",
      itpDate: i.itpDate,
      startedDate: i.startedDate,
      hasUnlinkedWorkspace: !!i.itpWorkspaceId,
      goals: orderGoalHierarchy(goalsForItp(goalSnapshot, i.id, youthId)).map(
        ({ goal, intermediate }) => toReportGoal(goal, intermediate),
      ),
    })),
  };
}

// ─── US 20531: Summary of Care (the narrative boxes) ────────────────────────

/** Sections offered when absent (moved from the editor so the screen, the
 *  printout and the captured version agree). Saved sections (any title)
 *  are kept as they are, in their saved order. */
export const DEFAULT_NARRATIVE_TITLES = [
  "PTP & Goals",
  "Advocate Commentary",
  "Therapy Commentary",
  "Mental Health Commentary",
  "School & Career Commentary",
];

/** Which ITP goals fill each box, by Outcome Domain (prototype
 *  interpretation: the ITPs hold goals, not per-area commentary). "PTP &
 *  Goals" takes every goal; Advocate takes the goals no other area takes. */
const AREA_DOMAINS: Record<string, RegExp> = {
  "Therapy Commentary": /family|therap|trauma|social & emotional/i,
  "Mental Health Commentary": /mental|behavioral|emotional wellness/i,
  "School & Career Commentary": /educat|vocation|academic|career|school|employ/i,
};

function goalsForBox(title: string, goals: ReportGoal[]): ReportGoal[] {
  if (title === "PTP & Goals") return goals;
  const area = AREA_DOMAINS[title];
  if (area) return goals.filter((g) => area.test(g.outcomeDomain));
  if (title === "Advocate Commentary")
    return goals.filter(
      (g) => !Object.values(AREA_DOMAINS).some((re) => re.test(g.outcomeDomain)),
    );
  return [];
}

/** The text a Summary of Care box starts with, grouped by ITP: one block
 *  per ITP ("ITP MM/DD/YYYY:" then its goals for that box). "" when the
 *  ITP data can't be read or has nothing for the box. */
export function summaryOfCarePrefill(title: string, itp: ReportItp): string {
  if (itp.state !== "ok") return "";
  return itp.plans
    .map((p) => {
      const lines = goalsForBox(title, p.goals).map(
        (g) =>
          `- ${g.intermediate ? "Intermediate goal: " : ""}${g.goal}` +
          (g.outcomeDomain || g.status
            ? ` (${[g.outcomeDomain, g.status].filter(Boolean).join("; ")})`
            : ""),
      );
      return lines.length
        ? `ITP ${isoToMdy(p.itpDate) || "—"}:\n${lines.join("\n")}`
        : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

/** Saved boxes keep their text; an empty box (saved or offered) is filled
 *  from the ITPs. Offered boxes with nothing to show stay out. */
export function withSummaryOfCare(
  saved: TransitionSummaryNarrative[],
  itp: ReportItp,
): TransitionSummaryNarrative[] {
  const titles = new Set(saved.map((n) => n.title));
  return [
    ...saved.map((n) =>
      n.content.trim() === ""
        ? { ...n, content: summaryOfCarePrefill(n.title, itp) }
        : n,
    ),
    ...DEFAULT_NARRATIVE_TITLES.filter((t) => !titles.has(t))
      .map((title) => ({ title, content: summaryOfCarePrefill(title, itp) }))
      .filter((n) => n.content !== ""),
  ];
}

/** The live report content: Summary of Care pre-filled and the youth's
 *  current profile contact values (never saved by the editor). */
function liveContent(
  record: ExternalTransitionSummaryRecord,
  itp: ReportItp,
): ExternalTransitionSummaryContent {
  return {
    ...record.content,
    narratives: withSummaryOfCare(record.content.narratives, itp),
    youthPrimaryContact: youthPrimaryContact(record.youthId),
  };
}

const staffDisplayName = (id: number) =>
  eligibleStaffOptions().find((o) => o.id === id)?.label ??
  constituentLabel(id) ??
  `Record ${id}`;

/** Contributors / Reviewer / Finalizing Director names (the saved workflow
 *  fields; they can't change once the summary is read-only). */
export function reportAssignment(
  record: ExternalTransitionSummaryRecord,
): ReportAssignment {
  const t = effectiveTransition(record);
  return {
    contributors: (t.contributorIds ?? []).map(staffDisplayName).join(", "),
    reviewer: t.reviewerId !== undefined ? staffDisplayName(t.reviewerId) : "",
    finalizingDirector:
      t.finalizingDirectorId !== undefined
        ? staffDisplayName(t.finalizingDirectorId)
        : "",
  };
}

/** The complete report version to store at Ready for Review. Fails rather
 *  than capturing incomplete data. */
export function captureSnapshot(
  record: ExternalTransitionSummaryRecord,
  goalSnapshot: Parameters<typeof goalsForItp>[0],
  now: Date,
): { ok: true; snapshot: CapturedSnapshot } | { ok: false; message: string } {
  const itp = liveItp(goalSnapshot, record.youthId);
  if (itp.state !== "ok")
    return {
      ok: false,
      message: "ITP goal data can't be read right now, so this report version can't be captured.",
    };
  return {
    ok: true,
    snapshot: structuredClone({
      schema: 1,
      summaryId: record.id,
      youthId: record.youthId,
      capturedAt: now.toISOString(),
      // US 20531: the version as shown — Summary of Care pre-fill and the
      // youth's primary contact values at capture.
      content: liveContent(record, itp),
      itp,
    }),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const strs = (v: Record<string, unknown>, keys: string[]) =>
  keys.every((k) => typeof v[k] === "string");

function isGoalShape(v: unknown): boolean {
  return (
    isObj(v) &&
    strs(v, ["id", "goal", "outcomeDomain", "startDate", "targetEndDate", "endDate", "status"]) &&
    typeof v.intermediate === "boolean"
  );
}
function isPlanShape(v: unknown): boolean {
  return (
    isObj(v) &&
    Number.isInteger(v.id) &&
    strs(v, ["status", "itpDate", "startedDate"]) &&
    Array.isArray(v.goals) &&
    v.goals.every(isGoalShape)
  );
}
function isContentShape(v: unknown): v is ExternalTransitionSummaryContent {
  return (
    isObj(v) &&
    strs(v, ["youthName", "dateOfBirth", "admissionDate", "transitionDate", "lengthOfStay", "generatedDate", "finalizedBy", "finalizedDate"]) &&
    Array.isArray(v.programHistory) &&
    Array.isArray(v.keyStaffHistory) &&
    Array.isArray(v.narratives)
  );
}

function readSnapshot(
  s: unknown,
  record: ExternalTransitionSummaryRecord,
): CapturedSnapshot | null {
  if (
    !isObj(s) ||
    s.schema !== 1 ||
    s.summaryId !== record.id ||
    s.youthId !== record.youthId ||
    typeof s.capturedAt !== "string" ||
    !isContentShape(s.content) ||
    !isObj(s.itp) ||
    s.itp.state !== "ok" ||
    !Array.isArray(s.itp.plans) ||
    !s.itp.plans.every(isPlanShape)
  )
    return null;
  return s as unknown as CapturedSnapshot;
}

/** Shown after the actor name: the prototype has no sign-in, so the actor
 *  is its fixed current-user constant, not an authenticated reviewer. */
export const PROTOTYPE_ACTOR_NOTE = "prototype user";

/** MM/DD/YYYY of an ISO timestamp ("" if invalid). */
function mdy(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Audit overlay: Finalized By / Finalized Date come from the recorded
 *  Finalized event (its own timestamp and actor). The captured or saved
 *  content is not changed; without an event, saved values are kept as they
 *  are (legacy records), and nothing is invented. */
function withFinalization(
  content: ExternalTransitionSummaryContent,
  events: WorkflowEvent[],
): ExternalTransitionSummaryContent {
  const reviewed = withReview(content, events);
  const fin = [...events].reverse().find((e) => e.action === "Finalized");
  if (!fin) return reviewed;
  return {
    ...reviewed,
    finalizedBy: fin.actor ? `${fin.actor} (${PROTOTYPE_ACTOR_NOTE})` : "",
    finalizedDate: mdy(fin.at),
  };
}

/** MM/DD/YYYY h:mm AM/PM of an ISO timestamp ("" if invalid). */
export function mdyTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours() % 12 || 12;
  return `${mdy(iso)} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() >= 12 ? "PM" : "AM"}`;
}

/** US 20533: Reviewed By / Reviewed On from the latest Reviewed step that
 *  still applies (same overlay as Finalized By / Date; nothing invented). */
function withReview(
  content: ExternalTransitionSummaryContent,
  events: WorkflowEvent[],
): ExternalTransitionSummaryContent {
  const rev = latestReview({ workflow: { events } });
  if (!rev) return content;
  return {
    ...content,
    reviewedBy: rev.actor ? `${rev.actor} (${PROTOTYPE_ACTOR_NOTE})` : "",
    reviewedOn: mdyTime(rev.at),
  };
}

/** The report to show/print for a record. */
export function resolveExternalReport(
  record: ExternalTransitionSummaryRecord,
  goalSnapshot: Parameters<typeof goalsForItp>[0],
): ResolvedReport {
  const events = record.workflow?.events ?? [];
  const assignment = reportAssignment(record);
  // Editable statuses (Draft; External Not Started / In Progress — US
  // 20533) show the current saved report.
  if (isEditableSummaryStatus(record.status)) {
    const itp = liveItp(goalSnapshot, record.youthId);
    return {
      ok: true,
      model: {
        source: "live",
        status: record.status,
        content: liveContent(record, itp),
        itp,
        events,
        assignment,
      },
    };
  }
  const raw = record.workflow?.snapshot;
  if (raw === undefined && record.status === "Finalized")
    return {
      ok: true,
      model: {
        source: "legacy",
        status: record.status,
        content: withFinalization(record.content, events),
        itp: { state: "historical-unavailable" },
        events,
        assignment,
      },
    };
  const snap = readSnapshot(raw, record);
  if (!snap)
    return {
      ok: false,
      message:
        "This report's captured version can't be read, so it isn't shown. The saved record has not been changed.",
    };
  return {
    ok: true,
    model: {
      source: "captured",
      status: record.status,
      content: withFinalization(snap.content, events),
      itp: snap.itp,
      capturedAt: snap.capturedAt,
      events,
      assignment,
    },
  };
}

export type { TransitionSummaryNarrative, TransitionSummaryProgram, TransitionSummaryStaff };
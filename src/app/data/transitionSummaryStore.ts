// Transition Summary records (US 20101 / US 20103) — shared data foundation.
//
// Model (prototype interpretation — not a confirmed Salesforce schema):
//   Youth Constituent ──1:N── Transition Summary records
//   Each record carries shared metadata (stable id, owning Youth Constituent
//   ID, explicit Internal/External type, saved status) and type-specific
//   content kept under `content`, so Internal fields added later can never
//   overwrite External report content. Records are keyed by summary id, not
//   by youth, so one youth can own several summaries of either type.
//
// Ownership uses Constituent IDs only (names are display values) and is
// validated through the canonical Youth identity in lib/youthIdentity.
//
// MOCK_TRANSITION_SUMMARY is a display fixture with no explicit owner; it is
// NOT copied into this store and no record is created during rendering.
//
// Persistence: one versioned localStorage key holding the whole snapshot.
// Every save prepares the complete next snapshot without mutating the
// current one, writes it in a single setItem, and only then swaps memory and
// notifies subscribers — a failed write leaves memory and storage unchanged
// and returns a failure. Reads never write. Stored data that is malformed or
// from an unsupported version is left untouched in storage, reported through
// getTransitionSummaryLoadIssue(), and all saves are refused until it is
// resolved so it can never be overwritten with empty data.

import { useSyncExternalStore } from "react";
import { resolveYouthConstituent } from "../lib/youthIdentity";
import { getDemoUserName } from "../lib/demoIdentity";
import { DEMO_TRANSITION_SUMMARIES } from "./transitioningDemoData";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import type {
  TransitionSummary,
  TransitionSummaryStatus,
} from "./mockTransitionSummary";

// ─── Types ──────────────────────────────────────────────────────────────────

export type TransitionSummaryType = "Internal" | "External";

/** External report content: the existing report shape; status is metadata. */
export type ExternalTransitionSummaryContent = Omit<
  TransitionSummary,
  "status"
> & {
  /** US 20274: the External summary's Plan connections. */
  planConnections?: PlanConnection[];
  /** US 20531 (Summary tab): Key Contacts — the Internal Contacts shape. */
  keyContacts?: TransitionContact[];
  /** US 20531: same long-text field as Internal Summary. */
  reasonForTransition?: string;
  /** US 20531: same rows as Internal Recommendations. */
  recommendations?: TransitionRecommendation[];
  /** US 20531: the youth's profile contact values. Never saved by the
   *  editor (the screen reads the profile live); stored only inside the
   *  report version captured at Ready for Review. */
  youthPrimaryContact?: {
    name: string;
    phone: string;
    email: string;
    address: string;
  };
};

export const PLANNED_STATUS_OPTIONS = [
  "Planned Transition",
  "Unplanned Transition",
] as const;
export type PlannedStatus =
  (typeof PLANNED_STATUS_OPTIONS)[number];

/** Internal → Details (US 20101). Every field is optional: a Draft may be
 *  saved partially, and records created before these fields existed
 *  (content `{}`) stay valid. IDs reference CONSTITUENTS / programs. */
export interface InternalTransitionDetails {
  /** "MM/DD/YYYY" or "" when not entered. */
  transitionDate?: string;
  plannedStatus?: PlannedStatus;
  programId?: number;
  communityCareContactId?: number;
  placementDescription?: string;
}

/** Internal → Details → Contacts (US 20101). Values are a summary-specific
 *  copy: editing them never changes the linked constituent. Only a
 *  "Constituent" contact carries a constituentId. */
export interface TransitionContact {
  id: string;
  kind: "Constituent" | "Non-Constituent";
  constituentId?: number;
  name: string;
  phone: string;
  email: string;
  address: string;
  description: string;
}

export const RECOMMENDATION_TYPE_OPTIONS = [
  "Education",
  "Employment",
  "Health Services",
  "Housing",
  "Mental Health",
  "Community Care",
  "Other",
] as const;
export type RecommendationType =
  (typeof RECOMMENDATION_TYPE_OPTIONS)[number];

export interface TransitionRecommendation {
  id: string;
  type: RecommendationType;
  recommendation: string;
}

/** Internal → Summary (US 20101). PTPs are NOT stored here; the Summary
 *  table reads them live from the youth-owned PTP store. */
export interface InternalTransitionSummarySection {
  reasonForTransition?: string;
  involvementSummary?: string;
  recommendations?: TransitionRecommendation[];
}

/** Internal → Plan (US 20101): the only connection types a Plan connection
 *  may have (mirrors TRANSITION_SUMMARY_CONNECTION_TYPES in the form). */
export const PLAN_CONNECTION_TYPES = [
  "Post-Transition Contact",
  "Transition Meeting",
  "Transition Shadow",
  // US 20274 (DEFAULT): goodbye milieu / transition therapy sessions.
  "Milieu meeting",
  "Therapy Session",
] as const;

export interface PlanParticipant {
  id: number;
  constituentType: "Constituent" | "Non-Constituent";
  /** Verified Constituent ID for a Constituent participant. */
  entityId?: string;
  participant: string;
  role: string;
  attended: boolean | null;
  reasonMissed: string;
  [k: string]: unknown;
}

/** A Plan connection: the shared Connection record shape (saved by the
 *  existing Connection form), owned by this summary. Its participants are
 *  stored on it, so this summary holds the one persisted copy. */
export interface PlanConnection {
  id: string;
  type: (typeof PLAN_CONNECTION_TYPES)[number];
  startDate: string;
  endDate: string;
  participantList: PlanParticipant[];
  [k: string]: unknown;
}

/** Internal content. Sections are added by later chunks; unknown keys are
 *  kept as saved so a section update never drops another section. */
export type InternalTransitionSummaryContent = {
  details?: InternalTransitionDetails;
  contacts?: TransitionContact[];
  summary?: InternalTransitionSummarySection;
  planConnections?: PlanConnection[];
} & Record<string, unknown>;

/**
 * Transition workflow fields (US 20274, Step 03), on both summary types.
 * The Actual Transition Date of an Internal summary IS details.transitionDate
 * and of an External summary its report transitionDate (read as actualDate
 * when absent here; both are written on save). Internal Planned/Unplanned
 * stays in details.plannedStatus; External keeps it here.
 */
export interface TransitionWorkflowFields {
  /** Provisional only — never used for deadlines or automation. */
  expectedDate?: string; // MM/DD/YYYY
  actualDate?: string; // MM/DD/YYYY
  actualTime?: string; // h:mm AM/PM
  plannedStatus?: PlannedStatus;
  /** Staff Constituent IDs. */
  contributorIds?: number[];
  reviewerId?: number;
  /** US 20533 (External): Finalizing Director (Staff Constituent ID). */
  finalizingDirectorId?: number;
  /** Who created the summary (display name). */
  createdBy?: string;
}

export const CHECKLIST_STATUS_OPTIONS = [
  "Complete",
  "Incomplete",
  "Ongoing at Transition",
  "Not Applicable",
] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUS_OPTIONS)[number];

/** One Checklist task's saved state (US 20274), keyed by task code. */
export interface ChecklistEntry {
  status: ChecklistStatus;
  /** Set by Transition Automation. */
  completedBySystem?: boolean;
  /** ISO timestamp of the system completion / failure. */
  at?: string;
  /** Why automation could not complete the task. */
  reason?: string;
}

interface TransitionSummaryMeta {
  id: string;
  youthId: string; // owning Youth Constituent ID
  status: TransitionSummaryStatus;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  /** Increments on every write; workflow actions must name the revision
   *  they acted on (stale-version check). Absent on older records = 0. */
  revision?: number;
  /** Review workflow (US 20103 External; US 20274 also Internal). */
  workflow?: ExternalWorkflow;
  /** US 20274: dates, contributors, reviewer. */
  transition?: TransitionWorkflowFields;
  /** US 20274: Checklist task states by code. */
  checklist?: Record<string, ChecklistEntry>;
}

export type WorkflowAction =
  | "Ready for Review"
  | "Reviewed"
  | "Finalized"
  /** US 20533 (External): the reviewer returns the summary to the author
   *  with a required comment. */
  | "Set to In Progress";

export interface WorkflowEvent {
  action: WorkflowAction;
  /** "Set to In Progress": the reviewer's comment. */
  comment?: string;
  at: string; // ISO timestamp of the action
  /** Display name of the acting user where the prototype provides one. */
  actor: string | null;
  /** Record revision after the action. */
  revision: number;
}

export interface ExternalWorkflow {
  /** The report version captured at Ready for Review (validated where it is
   *  read — see externalReportModel). */
  snapshot?: unknown;
  /** Record revision at capture. */
  capturedRevision?: number;
  events: WorkflowEvent[];
}

export type ExternalTransitionSummaryRecord =
  TransitionSummaryMeta & {
    type: "External";
    content: ExternalTransitionSummaryContent;
  };

export type InternalTransitionSummaryRecord =
  TransitionSummaryMeta & {
    type: "Internal";
    content: InternalTransitionSummaryContent;
  };

export type TransitionSummaryRecord =
  | ExternalTransitionSummaryRecord
  | InternalTransitionSummaryRecord;

type ContentFor<T extends TransitionSummaryType> =
  T extends "External"
    ? ExternalTransitionSummaryContent
    : InternalTransitionSummaryContent;

interface Snapshot {
  version: 1;
  records: Record<string, TransitionSummaryRecord>;
}

export type TransitionSummaryErrorCode =
  | "invalid-owner"
  | "invalid-type"
  | "invalid-content"
  | "already-exists"
  | "not-found"
  | "owner-mismatch"
  | "type-mismatch"
  | "finalized"
  | "not-draft"
  | "invalid-transition"
  | "incomplete"
  | "stale"
  | "storage-unreadable"
  | "persistence-failed";

export type TransitionSummaryResult =
  | { ok: true; record: TransitionSummaryRecord }
  | {
      ok: false;
      error: TransitionSummaryErrorCode;
      message: string;
    };

export interface TransitionSummaryLoadIssue {
  reason:
    "unparseable" | "unsupported-version" | "invalid-shape";
  message: string;
}

// ─── Validation ─────────────────────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const allStrings = (
  o: unknown,
  keys: readonly string[],
): o is Record<string, unknown> =>
  isObj(o) && keys.every((k) => typeof o[k] === "string");

const EXTERNAL_TEXT_KEYS = [
  "youthName",
  "dateOfBirth",
  "admissionDate",
  "transitionDate",
  "lengthOfStay",
  "generatedDate",
  "finalizedBy",
  "finalizedDate",
] as const;

function isExternalContent(
  v: unknown,
): v is ExternalTransitionSummaryContent {
  return (
    allStrings(v, EXTERNAL_TEXT_KEYS) &&
    Array.isArray(v.programHistory) &&
    v.programHistory.every((p: unknown) =>
      allStrings(p, ["program", "startDate", "endDate"]),
    ) &&
    Array.isArray(v.keyStaffHistory) &&
    v.keyStaffHistory.every(
      (s: unknown) =>
        allStrings(s, [
          "role",
          "staffMember",
          "startDate",
          "endDate",
        ]) &&
        // Rows added/modified in the editor carry a stable id and, when
        // linked, the staff member's Constituent ID; legacy rows have
        // neither and stay valid as saved.
        optional(
          s.id,
          (x) => typeof x === "string" && x !== "",
        ) &&
        optional(s.constituentId, Number.isInteger),
    ) &&
    new Set(
      v.keyStaffHistory
        .map((s: { id?: string }) => s.id)
        .filter((x: string | undefined) => x !== undefined),
    ).size ===
      v.keyStaffHistory.filter(
        (s: { id?: string }) => s.id !== undefined,
      ).length &&
    Array.isArray(v.narratives) &&
    v.narratives.every((n: unknown) =>
      allStrings(n, ["title", "content"]),
    )
  );
}

/** A real calendar date in MM/DD/YYYY (same rule as DateInput). */
export function isValidMdy(v: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return false;
  const [mm, dd, yyyy] = [
    Number(m[1]),
    Number(m[2]),
    Number(m[3]),
  ];
  if (yyyy < 1900 || yyyy > 2100) return false;
  const d = new Date(yyyy, mm - 1, dd);
  return d.getMonth() === mm - 1 && d.getDate() === dd;
}

const optional = (v: unknown, test: (x: unknown) => boolean) =>
  v === undefined || test(v);

function isInternalDetails(
  v: unknown,
): v is InternalTransitionDetails {
  return (
    isObj(v) &&
    optional(
      v.transitionDate,
      (x) =>
        typeof x === "string" && (x === "" || isValidMdy(x)),
    ) &&
    optional(v.plannedStatus, (x) =>
      (PLANNED_STATUS_OPTIONS as readonly unknown[]).includes(
        x,
      ),
    ) &&
    optional(v.programId, Number.isInteger) &&
    optional(v.communityCareContactId, Number.isInteger) &&
    optional(
      v.placementDescription,
      (x) => typeof x === "string",
    )
  );
}

function isContact(v: unknown): v is TransitionContact {
  return (
    allStrings(v, [
      "id",
      "name",
      "phone",
      "email",
      "address",
      "description",
    ]) &&
    v.id !== "" &&
    (v.kind === "Constituent"
      ? Number.isInteger(v.constituentId)
      : v.kind === "Non-Constituent" &&
        v.constituentId === undefined) &&
    // A row needs an identity: a linked constituent or a name.
    (v.kind === "Constituent" ||
      (v.name as string).trim() !== "")
  );
}

function isContactList(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every(isContact) &&
    new Set(v.map((c: TransitionContact) => c.id)).size ===
      v.length
  );
}

function isRecommendation(
  v: unknown,
): v is TransitionRecommendation {
  return (
    allStrings(v, ["id", "type", "recommendation"]) &&
    v.id !== "" &&
    (
      RECOMMENDATION_TYPE_OPTIONS as readonly unknown[]
    ).includes(v.type) &&
    (v.recommendation as string).trim() !== ""
  );
}

function isSummarySection(v: unknown): boolean {
  return (
    isObj(v) &&
    optional(
      v.reasonForTransition,
      (x) => typeof x === "string",
    ) &&
    optional(
      v.involvementSummary,
      (x) => typeof x === "string",
    ) &&
    optional(
      v.recommendations,
      (x) =>
        Array.isArray(x) &&
        x.every(isRecommendation) &&
        new Set(x.map((r: TransitionRecommendation) => r.id))
          .size === x.length,
    )
  );
}

function isPlanParticipant(v: unknown): boolean {
  return (
    allStrings(v, ["participant", "role"]) &&
    Number.isInteger(v.id) &&
    (v.constituentType === "Constituent" ||
      v.constituentType === "Non-Constituent") &&
    optional(
      v.entityId,
      (x) => typeof x === "string" && x !== "",
    ) &&
    // A Non-Constituent never carries a constituent link.
    (v.constituentType === "Constituent" ||
      v.entityId === undefined)
  );
}

function isPlanConnection(v: unknown): v is PlanConnection {
  return (
    allStrings(v, ["id", "type", "startDate", "endDate"]) &&
    v.id !== "" &&
    (PLAN_CONNECTION_TYPES as readonly unknown[]).includes(
      v.type,
    ) &&
    Array.isArray(v.participantList) &&
    v.participantList.every(isPlanParticipant)
  );
}

function isInternalContent(v: unknown): boolean {
  return (
    isObj(v) &&
    optional(v.details, isInternalDetails) &&
    optional(v.contacts, isContactList) &&
    optional(v.summary, isSummarySection) &&
    optional(
      v.planConnections,
      (x) =>
        Array.isArray(x) &&
        x.every(isPlanConnection) &&
        new Set(x.map((c: PlanConnection) => c.id)).size ===
          x.length,
    )
  );
}

const isType = (v: unknown): v is TransitionSummaryType =>
  v === "Internal" || v === "External";

const isStatus = (v: unknown): v is TransitionSummaryStatus =>
  v === "Draft" ||
  v === "Not Started" ||
  v === "In Progress" ||
  v === "Ready for Review" ||
  v === "Reviewed" ||
  v === "Finalized";

const WORKFLOW_ACTIONS: readonly unknown[] = [
  "Ready for Review",
  "Reviewed",
  "Finalized",
  "Set to In Progress",
];

function isWorkflow(v: unknown): boolean {
  return (
    isObj(v) &&
    Array.isArray(v.events) &&
    v.events.every(
      (e: unknown) =>
        isObj(e) &&
        WORKFLOW_ACTIONS.includes(e.action) &&
        typeof e.at === "string" &&
        (e.actor === null || typeof e.actor === "string") &&
        optional(e.comment, (x) => typeof x === "string") &&
        Number.isInteger(e.revision),
    ) &&
    optional(v.capturedRevision, Number.isInteger)
    // `snapshot` is validated where it is read, so a damaged snapshot is
    // reported on that report instead of blocking every summary.
  );
}

function isContentFor(
  type: TransitionSummaryType,
  v: unknown,
): boolean {
  return type === "External"
    ? isExternalContent(v) &&
        // US 20274: an External summary's Plan connections.
        optional((v as Record<string, unknown>).planConnections, isPlanList) &&
        // US 20531: Summary tab additions (all optional; older records
        // have none of them).
        optional((v as Record<string, unknown>).keyContacts, isContactList) &&
        isSummarySection({
          reasonForTransition: (v as Record<string, unknown>)
            .reasonForTransition,
          recommendations: (v as Record<string, unknown>).recommendations,
        }) &&
        optional(
          (v as Record<string, unknown>).youthPrimaryContact,
          (x) => allStrings(x, ["name", "phone", "email", "address"]),
        )
    : isInternalContent(v);
}

function isPlanList(x: unknown): boolean {
  return (
    Array.isArray(x) &&
    x.every(isPlanConnection) &&
    new Set(x.map((c: PlanConnection) => c.id)).size === x.length
  );
}

/** "h:mm AM/PM" (TimeInput's 12-hour value). */
export function isValidTime12(v: string): boolean {
  return /^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/.test(v);
}

const isMdyOrEmpty = (x: unknown) =>
  typeof x === "string" && (x === "" || isValidMdy(x));

function isTransitionFields(v: unknown): v is TransitionWorkflowFields {
  return (
    isObj(v) &&
    optional(v.expectedDate, isMdyOrEmpty) &&
    optional(v.actualDate, isMdyOrEmpty) &&
    optional(
      v.actualTime,
      (x) => typeof x === "string" && (x === "" || isValidTime12(x)),
    ) &&
    optional(v.plannedStatus, (x) =>
      (PLANNED_STATUS_OPTIONS as readonly unknown[]).includes(x),
    ) &&
    optional(
      v.contributorIds,
      (x) => Array.isArray(x) && x.every(Number.isInteger),
    ) &&
    optional(v.reviewerId, Number.isInteger) &&
    optional(v.finalizingDirectorId, Number.isInteger) &&
    optional(v.createdBy, (x) => typeof x === "string")
  );
}

function isChecklist(v: unknown): boolean {
  return (
    isObj(v) &&
    Object.values(v).every(
      (e) =>
        isObj(e) &&
        (CHECKLIST_STATUS_OPTIONS as readonly unknown[]).includes(e.status) &&
        optional(e.completedBySystem, (x) => typeof x === "boolean") &&
        optional(e.at, (x) => typeof x === "string") &&
        optional(e.reason, (x) => typeof x === "string"),
    )
  );
}

function isRecord(
  id: string,
  v: unknown,
): v is TransitionSummaryRecord {
  return (
    allStrings(v, [
      "id",
      "youthId",
      "createdAt",
      "updatedAt",
    ]) &&
    v.id === id &&
    isType(v.type) &&
    isStatus(v.status) &&
    // Internal: Draft → Ready for Review → Finalized (US 20274, no
    // Reviewed step); External: the full review workflow (US 20533: Not
    // Started / In Progress; a legacy "Draft" is read as In Progress).
    (v.type === "External" ||
      (v.status !== "Reviewed" &&
        v.status !== "Not Started" &&
        v.status !== "In Progress")) &&
    optional(v.revision, Number.isInteger) &&
    optional(v.workflow, isWorkflow) &&
    optional(v.transition, isTransitionFields) &&
    optional(v.checklist, isChecklist) &&
    isContentFor(v.type, v.content)
  );
}

// ─── State + persistence ────────────────────────────────────────────────────

const STORAGE_KEY = "mh.transitionSummaries.v1";

const emptySnapshot = (): Snapshot => ({
  version: 1,
  records: {},
});

/**
 * PROTOTYPE sample summaries (transitioningDemoData.ts, Transitioning): the
 * sample records whose id isn't saved yet are added in memory as defaults —
 * nothing is written on load, and a saved record is never replaced. They are
 * stored with the next change like any other record (summaries are never
 * deleted, so a sample one can't come back after removal).
 */
function withDemoSummaries(s: Snapshot): Snapshot {
  const records = { ...s.records };
  for (const r of DEMO_TRANSITION_SUMMARIES)
    if (!records[r.id]) records[r.id] = r;
  return { version: 1, records: withCurrentStatuses(records) };
}

/**
 * US 20533: an External summary saved as "Draft" (before Not Started / In
 * Progress existed) is read as "In Progress" — it has been worked on. Only
 * the in-memory copy changes; storage is rewritten with the next save.
 * Internal summaries keep Draft.
 */
export function withCurrentStatuses(
  records: Record<string, TransitionSummaryRecord>,
): Record<string, TransitionSummaryRecord> {
  const out: Record<string, TransitionSummaryRecord> = {};
  for (const [id, r] of Object.entries(records))
    out[id] =
      r.type === "External" && r.status === "Draft"
        ? { ...r, status: "In Progress" }
        : r;
  return out;
}

/** Statuses whose content the author can still edit and save: Internal
 *  Draft; External Not Started / In Progress (US 20533). */
export function isEditableSummaryStatus(
  status: TransitionSummaryStatus,
): boolean {
  return (
    status === "Draft" ||
    status === "Not Started" ||
    status === "In Progress"
  );
}

function load(): {
  snapshot: Snapshot;
  issue: TransitionSummaryLoadIssue | null;
} {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing saved can be read or overwritten.
    raw = null;
  }
  if (raw === null)
    return { snapshot: withDemoSummaries(emptySnapshot()), issue: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      snapshot: emptySnapshot(),
      issue: {
        reason: "unparseable",
        message:
          "Saved Transition Summary data could not be read.",
      },
    };
  }
  if (!isObj(parsed) || parsed.version !== 1) {
    return {
      snapshot: emptySnapshot(),
      issue: {
        reason: "unsupported-version",
        message:
          "Saved Transition Summary data uses an unsupported format.",
      },
    };
  }
  const records = parsed.records;
  if (
    !isObj(records) ||
    !Object.entries(records).every(([id, r]) => isRecord(id, r))
  ) {
    return {
      snapshot: emptySnapshot(),
      issue: {
        reason: "invalid-shape",
        message:
          "Saved Transition Summary data contains invalid records.",
      },
    };
  }
  return {
    snapshot: withDemoSummaries({
      version: 1,
      records: records as Snapshot["records"],
    }),
    issue: null,
  };
}

const loaded = load();
let state: Snapshot = loaded.snapshot;
const loadIssue = loaded.issue;
const listeners = new Set<() => void>();

/** Test seam: start from no summaries (without the PROTOTYPE samples). */
export function __resetTransitionSummariesForTest(): void {
  state = emptySnapshot();
  listeners.forEach((l) => l());
}

/** Test seam: simulate a storage write failure on subsequent saves. */
let persistenceFault = false;
export function __setTransitionSummaryPersistenceFault(
  on: boolean,
) {
  persistenceFault = on;
}

/** All-or-nothing: write the full next snapshot, then publish it. */
function commit(next: Snapshot): boolean {
  try {
    if (persistenceFault)
      throw new Error("Simulated persistence failure");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTransitionSummarySnapshot(): Readonly<Snapshot> {
  return useSyncExternalStore(subscribe, () => state);
}

export function getTransitionSummarySnapshot(): Readonly<Snapshot> {
  return state;
}

/** Non-null when stored data was left untouched because it was unreadable. */
export function getTransitionSummaryLoadIssue(): TransitionSummaryLoadIssue | null {
  return loadIssue;
}

// ─── Reads (never write) ────────────────────────────────────────────────────

/**
 * A summary only when it belongs to the expected youth and type; a record
 * owned by another youth or of the other type resolves to null.
 */
export function getTransitionSummary<
  T extends TransitionSummaryType,
>(
  s: Readonly<Snapshot>,
  id: string,
  expected: { youthId: string; type: T },
): Extract<TransitionSummaryRecord, { type: T }> | null {
  const r = s.records[id];
  return r &&
    r.youthId === expected.youthId &&
    r.type === expected.type
    ? (r as Extract<TransitionSummaryRecord, { type: T }>)
    : null;
}

export function transitionSummariesForYouth(
  s: Readonly<Snapshot>,
  youthId: string,
  type?: TransitionSummaryType,
): TransitionSummaryRecord[] {
  return Object.values(s.records).filter(
    (r) =>
      r.youthId === youthId &&
      (type === undefined || r.type === type),
  );
}

/** A saved External Plan connection with the summary that owns it. */
export interface ExternalPlanConnection {
  summaryId: string;
  youthId: string;
  summaryStatus: TransitionSummaryRecord["status"];
  connection: PlanConnection;
}

/**
 * External Transition Summary → Plan (US 20532): the saved Plan connections
 * of External summaries — one youth's, or every youth's when youthId is
 * omitted. Read from the summary records (the one copy; never copied into
 * the youth's connection list), saved content only (an unsaved Plan draft is
 * not listed), each connection id once. Internal Plans are not included.
 */
export function externalPlanConnections(
  s: Readonly<Snapshot>,
  youthId?: string,
): ExternalPlanConnection[] {
  const seen = new Set<string>();
  const out: ExternalPlanConnection[] = [];
  for (const r of Object.values(s.records)) {
    if (r.type !== "External") continue;
    if (youthId !== undefined && r.youthId !== youthId) continue;
    for (const c of r.content.planConnections ?? []) {
      if (!c?.id || seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({
        summaryId: r.id,
        youthId: r.youthId,
        summaryStatus: r.status,
        connection: c,
      });
    }
  }
  return out;
}

// ─── Writes ─────────────────────────────────────────────────────────────────

/** A fresh summary id. Reserve it when a form opens and reuse it on retry. */
export function newTransitionSummaryId(): string {
  return `TS-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

const fail = (
  error: TransitionSummaryErrorCode,
  message: string,
): TransitionSummaryResult => ({ ok: false, error, message });

const UNREADABLE = () =>
  fail(
    "storage-unreadable",
    "Saved Transition Summary data could not be read, so changes were not saved.",
  );

const PERSIST_FAILED = () =>
  fail(
    "persistence-failed",
    "The Transition Summary could not be saved. Your previous saved version is unchanged.",
  );

// ─── Transition workflow fields (US 20274) ──────────────────────────────────

/** The summary's workflow fields with the Actual date / Planned status read
 *  from where each type keeps them. */
export function effectiveTransition(
  r: TransitionSummaryRecord,
): TransitionWorkflowFields {
  const t = r.transition ?? {};
  const actualDate =
    t.actualDate ||
    (r.type === "Internal"
      ? r.content.details?.transitionDate
      : r.content.transitionDate) ||
    undefined;
  const plannedStatus =
    r.type === "Internal"
      ? (r.content.details?.plannedStatus ?? t.plannedStatus)
      : t.plannedStatus;
  return {
    ...t,
    ...(actualDate ? { actualDate } : { actualDate: undefined }),
    ...(plannedStatus ? { plannedStatus } : { plannedStatus: undefined }),
  };
}

/** Write-time checks: dates MM/DD/YYYY, time h:mm AM/PM, staff ids from
 *  the staff options (a saved id that is no longer offered may stay). */
export function validateTransitionFields(
  t: TransitionWorkflowFields,
  saved: TransitionWorkflowFields = {},
): string | null {
  if (!isTransitionFields(t))
    return "Enter valid dates (MM/DD/YYYY), a valid time (h:mm AM/PM) and choose staff from the list.";
  const staff = new Set(eligibleStaffOptions().map((o) => o.id));
  const savedIds = new Set([
    ...(saved.contributorIds ?? []),
    ...(saved.reviewerId !== undefined ? [saved.reviewerId] : []),
    ...(saved.finalizingDirectorId !== undefined
      ? [saved.finalizingDirectorId]
      : []),
  ]);
  const ids = [
    ...(t.contributorIds ?? []),
    ...(t.reviewerId !== undefined ? [t.reviewerId] : []),
    ...(t.finalizingDirectorId !== undefined
      ? [t.finalizingDirectorId]
      : []),
  ];
  if (ids.some((id) => !staff.has(id) && !savedIds.has(id)))
    return "Choose contributors and the reviewer from the staff list.";
  return null;
}

/** Mirrors the Actual date into the content field each type reads. */
function withActualDate(
  type: TransitionSummaryType,
  content: Record<string, unknown>,
  actualDate: string | undefined,
): Record<string, unknown> {
  if (type === "External")
    return { ...content, transitionDate: actualDate ?? "" };
  const details = {
    ...((content.details as InternalTransitionDetails | undefined) ?? {}),
  };
  if (actualDate) details.transitionDate = actualDate;
  else delete details.transitionDate;
  return { ...content, details };
}

/** Creates a new summary owned by a Youth Constituent: Internal "Draft",
 *  External "Not Started" (US 20533). */
export function createTransitionSummary<
  T extends TransitionSummaryType,
>(
  input: {
    id: string;
    youthId: string;
    type: T;
    content: ContentFor<T>;
    /** US 20274: e.g. the Expected Transition Date pre-fill. */
    transition?: TransitionWorkflowFields;
  },
  now: Date = new Date(),
): TransitionSummaryResult {
  if (loadIssue) return UNREADABLE();
  if (!resolveYouthConstituent(input.youthId))
    return fail(
      "invalid-owner",
      "The summary owner must be a Youth constituent.",
    );
  if (!isType(input.type))
    return fail(
      "invalid-type",
      "Summary type must be Internal or External.",
    );
  if (!isContentFor(input.type, input.content))
    return fail(
      "invalid-content",
      `The ${input.type} summary content is invalid.`,
    );
  if (!input.id || state.records[input.id])
    return fail(
      "already-exists",
      "A summary with this id already exists.",
    );
  if (input.transition) {
    const msg = validateTransitionFields(input.transition);
    if (msg) return fail("invalid-content", msg);
  }

  const at = now.toISOString();
  // US 20274 (FR-01): no transition-request state is checked — a summary
  // can be created whatever the youth's request status.
  const record = {
    id: input.id,
    youthId: input.youthId,
    type: input.type,
    status: input.type === "External" ? "Not Started" : "Draft",
    createdAt: at,
    updatedAt: at,
    content: structuredClone(input.content),
    transition: {
      ...structuredClone(input.transition ?? {}),
      createdBy: getDemoUserName(),
    },
  } as TransitionSummaryRecord;
  const next: Snapshot = {
    version: 1,
    records: { ...state.records, [record.id]: record },
  };
  return commit(next) ? { ok: true, record } : PERSIST_FAILED();
}

/**
 * Updates the content of an existing summary. The caller states the owner
 * and type it expects; neither can be changed here. Fields not supplied keep
 * their latest saved value. Finalized summaries are read-only.
 */
export function updateTransitionSummaryContent<
  T extends TransitionSummaryType,
>(
  input: {
    id: string;
    youthId: string;
    type: T;
    content: Partial<ContentFor<T>>;
    /** US 20274: the workflow fields, saved in the same write. The Actual
     *  date is mirrored into the content date the type reads. */
    transition?: TransitionWorkflowFields;
  },
  now: Date = new Date(),
): TransitionSummaryResult {
  if (loadIssue) return UNREADABLE();
  if (!resolveYouthConstituent(input.youthId))
    return fail(
      "invalid-owner",
      "The summary owner must be a Youth constituent.",
    );
  const prev = state.records[input.id];
  if (!prev)
    return fail(
      "not-found",
      "This summary has not been created yet.",
    );
  if (prev.youthId !== input.youthId)
    return fail(
      "owner-mismatch",
      "This summary belongs to a different youth.",
    );
  if (prev.type !== input.type)
    return fail(
      "type-mismatch",
      `This summary is not an ${input.type} summary.`,
    );
  if (prev.status === "Finalized")
    return fail(
      "finalized",
      "Finalized summaries cannot be edited.",
    );
  if (!isEditableSummaryStatus(prev.status))
    return fail(
      "not-draft",
      `A summary that is ${prev.status} can't be edited.`,
    );
  if (!isObj(input.content))
    return fail(
      "invalid-content",
      `The ${input.type} summary content is invalid.`,
    );

  let content: Record<string, unknown> = {
    ...prev.content,
    ...structuredClone(input.content),
  };
  let transition = prev.transition;
  if (input.transition !== undefined) {
    const msg = validateTransitionFields(
      input.transition,
      prev.transition,
    );
    if (msg) return fail("invalid-content", msg);
    // createdBy never changes.
    transition = {
      ...structuredClone(input.transition),
      ...(prev.transition?.createdBy
        ? { createdBy: prev.transition.createdBy }
        : {}),
    };
    content = withActualDate(prev.type, content, transition.actualDate);
  }
  if (!isContentFor(prev.type, content))
    return fail(
      "invalid-content",
      `The ${prev.type} summary content is invalid.`,
    );

  const record = {
    ...prev,
    // US 20533: an External summary's first save makes it In Progress.
    ...(prev.type === "External" ? { status: "In Progress" } : {}),
    content,
    ...(transition ? { transition } : {}),
    updatedAt: now.toISOString(),
    revision: (prev.revision ?? 0) + 1,
  } as TransitionSummaryRecord;
  const next: Snapshot = {
    version: 1,
    records: { ...state.records, [record.id]: record },
  };
  return commit(next) ? { ok: true, record } : PERSIST_FAILED();
}

/** The statuses each workflow action may start from (no skipping).
 *  External (US 20533): Not Started / In Progress → Ready for Review →
 *  Reviewed → Finalized, and Ready for Review → (Set to In Progress) →
 *  In Progress. Internal (US 20274): Draft → Ready for Review → Finalized,
 *  no Reviewed step. */
const REQUIRED_STATUS: Record<
  TransitionSummaryType,
  Partial<Record<WorkflowAction, readonly TransitionSummaryStatus[]>>
> = {
  External: {
    "Ready for Review": ["Not Started", "In Progress", "Draft"],
    Reviewed: ["Ready for Review"],
    Finalized: ["Reviewed"],
    "Set to In Progress": ["Ready for Review"],
  },
  Internal: {
    "Ready for Review": ["Draft"],
    Finalized: ["Ready for Review"],
  },
};

/** The status a workflow action leads to. */
const resultStatus = (action: WorkflowAction): TransitionSummaryStatus =>
  action === "Set to In Progress" ? "In Progress" : action;

/** The next (forward) workflow action from a status, per type. "Set to In
 *  Progress" is the reviewer's second option, offered next to Reviewed. */
export function nextWorkflowAction(
  type: TransitionSummaryType,
  status: TransitionSummaryStatus,
): WorkflowAction | null {
  const entry = Object.entries(REQUIRED_STATUS[type]).find(
    ([action, from]) =>
      action !== "Set to In Progress" && !!from?.includes(status),
  );
  return entry ? (entry[0] as WorkflowAction) : null;
}

/**
 * US 20533 — who may take a workflow action. The ticket builds every button
 * for an Admin first, and the prototype has no roles, so this is true for
 * everyone today. To hide buttons by role later (Author: Ready for Review;
 * Reviewer: Reviewed / Set to In Progress; Finalizing Director: Finalize),
 * change only this function.
 */
export function canActOnTransitionSummary(
  _action: WorkflowAction,
  _user: string | null,
): boolean {
  return true;
}

export const SET_TO_IN_PROGRESS_COMMENT_MESSAGE = "Enter a comment.";

/** The reviewer's latest return (Set to In Progress) while it still
 *  applies — until the summary is sent for review again. */
export function latestReturn(r: TransitionSummaryRecord): WorkflowEvent | null {
  const events = r.workflow?.events ?? [];
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].action === "Ready for Review") return null;
    if (events[i].action === "Set to In Progress") return events[i];
  }
  return null;
}

/** The latest Reviewed step that still applies (none after a return). */
export function latestReview(r: { workflow?: ExternalWorkflow }): WorkflowEvent | null {
  const events = r.workflow?.events ?? [];
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].action === "Set to In Progress") return null;
    if (events[i].action === "Reviewed") return events[i];
  }
  return null;
}

export const READY_FOR_REVIEW_DATE_MESSAGE =
  "Enter the Actual Transition Date and Time before Ready for Review.";
export const READY_FOR_REVIEW_REVIEWER_MESSAGE =
  "Select a Reviewer before Ready for Review.";
/** US 20531 (External only). */
export const READY_FOR_REVIEW_REASON_MESSAGE =
  "Enter the reason for transition.";
export const READY_FOR_REVIEW_RECOMMENDATION_MESSAGE =
  "Add at least one recommendation.";

/** Every reason Ready for Review is refused, by field. External also needs
 *  a Reason for Transition and at least one Recommendation (US 20531);
 *  Internal keeps only the date / time and Reviewer checks. */
export function readyForReviewIssues(r: TransitionSummaryRecord): {
  actualDateTime?: string;
  reviewerId?: string;
  reasonForTransition?: string;
  recommendations?: string;
} {
  const t = effectiveTransition(r);
  return {
    ...(!t.actualDate || !t.actualTime
      ? { actualDateTime: READY_FOR_REVIEW_DATE_MESSAGE }
      : {}),
    ...(t.reviewerId === undefined
      ? { reviewerId: READY_FOR_REVIEW_REVIEWER_MESSAGE }
      : {}),
    ...(r.type === "External" && !r.content.reasonForTransition?.trim()
      ? { reasonForTransition: READY_FOR_REVIEW_REASON_MESSAGE }
      : {}),
    ...(r.type === "External" && !r.content.recommendations?.length
      ? { recommendations: READY_FOR_REVIEW_RECOMMENDATION_MESSAGE }
      : {}),
  };
}

/** Why Ready for Review is refused (AC-03 / AC-04), or null: the first of
 *  readyForReviewIssues (date / time, Reviewer, then External's reason and
 *  recommendation). */
export function readyForReviewBlock(
  r: TransitionSummaryRecord,
): string | null {
  const i = readyForReviewIssues(r);
  return (
    i.actualDateTime ??
    i.reviewerId ??
    i.reasonForTransition ??
    i.recommendations ??
    null
  );
}

/**
 * Review workflow for both types (US 20103 External; US 20274 Internal).
 * The caller names the revision it acted on; a different saved revision is
 * rejected as stale. Ready for Review needs the Actual Transition Date and
 * Time and a Reviewer. External only: Ready for Review must carry the
 * captured report version, stored with the status change in one write;
 * Reviewed and Finalized keep it unchanged. Content can't change after
 * Draft (see updateTransitionSummaryContent).
 */
export function advanceTransitionSummary(
  input: {
    id: string;
    youthId: string;
    action: WorkflowAction;
    expectedRevision: number;
    /** External Ready for Review only. */
    snapshot?: unknown;
    actor: string | null;
    /** US 20533: required for "Set to In Progress". */
    comment?: string;
  },
  now: Date = new Date(),
): TransitionSummaryResult {
  if (loadIssue) return UNREADABLE();
  const prev = state.records[input.id];
  if (!prev)
    return fail(
      "not-found",
      "This summary has not been created yet.",
    );
  if (prev.youthId !== input.youthId)
    return fail(
      "owner-mismatch",
      "This summary belongs to a different youth.",
    );
  const required = REQUIRED_STATUS[prev.type][input.action];
  if (!required || !required.includes(prev.status))
    return fail(
      "invalid-transition",
      `A ${prev.status} summary can't be marked ${input.action}.`,
    );
  if ((prev.revision ?? 0) !== input.expectedRevision)
    return fail(
      "stale",
      "This summary changed since it was opened. Reopen it and try again.",
    );
  if (input.action === "Ready for Review") {
    const block = readyForReviewBlock(prev);
    if (block) return fail("incomplete", block);
  }
  const comment = input.comment?.trim() ?? "";
  if (input.action === "Set to In Progress" && !comment)
    return fail("incomplete", SET_TO_IN_PROGRESS_COMMENT_MESSAGE);
  const workflow: ExternalWorkflow = prev.workflow ?? {
    events: [],
  };
  if (prev.type === "External") {
    if (input.action === "Ready for Review") {
      if (!isObj(input.snapshot))
        return fail(
          "invalid-content",
          "The report version could not be captured.",
        );
    } else if (!isObj(workflow.snapshot)) {
      return fail(
        "invalid-content",
        "This summary has no captured report version.",
      );
    }
  }
  const revision = (prev.revision ?? 0) + 1;
  const at = now.toISOString();
  const record = {
    ...prev,
    status: resultStatus(input.action),
    updatedAt: at,
    revision,
    workflow: {
      ...workflow,
      ...(prev.type === "External" && input.action === "Ready for Review"
        ? {
            snapshot: structuredClone(input.snapshot),
            capturedRevision: revision,
          }
        : {}),
      events: [
        ...workflow.events,
        {
          action: input.action,
          at,
          actor: input.actor,
          revision,
          ...(input.action === "Set to In Progress" ? { comment } : {}),
        },
      ],
    },
  } as TransitionSummaryRecord;
  return commit({
    version: 1,
    records: { ...state.records, [record.id]: record },
  })
    ? { ok: true, record }
    : PERSIST_FAILED();
}

/** External review workflow (US 20103) — kept for existing callers. */
export function advanceExternalSummary(
  input: Parameters<typeof advanceTransitionSummary>[0],
  now: Date = new Date(),
): TransitionSummaryResult {
  const prev = state.records[input.id];
  if (prev && prev.type !== "External")
    return fail(
      "type-mismatch",
      "Only External summaries use the review workflow.",
    );
  return advanceTransitionSummary(input, now);
}

/**
 * Saves the Checklist (US 20274). Staff may edit it until the summary is
 * Finalized; Transition Automation (`bySystem`) may record its results on
 * a summary in any status. Entries not supplied keep their saved state.
 */
export function updateTransitionChecklist(
  input: {
    id: string;
    youthId: string;
    checklist: Record<string, ChecklistEntry>;
    bySystem?: boolean;
  },
  now: Date = new Date(),
): TransitionSummaryResult {
  if (loadIssue) return UNREADABLE();
  const prev = state.records[input.id];
  if (!prev)
    return fail("not-found", "This summary has not been created yet.");
  if (prev.youthId !== input.youthId)
    return fail(
      "owner-mismatch",
      "This summary belongs to a different youth.",
    );
  if (prev.status === "Finalized" && !input.bySystem)
    return fail("finalized", "Finalized summaries cannot be edited.");
  // US 20533: saving an External summary's Checklist is a first save too.
  const started =
    !input.bySystem &&
    prev.type === "External" &&
    prev.status === "Not Started";
  const checklist = {
    ...(prev.checklist ?? {}),
    ...structuredClone(input.checklist),
  };
  if (!isChecklist(checklist))
    return fail("invalid-content", "Choose a valid status for each task.");
  const record = {
    ...prev,
    ...(started ? { status: "In Progress" } : {}),
    checklist,
    updatedAt: now.toISOString(),
    revision: (prev.revision ?? 0) + 1,
  } as TransitionSummaryRecord;
  return commit({
    version: 1,
    records: { ...state.records, [record.id]: record },
  })
    ? { ok: true, record }
    : PERSIST_FAILED();
}

/** The existing External report view of a record (status from metadata). */
export function toExternalReport(
  r: ExternalTransitionSummaryRecord,
): TransitionSummary {
  return { ...r.content, status: r.status };
}
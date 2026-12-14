/**
 * Transition Planning tasks + notifications — integration point
 * (Transitioning, Step 0 / Step 01).
 *
 * Same approach as connectionRescheduleTask.ts: there is no task service,
 * so created tasks live in a prototype in-memory store, and notifications
 * go through the shared not-configured stub (academicSnapshotTask.ts →
 * sendInAppNotification). No real email is sent.
 *
 *   - createTask / task store   → replace with the task-creation API
 *   - sendInAppNotification     → the in-app notification API (shared stub)
 *   - resolveTransitionAdvocate → replace with the real Advocate lookup
 *
 * Tasks here have no due date, and nothing in this module runs on its own:
 * every task / notification follows an explicit user action.
 */

import {
  sendInAppNotification,
  type TaskNotification,
} from "./academicSnapshotTask";
import { isoToMdy, localTodayIso, mdyToIso } from "./dateFormat";
import {
  addDaysMdy,
  mdyKey,
  transitionDeadlines,
} from "./transitionDeadlines";
import { resolveYouthConstituent, type YouthRef } from "./youthIdentity";
import { CONSTITUENTS } from "../data/mockConstituents";
import { getProgramById } from "../data/mockProgramsData";
import {
  currentStaffForProgram,
  getProgramStaffAssignments,
} from "../data/programStaffAssignmentStore";
import {
  communityCareLeadership,
  currentProgramForYouth,
  outgoingProgramForYouth,
  transitionApproverForProgram,
  type TransitionStaffRef,
} from "../data/transitionConfig";
import {
  createTransitionRequest,
  decideTransitionRequest,
  transitionRequestsForYouth,
  type TransitionRequest,
  type TransitionRequestSource,
} from "../data/transitionRequestStore";
import {
  advanceTransitionSummary,
  effectiveTransition,
  getTransitionSummarySnapshot,
  isValidMdy,
  transitionSummariesForYouth,
  type ExternalTransitionSummaryRecord,
  type TransitionSummaryRecord,
  type TransitionSummaryResult,
} from "../data/transitionSummaryStore";
import { eligibleStaffOptions } from "../data/programStaffAssignmentForm";
import {
  getSummaryTasks,
  isSummaryTaskOverdue,
  writeSummaryTasks,
  type SummaryTask,
} from "../data/transitionSummaryTaskStore";
import {
  addTransitioningRole,
  getTransitioningRoleLoadIssue,
  type TransitioningRoleSource,
} from "../data/transitioningRoleStore";

// ─── Task store (prototype) ─────────────────────────────────────────────────

export type TransitionTaskKind =
  | "Transition Request Decision"
  | "Schedule Transition Planning Meeting"
  | "Start Transition Summary";

export interface TransitionTask {
  id: string;
  kind: TransitionTaskKind;
  subject: string;
  /** Message body lines (the notification text). */
  body: string[];
  assignedTo: TransitionStaffRef;
  /** No due date is defined for these tasks. */
  dueAt: null;
  youth: YouthRef;
  /** The transition request the task is about (request tasks). */
  requestId?: string;
  /** The Transition Planning Meeting the task is about (Step 02). */
  connectionId?: string;
  /** App route to the youth's Constituent profile. */
  link: string;
  status: "Open";
  createdBy: string;
  /** ISO timestamp. */
  createdAt: string;
}

/** The in-app notification sent with a task, plus its body lines. */
export interface TransitionNotification extends TaskNotification {
  body?: string[];
}

const tasks = new Map<string, TransitionTask>();

/** Every task created in this session (prototype store). */
export function getTransitionTasks(): TransitionTask[] {
  return [...tasks.values()];
}

const profileLink = (youthId: string) =>
  `/constituents/${encodeURIComponent(youthId)}`;

function recipient(s: TransitionStaffRef): TaskNotification["recipient"] {
  return { id: s.id, name: s.name, email: "" };
}

function createTask(task: TransitionTask): TransitionTask {
  // Integration point: replace with the task-creation API call.
  tasks.set(task.id, task);
  return task;
}

function notify(n: TransitionNotification) {
  // Integration point: no notification service exists yet (stub returns
  // "not_configured"); the task above is the durable in-app copy.
  void sendInAppNotification(n);
}

// ─── Community Care leadership notice ──────────────────────────────────────

export function buildLeadershipNotification(input: {
  youth: YouthRef;
  to: TransitionStaffRef;
  by: string;
  source: TransitioningRoleSource;
}): TransitionNotification {
  const subject = `Transitioning role added for ${input.youth.name}`;
  return {
    channel: "in-app",
    recipient: recipient(input.to),
    content: {
      title: subject,
      subject,
      youthName: input.youth.name,
      details: [
        { label: "Youth", value: input.youth.name },
        { label: "Added By", value: input.by },
        { label: "Source", value: input.source },
      ],
      ctaLabel: "View Youth Profile →",
    },
    link: profileLink(input.youth.id),
  };
}

/**
 * Adds the Transitioning role and, only when it was not already active,
 * notifies Community Care leadership. Never creates a transition request.
 */
export function addTransitioningRoleAndNotify(input: {
  youth: YouthRef;
  by: string;
  source: TransitioningRoleSource;
}):
  | { ok: true; changed: boolean; notified: TransitionStaffRef[] }
  | { ok: false; message: string } {
  const r = addTransitioningRole({
    youthId: input.youth.id,
    by: input.by,
    source: input.source,
  });
  if (!r.ok) return r;
  if (!r.changed) return { ok: true, changed: false, notified: [] };
  const leaders = communityCareLeadership();
  for (const to of leaders)
    notify(buildLeadershipNotification({ ...input, to }));
  return { ok: true, changed: true, notified: leaders };
}

// ─── Transition request → approver task ────────────────────────────────────

const detailsFor = (r: TransitionRequest, youth: YouthRef) =>
  [
    { label: "Youth", value: youth.name },
    { label: "Current Program", value: r.programName },
    {
      label: "Expected Transition Date",
      value: r.expectedTransitionDate,
    },
  ].filter((d) => d.value.trim() !== "");

export function buildApproverTask(
  r: TransitionRequest,
  youth: YouthRef,
  approver: TransitionStaffRef,
  now: Date = new Date(),
): TransitionTask {
  const subject = `Transition request for ${youth.name} needs a decision`;
  return {
    id: `task-transition-decision-${r.id}`,
    kind: "Transition Request Decision",
    subject,
    body: [
      subject,
      ...detailsFor(r, youth).map((d) => `${d.label}: ${d.value}`),
      `Requested By: ${r.requester}`,
    ],
    assignedTo: approver,
    dueAt: null,
    youth,
    requestId: r.id,
    link: profileLink(youth.id),
    status: "Open",
    createdBy: r.requester,
    createdAt: now.toISOString(),
  };
}

export type SubmitTransitionRequestResult =
  | {
      ok: true;
      request: TransitionRequest;
      /** Null when the youth has no current program or the program has no
       *  configured approver: the request is saved, no one is notified. */
      approver: TransitionStaffRef | null;
      task: TransitionTask | null;
    }
  | { ok: false; message: string };

export const MSG_NO_APPROVER =
  "No approver is configured for this youth's current program, so no one was notified.";

export const MSG_CPM_NOT_LINKED =
  "This Care Planning Meeting isn't linked to a youth constituent, so the Transitioning role wasn't added. Use Create Transition Request on the youth's Transition Planning page.";

/**
 * Saves a Pending request for the youth (requester + request date auto)
 * and creates the configured approver's task + notification. A youth with
 * no current program, or whose program has no configured approver, still
 * gets the request (Approver "—"); then no task or notification is sent.
 */
export function submitTransitionRequest(input: {
  youth: YouthRef;
  expectedTransitionDate: string;
  rationale: string;
  requester: string;
  source: TransitionRequestSource;
}): SubmitTransitionRequestResult {
  const program = currentProgramForYouth(input.youth.id);
  const approver = program
    ? transitionApproverForProgram(program.id)
    : null;
  const saved = createTransitionRequest({
    youthId: input.youth.id,
    expectedTransitionDate: input.expectedTransitionDate,
    rationale: input.rationale,
    requester: input.requester,
    programId: program?.id ?? null,
    programName: program?.name ?? "",
    approver: approver?.name ?? "",
    source: input.source,
  });
  if (!saved.ok) return saved;
  if (!approver)
    return { ok: true, request: saved.request, approver: null, task: null };
  const task = createTask(
    buildApproverTask(saved.request, input.youth, approver),
  );
  notify({
    channel: "in-app",
    recipient: recipient(approver),
    content: {
      title: task.subject,
      subject: task.subject,
      youthName: input.youth.name,
      details: [
        ...detailsFor(saved.request, input.youth),
        { label: "Requested By", value: saved.request.requester },
      ],
      ctaLabel: "View Youth Profile →",
    },
    link: task.link,
    body: task.body,
  });
  return { ok: true, request: saved.request, approver, task };
}

export type SubmitTransitionRequestWithRoleResult =
  | (Extract<SubmitTransitionRequestResult, { ok: true }> & {
      /** Role step: changed is false when the role was already active
       *  (then no leadership notice is sent again). */
      role: ReturnType<typeof addTransitioningRoleAndNotify>;
    })
  | { ok: false; message: string };

/**
 * Create Transition Request on the Transition Planning page (Step 0 rule
 * 4, BA call 11/18/2026):
 *   1. saves the Pending request with its approver task + notification
 *      (submitTransitionRequest, unchanged);
 *   2. adds the Transitioning role right away, before any decision (source
 *      "Transition Request"), skipped when already active — Community
 *      Care leadership is notified only when it was newly added.
 * Nothing is saved when the saved role data can't be read. Rejecting or
 * deleting the request later never removes the role.
 */
export function submitTransitionRequestAndAddRole(input: {
  youth: YouthRef;
  expectedTransitionDate: string;
  rationale: string;
  requester: string;
}): SubmitTransitionRequestWithRoleResult {
  if (getTransitioningRoleLoadIssue())
    return {
      ok: false,
      message:
        "Saved Transitioning role data could not be read, so the request was not submitted.",
    };
  const request = submitTransitionRequest({ ...input, source: "Manual" });
  if (!request.ok) return request;
  const role = addTransitioningRoleAndNotify({
    youth: input.youth,
    by: input.requester,
    source: "Transition Request",
  });
  return { ...request, role };
}

/** Toast messages for a submitted request (shown by the Transition
 *  Planning page). */
export function transitionRequestSubmittedMessages(
  r: Extract<SubmitTransitionRequestWithRoleResult, { ok: true }>,
): ReturnType<typeof carePlanningMeetingTransitionMessages> {
  const out: ReturnType<typeof transitionRequestSubmittedMessages> = [
    {
      kind: "success",
      title: "Transition request submitted",
      description: [
        r.approver
          ? `${r.approver.name} was notified to approve or reject it.`
          : MSG_NO_APPROVER,
        r.role.ok && r.role.changed
          ? "Transitioning role added. Community Care leadership notified."
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    },
  ];
  if (!r.role.ok)
    out.push({
      kind: "error",
      title: "Transitioning role not added",
      description: r.role.message,
    });
  return out;
}

// ─── Approval → Advocate task ──────────────────────────────────────────────

export type AdvocateSource =
  | "Key Staff (Advocate)"
  | "Program Therapist"
  | "Program Manager";

export interface ResolvedAdvocate extends TransitionStaffRef {
  source: AdvocateSource;
}

/** A Key Staff row that is current today (blank dates are open-ended). */
function isCurrentStaffRow(
  row: { startDate: string; endDate: string },
  todayIso: string,
): boolean {
  const started =
    !row.startDate ||
    (isValidMdy(row.startDate) && mdyToIso(row.startDate) <= todayIso);
  const notEnded =
    !row.endDate ||
    (isValidMdy(row.endDate) && mdyToIso(row.endDate) >= todayIso);
  return started && notEnded;
}

const staffName = (constituentId: number) =>
  CONSTITUENTS.find((c) => c.id === constituentId)?.name ?? "";

/**
 * The youth's Advocate (approved prototype rule):
 *   1. the Key Staff History of the youth's most recently updated External
 *      Transition Summary — a current row whose role contains "Advocate";
 *   2. else the Program's current Therapist, then Program Manager, from the
 *      program staff assignments;
 *   3. else the Program record's Therapist, then Program Manager fields.
 * Null when none is found.
 */
export function resolveTransitionAdvocate(
  youthId: string,
  programId: number | null,
  todayIso: string = localTodayIso(),
): ResolvedAdvocate | null {
  const latestExternal = (
    transitionSummariesForYouth(
      getTransitionSummarySnapshot(),
      youthId,
      "External",
    ) as ExternalTransitionSummaryRecord[]
  ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const advocateRow = latestExternal?.content.keyStaffHistory.find(
    (row) =>
      /advocate/i.test(row.role) &&
      row.staffMember.trim() !== "" &&
      isCurrentStaffRow(row, todayIso),
  );
  if (advocateRow)
    return {
      id: advocateRow.constituentId
        ? String(advocateRow.constituentId)
        : `name:${advocateRow.staffMember.trim()}`,
      name: advocateRow.staffMember.trim(),
      source: "Key Staff (Advocate)",
    };

  if (programId === null) return null;

  const read = getProgramStaffAssignments();
  if (read.status === "ok") {
    const current = currentStaffForProgram(
      read.assignments,
      programId,
      todayIso,
    );
    for (const [titleId, source] of [
      ["therapist", "Program Therapist"],
      ["program-manager", "Program Manager"],
    ] as const) {
      const a = current[titleId]?.[0];
      const name = a ? staffName(a.constituentId) : "";
      if (a && name)
        return { id: String(a.constituentId), name, source };
    }
  }

  const program = getProgramById(programId);
  if (program?.therapist.trim())
    return {
      id: `name:${program.therapist.trim()}`,
      name: program.therapist.trim(),
      source: "Program Therapist",
    };
  if (program?.programManager.trim())
    return {
      id: `name:${program.programManager.trim()}`,
      name: program.programManager.trim(),
      source: "Program Manager",
    };
  return null;
}

/** The Advocate message, exactly as specified (date only when available).
 *  `expectedTransitionDate` is the youth's current Expected Transition Date
 *  (Step 02: newest of requests and Transition Planning Meetings); when
 *  omitted, the request's own date is used. */
export function buildAdvocateTask(
  r: TransitionRequest,
  youth: YouthRef,
  advocate: TransitionStaffRef,
  by: string,
  expectedTransitionDate?: string,
  now: Date = new Date(),
): TransitionTask {
  const subject = `Transition Request Approved – Action Required for ${youth.name}`;
  const date = expectedTransitionDate ?? r.expectedTransitionDate;
  return {
    id: `task-transition-advocate-${r.id}`,
    kind: "Schedule Transition Planning Meeting",
    subject,
    body: [
      `Hi ${advocate.name},`,
      `The transition request for ${youth.name} has been approved. Please coordinate and schedule the Transition Planning Meeting with the appropriate Therapist, Coach, and Community Care Coordinator.`,
      "Transition Details:",
      `Youth: ${youth.name}`,
      `Current Program: ${r.programName || "—"}`,
      ...(date ? [`Expected Transition Date: ${date}`] : []),
      "Please use the Transition Planning Meeting connection in Homebase to schedule the meeting.",
    ],
    assignedTo: advocate,
    dueAt: null,
    youth,
    requestId: r.id,
    link: profileLink(youth.id),
    status: "Open",
    createdBy: by,
    createdAt: now.toISOString(),
  };
}

export type DecideTransitionRequestResult =
  | {
      ok: true;
      request: TransitionRequest;
      /** Approved only: who was asked to schedule the meeting (null when
       *  no Advocate, Therapist or Program Manager could be found). */
      advocate: ResolvedAdvocate | null;
    }
  | { ok: false; message: string };

/**
 * Records the decision. Approve also creates the Advocate task +
 * notification (no due date, no connection created). A decision never
 * changes the Transitioning role or the Expected Transition Date.
 */
export function decideTransitionRequestAndNotify(input: {
  requestId: string;
  youth: YouthRef;
  status: "Approved" | "Rejected";
  comment: string;
  by: string;
  /** The youth's current Expected Transition Date for the Advocate message
   *  ("" = none); omitted → the request's own date. */
  expectedTransitionDate?: string;
}): DecideTransitionRequestResult {
  const saved = decideTransitionRequest(input.requestId, {
    status: input.status,
    comment: input.comment,
    by: input.by,
  });
  if (!saved.ok) return saved;
  if (input.status !== "Approved")
    return { ok: true, request: saved.request, advocate: null };
  const advocate = resolveTransitionAdvocate(
    input.youth.id,
    saved.request.programId,
  );
  if (advocate) {
    const task = createTask(
      buildAdvocateTask(
        saved.request,
        input.youth,
        advocate,
        input.by,
        input.expectedTransitionDate,
      ),
    );
    notify({
      channel: "in-app",
      recipient: recipient(advocate),
      content: {
        title: task.subject,
        subject: task.subject,
        youthName: input.youth.name,
        details: detailsFor(
          {
            ...saved.request,
            expectedTransitionDate:
              input.expectedTransitionDate ??
              saved.request.expectedTransitionDate,
          },
          input.youth,
        ),
        ctaLabel: "View Youth Profile →",
      },
      link: task.link,
      body: task.body,
    });
  }
  return { ok: true, request: saved.request, advocate };
}

// ─── Care Planning Meeting → Transitioning (Step 01) ───────────────────────

export const CARE_PLANNING_MEETING_TYPE = "Care Planning Meeting";
/** The status a Connection is finalized with (Status workflow). */
export const FINALIZED_CONNECTION_STATUS = "Submitted/Finalized";

/** The Care Planning Meeting fields this rule reads. */
export interface CarePlanningMeetingRef {
  type: string;
  status?: string;
  /** Details → "Add Transitioning Role" (saved with the meeting). */
  addTransitioningRole?: boolean;
  /** Meeting Start Date, MM/DD/YYYY. */
  startDate: string;
}

/**
 * True only when a Care Planning Meeting with "Add Transitioning Role"
 * checked is saved INTO Submitted/Finalized (the meeting form's Status —
 * the only place a user finalizes a Connection). A plain save, an unchecked
 * box or an already-finalized meeting never applies it.
 */
export function shouldApplyCarePlanningMeetingTransition(input: {
  previousStatus: string | null | undefined;
  connection: CarePlanningMeetingRef;
}): boolean {
  return (
    input.connection.type === CARE_PLANNING_MEETING_TYPE &&
    input.connection.status === FINALIZED_CONNECTION_STATUS &&
    input.previousStatus !== FINALIZED_CONNECTION_STATUS &&
    input.connection.addTransitioningRole === true
  );
}

export interface CarePlanningMeetingTransitionResult {
  youth: YouthRef;
  /** Role step: changed is false when the role was already active (then
   *  no leadership notice is sent again). */
  role:
    | { ok: true; changed: boolean; notified: TransitionStaffRef[] }
    | { ok: false; message: string };
  /** Request step: saved even when the youth's program has no configured
   *  approver (approver null — then no one is notified). */
  request: SubmitTransitionRequestResult;
}

/**
 * Care Planning Meeting finalized with "Add Transitioning Role" checked
 * (Transitioning, Step 01):
 *   1. adds the Transitioning role (source "Care Planning Meeting"),
 *      skipped when already active;
 *   2. notifies Community Care leadership — only when the role was newly
 *      added (they were told when it was first added);
 *   3. creates a Pending transition request (requester = the meeting's
 *      organizer, rationale "Initiated from Care Planning Meeting on
 *      <meeting Start Date>"), which creates the approver's task when the
 *      youth's program has a configured approver.
 * Null — nothing done — when the rule doesn't apply or the meeting isn't
 * linked to a verified Youth constituent.
 */
export function applyCarePlanningMeetingTransition(input: {
  previousStatus: string | null | undefined;
  connection: CarePlanningMeetingRef;
  /** The meeting's youth (Constituent ID), when it has one. */
  youthId: string | null | undefined;
  /** The meeting's Organizer (display name). */
  organizer: string;
}): CarePlanningMeetingTransitionResult | null {
  if (!shouldApplyCarePlanningMeetingTransition(input)) return null;
  const youth = input.youthId
    ? resolveYouthConstituent(input.youthId)
    : null;
  if (!youth) return null;
  const role = addTransitioningRoleAndNotify({
    youth,
    by: input.organizer,
    source: "Care Planning Meeting",
  });
  const request = submitTransitionRequest({
    youth,
    expectedTransitionDate: "",
    rationale: `Initiated from Care Planning Meeting on ${input.connection.startDate}`,
    requester: input.organizer,
    source: "Care Planning Meeting",
  });
  return { youth, role, request };
}

/** Toast messages for a result (shown by the Connection form on save). */
export function carePlanningMeetingTransitionMessages(
  r: CarePlanningMeetingTransitionResult,
): {
  kind: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
}[] {
  const out: ReturnType<typeof carePlanningMeetingTransitionMessages> =
    [];
  const sent =
    r.request.ok && r.request.approver
      ? `Transition request sent to ${r.request.approver.name}.`
      : "";
  if (!r.role.ok)
    out.push({
      kind: "error",
      title: "Transitioning role not added",
      description: r.role.message,
    });
  else if (r.role.changed)
    out.push({
      kind: "success",
      title: "Transitioning role added from the Care Planning Meeting",
      description: ["Community Care leadership notified.", sent]
        .filter(Boolean)
        .join(" "),
    });
  else
    out.push({
      kind: "info",
      title: "Transitioning role already active",
      description: sent || undefined,
    });
  if (!r.request.ok)
    out.push({
      kind: "error",
      title: "Transition request not created",
      description: r.request.message,
    });
  else if (!r.request.approver)
    out.push({
      kind: "warning",
      title: "Transition request created",
      description: MSG_NO_APPROVER,
    });
  return out;
}

// ─── Transition Planning Meeting (Step 02) ─────────────────────────────────

export const TRANSITION_PLANNING_MEETING_TYPE = "Transition Planning Meeting";

/** A connection type list with Transition Planning Meeting added right
 *  after "Transition Meeting" (or at the end when that isn't listed).
 *  Offered on Youth constituent profiles only (and the overall
 *  Connections filter), never Admissions / Community Care / other roles. */
export function withTransitionPlanningMeeting(
  types: readonly string[],
): string[] {
  if (types.includes(TRANSITION_PLANNING_MEETING_TYPE)) return [...types];
  const i = types.indexOf("Transition Meeting");
  return i < 0
    ? [...types, TRANSITION_PLANNING_MEETING_TYPE]
    : [
        ...types.slice(0, i + 1),
        TRANSITION_PLANNING_MEETING_TYPE,
        ...types.slice(i + 1),
      ];
}

/** The Transition Planning Meeting fields this module reads. */
export interface TransitionPlanningMeetingRef {
  id?: string;
  type: string;
  status?: string;
  /** Details → Expected Transition Date: MM/DD/YYYY, "" when cleared. */
  expectedTransitionDate?: string;
  /** ISO time the meeting's Expected Transition Date was last entered,
   *  changed or cleared; absent / "" when it was never entered. */
  expectedTransitionDateSetAt?: string;
}

/**
 * The youth's Expected Transition Date — the approved "latest change wins"
 * rule across transition requests and Transition Planning Meetings: the
 * date most recently entered, changed or cleared is shown, so a cleared
 * latest change shows "" (displayed as "—"). Saving a request or meeting
 * with no date is not a change. Read-only: nothing is automated from it.
 */
export function expectedTransitionDateForYouth(
  youthId: string,
  meetings: readonly unknown[] | undefined,
  requests: TransitionRequest[] = transitionRequestsForYouth(youthId),
): string {
  let at = "";
  let value = "";
  const consider = (setAt: string, date: string) => {
    if (setAt && setAt > at) {
      at = setAt;
      value = date;
    }
  };
  for (const r of requests)
    if (r.youthId === youthId)
      // A dateless request counts only when an edit cleared its date.
      if (r.expectedTransitionDate || r.dateSetAt !== r.createdAt)
        consider(r.dateSetAt, r.expectedTransitionDate);
  for (const m of meetings ?? []) {
    const c = m as TransitionPlanningMeetingRef;
    if (c?.type === TRANSITION_PLANNING_MEETING_TYPE)
      consider(
        c.expectedTransitionDateSetAt ?? "",
        c.expectedTransitionDate ?? "",
      );
  }
  return value;
}

/**
 * Transition Planning Meeting saved INTO Submitted/Finalized → a task for
 * the meeting's Organizer, "Start the Transition Summary for <Youth>", with
 * the meeting's Expected Transition Date when it has one (no due date).
 * Null — nothing done — for any other save or without a verified Youth.
 */
export function createStartTransitionSummaryTask(input: {
  previousStatus: string | null | undefined;
  connection: TransitionPlanningMeetingRef;
  youthId: string | null | undefined;
  organizer: string;
}): TransitionTask | null {
  const c = input.connection;
  if (
    c.type !== TRANSITION_PLANNING_MEETING_TYPE ||
    c.status !== FINALIZED_CONNECTION_STATUS ||
    input.previousStatus === FINALIZED_CONNECTION_STATUS
  )
    return null;
  const youth = input.youthId
    ? resolveYouthConstituent(input.youthId)
    : null;
  if (!youth) return null;
  const subject = `Start the Transition Summary for ${youth.name}`;
  const date = c.expectedTransitionDate ?? "";
  const organizer: TransitionStaffRef = {
    id: `name:${input.organizer}`,
    name: input.organizer,
  };
  const task = createTask({
    id: `task-start-summary-${c.id ?? Date.now().toString(36)}`,
    kind: "Start Transition Summary",
    subject,
    body: [
      subject,
      ...(date ? [`Expected Transition Date: ${date}`] : []),
    ],
    assignedTo: organizer,
    dueAt: null,
    youth,
    connectionId: c.id,
    link: profileLink(youth.id),
    status: "Open",
    createdBy: input.organizer,
    createdAt: new Date().toISOString(),
  });
  notify({
    channel: "in-app",
    recipient: recipient(organizer),
    content: {
      title: subject,
      subject,
      youthName: youth.name,
      details: [
        { label: "Youth", value: youth.name },
        { label: "Expected Transition Date", value: date },
      ].filter((d) => d.value !== ""),
      ctaLabel: "View Youth Profile →",
    },
    link: task.link,
    body: task.body,
  });
  return task;
}

// ─── Transition Summary deadlines, contributor / reviewer tasks (US 20274) ──

/** Route to one summary on the youth's profile. */
export const summaryLink = (youthId: string, summaryId: string) =>
  `/constituents/${encodeURIComponent(youthId)}?section=transition-summary&summary=${encodeURIComponent(summaryId)}`;

const todayMdy = () => isoToMdy(localTodayIso());

function staffRef(id: number): TransitionStaffRef {
  const name =
    eligibleStaffOptions().find((o) => o.id === id)?.label ??
    staffName(id) ??
    "";
  return { id: String(id), name: name || `Staff ${id}` };
}

/** Submit for review by / Finalize by — from the Actual date only. */
export function summaryDeadlines(r: TransitionSummaryRecord) {
  return transitionDeadlines(effectiveTransition(r));
}

/** US 20533: the author's "Complete External Transition Summary" task is
 *  due 7 days after the Actual Transition Date ("" until it is entered). */
export const COMPLETE_SUMMARY_DAYS = 7;
export function completeSummaryDue(r: TransitionSummaryRecord): string {
  const actual = effectiveTransition(r).actualDate;
  return (actual && addDaysMdy(actual, COMPLETE_SUMMARY_DAYS)) || "";
}

/** The due date an open summary task follows, by kind. */
function taskDue(
  kind: SummaryTask["kind"],
  r: TransitionSummaryRecord,
  deadlines: ReturnType<typeof summaryDeadlines>,
): string {
  if (kind === "Contribute to Transition Summary")
    return deadlines?.submitBy ?? "";
  if (kind === "Complete Transition Summary") return completeSummaryDue(r);
  // Review / Finalize: the Finalize by date.
  return deadlines?.finalizeBy ?? "";
}

/**
 * US 20533: the Finalizing Director pre-filled on a new External summary —
 * the outgoing Program's current Program Manager from the program staff
 * assignments (the assignment data has no "Program Director" title; the
 * Program Manager is the Program's senior staff title). Only a staff member
 * offered in the staff picker; undefined when none is found.
 */
export function defaultFinalizingDirectorId(
  youthId: string,
  todayIso: string = localTodayIso(),
): number | undefined {
  const program = outgoingProgramForYouth(youthId);
  if (!program) return undefined;
  const read = getProgramStaffAssignments();
  if (read.status !== "ok") return undefined;
  const offered = new Set(eligibleStaffOptions().map((o) => o.id));
  return currentStaffForProgram(read.assignments, program.id, todayIso)[
    "program-manager"
  ]?.map((a) => a.constituentId).find((id) => offered.has(id));
}

/**
 * Section 8 (US 20533): when an External summary is created, one task for
 * the youth's Advocate (else the Program Therapist / Manager — the existing
 * resolveTransitionAdvocate rule; else the creator): "Complete External
 * Transition Summary – <Youth>", due 7 days after the Actual Transition
 * Date. Nothing is created for Internal summaries or when the summary
 * already has one.
 */
export function createCompleteSummaryTask(
  r: TransitionSummaryRecord,
  creator: string,
  now: Date = new Date(),
): SummaryTask | null {
  if (r.type !== "External") return null;
  const youth = resolveYouthConstituent(r.youthId);
  if (!youth) return null;
  if (
    getSummaryTasks().some(
      (t) => t.summaryId === r.id && t.kind === "Complete Transition Summary",
    )
  )
    return null;
  const program = outgoingProgramForYouth(youth.id);
  const advocate = resolveTransitionAdvocate(youth.id, program?.id ?? null);
  const assignee: TransitionStaffRef = advocate
    ? { id: advocate.id, name: advocate.name }
    : { id: `name:${creator}`, name: creator };
  const subject = `Complete External Transition Summary – ${youth.name}`;
  const task: SummaryTask = {
    id: `sumtask-${r.id}-complete-${now.getTime().toString(36)}`,
    kind: "Complete Transition Summary",
    subject,
    summaryId: r.id,
    youth: { id: youth.id, name: youth.name },
    assignedTo: assignee,
    dueDate: completeSummaryDue(r),
    status: "Open",
    createdAt: now.toISOString(),
    link: summaryLink(youth.id, r.id),
  };
  return writeSummaryTasks((all) => [...all, task]) ? task : null;
}

/**
 * One open "Contribute to Transition Summary" task per contributor (due =
 * Submit for review by); a removed contributor's open task is cancelled;
 * open tasks follow a changed deadline. Nothing changes on a Finalized
 * summary. False when the task store refused the write.
 */
export function syncContributorTasks(
  r: TransitionSummaryRecord,
  now: Date = new Date(),
): boolean {
  if (r.status === "Finalized") return true;
  const youth = resolveYouthConstituent(r.youthId);
  if (!youth) return false;
  const deadlines = summaryDeadlines(r);
  const contributors = effectiveTransition(r).contributorIds ?? [];
  const wanted = new Set(contributors.map(String));
  return writeSummaryTasks((all) => {
    const next = all.map((t) => {
      if (t.summaryId !== r.id || t.status !== "Open") return t;
      if (t.kind === "Contribute to Transition Summary") {
        if (!wanted.has(t.assignedTo.id))
          return {
            ...t,
            status: "Cancelled" as const,
            completedAt: now.toISOString(),
          };
        return { ...t, dueDate: deadlines?.submitBy ?? "" };
      }
      return { ...t, dueDate: taskDue(t.kind, r, deadlines) };
    });
    for (const id of contributors)
      if (
        !next.some(
          (t) =>
            t.summaryId === r.id &&
            t.kind === "Contribute to Transition Summary" &&
            t.status === "Open" &&
            t.assignedTo.id === String(id),
        )
      )
        next.push({
          id: `sumtask-${r.id}-c${id}-${now.getTime().toString(36)}`,
          kind: "Contribute to Transition Summary",
          summaryId: r.id,
          youth: { id: youth.id, name: youth.name },
          assignedTo: staffRef(id),
          dueDate: deadlines?.submitBy ?? "",
          status: "Open",
          createdAt: now.toISOString(),
          link: summaryLink(youth.id, r.id),
        });
    return next;
  });
}

/** The reviewer notification at Ready for Review (same stub as above). */
export function buildReviewNotification(input: {
  summary: TransitionSummaryRecord;
  youth: YouthRef;
  reviewer: TransitionStaffRef;
  finalizeBy: string;
}): TransitionNotification {
  const subject = `Review the Transition Summary for ${input.youth.name}`;
  const t = effectiveTransition(input.summary);
  return {
    channel: "in-app",
    recipient: recipient(input.reviewer),
    content: {
      title: subject,
      subject,
      youthName: input.youth.name,
      details: [
        { label: "Youth", value: input.youth.name },
        {
          label: "Summary",
          value: `${input.summary.type} · ${input.summary.id}`,
        },
        {
          label: "Actual Transition Date",
          value: [t.actualDate, t.actualTime].filter(Boolean).join(" "),
        },
        { label: "Finalize by", value: input.finalizeBy },
      ].filter((d) => d.value !== ""),
      ctaLabel: "Open Transition Summary →",
    },
    link: summaryLink(input.youth.id, input.summary.id),
    body: [
      subject,
      ...(input.finalizeBy ? [`Finalize by: ${input.finalizeBy}`] : []),
    ],
  };
}

/** Notifications sent at Ready for Review in this session (prototype log). */
const reviewNotifications: TransitionNotification[] = [];
export function getReviewNotifications(): TransitionNotification[] {
  return [...reviewNotifications];
}

/**
 * The workflow step plus its tasks: Ready for Review creates the reviewer
 * "Review Transition Summary" task (due = Finalize by) and notifies them;
 * Finalized completes the review task and every open contributor task of
 * the summary (AC-06).
 */
export function advanceSummaryWorkflow(
  input: Parameters<typeof advanceTransitionSummary>[0],
  now: Date = new Date(),
): TransitionSummaryResult & {
  reviewTask?: SummaryTask;
  directorTask?: SummaryTask;
} {
  const result = advanceTransitionSummary(input, now);
  if (!result.ok) return result;
  const r = result.record;
  const youth = resolveYouthConstituent(r.youthId);
  // US 20533 (External only) — tasks of the review steps:
  //   Ready for Review: the author's Complete task is done; each
  //     Contributor has an open task (existing contributor tasks).
  //   Set to In Progress / Reviewed: the reviewer's open task is done.
  //   Reviewed: a task for the Finalizing Director (when one is chosen).
  const completeOpen = (kind: SummaryTask["kind"]) =>
    writeSummaryTasks((all) =>
      all.map((t) =>
        t.summaryId === r.id && t.kind === kind && t.status === "Open"
          ? { ...t, status: "Completed" as const, completedAt: now.toISOString() }
          : t,
      ),
    );
  if (r.type === "External") {
    if (input.action === "Ready for Review") {
      completeOpen("Complete Transition Summary");
      syncContributorTasks(r, now);
    }
    if (
      input.action === "Set to In Progress" ||
      input.action === "Reviewed"
    )
      completeOpen("Review Transition Summary");
    const directorId = effectiveTransition(r).finalizingDirectorId;
    if (input.action === "Reviewed" && youth && directorId !== undefined) {
      const director = staffRef(directorId);
      const finalizeBy = summaryDeadlines(r)?.finalizeBy ?? "";
      const subject = `Finalize External Transition Summary – ${youth.name}`;
      const task: SummaryTask = {
        id: `sumtask-${r.id}-finalize-${now.getTime().toString(36)}`,
        kind: "Finalize Transition Summary",
        subject,
        summaryId: r.id,
        youth: { id: youth.id, name: youth.name },
        assignedTo: director,
        dueDate: finalizeBy,
        status: "Open",
        createdAt: now.toISOString(),
        link: summaryLink(youth.id, r.id),
      };
      if (writeSummaryTasks((all) => [...all, task])) {
        const n = buildReviewNotification({
          summary: r,
          youth,
          reviewer: director,
          finalizeBy,
        });
        notify({
          ...n,
          content: { ...n.content, title: subject, subject },
          body: [subject, ...(n.body ?? []).slice(1)],
        });
        return { ...result, directorTask: task };
      }
    }
  }
  if (input.action === "Ready for Review" && youth) {
    const reviewerId = effectiveTransition(r).reviewerId;
    if (reviewerId !== undefined) {
      const reviewer = staffRef(reviewerId);
      const finalizeBy = summaryDeadlines(r)?.finalizeBy ?? "";
      const task: SummaryTask = {
        id: `sumtask-${r.id}-review-${now.getTime().toString(36)}`,
        kind: "Review Transition Summary",
        summaryId: r.id,
        youth: { id: youth.id, name: youth.name },
        assignedTo: reviewer,
        dueDate: finalizeBy,
        status: "Open",
        createdAt: now.toISOString(),
        link: summaryLink(youth.id, r.id),
      };
      const saved = writeSummaryTasks((all) =>
        all.some(
          (t) =>
            t.summaryId === r.id &&
            t.kind === "Review Transition Summary" &&
            t.status === "Open",
        )
          ? [...all]
          : [...all, task],
      );
      if (saved) {
        const n = buildReviewNotification({
          summary: r,
          youth,
          reviewer,
          finalizeBy,
        });
        reviewNotifications.push(n);
        notify(n);
        return { ...result, reviewTask: task };
      }
    }
  }
  if (input.action === "Finalized")
    writeSummaryTasks((all) =>
      all.map((t) =>
        t.summaryId === r.id && t.status === "Open"
          ? {
              ...t,
              status: "Completed" as const,
              completedAt: now.toISOString(),
            }
          : t,
      ),
    );
  return result;
}

/** Open tasks of one summary. */
export function openSummaryTasks(
  summaryId: string,
  tasks: readonly SummaryTask[] = getSummaryTasks(),
): SummaryTask[] {
  return tasks.filter(
    (t) => t.summaryId === summaryId && t.status === "Open",
  );
}

/** Header / monitoring state: the contributor and review due dates of the
 *  open tasks, and whether any open task is overdue (AC-07). */
export function summaryTaskState(
  summaryId: string,
  tasks: readonly SummaryTask[] = getSummaryTasks(),
  today: string = todayMdy(),
): {
  contributorDue: string | null;
  reviewDue: string | null;
  overdue: boolean;
} {
  const open = openSummaryTasks(summaryId, tasks);
  const due = (kind: SummaryTask["kind"]) =>
    open
      .filter((t) => t.kind === kind && t.dueDate)
      .map((t) => t.dueDate)
      .sort((a, b) => mdyKey(a).localeCompare(mdyKey(b)))[0] ?? null;
  return {
    contributorDue: due("Contribute to Transition Summary"),
    reviewDue: due("Review Transition Summary"),
    overdue: open.some((t) => isSummaryTaskOverdue(t, today)),
  };
}

// Re-Admittance Request (US 20445) — previous-stay prefill and Submit.
//
// Submit is all-or-nothing across three writes:
//   1. the request record (data/readmissionRequestStore)
//   2. Yes only: one "Review readmission request: <youth>" task per selected
//      staff member in the existing Community Care task list (My Tasks),
//      linking to the request
//   3. Yes only: the "Readmission Requested" role (constituentRoleOverrideStore;
//      the Community Care Member role and profile status are untouched)
// If any task or the role fails, every task already created is removed and
// the request is restored, so nothing is saved. No email or other
// notification is sent. Not Recommended does 1 only.

import {
  closeReadmissionRecord,
  decideReadmissionRecord,
  hasDecision,
  restoreReadmissionRequest,
  getRequest,
  readmissionNextSeq,
  submitReadmissionRecord,
  validateDecision,
  type DecisionFieldErrors,
  type DecisionInput,
  type PreviousStay,
  type ReadmissionDecision,
  type ReadmissionInput,
  type ReadmissionRequest,
  type ReadmissionResult,
} from "../data/readmissionRequestStore"
import {
  applyRoleOverride,
  restoreRoleOverride,
  roleOverrideFor,
} from "../data/constituentRoleOverrideStore"
import {
  closeReadmitAttempt,
  getAttemptForLead,
  restoreReadmitAttempt,
  startReadmitAttempt,
  type ReadmissionAttempt,
} from "../data/readmissionAttemptStore"
import {
  changeAdmissionsCategory,
  type AdmissionsCategoryWriteResult,
  type ChangeAdmissionsCategoryInput,
} from "../data/admissionsCategoryStore"
import { ALL_LEADS, type Lead } from "../data/mockLeadsData"
import {
  setCommunityCareTasks,
  type PlTask,
} from "../data/communityCareTaskStore"
import { CONSTITUENTS } from "../data/mockConstituents"
import { CURRENT_USER_NAME, getProgramById } from "../data/mockProgramsData"
import { mdyToIso, toLocalIso } from "./dateFormat"
import { getYouthProgramEnrollments } from "../data/mockYouthProgramData"
import {
  getTransitionSummarySnapshot,
  transitionSummariesForYouth,
} from "../data/transitionSummaryStore"

export const READMISSION_REQUESTED_ROLE = "Readmission Requested"

/** Deep link that opens one request (read-only unless it's the user's own
 *  Draft) on Community Care → Readmissions. */
export const readmissionRequestLink = (id: string) =>
  `/community-care/readmissions?request=${encodeURIComponent(id)}`

export const youthName = (youthId: string) =>
  CONSTITUENTS.find((c) => String(c.id) === youthId)?.name ?? ""

// ─── Previous stays ─────────────────────────────────────────────────────────

/**
 * Every stay on record for the youth, as editable rows: each Program
 * Enrollment (program, and the Transition Date when the move-out was
 * recorded) plus every Program History row of the youth's External
 * Transition Summaries (program, start → Move-In, end → Transition). An
 * enrollment whose program matches a summary row takes that row's dates.
 * Enrollments hold no move-in date, so it stays empty unless a summary
 * supplies it.
 */
export function previousStaysForYouth(youthId: string): PreviousStay[] {
  const history = transitionSummariesForYouth(
    getTransitionSummarySnapshot(),
    youthId,
    "External",
  ).flatMap((r) =>
    r.type === "External" ? r.content.programHistory : [],
  )
  const used = new Set<number>()
  const stays: PreviousStay[] = getYouthProgramEnrollments()
    .filter((e) => String(e.constituentId) === youthId)
    .map((e) => {
      const program =
        getProgramById(e.programId)?.name ?? `Program ${e.programId}`
      const i = history.findIndex(
        (h, idx) =>
          !used.has(idx) &&
          h.program.trim().toLowerCase() === program.toLowerCase(),
      )
      if (i >= 0) used.add(i)
      return {
        program,
        moveInDate: i >= 0 ? history[i].startDate : "",
        transitionDate:
          e.moveOutDateTime?.slice(0, 10) ??
          (i >= 0 ? history[i].endDate : ""),
      }
    })
  history.forEach((h, idx) => {
    if (!used.has(idx))
      stays.push({
        program: h.program,
        moveInDate: h.startDate,
        transitionDate: h.endDate,
      })
  })
  return stays
}

// ─── Submit ─────────────────────────────────────────────────────────────────

const SUBMIT_FAILED =
  "The request could not be submitted, so nothing was saved. Your entries are kept — please try again."

export type ReadmissionSubmitResult =
  | { ok: true; request: ReadmissionRequest; tasks: PlTask[] }
  | Extract<ReadmissionResult, { ok: false }>

export interface ReadmissionSubmitDeps {
  /** Adds the role; false when it could not be saved. */
  addRole?: (constituentId: number) => boolean
  /** Adds the task to the Community Care task list. */
  addTask?: (build: (existing: readonly PlTask[]) => PlTask) => PlTask
  /** Removes a task added by addTask (rollback). */
  removeTask?: (id: number) => void
}

const defaultAddRole = (constituentId: number) =>
  applyRoleOverride({ constituentId, add: [READMISSION_REQUESTED_ROLE] })

const defaultAddTask: NonNullable<ReadmissionSubmitDeps["addTask"]> = (
  build,
) => {
  let created: PlTask | null = null
  setCommunityCareTasks((prev) => {
    created = build(prev)
    return [...prev, created]
  })
  if (!created) throw new Error("The task could not be created.")
  return created
}

const defaultRemoveTask = (id: number) =>
  setCommunityCareTasks((prev) => prev.filter((t) => t.id !== id))

/** "MM/DD/YYYY hh:mm AM/PM" — the task history timestamp format. */
export function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  const h = d.getHours() % 12 || 12
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${p(h)}:${p(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`
}

/** The "Review readmission request" task for a Recommended request, for one
 *  notified staff member (default: the first one chosen). */
export function buildReadmissionTask(
  request: ReadmissionRequest,
  existing: readonly PlTask[],
  now: Date,
  assignee: string = request.notifyStaffNames[0] ?? "",
): PlTask {
  const name = youthName(request.youthId) || `Constituent ${request.youthId}`
  const today = stamp(now).slice(0, 10)
  return {
    id: existing.reduce((max, t) => Math.max(max, t.id), 0) + 1,
    subject: `Review readmission request: ${name}`,
    description: `Former Resident Re-Admittance Request (YC-FORM-100.50) submitted by ${request.submittedBy} on ${request.submittedOn}.`,
    dueDate: "",
    assignedTo: assignee,
    relatedTo: name,
    createDate: today,
    modifiedDate: today,
    status: "Open",
    createdBy: request.submittedBy,
    isSystem: true,
    link: readmissionRequestLink(request.id),
    history: [
      {
        id: 1,
        type: "log",
        timestamp: stamp(now),
        author: request.submittedBy,
        field: "Status",
        oldValue: "",
        newValue: "Open",
      },
    ],
  }
}

/**
 * Validates and submits. Yes → Recommended + one task per notified staff
 * member + role; No → Not Recommended only. All-or-nothing (see the file
 * header).
 */
export function submitReadmissionRequest(
  input: ReadmissionInput,
  id?: string,
  now: Date = new Date(),
  deps: ReadmissionSubmitDeps = {},
): ReadmissionSubmitResult {
  const addRole = deps.addRole ?? defaultAddRole
  const addTask = deps.addTask ?? defaultAddTask
  const removeTask = deps.removeTask ?? defaultRemoveTask

  const previous = id ? getRequest(id) : undefined
  const previousSeq = readmissionNextSeq()
  const saved = submitReadmissionRecord(input, id, now)
  if (!saved.ok) return saved
  const request = saved.request
  if (request.status !== "Recommended") return { ...saved, tasks: [] }

  const tasks: PlTask[] = []
  const rollback = () => {
    for (const t of tasks) {
      try {
        removeTask(t.id)
      } catch {
        // keep undoing the rest
      }
    }
    restoreReadmissionRequest(request.id, previous, previousSeq)
    return { ok: false as const, fieldErrors: { _form: SUBMIT_FAILED } }
  }

  for (const assignee of request.notifyStaffNames) {
    try {
      tasks.push(
        addTask((existing) =>
          buildReadmissionTask(request, existing, now, assignee),
        ),
      )
    } catch {
      return rollback()
    }
  }
  const constituentId = Number(request.youthId)
  let roleSaved = false
  try {
    roleSaved = Number.isInteger(constituentId) && addRole(constituentId)
  } catch {
    roleSaved = false
  }
  if (!roleSaved) return rollback()
  return { ok: true, request, tasks }
}

// ─── Decision (US 20446) ────────────────────────────────────────────────────
//
// The Director of Admissions approves or denies a Recommended request (or
// changes a saved decision, with a comment). All-or-nothing across:
//   1. the request record (status, decided by / on, reason, history)
//   2. the youth's roles (constituentRoleOverrideStore)
//   3. Approved: the Attempt 2 record on the youth's EXISTING Admissions
//      profile (readmissionAttemptStore) — no new lead, no Contact Log
//   4. a "Readmission approved / denied: <youth>" task to the submitting
//      Clinical Director in the Community Care task list
// If any write fails, the earlier ones are undone and nothing is saved.

export const READMIT_ROLE = "Readmit"
export const COMMUNITY_CARE_MEMBER_ROLE = "Community Care Member"

export const NO_ADMISSIONS_PROFILE =
  "No Admissions profile is linked to this youth, so the readmission can't be reopened."

const DECISION_FAILED =
  "The decision could not be saved, so nothing was changed. Please try again."

const admissionsProfileLink = (leadId: string) =>
  `/?leadId=${encodeURIComponent(leadId)}`

/**
 * The youth's existing Admissions profile: the lead linked to the Constituent
 * by youthConstituentId (never by name). The most recently created one when
 * there are several; null when none is linked.
 */
export function admissionsProfileForYouth(
  youthId: string,
  leads: readonly Lead[] = ALL_LEADS,
): Lead | null {
  const id = Number(youthId)
  if (!Number.isInteger(id)) return null
  return (
    leads
      .filter((l) => l.youthConstituentId === id)
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate))[0] ?? null
  )
}

/** The "Readmission approved / denied: <youth>" task for the Clinical
 *  Director who submitted the request. */
export function buildDecisionTask(
  request: ReadmissionRequest,
  decision: ReadmissionDecision,
  existing: readonly PlTask[],
  now: Date,
  profileLeadId?: string,
): PlTask {
  const name = youthName(request.youthId) || `Constituent ${request.youthId}`
  const by = request.decidedBy ?? CURRENT_USER_NAME
  const base = buildReadmissionTask(request, existing, now)
  return {
    ...base,
    subject: `Readmission ${decision === "Approved" ? "approved" : "denied"}: ${name}`,
    description:
      decision === "Approved"
        ? `Readmission request ${request.id} was approved by ${by} on ${request.decidedOn}. The Admissions profile has reopened as Attempt 2.`
        : `Readmission request ${request.id} was denied by ${by} on ${request.decidedOn}. Reason: ${request.decisionReason}`,
    assignedTo: request.submittedBy ?? request.createdBy,
    createdBy: by,
    link:
      decision === "Approved" && profileLeadId
        ? admissionsProfileLink(profileLeadId)
        : readmissionRequestLink(request.id),
    history: base.history.map((h) => ({ ...h, author: by })),
  }
}

export type ReadmissionDecisionResult =
  | {
      ok: true
      request: ReadmissionRequest
      task: PlTask | null
      attempt: ReadmissionAttempt | null
    }
  | { ok: false; fieldErrors: DecisionFieldErrors; noProfile?: boolean }

export interface ReadmissionDecisionDeps
  extends Pick<ReadmissionSubmitDeps, "addTask" | "removeTask"> {
  leads?: readonly Lead[]
  by?: string
}

/**
 * Saves a decision. Effects by change:
 *   → Approved (from Recommended or Denied): "Readmission Requested" ends,
 *     "Readmit" is added, the linked profile reopens as Attempt 2, task
 *     "Readmission approved". Blocked (nothing saved) without a linked
 *     profile.
 *   → Denied (from Recommended): "Readmission Requested" ends (Community Care
 *     Member stays), task "Readmission denied".
 *   → Denied (from Approved): "Readmit" ends, the Attempt 2 reopen is
 *     undone, task "Readmission denied".
 *   Same decision again (reason / comment only): the record and history.
 */
export function decideReadmissionRequest(
  id: string,
  input: DecisionInput,
  now: Date = new Date(),
  deps: ReadmissionDecisionDeps = {},
): ReadmissionDecisionResult {
  const addTask = deps.addTask ?? defaultAddTask
  const removeTask = deps.removeTask ?? defaultRemoveTask
  const by = deps.by ?? CURRENT_USER_NAME

  const previous = getRequest(id)
  if (!previous)
    return {
      ok: false,
      fieldErrors: { _form: "This request no longer exists." },
    }
  const errors = validateDecision(input, hasDecision(previous))
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }

  const decision = input.decision as ReadmissionDecision
  const newOutcome = previous.status !== decision
  const profile = admissionsProfileForYouth(previous.youthId, deps.leads)
  if (decision === "Approved" && newOutcome && !profile)
    return {
      ok: false,
      noProfile: true,
      fieldErrors: { _form: NO_ADMISSIONS_PROFILE },
    }

  const constituentId = Number(previous.youthId)
  const previousRoles = roleOverrideFor(constituentId)
  const previousSeq = readmissionNextSeq()
  const previousAttempt = profile ? getAttemptForLead(profile.id) : undefined

  const saved = decideReadmissionRecord(id, input, by, now)
  if (!saved.ok) return saved
  const request = saved.request
  if (!newOutcome) return { ok: true, request, task: null, attempt: null }

  let task: PlTask | null = null
  let rolesTouched = false
  let attemptTouched = false
  const rollback = (): ReadmissionDecisionResult => {
    if (task) removeTask(task.id)
    if (attemptTouched && profile)
      restoreReadmitAttempt(profile.id, previousAttempt)
    if (rolesTouched) restoreRoleOverride(constituentId, previousRoles)
    restoreReadmissionRequest(request.id, previous, previousSeq)
    return { ok: false, fieldErrors: { _form: DECISION_FAILED } }
  }

  try {
    rolesTouched = true
    const rolesSaved =
      Number.isInteger(constituentId) &&
      applyRoleOverride(
        decision === "Approved"
          ? {
              constituentId,
              end: [READMISSION_REQUESTED_ROLE],
              add: [READMIT_ROLE],
              at: now,
            }
          : {
              constituentId,
              end: [
                previous.status === "Approved"
                  ? READMIT_ROLE
                  : READMISSION_REQUESTED_ROLE,
              ],
              at: now,
            },
      )
    if (!rolesSaved) return rollback()

    let attempt: ReadmissionAttempt | null = null
    if (decision === "Approved" && profile) {
      attemptTouched = true
      attempt = startReadmitAttempt({
        leadId: profile.id,
        youthId: previous.youthId,
        requestId: request.id,
        by,
        now,
      })
      if (!attempt) return rollback()
    } else if (
      previous.status === "Approved" &&
      profile &&
      previousAttempt?.requestId === request.id
    ) {
      attemptTouched = true
      if (!restoreReadmitAttempt(profile.id, undefined)) return rollback()
    }

    task = addTask((existing) =>
      buildDecisionTask(request, decision, existing, now, profile?.id),
    )
    return { ok: true, request, task, attempt }
  } catch {
    return rollback()
  }
}

// ─── Closing a readmit (US 20446, FR12) ─────────────────────────────────────

const CLOSE_FAILED =
  "The readmit could not be closed, so the category was not changed. Please try again."

/**
 * Category change on an Admissions profile. When a profile with an ACTIVE
 * readmit is set to Closed, in the same all-or-nothing change: "Readmit"
 * ends, "Community Care Member" is restored, the attempt closes (flag
 * "Readmit closed") and the request becomes Closed. The category change is
 * written last; if it (or anything before it) fails, everything is undone.
 * Any other change goes straight to changeAdmissionsCategory.
 */
export function changeCategoryWithReadmit(
  input: ChangeAdmissionsCategoryInput,
): AdmissionsCategoryWriteResult {
  const attempt =
    input.newCategory === "Closed"
      ? getAttemptForLead(input.admissionId)
      : undefined
  if (!attempt || attempt.state !== "active")
    return changeAdmissionsCategory(input)

  const now = input.now ?? new Date()
  const constituentId = Number(attempt.youthId)
  const previousRoles = roleOverrideFor(constituentId)
  const previousRequest = getRequest(attempt.requestId)
  const previousSeq = readmissionNextSeq()
  let rolesTouched = false
  let attemptTouched = false
  let requestTouched = false
  const undo = () => {
    if (requestTouched)
      restoreReadmissionRequest(
        attempt.requestId,
        previousRequest,
        previousSeq,
      )
    if (attemptTouched) restoreReadmitAttempt(attempt.leadId, attempt)
    if (rolesTouched) restoreRoleOverride(constituentId, previousRoles)
  }
  const failed = (): AdmissionsCategoryWriteResult => {
    undo()
    return { ok: false, reason: "storage", error: CLOSE_FAILED }
  }

  try {
    rolesTouched = true
    if (
      !Number.isInteger(constituentId) ||
      !applyRoleOverride({
        constituentId,
        end: [READMIT_ROLE],
        add: [COMMUNITY_CARE_MEMBER_ROLE],
        at: now,
      })
    )
      return failed()
    attemptTouched = true
    if (!closeReadmitAttempt(attempt.leadId, now)) return failed()
    if (previousRequest?.status === "Approved") {
      requestTouched = true
      if (!closeReadmissionRecord(attempt.requestId, now).ok) return failed()
    }
    const result = changeAdmissionsCategory({ ...input, now })
    if (!result.ok) undo()
    return result
  } catch {
    return failed()
  }
}

export type AttemptView = "1" | "2" | "all"

// ─── Attempt 1 / Attempt 2 split (US 20446, Connections) ────────────────────

/** Which attempt a Connection belongs to: started on/after the approval
 *  date → Attempt 2, otherwise Attempt 1. An unreadable start date stays
 *  with Attempt 1. */
export function connectionAttempt(
  startDate: string,
  attempt: ReadmissionAttempt,
): "1" | "2" {
  const iso = mdyToIso(startDate.trim()).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "1"
  return iso >= toLocalIso(new Date(attempt.startedAt)) ? "2" : "1"
}

export function inAttemptView(
  view: AttemptView,
  startDate: string,
  attempt: ReadmissionAttempt | undefined,
): boolean {
  if (!attempt || view === "all") return true
  return connectionAttempt(startDate, attempt) === view
}

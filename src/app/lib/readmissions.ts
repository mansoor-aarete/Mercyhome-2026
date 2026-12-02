// Re-Admittance Request (US 20445) — previous-stay prefill and Submit.
//
// Submit is all-or-nothing across three writes:
//   1. the request record (data/readmissionRequestStore)
//   2. Yes only: a "Review readmission request: <youth>" task for the chosen
//      staff member in the existing Community Care task list (My Tasks),
//      linking to the request
//   3. Yes only: the "Readmission Requested" role (constituentRoleOverrideStore;
//      the Community Care Member role and profile status are untouched)
// If 2 or 3 fails, the earlier writes are undone and nothing is saved.
// No email or other notification is sent. Not Recommended does 1 only.

import {
  restoreReadmissionRequest,
  getRequest,
  readmissionNextSeq,
  submitReadmissionRecord,
  type PreviousStay,
  type ReadmissionInput,
  type ReadmissionRequest,
  type ReadmissionResult,
} from "../data/readmissionRequestStore"
import { applyRoleOverride } from "../data/constituentRoleOverrideStore"
import {
  setCommunityCareTasks,
  type PlTask,
} from "../data/communityCareTaskStore"
import { CONSTITUENTS } from "../data/mockConstituents"
import { getProgramById } from "../data/mockProgramsData"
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
  | { ok: true; request: ReadmissionRequest; task: PlTask | null }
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
function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  const h = d.getHours() % 12 || 12
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${p(h)}:${p(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`
}

/** The "Review readmission request" task for a Submitted request. */
export function buildReadmissionTask(
  request: ReadmissionRequest,
  existing: readonly PlTask[],
  now: Date,
): PlTask {
  const name = youthName(request.youthId) || `Constituent ${request.youthId}`
  const today = stamp(now).slice(0, 10)
  return {
    id: existing.reduce((max, t) => Math.max(max, t.id), 0) + 1,
    subject: `Review readmission request: ${name}`,
    description: `Former Resident Re-Admittance Request (YC-FORM-100.50) submitted by ${request.submittedBy} on ${request.submittedOn}.`,
    dueDate: "",
    assignedTo: request.notifyStaffName,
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
 * Validates and submits. Yes → Submitted + task + role; No → Not
 * Recommended only. All-or-nothing (see the file header).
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
  if (request.status !== "Submitted") return { ...saved, task: null }

  const rollback = (task: PlTask | null) => {
    if (task) removeTask(task.id)
    restoreReadmissionRequest(request.id, previous, previousSeq)
    return { ok: false as const, fieldErrors: { _form: SUBMIT_FAILED } }
  }

  let task: PlTask
  try {
    task = addTask((existing) => buildReadmissionTask(request, existing, now))
  } catch {
    return rollback(null)
  }
  const constituentId = Number(request.youthId)
  let roleSaved = false
  try {
    roleSaved = Number.isInteger(constituentId) && addRole(constituentId)
  } catch {
    roleSaved = false
  }
  if (!roleSaved) return rollback(task)
  return { ok: true, request, task }
}

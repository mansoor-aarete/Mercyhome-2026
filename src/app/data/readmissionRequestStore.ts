// Former Resident Re-Admittance Requests (US 20445, YC-FORM-100.50).
//
// One record per request, owned by the youth's Constituent ID. Drafts are
// visible only to their author. Submit sets the status (Recommended when
// recommended, Not Recommended otherwise) and the system fields. US 20446:
// the Director of Admissions' decision (Approved / Denied, with
// decidedBy / decidedOn / decisionReason and an append-only
// decisionHistory) and Closed when a readmit's category is set to Closed.
//
// Persistence: same convention as the other stores (complianceTaskStore,
// roiTrackingStore) — one versioned localStorage key, all-or-nothing writes,
// useSyncExternalStore. Data that cannot be read is reported, left in
// storage as found and never overwritten. Until the first save the seed
// below is shown. PROTOTYPE PERSISTENCE ONLY.
//
// BA feedback 12/07: "Submitted" is now "Recommended"; the connection level
// is a multi-choice with snapshots of the youth's relationships and
// connections; several staff can be notified. Records saved before that are
// normalized on load (see normalizeLegacy) — same key and version, nothing
// is dropped.
//
// The Submit side effects (role + task) live in lib/readmissions.ts.

import { useSyncExternalStore } from "react"
import { CURRENT_USER_NAME } from "./mockProgramsData"
import { isValidMdy } from "./transitionSummaryStore"

export const READMISSION_STORAGE_KEY = "mh.readmissionRequests.v1"
const SCHEMA_VERSION = 1 as const

export const READMISSION_STATUSES = [
  "Draft",
  "Recommended",
  "Not Recommended",
  "Approved",
  "Denied",
  "Closed",
] as const
export type ReadmissionStatus = (typeof READMISSION_STATUSES)[number]

/** "Connection Level in Community Care" (YC-FORM-100.50): working with CC
 *  staff, attending drop-ins/events, or none (exclusive). */
export type ConnectionLevel = "staff" | "events" | "none"
export const CONNECTION_LEVELS: readonly ConnectionLevel[] = [
  "staff",
  "events",
  "none",
]

/** Snapshot of one active relationship (profile → Relationships). */
export interface RelationshipSnapshot {
  name: string
  relationship: string
  /** MM/DD/YYYY. */
  startDate: string
}

/** Snapshot of one recent connection (profile → Connections). */
export interface ConnectionSnapshot {
  type: string
  subject: string
  /** MM/DD/YYYY. */
  date: string
  status: string
}

export interface PreviousStay {
  program: string
  /** MM/DD/YYYY or "". */
  moveInDate: string
  /** MM/DD/YYYY or "". */
  transitionDate: string
}

export type Recommended = "Yes" | "No" | ""

/** The form's editable fields. */
export interface ReadmissionInput {
  /** Constituent ID. */
  youthId: string
  previousStays: PreviousStay[]
  recommended: Recommended
  notRecommendedReason: string
  connectionLevels: ConnectionLevel[]
  /** Active relationships at the time of the request ("staff"). */
  relationships: RelationshipSnapshot[]
  /** Connections in the last 180 days at the time of the request ("events"). */
  connections: ConnectionSnapshot[]
  engagementComment: string
  summary: string
  goals: string
  /** STAFF_DIRECTORY ids, in the order chosen. */
  notifyStaffIds: string[]
  /** The staff members' names, same order as notifyStaffIds. */
  notifyStaffNames: string[]
}

export interface ReadmissionRequest extends ReadmissionInput {
  id: string
  status: ReadmissionStatus
  createdBy: string
  /** ISO timestamps. */
  createdAt: string
  updatedAt: string
  /** System-set on submit. */
  submittedBy: string
  /** MM/DD/YYYY, system-set on submit. */
  submittedOn: string
  // Decision fields — set by decideReadmissionRecord (US 20446).
  decidedBy?: string
  /** MM/DD/YYYY. */
  decidedOn?: string
  decisionReason?: string
  /** Every decision saved, oldest first (who / when / why). */
  decisionHistory?: DecisionHistoryEntry[]
}

export type ReadmissionFieldErrors = Partial<
  Record<keyof ReadmissionInput | "_form", string>
>

// ─── Decision (US 20446) ───────────────────────────────────────────────────

export type ReadmissionDecision = "Approved" | "Denied"

export interface DecisionHistoryEntry {
  decision: ReadmissionDecision
  reason: string
  /** Required when a saved decision is changed. */
  comment?: string
  by: string
  /** ISO timestamp. */
  at: string
}

export interface DecisionInput {
  decision: ReadmissionDecision | ""
  reason: string
  /** "Comment on change" — required when a decision is already saved. */
  comment: string
}

export type DecisionFieldErrors = Partial<
  Record<keyof DecisionInput | "_form", string>
>

export const emptyReadmissionInput = (youthId = ""): ReadmissionInput => ({
  youthId,
  previousStays: [],
  recommended: "",
  notRecommendedReason: "",
  connectionLevels: [],
  relationships: [],
  connections: [],
  engagementComment: "",
  summary: "",
  goals: "",
  notifyStaffIds: [],
  notifyStaffNames: [],
})

// ─── Seed (sample requests on existing Community Care Members) ─────────────

const SEED: ReadmissionRequest[] = [
  {
    // US 20446: Constituent 1 has a linked Admissions profile
    // (L-DEMO-20093), so this request can be approved and reopened.
    id: "RR-000004",
    youthId: "1", // Emily Johnson
    status: "Recommended",
    previousStays: [
      { program: "Residential Program", moveInDate: "08/12/2022", transitionDate: "06/15/2024" },
    ],
    recommended: "Yes",
    notRecommendedReason: "",
    connectionLevels: ["staff", "events"],
    relationships: [
      { name: "Rachel Nguyen", relationship: "Community Care Care Manager", startDate: "07/01/2024" },
    ],
    connections: [
      { type: "Community Care Contact", subject: "Monthly check-in with her Care Manager", date: "11/10/2026", status: "Completed" },
    ],
    engagementComment:
      "Engaged with her Care Manager since transitioning in 2024; monthly check-ins.",
    summary:
      "Emily and her mother are asking for readmission after a placement disruption. Previous staff describe steady progress in school; no new medical concerns.",
    goals: "Return to a stable placement and finish the school year.",
    notifyStaffIds: ["staff-dana-whitfield"],
    notifyStaffNames: ["Dana Whitfield"],
    createdBy: "Maria Rodriguez",
    createdAt: "2026-11-24T15:00:00.000Z",
    updatedAt: "2026-11-25T16:00:00.000Z",
    submittedBy: "Maria Rodriguez",
    submittedOn: "11/25/2026",
  },
  {
    id: "RR-000003",
    youthId: "9405", // Devin Carter
    status: "Recommended",
    previousStays: [
      { program: "Self-Awareness", moveInDate: "02/14/2022", transitionDate: "05/30/2025" },
    ],
    recommended: "Yes",
    notRecommendedReason: "",
    connectionLevels: ["staff", "events"],
    relationships: [
      { name: "Dr. Samuel Brooks", relationship: "Community Care Therapist", startDate: "06/02/2025" },
      { name: "Jordan Ellis", relationship: "Community Care Vocational Coach", startDate: "09/15/2025" },
    ],
    connections: [
      { type: "Therapy Session", subject: "Weekly session with his therapist", date: "11/12/2026", status: "Completed" },
      { type: "Collaborative Event", subject: "Community Care drop-in night", date: "10/08/2026", status: "Completed" },
    ],
    engagementComment:
      "Engaged with Community Care for 18 months; weekly sessions with his therapist.",
    summary:
      "Devin and his guardian are asking for readmission after a housing placement ended. Previous staff describe strong engagement in school and group work. No new medical concerns.",
    goals: "Stabilize housing, finish senior year and resume vocational training.",
    notifyStaffIds: ["staff-dana-whitfield"],
    notifyStaffNames: ["Dana Whitfield"],
    createdBy: "Maria Rodriguez",
    createdAt: "2026-11-18T15:10:00.000Z",
    updatedAt: "2026-11-20T16:45:00.000Z",
    submittedBy: "Maria Rodriguez",
    submittedOn: "11/20/2026",
  },
  {
    id: "RR-000002",
    youthId: "9408", // Imani Scott
    status: "Not Recommended",
    previousStays: [
      { program: "Family Support Services", moveInDate: "09/01/2021", transitionDate: "08/15/2024" },
    ],
    recommended: "No",
    notRecommendedReason:
      "No contact with Community Care in over a year; a community-based program is a better fit.",
    connectionLevels: ["none"],
    relationships: [],
    connections: [],
    engagementComment: "",
    summary: "Imani reached out asking about returning after a family move.",
    goals: "Find a stable living arrangement close to her school.",
    notifyStaffIds: [],
    notifyStaffNames: [],
    createdBy: "Maria Rodriguez",
    createdAt: "2026-11-02T14:00:00.000Z",
    updatedAt: "2026-11-04T17:20:00.000Z",
    submittedBy: "Maria Rodriguez",
    submittedOn: "11/04/2026",
  },
  {
    id: "RR-000001",
    youthId: "9402", // Aaliyah Turner
    status: "Draft",
    previousStays: [
      { program: "Self-Awareness", moveInDate: "03/10/2020", transitionDate: "06/12/2024" },
    ],
    recommended: "",
    notRecommendedReason: "",
    connectionLevels: [],
    relationships: [],
    connections: [],
    engagementComment: "",
    summary: "Aaliyah's guardian called asking about readmission.",
    goals: "",
    notifyStaffIds: [],
    notifyStaffNames: [],
    createdBy: CURRENT_USER_NAME,
    createdAt: "2026-11-28T15:00:00.000Z",
    updatedAt: "2026-11-28T15:30:00.000Z",
    submittedBy: "",
    submittedOn: "",
  },
]

interface Persisted {
  version: typeof SCHEMA_VERSION
  nextSeq: number
  requests: ReadmissionRequest[]
}

const SEEDED: Persisted = {
  version: SCHEMA_VERSION,
  nextSeq: 5,
  requests: SEED,
}
const ID_PREFIX = "RR-"
const seqId = (n: number) => `${ID_PREFIX}${String(n).padStart(6, "0")}`

// ─── Validation of saved data ──────────────────────────────────────────────

const isStr = (v: unknown): v is string => typeof v === "string"
const isOptStr = (v: unknown) => v === undefined || isStr(v)

function isDecisionEntry(v: unknown): v is DecisionHistoryEntry {
  const d = v as Partial<DecisionHistoryEntry> | null
  return (
    !!d &&
    typeof d === "object" &&
    (d.decision === "Approved" || d.decision === "Denied") &&
    isStr(d.reason) &&
    isOptStr(d.comment) &&
    isStr(d.by) &&
    isStr(d.at)
  )
}

function isStay(v: unknown): v is PreviousStay {
  const s = v as Partial<PreviousStay> | null
  return (
    !!s &&
    typeof s === "object" &&
    isStr(s.program) &&
    isStr(s.moveInDate) &&
    isStr(s.transitionDate)
  )
}

function isRelationshipSnapshot(v: unknown): v is RelationshipSnapshot {
  const s = v as Partial<RelationshipSnapshot> | null
  return (
    !!s &&
    typeof s === "object" &&
    isStr(s.name) &&
    isStr(s.relationship) &&
    isStr(s.startDate)
  )
}

function isConnectionSnapshot(v: unknown): v is ConnectionSnapshot {
  const s = v as Partial<ConnectionSnapshot> | null
  return (
    !!s &&
    typeof s === "object" &&
    isStr(s.type) &&
    isStr(s.subject) &&
    isStr(s.date) &&
    isStr(s.status)
  )
}

const isStrArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every(isStr)

function isRequest(v: unknown): v is ReadmissionRequest {
  const r = v as Partial<ReadmissionRequest> | null
  return (
    !!r &&
    typeof r === "object" &&
    isStr(r.id) &&
    /^RR-\d{6,}$/.test(r.id) &&
    isStr(r.youthId) &&
    READMISSION_STATUSES.includes(r.status as ReadmissionStatus) &&
    Array.isArray(r.previousStays) &&
    r.previousStays.every(isStay) &&
    (r.recommended === "Yes" || r.recommended === "No" || r.recommended === "") &&
    isStr(r.notRecommendedReason) &&
    Array.isArray(r.connectionLevels) &&
    r.connectionLevels.every((l) => CONNECTION_LEVELS.includes(l)) &&
    Array.isArray(r.relationships) &&
    r.relationships.every(isRelationshipSnapshot) &&
    Array.isArray(r.connections) &&
    r.connections.every(isConnectionSnapshot) &&
    isStr(r.engagementComment) &&
    isStr(r.summary) &&
    isStr(r.goals) &&
    isStrArray(r.notifyStaffIds) &&
    isStrArray(r.notifyStaffNames) &&
    r.notifyStaffIds.length === r.notifyStaffNames.length &&
    isStr(r.createdBy) &&
    isStr(r.createdAt) &&
    isStr(r.updatedAt) &&
    isStr(r.submittedBy) &&
    isStr(r.submittedOn) &&
    isOptStr(r.decidedBy) &&
    isOptStr(r.decidedOn) &&
    isOptStr(r.decisionReason) &&
    (r.decisionHistory === undefined ||
      (Array.isArray(r.decisionHistory) &&
        r.decisionHistory.every(isDecisionEntry)))
  )
}

/**
 * A record saved before the 12/07 changes, in the current shape:
 *   status "Submitted"            → "Recommended"
 *   noConnectionReachedOut: true  → connectionLevels ["none"] (false → [])
 *   notifyStaffId / Name          → notifyStaffIds / Names (one entry, or none)
 *   missing snapshots             → []
 * Anything already in the current shape is returned unchanged. A value that
 * is not an object is returned as is, so isRequest reports it unreadable.
 */
export function normalizeLegacy(v: unknown): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v
  const {
    noConnectionReachedOut,
    notifyStaffId,
    notifyStaffName,
    ...rest
  } = v as Record<string, unknown>
  const out: Record<string, unknown> = { ...rest }
  if (out.status === "Submitted") out.status = "Recommended"
  if (out.connectionLevels === undefined)
    out.connectionLevels = noConnectionReachedOut === true ? ["none"] : []
  if (out.relationships === undefined) out.relationships = []
  if (out.connections === undefined) out.connections = []
  if (out.notifyStaffIds === undefined)
    out.notifyStaffIds = isStr(notifyStaffId) && notifyStaffId ? [notifyStaffId] : []
  if (out.notifyStaffNames === undefined)
    out.notifyStaffNames =
      isStr(notifyStaffId) && notifyStaffId
        ? [isStr(notifyStaffName) ? notifyStaffName : ""]
        : []
  return out
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(READMISSION_STORAGE_KEY)
  } catch {
    return { data: SEEDED, health: "ok" }
  }
  if (raw === null) return { data: SEEDED, health: "ok" }
  try {
    const parsed = JSON.parse(raw) as Partial<Persisted> | null
    // Older records are normalized in memory only; storage is rewritten in
    // the current shape on the next successful save.
    const p: Partial<Persisted> | null =
      parsed && Array.isArray(parsed.requests)
        ? {
            ...parsed,
            requests: parsed.requests.map(
              normalizeLegacy,
            ) as ReadmissionRequest[],
          }
        : parsed
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.requests) &&
      p.requests.every(isRequest) &&
      new Set(p.requests.map((r) => r.id)).size === p.requests.length &&
      p.requests.every(
        (r) => Number(r.id.slice(ID_PREFIX.length)) < p.nextSeq!,
      )
    )
      return { data: p as Persisted, health: "ok" }
  } catch {
    // fall through
  }
  return { data: SEEDED, health: "unreadable" }
}

const initial = load()
let state = initial.data
let health: Health = initial.health
const listeners = new Set<() => void>()

export type ReadmissionRead =
  | { status: "ok"; requests: readonly ReadmissionRequest[] }
  | { status: "error"; message: string }

const UNREADABLE =
  "Saved readmission request data can't be read, so requests aren't shown or changed. The saved data has been left as it is."

function toRead(): ReadmissionRead {
  return health === "ok"
    ? { status: "ok", requests: state.requests }
    : { status: "error", message: UNREADABLE }
}
let snapshot = toRead()

function publish() {
  snapshot = toRead()
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Picks up saves from another tab (or a reload) before reading/writing. */
export function refreshReadmissionsFromStorage(): void {
  const fresh = load()
  if (
    fresh.health !== health ||
    JSON.stringify(fresh.data) !== JSON.stringify(state)
  ) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === READMISSION_STORAGE_KEY || e.key === null)
      refreshReadmissionsFromStorage()
  })

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(READMISSION_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export function useReadmissionRequests(): ReadmissionRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

export function getReadmissionRequests(): ReadmissionRead {
  refreshReadmissionsFromStorage()
  return snapshot
}

/** Drafts are visible only to their author. */
export function visibleRequests(
  requests: readonly ReadmissionRequest[],
  user: string = CURRENT_USER_NAME,
): ReadmissionRequest[] {
  return requests.filter((r) => r.status !== "Draft" || r.createdBy === user)
}

/** One youth's requests (by Constituent ID). */
export function requestsForYouth(
  requests: readonly ReadmissionRequest[],
  youthId: string,
): ReadmissionRequest[] {
  return requests.filter((r) => r.youthId === youthId)
}

export function getRequest(id: string): ReadmissionRequest | undefined {
  refreshReadmissionsFromStorage()
  return health === "ok"
    ? state.requests.find((r) => r.id === id)
    : undefined
}

/** MM/DD/YYYY → YYYYMMDD. */
const mdyKey = (d: string) =>
  d.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3$1$2")

/** Newest first: Submitted On, else Last Updated. */
export function sortNewestFirst(
  requests: readonly ReadmissionRequest[],
): ReadmissionRequest[] {
  const key = (r: ReadmissionRequest) =>
    r.submittedOn ? mdyKey(r.submittedOn) : r.updatedAt.slice(0, 10).replace(/-/g, "")
  return [...requests].sort(
    (a, b) =>
      key(b).localeCompare(key(a)) || b.updatedAt.localeCompare(a.updatedAt),
  )
}

// ─── Validation ─────────────────────────────────────────────────────────────

/** Field errors for Save Draft (Youth only) or Submit (every rule). */
export function validateReadmission(
  input: ReadmissionInput,
  mode: "draft" | "submit",
): ReadmissionFieldErrors {
  const errors: ReadmissionFieldErrors = {}
  if (!input.youthId) errors.youthId = "Youth is required."
  if (mode === "draft") return errors
  const stays = input.previousStays
  if (stays.length === 0)
    errors.previousStays = "Add at least one previous stay."
  else if (stays.some((s) => !s.program.trim()))
    errors.previousStays = "Enter the program for every previous stay."
  else if (
    stays.some(
      (s) =>
        (s.moveInDate && !isValidMdy(s.moveInDate)) ||
        (s.transitionDate && !isValidMdy(s.transitionDate)),
    )
  )
    errors.previousStays = "Enter dates as MM/DD/YYYY."
  else if (
    stays.some(
      (s) =>
        s.moveInDate &&
        s.transitionDate &&
        mdyKey(s.transitionDate) < mdyKey(s.moveInDate),
    )
  )
    errors.previousStays = "A transition date can't be before its move-in date."
  if (input.connectionLevels.length === 0)
    errors.connectionLevels =
      "Select the youth's connection level in Community Care."
  if (!input.recommended)
    errors.recommended = "Select whether the youth is recommended."
  if (input.recommended === "No" && !input.notRecommendedReason.trim())
    errors.notRecommendedReason = "Explain why the youth is not recommended."
  if (!input.summary.trim())
    errors.summary = "Summary of Re-Admittance Request is required."
  if (!input.goals.trim())
    errors.goals = "Youth/guardian goals for treatment are required."
  if (input.recommended === "Yes" && input.notifyStaffIds.length === 0)
    errors.notifyStaffIds = "Select who should receive this notification."
  return errors
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export type ReadmissionResult =
  | { ok: true; request: ReadmissionRequest }
  | { ok: false; fieldErrors: ReadmissionFieldErrors }

const STORAGE_ERROR =
  "The request could not be saved. Your entries are kept — please try again."
const fail = (msg: string): ReadmissionResult => ({
  ok: false,
  fieldErrors: { _form: msg },
})

function blocked(): ReadmissionResult | null {
  refreshReadmissionsFromStorage()
  return health === "ok" ? null : fail(UNREADABLE)
}

/** Trims text, keeps only the snapshots of the checked connection levels
 *  ("none" is exclusive) and drops the notify choice when not recommended. */
function clean(input: ReadmissionInput): ReadmissionInput {
  const no = input.recommended === "No"
  const levels: ConnectionLevel[] = input.connectionLevels.includes("none")
    ? ["none"]
    : CONNECTION_LEVELS.filter((l) => input.connectionLevels.includes(l))
  return {
    ...input,
    previousStays: input.previousStays.map((s) => ({
      program: s.program.trim(),
      moveInDate: s.moveInDate,
      transitionDate: s.transitionDate,
    })),
    notRecommendedReason:
      input.recommended === "No" ? input.notRecommendedReason.trim() : "",
    connectionLevels: levels,
    relationships: levels.includes("staff")
      ? input.relationships.map((r) => ({ ...r }))
      : [],
    connections: levels.includes("events")
      ? input.connections.map((c) => ({ ...c }))
      : [],
    engagementComment: input.engagementComment.trim(),
    summary: input.summary.trim(),
    goals: input.goals.trim(),
    notifyStaffIds: no ? [] : [...input.notifyStaffIds],
    notifyStaffNames: no ? [] : [...input.notifyStaffNames],
  }
}

/** The existing request when the current user may still edit it (their own
 *  Draft); an error result otherwise. */
function editable(
  id: string | undefined,
): { prev: ReadmissionRequest | undefined } | ReadmissionResult {
  if (!id) return { prev: undefined }
  const prev = state.requests.find((r) => r.id === id)
  if (!prev) return fail("This request no longer exists.")
  if (prev.status !== "Draft" || prev.createdBy !== CURRENT_USER_NAME)
    return fail("This request can no longer be changed.")
  return { prev }
}

function upsert(
  prev: ReadmissionRequest | undefined,
  build: (base: { id: string; createdBy: string; createdAt: string }) => ReadmissionRequest,
  at: string,
): ReadmissionResult {
  const request = build({
    id: prev?.id ?? seqId(state.nextSeq),
    createdBy: prev?.createdBy ?? CURRENT_USER_NAME,
    createdAt: prev?.createdAt ?? at,
  })
  const next: Persisted = prev
    ? {
        ...state,
        requests: state.requests.map((r) => (r.id === prev.id ? request : r)),
      }
    : {
        ...state,
        nextSeq: state.nextSeq + 1,
        requests: [...state.requests, request],
      }
  return commit(next) ? { ok: true, request } : fail(STORAGE_ERROR)
}

/** Save Draft: only Youth is required. Creates a new Draft or updates the
 *  current user's own Draft. */
export function saveReadmissionDraft(
  input: ReadmissionInput,
  id?: string,
  now: Date = new Date(),
): ReadmissionResult {
  const stop = blocked()
  if (stop) return stop
  const errors = validateReadmission(input, "draft")
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }
  const e = editable(id)
  if ("ok" in e) return e
  const at = now.toISOString()
  return upsert(
    e.prev,
    (base) => ({
      ...clean(input),
      ...base,
      status: "Draft",
      updatedAt: at,
      submittedBy: "",
      submittedOn: "",
    }),
    at,
  )
}

/** "MM/DD/YYYY" for a date. */
function mdy(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`
}

/**
 * Submit (record only): validates every rule, then saves the request as
 * Recommended (Yes) or Not Recommended (No) with Submitted By / On. The
 * role and tasks are added by lib/readmissions.ts, which rolls this back
 * with restoreReadmissionRequest if they fail.
 */
export function submitReadmissionRecord(
  input: ReadmissionInput,
  id?: string,
  now: Date = new Date(),
): ReadmissionResult {
  const stop = blocked()
  if (stop) return stop
  const errors = validateReadmission(input, "submit")
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }
  const e = editable(id)
  if ("ok" in e) return e
  const at = now.toISOString()
  return upsert(
    e.prev,
    (base) => ({
      ...clean(input),
      ...base,
      status: input.recommended === "Yes" ? "Recommended" : "Not Recommended",
      updatedAt: at,
      submittedBy: CURRENT_USER_NAME,
      submittedOn: mdy(now),
    }),
    at,
  )
}

// ─── Decision + Closed (US 20446) ───────────────────────────────────────────

/** Statuses a decision can be saved on (a first decision or a change). */
export const DECIDABLE_STATUSES: readonly ReadmissionStatus[] = [
  "Recommended",
  "Approved",
  "Denied",
]

/** What the Director of Admissions sees: requests recommended for
 *  re-admittance (Recommended, then Approved / Denied / Closed). */
export const DIRECTOR_STATUSES: readonly ReadmissionStatus[] = [
  "Recommended",
  "Approved",
  "Denied",
  "Closed",
]
export const isRecommendedRequest = (r: ReadmissionRequest) =>
  r.recommended === "Yes" && DIRECTOR_STATUSES.includes(r.status)

/** True when the request already holds a saved decision. */
export const hasDecision = (r: ReadmissionRequest) =>
  r.status === "Approved" || r.status === "Denied"

/** Field errors for a decision. Changing a saved decision needs a comment. */
export function validateDecision(
  input: DecisionInput,
  changing: boolean,
): DecisionFieldErrors {
  const errors: DecisionFieldErrors = {}
  if (!input.decision) errors.decision = "Select a decision."
  if (input.decision === "Denied" && !input.reason.trim())
    errors.reason = "Reason is required when the request is denied."
  if (changing && !input.comment.trim())
    errors.comment = "Comment on change is required."
  return errors
}

export type DecisionResult =
  | { ok: true; request: ReadmissionRequest; previous: ReadmissionRequest }
  | { ok: false; fieldErrors: DecisionFieldErrors }

const decisionFail = (msg: string): DecisionResult => ({
  ok: false,
  fieldErrors: { _form: msg },
})

/**
 * Saves the Director of Admissions' decision on the record only: status,
 * decidedBy / decidedOn / decisionReason and a decisionHistory entry. The
 * role / attempt / task effects live in lib/readmissions.ts, which rolls
 * this back with restoreReadmissionRequest if they fail.
 */
export function decideReadmissionRecord(
  id: string,
  input: DecisionInput,
  by: string = CURRENT_USER_NAME,
  now: Date = new Date(),
): DecisionResult {
  refreshReadmissionsFromStorage()
  if (health !== "ok") return decisionFail(UNREADABLE)
  const prev = state.requests.find((r) => r.id === id)
  if (!prev) return decisionFail("This request no longer exists.")
  if (!DECIDABLE_STATUSES.includes(prev.status))
    return decisionFail("A decision can't be saved on this request.")
  const changing = hasDecision(prev)
  const errors = validateDecision(input, changing)
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }
  const decision = input.decision as ReadmissionDecision
  const reason = input.reason.trim()
  const comment = input.comment.trim()
  const at = now.toISOString()
  const request: ReadmissionRequest = {
    ...prev,
    status: decision,
    decidedBy: by,
    decidedOn: mdy(now),
    decisionReason: reason,
    updatedAt: at,
    decisionHistory: [
      ...(prev.decisionHistory ?? []),
      { decision, reason, ...(changing ? { comment } : {}), by, at },
    ],
  }
  return commit({
    ...state,
    requests: state.requests.map((r) => (r.id === id ? request : r)),
  })
    ? { ok: true, request, previous: prev }
    : decisionFail(STORAGE_ERROR)
}

/** Approved → Closed, when the readmit's Admissions category is set to
 *  Closed (US 20446, FR12). */
export function closeReadmissionRecord(
  id: string,
  now: Date = new Date(),
): ReadmissionResult {
  const stop = blocked()
  if (stop) return stop
  const prev = state.requests.find((r) => r.id === id)
  if (!prev) return fail("This request no longer exists.")
  if (prev.status !== "Approved")
    return fail("Only an approved readmission can be closed.")
  const request: ReadmissionRequest = {
    ...prev,
    status: "Closed",
    updatedAt: now.toISOString(),
  }
  return commit({
    ...state,
    requests: state.requests.map((r) => (r.id === id ? request : r)),
  })
    ? { ok: true, request }
    : fail(STORAGE_ERROR)
}

export type DeleteDraftResult = { ok: true } | { ok: false; error: string }

/** Deletes the current user's own Draft (all-or-nothing). Any other request
 *  is refused and left as it is. */
export function deleteReadmissionDraft(
  id: string,
  user: string = CURRENT_USER_NAME,
): DeleteDraftResult {
  refreshReadmissionsFromStorage()
  if (health !== "ok") return { ok: false, error: UNREADABLE }
  const prev = state.requests.find((r) => r.id === id)
  if (!prev) return { ok: false, error: "This request no longer exists." }
  if (prev.status !== "Draft" || prev.createdBy !== user)
    return { ok: false, error: "Only your own drafts can be deleted." }
  return commit({
    ...state,
    requests: state.requests.filter((r) => r.id !== id),
  })
    ? { ok: true }
    : {
        ok: false,
        error: "The draft could not be deleted. Please try again.",
      }
}

/** Rollback for an all-or-nothing submit: puts back the previous version of
 *  a request (or removes a request that did not exist). */
export function restoreReadmissionRequest(
  id: string,
  previous: ReadmissionRequest | undefined,
  previousNextSeq: number,
): boolean {
  const requests = previous
    ? state.requests.map((r) => (r.id === id ? previous : r))
    : state.requests.filter((r) => r.id !== id)
  return commit({ ...state, nextSeq: previousNextSeq, requests })
}

/** The next sequence number (captured before a submit, for rollback). */
export function readmissionNextSeq(): number {
  return state.nextSeq
}

// ─── Test support ───────────────────────────────────────────────────────────

export function __resetReadmissionsForTest(seed = true): void {
  try {
    window.localStorage.removeItem(READMISSION_STORAGE_KEY)
  } catch {
    // ignore
  }
  state = seed ? SEEDED : { version: SCHEMA_VERSION, nextSeq: 1, requests: [] }
  health = "ok"
  publish()
}

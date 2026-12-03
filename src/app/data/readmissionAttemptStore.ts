// Readmit attempts (US 20446). When the Director of Admissions approves a
// readmission, the youth's EXISTING Admissions profile (lead) reopens as
// Attempt 2 — no new lead is created. One record per Admissions profile,
// keyed by lead id; the lead itself (stage, category, status) is never
// changed here. The record drives the "Readmit (Attempt 2)" / "Readmit
// closed" flag, the Attempt 1 / 2 split on Clinical Assessments and
// Connections, the Waitlist youth type and the Attempts view.
//
// Persistence: same convention as the other stores — one versioned
// localStorage key, all-or-nothing writes, useSyncExternalStore. Data that
// cannot be read is reported, left in storage as found and never
// overwritten. PROTOTYPE PERSISTENCE ONLY.

import { useSyncExternalStore } from "react"

export const READMISSION_ATTEMPT_STORAGE_KEY = "mh.readmissionAttempts.v1"
const SCHEMA_VERSION = 1 as const

export type ClinicalAssessmentChoice = "new" | "copy"

export interface ReadmissionAttempt {
  /** Admissions profile (lead) id, e.g. "L-DEMO-20093". */
  leadId: string
  /** Youth Constituent ID. */
  youthId: string
  /** The approved readmission request. */
  requestId: string
  attempt: 2
  /** ISO timestamp — when the readmission was approved. */
  startedAt: string
  startedBy: string
  state: "active" | "closed"
  /** ISO timestamp. */
  closedAt?: string
  /** How Attempt 2's Clinical Assessments were started (FR8). */
  clinicalAssessmentChoice?: {
    choice: ClinicalAssessmentChoice
    by: string
    /** ISO timestamp. */
    at: string
  }
}

export const READMIT_FLAG_ACTIVE = "Readmit (Attempt 2)"
export const READMIT_FLAG_CLOSED = "Readmit closed"
export type ReadmitFlag =
  | typeof READMIT_FLAG_ACTIVE
  | typeof READMIT_FLAG_CLOSED

interface Persisted {
  version: typeof SCHEMA_VERSION
  attempts: Record<string, ReadmissionAttempt>
}

const EMPTY: Persisted = { version: SCHEMA_VERSION, attempts: {} }

const isStr = (v: unknown): v is string => typeof v === "string"

function isAttempt(v: unknown): v is ReadmissionAttempt {
  const a = v as Partial<ReadmissionAttempt> | null
  const c = a?.clinicalAssessmentChoice
  return (
    !!a &&
    typeof a === "object" &&
    isStr(a.leadId) &&
    isStr(a.youthId) &&
    isStr(a.requestId) &&
    a.attempt === 2 &&
    isStr(a.startedAt) &&
    isStr(a.startedBy) &&
    (a.state === "active" || a.state === "closed") &&
    (a.closedAt === undefined || isStr(a.closedAt)) &&
    (c === undefined ||
      (!!c &&
        (c.choice === "new" || c.choice === "copy") &&
        isStr(c.by) &&
        isStr(c.at)))
  )
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(READMISSION_ATTEMPT_STORAGE_KEY)
  } catch {
    return { data: EMPTY, health: "ok" }
  }
  if (raw === null) return { data: EMPTY, health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      p.attempts &&
      typeof p.attempts === "object" &&
      Object.entries(p.attempts).every(
        ([key, a]) => isAttempt(a) && a.leadId === key,
      )
    )
      return { data: p as Persisted, health: "ok" }
  } catch {
    // fall through
  }
  return { data: EMPTY, health: "unreadable" }
}

const initial = load()
let state = initial.data
let health: Health = initial.health
const listeners = new Set<() => void>()

export type ReadmissionAttemptRead =
  | { status: "ok"; attempts: Readonly<Record<string, ReadmissionAttempt>> }
  | { status: "error"; message: string }

const UNREADABLE =
  "Saved readmit attempt data can't be read, so readmits aren't shown or changed. The saved data has been left as it is."

function toRead(): ReadmissionAttemptRead {
  return health === "ok"
    ? { status: "ok", attempts: state.attempts }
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

export function refreshReadmissionAttemptsFromStorage(): void {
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
    if (e.key === READMISSION_ATTEMPT_STORAGE_KEY || e.key === null)
      refreshReadmissionAttemptsFromStorage()
  })

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(
      READMISSION_ATTEMPT_STORAGE_KEY,
      JSON.stringify(next),
    )
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export function useReadmissionAttempts(): ReadmissionAttemptRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

export function getReadmissionAttempts(): ReadmissionAttemptRead {
  refreshReadmissionAttemptsFromStorage()
  return snapshot
}

/** The attempt on one Admissions profile, if any. */
export function attemptFrom(
  read: ReadmissionAttemptRead,
  leadId: string,
): ReadmissionAttempt | undefined {
  return read.status === "ok" ? read.attempts[leadId] : undefined
}

/** The attempts of one youth (by Constituent ID). */
export function attemptsForYouth(
  read: ReadmissionAttemptRead,
  youthId: string,
): ReadmissionAttempt[] {
  return read.status === "ok"
    ? Object.values(read.attempts).filter((a) => a.youthId === youthId)
    : []
}

/** "Readmit (Attempt 2)" while active, "Readmit closed" once closed, null
 *  for any other profile. */
export function readmitFlagFrom(
  read: ReadmissionAttemptRead,
  leadId: string,
): ReadmitFlag | null {
  const a = attemptFrom(read, leadId)
  if (!a) return null
  return a.state === "active" ? READMIT_FLAG_ACTIVE : READMIT_FLAG_CLOSED
}

/** Non-reactive flag for one Admissions profile. */
export function readmitFlagFor(leadId: string): ReadmitFlag | null {
  return readmitFlagFrom(getReadmissionAttempts(), leadId)
}

export function getAttemptForLead(
  leadId: string,
): ReadmissionAttempt | undefined {
  return attemptFrom(getReadmissionAttempts(), leadId)
}

// ─── Writes ─────────────────────────────────────────────────────────────────

const writable = () => {
  refreshReadmissionAttemptsFromStorage()
  return health === "ok"
}

function put(attempt: ReadmissionAttempt): boolean {
  if (!writable()) return false
  return commit({
    ...state,
    attempts: { ...state.attempts, [attempt.leadId]: attempt },
  })
}

/** Reopens the profile as Attempt 2 (active). A profile that already had a
 *  (closed) attempt is reopened with the new request and start date. */
export function startReadmitAttempt(input: {
  leadId: string
  youthId: string
  requestId: string
  by: string
  now?: Date
}): ReadmissionAttempt | null {
  const attempt: ReadmissionAttempt = {
    leadId: input.leadId,
    youthId: input.youthId,
    requestId: input.requestId,
    attempt: 2,
    startedAt: (input.now ?? new Date()).toISOString(),
    startedBy: input.by,
    state: "active",
  }
  return put(attempt) ? attempt : null
}

/** Active → closed (flag "Readmit closed"). */
export function closeReadmitAttempt(
  leadId: string,
  now: Date = new Date(),
): ReadmissionAttempt | null {
  if (!writable()) return null
  const prev = state.attempts[leadId]
  if (!prev || prev.state !== "active") return null
  const next: ReadmissionAttempt = {
    ...prev,
    state: "closed",
    closedAt: now.toISOString(),
  }
  return put(next) ? next : null
}

/** Records how Attempt 2's Clinical Assessments start (once). */
export function recordClinicalAssessmentChoice(
  leadId: string,
  choice: ClinicalAssessmentChoice,
  by: string,
  now: Date = new Date(),
): ReadmissionAttempt | null {
  if (!writable()) return null
  const prev = state.attempts[leadId]
  if (!prev || prev.state !== "active" || prev.clinicalAssessmentChoice)
    return null
  const next: ReadmissionAttempt = {
    ...prev,
    clinicalAssessmentChoice: { choice, by, at: now.toISOString() },
  }
  return put(next) ? next : null
}

/** Rollback for an all-or-nothing change: puts one profile's attempt back
 *  exactly as it was (or removes it). */
export function restoreReadmitAttempt(
  leadId: string,
  previous: ReadmissionAttempt | undefined,
): boolean {
  if (!writable()) return false
  const attempts = { ...state.attempts }
  if (previous) attempts[leadId] = previous
  else delete attempts[leadId]
  return commit({ ...state, attempts })
}

// ─── Test support ───────────────────────────────────────────────────────────

export function __resetReadmissionAttemptsForTest(): void {
  try {
    window.localStorage.removeItem(READMISSION_ATTEMPT_STORAGE_KEY)
  } catch {
    // ignore
  }
  state = EMPTY
  health = "ok"
  publish()
}

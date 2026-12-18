// Youth ↔ school links (US 20580 Part A), keyed by the youth's Constituent ID.
//
// A link has a start date (the day it was made), an optional end date +
// reason, and status Active | Ended. Linking a READY school (one with a term)
// enrols the youth in that school's current term on the link date. A school
// with no term is still linked; staff can record who was notified about the
// missing term — once per youth + school + missing item. PROTOTYPE: "Notify"
// sends nothing, it only records who/when and the message text.
//
// Same pattern as readmissionRequestStore / attestationRequestStore:
// localStorage + useSyncExternalStore, all-or-nothing writes, demo seed only
// while nothing has ever been saved.

import { useSyncExternalStore } from "react"
import {
  currentTerm,
  findSchool,
  isSchoolReady,
  todayIso,
  type NotifyPerson,
} from "./academicSchools"
import { mdyToIso } from "../lib/dateFormat"

export const YOUTH_SCHOOLS_STORAGE_KEY = "mh.youthSchools.us20580.v1"
const SCHEMA_VERSION = 1

export const END_REASONS = ["Transferred", "Graduated", "Withdrawn", "Moved", "Other"] as const
export type EndReason = (typeof END_REASONS)[number]

export interface TermEnrolment {
  termId: number
  /** YYYY-MM-DD */
  date: string
}

export interface YouthSchoolLink {
  id: string
  youthId: string
  schoolId: string
  /** YYYY-MM-DD */
  startDate: string
  /** YYYY-MM-DD */
  endDate?: string
  endReason?: EndReason
  status: "Active" | "Ended"
  enrolments: TermEnrolment[]
}

export type MissingItem = "term"

export interface SchoolNotice {
  id: string
  youthId: string
  schoolId: string
  missing: MissingItem
  personId: string
  personName: string
  personRole: string
  /** ISO timestamp */
  at: string
  /** The stored (prototype) notification text. */
  message: string
}

interface Persisted {
  version: number
  nextSeq: number
  links: YouthSchoolLink[]
  notices: SchoolNotice[]
}

// ─── Demo seed ──────────────────────────────────────────────────────────────
// Emily Johnson (1): Admissions school Roosevelt High School (ready, not
// linked) and Lincoln Elementary linked before, ended 12/04/2026.
// Michael Rodriguez (2): Roosevelt High School + Simeon Career Academy active,
// Washington Middle School ended.

function seeded(): Persisted {
  return {
    version: SCHEMA_VERSION,
    nextSeq: 5,
    links: [
      {
        id: "YSL-0001",
        youthId: "1",
        schoolId: "1",
        startDate: "2025-08-20",
        endDate: "2026-12-04",
        endReason: "Transferred",
        status: "Ended",
        enrolments: [
          { termId: 101, date: "2025-08-20" },
          { termId: 102, date: "2026-08-24" },
        ],
      },
      {
        id: "YSL-0002",
        youthId: "2",
        schoolId: "2",
        startDate: "2023-08-21",
        endDate: "2024-06-07",
        endReason: "Graduated",
        status: "Ended",
        enrolments: [{ termId: 202, date: "2023-08-21" }],
      },
      {
        id: "YSL-0003",
        youthId: "2",
        schoolId: "3",
        startDate: "2024-08-26",
        status: "Active",
        enrolments: [
          { termId: 1, date: "2024-08-26" },
          { termId: 2, date: "2025-01-21" },
          { termId: 4, date: "2026-08-24" },
        ],
      },
      {
        id: "YSL-0004",
        youthId: "2",
        schoolId: "8",
        startDate: "2026-11-02",
        status: "Active",
        enrolments: [{ termId: 801, date: "2026-11-02" }],
      },
    ],
    notices: [],
  }
}

// ─── Validation / load ──────────────────────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0

function isLink(v: unknown): v is YouthSchoolLink {
  const l = v as YouthSchoolLink
  return (
    !!l &&
    isStr(l.id) &&
    isStr(l.youthId) &&
    isStr(l.schoolId) &&
    ISO_DATE.test(l.startDate) &&
    (l.status === "Active" ||
      (l.status === "Ended" &&
        typeof l.endDate === "string" &&
        ISO_DATE.test(l.endDate) &&
        (END_REASONS as readonly string[]).includes(l.endReason ?? ""))) &&
    Array.isArray(l.enrolments) &&
    l.enrolments.every((e) => Number.isInteger(e?.termId) && ISO_DATE.test(e?.date ?? ""))
  )
}

function isNotice(v: unknown): v is SchoolNotice {
  const n = v as SchoolNotice
  return (
    !!n &&
    isStr(n.id) &&
    isStr(n.youthId) &&
    isStr(n.schoolId) &&
    n.missing === "term" &&
    isStr(n.personId) &&
    isStr(n.personName) &&
    typeof n.personRole === "string" &&
    isStr(n.at) &&
    isStr(n.message)
  )
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(YOUTH_SCHOOLS_STORAGE_KEY)
  } catch {
    return { data: seeded(), health: "ok" }
  }
  // Seed only while nothing has ever been saved.
  if (raw === null) return { data: seeded(), health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.links) &&
      p.links.every(isLink) &&
      Array.isArray(p.notices) &&
      p.notices.every(isNotice)
    )
      return { data: p as Persisted, health: "ok" }
  } catch {
    // fall through
  }
  return { data: seeded(), health: "unreadable" }
}

const initial = load()
let state = initial.data
let health: Health = initial.health
const listeners = new Set<() => void>()

export type YouthSchoolsRead =
  | { status: "ok"; links: readonly YouthSchoolLink[]; notices: readonly SchoolNotice[] }
  | { status: "error"; message: string }

export const YOUTH_SCHOOLS_UNREADABLE =
  "Saved school links can't be read, so they aren't shown or changed. The saved data has been left as it is."

function toRead(): YouthSchoolsRead {
  return health === "ok"
    ? { status: "ok", links: state.links, notices: state.notices }
    : { status: "error", message: YOUTH_SCHOOLS_UNREADABLE }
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
export function refreshYouthSchoolsFromStorage(): void {
  const fresh = load()
  if (fresh.health !== health || JSON.stringify(fresh.data) !== JSON.stringify(state)) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === YOUTH_SCHOOLS_STORAGE_KEY || e.key === null) refreshYouthSchoolsFromStorage()
  })

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(YOUTH_SCHOOLS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

export const SAVE_FAILED = "The change couldn't be saved. Nothing was changed. Please try again."

// ─── Reads ──────────────────────────────────────────────────────────────────

export function useYouthSchools(): YouthSchoolsRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

export function getYouthSchools(): YouthSchoolsRead {
  refreshYouthSchoolsFromStorage()
  return snapshot
}

/** Active links (in the order linked) and past links (latest end first). */
export function youthSchoolLinks(
  links: readonly YouthSchoolLink[],
  youthId: string,
): { active: YouthSchoolLink[]; past: YouthSchoolLink[] } {
  const mine = links.filter((l) => l.youthId === youthId)
  return {
    active: mine
      .filter((l) => l.status === "Active")
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id)),
    past: mine
      .filter((l) => l.status === "Ended")
      .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? "") || b.id.localeCompare(a.id)),
  }
}

export function noticeFor(
  notices: readonly SchoolNotice[],
  youthId: string,
  schoolId: string,
  missing: MissingItem = "term",
): SchoolNotice | undefined {
  return notices.find(
    (n) => n.youthId === youthId && n.schoolId === schoolId && n.missing === missing,
  )
}

// ─── Writes ─────────────────────────────────────────────────────────────────

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const seqId = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, "0")}`

/** Links one or more schools to the youth with today as the start date. A
 *  ready school also enrols the youth in its current term. All-or-nothing. */
export function linkSchools(
  youthId: string,
  schoolIds: readonly string[],
  opts: { now?: Date } = {},
): Result<YouthSchoolLink[]> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const ids = [...new Set(schoolIds)]
  if (ids.length === 0) return { ok: false, error: "Select at least one school." }
  const now = opts.now ?? new Date()
  const today = todayIso(now)
  const active = new Set(youthSchoolLinks(state.links, youthId).active.map((l) => l.schoolId))
  let seq = state.nextSeq
  const made: YouthSchoolLink[] = []
  for (const schoolId of ids) {
    const school = findSchool(schoolId)
    if (!school) return { ok: false, error: "That school can't be found." }
    if (active.has(schoolId)) return { ok: false, error: `${school.name} is already linked.` }
    const term = isSchoolReady(school) ? currentTerm(school, now) : null
    made.push({
      id: seqId("YSL", seq++),
      youthId,
      schoolId,
      startDate: today,
      status: "Active",
      enrolments: term ? [{ termId: term.id, date: today }] : [],
    })
  }
  if (!commit({ ...state, nextSeq: seq, links: [...state.links, ...made] }))
    return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: made }
}

/** Ends an active link: end date (MM/DD/YYYY) + reason. Records stay. */
export function endSchoolRelationship(
  linkId: string,
  input: { endDate: string; reason: string },
): Result<YouthSchoolLink> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const link = state.links.find((l) => l.id === linkId)
  if (!link || link.status !== "Active") return { ok: false, error: "This school is no longer active." }
  if (!(END_REASONS as readonly string[]).includes(input.reason))
    return { ok: false, error: "Select a reason." }
  const endIso = mdyToIso(input.endDate)
  if (!ISO_DATE.test(endIso) || isNaN(new Date(`${endIso}T00:00:00`).getTime()))
    return { ok: false, error: "Enter a valid end date (MM/DD/YYYY)." }
  if (endIso < link.startDate) return { ok: false, error: "The end date can't be before the start date." }
  const ended: YouthSchoolLink = {
    ...link,
    status: "Ended",
    endDate: endIso,
    endReason: input.reason as EndReason,
  }
  if (!commit({ ...state, links: state.links.map((l) => (l.id === linkId ? ended : l)) }))
    return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: ended }
}

export const ALREADY_NOTIFIED = "This person has already been notified about this school."

/** Records who was told that a linked school is missing a term. Once per
 *  youth + school + missing item. */
export function notifyMissingTerm(input: {
  youthId: string
  youthName: string
  schoolId: string
  person: NotifyPerson
  now?: Date
}): Result<SchoolNotice> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const school = findSchool(input.schoolId)
  if (!school) return { ok: false, error: "That school can't be found." }
  if (noticeFor(state.notices, input.youthId, input.schoolId, "term"))
    return { ok: false, error: ALREADY_NOTIFIED }
  const notice: SchoolNotice = {
    id: seqId("YSN", state.nextSeq),
    youthId: input.youthId,
    schoolId: input.schoolId,
    missing: "term",
    personId: input.person.id,
    personName: input.person.name,
    personRole: input.person.role,
    at: (input.now ?? new Date()).toISOString(),
    message: `${school.name} has no academic term set up yet. ${input.youthName} is linked to ${school.name} and will be enrolled automatically once a term is added. Missing: academic term.`,
  }
  if (!commit({ ...state, nextSeq: state.nextSeq + 1, notices: [...state.notices, notice] }))
    return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: notice }
}

// ─── Test helper ────────────────────────────────────────────────────────────

export function __resetYouthSchoolsForTest(seed = true): void {
  try {
    window.localStorage.removeItem(YOUTH_SCHOOLS_STORAGE_KEY)
  } catch {
    // ignore
  }
  health = "ok"
  if (seed) {
    state = seeded()
    publish()
  } else commit({ version: SCHEMA_VERSION, nextSeq: 1, links: [], notices: [] })
}

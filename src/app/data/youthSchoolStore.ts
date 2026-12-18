// Youth ↔ school links (US 20580 Part A), keyed by the youth's Constituent ID.
//
// A link has a start date (the day it was made), an optional end date +
// reason, and status Active | Ended. Linking a READY school (one with a term)
// enrols the youth in that school's current term on the link date. A school
// with no term is still linked; staff can record who was notified about the
// missing term — once per youth + school + missing item. PROTOTYPE: "Notify"
// sends nothing, it only records who/when and the message text.
//
// Part B adds, per youth + school + term: the assigned courses and the
// grade & progress record (academic level, status, graduated, matriculation).
// A level that isn't active at the school can be notified about, once per
// youth + school + level — the same Notify as the missing term.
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
import { assignedCourseId } from "./academicReportCards"
import { mdyToIso } from "../lib/dateFormat"

export const YOUTH_SCHOOLS_STORAGE_KEY = "mh.youthSchools.us20580.v1"
// 1 = Part A (links + notices); 2 = Part B adds courses + progress. Saved
// version-1 data is read and upgraded (the Part B demo records are added).
const SCHEMA_VERSION = 2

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

/** "term" = the school has no term; "level:{Level}" = the level isn't
 *  active at the school. */
export type MissingItem = "term" | `level:${string}`

export const levelItem = (level: string): MissingItem => `level:${level}`

/** A course assigned to a youth for one school + term. */
export interface AssignedCourseRecord {
  id: number
  youthId: string
  schoolId: string
  termId: number
  courseName: string
  subject: string
}

// Today's Grade Assignment & Matriculation options (unchanged).
export const GRAM_STATUS_VALUES = [
  "Passed", "Not Passed", "In Progress", "Withdrawn",
  "PSO - Adequate Progress", "PSO - Inadequate Progress",
] as const
export const GRAM_GRADUATED_VALUES = ["Yes", "No"] as const
export const GRAM_MATRICULATION_VALUES = [
  "Post Secondary", "High School Diploma", "GED",
  "Certificate Program", "Vocational Training", "None",
] as const
export const GRAM_POST_SECONDARY_VALUES = [
  "College", "Internship", "Technical School", "Workforce",
] as const

/** Grade & progress for one youth + school + term. "" = not set. */
export interface GradeProgress {
  academicLevel: string
  status: string
  graduated: string
  matriculation: string
  /** Only when matriculation is "Post Secondary". */
  postSecondary: string
  postSecondaryComments: string
}

export interface GradeProgressRecord extends GradeProgress {
  youthId: string
  schoolId: string
  termId: number
  /** ISO timestamp */
  updatedAt: string
}

/** What a school + term shows before anything is saved: the academic level
 *  from Admissions Case Details, In Progress, not graduated. */
export function defaultGradeProgress(caseDetailsGrade: string): GradeProgress {
  return {
    academicLevel: caseDetailsGrade,
    status: "In Progress",
    graduated: "No",
    matriculation: "",
    postSecondary: "",
    postSecondaryComments: "",
  }
}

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
  courses: AssignedCourseRecord[]
  progress: GradeProgressRecord[]
}

// ─── Demo seed ──────────────────────────────────────────────────────────────
// Emily Johnson (1): Admissions school Roosevelt High School (ready, not
// linked) and Lincoln Elementary linked before, ended 12/04/2026.
// Michael Rodriguez (2): Roosevelt High School + Simeon Career Academy active,
// Washington Middle School ended.

// Part B demo. Assigned courses reuse today's demo courses (Roosevelt High
// School terms 1 and 2) plus the Part A demo ones. Emily has nothing at
// Roosevelt High School yet (Screen-06 once it is linked).
const course = (
  youthId: string,
  schoolId: string,
  termId: number,
  id: number,
  courseName: string,
  subject: string,
): AssignedCourseRecord => ({ id, youthId, schoolId, termId, courseName, subject })

function seededCourses(): AssignedCourseRecord[] {
  return [
    course("1", "1", 102, 41, "English I", "English Language Arts"),
    course("1", "1", 102, 42, "Biology", "Science"),
    course("1", "1", 102, 43, "World Geography", "Social Studies"),
    course("2", "3", 1, 1, "English I", "English Language Arts"),
    course("2", "3", 1, 2, "Algebra I", "Mathematics"),
    course("2", "3", 1, 3, "Biology", "Science"),
    course("2", "3", 2, 4, "Art 120: Figures and Shapes", "Fine Arts"),
    course("2", "3", 2, 5, "English II", "English Language Arts"),
    course("2", "2", 202, 61, "English I", "English Language Arts"),
    course("2", "2", 202, 62, "Algebra I", "Mathematics"),
    course("2", "2", 202, 63, "U.S. History", "Social Studies"),
    course("2", "3", 4, assignedCourseId(4, 15), "English II", "English Language Arts"),
    course("2", "3", 4, assignedCourseId(4, 11), "Algebra II", "Mathematics"),
    course("2", "3", 4, assignedCourseId(4, 13), "Chemistry", "Science"),
    course("2", "8", 801, assignedCourseId(801, 14), "English I", "English Language Arts"),
    course("2", "8", 801, assignedCourseId(801, 11), "Algebra II", "Mathematics"),
  ]
}

// Michael is Grade 11 — active at Roosevelt High School, NOT active at Simeon
// Career Academy (Screen-10/11).
function seededProgress(): GradeProgressRecord[] {
  const rec = (
    youthId: string,
    schoolId: string,
    termId: number,
    p: Partial<GradeProgress>,
  ): GradeProgressRecord => ({
    youthId,
    schoolId,
    termId,
    academicLevel: "",
    status: "",
    graduated: "",
    matriculation: "",
    postSecondary: "",
    postSecondaryComments: "",
    updatedAt: "2026-11-02T15:00:00.000Z",
    ...p,
  })
  return [
    rec("1", "1", 102, { academicLevel: "Grade 5", status: "Passed", graduated: "No" }),
    rec("2", "2", 202, { academicLevel: "Grade 8", status: "Passed", graduated: "Yes" }),
    rec("2", "3", 4, { academicLevel: "Grade 11", status: "In Progress", graduated: "No" }),
    rec("2", "8", 801, { academicLevel: "Grade 11", status: "In Progress", graduated: "No" }),
  ]
}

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
    courses: seededCourses(),
    progress: seededProgress(),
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
    (n.missing === "term" || /^level:.+/.test(n.missing ?? "")) &&
    isStr(n.personId) &&
    isStr(n.personName) &&
    typeof n.personRole === "string" &&
    isStr(n.at) &&
    isStr(n.message)
  )
}

function isCourse(v: unknown): v is AssignedCourseRecord {
  const c = v as AssignedCourseRecord
  return (
    !!c &&
    Number.isInteger(c.id) &&
    isStr(c.youthId) &&
    isStr(c.schoolId) &&
    Number.isInteger(c.termId) &&
    isStr(c.courseName) &&
    typeof c.subject === "string"
  )
}

function isProgress(v: unknown): v is GradeProgressRecord {
  const p = v as GradeProgressRecord
  return (
    !!p &&
    isStr(p.youthId) &&
    isStr(p.schoolId) &&
    Number.isInteger(p.termId) &&
    typeof p.academicLevel === "string" &&
    typeof p.status === "string" &&
    typeof p.graduated === "string" &&
    typeof p.matriculation === "string" &&
    typeof p.postSecondary === "string" &&
    typeof p.postSecondaryComments === "string" &&
    isStr(p.updatedAt)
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
    const partA =
      !!p &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.links) &&
      p.links.every(isLink) &&
      Array.isArray(p.notices) &&
      p.notices.every(isNotice)
    if (
      partA &&
      p.version === SCHEMA_VERSION &&
      Array.isArray(p.courses) &&
      p.courses.every(isCourse) &&
      Array.isArray(p.progress) &&
      p.progress.every(isProgress)
    )
      return { data: p as Persisted, health: "ok" }
    // Part A data: keep it and add the Part B demo records (none existed).
    if (partA && p.version === 1)
      return {
        data: {
          ...(p as Persisted),
          version: SCHEMA_VERSION,
          courses: seededCourses(),
          progress: seededProgress(),
        },
        health: "ok",
      }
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
  | {
      status: "ok"
      links: readonly YouthSchoolLink[]
      notices: readonly SchoolNotice[]
      courses: readonly AssignedCourseRecord[]
      progress: readonly GradeProgressRecord[]
    }
  | { status: "error"; message: string }

export const YOUTH_SCHOOLS_UNREADABLE =
  "Saved school links can't be read, so they aren't shown or changed. The saved data has been left as it is."

function toRead(): YouthSchoolsRead {
  return health === "ok"
    ? {
        status: "ok",
        links: state.links,
        notices: state.notices,
        courses: state.courses,
        progress: state.progress,
      }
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

/** Courses assigned to a youth for one school + term (in assigned order). */
export function coursesFor(
  courses: readonly AssignedCourseRecord[],
  youthId: string,
  schoolId: string,
  termId: number,
): AssignedCourseRecord[] {
  return courses.filter(
    (c) => c.youthId === youthId && c.schoolId === schoolId && c.termId === termId,
  )
}

/** The saved grade & progress for a youth + school + term, if any. */
export function gradeProgressFor(
  progress: readonly GradeProgressRecord[],
  youthId: string,
  schoolId: string,
  termId: number,
): GradeProgressRecord | undefined {
  return progress.find(
    (p) => p.youthId === youthId && p.schoolId === schoolId && p.termId === termId,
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

/** Records who was told that a linked school is missing something — its
 *  term, or an active academic level. Once per youth + school + missing
 *  item. PROTOTYPE: nothing is sent. */
export function notifyMissing(input: {
  youthId: string
  youthName: string
  schoolId: string
  missing: MissingItem
  person: NotifyPerson
  now?: Date
}): Result<SchoolNotice> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const school = findSchool(input.schoolId)
  if (!school) return { ok: false, error: "That school can't be found." }
  if (noticeFor(state.notices, input.youthId, input.schoolId, input.missing))
    return { ok: false, error: ALREADY_NOTIFIED }
  const level = input.missing.startsWith("level:") ? input.missing.slice(6) : ""
  const notice: SchoolNotice = {
    id: seqId("YSN", state.nextSeq),
    youthId: input.youthId,
    schoolId: input.schoolId,
    missing: input.missing,
    personId: input.person.id,
    personName: input.person.name,
    personRole: input.person.role,
    at: (input.now ?? new Date()).toISOString(),
    message: level
      ? `${level} is not active at ${school.name}. ${input.youthName}'s academic level at ${school.name} is ${level}. Missing: active academic level ${level}.`
      : `${school.name} has no academic term set up yet. ${input.youthName} is linked to ${school.name} and will be enrolled automatically once a term is added. Missing: academic term.`,
  }
  if (!commit({ ...state, nextSeq: state.nextSeq + 1, notices: [...state.notices, notice] }))
    return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: notice }
}

/** Part A's missing-term notify. */
export function notifyMissingTerm(input: {
  youthId: string
  youthName: string
  schoolId: string
  person: NotifyPerson
  now?: Date
}): Result<SchoolNotice> {
  return notifyMissing({ ...input, missing: "term" })
}

/** Only an active school's terms can change; past schools are history. */
function editableTerm(
  youthId: string,
  schoolId: string,
  termId: number,
): { ok: true } | { ok: false; error: string } {
  const link = state.links.find(
    (l) => l.youthId === youthId && l.schoolId === schoolId && l.status === "Active",
  )
  if (!link) return { ok: false, error: "This school is read-only history. Nothing can be edited." }
  if (!findSchool(schoolId)?.terms.some((t) => t.id === termId))
    return { ok: false, error: "That term can't be found." }
  return { ok: true }
}

/** Sets the courses assigned for one youth + school + term to exactly the
 *  given courses (`id` = the school's course id). Courses that stay keep
 *  their id, so report-card grades stay with them. All-or-nothing. */
export function assignCourses(input: {
  youthId: string
  schoolId: string
  termId: number
  courses: readonly { id?: number; courseName: string; subject: string }[]
}): Result<AssignedCourseRecord[]> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const { youthId, schoolId, termId } = input
  const picked = input.courses.filter(
    (c, i, all) => all.findIndex((x) => x.courseName === c.courseName) === i,
  )
  if (picked.length === 0) return { ok: false, error: "Select at least one course." }
  const can = editableTerm(youthId, schoolId, termId)
  if (!can.ok) return can
  const current = coursesFor(state.courses, youthId, schoolId, termId)
  const others = state.courses.filter((c) => !current.includes(c))
  // Report-card grades are per youth, so ids only need to be unique per youth.
  const used = new Set(others.filter((c) => c.youthId === youthId).map((c) => c.id))
  let spare = Math.max(1000, ...state.courses.map((c) => c.id)) + 1
  const next: AssignedCourseRecord[] = picked.map((c) => {
    const kept = current.find((x) => x.courseName === c.courseName)
    let id = kept?.id ?? (c.id !== undefined ? assignedCourseId(termId, c.id) : spare++)
    if (used.has(id)) id = spare++
    used.add(id)
    return { id, youthId, schoolId, termId, courseName: c.courseName, subject: c.subject }
  })
  if (!commit({ ...state, courses: [...others, ...next] })) return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: next }
}

const oneOf = (list: readonly string[], v: string) => v === "" || list.includes(v)

/** Saves the grade & progress for one youth + school + term. */
export function saveGradeProgress(input: {
  youthId: string
  schoolId: string
  termId: number
  value: GradeProgress
  now?: Date
}): Result<GradeProgressRecord> {
  refreshYouthSchoolsFromStorage()
  if (health !== "ok") return { ok: false, error: YOUTH_SCHOOLS_UNREADABLE }
  const { youthId, schoolId, termId, value } = input
  const can = editableTerm(youthId, schoolId, termId)
  if (!can.ok) return can
  if (
    !oneOf(GRAM_STATUS_VALUES, value.status) ||
    !oneOf(GRAM_GRADUATED_VALUES, value.graduated) ||
    !oneOf(GRAM_MATRICULATION_VALUES, value.matriculation) ||
    !oneOf(GRAM_POST_SECONDARY_VALUES, value.postSecondary)
  )
    return { ok: false, error: "Choose a value from the list." }
  const postSecondary = value.matriculation === "Post Secondary"
  const record: GradeProgressRecord = {
    youthId,
    schoolId,
    termId,
    academicLevel: value.academicLevel.trim(),
    status: value.status,
    graduated: value.graduated,
    matriculation: value.matriculation,
    postSecondary: postSecondary ? value.postSecondary : "",
    postSecondaryComments: postSecondary ? value.postSecondaryComments.trim() : "",
    updatedAt: (input.now ?? new Date()).toISOString(),
  }
  const rest = state.progress.filter(
    (p) => !(p.youthId === youthId && p.schoolId === schoolId && p.termId === termId),
  )
  if (!commit({ ...state, progress: [...rest, record] })) return { ok: false, error: SAVE_FAILED }
  return { ok: true, value: record }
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
  } else
    commit({ version: SCHEMA_VERSION, nextSeq: 1, links: [], notices: [], courses: [], progress: [] })
}

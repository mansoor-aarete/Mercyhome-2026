// Schools in the system (US 20580 Part A) — one shared, read-only module.
//
// The school list is the one Admissions → Case Details → Case Information
// already uses for its School lookup (moved here unchanged; Case Details
// starts from it exactly as before). Academics adds each school's academic
// setup: terms, levels and a course catalogue. PROTOTYPE: school setup is not
// built, so this is demo data. A school with no term is "Setup incomplete".
//
// Term ids are global numbers because the existing academic pieces key on
// them (School Transportation per Youth + term, report-card periods, grade
// and homework seeds). Roosevelt High School reuses the existing mock terms
// 1, 2 and 4 and Lincoln Elementary the old term 3, so the existing demo
// courses, report cards, grades and homework stay attached.

import { ALL_LEADS } from "./mockLeadsData"
import { isoToMdy, mdyToIso, toLocalIso } from "../lib/dateFormat"
import { STAFF_DIRECTORY } from "../lib/admissionShadowReportTask"

/** The Case Details school lookup record (unchanged shape). */
export interface CaseSchoolAccount {
  id: string
  name: string
  type: string
  level: string
}

/** Case Details' "Current/Intended School" list. */
export const CASE_SCHOOL_ACCOUNTS: readonly CaseSchoolAccount[] = [
  { id: "1", name: "Lincoln Elementary", type: "Public", level: "Elementary School" },
  { id: "2", name: "Washington Middle School", type: "Public", level: "Middle School" },
  { id: "3", name: "Roosevelt High School", type: "Public", level: "High School" },
  { id: "4", name: "Jefferson Academy", type: "Charter", level: "K-12" },
  { id: "5", name: "St. Mary's School", type: "Private", level: "K-12" },
  { id: "6", name: "Holy Cross Academy", type: "Private", level: "High School" },
  { id: "7", name: "Chicago Public School #42", type: "Public", level: "Elementary School" },
  { id: "8", name: "Simeon Career Academy", type: "Public", level: "High School" },
  { id: "9", name: "De La Salle Institute", type: "Private", level: "High School" },
  { id: "10", name: "Morgan Park High School", type: "Public", level: "High School" },
]

/** Same shape as the academic term the existing Academics pieces use. */
export interface SchoolTerm {
  id: number
  school: string
  term: string
  /** MM/DD/YYYY */
  startDate: string
  /** MM/DD/YYYY */
  endDate: string
}

export interface SchoolCourse {
  id: number
  courseName: string
  subject: string
  /** Academic levels this course is suggested for (US 20580 Part B). */
  suggestedFor?: readonly string[]
}

/** An academic level set up at a school; only active levels can be used
 *  without a warning (US 20580 Part B). */
export interface SchoolLevel {
  name: string
  active: boolean
}

export interface SystemSchool extends CaseSchoolAccount {
  terms: SchoolTerm[]
  levels: SchoolLevel[]
  /** The school's course catalogue. */
  courses: SchoolCourse[]
  /** Optional per-term course list (otherwise the catalogue is offered). */
  coursesByTerm: Record<number, SchoolCourse[]>
}

// The existing Academics course catalogue (unchanged).
const CATALOGUE: SchoolCourse[] = [
  { id: 10, courseName: "Algebra I", subject: "Mathematics" },
  { id: 11, courseName: "Algebra II", subject: "Mathematics" },
  { id: 12, courseName: "Biology", subject: "Science" },
  { id: 13, courseName: "Chemistry", subject: "Science" },
  { id: 14, courseName: "English I", subject: "English Language Arts" },
  { id: 15, courseName: "English II", subject: "English Language Arts" },
  { id: 16, courseName: "Art 120: Figures and Shapes", subject: "Fine Arts" },
  { id: 17, courseName: "Art 200: Painting", subject: "Fine Arts" },
  { id: 18, courseName: "U.S. History", subject: "Social Studies" },
  { id: 19, courseName: "World Geography", subject: "Social Studies" },
  { id: 20, courseName: "Physical Education", subject: "Health & PE" },
  { id: 21, courseName: "Computer Science I", subject: "Technology" },
]
const pick = (...ids: number[]) => CATALOGUE.filter((c) => ids.includes(c.id))
/** A catalogue course with the level(s) it is suggested for. */
const suggest = (id: number, ...levels: string[]): SchoolCourse => ({
  ...CATALOGUE.find((c) => c.id === id)!,
  suggestedFor: levels,
})

const levels = (names: string[], notActive: string[] = []): SchoolLevel[] =>
  names.map((name) => ({ name, active: !notActive.includes(name) }))
const HIGH_SCHOOL = ["Grade 9", "Grade 10", "Grade 11", "Grade 12"]

type Setup = Pick<SystemSchool, "levels" | "courses"> &
  Partial<Pick<SystemSchool, "coursesByTerm">> & {
    terms: Omit<SchoolTerm, "school">[]
  }

// Demo academic setup per school id. Schools not listed have no term yet.
// Part B demo: Roosevelt High School's current term (4) offers 3 courses
// suggested for Grade 10 + 1 that isn't; Simeon Career Academy has Grade 10
// and Grade 11 set up but NOT active.
const SETUP: Record<string, Setup> = {
  "1": {
    levels: levels(["Grade 3", "Grade 4", "Grade 5"]),
    courses: pick(14, 12, 19),
    terms: [
      { id: 3, term: "2023-2024 School Year - Semester 2", startDate: "01/22/2024", endDate: "05/10/2024" },
      { id: 101, term: "2025-2026 School Year", startDate: "08/20/2025", endDate: "06/05/2026" },
      { id: 102, term: "2026-2027 School Year - Semester 1", startDate: "08/24/2026", endDate: "01/15/2027" },
    ],
  },
  "2": {
    levels: levels(["Grade 6", "Grade 7", "Grade 8"]),
    courses: pick(14, 10, 12, 18, 20),
    terms: [
      { id: 202, term: "2023-2024 School Year", startDate: "08/21/2023", endDate: "06/07/2024" },
      { id: 201, term: "2026-2027 School Year - Trimester 2", startDate: "11/30/2026", endDate: "03/05/2027" },
    ],
  },
  "3": {
    levels: levels(HIGH_SCHOOL),
    courses: CATALOGUE,
    coursesByTerm: {
      4: [
        suggest(15, "Grade 10", "Grade 11"),
        suggest(11, "Grade 10", "Grade 11"),
        suggest(13, "Grade 10", "Grade 11"),
        suggest(17),
      ],
    },
    terms: [
      { id: 1, term: "2024-2025 School Year - Semester 1", startDate: "08/26/2024", endDate: "01/17/2025" },
      { id: 2, term: "2024-2025 School Year - Semester 2", startDate: "01/21/2025", endDate: "05/30/2025" },
      { id: 4, term: "2026-2027 School Year - Semester 1", startDate: "08/24/2026", endDate: "01/15/2027" },
      { id: 5, term: "2026-2027 School Year - Semester 2", startDate: "01/19/2027", endDate: "06/04/2027" },
    ],
  },
  "8": {
    levels: levels(HIGH_SCHOOL, ["Grade 10", "Grade 11"]),
    courses: pick(14, 11, 13, 21),
    coursesByTerm: {
      801: [
        suggest(14, "Grade 9", "Grade 10"),
        suggest(11, "Grade 11", "Grade 12"),
        suggest(13, "Grade 11", "Grade 12"),
        suggest(21, "Grade 12"),
      ],
    },
    terms: [
      { id: 802, term: "2026-2027 School Year - Quarter 1", startDate: "08/24/2026", endDate: "10/30/2026" },
      { id: 801, term: "2026-2027 School Year - Quarter 2", startDate: "11/02/2026", endDate: "01/22/2027" },
    ],
  },
  "9": {
    levels: levels(HIGH_SCHOOL),
    courses: pick(15, 11, 13, 18),
    terms: [
      { id: 901, term: "2026-2027 School Year - Semester 1", startDate: "08/19/2026", endDate: "01/08/2027" },
    ],
  },
}

export const SYSTEM_SCHOOLS: readonly SystemSchool[] = CASE_SCHOOL_ACCOUNTS.map((s) => {
  const setup = SETUP[s.id]
  return {
    ...s,
    levels: setup?.levels ?? [],
    courses: setup?.courses ?? [],
    coursesByTerm: setup?.coursesByTerm ?? {},
    terms: (setup?.terms ?? []).map((t) => ({ ...t, school: s.name })),
  }
})

export function findSchool(id: string): SystemSchool | undefined {
  return SYSTEM_SCHOOLS.find((s) => s.id === id)
}

/** The courses a school offers in a term: the term's own list, else the
 *  school's catalogue. */
export function termCourseList(school: SystemSchool, termId: number): SchoolCourse[] {
  return school.coursesByTerm[termId] ?? school.courses
}

/** Courses of a term suggested for an academic level. */
export function suggestedCourses(
  school: SystemSchool,
  termId: number,
  level: string,
): SchoolCourse[] {
  if (!level) return []
  return termCourseList(school, termId).filter((c) => c.suggestedFor?.includes(level))
}

/** A level is active at a school only when the school has it set up as
 *  active. A level the school doesn't have at all is not active either. */
export function isLevelActive(school: Pick<SystemSchool, "levels">, level: string): boolean {
  return school.levels.some((l) => l.name === level && l.active)
}

/** Ready = the school has at least one academic term. */
export function isSchoolReady(school: Pick<SystemSchool, "terms">): boolean {
  return school.terms.length > 0
}

/** Today as "YYYY-MM-DD" (local). */
export function todayIso(now: Date = new Date()): string {
  return toLocalIso(now)
}

export const termStartIso = (t: SchoolTerm) => mdyToIso(t.startDate)
export const termEndIso = (t: SchoolTerm) => mdyToIso(t.endDate)

/** The school's current term: the one containing today; otherwise the most
 *  recent one that has started; otherwise the first one. Null = no term. */
export function currentTerm(
  school: Pick<SystemSchool, "terms">,
  now: Date = new Date(),
): SchoolTerm | null {
  const today = todayIso(now)
  const sorted = [...school.terms].sort((a, b) => termStartIso(a).localeCompare(termStartIso(b)))
  return (
    sorted.find((t) => termStartIso(t) <= today && today <= termEndIso(t)) ??
    [...sorted].reverse().find((t) => termStartIso(t) <= today) ??
    sorted[0] ??
    null
  )
}

/** Terms of a school that fall in a link period (end open = still active). */
export function termsInPeriod(
  school: Pick<SystemSchool, "terms">,
  startIso: string,
  endIso?: string,
): SchoolTerm[] {
  return [...school.terms]
    .filter((t) => termEndIso(t) >= startIso && (!endIso || termStartIso(t) <= endIso))
    .sort((a, b) => termStartIso(a).localeCompare(termStartIso(b)))
}

/** The school's term just before this one (by start date), if any. */
export function previousTerm(
  school: Pick<SystemSchool, "terms">,
  termId: number,
): SchoolTerm | null {
  const sorted = [...school.terms].sort((a, b) => termStartIso(a).localeCompare(termStartIso(b)))
  const i = sorted.findIndex((t) => t.id === termId)
  return i > 0 ? sorted[i - 1] : null
}

/** "{Term} · MM/DD/YY – MM/DD/YY" */
export function termOptionLabel(t: SchoolTerm): string {
  const short = (mdy: string) => mdy.replace(/^(\d{2}\/\d{2}\/)\d{2}(\d{2})$/, "$1$2")
  return `${t.term} · ${short(t.startDate)} – ${short(t.endDate)}`
}

/** Schools matching a name or ID search (blank → none). */
export function searchSchools(query: string): SystemSchool[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return SYSTEM_SCHOOLS.filter((s) => s.name.toLowerCase().includes(q) || s.id === q)
}

// ─── Admissions school (read only) ──────────────────────────────────────────

export interface AdmissionsSchool {
  school: SystemSchool
  grade: string
  leadId: string
}

// Case Details keeps Case Information (incl. Current/Intended School + Grade)
// only in component state — it starts every lead at "Existing" / "Grade 10"
// and saves nothing, and "Existing" is not a school in the list. So there is
// nothing to read back. PROTOTYPE: the Admissions school + grade per lead is
// recorded here, read-only. Never written by Academics.
const ADMISSIONS_CASE_SCHOOLS: Record<string, { schoolId: string; grade: string }> = {
  // Demo Admission linked to Youth Constituent 1 (Emily Johnson).
  "L-DEMO-20093": { schoolId: "3", grade: "Grade 10" },
}

/** The Grade recorded on the youth's Admissions Case Details (read only) —
 *  the default academic level. Empty when none is recorded. */
export function caseDetailsGradeForYouth(youthId: string): string {
  return admissionsSchoolForYouth(youthId)?.grade ?? ""
}

/** The youth's Admissions Case Information school, via the youth's linked
 *  Admissions record(s). Null when none is recorded or it isn't a known
 *  school. */
export function admissionsSchoolForYouth(youthId: string): AdmissionsSchool | null {
  for (const lead of ALL_LEADS) {
    if (String((lead as { youthConstituentId?: number }).youthConstituentId ?? "") !== youthId)
      continue
    const rec = ADMISSIONS_CASE_SCHOOLS[lead.id]
    const school = rec && findSchool(rec.schoolId)
    if (school) return { school, grade: rec.grade, leadId: lead.id }
  }
  return null
}

// ─── People to notify ───────────────────────────────────────────────────────

export interface NotifyPerson {
  id: string
  name: string
  role: string
}

// The staff directory has no roles yet. PROTOTYPE placeholder roles for the
// existing directory people; anyone not listed shows as "Staff".
const STAFF_ROLES: Record<string, string> = {
  "ecr-001": "ECR Director",
  "staff-maria-rodriguez": "Program Director",
  "staff-dana-whitfield": "Admissions Manager",
  "staff-maria-lopez": "Case Manager",
}

/** Individual staff from the staff directory, ECR Director first. */
export function notifyPeople(): NotifyPerson[] {
  const seen = new Set<string>()
  const people: NotifyPerson[] = []
  for (const s of STAFF_DIRECTORY) {
    if (seen.has(s.id)) continue
    seen.add(s.id)
    const role =
      STAFF_ROLES[s.id] ?? (s.id.startsWith("ecr-") ? "ECR Team" : "Staff")
    people.push({ id: s.id, name: s.name, role })
  }
  const rank = (p: NotifyPerson) => (p.role === "ECR Director" ? 0 : 1)
  return people.sort((a, b) => rank(a) - rank(b))
}

export const formatIsoMdy = (iso?: string) => (iso ? isoToMdy(iso) : "")

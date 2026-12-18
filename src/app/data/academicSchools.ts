// Schools in the system (US 20580) — one shared, read-only module.
//
// Part D1: a school IS a School-role Organization constituent. The list is
// every Organization constituent with role School (the 10 seeded schools +
// any created in the session, e.g. Case Details "+ New School"). Each
// school's academic setup (levels, terms + reporting periods, courses with an
// academic level) comes from schoolSetupStore, keyed by the org's
// Constituent ID; an org with no setup has none ("Setup incomplete").
//
// Academics keys links, courses, report cards and transport on a school id.
// The 10 seeded schools keep ids "1"–"10" (CASE_SCHOOL_ACCOUNTS maps them to
// their org); a school created later uses its Constituent ID as its id.
// Term ids are global numbers (the seed keeps the Part A–C term ids).

import { ALL_LEADS } from "./mockLeadsData"
import { CONSTITUENTS, hasRole, type Constituent } from "./mockConstituents"
import { getSchoolSetup, yearKey, type SchoolSetup } from "./schoolSetupStore"
import { isoToMdy, mdyToIso, toLocalIso } from "../lib/dateFormat"
import { STAFF_DIRECTORY } from "../lib/admissionShadowReportTask"

/** The Case Details school lookup record. */
export interface CaseSchoolAccount {
  id: string
  name: string
  type: string
  level: string
  /** The School Organization constituent (US 20580 Part D1). */
  constituentId: number
}

/** The 10 seeded schools: Academics school id → School Organization. */
export const CASE_SCHOOL_ACCOUNTS: readonly CaseSchoolAccount[] = [
  { id: "1", name: "Lincoln Elementary", type: "Public", level: "Elementary School", constituentId: 9501 },
  { id: "2", name: "Washington Middle School", type: "Public", level: "Middle School", constituentId: 9502 },
  { id: "3", name: "Roosevelt High School", type: "Public", level: "High School", constituentId: 9503 },
  { id: "4", name: "Jefferson Academy", type: "Charter", level: "K-12", constituentId: 9504 },
  { id: "5", name: "St. Mary's School", type: "Private", level: "K-12", constituentId: 9505 },
  { id: "6", name: "Holy Cross Academy", type: "Private", level: "High School", constituentId: 9506 },
  { id: "7", name: "Chicago Public School #42", type: "Public", level: "Elementary School", constituentId: 9507 },
  { id: "8", name: "Simeon Career Academy", type: "Public", level: "High School", constituentId: 9508 },
  { id: "9", name: "De La Salle Institute", type: "Private", level: "High School", constituentId: 9509 },
  { id: "10", name: "Morgan Park High School", type: "Public", level: "High School", constituentId: 9510 },
]

/** Same shape as the academic term the existing Academics pieces use. */
export interface SchoolTerm {
  id: number
  school: string
  /** "{Academic Year} - {Term}" */
  term: string
  /** MM/DD/YYYY */
  startDate: string
  /** MM/DD/YYYY */
  endDate: string
  /** The term's reporting period names (may be empty). */
  reportingPeriods: readonly string[]
  /** The term on its own, e.g. "Semester 1" (Part D2). */
  name?: string
  /** The school year's GPA scale, e.g. 4 (Part D2; default 4.0). */
  gpaScale?: number
  /** The school year's grading codes (Part D2; Final grade choices). */
  gradingCodes?: readonly string[]
}

export interface SchoolCourse {
  id: number
  courseName: string
  subject: string
  /** The academic level the course is for (Part D1). */
  level: string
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
  /** The school's active courses. */
  courses: SchoolCourse[]
}

/** Terms of a setup, labelled "{Academic Year} - {Term}" (each term once). */
function setupTerms(name: string, setup: SchoolSetup): SchoolTerm[] {
  const seen = new Set<number>()
  const terms: SchoolTerm[] = []
  for (const y of setup.years)
    for (const t of setup.termsByYear[yearKey(y.description)] ?? []) {
      if (seen.has(t.id)) continue
      seen.add(t.id)
      terms.push({
        id: t.id,
        school: name,
        term: `${y.description} - ${t.term}`,
        startDate: t.startDate,
        endDate: t.endDate,
        reportingPeriods: t.reportingPeriods,
        name: t.term,
        gpaScale: Number(y.gpaCalculation) > 0 ? Number(y.gpaCalculation) : 4,
        gradingCodes: y.gradingDefaults,
      })
    }
  return terms
}

/** Type / level of schools created in the session ("+ New School"). */
const NEW_SCHOOL_DETAILS = new Map<number, { type: string; level: string }>()

function toSystemSchool(c: Constituent): SystemSchool {
  const acct = CASE_SCHOOL_ACCOUNTS.find((a) => a.constituentId === c.id)
  const setup = getSchoolSetup(c.id)
  const extra = NEW_SCHOOL_DETAILS.get(c.id)
  return {
    id: acct?.id ?? String(c.id),
    name: c.name,
    type: acct?.type ?? extra?.type ?? "",
    level: acct?.level ?? extra?.level ?? "",
    constituentId: c.id,
    terms: setupTerms(c.name, setup),
    levels: setup.levels.map((l) => ({ name: l.academicLevel, active: l.active })),
    courses: setup.courses
      .filter((x) => x.status === "Active")
      .map((x) => ({ id: x.id, courseName: x.courseName, subject: x.subjectArea, level: x.academicLevel })),
  }
}

/** Every School-role Organization constituent: the seeded schools in their
 *  usual order, then any created in the session. */
export function listSystemSchools(): SystemSchool[] {
  const rank = (c: Constituent) => {
    const i = CASE_SCHOOL_ACCOUNTS.findIndex((a) => a.constituentId === c.id)
    return i === -1 ? CASE_SCHOOL_ACCOUNTS.length : i
  }
  return CONSTITUENTS.filter((c) => c.type === "Organization" && hasRole(c, "School"))
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
    .map(({ c }) => toSystemSchool(c))
}

/** A school by its Academics id; undefined when its org no longer exists. */
export function findSchool(id: string): SystemSchool | undefined {
  return listSystemSchools().find((s) => s.id === id)
}

/** Creates a School-role Organization constituent (Case Details "+ New
 *  School"). It shows in Constituents, Academics and Case Details. Not kept
 *  after a refresh (constituents are in-memory). */
export function createSchoolOrg(input: {
  name: string
  type?: string
  level?: string
  phone?: string
  address?: { line1: string; city: string; state: string; zip: string }
  now?: Date
}): SystemSchool {
  const id = Math.max(0, ...CONSTITUENTS.map((c) => c.id)) + 1
  const name = input.name.trim()
  const address = input.address && Object.values(input.address).some((v) => v.trim()) ? input.address : undefined
  CONSTITUENTS.unshift({
    id,
    name,
    orgName: name,
    type: "Organization",
    role: "School",
    status: "Active",
    program: "Education",
    lastUpdated: todayIso(input.now),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    ...(address ? { address } : {}),
  })
  NEW_SCHOOL_DETAILS.set(id, { type: input.type ?? "", level: input.level ?? "" })
  return toSystemSchool(CONSTITUENTS[0])
}

/** The courses a school offers in a term (the school's course list). */
export function termCourseList(school: SystemSchool, _termId?: number): SchoolCourse[] {
  return school.courses
}

/** Courses suggested for an academic level: the school's courses whose
 *  Academic Level is that level. No level → none. */
export function suggestedCourses(
  school: SystemSchool,
  termId: number,
  level: string,
): SchoolCourse[] {
  if (!level) return []
  return termCourseList(school, termId).filter((c) => c.level === level)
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
  return listSystemSchools().filter((s) => s.name.toLowerCase().includes(q) || s.id === q)
}

// ─── Admissions school (read only) ──────────────────────────────────────────

export interface AdmissionsSchool {
  school: SystemSchool
  grade: string
  leadId: string
}

// Case Details keeps Case Information (incl. Current/Intended School + Grade)
// only in component state and saves nothing. PROTOTYPE: the school + grade
// recorded per Admission is here; Case Details starts from it (Part D1) and
// Academics reads it. Never written by Academics.
const ADMISSIONS_CASE_SCHOOLS: Record<string, { schoolId: string; grade: string }> = {
  // Demo Admission linked to Youth Constituent 1 (Emily Johnson).
  "L-DEMO-20093": { schoolId: "3", grade: "Grade 10" },
}

/** The school (name) + grade recorded on an Admission's Case Details; null
 *  when none is recorded or the school no longer exists. On a Youth
 *  Constituent profile (numeric id) it is the youth's linked Admission's. */
export function caseDetailsSchoolForLead(
  leadId: string,
): { schoolName: string; grade: string } | null {
  const rec = ADMISSIONS_CASE_SCHOOLS[leadId]
  const school = rec && findSchool(rec.schoolId)
  if (school) return { schoolName: school.name, grade: rec.grade }
  const viaYouth = /^\d+$/.test(leadId) ? admissionsSchoolForYouth(leadId) : null
  return viaYouth ? { schoolName: viaYouth.school.name, grade: viaYouth.grade } : null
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

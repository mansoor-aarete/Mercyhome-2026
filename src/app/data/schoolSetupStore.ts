// School academic setup (US 20580 Part D1), keyed by the School
// Organization's Constituent ID: academic levels, academic years + terms
// (each term with its reporting periods) and the course catalogue (each
// course with an academic level).
//
// The Organization profile's Education and Vocation tabs (Academic Levels /
// Terms / Courses) edit it; Academics reads it (term selector, level
// options, suggested courses, report-card periods). A School org with no
// saved setup starts empty.
//
// Same pattern as youthSchoolStore: localStorage + useSyncExternalStore,
// all-or-nothing writes, demo seed only while nothing has ever been saved.
// The seed is the academic data Academics used in Parts A–C (same term and
// course ids, so links, courses, report cards and transport stay attached).

import { useSyncExternalStore } from "react"

export const SCHOOL_SETUP_STORAGE_KEY = "mh.schoolSetup.us20580.v1"
const SCHEMA_VERSION = 1

export interface SetupLevel {
  id: number
  academicLevel: string
  nextLevel: string
  graduation: boolean
  active: boolean
}

export interface SetupYear {
  id: number
  /** "2026-2027 School Year" */
  description: string
  termType: string
  gpaCalculation: string
  trackCgpa: boolean
  /** MM/DD/YYYY */
  startDate: string
  /** MM/DD/YYYY */
  endDate: string
  gradingDefaults: string[]
}

export interface SetupTerm {
  id: number
  term: string
  /** MM/DD/YYYY */
  startDate: string
  /** MM/DD/YYYY */
  endDate: string
  reportingPeriods: string[]
}

export interface SetupCourse {
  id: number
  courseName: string
  subjectArea: string
  abilityGroup: string
  /** The academic level the course is for (one of the school's levels). */
  academicLevel: string
  /** MM/DD/YYYY or "" */
  startDate: string
  /** MM/DD/YYYY or "" */
  endDate: string
  status: string
  comments: string
}

export interface SchoolSetup {
  levels: SetupLevel[]
  years: SetupYear[]
  /** Terms per academic year key ("2026-2027", from the description). */
  termsByYear: Record<string, SetupTerm[]>
  courses: SetupCourse[]
}

export const EMPTY_SCHOOL_SETUP: SchoolSetup = Object.freeze({
  levels: [],
  years: [],
  termsByYear: {},
  courses: [],
}) as SchoolSetup

/** "2025-2026 School Year" → "2025-2026" (the Academic Terms view's key). */
export const yearKey = (description: string) => description.split(" ")[0]

interface Persisted {
  version: number
  /** By School Organization Constituent ID. */
  schools: Record<string, SchoolSetup>
}

// ─── Seed ───────────────────────────────────────────────────────────────────

const GRADING = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "D", "F"]

function lvls(names: string[], opts: { notActive?: string[]; graduation?: string } = {}): SetupLevel[] {
  return names.map((name, i) => ({
    id: i + 1,
    academicLevel: name,
    nextLevel: name === opts.graduation ? "Post Secondary" : (names[i + 1] ?? ""),
    graduation: name === opts.graduation,
    active: !(opts.notActive ?? []).includes(name),
  }))
}
const HIGH_SCHOOL = ["Grade 9", "Grade 10", "Grade 11", "Grade 12"]

function year(id: number, first: number, termType: string): SetupYear {
  return {
    id,
    description: `${first}-${first + 1} School Year`,
    termType,
    gpaCalculation: "4.0",
    trackCgpa: true,
    startDate: `07/01/${first}`,
    endDate: `06/30/${first + 1}`,
    gradingDefaults: [...GRADING],
  }
}

const term = (
  id: number,
  name: string,
  startDate: string,
  endDate: string,
  reportingPeriods: string[],
): SetupTerm => ({ id, term: name, startDate, endDate, reportingPeriods })

// The existing Academics course catalogue (ids kept: assigned-course ids and
// report-card grades are built from them).
const CATALOGUE: Record<number, [string, string]> = {
  10: ["Algebra I", "Math"],
  11: ["Algebra II", "Math"],
  12: ["Biology", "Science"],
  13: ["Chemistry", "Science"],
  14: ["English I", "English Language Arts"],
  15: ["English II", "English Language Arts"],
  16: ["Art 120: Figures and Shapes", "Fine Arts"],
  17: ["Art 200: Painting", "Fine Arts"],
  18: ["U.S. History", "Social Studies"],
  19: ["World Geography", "Social Studies"],
  20: ["Physical Education", "Physical Education and/or Health"],
  21: ["Computer Science I", "Elective"],
}
const course = (id: number, academicLevel: string): SetupCourse => ({
  id,
  courseName: CATALOGUE[id][0],
  subjectArea: CATALOGUE[id][1],
  abilityGroup: "Standard",
  academicLevel,
  startDate: "",
  endDate: "",
  status: "Active",
  comments: "",
})

function setup(
  levels: SetupLevel[],
  courses: SetupCourse[],
  years: [SetupYear, SetupTerm[]][] = [],
): SchoolSetup {
  return {
    levels,
    courses,
    // Newest academic year first (the Academic Terms view selects the first).
    years: years.map(([y]) => y).reverse(),
    termsByYear: Object.fromEntries(years.map(([y, t]) => [yearKey(y.description), t])),
  }
}

/** Demo setup per School Organization (Constituent IDs 9501–9510). */
function seededSchools(): Record<string, SchoolSetup> {
  return {
    // Lincoln Elementary
    "9501": setup(
      lvls(["Grade 3", "Grade 4", "Grade 5"]),
      [course(14, "Grade 5"), course(12, "Grade 5"), course(19, "Grade 4"), course(16, "Grade 3"), course(20, "Grade 3")],
      [
        [year(1, 2023, "Semester"), [term(3, "Semester 2", "01/22/2024", "05/10/2024", ["Spring Quarter"])]],
        [year(2, 2025, "Semester"), [term(101, "Full Year", "08/20/2025", "06/05/2026", ["Semester 1 Cumulative", "Annual Cumulative"])]],
        [year(3, 2026, "Semester"), [term(102, "Semester 1", "08/24/2026", "01/15/2027", ["Quarter 1", "Quarter 2"])]],
      ],
    ),
    // Washington Middle School
    "9502": setup(
      lvls(["Grade 6", "Grade 7", "Grade 8"]),
      [course(14, "Grade 8"), course(10, "Grade 8"), course(12, "Grade 7"), course(18, "Grade 7"), course(20, "Grade 6")],
      [
        [year(1, 2023, "Semester"), [term(202, "Full Year", "08/21/2023", "06/07/2024", ["Semester 1 Cumulative", "Annual Cumulative"])]],
        [year(2, 2026, "Trimester"), [term(201, "Trimester 2", "11/30/2026", "03/05/2027", ["Trimester 2", "Annual Cumulative"])]],
      ],
    ),
    // Roosevelt High School
    "9503": setup(
      lvls(HIGH_SCHOOL, { graduation: "Grade 12" }),
      [
        course(15, "Grade 10"),
        course(11, "Grade 10"),
        course(13, "Grade 10"),
        course(17, "Grade 12"),
        course(18, "Grade 11"),
        course(10, "Grade 9"),
      ],
      [
        [
          year(1, 2024, "Semester"),
          [
            term(1, "Semester 1", "08/26/2024", "01/17/2025", ["Quarter 1", "Quarter 2"]),
            term(2, "Semester 2", "01/21/2025", "05/30/2025", ["Semester 2"]),
          ],
        ],
        [
          year(2, 2026, "Semester"),
          [
            term(4, "Semester 1", "08/24/2026", "01/15/2027", ["Period 1", "Period 2"]),
            term(5, "Semester 2", "01/19/2027", "06/04/2027", ["Quarter 3", "Quarter 4"]),
          ],
        ],
      ],
    ),
    // Jefferson Academy
    "9504": setup(
      lvls(["Grade 6", "Grade 7", "Grade 8", "Grade 9"]),
      [course(14, "Grade 9"), course(10, "Grade 8"), course(12, "Grade 8"), course(19, "Grade 7"), course(20, "Grade 6")],
      [[year(1, 2026, "Semester"), [term(401, "Semester 1", "08/24/2026", "01/22/2027", ["Quarter 1", "Quarter 2"])]]],
    ),
    // St. Mary's School
    "9505": setup(
      lvls(["Grade 6", "Grade 7", "Grade 8"]),
      [course(14, "Grade 8"), course(18, "Grade 8"), course(12, "Grade 7"), course(16, "Grade 6")],
      [
        [
          year(1, 2026, "Semester"),
          [term(501, "Semester 1", "08/26/2026", "01/15/2027", ["Quarter 1", "Quarter 2", "Semester 1 Cumulative"])],
        ],
      ],
    ),
    // Holy Cross Academy
    "9506": setup(
      lvls(HIGH_SCHOOL, { graduation: "Grade 12" }),
      [course(14, "Grade 9"), course(15, "Grade 10"), course(13, "Grade 11"), course(18, "Grade 11"), course(21, "Grade 12")],
      [[year(1, 2026, "Quarter"), [term(601, "Quarter 2", "11/02/2026", "01/22/2027", ["Quarter 2", "Semester 1 Cumulative"])]]],
    ),
    // Chicago Public School #42 — no academic year / term yet.
    "9507": setup(lvls(["Grade 1", "Grade 2", "Grade 3"]), [
      course(14, "Grade 3"),
      course(19, "Grade 2"),
      course(16, "Grade 1"),
      course(20, "Grade 1"),
    ]),
    // Simeon Career Academy — Grade 10 and Grade 11 set up but NOT active.
    "9508": setup(
      lvls(HIGH_SCHOOL, { notActive: ["Grade 10", "Grade 11"], graduation: "Grade 12" }),
      [course(14, "Grade 9"), course(11, "Grade 11"), course(13, "Grade 11"), course(21, "Grade 12"), course(20, "Grade 10")],
      [
        [
          year(1, 2026, "Quarter"),
          [
            term(802, "Quarter 1", "08/24/2026", "10/30/2026", ["Quarter 1", "Semester 1 Cumulative"]),
            term(801, "Quarter 2", "11/02/2026", "01/22/2027", ["Period 1", "Period 2"]),
          ],
        ],
      ],
    ),
    // De La Salle Institute
    "9509": setup(
      lvls(HIGH_SCHOOL, { graduation: "Grade 12" }),
      [course(15, "Grade 10"), course(11, "Grade 11"), course(13, "Grade 11"), course(18, "Grade 12"), course(12, "Grade 9")],
      [[year(1, 2026, "Semester"), [term(901, "Semester 1", "08/19/2026", "01/08/2027", ["Quarter 1", "Quarter 2"])]]],
    ),
    // Morgan Park High School — no academic year / term yet.
    "9510": setup(lvls(HIGH_SCHOOL, { graduation: "Grade 12" }), [
      course(14, "Grade 9"),
      course(15, "Grade 10"),
      course(11, "Grade 11"),
      course(18, "Grade 12"),
    ]),
  }
}

const seeded = (): Persisted => ({ version: SCHEMA_VERSION, schools: seededSchools() })

// ─── Validation ─────────────────────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object"
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const isText = (v: unknown): v is string => typeof v === "string"
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

function isLevel(v: unknown): v is SetupLevel {
  return (
    isObj(v) &&
    isNum(v.id) &&
    isText(v.academicLevel) &&
    isText(v.nextLevel) &&
    typeof v.graduation === "boolean" &&
    typeof v.active === "boolean"
  )
}
function isYear(v: unknown): v is SetupYear {
  return (
    isObj(v) &&
    isNum(v.id) &&
    isText(v.description) &&
    isText(v.termType) &&
    isText(v.gpaCalculation) &&
    typeof v.trackCgpa === "boolean" &&
    isText(v.startDate) &&
    isText(v.endDate) &&
    isTextList(v.gradingDefaults)
  )
}
function isTerm(v: unknown): v is SetupTerm {
  return (
    isObj(v) &&
    isNum(v.id) &&
    isText(v.term) &&
    isText(v.startDate) &&
    isText(v.endDate) &&
    isTextList(v.reportingPeriods)
  )
}
function isCourse(v: unknown): v is SetupCourse {
  return (
    isObj(v) &&
    isNum(v.id) &&
    ["courseName", "subjectArea", "abilityGroup", "academicLevel", "startDate", "endDate", "status", "comments"].every(
      (k) => isText(v[k]),
    )
  )
}
function isSetup(v: unknown): v is SchoolSetup {
  return (
    isObj(v) &&
    Array.isArray(v.levels) &&
    v.levels.every(isLevel) &&
    Array.isArray(v.years) &&
    v.years.every(isYear) &&
    isObj(v.termsByYear) &&
    Object.values(v.termsByYear).every((ts) => Array.isArray(ts) && ts.every(isTerm)) &&
    Array.isArray(v.courses) &&
    v.courses.every(isCourse)
  )
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(SCHOOL_SETUP_STORAGE_KEY)
  } catch {
    return { data: seeded(), health: "ok" }
  }
  // Seed only while nothing has ever been saved.
  if (raw === null) return { data: seeded(), health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (p && p.version === SCHEMA_VERSION && isObj(p.schools) && Object.values(p.schools).every(isSetup))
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

export type SchoolSetupsRead =
  | { status: "ok"; schools: Readonly<Record<string, SchoolSetup>> }
  | { status: "error"; message: string }

export const SCHOOL_SETUP_UNREADABLE =
  "Saved school setup can't be read, so it isn't shown or changed. The saved data has been left as it is."
export const SCHOOL_SETUP_SAVE_FAILED =
  "The change couldn't be saved. Nothing was changed. Please try again."

function toRead(): SchoolSetupsRead {
  return health === "ok"
    ? { status: "ok", schools: state.schools }
    : { status: "error", message: SCHOOL_SETUP_UNREADABLE }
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
export function refreshSchoolSetupFromStorage(): void {
  const fresh = load()
  if (fresh.health !== health || JSON.stringify(fresh.data) !== JSON.stringify(state)) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === SCHOOL_SETUP_STORAGE_KEY || e.key === null) refreshSchoolSetupFromStorage()
  })

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(SCHOOL_SETUP_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Read ───────────────────────────────────────────────────────────────────

/** Re-renders on any school setup change. */
export function useSchoolSetups(): SchoolSetupsRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

/** One School org's setup (empty when it has none or storage is unreadable). */
export function getSchoolSetup(constituentId: number | string): SchoolSetup {
  if (health !== "ok") return EMPTY_SCHOOL_SETUP
  return state.schools[String(constituentId)] ?? EMPTY_SCHOOL_SETUP
}

/** Hook form of getSchoolSetup. */
export function useSchoolSetup(constituentId: number | string): SchoolSetup {
  const read = useSchoolSetups()
  return read.status === "ok" ? (read.schools[String(constituentId)] ?? EMPTY_SCHOOL_SETUP) : EMPTY_SCHOOL_SETUP
}

// ─── Write ──────────────────────────────────────────────────────────────────

/** Replaces one School org's setup with `change(current)`. All-or-nothing;
 *  false = nothing was saved (unreadable storage or a failed write). */
export function updateSchoolSetup(
  constituentId: number | string,
  change: (current: SchoolSetup) => SchoolSetup,
): boolean {
  refreshSchoolSetupFromStorage()
  if (health !== "ok") return false
  const key = String(constituentId)
  const next = change(state.schools[key] ?? EMPTY_SCHOOL_SETUP)
  if (!isSetup(next)) return false
  return commit({ ...state, schools: { ...state.schools, [key]: next } })
}

export function __resetSchoolSetupForTest(seed = true): void {
  try {
    window.localStorage.removeItem(SCHOOL_SETUP_STORAGE_KEY)
  } catch {
    // ignore
  }
  health = "ok"
  if (seed) {
    state = seeded()
    publish()
  } else commit({ version: SCHEMA_VERSION, schools: {} })
}

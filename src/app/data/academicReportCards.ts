// Report card data for Academics — moved out of the old Report Cards view
// so the Courses tab's "View grades" (US 20580 Part B, Screen-09) reads the
// SAME report cards the Report Cards tab shows. Report cards are
// per reporting period; a period belongs to one academic term (term ids are
// global, so a term = one school + term; Part D1: the periods come from the
// term's setup). Final grades are keyed by the
// assigned course id. Part C: Academics shows report cards READ ONLY (the
// add/edit screens were removed); this file holds the periods, the demo
// records per youth, and the read helpers. PROTOTYPE data.

export interface FinalGradeEntry {
  grade: string
  creditEarned: string
}

export interface ReportCardRecord {
  reportCardDate: string
  absences: string
  attendanceNotAvailable: boolean
  gpa: string
  schoolCgpa: string
  finalGrades: Record<number, FinalGradeEntry>
}

export interface ReportingPeriod {
  id: number
  period: string
}

/** The default reporting periods of a term that has none set up. */
export const DEFAULT_REPORTING_PERIODS = ["Period 1", "Period 2"] as const

/** A term's reporting periods (Part D1: from the school's Academic Terms
 *  setup; none set up → "Period 1" / "Period 2"). Period id = term id × 10 +
 *  position (1-based), so the Part A–C report cards keep their periods. */
export function reportingPeriodsForTerm(term: {
  id: number
  reportingPeriods?: readonly string[]
}): ReportingPeriod[] {
  const names = term.reportingPeriods?.length ? term.reportingPeriods : DEFAULT_REPORTING_PERIODS
  return names.map((period, i) => ({ id: term.id * 10 + i + 1, period }))
}

/** The existing demo report card (term 2, Semester 2). */
export const INITIAL_REPORT_CARDS: Record<number, ReportCardRecord> = {
  21: {
    reportCardDate: "06/15/2026",
    absences: "4",
    attendanceNotAvailable: false,
    gpa: "3.75",
    schoolCgpa: "3.52",
    finalGrades: {
      4: { grade: "A", creditEarned: "1.0" },
      5: { grade: "B+", creditEarned: "1.0" },
    },
  },
}

/** Assigned-course id for a course of a term's course list: the same course
 *  in the same term always gets the same id, so report-card grades stay with
 *  it (also after it is unassigned and assigned again). */
export const assignedCourseId = (termId: number, courseId: number) => termId * 1000 + courseId

// Roosevelt High School term 4, Period 1: English II, Algebra II, Chemistry.
// Period 2 has no report card yet ("Not entered").
const ROOSEVELT_T4_PERIOD_1: ReportCardRecord = {
  reportCardDate: "10/30/2026",
  absences: "1",
  attendanceNotAvailable: false,
  gpa: "3.33",
  schoolCgpa: "3.28",
  finalGrades: {
    [assignedCourseId(4, 15)]: { grade: "B+", creditEarned: "0.25" },
    [assignedCourseId(4, 11)]: { grade: "A-", creditEarned: "0.25" },
    [assignedCourseId(4, 13)]: { grade: "B", creditEarned: "0.25" },
  },
}

/** Demo report cards per youth (Constituent ID). */
export function initialReportCardsForYouth(
  youthId: string | undefined,
): Record<number, ReportCardRecord> {
  switch (youthId) {
    // Emily Johnson: once Roosevelt High School is linked and its suggested
    // courses assigned, Period 1 grades show in View grades.
    case "1":
      return { 41: ROOSEVELT_T4_PERIOD_1 }
    // Michael Rodriguez: the existing term 2 card + term 4 and term 801.
    case "2":
      return {
        ...INITIAL_REPORT_CARDS,
        41: ROOSEVELT_T4_PERIOD_1,
        8011: {
          reportCardDate: "12/11/2026",
          absences: "0",
          attendanceNotAvailable: false,
          gpa: "3.50",
          schoolCgpa: "3.40",
          finalGrades: {
            [assignedCourseId(801, 14)]: { grade: "A", creditEarned: "0.25" },
            [assignedCourseId(801, 11)]: { grade: "B", creditEarned: "0.25" },
          },
        },
      }
    default:
      return { ...INITIAL_REPORT_CARDS }
  }
}

export interface CourseGradeRow {
  periodId: number
  /** "{Term} · {Period}" */
  label: string
  /** null = no report card grade entered yet */
  grade: string | null
  credit: string | null
}

/** One course's final grade + credit per reporting period of its term, read
 *  from the report cards. Never edited here. */
export function courseGradeRows(
  term: { id: number; term: string; reportingPeriods?: readonly string[] },
  courseId: number,
  cards: Record<number, ReportCardRecord>,
): CourseGradeRow[] {
  return reportingPeriodsForTerm(term).map((p) => {
    const entry = cards[p.id]?.finalGrades[courseId]
    return {
      periodId: p.id,
      label: `${term.term} · ${p.period}`,
      grade: entry?.grade?.trim() ? entry.grade : null,
      credit: entry?.creditEarned?.trim() ? entry.creditEarned : null,
    }
  })
}

// ─── Report Cards tab (US 20580 Part C) — read only ─────────────────────────

export interface PeriodOption {
  id: number
  /** "{Term} · {Period}" */
  label: string
  available: boolean
}

/** The term's reporting periods, each marked Available when it has a report
 *  card. */
export function reportPeriodOptions(
  term: { id: number; term: string; reportingPeriods?: readonly string[] },
  cards: Record<number, ReportCardRecord>,
): PeriodOption[] {
  return reportingPeriodsForTerm(term).map((p) => ({
    id: p.id,
    label: `${term.term} · ${p.period}`,
    available: !!cards[p.id],
  }))
}

/** Default period: the latest one with a report card, else the first. */
export function defaultReportPeriodId(options: readonly PeriodOption[]): number | null {
  return [...options].reverse().find((o) => o.available)?.id ?? options[0]?.id ?? null
}

/** GPA with 2 decimals ("3.5" → "3.50"); text that isn't a number as is. */
export function formatGpa(gpa: string): string {
  const n = Number(gpa)
  return gpa.trim() === "" ? "" : Number.isFinite(n) ? n.toFixed(2) : gpa
}

export interface ReportCardCourseRow {
  courseId: number
  course: string
  grade: string
  credit: string
}

/** One row per course on a report card, named from the youth's assigned
 *  courses (else the term's course list), in that order. */
export function reportCardCourseRows(
  card: ReportCardRecord,
  termId: number,
  assigned: readonly { id: number; courseName: string }[],
  offered: readonly { id: number; courseName: string }[],
): ReportCardCourseRow[] {
  const name = (id: number) =>
    assigned.find((a) => a.id === id)?.courseName ??
    offered.find((c) => assignedCourseId(termId, c.id) === id)?.courseName ??
    `Course ${id}`
  // Assigned order first, then the term's course-list order, then id.
  const order = (id: number) => {
    const i = assigned.findIndex((a) => a.id === id)
    if (i !== -1) return i
    const j = offered.findIndex((c) => assignedCourseId(termId, c.id) === id)
    return j !== -1 ? assigned.length + j : Number.MAX_SAFE_INTEGER
  }
  return Object.entries(card.finalGrades)
    .map(([id, g]) => ({
      courseId: Number(id),
      course: name(Number(id)),
      grade: g.grade,
      credit: g.creditEarned,
    }))
    .sort((a, b) => order(a.courseId) - order(b.courseId))
}

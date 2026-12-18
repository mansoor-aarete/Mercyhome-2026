// Report card data for Academics. Report cards are per reporting period; a
// period belongs to one academic term (term ids are global, so a term = one
// school + term; Part D1: the periods come from the term's setup). Final
// grades are keyed by the assigned course id, so the Courses tab's "View
// grades" (Part B) reads the SAME report cards the Report Cards tab shows.
//
// Part D2: report cards are entered / edited per period on the Report Cards
// tab (saved in reportCardStore) with a required report card document, an
// optional attendance %, and a GPA worked out from the final grades. This
// file holds the record shape, the demo records, and the pure helpers.

export interface FinalGradeEntry {
  grade: string
  creditEarned: string
}

/** The uploaded report card. An upload keeps its file as a data URL; the
 *  demo records point at a sample document built on demand (sampleId). */
export interface ReportCardDocument {
  name: string
  /** Media type: application/pdf, image/png or image/jpeg. */
  type: string
  dataUrl?: string
  sampleId?: string
}

export interface ReportCardRecord {
  /** MM/DD/YYYY */
  reportCardDate: string
  /** Whole number ≥ 0, as text. */
  absences: string
  /** 0–100, as text ("" = not given). */
  attendancePercent?: string
  /** Worked out from the final grades when saved ("" = none gradable). */
  gpa: string
  finalGrades: Record<number, FinalGradeEntry>
  document?: ReportCardDocument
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

/** Assigned-course id for a course of a term's course list: the same course
 *  in the same term always gets the same id, so report-card grades stay with
 *  it (also after it is unassigned and assigned again). */
export const assignedCourseId = (termId: number, courseId: number) => termId * 1000 + courseId

// ─── GPA ────────────────────────────────────────────────────────────────────

// No letter → points mapping exists in the codebase, so the standard 4.0
// scale (A = 4.0 … F = 0.0, ± steps). Codes with no points (Pass, Withdrawn,
// numbers …) don't count towards the GPA.
const GRADE_POINTS: Record<string, number> = {
  "A+": 4.0,
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  "D-": 0.7,
  E: 0.0,
  F: 0.0,
}

/** Final grade choices when the school year has no grading codes set up. */
export const DEFAULT_GRADE_CODES = Object.keys(GRADE_POINTS)

/** GPA from final grades on the year's GPA scale (default 4.0), 2 decimals;
 *  "" when no grade carries points. */
export function gpaFromGrades(grades: readonly string[], scale = 4): string {
  const points = grades.map((g) => GRADE_POINTS[g.trim()]).filter((p): p is number => p !== undefined)
  if (points.length === 0) return ""
  const avg = points.reduce((a, b) => a + b, 0) / points.length
  return ((avg * scale) / 4).toFixed(2)
}

/** GPA with 2 decimals ("3.5" → "3.50"); text that isn't a number as is. */
export function formatGpa(gpa: string): string {
  const n = Number(gpa)
  return gpa.trim() === "" ? "" : Number.isFinite(n) ? n.toFixed(2) : gpa
}

// ─── Demo records ───────────────────────────────────────────────────────────

const SAMPLE = "report-card-sample"
const sampleDoc = (name: string): ReportCardDocument => ({ name, type: "application/pdf", sampleId: SAMPLE })

function card(
  reportCardDate: string,
  absences: string,
  attendancePercent: string,
  grades: [number, string, string][],
  document: ReportCardDocument,
): ReportCardRecord {
  return {
    reportCardDate,
    absences,
    attendancePercent,
    gpa: gpaFromGrades(grades.map(([, g]) => g)),
    finalGrades: Object.fromEntries(grades.map(([id, grade, creditEarned]) => [id, { grade, creditEarned }])),
    document,
  }
}

/** Demo report cards per youth (Constituent ID) → period id → record.
 *  Jaylen Brooks (9401) has none. */
export function seededReportCards(): Record<string, Record<number, ReportCardRecord>> {
  return {
    // Emily Johnson: Roosevelt High School (Admissions school) current term 4,
    // Period 1 — shows once she is linked and the suggested courses are
    // assigned; Lincoln Elementary (past) term 102, both quarters.
    "1": {
      41: card("10/15/2026", "2", "95", [
        [assignedCourseId(4, 15), "B+", "0.25"],
        [assignedCourseId(4, 11), "A-", "0.25"],
        [assignedCourseId(4, 13), "B", "0.25"],
      ], sampleDoc("Roosevelt_Report_Card_Period_1.pdf")),
      1021: card("10/23/2026", "1", "96", [
        [41, "A", "0.5"],
        [42, "B+", "0.5"],
        [43, "A-", "0.5"],
      ], sampleDoc("Lincoln_Report_Card_Quarter_1.pdf")),
      1022: card("12/04/2026", "3", "92", [
        [41, "A-", "0.5"],
        [42, "B", "0.5"],
        [43, "B+", "0.5"],
      ], sampleDoc("Lincoln_Report_Card_Quarter_2.pdf")),
    },
    // Michael Rodriguez: Roosevelt term 2 (Semester 2) and term 4 Period 1;
    // Simeon Career Academy term 801, both periods.
    "2": {
      21: card("06/15/2026", "4", "93", [
        [4, "A", "1.0"],
        [5, "B+", "1.0"],
      ], sampleDoc("Roosevelt_Report_Card_Semester_2.pdf")),
      41: card("10/30/2026", "1", "94", [
        [assignedCourseId(4, 15), "B+", "0.25"],
        [assignedCourseId(4, 11), "A-", "0.25"],
        [assignedCourseId(4, 13), "B", "0.25"],
      ], sampleDoc("Roosevelt_Report_Card_Period_1.pdf")),
      8011: card("12/11/2026", "0", "97", [
        [assignedCourseId(801, 14), "A", "0.25"],
        [assignedCourseId(801, 11), "B", "0.25"],
      ], sampleDoc("Simeon_Report_Card_Period_1.pdf")),
      8012: card("12/18/2026", "1", "91", [
        [assignedCourseId(801, 14), "A-", "0.25"],
        [assignedCourseId(801, 11), "B+", "0.25"],
      ], sampleDoc("Simeon_Report_Card_Period_2.pdf")),
    },
  }
}

// ─── Read helpers ───────────────────────────────────────────────────────────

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

export interface ReportCardPeriodRow {
  periodId: number
  period: string
  /** "{Term} · {Period}", e.g. "Quarter 1 · Period 1" */
  label: string
  /** undefined = Not entered */
  record?: ReportCardRecord
}

/** One row per reporting period of the term (Report Cards table). */
export function reportCardPeriodRows(
  term: { id: number; term: string; name?: string; reportingPeriods?: readonly string[] },
  cards: Record<number, ReportCardRecord>,
): ReportCardPeriodRow[] {
  const termName = term.name ?? term.term.split(" - ").pop() ?? term.term
  return reportingPeriodsForTerm(term).map((p) => ({
    periodId: p.id,
    period: p.period,
    label: `${termName} · ${p.period}`,
    record: cards[p.id],
  }))
}

/** Term attendance = the average Attendance % of the term's entered report
 *  cards, rounded to a whole %; null when none has a value.
 *  BA to confirm attendance source (entered vs. worked out from absences). */
export function termAttendancePercent(rows: readonly ReportCardPeriodRow[]): number | null {
  const values = rows
    .map((r) => r.record?.attendancePercent?.trim() ?? "")
    .filter((v) => v !== "" && Number.isFinite(Number(v)))
    .map(Number)
  if (values.length === 0) return null
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length)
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

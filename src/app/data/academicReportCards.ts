// Report card data for Academics — moved out of YouthReportCardView unchanged
// so the Courses tab's "View grades" (US 20580 Part B, Screen-09) reads the
// SAME report cards the Report Cards tab shows and edits. Report cards are
// per reporting period; a period belongs to one academic term (term ids are
// global, so a term = one school + term). Final grades are keyed by the
// assigned course id. PROTOTYPE: report cards still live in page state, as
// they do today; this file only holds the periods and the demo records.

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

/** Reporting periods per academic term (existing 1–3; Part B demo adds
 *  Roosevelt High School term 4 and Simeon Career Academy term 801). */
export const REPORTING_PERIODS_BY_TERM: Record<number, ReportingPeriod[]> = {
  1: [{ id: 11, period: "Quarter 1" }, { id: 12, period: "Quarter 2" }],
  2: [{ id: 21, period: "Semester 2" }],
  3: [{ id: 31, period: "Spring Quarter" }],
  4: [{ id: 41, period: "Period 1" }, { id: 42, period: "Period 2" }],
  801: [{ id: 8011, period: "Period 1" }, { id: 8012, period: "Period 2" }],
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
  term: { id: number; term: string },
  courseId: number,
  cards: Record<number, ReportCardRecord>,
): CourseGradeRow[] {
  return (REPORTING_PERIODS_BY_TERM[term.id] ?? []).map((p) => {
    const entry = cards[p.id]?.finalGrades[courseId]
    return {
      periodId: p.id,
      label: `${term.term} · ${p.period}`,
      grade: entry?.grade?.trim() ? entry.grade : null,
      credit: entry?.creditEarned?.trim() ? entry.creditEarned : null,
    }
  })
}

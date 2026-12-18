// @vitest-environment jsdom
// US 20580 Part B data: suggested courses by level, assign per school + term
// (reassign keeps ids, past school refused), course grades read from report
// cards ("Not entered" when missing), level default from Case Details, level
// active/not active, grade & progress saved per school + term, notify once
// per school + level, all-or-nothing writes, Part A data upgraded in place.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  caseDetailsGradeForYouth,
  findSchool,
  isLevelActive,
  suggestedCourses,
  termCourseList,
} from "./academicSchools"
import {
  assignedCourseId,
  courseGradeRows,
  initialReportCardsForYouth,
} from "./academicReportCards"
import {
  __resetYouthSchoolsForTest,
  ALREADY_NOTIFIED,
  assignCourses,
  coursesFor,
  defaultGradeProgress,
  getYouthSchools,
  gradeProgressFor,
  levelItem,
  linkSchools,
  noticeFor,
  notifyMissing,
  notifyMissingTerm,
  refreshYouthSchoolsFromStorage,
  saveGradeProgress,
  YOUTH_SCHOOLS_STORAGE_KEY,
  type GradeProgress,
} from "./youthSchoolStore"

const NOW = new Date(2026, 11, 18, 10, 0)
const ok = () => {
  const r = getYouthSchools()
  if (r.status !== "ok") throw new Error("store unreadable")
  return r
}
const ANGELA = { id: "ecr-001", name: "Angela Kim", role: "ECR Director" }
const roosevelt = findSchool("3")!
const simeon = findSchool("8")!
const term4 = roosevelt.terms.find((t) => t.id === 4)!
const offered = (names: string[]) =>
  termCourseList(roosevelt, 4)
    .filter((c) => names.includes(c.courseName))
    .map((c) => ({ id: c.id, courseName: c.courseName, subject: c.subject }))
const names = (youthId: string, schoolId: string, termId: number) =>
  coursesFor(ok().courses, youthId, schoolId, termId).map((c) => c.courseName)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(NOW)
  __resetYouthSchoolsForTest(true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  __resetYouthSchoolsForTest(true)
})

describe("school levels + suggested courses", () => {
  it("suggests the 3 Grade 10 courses of the 6; level active per school", () => {
    expect(termCourseList(roosevelt, 4).map((c) => c.courseName)).toEqual([
      "English II",
      "Algebra II",
      "Chemistry",
      "Art 200: Painting",
      "U.S. History",
      "Algebra I",
    ])
    expect(suggestedCourses(roosevelt, 4, "Grade 10").map((c) => c.courseName).sort()).toEqual([
      "Algebra II",
      "Chemistry",
      "English II",
    ])
    expect(suggestedCourses(roosevelt, 4, "")).toEqual([])
    // Other terms offer the school's catalogue.
    expect(termCourseList(roosevelt, 1)).toBe(roosevelt.courses)
    expect(isLevelActive(roosevelt, "Grade 11")).toBe(true)
    expect(isLevelActive(simeon, "Grade 11")).toBe(false)
    expect(isLevelActive(simeon, "Grade 12")).toBe(true)
    expect(isLevelActive(findSchool("1")!, "Grade 10")).toBe(false) // not a level there
  })

  it("academic level defaults to the Case Details grade", () => {
    expect(caseDetailsGradeForYouth("1")).toBe("Grade 10")
    expect(caseDetailsGradeForYouth("2")).toBe("")
    expect(defaultGradeProgress("Grade 10")).toEqual({
      academicLevel: "Grade 10",
      status: "In Progress",
      graduated: "No",
      matriculation: "",
      postSecondary: "",
      postSecondaryComments: "",
    })
  })
})

describe("assign courses (per youth + school + term)", () => {
  it("saves exactly the ticked courses; reassign keeps ids; other schools/terms untouched", () => {
    expect(linkSchools("1", ["3"], { now: NOW }).ok).toBe(true)
    expect(names("1", "3", 4)).toEqual([])
    const michaelBefore = coursesFor(ok().courses, "2", "3", 4)

    const r = assignCourses({
      youthId: "1",
      schoolId: "3",
      termId: 4,
      courses: offered(["English II", "Algebra II", "Chemistry"]),
    })
    expect(r.ok).toBe(true)
    const first = coursesFor(ok().courses, "1", "3", 4)
    expect(first.map((c) => c.courseName).sort()).toEqual(["Algebra II", "Chemistry", "English II"])
    expect(first.find((c) => c.courseName === "English II")!.id).toBe(assignedCourseId(4, 15))

    // Reassign: Chemistry out, Art 200 in — English II / Algebra II keep ids.
    assignCourses({
      youthId: "1",
      schoolId: "3",
      termId: 4,
      courses: offered(["English II", "Algebra II", "Art 200: Painting"]),
    })
    const second = coursesFor(ok().courses, "1", "3", 4)
    expect(second.map((c) => c.courseName).sort()).toEqual([
      "Algebra II",
      "Art 200: Painting",
      "English II",
    ])
    expect(second.find((c) => c.courseName === "English II")!.id).toBe(
      first.find((c) => c.courseName === "English II")!.id,
    )
    // Michael's Roosevelt term 4 and his Simeon courses are untouched.
    expect(coursesFor(ok().courses, "2", "3", 4)).toEqual(michaelBefore)
    expect(names("2", "8", 801)).toEqual(["English I", "Algebra II"])
  })

  it("refuses an empty selection and a past school; failed save changes nothing", () => {
    expect(linkSchools("1", ["3"], { now: NOW }).ok).toBe(true)
    const before = JSON.stringify(ok())
    expect(assignCourses({ youthId: "1", schoolId: "3", termId: 4, courses: [] })).toEqual({
      ok: false,
      error: "Select at least one course.",
    })
    // Michael's Washington Middle School link has ended → read-only history.
    const past = assignCourses({
      youthId: "2",
      schoolId: "2",
      termId: 202,
      courses: [{ courseName: "Algebra I", subject: "Mathematics" }],
    })
    expect(past.ok).toBe(false)
    expect(JSON.stringify(ok())).toBe(before)

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    const r = assignCourses({ youthId: "1", schoolId: "3", termId: 4, courses: offered(["English II"]) })
    expect(r.ok).toBe(false)
    expect(JSON.stringify(ok())).toBe(before)
  })
})

describe("course grades come from the report cards", () => {
  it("Period 1 B+ / 0.25, Period 2 not entered", () => {
    const cards = initialReportCardsForYouth("1")
    expect(courseGradeRows(term4, assignedCourseId(4, 15), cards)).toEqual([
      {
        periodId: 41,
        label: "2026-2027 School Year - Semester 1 · Period 1",
        grade: "B+",
        credit: "0.25",
      },
      {
        periodId: 42,
        label: "2026-2027 School Year - Semester 1 · Period 2",
        grade: null,
        credit: null,
      },
    ])
    // Term 5's own periods (Quarter 3 / Quarter 4), nothing entered yet.
    expect(courseGradeRows(roosevelt.terms.find((t) => t.id === 5)!, 1, cards).map((r) => [r.periodId, r.grade])).toEqual([
      [51, null],
      [52, null],
    ])
  })
})

describe("grade & progress (per youth + school + term)", () => {
  const value = (p: Partial<GradeProgress>): GradeProgress => ({
    ...defaultGradeProgress("Grade 10"),
    ...p,
  })

  it("saves per school + term; Post Secondary details only with Post Secondary", () => {
    expect(gradeProgressFor(ok().progress, "2", "8", 801)!.academicLevel).toBe("Grade 11")
    const r = saveGradeProgress({
      youthId: "2",
      schoolId: "8",
      termId: 801,
      value: value({
        academicLevel: "Grade 12",
        matriculation: "GED",
        postSecondary: "College",
        postSecondaryComments: "x",
      }),
    })
    expect(r.ok).toBe(true)
    const saved = gradeProgressFor(ok().progress, "2", "8", 801)!
    expect([saved.academicLevel, saved.matriculation, saved.postSecondary, saved.postSecondaryComments]).toEqual([
      "Grade 12",
      "GED",
      "",
      "",
    ])
    // Roosevelt's record is separate.
    expect(gradeProgressFor(ok().progress, "2", "3", 4)!.academicLevel).toBe("Grade 11")

    saveGradeProgress({
      youthId: "2",
      schoolId: "8",
      termId: 801,
      value: value({ matriculation: "Post Secondary", postSecondary: "College", postSecondaryComments: " Fall " }),
    })
    const ps = gradeProgressFor(ok().progress, "2", "8", 801)!
    expect([ps.postSecondary, ps.postSecondaryComments]).toEqual(["College", "Fall"])
  })

  it("refuses a past school and values outside today's lists", () => {
    const before = JSON.stringify(ok())
    expect(saveGradeProgress({ youthId: "2", schoolId: "2", termId: 202, value: value({}) }).ok).toBe(false)
    expect(
      saveGradeProgress({ youthId: "2", schoolId: "3", termId: 4, value: value({ status: "Done" }) }),
    ).toEqual({ ok: false, error: "Choose a value from the list." })
    expect(JSON.stringify(ok())).toBe(before)
  })
})

describe("notify about a level that isn't active", () => {
  it("once per youth + school + level; separate from the missing term", () => {
    const first = notifyMissing({
      youthId: "2",
      youthName: "Michael Rodriguez",
      schoolId: "8",
      missing: levelItem("Grade 11"),
      person: ANGELA,
      now: NOW,
    })
    expect(first.ok).toBe(true)
    if (first.ok) expect(first.value.message).toContain("Grade 11 is not active at Simeon Career Academy.")
    expect(noticeFor(ok().notices, "2", "8", levelItem("Grade 11"))?.personName).toBe("Angela Kim")
    expect(
      notifyMissing({
        youthId: "2",
        youthName: "Michael Rodriguez",
        schoolId: "8",
        missing: levelItem("Grade 11"),
        person: ANGELA,
      }),
    ).toEqual({ ok: false, error: ALREADY_NOTIFIED })
    expect(
      notifyMissing({
        youthId: "2",
        youthName: "Michael Rodriguez",
        schoolId: "8",
        missing: levelItem("Grade 10"),
        person: ANGELA,
      }).ok,
    ).toBe(true)
    expect(
      notifyMissingTerm({ youthId: "2", youthName: "Michael Rodriguez", schoolId: "8", person: ANGELA }).ok,
    ).toBe(true)
    expect(ok().notices).toHaveLength(3)
  })
})

describe("saved Part A data", () => {
  it("is kept and gets the Part B demo records", () => {
    window.localStorage.setItem(
      YOUTH_SCHOOLS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        nextSeq: 9,
        links: [
          {
            id: "YSL-0008",
            youthId: "1",
            schoolId: "3",
            startDate: "2026-12-18",
            status: "Active",
            enrolments: [{ termId: 4, date: "2026-12-18" }],
          },
        ],
        notices: [],
      }),
    )
    refreshYouthSchoolsFromStorage()
    const r = ok()
    expect(r.links.map((l) => l.id)).toEqual(["YSL-0008"])
    expect(coursesFor(r.courses, "2", "3", 4)).toHaveLength(3)
    expect(gradeProgressFor(r.progress, "2", "8", 801)?.academicLevel).toBe("Grade 11")
  })
})

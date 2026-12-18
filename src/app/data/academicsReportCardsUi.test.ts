// @vitest-environment jsdom
// US 20580 Part D2: Report Cards tab — one row per reporting period of the
// selected term (2 defaults when none), Complete vs Not entered (badges +
// actions), Enter blocked without a document then saved → Complete, Edit
// pre-filled, View with the document preview, GPA from the final grades,
// term attendance average / "—", past school + phone = View only, the Enter
// dialog with no courses, and Courses › View grades in sync.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import { __resetYouthSchoolsForTest } from "./youthSchoolStore"
import {
  DEFAULT_GRADE_CODES,
  formatGpa,
  gpaFromGrades,
  reportCardCourseRows,
  reportCardPeriodRows,
  seededReportCards,
  termAttendancePercent,
  type ReportCardRecord,
} from "./academicReportCards"
import {
  REPORT_CARDS_STORAGE_KEY,
  __resetReportCardsForTest,
  getReportCards,
  refreshReportCardsFromStorage,
  saveReportCard,
} from "./reportCardStore"
import { findSchool, termCourseList } from "./academicSchools"

const AcademicsView = YouthAcademicsView as (props: {
  constituentId?: number
  readOnly?: boolean
}) => ReturnType<typeof YouthAcademicsView>

let host: HTMLDivElement
let root: Root
const WIDTH = window.innerWidth

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date(2026, 11, 18, 10, 0))
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  __resetYouthSchoolsForTest(true)
  __resetReportCardsForTest(true)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: WIDTH })
  __resetYouthSchoolsForTest(true)
  __resetReportCardsForTest(true)
})

// ─── Helpers ────────────────────────────────────────────────────────────────

const click = (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  act(() => (el as HTMLElement).click())
}
const byText = (text: string, scope: ParentNode = document.body, sel = "button") =>
  [...scope.querySelectorAll(sel)].find((b) => b.textContent?.trim() === text) as HTMLElement | undefined
const panel = () => host.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement
const dialogs = () => [...document.body.querySelectorAll('[role="dialog"]')] as HTMLElement[]
const dialog = () => dialogs().at(-1) ?? null
const render = (youth: number, readOnly = false) =>
  act(() => root.render(createElement(AcademicsView, { constituentId: youth, readOnly })))
const openSelect = (trigger: Element | null) => {
  expect(trigger).toBeTruthy()
  act(() => {
    ;(trigger as HTMLElement).focus()
    trigger!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  return [...document.body.querySelectorAll('[role="option"]')] as HTMLElement[]
}
const choose = (trigger: Element | null, option: string) =>
  click(openSelect(trigger).find((o) => o.textContent?.trim() === option))
const openTab = (label: string) => {
  const t = [...host.querySelectorAll('[role="tab"]')].find((x) => x.textContent?.startsWith(label))
  expect(t).toBeTruthy()
  act(() => {
    t!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
  })
}
const tableRows = (scope: ParentNode, label?: string) =>
  [...(label ? scope.querySelector(`table[aria-label="${label}"]`) ?? scope : scope).querySelectorAll("tbody tr")].map(
    (tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent),
  )
const reportRows = () => tableRows(panel(), "Report cards · 2026-2027 School Year - Semester 1")
const input = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, text: string) => {
  const el = input(id)
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => {
    set.call(el, text)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const errorsIn = (scope: ParentNode) =>
  [...scope.querySelectorAll('[role="alert"]')].map((e) => e.textContent).filter(Boolean)
const upload = async (name: string, mime: string) => {
  const el = input("report-card-document")
  const file = new File(["%PDF-1.4 sample"], name, { type: mime })
  Object.defineProperty(el, "files", { configurable: true, value: [file] })
  act(() => {
    el.dispatchEvent(new Event("change", { bubbles: true }))
  })
  // FileReader is async.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30))
  })
}

// ─── Data ───────────────────────────────────────────────────────────────────

describe("report card data", () => {
  it("one row per reporting period; 2 defaults when the term has none", () => {
    const roosevelt = findSchool("3")!
    const term4 = roosevelt.terms.find((t) => t.id === 4)!
    const rows = reportCardPeriodRows(term4, seededReportCards()["2"])
    expect(rows.map((r) => [r.periodId, r.label, !!r.record])).toEqual([
      [41, "Semester 1 · Period 1", true],
      [42, "Semester 1 · Period 2", false],
    ])
    const none = { id: 77, term: "2026-2027 School Year - Quarter 1", reportingPeriods: [] }
    expect(reportCardPeriodRows(none, {}).map((r) => [r.periodId, r.label])).toEqual([
      [771, "Quarter 1 · Period 1"],
      [772, "Quarter 1 · Period 2"],
    ])
    // Term name, GPA scale and grading codes come from the school setup.
    expect([term4.name, term4.gpaScale]).toEqual(["Semester 1", 4])
    expect(term4.gradingCodes).toContain("B+")
    expect(DEFAULT_GRADE_CODES.slice(0, 4)).toEqual(["A+", "A", "A-", "B+"])
  })

  it("GPA is worked out from the final grades on the year's scale", () => {
    expect(gpaFromGrades(["B+", "A-", "B"])).toBe("3.33")
    expect(gpaFromGrades(["A", "B"])).toBe("3.50")
    expect(gpaFromGrades(["A", "B+"])).toBe("3.65")
    expect(gpaFromGrades(["A", "F"])).toBe("2.00")
    expect(gpaFromGrades(["A", "Pass"])).toBe("4.00") // no points → not counted
    expect(gpaFromGrades(["A"], 5)).toBe("5.00")
    expect(gpaFromGrades([])).toBe("")
    expect([formatGpa("3.5"), formatGpa(""), formatGpa("n/a")]).toEqual(["3.50", "", "n/a"])
  })

  it("term attendance = average of the entered Attendance %, rounded; null when none", () => {
    const rows = (values: (string | undefined)[]) =>
      values.map((v, i) => ({
        periodId: i,
        period: "",
        label: "",
        record: v === undefined ? undefined : ({ attendancePercent: v } as ReportCardRecord),
      }))
    expect(termAttendancePercent(rows(["95", "96"]))).toBe(96)
    expect(termAttendancePercent(rows(["95", undefined]))).toBe(95)
    expect(termAttendancePercent(rows(["", undefined]))).toBeNull()
    expect(termAttendancePercent([])).toBeNull()
  })

  it("demo data: Emily, Michael, nothing for Jaylen; seeded cards carry a sample document", () => {
    expect(Object.keys(getReportCards("1"))).toEqual(["41", "1021", "1022"])
    expect(Object.keys(getReportCards("2"))).toEqual(["21", "41", "8011", "8012"])
    expect(getReportCards("9401")).toEqual({})
    const emily = getReportCards("1")[41]
    expect([emily.reportCardDate, emily.absences, emily.attendancePercent, emily.gpa]).toEqual([
      "10/15/2026",
      "2",
      "95",
      "3.33",
    ])
    expect(emily.document).toEqual({
      name: "Roosevelt_Report_Card_Period_1.pdf",
      type: "application/pdf",
      sampleId: "report-card-sample",
    })
    // Named from the term's course list when the course isn't assigned.
    const roosevelt = findSchool("3")!
    expect(reportCardCourseRows(emily, 4, [], termCourseList(roosevelt)).map((r) => r.course)).toEqual([
      "English II",
      "Algebra II",
      "Chemistry",
    ])
  })

  it("store: seeds only while nothing is saved; writes are all-or-nothing; unreadable data is left alone", () => {
    __resetReportCardsForTest(false)
    expect(getReportCards("2")).toEqual({})
    __resetReportCardsForTest(true)
    const card = getReportCards("2")[41]
    expect(saveReportCard("2", 42, { ...card, reportCardDate: "01/08/2027" })).toBe(true)
    expect(JSON.parse(localStorage.getItem(REPORT_CARDS_STORAGE_KEY)!).cards["2"]["42"].reportCardDate).toBe(
      "01/08/2027",
    )
    const before = JSON.stringify(getReportCards("2"))
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    expect(saveReportCard("2", 42, { ...card, absences: "9" })).toBe(false)
    expect(JSON.stringify(getReportCards("2"))).toBe(before)
    vi.restoreAllMocks()

    localStorage.setItem(REPORT_CARDS_STORAGE_KEY, "{not json")
    refreshReportCardsFromStorage()
    expect(getReportCards("2")).toEqual({})
    expect(saveReportCard("2", 42, card)).toBe(false)
    expect(localStorage.getItem(REPORT_CARDS_STORAGE_KEY)).toBe("{not json")
  })
})

// ─── Tab ────────────────────────────────────────────────────────────────────

describe("Report Cards tab (Part D2)", () => {
  it("Complete vs Not entered rows: badges, actions, attendance and the GPA note", () => {
    render(2) // Michael — Roosevelt High School, term 4
    openTab("Report Cards")
    expect(panel().textContent).toContain("Attendance: 94%")
    expect(reportRows()).toEqual([
      ["Semester 1 · Period 1", "10/30/2026", "1", "3.33", "Complete", "ViewEdit"],
      ["Semester 1 · Period 2", "—", "—", "—", "Not entered", "Enter"],
    ])
    expect(panel().textContent).toContain("GPA is worked out from the final grades.")
    // The Part C period dropdown and stat cards are gone.
    expect(host.querySelector("#report-card-period")).toBeNull()
    expect(panel().textContent).not.toContain("REPORT CARD DATE")
    expect(panel().textContent).not.toContain("Not available")
  })

  it("Simeon term 801: both periods Complete", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Simeon Career Academy")
    openTab("Report Cards")
    expect(panel().textContent).toContain("Attendance: 94%") // (97 + 91) / 2
    expect(tableRows(panel())).toEqual([
      ["Quarter 2 · Period 1", "12/11/2026", "0", "3.50", "Complete", "ViewEdit"],
      ["Quarter 2 · Period 2", "12/18/2026", "1", "3.50", "Complete", "ViewEdit"],
    ])
  })

  it("Enter is blocked until valid (document required), then saves → Complete; View grades in sync", async () => {
    render(2)
    openTab("Report Cards")
    click(host.querySelector('[aria-label="Enter report card for Semester 1 · Period 2"]'))
    let d = dialog()!
    expect(d.querySelector("h2")!.textContent).toBe("Enter report card")
    expect(d.textContent).toContain("Roosevelt High School · Semester 1 · Period 2")
    expect(input("report-card-period").value).toBe("Semester 1 · Period 2")
    expect(input("report-card-period").readOnly).toBe(true)
    expect(tableRows(d, "Final grades").map((r) => r[0])).toEqual(["English II", "Algebra II", "Chemistry"])
    expect(input("report-card-gpa").value).toBe("—")

    click(byText("Save", d))
    expect(errorsIn(d)).toEqual([
      "Enter the report card date.",
      "Enter absences as a whole number (0 or more).",
      "Upload the report card document.",
      "Select a final grade.",
      "Select a final grade.",
      "Select a final grade.",
    ])
    expect(dialog()).toBe(d)

    type("report-card-date", "01082027")
    type("report-card-absences", "2")
    type("report-card-attendance", "120")
    choose(document.getElementById("report-card-grade-4015"), "A")
    choose(document.getElementById("report-card-grade-4011"), "B+")
    choose(document.getElementById("report-card-grade-4013"), "A-")
    type("report-card-credit-4011", "0.25")
    // GPA is live from the final grades.
    expect(input("report-card-gpa").value).toBe("3.67")
    click(byText("Save", d))
    expect(errorsIn(d)).toEqual(["Enter a number from 0 to 100.", "Upload the report card document."])
    type("report-card-attendance", "90")

    await upload("Roosevelt_P2.pdf", "application/pdf")
    d = dialog()!
    expect(d.textContent).toContain("Roosevelt_P2.pdf")
    expect(byText("Remove", d)).toBeTruthy()
    click(byText("Save", d))
    expect(dialogs()).toHaveLength(0)

    expect(reportRows()[1]).toEqual([
      "Semester 1 · Period 2",
      "01/08/2027",
      "2",
      "3.67",
      "Complete",
      "ViewEdit",
    ])
    expect(panel().textContent).toContain("Attendance: 92%") // (94 + 90) / 2
    const saved = getReportCards("2")[42]
    expect(saved.document!.name).toBe("Roosevelt_P2.pdf")
    expect(saved.document!.dataUrl!.startsWith("data:application/pdf")).toBe(true)
    expect(saved.finalGrades[4011]).toEqual({ grade: "B+", creditEarned: "0.25" })

    // Courses › View grades reads the same report cards.
    openTab("Courses")
    click(host.querySelector('[aria-label="View grades for Algebra II"]'))
    expect(tableRows(dialog()!)).toEqual([
      ["2026-2027 School Year - Semester 1 · Period 1", "A-", "0.25"],
      ["2026-2027 School Year - Semester 1 · Period 2", "B+", "0.25"],
    ])
  })

  it("Edit is pre-filled; the document can be removed (then Save is blocked) and replaced", () => {
    render(2)
    openTab("Report Cards")
    click(host.querySelector('[aria-label="Edit report card for Semester 1 · Period 1"]'))
    const d = dialog()!
    expect(d.querySelector("h2")!.textContent).toBe("Edit report card")
    expect(input("report-card-date").value).toBe("10/30/2026")
    expect(input("report-card-absences").value).toBe("1")
    expect(input("report-card-attendance").value).toBe("94")
    expect(d.textContent).toContain("Roosevelt_Report_Card_Period_1.pdf")
    expect(d.textContent).toContain("Replace")
    expect(
      ["4015", "4011", "4013"].map((id) => document.getElementById(`report-card-grade-${id}`)!.textContent),
    ).toEqual(["B+", "A-", "B"])
    expect(input("report-card-credit-4015").value).toBe("0.25")
    expect(input("report-card-gpa").value).toBe("3.33")

    choose(document.getElementById("report-card-grade-4013"), "A")
    expect(input("report-card-gpa").value).toBe("3.67")
    click(byText("Remove", d))
    expect(d.textContent).not.toContain("Roosevelt_Report_Card_Period_1.pdf")
    click(byText("Save", d))
    expect(errorsIn(d)).toEqual(["Upload the report card document."])
    click(byText("Cancel", d))
    expect(getReportCards("2")[41].finalGrades[4013].grade).toBe("B")
  })

  it("View shows the report card read-only, opens the document preview, and offers Edit", () => {
    const createObjectURL = vi.fn(() => "blob:report-card")
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    render(2)
    openTab("Report Cards")
    click(host.querySelector('[aria-label="View report card for Semester 1 · Period 1"]'))
    const d = dialog()!
    expect(d.querySelector("h2")!.textContent).toBe("Report card")
    const details = [...d.querySelectorAll("dl > div")].map((x) => x.textContent)
    expect(details).toEqual([
      "Reporting periodSemester 1 · Period 1",
      "Report card date10/30/2026",
      "Absences1",
      "Attendance %94%",
      "GPA3.33",
    ])
    expect(tableRows(d)).toEqual([
      ["English II", "B+", "0.25"],
      ["Algebra II", "A-", "0.25"],
      ["Chemistry", "B", "0.25"],
    ])
    expect(d.querySelectorAll("input, textarea")).toHaveLength(0)
    expect(d.textContent).toContain("Roosevelt_Report_Card_Period_1.pdf")
    expect(byText("View document", d)).toBeTruthy()
    expect(byText("Close", d)).toBeTruthy()
    expect(byText("Edit", d)).toBeTruthy()

    click(byText("View document", d))
    const preview = dialog()!
    expect(preview).not.toBe(d)
    const frame = preview.querySelector("iframe")!
    expect(frame.title).toBe("Preview of Roosevelt_Report_Card_Period_1.pdf")
    expect(frame.getAttribute("src")).toBe("blob:report-card")
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    click(byText("Back", preview))
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:report-card")

    click(byText("Edit", dialog()!))
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Edit report card")
  })

  it("past school: View only (Not entered rows have no action); View has no Edit", () => {
    render(1) // Emily — link Roosevelt first, then pick the past Lincoln Elementary
    click(byText("Link this school", host))
    choose(host.querySelector("#academics-school"), "Lincoln Elementary · read-only")
    openTab("Report Cards")
    expect(panel().textContent).toContain("Attendance: 94%") // (96 + 92) / 2
    expect(tableRows(panel())).toEqual([
      ["Semester 1 · Quarter 1", "10/23/2026", "1", "3.67", "Complete", "View"],
      ["Semester 1 · Quarter 2", "12/04/2026", "3", "3.33", "Complete", "View"],
    ])
    click(host.querySelector('[aria-label="View report card for Semester 1 · Quarter 1"]'))
    expect(byText("Edit", dialog()!)).toBeUndefined()
    expect(tableRows(dialog()!)).toEqual([
      ["English I", "A", "0.5"],
      ["Biology", "B+", "0.5"],
      ["World Geography", "A-", "0.5"],
    ])
  })

  it("a term with no courses keeps the table; Enter shows the hint and can't be saved", () => {
    render(1)
    click(byText("Link this school", host)) // Roosevelt, term 4, no courses yet
    openTab("Report Cards")
    expect(panel().textContent).toContain("Attendance: 95%")
    expect(reportRows()).toEqual([
      ["Semester 1 · Period 1", "10/15/2026", "2", "3.33", "Complete", "ViewEdit"],
      ["Semester 1 · Period 2", "—", "—", "—", "Not entered", "Enter"],
    ])
    click(host.querySelector('[aria-label="Enter report card for Semester 1 · Period 2"]'))
    const d = dialog()!
    expect(d.textContent).toContain("No courses assigned yet")
    expect(byText("Save", d)!.hasAttribute("disabled")).toBe(true)
  })

  it("attendance shows — when no report card has one; Jaylen has none", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Washington Middle School · read-only")
    openTab("Report Cards")
    expect(panel().textContent).toContain("Attendance: —")
    expect(tableRows(panel()).every((r) => r[4] === "Not entered" && r[5] === "")).toBe(true)
  })

  it("phone (view only): cards with View only, no Enter / Edit", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 })
    render(2)
    openTab("Report Cards")
    expect(panel().querySelector("table")).toBeNull()
    const cards = [...panel().querySelectorAll("li")]
    expect(cards).toHaveLength(2)
    expect(cards[0].textContent).toContain("Semester 1 · Period 1")
    expect(cards[0].textContent).toContain("10/30/2026")
    expect(cards[0].textContent).toContain("Complete")
    expect([...cards[0].querySelectorAll("button")].map((b) => b.textContent)).toEqual(["View"])
    expect(cards[1].textContent).toContain("Not entered")
    expect(cards[1].querySelectorAll("button")).toHaveLength(0)
    click(cards[0].querySelector("button"))
    expect(byText("Edit", dialog()!)).toBeUndefined()
  })

  it("read-only Academics (readOnly prop): View only", () => {
    render(2, true)
    openTab("Report Cards")
    expect(reportRows().map((r) => r[5])).toEqual(["View", ""])
  })
})

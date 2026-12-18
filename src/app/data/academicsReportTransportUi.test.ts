// @vitest-environment jsdom
// US 20580 Part C: Report Cards tab (read only by reporting period —
// Available / Not available, default period, date / absences / GPA, course
// rows, empty period, no add/edit) and Transportation tab (return after
// departure, save per school + term, Copy from previous term fills without
// saving, link hidden when nothing to copy, "Other" type, past school
// read-only, phone view only).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import { __resetYouthSchoolsForTest } from "./youthSchoolStore"
import {
  assignedCourseId,
  defaultReportPeriodId,
  formatGpa,
  initialReportCardsForYouth,
  reportCardCourseRows,
  reportPeriodOptions,
} from "./academicReportCards"
import { findSchool, previousTerm, termCourseList } from "./academicSchools"
import {
  getCurrentSchoolTransportation,
  TRANSPORTATION_TYPES,
} from "./youthSchoolTransportationStore"

const AcademicsView = YouthAcademicsView as (props: {
  constituentId?: number
  readOnly?: boolean
}) => ReturnType<typeof YouthAcademicsView>

let host: HTMLDivElement
let root: Root
const NOW = new Date(2026, 11, 18, 10, 0)

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(NOW)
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
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  __resetYouthSchoolsForTest(true)
})

const click = (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  act(() => (el as HTMLElement).click())
}
const byText = (text: string, scope: ParentNode = document.body, sel = "button") =>
  [...scope.querySelectorAll(sel)].find((b) => b.textContent?.trim() === text) as HTMLElement | undefined
const panel = () => host.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement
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
  click(openSelect(trigger).find((o) => o.textContent?.includes(option)))
const openTab = (label: string) => {
  const t = [...host.querySelectorAll('[role="tab"]')].find((x) => x.textContent?.startsWith(label))
  expect(t).toBeTruthy()
  act(() => {
    t!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
  })
}
const value = (sel: string) => (host.querySelector(sel) as HTMLInputElement).value
/** Types into a TimeInput and blurs it (TimeInput commits on blur). */
const typeTime = (sel: string, text: string) => {
  const el = host.querySelector(sel) as HTMLInputElement
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => {
    el.focus()
    set.call(el, text)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
  act(() => {
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
}
const tableRows = (scope: ParentNode) =>
  [...scope.querySelectorAll("tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map((td) => td.textContent),
  )

describe("report card helpers", () => {
  it("marks periods Available / Not available, picks the default, formats GPA, names courses", () => {
    const roosevelt = findSchool("3")!
    const term4 = roosevelt.terms.find((t) => t.id === 4)!
    const cards = initialReportCardsForYouth("2")
    const options = reportPeriodOptions(term4, cards)
    expect(options).toEqual([
      { id: 41, label: "2026-2027 School Year - Semester 1 · Period 1", available: true },
      { id: 42, label: "2026-2027 School Year - Semester 1 · Period 2", available: false },
    ])
    expect(defaultReportPeriodId(options)).toBe(41)
    expect(defaultReportPeriodId(options.map((o) => ({ ...o, available: false })))).toBe(41)
    expect(defaultReportPeriodId(options.map((o) => ({ ...o, available: true })))).toBe(42)
    expect([formatGpa("3.5"), formatGpa("3.333"), formatGpa(""), formatGpa("n/a")]).toEqual([
      "3.50",
      "3.33",
      "",
      "n/a",
    ])
    // Named from the term's course list when the course isn't assigned yet.
    expect(
      reportCardCourseRows(cards[41], 4, [], termCourseList(roosevelt, 4)).map((r) => r.course),
    ).toEqual(["English II", "Algebra II", "Chemistry"])
    expect(assignedCourseId(4, 15)).toBe(4015)
    expect(previousTerm(roosevelt, 4)?.id).toBe(2)
    expect(previousTerm(roosevelt, 1)).toBeNull()
  })
})

describe("Report Cards tab (Screens 12–13) — read only", () => {
  it("default period shows date, absences, GPA and course rows; a period without one shows the message", () => {
    render(2) // Michael — Roosevelt High School, term 4
    openTab("Report Cards")
    expect(panel().textContent).toContain(
      "Term: 2026-2027 School Year - Semester 1 · pick a period to view its report card.",
    )
    expect(host.querySelector("#report-card-period")!.textContent).toBe(
      "2026-2027 School Year - Semester 1 · Period 1",
    )
    expect(panel().textContent).toContain("REPORT CARD DATE10/30/2026")
    expect(panel().textContent).toContain("ABSENCES1")
    expect(panel().textContent).toContain("GPA3.33")
    expect(tableRows(panel())).toEqual([
      ["English II", "B+", "0.25"],
      ["Algebra II", "A-", "0.25"],
      ["Chemistry", "B", "0.25"],
    ])
    // No add / edit / delete anywhere in the tab.
    expect([...panel().querySelectorAll("button")].map((b) => b.textContent?.trim())).toEqual([
      "2026-2027 School Year - Semester 1 · Period 1",
    ])
    expect(panel().querySelectorAll("input, textarea")).toHaveLength(0)

    const options = openSelect(host.querySelector("#report-card-period"))
    expect(options.map((o) => o.textContent)).toEqual([
      "2026-2027 School Year - Semester 1 · Period 1Available",
      "2026-2027 School Year - Semester 1 · Period 2Not available",
    ])
    click(options[1])
    expect(panel().textContent).toContain("No report card for this period yet")
    expect(panel().textContent).toContain("It appears here as soon as it is available.")
    expect(panel().querySelector("table")).toBeNull()
  })

  it("another term shows its own report card (the existing Semester 2 card)", () => {
    render(2)
    choose(host.querySelector("#academics-term"), "2024-2025 School Year - Semester 2")
    openTab("Report Cards")
    expect(panel().textContent).toContain("REPORT CARD DATE06/15/2026")
    expect(panel().textContent).toContain("GPA3.75")
    expect(tableRows(panel())).toEqual([
      ["Art 120: Figures and Shapes", "A", "1.0"],
      ["English II", "B+", "1.0"],
    ])
  })

  it("Part B View grades still reads the same report card", () => {
    render(2)
    click(host.querySelector('[aria-label="View grades for Algebra II"]'))
    const d = document.body.querySelector('[role="dialog"]')!
    expect(tableRows(d)[0]).toEqual(["2026-2027 School Year - Semester 1 · Period 1", "A-", "0.25"])
  })
})

describe("Transportation tab (Screen 14)", () => {
  it("Copy from previous term fills without saving; return must be after departure; Save is per school + term", () => {
    render(2) // Roosevelt term 4; term 2 has saved details
    openTab("Transportation")
    expect(panel().textContent).toContain("School transportation · 2026-2027 School Year - Semester 1")
    for (const label of ["EXPECTED DEPARTURE TIME", "EXPECTED RETURN TIME", "TRANSPORTATION TYPE", "NOTES"])
      expect(panel().textContent).toContain(label)
    expect(panel().textContent).toContain("Return time must be after departure time.")
    expect(byText("Save", panel())!.hasAttribute("disabled")).toBe(true)

    click(byText("Copy from previous term", panel()))
    expect(value("#transport-departure-time")).toBe("7:30 AM")
    expect(value("#transport-return-time")).toBe("3:45 PM")
    expect(host.querySelector("#transport-type")!.textContent).toBe("School bus")
    expect(value("#transport-notes")).toBe("Pick-up at the front gate")
    // Nothing saved yet for term 4 (the current term).
    expect(getCurrentSchoolTransportation(2, NOW)).toBeNull()

    // Return ≤ departure blocks Save.
    typeTime("#transport-return-time", "7:00 AM")
    expect(panel().textContent).toContain(
      "Expected School Return Time must be after Expected School Departure Time.",
    )
    expect(byText("Save", panel())!.hasAttribute("disabled")).toBe(true)
    typeTime("#transport-return-time", "4:00 PM")
    expect(byText("Save", panel())!.hasAttribute("disabled")).toBe(false)
    click(byText("Save", panel()))
    expect(getCurrentSchoolTransportation(2, NOW)).toEqual({
      departureTime: "7:30 AM",
      returnTime: "4:00 PM",
      transportationType: "School bus",
      transportationNotes: "Pick-up at the front gate",
    })
    // Simeon Career Academy's current term has its own (empty) details.
    choose(host.querySelector("#academics-school"), "Simeon Career Academy")
    openTab("Transportation")
    expect(value("#transport-departure-time")).toBe("")
  })

  it("hides Copy when the previous term has nothing saved; lists Other", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Simeon Career Academy") // previous term 802: nothing
    openTab("Transportation")
    expect(byText("Copy from previous term", panel())).toBeUndefined()
    const types = openSelect(host.querySelector("#transport-type")).map((o) => o.textContent)
    expect(types).toEqual([...TRANSPORTATION_TYPES])
    expect(types).toContain("Other")
  })

  it("past school: fields read-only, no Save / Copy; report cards still viewable", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Washington Middle School")
    openTab("Transportation")
    expect(panel().querySelector("fieldset")!.disabled).toBe(true)
    expect(byText("Save", panel())).toBeUndefined()
    expect(byText("Copy from previous term", panel())).toBeUndefined()
  })

  it("phone (view only): no Save / Copy; report cards viewable", () => {
    render(2, true)
    openTab("Transportation")
    expect(panel().querySelector("fieldset")!.disabled).toBe(true)
    expect(byText("Save", panel())).toBeUndefined()
    expect(byText("Copy from previous term", panel())).toBeUndefined()
    openTab("Report Cards")
    expect(panel().textContent).toContain("REPORT CARD DATE10/30/2026")
  })
})

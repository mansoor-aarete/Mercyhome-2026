// @vitest-environment jsdom
// US 20580 Part B UI: Courses tab (Screens 06–09) and Grade & Matriculation
// tab (Screens 10–11) inside the Part A frame — suggested pre-tick, assign
// saves per school + term, reopen shows the assignment, View grades from the
// report cards, level default from Case Details, not-active warning + notify
// once, past school read-only, phone view only, another school's own data.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import {
  __resetYouthSchoolsForTest,
  coursesFor,
  getYouthSchools,
  gradeProgressFor,
  levelItem,
  linkSchools,
  noticeFor,
} from "./youthSchoolStore"

const AcademicsView = YouthAcademicsView as (props: {
  constituentId?: number
  readOnly?: boolean
}) => ReturnType<typeof YouthAcademicsView>

let host: HTMLDivElement
let root: Root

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
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null
const text = () => host.textContent ?? ""
const render = (youth: number, readOnly = false) =>
  act(() => root.render(createElement(AcademicsView, { constituentId: youth, readOnly })))
const choose = (trigger: Element | null, option: string) => {
  expect(trigger).toBeTruthy()
  act(() => {
    ;(trigger as HTMLElement).focus()
    trigger!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  const opt = [...document.body.querySelectorAll('[role="option"]')].find((o) =>
    o.textContent?.includes(option),
  )
  click(opt)
}
const openTab = (label: string) => {
  const t = [...host.querySelectorAll('[role="tab"]')].find((x) => x.textContent?.startsWith(label))
  expect(t).toBeTruthy()
  act(() => {
    t!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
  })
}
const store = () => {
  const r = getYouthSchools()
  if (r.status !== "ok") throw new Error()
  return r
}
const checked = (scope: ParentNode) =>
  [...scope.querySelectorAll('[role="checkbox"]')]
    .filter((c) => c.getAttribute("aria-checked") === "true")
    .map((c) => c.closest("tr")!.querySelectorAll("td")[1].textContent)
const rowsOf = (label: string) =>
  [...(host.querySelector(`table[aria-label="${label}"]`)?.querySelectorAll("tbody tr") ?? [])].map(
    (tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent),
  )

describe("Courses tab (Screens 06–08)", () => {
  it("no courses → suggested pre-ticked → Assign 3 courses → assigned list; reopen shows the assignment", () => {
    render(1)
    click(byText("Link this school", host)) // Roosevelt High School, current term
    expect(text()).toContain("No courses assigned yet")
    expect(text()).toContain("3 courses are suggested for Grade 10.")

    click(byText("Assign courses", host))
    let d = dialog()!
    expect(d.textContent).toContain("Assign courses")
    expect(d.textContent).toContain(
      "2026-2027 School Year - Semester 1 · Grade 10 courses are already ticked.",
    )
    expect(checked(d)).toEqual(["English II", "Algebra II", "Chemistry"])
    expect(d.querySelector("tbody")!.textContent!.match(/Suggested/g)).toHaveLength(3)
    expect(d.textContent).toContain("Art 200: Painting")
    click(byText("Assign 3 courses", d))
    expect(dialog()).toBeNull()

    expect(text()).toContain("Assigned courses (3)")
    expect(rowsOf("Assigned courses")).toEqual([
      ["English II", "English Language Arts", "View grades"],
      ["Algebra II", "Mathematics", "View grades"],
      ["Chemistry", "Science", "View grades"],
    ])
    // Screen-08 has no Homework link.
    expect(text()).not.toContain("Homework")
    expect(coursesFor(store().courses, "1", "3", 4)).toHaveLength(3)

    // Reopen: the current assignment is ticked; untick all → disabled.
    click(byText("Assign courses", host))
    d = dialog()!
    expect(checked(d)).toEqual(["English II", "Algebra II", "Chemistry"])
    d.querySelectorAll('[role="checkbox"][aria-checked="true"]').forEach((c) => click(c))
    expect(byText("Assign 0 courses", d)!.hasAttribute("disabled")).toBe(true)
    click(byText("Cancel", d))
    expect(coursesFor(store().courses, "1", "3", 4)).toHaveLength(3)
  })
})

describe("View grades (Screen-09)", () => {
  it("reads final grade + credit per reporting period from the report cards", () => {
    render(2) // Michael — Roosevelt High School, term 4, courses assigned
    click(host.querySelector('[aria-label="View grades for English II"]'))
    const d = dialog()!
    expect(d.textContent).toContain("Grades · English II")
    expect(d.textContent).toContain("English Language Arts · 2026-2027 School Year - Semester 1")
    const rows = [...d.querySelectorAll("tbody tr")].map((tr) =>
      [...tr.querySelectorAll("td")].map((td) => td.textContent),
    )
    expect(rows).toEqual([
      ["2026-2027 School Year - Semester 1 · Period 1", "B+", "0.25"],
      ["2026-2027 School Year - Semester 1 · Period 2", "Not entered", "—"],
    ])
    expect(d.textContent).toContain(
      "Grades come from the Report Cards tab and are shown here for reading.",
    )
    expect(d.querySelectorAll("input, [role='combobox']")).toHaveLength(0)
    click(byText("Close", d))
    expect(dialog()).toBeNull()
  })
})

describe("Grade & Matriculation (Screens 10–11)", () => {
  it("level defaults from Case Details; not active → warning + notify once; Save updates the school + term", () => {
    expect(linkSchools("1", ["8"]).ok).toBe(true) // Emily → Simeon Career Academy
    render(1)
    openTab("Grade & Matriculation")
    expect(text()).toContain("Grade and progress")
    expect(text()).toContain("Academic levelGrade 10Not active at this school")
    expect(text()).toContain("StatusIn Progress")
    expect(text()).toContain("GraduatedNo")
    expect(text()).toContain("MatriculationNot set")

    click(byText("Edit", host))
    let d = dialog()!
    expect(d.textContent).toContain("Edit grade and progress")
    expect(d.textContent).toContain("2026-2027 School Year - Quarter 2")
    expect(d.textContent).toContain("From Case Details")
    expect(d.textContent).toContain(
      "Grade 10 is not active at Simeon Career Academy. Pick an active level, or notify someone to activate it.",
    )
    choose(d.querySelector('[aria-label="Choose who to notify about Grade 10 at Simeon Career Academy"]'), "Angela Kim")
    click(byText("Notify", d))
    d = dialog()!
    expect(d.textContent).toContain("Notified Angela Kim on 12/18/2026")
    expect(byText("Notify", d)).toBeUndefined()
    expect(noticeFor(store().notices, "1", "8", levelItem("Grade 10"))?.personName).toBe("Angela Kim")

    // An active level: no warning, no "From Case Details".
    choose(d.querySelector("#grade-progress-level"), "Grade 12")
    d = dialog()!
    expect(d.textContent).not.toContain("is not active at")
    expect(d.textContent).not.toContain("From Case Details")
    choose(d.querySelector("#grade-progress-matriculation"), "GED")
    click(byText("Save", dialog()!))
    expect(dialog()).toBeNull()
    expect(text()).toContain("Academic levelGrade 12")
    expect(text()).not.toContain("Not active at this school")
    expect(text()).toContain("MatriculationGED")
    expect(gradeProgressFor(store().progress, "1", "8", 801)?.academicLevel).toBe("Grade 12")
    // Notified again later → the same record shows; no second request.
    expect(store().notices).toHaveLength(1)
  })

  it("another school shows its own courses and grade & progress", () => {
    render(2)
    expect(rowsOf("Assigned courses").map((r) => r[0])).toEqual(["English II", "Algebra II", "Chemistry"])
    openTab("Grade & Matriculation")
    expect(text()).toContain("Academic levelGrade 11")
    expect(text()).not.toContain("Not active at this school")
    choose(host.querySelector("#academics-school"), "Simeon Career Academy")
    expect(text()).toContain("Academic levelGrade 11Not active at this school")
    openTab("Courses")
    expect(rowsOf("Assigned courses").map((r) => r[0])).toEqual(["English I", "Algebra II"])
    expect(text()).toContain("Assigned courses (2)")
  })
})

describe("read-only", () => {
  it("past school: no Assign courses, no Edit", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Washington Middle School")
    expect(text()).toContain("Assigned courses (3)")
    expect(byText("Assign courses", host)).toBeUndefined()
    openTab("Grade & Matriculation")
    expect(text()).toContain("Academic levelGrade 8")
    expect(byText("Edit", host)).toBeUndefined()
  })

  it("phone (view only): no Assign / Edit / Notify; View grades still opens", () => {
    expect(linkSchools("1", ["8"]).ok).toBe(true)
    render(1, true)
    expect(byText("Assign courses", host)).toBeUndefined()
    openTab("Grade & Matriculation")
    expect(text()).toContain("Not active at this school")
    expect(byText("Edit", host)).toBeUndefined()
    expect(byText("Notify")).toBeUndefined()
    act(() => root.unmount())
    root = createRoot(host)
    render(2, true)
    expect(byText("Assign courses", host)).toBeUndefined()
    click(host.querySelector('[aria-label="View grades for English II"]'))
    expect(dialog()!.textContent).toContain("Grades · English II")
  })
})

// @vitest-environment jsdom
// US 20580 Part A UI: the Academics frame — Screen 01 (Admissions school +
// Link this school), Manage schools (empty / list), Link schools (connected
// schools + search + "Link n schools"), the no-term strip + Notify, school
// switching, a past school read-only, End relationship, and phone view only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import {
  __resetYouthSchoolsForTest,
  getYouthSchools,
  linkSchools,
  youthSchoolLinks,
} from "./youthSchoolStore"

// The component takes optional props (`= {}`), which createElement's typing
// can't match; this is the same component with required props.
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
/** Opens a Radix Select by keyboard and clicks the option with this text. */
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
const links = (youthId: string) => {
  const r = getYouthSchools()
  if (r.status !== "ok") throw new Error()
  return youthSchoolLinks(r.links, youthId)
}

describe("no school linked (Screen 01)", () => {
  it("shows the Admissions school banner and empty state; Link this school opens the frame", () => {
    render(1)
    expect(text()).toContain("Academics")
    expect(text()).toContain("School, courses, grades, report cards and transportation.")
    expect(text()).toContain("School found in Admissions: Roosevelt High School (ID 3) · Grade 10")
    expect(text()).toContain("No school linked yet")
    expect(text()).toContain(
      "Link a school in Manage schools to see its terms, courses, grades and report cards.",
    )
    expect(host.querySelectorAll("button").length).toBeGreaterThanOrEqual(3)
    click(byText("Link this school", host))
    expect(links("1").active.map((l) => [l.schoolId, l.startDate])).toEqual([["3", "2026-12-18"]])
    expect(host.querySelector("#academics-school")!.textContent).toBe("Roosevelt High School")
    expect(host.querySelector("#academics-term")!.textContent).toBe(
      "2026-2027 School Year - Semester 1 · 08/24/26 – 01/15/27",
    )
    expect(text()).toContain("Current term")
    expect(text()).toContain(
      "Choose a school above to see and update its terms, courses, grades, report cards and transportation.",
    )
    const tabs = [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent)
    expect(tabs).toEqual(["Courses", "Grade & Matriculation", "Report Cards", "Transportation"])
  })
})

describe("Manage schools + Link schools", () => {
  it("empty list, past schools, then Link schools with connected schools, search and Link n schools", () => {
    render(1)
    click(byText("Manage schools", host))
    let d = dialog()!
    expect(d.textContent).toContain("Manage schools")
    expect(d.textContent).toContain("Emily Johnson")
    expect(d.textContent).toContain("No schools linked yet")
    expect(d.textContent).toContain("Link one or more schools to start.")
    expect(d.textContent).toContain("Lincoln Elementary")
    expect(d.textContent).toContain("08/20/2025 – 12/04/2026")
    click(byText("Link school", d))
    d = dialog()!
    expect(d.textContent).toContain("Link schools")
    expect(d.textContent).toContain("Select one or more schools.")
    expect(d.textContent).toContain("Already connected to Emily")
    expect(d.textContent).toContain("Roosevelt High School (3)")
    expect(d.textContent).toContain("From Admissions · Intended school")
    expect(d.textContent).toContain("Linked before · ended 12/04/2026")
    expect(d.textContent).toContain("Each selected school will create a relationship with a start date of today (12/18/2026). You can select more than one.")
    // The Admissions school starts ticked.
    expect(byText("Link 1 school", d)).toBeTruthy()
    const search = d.querySelector('input[aria-label="Search schools by name or ID"]') as HTMLInputElement
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
      set.call(search, "Morgan")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(d.textContent).toContain("Morgan Park High School (10)")
    expect(d.textContent).toContain("Setup incomplete")
    expect(d.textContent).toContain("No term set up yet")
    click(d.querySelector("#link-school-10"))
    click(byText("Link 2 schools", d))
    expect(dialog()).toBeNull()
    expect(links("1").active.map((l) => l.schoolId)).toEqual(["3", "10"])
    // Manage schools now lists both as Active; already-active schools aren't offered.
    click(byText("Manage schools", host))
    d = dialog()!
    expect(d.textContent).toContain("Since 12/18/2026")
    expect(d.textContent).toContain(
      "Ending a relationship sets its end date. Courses, grades and report cards stay as read-only history.",
    )
    click(byText("Link school", d))
    d = dialog()!
    expect(d.textContent).toContain("Link another school")
    expect(d.textContent).not.toContain("Roosevelt High School (3)")
  })
})

describe("school with no term (Screens 04/05)", () => {
  it("shows No term yet, the strip and dotted tabs; Notify records once", () => {
    linkSchools("1", ["7"])
    render(1)
    expect(text()).toContain("No term yet")
    expect(host.querySelector("#academics-term")).toBeNull()
    expect(text()).toContain(
      "Chicago Public School #42 has no term yet. Emily is linked and will be enrolled automatically once a term is added. Choose who to notify.",
    )
    expect([...host.querySelectorAll('[role="tab"]')].every((t) => t.textContent?.includes("(no term yet)"))).toBe(true)
    expect(text()).toContain(
      "Courses appear here once the school has a term. Grades, report cards and transportation follow the same rule.",
    )
    expect(byText("Notify", host)!.hasAttribute("disabled")).toBe(true)
    choose(host.querySelector('[aria-label^="Choose who to notify"]'), "Angela Kim · ECR Director")
    click(byText("Notify", host))
    expect(text()).toContain("Notified Angela Kim on 12/18/2026")
    expect(byText("Notify", host)).toBeUndefined()
    const r = getYouthSchools()
    if (r.status !== "ok") throw new Error()
    expect(r.notices).toHaveLength(1)
  })
})

describe("several schools (Screens 15/16)", () => {
  it("the School dropdown switches everything below; past schools are listed read-only", () => {
    render(2)
    expect(host.querySelector("#academics-school")!.textContent).toBe("Roosevelt High School")
    expect(text()).toContain("Chemistry")
    expect(text()).not.toContain("Algebra I ") // term 1 course not shown under term 4
    act(() => {
      const t = host.querySelector("#academics-school") as HTMLElement
      t.focus()
      t.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    const options = [...document.body.querySelectorAll('[role="option"]')].map((o) => o.textContent)
    expect(options).toEqual([
      "Roosevelt High School",
      "Simeon Career Academy",
      "Washington Middle School · read-only",
    ])
    expect(document.body.textContent).toContain("Past schools")
    click([...document.body.querySelectorAll('[role="option"]')][1])
    expect(text()).toContain(
      "Everything below belongs to Simeon Career Academy. Changes here do not affect Roosevelt High School.",
    )
    expect(host.querySelector("#academics-term")!.textContent).toContain("2026-2027 School Year - Quarter 2")
    expect(text()).toContain("English I")
    expect(text()).not.toContain("Chemistry")
    // Term can be changed: Roosevelt's 2024-2025 Semester 1 shows its own courses.
    choose(host.querySelector("#academics-school"), "Roosevelt High School")
    choose(host.querySelector("#academics-term"), "2024-2025 School Year - Semester 1")
    expect(text()).toContain("Algebra I")
    expect(text()).toContain("Biology")
    expect(text()).not.toContain("Current term")
  })

  it("a past school is read-only history (Screen 22)", () => {
    render(2)
    choose(host.querySelector("#academics-school"), "Washington Middle School")
    expect(host.querySelector("#academics-school")!.textContent).toBe("Washington Middle School (past)")
    expect(text()).toContain("Ended")
    expect(text()).toContain(
      "Washington Middle School · 08/21/2023 – 06/07/2024. This is read-only history. Nothing can be edited.",
    )
    expect(byText("Assign Courses", host)).toBeUndefined()
    openTab("Grade & Matriculation")
    expect(byText("Grade Assignment & Matriculation", host)).toBeUndefined()
    openTab("Transportation")
    expect((host.querySelector("fieldset") as HTMLFieldSetElement).disabled).toBe(true)
    expect(byText("Save", host)).toBeUndefined()
  })
})

describe("End relationship (Screens 20/21/17)", () => {
  it("needs a reason; then the school moves to Past schools with a success banner", () => {
    render(2)
    click(byText("Manage schools", host))
    click(document.body.querySelector('[aria-label="End relationship with Simeon Career Academy"]'))
    const d = dialog()!
    expect(d.textContent).toContain("End relationship with Simeon Career Academy?")
    expect(d.textContent).toContain("The relationship ends on the date below.")
    expect((d.querySelector("#end-relationship-date") as HTMLInputElement).value).toBe("12/18/2026")
    expect(d.textContent).toContain("Moving to another school?")
    click(byText("End relationship", d))
    expect(d.textContent).toContain("Select a reason.")
    choose(d.querySelector("#end-relationship-reason"), "Transferred")
    click(byText("End relationship", dialog()!))
    expect(dialog()).toBeNull()
    expect(text()).toContain(
      "Relationship with Simeon Career Academy ended on 12/18/2026. Its records are kept under Past schools in the school list.",
    )
    expect(links("2").past.map((l) => [l.schoolId, l.endReason])).toEqual([
      ["8", "Transferred"],
      ["2", "Graduated"],
    ])
    expect(host.querySelector("#academics-school")!.textContent).toBe("Roosevelt High School")
  })
})

describe("phone (US 20513 view only)", () => {
  it("no Link this school / Manage schools / Notify / edits; switching still works", () => {
    render(1, true)
    expect(text()).toContain("School found in Admissions")
    expect(byText("Link this school", host)).toBeUndefined()
    expect(byText("Manage schools", host)).toBeUndefined()
    act(() => root.unmount())
    root = createRoot(host)
    linkSchools("1", ["7"])
    render(1, true)
    expect(text()).toContain("Choose who to notify.")
    expect(byText("Notify", host)).toBeUndefined()
    act(() => root.unmount())
    root = createRoot(host)
    render(2, true)
    expect(byText("Assign Courses", host)).toBeUndefined()
    choose(host.querySelector("#academics-school"), "Simeon Career Academy")
    expect(text()).toContain("English I")
  })
})

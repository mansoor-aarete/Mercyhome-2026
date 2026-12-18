// @vitest-environment jsdom
// US 20580 fix: the dropdowns inside the Academic Year / Academic Term
// dialogs (School org › Education and Vocation › Academic Terms) are the
// shared ui Select / MultiSelect, so their options can be picked inside the
// modal Dialog: Description + Term Type (Select), Reporting Period and the
// grading codes (MultiSelect, the latter searchable). Esc closes only the list.
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { AcademicTermsView } from "../components/admissions/AcademicTermsView"
import { MultiSelect } from "../components/ui/multi-select"
import { __resetSchoolSetupForTest, getSchoolSetup } from "./schoolSetupStore"

// Optional props (`= {}`) don't match createElement's typing; same component.
const TermsView = AcademicTermsView as (props: { orgId?: number }) => ReturnType<typeof AcademicTermsView>

const SCHOOL = 9510 // Morgan Park High School — no academic years

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
  __resetSchoolSetupForTest(true)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  __resetSchoolSetupForTest(true)
})

const click = (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  act(() => (el as HTMLElement).click())
}
const byText = (text: string, scope: ParentNode = document.body, sel = "button") =>
  [...scope.querySelectorAll(sel)].find((b) => b.textContent?.trim() === text) as HTMLElement | undefined
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null
const keydown = (el: Element, key: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))
  })
const openSelect = (id: string) => {
  const trigger = document.getElementById(id)!
  act(() => trigger.focus())
  keydown(trigger, "Enter")
  return [...document.body.querySelectorAll('[role="option"]')] as HTMLElement[]
}
const choose = (id: string, option: string) =>
  click(openSelect(id).find((o) => o.textContent?.trim() === option))
const openMulti = (id: string) => {
  click(document.getElementById(id))
  return [...document.body.querySelectorAll("[cmdk-item]")] as HTMLElement[]
}
const type = (el: HTMLInputElement, text: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => {
    set.call(el, text)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const byPlaceholder = (scope: ParentNode, placeholder: string, n = 0) =>
  scope.querySelectorAll<HTMLInputElement>(`input[placeholder="${placeholder}"]`)[n]

describe("Academic Year dialog dropdowns (School org with no years)", () => {
  it("Description + Term Type can be picked inside the dialog; Save adds the year", () => {
    expect(getSchoolSetup(SCHOOL).years).toEqual([])
    act(() => root.render(createElement(TermsView, { orgId: SCHOOL })))
    expect(host.textContent).toContain("No Academic Years")
    click(byText("Create New Year", host))
    const d = dialog()!
    expect(d.textContent).toContain("Create New Academic Year")
    expect(document.getElementById("academic-year-description")!.textContent).toBe("Select Academic Year")

    // The list opens inside the Dialog's layer; Esc closes only the list.
    const options = openSelect("academic-year-description")
    expect(options[0].textContent).toBe("2026-2027 School Year")
    keydown(document.body.querySelector('[role="listbox"]')!, "Escape")
    expect(document.body.querySelector('[role="listbox"]')).toBeNull()
    expect(dialog()).toBe(d)

    choose("academic-year-description", "2026-2027 School Year")
    expect(document.getElementById("academic-year-description")!.textContent).toBe("2026-2027 School Year")
    choose("academic-year-term-type", "Semester")
    expect(document.getElementById("academic-year-term-type")!.textContent).toBe("Semester")
    type(byPlaceholder(d, "MM/DD/YYYY", 0), "07/01/2026")
    type(byPlaceholder(d, "MM/DD/YYYY", 1), "06/30/2027")
    click(byText("Select All", d))
    click(byText("Save & Close", d))
    expect(dialog()).toBeNull()

    expect(getSchoolSetup(SCHOOL).years.map((y) => [y.description, y.termType])).toEqual([
      ["2026-2027 School Year", "Semester"],
    ])
    const years = host.querySelector("table")!
    expect(years.textContent).toContain("2026-2027 School Year")
  })

  it("a required dropdown left empty shows its error on the trigger", () => {
    act(() => root.render(createElement(TermsView, { orgId: SCHOOL })))
    click(byText("Create New Year", host))
    click(byText("Save & Close", dialog()!))
    expect(dialog()!.textContent).toContain("Academic Year Description is required")
    expect(document.getElementById("academic-year-description")!.getAttribute("aria-invalid")).toBe("true")
    choose("academic-year-description", "2025-2026 School Year")
    expect(dialog()!.textContent).not.toContain("Academic Year Description is required")
  })
})

describe("Academic Term dialog dropdowns", () => {
  it("Reporting Periods can be picked inside the dialog and are saved with the term", () => {
    act(() => root.render(createElement(TermsView, { orgId: 9503 }))) // Roosevelt
    click(byText("Create New Term", host))
    const d = dialog()!
    expect(d.textContent).toContain("Create New Academic Term")
    const select = d.querySelector("select") as HTMLSelectElement
    act(() => {
      select.value = "Quarter 3"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
    type(byPlaceholder(d, "MM/DD/YYYY", 0), "07/01/2030")
    type(byPlaceholder(d, "MM/DD/YYYY", 1), "09/30/2030")

    const items = openMulti("academic-term-reporting-periods")
    expect(items.map((i) => i.textContent)).toContain("Quarter 3")
    click(items.find((i) => i.textContent === "Quarter 3"))
    click(
      [...document.body.querySelectorAll("[cmdk-item]")].find((i) => i.textContent === "Semester 2 Cumulative"),
    )
    // Esc closes only the list.
    keydown(document.body.querySelector("[cmdk-root]")!, "Escape")
    expect(document.body.querySelector("[cmdk-root]")).toBeNull()
    expect(dialog()).toBe(d)
    expect(document.getElementById("academic-term-reporting-periods")!.textContent).toBe("2 selected")
    expect(d.textContent).toContain("Quarter 3")

    click(byText("Save & Close", d))
    expect(dialog()).toBeNull()
    const year = getSchoolSetup(9503).years[0]
    const saved = Object.values(getSchoolSetup(9503).termsByYear)
      .flat()
      .find((t) => t.startDate === "07/01/2030")
    expect(year).toBeTruthy()
    expect(saved?.term).toBe("Quarter 3")
    expect(saved?.reportingPeriods).toEqual(["Quarter 3", "Semester 2 Cumulative"])
  })
})

describe("ui MultiSelect searchable (additive)", () => {
  it("filters the options as you type; default has no search box", () => {
    let value: string[] = []
    const draw = (searchable: boolean) =>
      act(() =>
        root.render(
          createElement(MultiSelect, {
            id: "ms",
            options: ["A+", "A", "Pass", "Fail"],
            value,
            onValueChange: (v: string[]) => (value = v),
            searchable,
          }),
        ),
      )
    draw(false)
    openMulti("ms")
    expect(document.body.querySelector("[cmdk-input]")).toBeNull()
    keydown(document.body.querySelector("[cmdk-root]")!, "Escape")

    draw(true)
    openMulti("ms")
    const input = document.body.querySelector("[cmdk-input]") as HTMLInputElement
    expect(input).toBeTruthy()
    type(input, "pa")
    expect([...document.body.querySelectorAll("[cmdk-item]")].map((i) => i.textContent)).toEqual(["Pass"])
    click(document.body.querySelector("[cmdk-item]"))
    expect(value).toEqual(["Pass"])
  })
})

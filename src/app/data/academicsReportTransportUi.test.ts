// @vitest-environment jsdom
// US 20580 Part C: Transportation tab (return after departure, save per
// school + term, Copy from previous term fills without saving, link hidden
// when nothing to copy, "Other" type, past school read-only, phone view
// only). The Report Cards tab is covered by academicsReportCardsUi.test.ts
// (Part D2); here only that it stays viewable on a past school / phone.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import { __resetYouthSchoolsForTest } from "./youthSchoolStore"
import { __resetReportCardsForTest } from "./reportCardStore"
import { findSchool, previousTerm } from "./academicSchools"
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
  __resetReportCardsForTest(true)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  __resetYouthSchoolsForTest(true)
  __resetReportCardsForTest(true)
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

describe("transportation helpers", () => {
  it("the previous term is the same school's term before the selected one", () => {
    const roosevelt = findSchool("3")!
    expect(previousTerm(roosevelt, 4)?.id).toBe(2)
    expect(previousTerm(roosevelt, 1)).toBeNull()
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
    // Report cards: the past term's rows stay listed, nothing to enter.
    openTab("Report Cards")
    expect(tableRows(panel()).map((r) => r[4])).toEqual(["Not entered", "Not entered"])
    expect(panel().querySelectorAll("tbody button")).toHaveLength(0)
  })

  it("phone (view only): no Save / Copy; report cards viewable", () => {
    render(2, true)
    openTab("Transportation")
    expect(panel().querySelector("fieldset")!.disabled).toBe(true)
    expect(byText("Save", panel())).toBeUndefined()
    expect(byText("Copy from previous term", panel())).toBeUndefined()
    openTab("Report Cards")
    expect(tableRows(panel())[0]).toEqual([
      "Semester 1 · Period 1",
      "10/30/2026",
      "1",
      "3.33",
      "Complete",
      "View",
    ])
  })
})

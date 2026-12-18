// @vitest-environment jsdom
// US 20580 Part D1: School-role orgs are the school source (listSystemSchools
// incl. a newly created School org), schoolSetupStore seeds + default
// reporting periods, suggested courses by course Academic Level, link →
// "School" relationship row and end → its End Date, View history removed,
// the new link text, Case Details' real school, "Enrolled automatically on".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { readFileSync } from "node:fs"
import { YouthAcademicsView } from "../components/admissions/YouthAcademicsView"
import { RelationshipsSection } from "../components/admissions/RelationshipsSection"
import {
  admissionsSchoolForYouth,
  caseDetailsSchoolForLead,
  CASE_SCHOOL_ACCOUNTS,
  createSchoolOrg,
  currentTerm,
  findSchool,
  isSchoolReady,
  listSystemSchools,
  searchSchools,
  suggestedCourses,
  termEndIso,
  termStartIso,
} from "./academicSchools"
import { CONSTITUENTS, getUniqueRoles, hasRole } from "./mockConstituents"
import {
  __resetSchoolSetupForTest,
  getSchoolSetup,
  SCHOOL_SETUP_STORAGE_KEY,
  updateSchoolSetup,
  yearKey,
} from "./schoolSetupStore"
import { reportingPeriodsForTerm, reportPeriodOptions } from "./academicReportCards"
import {
  __resetConstituentRelationshipsForTest,
  getConstituentRelationships,
} from "./constituentRelationshipStore"
import { __resetYouthSchoolsForTest } from "./youthSchoolStore"

const AcademicsView = YouthAcademicsView as (props: {
  constituentId?: number
  readOnly?: boolean
}) => ReturnType<typeof YouthAcademicsView>
const Relationships = RelationshipsSection as (props: {
  constituentId?: string
}) => ReturnType<typeof RelationshipsSection>

const NOW = new Date(2026, 11, 18, 10, 0)
let host: HTMLDivElement
let root: Root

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
  __resetSchoolSetupForTest(true)
  __resetConstituentRelationshipsForTest(true)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.useRealTimers()
  __resetYouthSchoolsForTest(true)
  __resetSchoolSetupForTest(true)
  __resetConstituentRelationshipsForTest(true)
})

const click = (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  act(() => (el as HTMLElement).click())
}
const byText = (text: string, scope: ParentNode = document.body, sel = "button") =>
  [...scope.querySelectorAll(sel)].find((b) => b.textContent?.trim() === text) as HTMLElement | undefined
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null
const text = () => host.textContent ?? ""
const choose = (trigger: Element | null, option: string) => {
  expect(trigger).toBeTruthy()
  act(() => {
    ;(trigger as HTMLElement).focus()
    trigger!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  click([...document.body.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes(option)))
}
const schoolRows = (youthId: string) =>
  getConstituentRelationships(youthId).map((r) => [r.relatedToName, r.relationship, r.startDate, r.endDate])

describe("listSystemSchools = every School-role Organization", () => {
  it("lists the 10 seeded School orgs (ids 1–10 kept), in Constituents with role School", () => {
    const schools = listSystemSchools()
    expect(schools.map((s) => [s.id, s.name, s.constituentId])).toEqual(
      CASE_SCHOOL_ACCOUNTS.map((a) => [a.id, a.name, a.constituentId]),
    )
    for (const s of schools) {
      const c = CONSTITUENTS.find((x) => x.id === s.constituentId)!
      expect([c.name, c.type, c.role, c.status]).toEqual([s.name, "Organization", "School", "Active"])
      expect(c.phone).toMatch(/^\(\d{3}\) 555-\d{4}$/)
      expect(c.address?.city).toBe("Chicago")
    }
    expect(getUniqueRoles()).toContain("School")
    expect(CONSTITUENTS.filter((c) => hasRole(c, "School")).map((c) => c.id).sort()).toEqual(
      [9501, 9502, 9503, 9504, 9505, 9506, 9507, 9508, 9509, 9510],
    )
  })

  it("a School org created in the session shows in the list, search and Academics; it starts with no setup", () => {
    const before = CONSTITUENTS.length
    const made = createSchoolOrg({ name: "  Lake View Prep  ", type: "Charter", level: "High School", now: NOW })
    try {
      expect(CONSTITUENTS.length).toBe(before + 1)
      const c = CONSTITUENTS[0]
      expect([c.id, c.name, c.type, c.role, c.status]).toEqual([made.constituentId, "Lake View Prep", "Organization", "School", "Active"])
      expect(made.id).toBe(String(c.id))
      expect(listSystemSchools().at(-1)?.name).toBe("Lake View Prep")
      expect(searchSchools("lake view").map((s) => s.id)).toEqual([made.id])
      const s = findSchool(made.id)!
      expect([s.type, s.level, s.levels, s.courses, s.terms]).toEqual(["Charter", "High School", [], [], []])
      expect(isSchoolReady(s)).toBe(false)
    } finally {
      CONSTITUENTS.splice(CONSTITUENTS.indexOf(CONSTITUENTS.find((x) => x.id === made.constituentId)!), 1)
    }
    // Its org gone → the school is gone too (links to it are dropped).
    expect(findSchool(made.id)).toBeUndefined()
  })
})

describe("schoolSetupStore", () => {
  it("seeds every school (≥3 levels, 4–6 courses with a level, a current term with 2–3 periods) except #42 and Morgan Park have no term", () => {
    for (const s of listSystemSchools()) {
      const setup = getSchoolSetup(s.constituentId)
      expect(setup.levels.length).toBeGreaterThanOrEqual(3)
      expect(setup.courses.length).toBeGreaterThanOrEqual(4)
      expect(setup.courses.length).toBeLessThanOrEqual(6)
      const levelNames = setup.levels.map((l) => l.academicLevel)
      for (const c of setup.courses) expect(levelNames).toContain(c.academicLevel)
      if (s.id === "7" || s.id === "10") {
        expect(s.terms).toEqual([])
        continue
      }
      const t = currentTerm(s, NOW)!
      // A term running today (12/18/2026).
      expect(termStartIso(t) <= "2026-12-18" && "2026-12-18" <= termEndIso(t)).toBe(true)
      expect(t.reportingPeriods.length).toBeGreaterThanOrEqual(2)
      expect(t.reportingPeriods.length).toBeLessThanOrEqual(3)
      // Every seeded term has its reporting periods.
      for (const term of s.terms) expect(term.reportingPeriods.length).toBeGreaterThan(0)
    }
    // The Part A–C term ids are kept.
    expect(findSchool("3")!.terms.map((t) => t.id).sort((a, b) => a - b)).toEqual([1, 2, 4, 5])
    expect(findSchool("8")!.terms.map((t) => t.id).sort((a, b) => a - b)).toEqual([801, 802])
  })

  it("a term without reporting periods gets Period 1 / Period 2 (ids kept per term)", () => {
    expect(reportingPeriodsForTerm({ id: 9, reportingPeriods: [] })).toEqual([
      { id: 91, period: "Period 1" },
      { id: 92, period: "Period 2" },
    ])
    expect(reportingPeriodsForTerm({ id: 4, reportingPeriods: ["Period 1", "Period 2"] }).map((p) => p.id)).toEqual([41, 42])
    // Clearing a seeded term's periods → the defaults.
    const ok = updateSchoolSetup(9509, (s) => ({
      ...s,
      termsByYear: Object.fromEntries(
        Object.entries(s.termsByYear).map(([k, ts]) => [k, ts.map((t) => ({ ...t, reportingPeriods: [] }))]),
      ),
    }))
    expect(ok).toBe(true)
    const t = findSchool("9")!.terms[0]
    expect(reportPeriodOptions(t, {}).map((o) => o.label)).toEqual([
      "2026-2027 School Year - Semester 1 · Period 1",
      "2026-2027 School Year - Semester 1 · Period 2",
    ])
  })

  it("seeds only while nothing has been saved; writes are all-or-nothing", () => {
    __resetSchoolSetupForTest(false)
    expect(getSchoolSetup(9503).levels).toEqual([])
    expect(findSchool("3")!.terms).toEqual([])
    __resetSchoolSetupForTest(true)
    const before = JSON.stringify(getSchoolSetup(9503))
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    expect(updateSchoolSetup(9503, (s) => ({ ...s, levels: [] }))).toBe(false)
    expect(JSON.stringify(getSchoolSetup(9503))).toBe(before)
    vi.restoreAllMocks()
    // An Academic Terms change shows in Academics (term selector source).
    expect(
      updateSchoolSetup(9510, (s) => ({
        ...s,
        years: [{ id: 1, description: "2026-2027 School Year", termType: "Semester", gpaCalculation: "4.0", trackCgpa: false, startDate: "07/01/2026", endDate: "06/30/2027", gradingDefaults: ["A"] }],
        termsByYear: { [yearKey("2026-2027 School Year")]: [{ id: 1001, term: "Semester 1", startDate: "08/24/2026", endDate: "01/15/2027", reportingPeriods: [] }] },
      })),
    ).toBe(true)
    expect(findSchool("10")!.terms.map((t) => t.term)).toEqual(["2026-2027 School Year - Semester 1"])
    expect(JSON.parse(window.localStorage.getItem(SCHOOL_SETUP_STORAGE_KEY)!).schools["9510"].termsByYear["2026-2027"]).toHaveLength(1)
  })
})

describe("suggested courses = the school's courses at the youth's level", () => {
  it("filters by the course Academic Level; no level → none", () => {
    const roosevelt = findSchool("3")!
    expect(suggestedCourses(roosevelt, 4, "Grade 10").map((c) => c.courseName)).toEqual(["English II", "Algebra II", "Chemistry"])
    expect(suggestedCourses(roosevelt, 4, "Grade 11").map((c) => c.courseName)).toEqual(["U.S. History"])
    expect(suggestedCourses(roosevelt, 4, "")).toEqual([])
    // A course moved to Grade 11 in Academic Courses is suggested for Grade 11.
    updateSchoolSetup(9503, (s) => ({
      ...s,
      courses: s.courses.map((c) => (c.courseName === "Chemistry" ? { ...c, academicLevel: "Grade 11" } : c)),
    }))
    expect(suggestedCourses(findSchool("3")!, 4, "Grade 11").map((c) => c.courseName)).toEqual(["Chemistry", "U.S. History"])
  })
})

describe("link = relationship", () => {
  it("seeded School rows match the demo schools; Jaylen Brooks has none", () => {
    expect(schoolRows("1")).toEqual([["Lincoln Elementary (9501)", "School", "2025-08-20", "2026-12-04"]])
    expect(schoolRows("2")).toEqual([
      ["Washington Middle School (9502)", "School", "2023-08-21", "2024-06-07"],
      ["Roosevelt High School (9503)", "School", "2024-08-26", ""],
      ["Simeon Career Academy (9508)", "School", "2026-11-02", ""],
    ])
    expect(schoolRows("9401")).toEqual([])
  })

  it("Link schools adds a School row (start = today); End relationship sets its End Date; relinking adds a new row", () => {
    act(() => root.render(createElement(AcademicsView, { constituentId: 1 })))
    click(byText("Manage schools", host))
    click(byText("Link school", dialog()!))
    expect(dialog()!.textContent).toContain(
      "Each selected school will create a relationship with a start date of today (12/18/2026). You can select more than one.",
    )
    click(byText("Link 1 school", dialog()!))
    const row = getConstituentRelationships("1").at(-1)!
    expect(row).toMatchObject({
      relatedTo: "9503",
      relatedToName: "Roosevelt High School (9503)",
      relationship: "School",
      startDate: "2026-12-18",
      endDate: "",
      involvementLevel: "",
      relationshipQuality: "",
      comments: "",
      emergencyContact: false,
      legalGuardian: false,
      eligibleForPass: false,
    })

    // The youth's Relationships tab shows it with the existing rows.
    const relHost = document.createElement("div")
    document.body.appendChild(relHost)
    const relRoot = createRoot(relHost)
    act(() => relRoot.render(createElement(Relationships, { constituentId: "1" })))
    const rowText = [...relHost.querySelector("table")!.querySelectorAll("tbody tr")].map((tr) => tr.textContent ?? "")
    expect(rowText.some((t) => t.startsWith("Roosevelt High School (9503)School12/18/2026—"))).toBe(true)
    expect(rowText.some((t) => t.startsWith("Lincoln Elementary (9501)School08/20/202512/04/2026"))).toBe(true)
    expect(rowText.length).toBe(4) // 2 sample rows + 2 saved rows

    // End relationship → End Date on that row.
    click(byText("Manage schools", host))
    click(document.body.querySelector('[aria-label="End relationship with Roosevelt High School"]'))
    choose(dialog()!.querySelector("#end-relationship-reason"), "Transferred")
    click(byText("End relationship", dialog()!))
    expect(schoolRows("1").at(-1)).toEqual(["Roosevelt High School (9503)", "School", "2026-12-18", "2026-12-18"])
    expect(relHost.textContent).toContain("12/18/2026")

    // Relink → a NEW row; the ended one stays.
    click(byText("Manage schools", host))
    click(byText("Link school", dialog()!))
    click(byText("Link 1 school", dialog()!))
    expect(schoolRows("1").filter((r) => r[0] === "Roosevelt High School (9503)")).toEqual([
      ["Roosevelt High School (9503)", "School", "2026-12-18", "2026-12-18"],
      ["Roosevelt High School (9503)", "School", "2026-12-18", ""],
    ])
    // No reverse row on the school's side.
    expect(getConstituentRelationships("9503")).toEqual([])
    act(() => relRoot.unmount())
    relHost.remove()
  })

  it("Relationships without a constituentId (e.g. Community Care) shows only its own rows", () => {
    act(() => root.render(createElement(Relationships, {})))
    expect(host.textContent).not.toContain("(9501)")
    expect(host.querySelector("table")!.querySelectorAll("tbody tr")).toHaveLength(2) // first table = Relationships
  })
})

describe("Manage schools: past rows have no View history", () => {
  it("name · period · Ended, no action", () => {
    act(() => root.render(createElement(AcademicsView, { constituentId: 2 })))
    click(byText("Manage schools", host))
    const past = document.body.querySelector('table[aria-label="Past schools"]')!
    expect(past.textContent).toBe("Washington Middle School08/21/2023 – 06/07/2024Ended")
    expect(past.querySelectorAll("button")).toHaveLength(0)
    expect(dialog()!.textContent).not.toContain("View history")
    expect(dialog()!.textContent).toContain(
      "Ending a relationship sets its end date. Courses, grades and report cards stay as read-only history.",
    )
  })
})

describe("Admissions › Case Details school", () => {
  it("shows the recorded school (Emily → Roosevelt High School, Grade 10), never 'Existing'; matches Academics", () => {
    expect(caseDetailsSchoolForLead("L-DEMO-20093")).toEqual({ schoolName: "Roosevelt High School", grade: "Grade 10" })
    expect(caseDetailsSchoolForLead("1")).toEqual({ schoolName: "Roosevelt High School", grade: "Grade 10" })
    expect(admissionsSchoolForYouth("1")?.school.name).toBe("Roosevelt High School")
    expect(caseDetailsSchoolForLead("L-NOT-A-LEAD")).toBeNull()
    const src = readFileSync("src/app/components/admissions/LeadDetailView.tsx", "utf8")
    expect(src).not.toContain('currentIntendedSchool: "Existing"')
    expect(src).toContain("caseDetailsSchoolForLead(String(lead.id))?.schoolName")
    const tab = readFileSync("src/app/components/admissions/LeadDetailCaseDetailsTab.tsx", "utf8")
    expect(tab).toContain("listSystemSchools()")
    expect(tab).toContain("createSchoolOrg({")
  })
})

describe('"Enrolled automatically on"', () => {
  it("shows the selected term's enrolment date; hidden for a past school", () => {
    act(() => root.render(createElement(AcademicsView, { constituentId: 2 })))
    expect(host.querySelector("#academics-school")!.textContent).toBe("Roosevelt High School")
    expect(text()).toContain("Enrolled automatically on 08/24/2026")
    choose(host.querySelector("#academics-school"), "Simeon Career Academy")
    expect(text()).toContain("Enrolled automatically on 11/02/2026")
    choose(host.querySelector("#academics-school"), "Washington Middle School")
    expect(text()).toContain("This is read-only history.")
    expect(text()).not.toContain("Enrolled automatically on")
  })
})

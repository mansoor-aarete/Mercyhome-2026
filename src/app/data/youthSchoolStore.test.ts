// @vitest-environment jsdom
// US 20580 Part A: youth ↔ school links — link (today, Active), auto-enrol in
// the current term, no-term school not enrolled, notify once per school +
// missing item, end relationship (date + reason → past), relink after end,
// all-or-nothing writes, seed only while nothing is saved. Plus the shared
// schools module (Case Details list, current term, search, Admissions school).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  admissionsSchoolForYouth,
  CASE_SCHOOL_ACCOUNTS,
  currentTerm,
  findSchool,
  isSchoolReady,
  notifyPeople,
  searchSchools,
  termOptionLabel,
} from "./academicSchools"
import {
  __resetYouthSchoolsForTest,
  ALREADY_NOTIFIED,
  endSchoolRelationship,
  getYouthSchools,
  linkSchools,
  noticeFor,
  notifyMissingTerm,
  refreshYouthSchoolsFromStorage,
  YOUTH_SCHOOLS_STORAGE_KEY,
  youthSchoolLinks,
} from "./youthSchoolStore"

const NOW = new Date(2026, 11, 18, 10, 0)
const ok = () => {
  const r = getYouthSchools()
  if (r.status !== "ok") throw new Error("store unreadable")
  return r
}
const linksOf = (youthId: string) => youthSchoolLinks(ok().links, youthId)
const ANGELA = { id: "ecr-001", name: "Angela Kim", role: "ECR Director" }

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

describe("schools in the system", () => {
  it("is the Case Details school list (same 10 schools, same order)", () => {
    expect(CASE_SCHOOL_ACCOUNTS.map((s) => s.name)).toEqual([
      "Lincoln Elementary",
      "Washington Middle School",
      "Roosevelt High School",
      "Jefferson Academy",
      "St. Mary's School",
      "Holy Cross Academy",
      "Chicago Public School #42",
      "Simeon Career Academy",
      "De La Salle Institute",
      "Morgan Park High School",
    ])
  })

  it("current term by today's date; no term = setup incomplete", () => {
    expect(currentTerm(findSchool("3")!, NOW)!.term).toBe("2026-2027 School Year - Semester 1")
    expect(currentTerm(findSchool("3")!, new Date(2027, 1, 1))!.term).toBe("2026-2027 School Year - Semester 2")
    expect(isSchoolReady(findSchool("4")!)).toBe(true)
    // Chicago Public School #42 has no term (Part D1).
    expect(isSchoolReady(findSchool("7")!)).toBe(false)
    expect(currentTerm(findSchool("7")!, NOW)).toBeNull()
    expect(termOptionLabel(findSchool("8")!.terms.find((t) => t.id === 801)!)).toBe(
      "2026-2027 School Year - Quarter 2 · 11/02/26 – 01/22/27",
    )
  })

  it("search by name or ID; Admissions school read for the linked youth only", () => {
    expect(searchSchools("roos").map((s) => s.name)).toEqual(["Roosevelt High School"])
    expect(searchSchools("8").map((s) => s.name)).toEqual(["Simeon Career Academy"])
    expect(searchSchools("  ")).toEqual([])
    const a = admissionsSchoolForYouth("1")!
    expect([a.school.name, a.grade, a.leadId]).toEqual(["Roosevelt High School", "Grade 10", "L-DEMO-20093"])
    expect(admissionsSchoolForYouth("2")).toBeNull()
  })

  it("people to notify come from the staff directory, ECR Director first", () => {
    const people = notifyPeople()
    expect(people[0]).toEqual(ANGELA)
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length)
  })
})

describe("seed", () => {
  it("Emily: no active school, one ended; Michael: two active + one past", () => {
    expect(linksOf("1").active).toEqual([])
    expect(linksOf("1").past.map((l) => [l.schoolId, l.endDate])).toEqual([["1", "2026-12-04"]])
    expect(linksOf("2").active.map((l) => l.schoolId)).toEqual(["3", "8"])
    expect(linksOf("2").past.map((l) => l.schoolId)).toEqual(["2"])
  })

  it("seeds only while nothing has been saved", () => {
    window.localStorage.setItem(
      YOUTH_SCHOOLS_STORAGE_KEY,
      JSON.stringify({ version: 1, nextSeq: 1, links: [], notices: [] }),
    )
    refreshYouthSchoolsFromStorage()
    expect(ok().links).toEqual([])
    window.localStorage.removeItem(YOUTH_SCHOOLS_STORAGE_KEY)
    refreshYouthSchoolsFromStorage()
    expect(ok().links.length).toBe(4)
  })
})

describe("link", () => {
  it("links with today's date, Active, and enrols in the current term", () => {
    const r = linkSchools("1", ["3"])
    expect(r.ok).toBe(true)
    const l = linksOf("1").active[0]
    expect([l.schoolId, l.startDate, l.status]).toEqual(["3", "2026-12-18", "Active"])
    expect(l.enrolments).toEqual([{ termId: 4, date: "2026-12-18" }])
  })

  it("a school with no term is linked but not enrolled", () => {
    expect(linkSchools("1", ["7"]).ok).toBe(true)
    expect(linksOf("1").active[0].enrolments).toEqual([])
  })

  it("several at once; an already-active school or unknown id saves nothing", () => {
    expect(linkSchools("1", ["3", "9"]).ok).toBe(true)
    expect(linksOf("1").active.map((l) => l.schoolId)).toEqual(["3", "9"])
    const before = JSON.stringify(ok())
    expect(linkSchools("1", ["2", "3"])).toEqual({ ok: false, error: "Roosevelt High School is already linked." })
    expect(linkSchools("1", ["2", "nope"]).ok).toBe(false)
    expect(linkSchools("1", []).ok).toBe(false)
    expect(JSON.stringify(ok())).toBe(before)
  })

  it("all-or-nothing: a failed save changes nothing", () => {
    const before = JSON.stringify(ok())
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    expect(linkSchools("1", ["3"]).ok).toBe(false)
    expect(JSON.stringify(ok())).toBe(before)
  })
})

describe("notify (no term)", () => {
  it("records who/when once per youth + school + missing item", () => {
    linkSchools("1", ["7"])
    const r = notifyMissingTerm({ youthId: "1", youthName: "Emily Johnson", schoolId: "7", person: ANGELA })
    expect(r.ok).toBe(true)
    const n = noticeFor(ok().notices, "1", "7", "term")!
    expect([n.personName, n.personRole, n.missing]).toEqual(["Angela Kim", "ECR Director", "term"])
    expect(n.at.startsWith("2026-12-18")).toBe(true)
    expect(n.message).toContain("Chicago Public School #42")
    expect(n.message).toContain("Emily Johnson")
    expect(n.message).toContain("Missing: academic term")
    const again = notifyMissingTerm({
      youthId: "1",
      youthName: "Emily Johnson",
      schoolId: "7",
      person: { id: "ecr-002", name: "Carlos Vega", role: "ECR Team" },
    })
    expect(again).toEqual({ ok: false, error: ALREADY_NOTIFIED })
    expect(ok().notices).toHaveLength(1)
  })
})

describe("end relationship", () => {
  it("needs a reason and a valid date; then moves to past with date + reason", () => {
    const simeon = linksOf("2").active.find((l) => l.schoolId === "8")!
    expect(endSchoolRelationship(simeon.id, { endDate: "12/18/2026", reason: "" }).ok).toBe(false)
    expect(endSchoolRelationship(simeon.id, { endDate: "13/45/2026", reason: "Moved" }).ok).toBe(false)
    expect(endSchoolRelationship(simeon.id, { endDate: "10/01/2026", reason: "Moved" })).toEqual({
      ok: false,
      error: "The end date can't be before the start date.",
    })
    const r = endSchoolRelationship(simeon.id, { endDate: "12/18/2026", reason: "Transferred" })
    expect(r.ok).toBe(true)
    expect(linksOf("2").active.map((l) => l.schoolId)).toEqual(["3"])
    const ended = linksOf("2").past[0]
    expect([ended.schoolId, ended.endDate, ended.endReason, ended.status]).toEqual([
      "8",
      "2026-12-18",
      "Transferred",
      "Ended",
    ])
    // Records stay: the enrolment history is kept.
    expect(ended.enrolments).toEqual([{ termId: 801, date: "2026-11-02" }])
    expect(endSchoolRelationship(simeon.id, { endDate: "12/18/2026", reason: "Moved" }).ok).toBe(false)
  })

  it("linking a new school after ending one enrols the new school's current term", () => {
    const roosevelt = linksOf("2").active.find((l) => l.schoolId === "3")!
    endSchoolRelationship(roosevelt.id, { endDate: "12/18/2026", reason: "Transferred" })
    expect(linkSchools("2", ["9"]).ok).toBe(true)
    const fresh = linksOf("2").active.find((l) => l.schoolId === "9")!
    expect(fresh.enrolments).toEqual([{ termId: 901, date: "2026-12-18" }])
    // The ended school can be linked again as a new relationship.
    expect(linkSchools("2", ["3"]).ok).toBe(true)
    expect(linksOf("2").past.some((l) => l.id === roosevelt.id)).toBe(true)
  })
})

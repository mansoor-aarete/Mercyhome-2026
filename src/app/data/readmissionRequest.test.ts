// @vitest-environment jsdom
// US 20445: Former Resident Re-Admittance Request — submit outcomes (Yes →
// Submitted + role + task with link, No → Not Recommended only), required
// rules, all-or-nothing, draft visibility, module vs profile lists, and the
// shared Community Care engagement rule.
import { beforeEach, describe, expect, it } from "vitest"
import {
  __resetReadmissionsForTest,
  emptyReadmissionInput,
  getReadmissionRequests,
  getRequest,
  requestsForYouth,
  saveReadmissionDraft,
  sortNewestFirst,
  validateReadmission,
  visibleRequests,
  type ReadmissionInput,
  type ReadmissionRequest,
} from "./readmissionRequestStore"
import {
  __resetRoleOverridesForTest,
  applyRoleOverride,
  roleOverrideDecision,
} from "./constituentRoleOverrideStore"
import { CONSTITUENTS, hasRole } from "./mockConstituents"
import { CURRENT_USER_NAME } from "./mockProgramsData"
import type { PlTask } from "./communityCareTaskStore"
import {
  READMISSION_REQUESTED_ROLE,
  readmissionRequestLink,
  submitReadmissionRequest,
  type ReadmissionSubmitDeps,
} from "../lib/readmissions"
import {
  activeRelationshipsFor,
  lastFinalizedConnectionFor,
  qualifiesForCommunityCare,
} from "../lib/communityCareEngagement"

const YOUTH = "9409" // Tyler Hughes — Youth + Community Care Member, no seed request

const valid = (over: Partial<ReadmissionInput> = {}): ReadmissionInput => ({
  ...emptyReadmissionInput(YOUTH),
  previousStays: [
    { program: "Self-Awareness", moveInDate: "01/10/2022", transitionDate: "06/30/2025" },
  ],
  recommended: "Yes",
  summary: "Guardian is asking for readmission.",
  goals: "Finish school.",
  notifyStaffId: "staff-dana-whitfield",
  notifyStaffName: "Dana Whitfield",
  ...over,
})

/** In-memory task list standing in for Community Care → My Tasks. */
function fakeTasks() {
  let tasks: PlTask[] = []
  const deps: Required<ReadmissionSubmitDeps> = {
    // The real role store.
    addRole: (constituentId) =>
      applyRoleOverride({ constituentId, add: [READMISSION_REQUESTED_ROLE] }),
    addTask: (build) => {
      const t = build(tasks)
      tasks = [...tasks, t]
      return t
    },
    removeTask: (id) => {
      tasks = tasks.filter((t) => t.id !== id)
    },
  }
  return { deps, tasks: () => tasks }
}

const all = (): readonly ReadmissionRequest[] => {
  const r = getReadmissionRequests()
  return r.status === "ok" ? r.requests : []
}
const tyler = () => CONSTITUENTS.find((c) => c.id === 9409)!

beforeEach(() => {
  __resetReadmissionsForTest()
  __resetRoleOverridesForTest()
})

describe("Submit — Recommended: Yes", () => {
  it("saves Submitted, adds the role, creates one task with the link and becomes read-only", () => {
    const { deps, tasks } = fakeTasks()
    const now = new Date(2026, 11, 2, 10, 30)
    const r = submitReadmissionRequest(valid(), undefined, now, deps)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.request.status).toBe("Submitted")
    expect(r.request.submittedBy).toBe(CURRENT_USER_NAME)
    expect(r.request.submittedOn).toBe("12/02/2026")
    expect(getRequest(r.request.id)?.status).toBe("Submitted")

    // Role added; Community Care Member role kept.
    expect(roleOverrideDecision(9409, READMISSION_REQUESTED_ROLE)).toBe(true)
    expect(hasRole(tyler(), READMISSION_REQUESTED_ROLE)).toBe(true)
    expect(hasRole(tyler(), "Community Care Member")).toBe(true)

    // One task for the chosen staff member, linking to the request.
    expect(tasks()).toHaveLength(1)
    const t = tasks()[0]
    expect(t.subject).toBe("Review readmission request: Tyler Hughes")
    expect(t.assignedTo).toBe("Dana Whitfield")
    expect(t.status).toBe("Open")
    expect(t.link).toBe(readmissionRequestLink(r.request.id))
    expect(t.link).toBe(`/community-care/readmissions?request=${r.request.id}`)

    // Read-only: no further edit or submit.
    expect(saveReadmissionDraft(valid(), r.request.id).ok).toBe(false)
    expect(submitReadmissionRequest(valid(), r.request.id, now, deps).ok).toBe(false)
    expect(tasks()).toHaveLength(1)
  })

  it("submits an existing Draft of the current user in place", () => {
    const { deps } = fakeTasks()
    const d = saveReadmissionDraft({ ...emptyReadmissionInput(YOUTH) })
    expect(d.ok).toBe(true)
    if (!d.ok) return
    const r = submitReadmissionRequest(valid(), d.request.id, new Date(), deps)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.request.id).toBe(d.request.id)
    expect(all().filter((x) => x.youthId === YOUTH)).toHaveLength(1)
  })

  it("is all-or-nothing: a role that can't be saved leaves no request and no task", () => {
    const { deps, tasks } = fakeTasks()
    const before = all().length
    const r = submitReadmissionRequest(valid(), undefined, new Date(), {
      ...deps,
      addRole: () => false,
    })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.fieldErrors._form).toMatch(/nothing was saved/)
    expect(all().length).toBe(before)
    expect(tasks()).toHaveLength(0)
    expect(roleOverrideDecision(9409, READMISSION_REQUESTED_ROLE)).toBeUndefined()
  })

  it("is all-or-nothing on a Draft: a failed submit keeps it a Draft", () => {
    const { deps, tasks } = fakeTasks()
    const d = saveReadmissionDraft({ ...emptyReadmissionInput(YOUTH) })
    if (!d.ok) throw new Error("draft not saved")
    const r = submitReadmissionRequest(valid(), d.request.id, new Date(), {
      ...deps,
      addTask: () => {
        throw new Error("task service down")
      },
    })
    expect(r.ok).toBe(false)
    expect(getRequest(d.request.id)?.status).toBe("Draft")
    expect(tasks()).toHaveLength(0)
    expect(roleOverrideDecision(9409, READMISSION_REQUESTED_ROLE)).toBeUndefined()
  })
})

describe("Submit — Recommended: No", () => {
  it("saves Not Recommended with no role, no task and no notify staff", () => {
    const { deps, tasks } = fakeTasks()
    const r = submitReadmissionRequest(
      valid({ recommended: "No", notRecommendedReason: "Not engaged." }),
      undefined,
      new Date(),
      deps,
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.request.status).toBe("Not Recommended")
    expect(r.request.notifyStaffId).toBe("")
    expect(r.task).toBeNull()
    expect(tasks()).toHaveLength(0)
    expect(roleOverrideDecision(9409, READMISSION_REQUESTED_ROLE)).toBeUndefined()
    // Stays in the grid.
    expect(requestsForYouth(visibleRequests(all()), YOUTH)).toHaveLength(1)
  })
})

describe("Validation", () => {
  it("requires an explanation when No", () => {
    const e = validateReadmission(valid({ recommended: "No" }), "submit")
    expect(e.notRecommendedReason).toBeTruthy()
    expect(e.notifyStaffId).toBeUndefined()
  })
  it("requires who to notify when Yes", () => {
    const e = validateReadmission(
      valid({ notifyStaffId: "", notifyStaffName: "" }),
      "submit",
    )
    expect(e.notifyStaffId).toBeTruthy()
  })
  it("requires summary, goals, a recommendation and at least one stay", () => {
    const e = validateReadmission(
      valid({ summary: " ", goals: "", recommended: "", previousStays: [] }),
      "submit",
    )
    expect(e.summary).toBeTruthy()
    expect(e.goals).toBeTruthy()
    expect(e.recommended).toBeTruthy()
    expect(e.previousStays).toBeTruthy()
  })
  it("checks stay dates", () => {
    const e = validateReadmission(
      valid({
        previousStays: [
          { program: "Bosco", moveInDate: "05/01/2024", transitionDate: "01/01/2024" },
        ],
      }),
      "submit",
    )
    expect(e.previousStays).toBeTruthy()
  })
  it("Save Draft needs only the youth", () => {
    expect(validateReadmission(emptyReadmissionInput(""), "draft").youthId).toBe(
      "Youth is required.",
    )
    expect(validateReadmission(emptyReadmissionInput(YOUTH), "draft")).toEqual({})
  })
  it("Submit refuses invalid input and saves nothing", () => {
    const { deps, tasks } = fakeTasks()
    const before = all().length
    const r = submitReadmissionRequest(valid({ summary: "" }), undefined, new Date(), deps)
    expect(r.ok).toBe(false)
    expect(all().length).toBe(before)
    expect(tasks()).toHaveLength(0)
  })
})

describe("Visibility and lists", () => {
  const otherDraft = (): ReadmissionRequest => ({
    ...valid(),
    id: "RR-999999",
    status: "Draft",
    createdBy: "Someone Else",
    createdAt: "",
    updatedAt: "2026-11-30T00:00:00.000Z",
    submittedBy: "",
    submittedOn: "",
  })

  it("shows Drafts only to their author", () => {
    const list = [...all(), otherDraft()]
    const visible = visibleRequests(list)
    expect(visible.some((r) => r.id === "RR-999999")).toBe(false)
    expect(visible.some((r) => r.status === "Draft" && r.createdBy === CURRENT_USER_NAME)).toBe(true)
    expect(visibleRequests(list, "Someone Else").some((r) => r.id === "RR-999999")).toBe(true)
  })

  it("module list = every member's requests; profile list = one member", () => {
    const visible = visibleRequests(all())
    expect(new Set(visible.map((r) => r.youthId)).size).toBeGreaterThan(1)
    const devin = requestsForYouth(visible, "9405")
    expect(devin.length).toBeGreaterThan(0)
    expect(devin.every((r) => r.youthId === "9405")).toBe(true)
  })

  it("seeds a Submitted, a Not Recommended and the current user's Draft", () => {
    const statuses = all().map((r) => r.status)
    expect(statuses).toContain("Submitted")
    expect(statuses).toContain("Not Recommended")
    expect(
      all().some((r) => r.status === "Draft" && r.createdBy === CURRENT_USER_NAME),
    ).toBe(true)
  })

  it("lists newest first (Submitted On, else last updated)", () => {
    const sorted = sortNewestFirst(all())
    expect(sorted[0].id).toBe("RR-000001") // Draft updated 11/28
    expect(sorted[1].submittedOn).toBe("11/25/2026") // US 20446 seed
    expect(sorted[2].submittedOn).toBe("11/20/2026")
    expect(sorted[3].submittedOn).toBe("11/04/2026")
  })

  it("only a Draft's author can save it", () => {
    const seededDraft = all().find((r) => r.status === "Draft")!
    expect(saveReadmissionDraft({ ...seededDraft }, seededDraft.id).ok).toBe(true)
    const submitted = all().find((r) => r.status === "Submitted")!
    expect(saveReadmissionDraft({ ...submitted }, submitted.id).ok).toBe(false)
  })
})

describe("Community Care engagement helper", () => {
  // Reference copy of the rule as CommunityCarePage had it before US 20445.
  const NOT_ENGAGED = new Set([9408, 9406])
  const REL: [string, string][] = [
    ["Housing Coordinator", "Maya Patel"],
    ["Vocation Coach", "Jordan Ellis"],
    ["Care Manager", "Rachel Nguyen"],
    ["Therapist", "Dr. Samuel Brooks"],
  ]
  const LEAD: Record<number, number> = {
    9402: 0, 9405: 3, 9406: 1, 9409: 2, 9407: 0, 9410: 3, 1: 2, 2: 1,
  }
  const refRelationships = (id: number) => {
    if (id % 4 === 0 || NOT_ENGAGED.has(id)) return []
    const start = LEAD[id] ?? id % REL.length
    return Array.from({ length: 1 + (id % 3) }, (_, i) => {
      const [rel, staff] = REL[(start + i) % REL.length]
      return `${staff} (${rel})`
    })
  }
  const TODAY = new Date(2026, 10, 6)
  const DAY = 24 * 60 * 60 * 1000
  const refLast = (id: number) =>
    NOT_ENGAGED.has(id)
      ? new Date(TODAY.getTime() - (200 + (id % 60)) * DAY)
      : new Date(TODAY.getTime() - ((id * 37) % 170) * DAY)
  const refQualifies = (id: number) =>
    refRelationships(id).length > 0 ||
    TODAY.getTime() - refLast(id).getTime() <= 180 * DAY

  it("returns the same results CommunityCarePage showed before", () => {
    for (const c of CONSTITUENTS) {
      expect(activeRelationshipsFor(c.id)).toEqual(refRelationships(c.id))
      expect(lastFinalizedConnectionFor(c.id).getTime()).toBe(refLast(c.id).getTime())
      expect(qualifiesForCommunityCare(c.id)).toBe(refQualifies(c.id))
    }
    expect(qualifiesForCommunityCare(9408)).toBe(false)
    expect(qualifiesForCommunityCare(9406)).toBe(false)
  })
})

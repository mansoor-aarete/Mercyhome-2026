// @vitest-environment jsdom
// US 20446: Readmission decision — Deny / Approve (Attempt 2 on the youth's
// EXISTING Admissions profile, Readmit flag, Clinical Director task), the
// no-linked-profile block, changing a decision (comment + history), closing
// a readmit with the category change (all-or-nothing), the Clinical
// Assessments start choice, the Waitlist youth type and the Connections split.
import { beforeEach, describe, expect, it } from "vitest"
import {
  __resetReadmissionsForTest,
  getRequest,
  type ReadmissionInput,
} from "./readmissionRequestStore"
import {
  __resetRoleOverridesForTest,
  applyRoleOverride,
  roleAddedAt,
  roleHistoryFor,
  roleOverrideDecision,
} from "./constituentRoleOverrideStore"
import {
  __resetReadmissionAttemptsForTest,
  getAttemptForLead,
  getReadmissionAttempts,
  READMIT_FLAG_ACTIVE,
  READMIT_FLAG_CLOSED,
  readmitFlagFor,
  recordClinicalAssessmentChoice,
} from "./readmissionAttemptStore"
import {
  __resetAdmissionsCategoriesForTest,
  effectiveAdmissionsCategory,
  getAdmissionsCategories,
} from "./admissionsCategoryStore"
import { ALL_LEADS } from "./mockLeadsData"
import type { PlTask } from "./communityCareTaskStore"
import type { WaitlistCandidate } from "./mockProjectionsWaitlistData"
import {
  admissionsProfileForYouth,
  changeCategoryWithReadmit,
  COMMUNITY_CARE_MEMBER_ROLE,
  decideReadmissionRequest,
  NO_ADMISSIONS_PROFILE,
  READMISSION_REQUESTED_ROLE,
  READMIT_ROLE,
  readmissionRequestLink,
  submitReadmissionRequest,
  type ReadmissionDecisionDeps,
} from "../lib/readmissions"
import { getActiveWaitlist } from "../lib/projectionsWaitlist"
import { connectionAttempt } from "../lib/readmissions"

const REQUEST = "RR-000004" // Emily Johnson (Constituent 1), Recommended
const YOUTH = 1
const LEAD = "L-DEMO-20093" // Emily's existing Admissions profile
const NOW = new Date(2026, 11, 2, 10, 30)

/** In-memory task list standing in for Community Care → My Tasks. */
function fakeTasks() {
  let tasks: PlTask[] = []
  const deps: Required<Pick<ReadmissionDecisionDeps, "addTask" | "removeTask">> = {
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

const approve = (deps: ReadmissionDecisionDeps) =>
  decideReadmissionRequest(
    REQUEST,
    { decision: "Approved", reason: "Placement disruption; good progress before.", comment: "" },
    NOW,
    deps,
  )

const closeInput = (over: Partial<Parameters<typeof changeCategoryWithReadmit>[0]> = {}) => ({
  admissionId: LEAD,
  admissionName: "Emily Johnson (Demo – US 20093)",
  baselineCategory: "Referral",
  expectedCurrentCategory: "Referral",
  newCategory: "Closed",
  comment: "Family withdrew the readmission.",
  now: new Date(2026, 11, 10, 9, 0),
  ...over,
})

beforeEach(() => {
  __resetReadmissionsForTest()
  __resetRoleOverridesForTest()
  __resetReadmissionAttemptsForTest()
  __resetAdmissionsCategoriesForTest()
  // As after the 20445 submit: the youth has "Readmission Requested".
  applyRoleOverride({ constituentId: YOUTH, add: [READMISSION_REQUESTED_ROLE] })
})

describe("Deny", () => {
  it("sets Denied, ends Readmission Requested, opens no attempt and tasks the Clinical Director", () => {
    const { deps, tasks } = fakeTasks()
    const r = decideReadmissionRequest(
      REQUEST,
      { decision: "Denied", reason: "Needs are better met in the community.", comment: "" },
      NOW,
      deps,
    )
    expect(r.ok).toBe(true)
    const saved = getRequest(REQUEST)!
    expect(saved.status).toBe("Denied")
    expect(saved.decidedOn).toBe("12/02/2026")
    expect(saved.decisionReason).toBe("Needs are better met in the community.")
    expect(roleOverrideDecision(YOUTH, READMISSION_REQUESTED_ROLE)).toBe(false)
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBeUndefined()
    expect(getAttemptForLead(LEAD)).toBeUndefined()
    expect(tasks()).toHaveLength(1)
    expect(tasks()[0].subject).toBe("Readmission denied: Emily Johnson")
    expect(tasks()[0].assignedTo).toBe("Maria Rodriguez")
    expect(tasks()[0].link).toBe(readmissionRequestLink(REQUEST))
  })

  it("requires a reason", () => {
    const { deps, tasks } = fakeTasks()
    const r = decideReadmissionRequest(
      REQUEST,
      { decision: "Denied", reason: " ", comment: "" },
      NOW,
      deps,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.fieldErrors.reason).toBeTruthy()
    expect(getRequest(REQUEST)!.status).toBe("Recommended")
    expect(tasks()).toHaveLength(0)
  })
})

describe("Approve", () => {
  it("swaps the role, reopens the existing profile as Attempt 2 and tasks the Clinical Director", () => {
    const leadsBefore = ALL_LEADS.length
    const { deps, tasks } = fakeTasks()
    const r = approve(deps)
    expect(r.ok).toBe(true)
    expect(getRequest(REQUEST)!.status).toBe("Approved")
    expect(roleOverrideDecision(YOUTH, READMISSION_REQUESTED_ROLE)).toBe(false)
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBe(true)
    expect(roleAddedAt(YOUTH, READMIT_ROLE)).toBe(NOW.toISOString())
    const attempt = getAttemptForLead(LEAD)!
    expect(attempt).toMatchObject({
      leadId: LEAD,
      youthId: "1",
      requestId: REQUEST,
      attempt: 2,
      state: "active",
      startedAt: NOW.toISOString(),
    })
    expect(readmitFlagFor(LEAD)).toBe(READMIT_FLAG_ACTIVE)
    expect(READMIT_FLAG_ACTIVE).toBe("Readmit (Attempt 2)")
    // No new lead.
    expect(ALL_LEADS.length).toBe(leadsBefore)
    expect(tasks()).toHaveLength(1)
    expect(tasks()[0].subject).toBe("Readmission approved: Emily Johnson")
    expect(tasks()[0].assignedTo).toBe("Maria Rodriguez")
    expect(tasks()[0].link).toBe(`/?leadId=${LEAD}`)
  })

  it("uses the most recently created linked profile", () => {
    const older = { ...ALL_LEADS.find((l) => l.id === LEAD)!, id: "L-OLD", createdDate: "2020-01-01" }
    const leads = [older, ...ALL_LEADS]
    expect(admissionsProfileForYouth("1", leads)?.id).toBe(LEAD)
    expect(admissionsProfileForYouth("9409", leads)).toBeNull()
  })

  it("is blocked without a linked Admissions profile — nothing saved", () => {
    const { deps, tasks } = fakeTasks()
    const input: ReadmissionInput = {
      youthId: "9409", // Tyler Hughes — no linked Admissions profile
      previousStays: [{ program: "Self-Awareness", moveInDate: "01/10/2022", transitionDate: "06/30/2025" }],
      recommended: "Yes",
      notRecommendedReason: "",
      connectionLevels: ["none"],
      relationships: [],
      connections: [],
      engagementComment: "",
      summary: "Guardian is asking for readmission.",
      goals: "Finish school.",
      notifyStaffIds: ["staff-dana-whitfield"],
      notifyStaffNames: ["Dana Whitfield"],
    }
    const submitted = submitReadmissionRequest(input, undefined, NOW, {
      addRole: (id) => applyRoleOverride({ constituentId: id, add: [READMISSION_REQUESTED_ROLE] }),
      addTask: (build) => build([]),
      removeTask: () => {},
    })
    expect(submitted.ok).toBe(true)
    if (!submitted.ok) return
    const id = submitted.request.id
    const rolesBefore = JSON.stringify(roleHistoryFor(9409))
    const r = decideReadmissionRequest(
      id,
      { decision: "Approved", reason: "", comment: "" },
      NOW,
      deps,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.noProfile).toBe(true)
      expect(r.fieldErrors._form).toBe(NO_ADMISSIONS_PROFILE)
    }
    expect(getRequest(id)!.status).toBe("Recommended")
    expect(getRequest(id)!.decisionHistory).toBeUndefined()
    expect(JSON.stringify(roleHistoryFor(9409))).toBe(rolesBefore)
    expect(roleOverrideDecision(9409, READMIT_ROLE)).toBeUndefined()
    const read = getReadmissionAttempts()
    expect(read.status === "ok" && Object.keys(read.attempts)).toEqual([])
    expect(tasks()).toHaveLength(0)
  })

  it("is all-or-nothing: a task that can't be created undoes the decision, roles and attempt", () => {
    const r = approve({
      addTask: () => {
        throw new Error("task list unavailable")
      },
      removeTask: () => {},
    })
    expect(r.ok).toBe(false)
    expect(getRequest(REQUEST)!.status).toBe("Recommended")
    expect(getRequest(REQUEST)!.decisionHistory).toBeUndefined()
    expect(roleOverrideDecision(YOUTH, READMISSION_REQUESTED_ROLE)).toBe(true)
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBeUndefined()
    expect(getAttemptForLead(LEAD)).toBeUndefined()
  })
})

describe("Changing a saved decision", () => {
  it("requires a comment and keeps every decision in the history", () => {
    const { deps, tasks } = fakeTasks()
    expect(approve(deps).ok).toBe(true)

    const noComment = decideReadmissionRequest(
      REQUEST,
      { decision: "Denied", reason: "Bed no longer available.", comment: "" },
      NOW,
      deps,
    )
    expect(noComment.ok).toBe(false)
    if (!noComment.ok) expect(noComment.fieldErrors.comment).toBe("Comment on change is required.")
    expect(getRequest(REQUEST)!.status).toBe("Approved")

    const later = new Date(2026, 11, 3, 14, 0)
    const changed = decideReadmissionRequest(
      REQUEST,
      { decision: "Denied", reason: "Bed no longer available.", comment: "Family moved out of state." },
      later,
      deps,
    )
    expect(changed.ok).toBe(true)
    const saved = getRequest(REQUEST)!
    expect(saved.status).toBe("Denied")
    expect(saved.decisionHistory).toHaveLength(2)
    expect(saved.decisionHistory![0]).toMatchObject({ decision: "Approved" })
    expect(saved.decisionHistory![0].comment).toBeUndefined()
    expect(saved.decisionHistory![1]).toMatchObject({
      decision: "Denied",
      reason: "Bed no longer available.",
      comment: "Family moved out of state.",
      at: later.toISOString(),
    })
    // Approved → Denied: Readmit ends and the reopen is undone.
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBe(false)
    expect(getAttemptForLead(LEAD)).toBeUndefined()
    expect(tasks().map((t) => t.subject)).toEqual([
      "Readmission approved: Emily Johnson",
      "Readmission denied: Emily Johnson",
    ])
  })
})

describe("Closing a readmit (Category → Closed)", () => {
  it("ends Readmit, restores Community Care Member, closes the attempt and the request", () => {
    expect(approve(fakeTasks().deps).ok).toBe(true)
    const r = changeCategoryWithReadmit(closeInput())
    expect(r.ok).toBe(true)
    expect(effectiveAdmissionsCategory(getAdmissionsCategories(), LEAD, "Referral")).toBe("Closed")
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBe(false)
    expect(roleOverrideDecision(YOUTH, COMMUNITY_CARE_MEMBER_ROLE)).toBe(true)
    expect(getAttemptForLead(LEAD)!.state).toBe("closed")
    expect(readmitFlagFor(LEAD)).toBe(READMIT_FLAG_CLOSED)
    expect(READMIT_FLAG_CLOSED).toBe("Readmit closed")
    expect(getRequest(REQUEST)!.status).toBe("Closed")
  })

  it("is all-or-nothing with the category change", () => {
    expect(approve(fakeTasks().deps).ok).toBe(true)
    // Another tab already changed the category → the change is refused.
    const r = changeCategoryWithReadmit(closeInput({ expectedCurrentCategory: "Delayed" }))
    expect(r.ok).toBe(false)
    expect(effectiveAdmissionsCategory(getAdmissionsCategories(), LEAD, "Referral")).toBe("Referral")
    expect(roleOverrideDecision(YOUTH, READMIT_ROLE)).toBe(true)
    expect(getAttemptForLead(LEAD)!.state).toBe("active")
    expect(readmitFlagFor(LEAD)).toBe(READMIT_FLAG_ACTIVE)
    expect(getRequest(REQUEST)!.status).toBe("Approved")
  })

  it("leaves a non-readmit profile's category change as before", () => {
    const r = changeCategoryWithReadmit(closeInput())
    expect(r.ok).toBe(true)
    expect(getAttemptForLead(LEAD)).toBeUndefined()
    expect(roleOverrideDecision(YOUTH, READMISSION_REQUESTED_ROLE)).toBe(true)
  })
})

describe("Clinical Assessments start choice", () => {
  it("records who / when once and never changes Attempt 1", () => {
    expect(approve(fakeTasks().deps).ok).toBe(true)
    const before = getAttemptForLead(LEAD)!
    const at = new Date(2026, 11, 4, 11, 0)
    const saved = recordClinicalAssessmentChoice(LEAD, "copy", "Gaurav Kamble", at)
    expect(saved?.clinicalAssessmentChoice).toEqual({
      choice: "copy",
      by: "Gaurav Kamble",
      at: at.toISOString(),
    })
    // Only the choice was added — the Attempt 1 boundary (startedAt) and
    // the rest of the record are unchanged.
    const { clinicalAssessmentChoice: _choice, ...rest } = getAttemptForLead(LEAD)!
    expect(rest).toEqual(before)
    // Saved once.
    expect(recordClinicalAssessmentChoice(LEAD, "new", "Someone Else", at)).toBeNull()
    expect(getAttemptForLead(LEAD)!.clinicalAssessmentChoice!.choice).toBe("copy")
  })
})

describe("Waitlist youth type and Connections split", () => {
  const candidate = (id: string): WaitlistCandidate =>
    ({ id, youthType: "External", category: "Program Waitlist" }) as unknown as WaitlistCandidate

  it("derives youth type Readmit for an active readmit", () => {
    const list = getActiveWaitlist([candidate(LEAD), candidate("L-OTHER")], [], new Set(), new Set([LEAD]))
    expect(list.find((c) => c.id === LEAD)!.youthType).toBe("Readmit")
    expect(list.find((c) => c.id === "L-OTHER")!.youthType).toBe("External")
  })

  it("splits Connections by start date vs the approval date", () => {
    expect(approve(fakeTasks().deps).ok).toBe(true)
    const attempt = getAttemptForLead(LEAD)!
    expect(connectionAttempt("11/30/2026", attempt)).toBe("1")
    expect(connectionAttempt("12/02/2026", attempt)).toBe("2")
    expect(connectionAttempt("12/15/2026", attempt)).toBe("2")
    expect(connectionAttempt("", attempt)).toBe("1")
  })
})

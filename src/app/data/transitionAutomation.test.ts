// @vitest-environment jsdom
// US 20274 (Transitioning Step 03) — Phase 4: Transition Automation at the
// Actual Transition Date and Time (AC-13 … AC-19).
import { describe, expect, it } from "vitest";
import {
  createTransitionSummary,
  getTransitionSummarySnapshot,
  updateTransitionSummaryContent,
  type TransitionWorkflowFields,
} from "./transitionSummaryStore";
import { CONSTITUENTS, hasRole } from "./mockConstituents";
import { isTransitioningRoleActive } from "./transitioningRoleStore";
import {
  getYouthProgramEnrollments,
  getYouthRelationships,
  setYouthProgramEnrollmentsData,
  setYouthRelationshipsData,
} from "./mockYouthProgramData";
import { getPasses, savePass } from "./mockPassData";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import { getAutomationRuns } from "./transitionAutomationStore";
import {
  CHECKLIST_ACTIONS,
  applyTransitionAutomationEffects,
  checklistResults,
  dueSummaries,
  runTransitionAutomation,
} from "../lib/transitionAutomation";
import { checklistGroups } from "./transitionChecklistCodes";
import { getTransitionAutomationEmailsSent } from "../lib/transitionAutomationEmail";

const NOW = new Date(2026, 10, 20, 12, 0); // 11/20/2026 12:00 PM
const PAST: TransitionWorkflowFields = { actualDate: "11/20/2026", actualTime: "9:00 AM" };
const constituent = (id: number) => CONSTITUENTS.find((c) => c.id === id)!;
const rec = (id: string) => getTransitionSummarySnapshot().records[id];
let seq = 0;

function summary(
  youthId: string,
  type: "Internal" | "External",
  transition: TransitionWorkflowFields,
  details: Record<string, unknown> = {},
) {
  const id = `TS-AUTO-${++seq}`;
  const created = createTransitionSummary({
    id,
    youthId,
    type,
    content:
      type === "Internal"
        ? { details }
        : ({
            youthName: "", dateOfBirth: "", admissionDate: "", transitionDate: "",
            lengthOfStay: "", generatedDate: "", finalizedBy: "", finalizedDate: "",
            programHistory: [], keyStaffHistory: [], narratives: [],
          } as never),
  });
  if (!created.ok) throw new Error(created.message);
  const r = updateTransitionSummaryContent({ id, youthId, type, content: {}, transition });
  if (!r.ok) throw new Error(r.message);
  return id;
}

describe("Transition Automation", () => {
  it("AC-15: an Expected date alone never runs; a future Actual date isn't due yet", () => {
    const a = summary("25", "Internal", { expectedDate: "01/01/2026" });
    const b = summary("25", "Internal", { actualDate: "12/31/2026", actualTime: "9:00 AM" });
    const due = dueSummaries(NOW).map((r) => r.id);
    expect(due.includes(a)).toBe(false);
    expect(due.includes(b)).toBe(false);
    expect(runTransitionAutomation(rec(a), NOW)).toBe(null);
  });

  it("AC-13 / AC-16 / AC-18: External — roles, enrollment, staff relationship (family kept), passes, checklist, one email", () => {
    const [c1, c2] = eligibleStaffOptions().map((o) => o.id);
    // A future pass for Patricia Lee (12).
    const base = getPasses().find((p) => p.youthId === "12")!;
    const futureId = 990001;
    savePass({ ...base, id: futureId, status: "Pending", startDate: "2026-12-01", departureTime: "9:00 AM" });
    const id = summary("12", "External", {
      ...PAST,
      plannedStatus: "Planned Transition",
      contributorIds: [c1, c2],
    });
    expect(dueSummaries(NOW).some((r) => r.id === id)).toBe(true);
    const emailsBefore = getTransitionAutomationEmailsSent().length;
    const run = runTransitionAutomation(rec(id), NOW);
    expect(run).not.toBe(null);
    const byId = Object.fromEntries(run!.actions.map((a) => [a.id, a.status]));
    expect(byId).toMatchObject({ A1: "succeeded", A3: "succeeded", A4: "succeeded", A6: "succeeded", A9: "succeeded" });

    const patricia = constituent(12);
    expect(hasRole(patricia, "Youth")).toBe(false);
    expect(hasRole(patricia, "Community Care Member")).toBe(true);
    expect(isTransitioningRoleActive("12")).toBe(false);
    const enr = getYouthProgramEnrollments().find((e) => e.constituentId === 12 && e.programId === 3)!;
    expect(enr.active).toBe(false);
    expect(enr.moveOutDateTime).toBe("11/20/2026 9:00 AM");
    const rel = (cid: string) => getYouthRelationships().find((r) => r.youthId === "12" && r.constituentId === cid)!;
    expect(rel("rel-405").active).toBe(false); // Therapist (program staff)
    expect(rel("rel-405").endDate).toBe("11/20/2026");
    expect(rel("rel-401").active).toBe(true); // Mother — never ended
    expect(rel("rel-404").active).toBe(true); // Mentor — not program staff
    expect(getPasses().find((p) => p.id === futureId)?.status).toBe("Cancelled");

    const cl = rec(id).checklist ?? {};
    expect(cl.BPTPRGMO).toMatchObject({ status: "Complete", completedBySystem: true });
    expect(cl.BPTSTFED).toMatchObject({ status: "Complete", completedBySystem: true });
    expect(cl.BPTPASSCH).toMatchObject({ status: "Complete", completedBySystem: true });
    // US 20519: A1 + A2 + A3 → BPTROLE; A8 → BPTMEDS.
    expect(cl.BPTROLE).toMatchObject({ status: "Complete", completedBySystem: true });
    expect(cl.BPTMEDS).toMatchObject({ status: "Complete", completedBySystem: true });

    const emails = getTransitionAutomationEmailsSent();
    expect(emails.length).toBe(emailsBefore + 1);
    const e = emails[emails.length - 1];
    expect(e.subject).toBe("Transition automation completed – Patricia Lee – 11/20/2026");
    expect(e.to.length).toBe(2);
    expect(e.body.includes("• Roles ended: Youth, Transitioning")).toBe(true);
    expect(e.body.includes("• Roles activated: Community Care Member")).toBe(true);
    expect(e.body.includes("• Relationships ended: Susan Park (Therapist)")).toBe(true);
    expect(e.body.includes("Needs manual follow-up: None")).toBe(true);
    expect(e.body.includes("Contributor work is due 11/27/2026; the reviewer finalizes by 12/04/2026.")).toBe(true);
    expect(run!.emailSent || getAutomationRuns().find((r) => r.summaryId === id)?.emailSent).toBe(true);

    // AC-19: never again — no second run, no second email.
    expect(runTransitionAutomation(rec(id), NOW)).toBe(null);
    expect(dueSummaries(NOW).some((r) => r.id === id)).toBe(false);
    expect(getTransitionAutomationEmailsSent().length).toBe(emailsBefore + 1);
  });

  it("AC-14: Internal — Youth role kept, moved to the receiving program", () => {
    const id = summary("2", "Internal", PAST, { programId: 3 });
    const run = runTransitionAutomation(rec(id), NOW)!;
    expect(run.actions.map((a) => a.id)).toEqual(["A4", "A5", "A6", "A7", "A9", "A10"]);
    expect(hasRole(constituent(2), "Youth")).toBe(true);
    const mine = getYouthProgramEnrollments().filter((e) => e.constituentId === 2);
    expect(mine.find((e) => e.programId === 1)?.active).toBe(false);
    expect(mine.find((e) => e.programId === 3)?.active).toBe(true);
    expect(rec(id).checklist?.BPTPRGNW).toMatchObject({ status: "Complete", completedBySystem: true });
    // US 20519: External-only rows are never written for Internal.
    expect(rec(id).checklist?.BPTROLE).toBeUndefined();
    expect(rec(id).checklist?.BPTMEDS).toBeUndefined();
  });

  it("AC-17 / AC-18: a failed action is recorded with its reason; the others still run; the email lists it", () => {
    const [c1] = eligibleStaffOptions().map((o) => o.id);
    const id = summary("8", "Internal", { ...PAST, contributorIds: [c1] }, { programId: 4 });
    const run = runTransitionAutomation(rec(id), NOW, ["A4"])!;
    const a4 = run.actions.find((a) => a.id === "A4")!;
    expect(a4.status).toBe("failed");
    expect(run.actions.find((a) => a.id === "A5")?.status).toBe("succeeded");
    expect(rec(id).checklist?.BPTPRGMO).toMatchObject({ status: "Incomplete", reason: "Simulated failure." });
    expect(rec(id).checklist?.BPTPRGNW).toMatchObject({ status: "Complete" });
    const e = getTransitionAutomationEmailsSent().slice(-1)[0];
    expect(
      e.body.includes("Needs manual follow-up: Set Move Out Date for Old Program Enrollment Record: Simulated failure."),
    ).toBe(true);
  });

  it("effects survive a reload (re-applied from the run records)", () => {
    // Simulate a reload of the in-memory stores: undo the effects …
    setYouthProgramEnrollmentsData(
      getYouthProgramEnrollments()
        .filter((e) => !(e.constituentId === 2 && e.programId === 3))
        .map((e) => (e.constituentId === 12 ? { ...e, active: true, moveOutDateTime: undefined } : e)),
    );
    setYouthRelationshipsData(
      getYouthRelationships().map((r) => (r.constituentId === "rel-405" ? { ...r, active: true, endDate: undefined } : r)),
    );
    // … then re-apply them as on module load.
    applyTransitionAutomationEffects();
    expect(getYouthProgramEnrollments().find((e) => e.constituentId === 12 && e.programId === 3)?.active).toBe(false);
    expect(getYouthProgramEnrollments().find((e) => e.constituentId === 2 && e.programId === 3)?.active).toBe(true);
    expect(getYouthRelationships().find((r) => r.constituentId === "rel-405")?.active).toBe(false);
  });
});

describe("US 20519: automation → External Checklist rows", () => {
  const AT = "2026-11-20T15:00:00.000Z";
  const ok = (id: string, status: "succeeded" | "skipped" = "succeeded") =>
    ({ id, status, detail: "" }) as never;
  const bad = (id: string, reason: string) =>
    ({ id, status: "failed", detail: "", reason }) as never;

  it("BPTROLE is Complete only when A1, A2 and A3 all succeeded (a skipped A2 is fine)", () => {
    expect(checklistResults([ok("A1"), ok("A2", "skipped"), ok("A3")], AT).BPTROLE).toEqual({
      status: "Complete",
      completedBySystem: true,
      at: AT,
    });
    expect(
      checklistResults([ok("A1"), bad("A2", "The Transitioning role could not be removed."), ok("A3")], AT).BPTROLE,
    ).toEqual({ status: "Incomplete", at: AT, reason: "The Transitioning role could not be removed." });
    expect(
      checklistResults([bad("A1", "The Youth role could not be saved."), ok("A2"), bad("A3", "The Community Care Member role could not be saved.")], AT)
        .BPTROLE,
    ).toMatchObject({
      status: "Incomplete",
      reason: "The Youth role could not be saved. The Community Care Member role could not be saved.",
    });
  });

  it("BPTMEDS follows A8; the existing one-to-one rows are unchanged", () => {
    expect(checklistResults([ok("A8")], AT).BPTMEDS).toMatchObject({ status: "Complete", completedBySystem: true });
    expect(checklistResults([bad("A8", "x")], AT).BPTMEDS).toMatchObject({ status: "Incomplete", reason: "x" });
    expect(checklistResults([bad("A4", "Simulated failure."), ok("A9")], AT)).toEqual({
      BPTPRGMO: { status: "Incomplete", at: AT, reason: "Simulated failure." },
      BPTPASSCH: { status: "Complete", completedBySystem: true, at: AT },
    });
  });

  it("every mapped row is an automation row of its summary type", () => {
    const automation = (t: "Internal" | "External") => checklistGroups(t)[1].tasks.map((x) => x.code);
    expect(Object.keys(CHECKLIST_ACTIONS).sort()).toEqual(
      [...new Set([...automation("Internal"), ...automation("External")])].sort(),
    );
  });
});

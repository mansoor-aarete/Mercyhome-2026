// Community care 001 rules: SSM due (every 6 months; due within 30 days,
// overdue or never completed), connection SUB TYPE, the PROTOTYPE team
// hierarchy, and the Suicide Attempt History flag sources.
import { describe, expect, it } from "vitest";
import { communityCareSsmMock, ssmDueRows } from "./communityCareSsmData";
import { connectionSubType } from "../lib/connectionSubType";
import { COMMUNITY_CARE_TEAM, reportsOf } from "./communityCareTeam";
import { suicideAttemptIncidentReports } from "../lib/cssrsRelatedIr";
import {
  getCommunityCarePlans,
  suicidePreventionAgreementsFor,
} from "./communityCarePlansStore";
import type { IncidentReportRecord } from "./mockYouthProgramData";

// Labels in the order the mock assigns SSMs (pick(0,1), pick(2), pick(3,4,5), pick(6)).
const members = Array.from({ length: 9 }, (_, i) => ({
  label: `Member ${i} (Role)`,
  name: `Member ${i}`,
}));
const byName = (rows: ReturnType<typeof ssmDueRows>) =>
  Object.fromEntries(rows.map((r) => [r.memberName, r]));

describe("ssmDueRows", () => {
  it("uses the same records as the Assessments tab", () => {
    expect(communityCareSsmMock(members.map((m) => m.label))).toHaveLength(4);
  });

  it("marks past due dates Overdue and lists members with no SSM", () => {
    const rows = byName(ssmDueRows(members, new Date(2026, 10, 13)));
    // Latest SSM 04/20/2026 → due 10/20/2026, before 11/13/2026.
    expect(rows["Member 6"]).toMatchObject({
      lastSsm: "04/20/2026",
      dueDate: "10/20/2026",
      status: "Overdue",
    });
    expect(rows["Member 7"]).toMatchObject({
      lastSsm: "",
      dueDate: "",
      status: "Never completed",
    });
    // Due 01/02/2027: more than 30 days away, so not listed.
    expect(rows["Member 3"]).toBeUndefined();
  });

  it("marks due dates within the next 30 days Due soon (inclusive)", () => {
    // 07/02/2026 + 6 months = 01/02/2027; 30 days before is 12/03/2026.
    const rows = byName(ssmDueRows(members, new Date(2026, 11, 3)));
    expect(rows["Member 3"].status).toBe("Due soon");
    expect(rows["Member 4"].dueDate).toBe("01/02/2027");
    expect(byName(ssmDueRows(members, new Date(2026, 11, 2)))["Member 3"])
      .toBeUndefined();
  });

  it("orders Overdue, then Due soon, then Never completed", () => {
    const order = ssmDueRows(members, new Date(2026, 11, 3)).map(
      (r) => r.status,
    );
    // Member 6 overdue; Members 3–5 due soon; Members 7–8 never completed.
    expect(order).toEqual([
      "Overdue",
      "Due soon",
      "Due soon",
      "Due soon",
      "Never completed",
      "Never completed",
    ]);
  });
});

describe("connectionSubType", () => {
  it("reads Individual / Group / Family from the type name", () => {
    expect(connectionSubType("Community Care Individual Therapy Session")).toBe("Individual");
    expect(connectionSubType("Community Care Group Therapy Session")).toBe("Group");
    expect(connectionSubType("Community Care Family Therapy Session")).toBe("Family");
    expect(connectionSubType("Community Care Event")).toBe("—");
    expect(connectionSubType(undefined)).toBe("—");
  });
});

describe("Community Care team (PROTOTYPE)", () => {
  it("lists direct and indirect reports, direct first", () => {
    const [susan] = COMMUNITY_CARE_TEAM;
    expect(reportsOf(susan.constituentId).map((s) => s.firstName)).toEqual([
      "Cynthia",
      "Jasmen",
    ]);
    const jasmen = COMMUNITY_CARE_TEAM.find((s) => s.firstName === "Jasmen")!;
    expect(reportsOf(jasmen.constituentId)).toEqual([]);
  });
});

describe("Suicide Attempt History flag sources", () => {
  const ir = (
    id: number,
    constituentIds: number[],
    incidentTypes?: string[],
  ): IncidentReportRecord => ({
    id,
    constituentIds,
    youthInvolved: "",
    incidentStartDateTime: `2026-10-0${id}T10:00:00`,
    program: "",
    staffInvolved: "",
    status: "Finalized",
    isFinalized: true,
    incidentTypes,
  });
  const reports = [
    ir(1, [9405], ["Suicide Attempt"]),
    ir(2, [9405], ["Self‑Harm"]),
    ir(3, [9406], ["Suicide Attempt"]),
    ir(4, [9405]),
  ];

  it("finds only the member's Suicide Attempt reports", () => {
    expect(suicideAttemptIncidentReports("9405", reports)).toEqual([
      { id: "1", date: "2026-10-01" },
    ]);
    expect(suicideAttemptIncidentReports(null, reports)).toEqual([]);
  });

  it("matches Suicide Prevention Agreements by member name", () => {
    const plans = getCommunityCarePlans();
    expect(suicidePreventionAgreementsFor(plans, "Devin Carter")).toHaveLength(1);
    expect(suicidePreventionAgreementsFor(plans, "Maya Patel")).toEqual([]);
  });
});

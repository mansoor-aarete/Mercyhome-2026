// US 20040: a mentee's General views start with rows built from the
// mentee's own records (guardian, coordinator, mentor matches, intake
// meetings, completed checklist documents).
import { describe, expect, it } from "vitest";
import { CONSTITUENTS } from "./mockConstituents";
import { getFFMentee } from "./ffMenteeStore";
import {
  menteeConnectionsFor,
  menteeRelationshipsFor,
} from "./ffMenteeProfileSeed";
import { getOwnerDocuments } from "./constituentDocumentStore";

const con = (menteeId: string) =>
  CONSTITUENTS.find((c) => c.ffMenteeId === menteeId)!;

describe("seeded mentee profile data", () => {
  it("referral-stage mentee: guardian, coordinator, scheduled intake, ROI", () => {
    const c = con("MT-106"); // Fatima Hassan, School-Based
    const rels = menteeRelationshipsFor(c);
    expect(
      rels.map((r) => `${r.relationship}:${r.relatedConstituent}`),
    ).toEqual([
      "Guardian:Amina Hassan",
      "Friends First Coordinator:T. Adams",
    ]);
    const conns = menteeConnectionsFor(c);
    expect(conns).toHaveLength(1);
    expect(conns[0]).toMatchObject({
      type: "Mentee Schedule Intake",
      status: "Scheduled",
      startDate: "10/24/2025",
      attended: false,
    });
    expect(
      getOwnerDocuments(String(c.id)).map((d) => d.documentName),
    ).toEqual([
      "Authorization for the Release of Information - School",
    ]);
  });

  it("matched mentee: mentors, completed intakes, all signed documents", () => {
    const c = con("MT-101"); // Aiden Torres, Community-Based
    const rels = menteeRelationshipsFor(c);
    expect(
      rels.filter((r) => r.relationship === "Mentor").length,
    ).toBeGreaterThan(0);
    const conns = menteeConnectionsFor(c);
    expect(conns.map((x) => x.summary)).toEqual([
      "Youth intake.",
      "Guardian intake.",
    ]);
    expect(conns[1].participants).toBe("Maria Torres, L. Chen");
    const docs = getOwnerDocuments(String(c.id));
    expect(docs).toHaveLength(9);
    expect(docs[0].dateExecuted).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(c.phone).toBe("(312) 555-0181");
    expect(c.mentorDetails?.address.line1).toBe("1820 W Cermak Rd");
    expect(c.startDate).toBe("08/28/2025");
  });

  it("the Document Checklist shows the same completed items", () => {
    const m = getFFMentee("MT-106")!;
    expect(m.documents?.["roi-school"]?.complete).toBe(true);
    expect(m.documents?.["activity-release"]).toBeUndefined();
  });

  it("other constituents get no rows", () => {
    const other = CONSTITUENTS.find((c) => !c.ffMenteeId)!;
    expect(menteeRelationshipsFor(other)).toEqual([]);
    expect(menteeConnectionsFor(other)).toEqual([]);
  });
});

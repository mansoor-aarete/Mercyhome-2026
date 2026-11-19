// US 20273: each demo Tutor Application is linked to its own Tutor
// constituent by id (never by name).
import { describe, expect, it } from "vitest";
import {
  TUTOR_CONSTITUENT_LINKS,
  tutorApplicantIdFor,
  tutorConstituentIdFor,
} from "./tutorConstituentLinks";
import { CONSTITUENTS } from "./mockConstituents";
import {
  MOCK_TUTOR_APPLICANTS,
  getTutorApplicantById,
} from "./mockTutorApplicantData";

describe("TUTOR_CONSTITUENT_LINKS", () => {
  it("links all 14 applications TA-101 … TA-114 to constituents 9701 … 9714", () => {
    const entries = Object.entries(TUTOR_CONSTITUENT_LINKS);
    expect(entries.length).toBe(14);
    entries.forEach(([applicantId, cid], i) => {
      expect(applicantId).toBe(`TA-${101 + i}`);
      expect(cid).toBe(9701 + i);
    });
    expect(MOCK_TUTOR_APPLICANTS.length).toBe(14);
  });

  it("looks up both ways", () => {
    expect(tutorConstituentIdFor("TA-102")).toBe(9702);
    expect(tutorApplicantIdFor(9702)).toBe("TA-102");
    expect(tutorConstituentIdFor("TA-999")).toBe(undefined);
    expect(tutorApplicantIdFor(1)).toBe(undefined);
  });

  it("every linked id exists: an Individual Tutor constituent and its application", () => {
    for (const [applicantId, cid] of Object.entries(TUTOR_CONSTITUENT_LINKS)) {
      const c = CONSTITUENTS.find((x) => x.id === cid);
      const a = getTutorApplicantById(applicantId);
      expect(c).toBeTruthy();
      expect(a).toBeTruthy();
      expect(c!.type).toBe("Individual");
      expect(c!.role).toBe("Tutor");
      // Same person in the demo data (the link itself is by id).
      expect(c!.name).toBe(a!.name);
    }
    // Ids are unique — no other constituent uses them.
    const ids = Object.values(TUTOR_CONSTITUENT_LINKS);
    for (const id of ids)
      expect(CONSTITUENTS.filter((x) => x.id === id).length).toBe(1);
  });
});

// @vitest-environment jsdom
// US 20273: the Tutor Inactive toggle (now on the Constituent record header).
// ON ends the tutor's active matches and saves the flag in one write; OFF
// saves immediately.
import { describe, expect, it } from "vitest";
import {
  markTutorApplicantActive,
  markTutorApplicantInactive,
} from "./tutorMatchStore";
import { getTutorRecord, isAvailableForMatch } from "./tutorApplicantStore";
import { getTutorApplicantById } from "./mockTutorApplicantData";

const STORAGE_KEY = "mh.tutorApplicantRecords.v1";

describe("Tutor Inactive toggle", () => {
  it("ON ends the tutor's active matches and saves inactive", () => {
    const marcus = getTutorApplicantById("TA-102")!;
    const before = getTutorRecord(marcus);
    const activeBefore = before.matches.filter((m) => m.status === "Active").length;
    expect(activeBefore > 0).toBeTruthy();
    expect(before.inactive).toBe(false);

    const result = markTutorApplicantInactive(marcus);
    expect(result.ok).toBe(true);
    expect(result.ended >= activeBefore).toBeTruthy();

    const after = getTutorRecord(marcus);
    expect(after.inactive).toBe(true);
    expect(after.matches.filter((m) => m.status === "Active").length).toBe(0);
    expect(isAvailableForMatch(marcus, after)).toBe(false);
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(stored["TA-102"].inactive).toBe(true);
  });

  it("OFF saves immediately", () => {
    const marcus = getTutorApplicantById("TA-102")!;
    markTutorApplicantInactive(marcus);
    markTutorApplicantActive(marcus);
    expect(getTutorRecord(marcus).inactive).toBe(false);
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(stored["TA-102"].inactive).toBe(false);
    // Ended matches stay ended.
    expect(
      getTutorRecord(marcus).matches.filter((m) => m.status === "Active").length,
    ).toBe(0);
  });
});

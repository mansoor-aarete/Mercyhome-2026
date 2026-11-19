// @vitest-environment jsdom
// US 20273: Application Details overrides on the tutor record — save, load,
// effectiveTutorDetails, and records saved before 20273 still loading.
import { describe, expect, it } from "vitest";
import {
  effectiveTutorDetails,
  getTutorRecord,
  saveTutorApplicationDetails,
  type TutorRecordState,
} from "./tutorApplicantStore";
import { getTutorApplicantById } from "./mockTutorApplicantData";

const STORAGE_KEY = "mh.tutorApplicantRecords.v1";
const saved = () =>
  JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<
    string,
    TutorRecordState
  >;

describe("effectiveTutorDetails", () => {
  it("without overrides shows the submitted application and email", () => {
    const a = getTutorApplicantById("TA-103")!;
    const d = effectiveTutorDetails(a, getTutorRecord(a));
    expect(d.legalFirstName).toBe(a.applicationDetails.legalFirstName);
    expect(d.employerContact).toBe(a.applicationDetails.employerContact);
    expect(d.email).toBe(a.email);
  });

  it("a record saved before US 20273 (no applicationDetails / email) still loads", () => {
    const a = getTutorApplicantById("TA-104")!;
    const legacy = JSON.parse(
      JSON.stringify(getTutorRecord(a)),
    ) as TutorRecordState;
    delete legacy.applicationDetails;
    delete legacy.email;
    const d = effectiveTutorDetails(a, legacy);
    expect(d.city).toBe(a.applicationDetails.city);
    expect(d.email).toBe(a.email);
  });

  it("overrides win over the submission field by field", () => {
    const a = getTutorApplicantById("TA-105")!;
    const rec: TutorRecordState = {
      ...getTutorRecord(a),
      applicationDetails: { city: "Evanston" },
      email: "new@example.org",
    };
    const d = effectiveTutorDetails(a, rec);
    expect(d.city).toBe("Evanston");
    expect(d.zip).toBe(a.applicationDetails.zip);
    expect(d.email).toBe("new@example.org");
  });
});

describe("saveTutorApplicationDetails", () => {
  it("saves only the changed fields and the edited email, and they load back", () => {
    window.localStorage.clear();
    const a = getTutorApplicantById("TA-102")!;
    const current = effectiveTutorDetails(a, getTutorRecord(a));
    saveTutorApplicationDetails(a, {
      ...current,
      employerContact: "(312) 555-0100",
      ssn: "123-45-6789",
      subjectAreas: ["Math", "Reading"],
      email: "marcus.l@example.org",
    });
    const rec = getTutorRecord(a);
    expect(rec.applicationDetails?.employerContact).toBe("(312) 555-0100");
    expect(rec.applicationDetails?.ssn).toBe("123-45-6789");
    expect(rec.applicationDetails?.subjectAreas).toEqual(["Math", "Reading"]);
    expect(rec.applicationDetails?.city).toBe(undefined);
    expect(rec.email).toBe("marcus.l@example.org");
    // Persisted in the same storage the record page reloads from.
    const stored = saved()["TA-102"];
    expect(stored.applicationDetails?.employerContact).toBe("(312) 555-0100");
    expect(stored.email).toBe("marcus.l@example.org");
    expect(effectiveTutorDetails(a, stored).employerContact).toBe(
      "(312) 555-0100",
    );
    // Other record state is untouched.
    expect(stored.stage).toBe(rec.stage);
  });

  it("setting fields back to the submission drops the overrides", () => {
    const a = getTutorApplicantById("TA-106")!;
    const current = effectiveTutorDetails(a, getTutorRecord(a));
    saveTutorApplicationDetails(a, { ...current, city: "Oak Park", email: "x@example.org" });
    expect(getTutorRecord(a).applicationDetails?.city).toBe("Oak Park");
    saveTutorApplicationDetails(a, { ...a.applicationDetails, email: a.email });
    expect(getTutorRecord(a).applicationDetails).toBe(undefined);
    expect(getTutorRecord(a).email).toBe(undefined);
  });
});

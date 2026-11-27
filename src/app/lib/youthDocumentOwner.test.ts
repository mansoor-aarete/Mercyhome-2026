import { afterEach, describe, expect, it } from "vitest";
import { ALL_LEADS } from "../data/mockLeadsData";
import {
  admissionScope,
  scopeIsValid,
  scopeKey,
  verifyOwner,
  youthScope,
} from "./youthDocumentOwner";
import {
  resolveVmsDocumentOwner,
  resolveYouthConstituent,
  VMS_DOCUMENT_OWNER_ROLES,
} from "./youthIdentity";
import {
  CONSTITUENTS,
  type Constituent,
} from "../data/mockConstituents";

const lead = (id: string) =>
  ALL_LEADS.find((l) => l.id === id)!;
const original = new Map(
  ALL_LEADS.map((l) => [l.id, l.youthConstituentId]),
);
afterEach(() => {
  ALL_LEADS.forEach((l) => {
    l.youthConstituentId = original.get(l.id);
  });
});

describe("owner verification", () => {
  it("validates each owner against its own authoritative records", () => {
    expect(verifyOwner({ kind: "youth", id: "1" })).toBe(true);
    expect(
      verifyOwner({ kind: "admission", id: "L-001" }),
    ).toBe(true);
    expect(verifyOwner({ kind: "youth", id: "9999" })).toBe(
      false,
    );
    expect(
      verifyOwner({ kind: "admission", id: "L-NOPE" }),
    ).toBe(false);
    expect(verifyOwner({ kind: "youth", id: "" })).toBe(false);
  });

  it("never accepts one identifier type in place of the other", () => {
    expect(verifyOwner({ kind: "youth", id: "L-001" })).toBe(
      false,
    );
    expect(verifyOwner({ kind: "admission", id: "1" })).toBe(
      false,
    );
    expect(youthScope("L-001")).toBeNull();
    expect(admissionScope("1")).toBeNull();
  });

  it("a non-Youth Constituent is not a valid Youth owner", () => {
    // 3 = Sarah Chen, External Constituent
    expect(verifyOwner({ kind: "youth", id: "3" })).toBe(false);
  });
});

describe("scopes and explicit links", () => {
  it("an unlinked Admissions record owns its documents alone", () => {
    const s = admissionScope("L-001")!;
    expect(s.primary).toEqual({
      kind: "admission",
      id: "L-001",
    });
    expect(s.owners).toEqual([
      { kind: "admission", id: "L-001" },
    ]);
  });

  it("a Youth's scope includes only Admissions records with an explicit link", () => {
    const s = youthScope("1")!;
    expect(s.primary).toEqual({ kind: "youth", id: "1" });
    expect(s.owners).toContainEqual({
      kind: "admission",
      id: "L-DEMO-20093",
    });
    expect(s.owners).not.toContainEqual({
      kind: "admission",
      id: "L-001",
    });
  });

  it("the linked Admissions record resolves the same scope as the Youth", () => {
    expect(scopeKey(admissionScope("L-DEMO-20093"))).toBe(
      scopeKey(youthScope("1")),
    );
  });

  it("an explicit link — and only that — joins the two profiles", () => {
    lead("L-001").youthConstituentId = 2;
    const viaAdmission = admissionScope("L-001")!;
    const viaYouth = youthScope("2")!;
    expect(scopeKey(viaAdmission)).toBe(scopeKey(viaYouth));
    expect(viaYouth.owners).toContainEqual({
      kind: "admission",
      id: "L-001",
    });
    // L-019 is the same child (same "Y-001" key, same name) but has no
    // explicit link: nothing is inferred from either.
    expect(viaYouth.owners).not.toContainEqual({
      kind: "admission",
      id: "L-019",
    });
    expect(admissionScope("L-019")!.primary.kind).toBe(
      "admission",
    );
  });

  it("a link to a non-Youth or unknown Constituent is ignored", () => {
    lead("L-001").youthConstituentId = 3; // External Constituent
    expect(admissionScope("L-001")!.primary.kind).toBe(
      "admission",
    );
    lead("L-001").youthConstituentId = 9999;
    expect(admissionScope("L-001")!.primary.kind).toBe(
      "admission",
    );
  });

  it("rejects forged scopes", () => {
    expect(scopeIsValid(null)).toBe(false);
    expect(
      scopeIsValid({
        primary: { kind: "youth", id: "9999" },
        owners: [{ kind: "youth", id: "9999" }],
      }),
    ).toBe(false);
    expect(
      scopeIsValid({
        primary: { kind: "admission", id: "L-001" },
        owners: [{ kind: "youth", id: "1" }],
      }),
    ).toBe(false); // primary not among owners
    expect(
      scopeIsValid({
        primary: { kind: "youth", id: "1" },
        owners: [
          { kind: "youth", id: "1" },
          { kind: "admission", id: "L-NOPE" },
        ],
      }),
    ).toBe(false);
  });
});
describe("VMS document owners (US 20372)", () => {
  it("names the allowed roles in one constant", () => {
    expect([...VMS_DOCUMENT_OWNER_ROLES]).toEqual([
      "Tutor",
      "Friends First Mentor",
      "Friends First Mentee",
    ]);
  });

  it("accepts a Tutor and a Friends First Mentor by their own Constituent ID", () => {
    // 9701 = Renata Alvarez (Tutor), 15 = Amanda Brown (Friends First Mentor)
    expect(verifyOwner({ kind: "youth", id: "9701" })).toBe(true);
    expect(verifyOwner({ kind: "youth", id: "15" })).toBe(true);
    expect(youthScope("9701")).toEqual({
      primary: { kind: "youth", id: "9701" },
      owners: [{ kind: "youth", id: "9701" }],
    });
    expect(scopeIsValid(youthScope("15"))).toBe(true);
  });

  it("accepts a Friends First Mentee constituent", () => {
    const mentee: Constituent = {
      id: 987654,
      name: "Test Mentee",
      type: "Individual",
      role: "Friends First Mentee",
      additionalRoles: ["Community Care Member"],
      status: "Active",
      program: "Friends First",
      lastUpdated: "2026-11-27",
      ffMenteeId: "FFM-TEST",
    };
    CONSTITUENTS.push(mentee);
    try {
      expect(verifyOwner({ kind: "youth", id: "987654" })).toBe(true);
      expect(youthScope("987654")?.owners).toEqual([
        { kind: "youth", id: "987654" },
      ]);
    } finally {
      CONSTITUENTS.splice(CONSTITUENTS.indexOf(mentee), 1);
    }
  });

  it("still rejects a non-VMS adult constituent and keeps Youth-only checks unchanged", () => {
    // 3 = Sarah Chen, External Constituent
    expect(verifyOwner({ kind: "youth", id: "3" })).toBe(false);
    expect(youthScope("3")).toBeNull();
    expect(resolveYouthConstituent("9701")).toBeNull();
    expect(resolveVmsDocumentOwner("1")).toBeNull();
  });

  it("never pulls Admissions records into a VMS owner's scope; owners stay isolated", () => {
    lead("L-001").youthConstituentId = 9701;
    expect(youthScope("9701")!.owners).toEqual([
      { kind: "youth", id: "9701" },
    ]);
    // The Admissions record is not linked to a Youth, so it keeps its own scope.
    expect(admissionScope("L-001")!.owners).toEqual([
      { kind: "admission", id: "L-001" },
    ]);
    expect(scopeKey(youthScope("9701"))).not.toBe(scopeKey(youthScope("15")));
    expect(scopeKey(youthScope("9701"))).not.toBe(scopeKey(youthScope("1")));
  });
});

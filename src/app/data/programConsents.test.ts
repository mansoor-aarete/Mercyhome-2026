// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { YouthDocument } from "./youthDocumentTypes";

// US 18533 — Program Consents. Documents are written to the Youth Documents
// store's storage, then the modules are loaded fresh (what a page refresh
// does), so the helper reads them through the real store and access rule.

const DOCS_KEY = "mh.youthDocuments.v1";

/** Local ISO date `days` from today — same basis as the helpers. */
function day(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

let seq = 0;
function doc(over: Partial<YouthDocument>): YouthDocument {
  seq += 1;
  return {
    id: `doc-${seq}`,
    youthId: "",
    admissionId: null,
    catalogEntryId: null,
    documentType: "Consent/Agreement",
    documentName: `Consent ${seq}`,
    baseFolder: "Consents",
    effectiveFolder: "Consents",
    restricted: false,
    dateFiled: "2026-01-05",
    dateExecuted: "2026-01-02",
    expirationDate: null,
    renewalStatus: "unknown",
    descriptor: "",
    file: {
      name: "a.pdf",
      mediaType: "application/pdf",
      sizeBytes: 10,
      storageRef: `ref-${seq}`,
    },
    salesforceDocumentRecordId: null,
    salesforceFileVersionId: null,
    laserficheEntryId: null,
    sourceSystem: "prototype",
    syncState: "local-only",
    externalEventKey: null,
    createdBy: "Test",
    createdAt: "2026-01-05T00:00:00.000Z",
    lastModifiedBy: "Test",
    lastModifiedAt: "2026-01-05T00:00:00.000Z",
    ...over,
  };
}

async function boot(documents: YouthDocument[]) {
  window.localStorage.setItem(
    DOCS_KEY,
    JSON.stringify({ documents, events: {}, nextSeq: documents.length + 1 }),
  );
  vi.resetModules();
  const Y = await import("./mockYouthProgramData");
  const access = await import("./youthDocumentAccess");
  const fixtures = await import("./demo/youthDocumentFixtures");
  // Program 1: youth A and B active, C inactive. D is active elsewhere.
  const [A, B, C, D] = (await import("./mockConstituents")).CONSTITUENTS.filter(
    Y.isActiveYouthConstituent,
  ).map((c) => ({ id: c.id, name: c.name }));
  Y.setYouthProgramEnrollmentsData([
    { constituentId: A.id, programId: 1, active: true },
    { constituentId: B.id, programId: 1, active: true },
    { constituentId: C.id, programId: 1, active: false },
    { constituentId: D.id, programId: 2, active: true },
  ]);
  access.setDocumentAccessProvider(() => fixtures.TEST_ACCESS_BASELINE);
  return { Y, access, fixtures, A, B, C, D };
}

describe("getConsentsForProgram (US 18533)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    seq = 0;
  });

  it("lists only Consent/Agreement documents of youth active in the program", async () => {
    const env = await boot([]);
    const { A, B, C, D } = env;
    const { Y } = await boot([
      doc({ youthId: String(A.id), documentName: "A consent" }),
      doc({ youthId: String(A.id), documentType: "Health & Medical" }),
      doc({ youthId: String(A.id), documentType: "Consent/Agreement - Medication" }),
      doc({ youthId: String(B.id), documentName: "B consent" }),
      doc({ youthId: String(C.id), documentName: "C consent (inactive)" }),
      doc({ youthId: String(D.id), documentName: "D consent (other program)" }),
    ]);
    const rows = Y.getConsentsForProgram(1);
    expect(rows.map((r) => r.document.documentName).sort()).toEqual([
      "A consent",
      "B consent",
    ]);
    expect(rows.every((r) => r.document.documentType === Y.CONSENT_DOCUMENT_TYPE)).toBe(true);
    const a = rows.find((r) => r.document.documentName === "A consent")!;
    expect(a.youth).toEqual({ constituentId: A.id, name: A.name });
  });

  it("includes expired consents (no date cut-off)", async () => {
    const { A } = await boot([]);
    const { Y } = await boot([
      doc({ youthId: String(A.id), documentName: "Expired", expirationDate: day(-400) }),
      doc({ youthId: String(A.id), documentName: "Active", expirationDate: day(200) }),
    ]);
    expect(Y.getConsentsForProgram(1).map((r) => r.document.documentName)).toEqual([
      "Expired",
      "Active",
    ]);
  });

  it("leaves out restricted consents the current user can't view", async () => {
    const { A } = await boot([]);
    const { Y, access, fixtures } = await boot([
      doc({ youthId: String(A.id), documentName: "Open" }),
      doc({ youthId: String(A.id), documentName: "Restricted", restricted: true }),
    ]);
    expect(Y.getConsentsForProgram(1).map((r) => r.document.documentName)).toEqual(["Open"]);
    access.setDocumentAccessProvider(() => fixtures.TEST_ACCESS_RESTRICTED_ALL);
    expect(Y.getConsentsForProgram(1).map((r) => r.document.documentName).sort()).toEqual([
      "Open",
      "Restricted",
    ]);
  });

  it("sorts by expiration (empty last), then youth name, then document name", async () => {
    const { A, B } = await boot([]);
    const [first, second] = [A, B].sort((x, y) => x.name.localeCompare(y.name));
    const { Y } = await boot([
      doc({ youthId: String(second.id), documentName: "No date" }),
      doc({ youthId: String(second.id), documentName: "Later", expirationDate: day(20) }),
      doc({ youthId: String(second.id), documentName: "Same day 2nd youth", expirationDate: day(5) }),
      doc({ youthId: String(first.id), documentName: "Same day b", expirationDate: day(5) }),
      doc({ youthId: String(first.id), documentName: "Same day a", expirationDate: day(5) }),
      doc({ youthId: String(first.id), documentName: "Earliest", expirationDate: day(-3) }),
    ]);
    expect(Y.getConsentsForProgram(1).map((r) => r.document.documentName)).toEqual([
      "Earliest",
      "Same day a",
      "Same day b",
      "Same day 2nd youth",
      "Later",
      "No date",
    ]);
  });
});

describe("isNearingExpiry / isExpired (US 18533)", () => {
  it("uses today through today + 30 days, and before today for expired", async () => {
    const { Y } = await boot([]);
    expect(Y.isNearingExpiry(day(0))).toBe(true);
    expect(Y.isNearingExpiry(day(30))).toBe(true);
    expect(Y.isNearingExpiry(day(31))).toBe(false);
    expect(Y.isNearingExpiry(day(-1))).toBe(false);
    expect(Y.isNearingExpiry(null)).toBe(false);

    expect(Y.isExpired(day(-1))).toBe(true);
    expect(Y.isExpired(day(0))).toBe(false);
    expect(Y.isExpired(day(31))).toBe(false);
    expect(Y.isExpired(null)).toBe(false);
  });
});

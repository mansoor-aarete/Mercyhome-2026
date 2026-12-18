// @vitest-environment jsdom
// US 20579: Send for Attestation — the shared store (status derivation,
// send, resend only to pending, history order, all-or-nothing writes, seed
// only when empty), the eligibility rule, the shared documentKey and the
// recipient rules (youth + active parents/guardians from Relationships).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  ATTESTATION_STORAGE_KEY,
  SELECT_RECIPIENT_MESSAGE,
  __attestForTest,
  __resetAttestationsForTest,
  attestationDocumentKey,
  completionDate,
  deriveAttestationStatus,
  documentAttestationStatus,
  formatAttestationTime,
  getAttestationRequests,
  isAttestationEligible,
  latestRequest,
  refreshAttestationsFromStorage,
  requestsForDocument,
  resendAttestation,
  sendForAttestation,
  type AttestationRequest,
} from "./attestationRequestStore"
import {
  additionalSignatoryOptions,
  requiredSignatories,
} from "../lib/attestationRecipients"

const PUBLICITY = "consent-forms-2-yc-form-100-14-publicity-release"
const INFORMED = "consent-forms-1-yc-form-100-04-informed-consent-for-physical-and-mental-health-treatme"
const TEXT_EMAIL = "consent-forms-12-yc-form-100-21-consent-to-text-and-email"
const RUSH = "consent-forms-4-yc-form-100-26-rush-consent-form"

const all = () => {
  const read = getAttestationRequests()
  if (read.status !== "ok") throw new Error(read.message)
  return read.requests
}
const statusOf = (key: string, youthId = "1") => documentAttestationStatus(all(), youthId, key)
const YOUTH = { constituentId: "1", name: "Emily Johnson", role: "Youth" as const }
const MOTHER = { constituentId: "rel-101", name: "Emily Bear", role: "Parent/Guardian" as const }
const doc = (key: string, recipients = [YOUTH, MOTHER]) => ({
  documentKey: key,
  documentName: key,
  documentType: "Consent/Agreement",
  recipients,
})

beforeEach(() => __resetAttestationsForTest(true))
afterEach(() => {
  vi.restoreAllMocks()
  __resetAttestationsForTest(true)
})

describe("status derivation", () => {
  const base: AttestationRequest = {
    id: "ATT-0099",
    youthId: "1",
    documentKey: "k",
    documentName: "k",
    documentType: "Consent/Agreement",
    sentAt: "2026-12-01T10:00:00.000Z",
    sentBy: "Staff",
    status: "Active",
    recipients: [
      { ...YOUTH, status: "Pending", lastSentAt: "2026-12-01T10:00:00.000Z" },
      { ...MOTHER, status: "Pending", lastSentAt: "2026-12-01T10:00:00.000Z" },
    ],
    events: [],
  }
  const attested = (n: number): AttestationRequest => ({
    ...base,
    recipients: base.recipients.map((r, i) =>
      i < n ? { ...r, status: "Attested", attestedAt: `2026-12-0${2 + i}T10:00:00.000Z` } : r,
    ),
  })

  it("Not Sent / Pending / Partially / Attested / Cancelled", () => {
    expect(deriveAttestationStatus(undefined)).toBe("Not Sent")
    expect(deriveAttestationStatus(attested(0))).toBe("Pending Attestation")
    expect(deriveAttestationStatus(attested(1))).toBe("Partially Attested")
    expect(deriveAttestationStatus(attested(2))).toBe("Attested")
    expect(deriveAttestationStatus({ ...attested(2), status: "Cancelled" })).toBe("Cancelled")
  })

  it("completion date only when everyone attested (the latest attestation)", () => {
    expect(completionDate(attested(1))).toBe("")
    expect(completionDate(attested(2))).toBe("2026-12-03T10:00:00.000Z")
  })

  it("dates as MM/DD/YYYY h:mm AM/PM", () => {
    expect(formatAttestationTime("2026-12-08T15:00:00.000Z")).toMatch(/^12\/0[78]\/2026 \d{1,2}:\d{2} (AM|PM)$/)
    expect(formatAttestationTime(undefined)).toBe("")
  })
})

describe("demo seed (Emily Johnson, Constituent 1)", () => {
  it("one Pending, one Partially (resent), one Attested; the rest Not Sent", () => {
    expect(statusOf(PUBLICITY)).toBe("Pending Attestation")
    expect(statusOf(INFORMED)).toBe("Partially Attested")
    expect(statusOf(TEXT_EMAIL)).toBe("Attested")
    expect(statusOf(RUSH)).toBe("Not Sent")
    const partial = latestRequest(all(), "1", INFORMED)!
    expect(partial.recipients).toHaveLength(2)
    expect(partial.events.map((e) => e.action)).toEqual(["Sent", "Resent"])
    // Another youth has nothing.
    expect(statusOf(PUBLICITY, "2")).toBe("Not Sent")
  })

  it("history is newest first (an older cancelled request below)", () => {
    const history = requestsForDocument(all(), "1", TEXT_EMAIL)
    expect(history.map((r) => r.id)).toEqual(["ATT-0004", "ATT-0003"])
    expect(history.map(deriveAttestationStatus)).toEqual(["Attested", "Cancelled"])
  })

  it("seeds only while nothing was ever saved", () => {
    __resetAttestationsForTest(false)
    window.localStorage.setItem(
      ATTESTATION_STORAGE_KEY,
      JSON.stringify({ version: 1, nextSeq: 1, requests: [] }),
    )
    refreshAttestationsFromStorage()
    expect(all()).toHaveLength(0)
    window.localStorage.removeItem(ATTESTATION_STORAGE_KEY)
    refreshAttestationsFromStorage()
    expect(all().length).toBeGreaterThan(0)
  })
})

describe("send", () => {
  const NOW = new Date("2026-12-18T16:00:00.000Z")

  it("several documents at once: one Pending request each, with a Sent event", () => {
    const res = sendForAttestation({ youthId: "1", documents: [doc(RUSH), doc("other")], by: "Staff A", now: NOW })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.requests).toHaveLength(2)
    expect(statusOf(RUSH)).toBe("Pending Attestation")
    const r = latestRequest(all(), "1", RUSH)!
    expect(r.sentBy).toBe("Staff A")
    expect(r.events).toEqual([
      { at: NOW.toISOString(), by: "Staff A", action: "Sent", recipients: ["1", "rel-101"] },
    ])
    expect(r.recipients.every((x) => x.status === "Pending" && x.lastSentAt === NOW.toISOString())).toBe(true)
  })

  it("an already-sent document gets a new request; completed attestations are kept", () => {
    const res = sendForAttestation({ youthId: "1", documents: [doc(INFORMED)], now: NOW })
    expect(res.ok).toBe(true)
    const history = requestsForDocument(all(), "1", INFORMED)
    expect(history).toHaveLength(2)
    const [fresh] = history
    expect(fresh.recipients.find((r) => r.constituentId === "1")?.status).toBe("Attested")
    expect(fresh.recipients.find((r) => r.constituentId === "rel-101")?.status).toBe("Pending")
    expect(statusOf(INFORMED)).toBe("Partially Attested")
  })

  it("a document with nobody selected blocks the whole send (nothing saved)", () => {
    const before = JSON.stringify(all())
    const res = sendForAttestation({ youthId: "1", documents: [doc(RUSH), doc("x", [])], now: NOW })
    expect(res).toEqual({ ok: false, error: SELECT_RECIPIENT_MESSAGE })
    expect(SELECT_RECIPIENT_MESSAGE).toBe("Select at least one recipient.")
    expect(JSON.stringify(all())).toBe(before)
  })

  it("all-or-nothing: a failed storage write changes nothing", () => {
    const before = JSON.stringify(all())
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    const res = sendForAttestation({ youthId: "1", documents: [doc(RUSH)], now: NOW })
    expect(res.ok).toBe(false)
    expect(JSON.stringify(all())).toBe(before)
    expect(statusOf(RUSH)).toBe("Not Sent")
  })

  it("a recipient attesting moves Pending → Partially → Attested", () => {
    sendForAttestation({ youthId: "1", documents: [doc(RUSH)], now: NOW })
    const id = latestRequest(all(), "1", RUSH)!.id
    __attestForTest(id, "1", "2026-12-19T10:00:00.000Z")
    expect(statusOf(RUSH)).toBe("Partially Attested")
    __attestForTest(id, "rel-101", "2026-12-20T10:00:00.000Z")
    expect(statusOf(RUSH)).toBe("Attested")
  })
})

describe("resend", () => {
  it("only to pending recipients; attested ones untouched", () => {
    const request = latestRequest(all(), "1", INFORMED)!
    const youthBefore = request.recipients.find((r) => r.constituentId === "1")!
    const at = new Date("2026-12-18T17:00:00.000Z")
    const res = resendAttestation(request.id, { by: "Staff B", now: at })
    expect(res.ok).toBe(true)
    const after = latestRequest(all(), "1", INFORMED)!
    expect(after.recipients.find((r) => r.constituentId === "1")).toEqual(youthBefore)
    expect(after.recipients.find((r) => r.constituentId === "rel-101")?.lastSentAt).toBe(at.toISOString())
    expect(after.events.at(-1)).toEqual({ at: at.toISOString(), by: "Staff B", action: "Resent", recipients: ["rel-101"] })
    expect(statusOf(INFORMED)).toBe("Partially Attested")
  })

  it("nothing to resend once everyone attested, or for a cancelled request", () => {
    expect(resendAttestation("ATT-0004").ok).toBe(false)
    expect(resendAttestation("ATT-0003").ok).toBe(false)
  })
})

describe("rules", () => {
  it("eligibility: consent / agreement and release of information only", () => {
    for (const t of ["Consent/Agreement", "Consent/Agreement - CC", "Consent/Agreement - Medication", "Release of Information"])
      expect(isAttestationEligible(t)).toBe(true)
    for (const t of ["Identification", "Legal", "Health & Medical", "Treatment Planning"])
      expect(isAttestationEligible(t)).toBe(false)
  })

  it("documentKey: a checklist entry's id, so the Documents tab finds the same request", () => {
    expect(
      attestationDocumentKey(
        "Consent/Agreement",
        "YC-FORM-100.04 - Informed Consent for Physical and Mental Health Treatment",
      ),
    ).toBe(INFORMED)
    expect(attestationDocumentKey("Consent/Agreement", "Demo Consent (annual)")).toBe(
      "Consent/Agreement::Demo Consent (annual)",
    )
  })

  it("recipients: the youth + active parents/guardians; others can be added", () => {
    expect(requiredSignatories("1")).toEqual([YOUTH, MOTHER])
    expect(additionalSignatoryOptions("1")).toEqual([
      { constituentId: "rel-102", name: "Gus Bear", role: "Parent/Guardian" },
    ])
    // Youth 12: Linda Piggy (Mother) is required; the inactive former foster
    // parent is never offered.
    expect(requiredSignatories("12").map((p) => p.name)).toContain("Linda Piggy")
    expect(additionalSignatoryOptions("12").map((p) => p.name)).not.toContain("Dana Moss")
  })
})

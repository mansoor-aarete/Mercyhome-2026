// Send for Attestation (US 20579) — one shared store of attestation requests,
// owned by the youth's Constituent ID. The Documents Checklist and the
// youth's Documents tab both read it, so they always show the same status,
// signatories and history.
//
// A request is one predefined document (a template: the checklist entry or
// the Documents tab's document type + name, see attestationDocumentKey) sent
// to one or more recipients — the youth and/or parents/guardians. Each
// recipient is Pending until they attest. The overall Attestation Status is
// DERIVED from the latest request (never stored separately); "Cancelled" is
// set only by data — this story has no cancel action.
//
// PROTOTYPE ONLY (ticket "Out of scope"): no e-signing, Client Portal,
// emails or notifications — sending and resending only save the request
// here; nobody is contacted.
//
// Persistence: same convention as the other stores (readmissionRequestStore,
// roiTrackingStore) — one versioned localStorage key, all-or-nothing writes,
// useSyncExternalStore. Data that cannot be read is reported, left in
// storage as found and never overwritten. Until the first save the demo
// seed below is shown.

import { useSyncExternalStore } from "react"
import { CHECKLIST_ITEM_BY_ID } from "./admissionsDocumentChecklistCatalog"
import { CURRENT_USER_NAME } from "./mockProgramsData"
import { formatMdy, time24To12 } from "../lib/dateFormat"

export const ATTESTATION_STORAGE_KEY = "mh.attestationRequests.us20579.v1"
const SCHEMA_VERSION = 1 as const
const ID_PREFIX = "ATT-"

export type AttestationRole = "Youth" | "Parent/Guardian"
export type RecipientStatus = "Pending" | "Attested"

export interface AttestationRecipient {
  constituentId: string
  name: string
  role: AttestationRole
  status: RecipientStatus
  /** ISO timestamp, once attested. */
  attestedAt?: string
  /** ISO timestamp of the latest send or resend to this person. */
  lastSentAt: string
}

export interface AttestationEvent {
  /** ISO timestamp. */
  at: string
  by: string
  action: "Sent" | "Resent"
  /** Constituent IDs this event went to. */
  recipients: string[]
}

export interface AttestationRequest {
  id: string
  /** The youth's Constituent ID. */
  youthId: string
  /** Stable id of the predefined document (see attestationDocumentKey). */
  documentKey: string
  documentName: string
  documentType: string
  /** ISO timestamp. */
  sentAt: string
  sentBy: string
  recipients: AttestationRecipient[]
  /** Stored request state. "Cancelled" is set only by data in this story. */
  status: "Active" | "Cancelled"
  events: AttestationEvent[]
}

export const ATTESTATION_STATUSES = [
  "Not Sent",
  "Pending Attestation",
  "Partially Attested",
  "Attested",
  "Cancelled",
] as const
export type AttestationStatus = (typeof ATTESTATION_STATUSES)[number]

// ─── Rules ──────────────────────────────────────────────────────────────────

/**
 * Which documents can be sent for attestation: consent / agreement and
 * release-of-information documents. Same rule US 20513 uses for "Click to
 * renew" — Release of Information and every Consent/Agreement type
 * (Consent/Agreement, - CC, - Medication). The ONE place this is decided.
 */
export function isAttestationEligible(documentType: string): boolean {
  return (
    documentType === "Release of Information" ||
    documentType.startsWith("Consent/Agreement")
  )
}

/**
 * Stable id of a predefined document. A document that is a Documents
 * Checklist entry (same Document Type and Document Name) gets that entry's
 * id, so the checklist row and the uploaded document on the Documents tab
 * share one status; any other document type + name gets "type::name".
 */
export function attestationDocumentKey(
  documentType: string,
  documentName: string,
): string {
  for (const item of CHECKLIST_ITEM_BY_ID.values())
    if (item.documentType === documentType && item.documentName === documentName)
      return item.id
  return `${documentType}::${documentName}`
}

/** Overall status of one request (undefined = never sent). */
export function deriveAttestationStatus(
  request: AttestationRequest | undefined,
): AttestationStatus {
  if (!request) return "Not Sent"
  if (request.status === "Cancelled") return "Cancelled"
  const attested = request.recipients.filter((r) => r.status === "Attested").length
  if (attested === 0) return "Pending Attestation"
  return attested === request.recipients.length ? "Attested" : "Partially Attested"
}

/** "MM/DD/YYYY h:mm AM/PM" for an ISO timestamp ("" when missing). */
export function formatAttestationTime(iso: string | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ""
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  return `${formatMdy(d)} ${time24To12(hm)}`
}

/** When every recipient had attested (the latest attestation), else "". */
export function completionDate(request: AttestationRequest): string {
  if (deriveAttestationStatus(request) !== "Attested") return ""
  return request.recipients
    .map((r) => r.attestedAt ?? "")
    .sort()
    .at(-1) ?? ""
}

/** Resend timestamps of a request, oldest first. */
export function resendDates(request: AttestationRequest): string[] {
  return request.events.filter((e) => e.action === "Resent").map((e) => e.at)
}

// ─── Demo seed ──────────────────────────────────────────────────────────────
// Emily Johnson (Constituent 1, "Demo – US 20093"): one document Pending
// Attestation, one Partially Attested (2 recipients, 1 done, resent), one
// Attested (with an older cancelled request below it in the history); every
// other document is Not Sent. Recipients are her real relationship rows.

const DEMO_YOUTH = { constituentId: "1", name: "Emily Johnson", role: "Youth" as const }
const DEMO_MOTHER = { constituentId: "rel-101", name: "Emily Bear", role: "Parent/Guardian" as const }
const SEED_BY = CURRENT_USER_NAME

const PUBLICITY = "consent-forms-2-yc-form-100-14-publicity-release"
const INFORMED = "consent-forms-1-yc-form-100-04-informed-consent-for-physical-and-mental-health-treatme"
const TEXT_EMAIL = "consent-forms-12-yc-form-100-21-consent-to-text-and-email"

const seedDoc = (key: string) => {
  const item = CHECKLIST_ITEM_BY_ID.get(key)
  return {
    documentKey: key,
    documentName: item?.documentName ?? key,
    documentType: item?.documentType ?? "Consent/Agreement",
  }
}

function seedRequests(): AttestationRequest[] {
  return [
    {
      id: "ATT-0004",
      youthId: "1",
      ...seedDoc(TEXT_EMAIL),
      sentAt: "2026-11-20T15:00:00.000Z",
      sentBy: SEED_BY,
      status: "Active",
      recipients: [
        { ...DEMO_YOUTH, status: "Attested", attestedAt: "2026-11-21T17:10:00.000Z", lastSentAt: "2026-11-20T15:00:00.000Z" },
        { ...DEMO_MOTHER, status: "Attested", attestedAt: "2026-11-23T14:45:00.000Z", lastSentAt: "2026-11-20T15:00:00.000Z" },
      ],
      events: [
        { at: "2026-11-20T15:00:00.000Z", by: SEED_BY, action: "Sent", recipients: ["1", "rel-101"] },
      ],
    },
    {
      id: "ATT-0003",
      youthId: "1",
      ...seedDoc(TEXT_EMAIL),
      sentAt: "2026-11-02T16:30:00.000Z",
      sentBy: SEED_BY,
      status: "Cancelled",
      recipients: [
        { ...DEMO_YOUTH, status: "Pending", lastSentAt: "2026-11-02T16:30:00.000Z" },
      ],
      events: [
        { at: "2026-11-02T16:30:00.000Z", by: SEED_BY, action: "Sent", recipients: ["1"] },
      ],
    },
    {
      id: "ATT-0002",
      youthId: "1",
      ...seedDoc(INFORMED),
      sentAt: "2026-12-01T16:00:00.000Z",
      sentBy: SEED_BY,
      status: "Active",
      recipients: [
        { ...DEMO_YOUTH, status: "Attested", attestedAt: "2026-12-02T14:15:00.000Z", lastSentAt: "2026-12-01T16:00:00.000Z" },
        { ...DEMO_MOTHER, status: "Pending", lastSentAt: "2026-12-08T15:00:00.000Z" },
      ],
      events: [
        { at: "2026-12-01T16:00:00.000Z", by: SEED_BY, action: "Sent", recipients: ["1", "rel-101"] },
        { at: "2026-12-08T15:00:00.000Z", by: SEED_BY, action: "Resent", recipients: ["rel-101"] },
      ],
    },
    {
      id: "ATT-0001",
      youthId: "1",
      ...seedDoc(PUBLICITY),
      sentAt: "2026-12-10T15:30:00.000Z",
      sentBy: SEED_BY,
      status: "Active",
      recipients: [
        { ...DEMO_YOUTH, status: "Pending", lastSentAt: "2026-12-10T15:30:00.000Z" },
        { ...DEMO_MOTHER, status: "Pending", lastSentAt: "2026-12-10T15:30:00.000Z" },
      ],
      events: [
        { at: "2026-12-10T15:30:00.000Z", by: SEED_BY, action: "Sent", recipients: ["1", "rel-101"] },
      ],
    },
  ]
}

interface Persisted {
  version: typeof SCHEMA_VERSION
  nextSeq: number
  requests: AttestationRequest[]
}

const seeded = (): Persisted => ({ version: SCHEMA_VERSION, nextSeq: 5, requests: seedRequests() })

// ─── Validation of stored data ──────────────────────────────────────────────

const isStr = (v: unknown): v is string => typeof v === "string"

function isRecipient(v: unknown): v is AttestationRecipient {
  if (!v || typeof v !== "object") return false
  const r = v as Record<string, unknown>
  return (
    isStr(r.constituentId) &&
    isStr(r.name) &&
    (r.role === "Youth" || r.role === "Parent/Guardian") &&
    (r.status === "Pending" || r.status === "Attested") &&
    (r.attestedAt === undefined || isStr(r.attestedAt)) &&
    isStr(r.lastSentAt)
  )
}

function isEvent(v: unknown): v is AttestationEvent {
  if (!v || typeof v !== "object") return false
  const e = v as Record<string, unknown>
  return (
    isStr(e.at) &&
    isStr(e.by) &&
    (e.action === "Sent" || e.action === "Resent") &&
    Array.isArray(e.recipients) &&
    e.recipients.every(isStr)
  )
}

function isRequest(v: unknown): v is AttestationRequest {
  if (!v || typeof v !== "object") return false
  const r = v as Record<string, unknown>
  return (
    isStr(r.id) &&
    r.id.startsWith(ID_PREFIX) &&
    isStr(r.youthId) &&
    isStr(r.documentKey) &&
    isStr(r.documentName) &&
    isStr(r.documentType) &&
    isStr(r.sentAt) &&
    isStr(r.sentBy) &&
    (r.status === "Active" || r.status === "Cancelled") &&
    Array.isArray(r.recipients) &&
    r.recipients.length > 0 &&
    r.recipients.every(isRecipient) &&
    Array.isArray(r.events) &&
    r.events.every(isEvent)
  )
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(ATTESTATION_STORAGE_KEY)
  } catch {
    return { data: seeded(), health: "ok" }
  }
  // Seed only while nothing has ever been saved.
  if (raw === null) return { data: seeded(), health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.requests) &&
      p.requests.every(isRequest) &&
      new Set(p.requests.map((r) => r.id)).size === p.requests.length
    )
      return { data: p as Persisted, health: "ok" }
  } catch {
    // fall through
  }
  return { data: seeded(), health: "unreadable" }
}

const initial = load()
let state = initial.data
let health: Health = initial.health
const listeners = new Set<() => void>()

export type AttestationRead =
  | { status: "ok"; requests: readonly AttestationRequest[] }
  | { status: "error"; message: string }

export const ATTESTATION_UNREADABLE =
  "Saved attestation requests can't be read, so they aren't shown or changed. The saved data has been left as it is."

function toRead(): AttestationRead {
  return health === "ok"
    ? { status: "ok", requests: state.requests }
    : { status: "error", message: ATTESTATION_UNREADABLE }
}
let snapshot = toRead()

function publish() {
  snapshot = toRead()
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Picks up saves from another tab (or a reload) before reading/writing. */
export function refreshAttestationsFromStorage(): void {
  const fresh = load()
  if (fresh.health !== health || JSON.stringify(fresh.data) !== JSON.stringify(state)) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === ATTESTATION_STORAGE_KEY || e.key === null) refreshAttestationsFromStorage()
  })

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(ATTESTATION_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export function useAttestationRequests(): AttestationRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

export function getAttestationRequests(): AttestationRead {
  refreshAttestationsFromStorage()
  return snapshot
}

/** One document's requests for one youth, newest first. */
export function requestsForDocument(
  requests: readonly AttestationRequest[],
  youthId: string,
  documentKey: string,
): AttestationRequest[] {
  return requests
    .filter((r) => r.youthId === youthId && r.documentKey === documentKey)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt) || b.id.localeCompare(a.id))
}

/** The request the document's status comes from (newest), if any. */
export function latestRequest(
  requests: readonly AttestationRequest[],
  youthId: string,
  documentKey: string,
): AttestationRequest | undefined {
  return requestsForDocument(requests, youthId, documentKey)[0]
}

/** Status of one document for one youth (same answer on both screens). */
export function documentAttestationStatus(
  requests: readonly AttestationRequest[],
  youthId: string,
  documentKey: string,
): AttestationStatus {
  return deriveAttestationStatus(latestRequest(requests, youthId, documentKey))
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export const SELECT_RECIPIENT_MESSAGE = "Select at least one recipient."

export interface AttestationSendDocument {
  documentKey: string
  documentName: string
  documentType: string
  recipients: Pick<AttestationRecipient, "constituentId" | "name" | "role">[]
}

export type AttestationResult =
  | { ok: true; requests: AttestationRequest[] }
  | { ok: false; error: string }

const UNSAVED = "The attestation request could not be saved. Nothing was changed."

function blocked(): AttestationResult | null {
  refreshAttestationsFromStorage()
  return health === "ok" ? null : { ok: false, error: ATTESTATION_UNREADABLE }
}

/**
 * Sends one or more documents for attestation: one new request per
 * document. All documents are saved, or none. A document that was already
 * sent gets a NEW request; anyone who already attested the previous request
 * stays Attested (completed attestations are kept, nothing is reset).
 */
export function sendForAttestation(input: {
  youthId: string
  documents: AttestationSendDocument[]
  by?: string
  now?: Date
}): AttestationResult {
  const stop = blocked()
  if (stop) return stop
  if (!input.youthId || input.documents.length === 0)
    return { ok: false, error: UNSAVED }
  if (input.documents.some((d) => d.recipients.length === 0))
    return { ok: false, error: SELECT_RECIPIENT_MESSAGE }
  const at = (input.now ?? new Date()).toISOString()
  const by = input.by ?? CURRENT_USER_NAME
  let seq = state.nextSeq
  const created = input.documents.map((doc): AttestationRequest => {
    const previous = latestRequest(state.requests, input.youthId, doc.documentKey)
    const unique = doc.recipients.filter(
      (r, i, all) => all.findIndex((x) => x.constituentId === r.constituentId) === i,
    )
    return {
      id: `${ID_PREFIX}${String(seq++).padStart(4, "0")}`,
      youthId: input.youthId,
      documentKey: doc.documentKey,
      documentName: doc.documentName,
      documentType: doc.documentType,
      sentAt: at,
      sentBy: by,
      status: "Active",
      recipients: unique.map((r) => {
        const done =
          previous?.status === "Active"
            ? previous.recipients.find(
                (p) => p.constituentId === r.constituentId && p.status === "Attested",
              )
            : undefined
        return done
          ? { ...r, status: "Attested", attestedAt: done.attestedAt, lastSentAt: done.lastSentAt }
          : { ...r, status: "Pending", lastSentAt: at }
      }),
      events: [
        { at, by, action: "Sent", recipients: unique.map((r) => r.constituentId) },
      ],
    }
  })
  const ok = commit({
    version: SCHEMA_VERSION,
    nextSeq: seq,
    requests: [...created, ...state.requests],
  })
  return ok ? { ok: true, requests: created } : { ok: false, error: UNSAVED }
}

/** Recipients of a request who have not attested yet. */
export const pendingRecipients = (request: AttestationRequest) =>
  request.recipients.filter((r) => r.status === "Pending")

/**
 * Resend: only to the recipients still Pending — a "Resent" event and a
 * new lastSentAt for them; attested recipients are untouched.
 */
export function resendAttestation(
  requestId: string,
  opts: { by?: string; now?: Date } = {},
): AttestationResult {
  const stop = blocked()
  if (stop) return stop
  const request = state.requests.find((r) => r.id === requestId)
  if (!request || request.status !== "Active")
    return { ok: false, error: UNSAVED }
  const pending = pendingRecipients(request)
  if (pending.length === 0)
    return { ok: false, error: "Everyone has already attested this document." }
  const at = (opts.now ?? new Date()).toISOString()
  const by = opts.by ?? CURRENT_USER_NAME
  const ids = new Set(pending.map((r) => r.constituentId))
  const updated: AttestationRequest = {
    ...request,
    recipients: request.recipients.map((r) =>
      ids.has(r.constituentId) ? { ...r, lastSentAt: at } : r,
    ),
    events: [...request.events, { at, by, action: "Resent", recipients: [...ids] }],
  }
  const ok = commit({
    ...state,
    requests: state.requests.map((r) => (r.id === requestId ? updated : r)),
  })
  return ok ? { ok: true, requests: [updated] } : { ok: false, error: UNSAVED }
}

// ─── Test support ───────────────────────────────────────────────────────────

/** Test only: a recipient attests (the portal is out of scope). */
export function __attestForTest(requestId: string, constituentId: string, at: string): boolean {
  return commit({
    ...state,
    requests: state.requests.map((r) =>
      r.id !== requestId
        ? r
        : {
            ...r,
            recipients: r.recipients.map((x) =>
              x.constituentId === constituentId ? { ...x, status: "Attested", attestedAt: at } : x,
            ),
          },
    ),
  })
}

export function __resetAttestationsForTest(seed = true): void {
  try {
    window.localStorage.removeItem(ATTESTATION_STORAGE_KEY)
  } catch {
    // ignore
  }
  state = seed ? seeded() : { version: SCHEMA_VERSION, nextSeq: 1, requests: [] }
  health = "ok"
  publish()
}

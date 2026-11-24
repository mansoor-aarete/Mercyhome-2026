import { useMemo, useSyncExternalStore } from "react"
import { scopeIsValid, scopeKey } from "../lib/youthDocumentOwner"
import {
  calculateExpiration,
  findCatalogEntry,
  findEntryByTypeAndName,
  isValidIsoDate,
} from "./youthDocumentCatalog"
import { currentDocumentAccess } from "./youthDocumentAccess"
import { resolveYouthDocument } from "./youthDocumentStore"
import { seedROIData } from "./roiTrackingSeed"
import type { DocumentOwnerScope } from "./youthDocumentTypes"

const STORAGE_KEY = "mh.roiRecords.v1"
const DOCUMENT_TYPE = "Release of Information"

export const ROI_STATUSES = [
  "",
  "Signed",
  "Sent",
  "Partially Received",
  "Completed",
] as const

export type ROIStatus = typeof ROI_STATUSES[number]

export interface ROIRecord {
  id: string
  ownerKey: string
  organization: string
  documentName: string
  catalogEntryId: string | null
  recipient: string
  receivedDate: string | null
  executedDate: string | null
  roiPassedDate: string | null
  dateSent: string | null
  followUpNotes: string
  status: ROIStatus
  linkedDocumentId: string | null
  createdAt: string
  createdBy: string
  updatedAt: string
  updatedBy: string
}

export interface ROIInput {
  organization: string
  documentName: string
  recipient: string
  receivedDate: string | null
  executedDate: string | null
  roiPassedDate: string | null
  dateSent: string | null
  followUpNotes: string
  status: ROIStatus
  linkedDocumentId: string | null
}

export type ROIFieldErrors = Partial<Record<keyof ROIInput | "_form", string>>

interface ROISuccess<T> {
  ok: true
  value: T
}

interface ROIFailure {
  ok: false
  fieldErrors: ROIFieldErrors
}

export type ROIResult<T = ROIRecord> = ROISuccess<T> | ROIFailure

export interface EffectiveROIRecord extends ROIRecord {
  expirationDate: string | null
}

interface Persisted {
  records: ROIRecord[]
  nextSeq: number
}

const EMPTY: Persisted = { records: [], nextSeq: 1 }

const isString = (value: unknown): value is string => typeof value === "string"
const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value)

function isROIRecord(value: unknown): value is ROIRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const record = value as Partial<ROIRecord>
  return (
    isString(record.id) &&
    /^ROI-\d{6,}$/.test(record.id) &&
    isString(record.ownerKey) &&
    isString(record.organization) &&
    isString(record.documentName) &&
    isNullableString(record.catalogEntryId) &&
    isString(record.recipient) &&
    isNullableString(record.receivedDate) &&
    isNullableString(record.executedDate) &&
    isNullableString(record.roiPassedDate) &&
    isNullableString(record.dateSent) &&
    isString(record.followUpNotes) &&
    (ROI_STATUSES as readonly unknown[]).includes(record.status) &&
    isNullableString(record.linkedDocumentId) &&
    isString(record.createdAt) &&
    isString(record.createdBy) &&
    isString(record.updatedAt) &&
    isString(record.updatedBy)
  )
}

interface Loaded {
  data: Persisted
  readable: boolean
}

function load(): Loaded {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { data: EMPTY, readable: true }
  }
  // Never saved → start from the sample records (US 20331).
  if (raw === null) return { data: seedROIData(), readable: true }
  try {
    const parsed = JSON.parse(raw) as Partial<Persisted> | null
    if (
      parsed &&
      Array.isArray(parsed.records) &&
      parsed.records.every(isROIRecord) &&
      new Set(parsed.records.map((record) => record.id)).size ===
        parsed.records.length &&
      Number.isInteger(parsed.nextSeq) &&
      Number(parsed.nextSeq) > 0 &&
      parsed.records.every(
        (record) => Number(record.id.slice("ROI-".length)) < parsed.nextSeq!,
      )
    )
      return { data: parsed as Persisted, readable: true }
  } catch {
    // The stored value is preserved and writes remain blocked.
  }
  return { data: EMPTY, readable: false }
}

const loaded = load()
let state = loaded.data
const storageReadable = loaded.readable
let version = 0
const listeners = new Set<() => void>()

function commit(next: Persisted): boolean {
  if (!storageReadable) return false
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  version++
  listeners.forEach((listener) => listener())
  return true
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const ownerKey = (scope: DocumentOwnerScope) =>
  `${scope.primary.kind}:${scope.primary.id}`

const ownerKeys = (scope: DocumentOwnerScope) =>
  new Set(scope.owners.map((owner) => `${owner.kind}:${owner.id}`))

function recordsForScope(scope: DocumentOwnerScope): ROIRecord[] {
  if (!scopeIsValid(scope)) return []
  const keys = ownerKeys(scope)
  return state.records.filter((record) => keys.has(record.ownerKey))
}

export function useROIRecords(scope: DocumentOwnerScope | null): ROIRecord[] {
  const currentVersion = useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  )
  const key = scopeKey(scope)
  return useMemo(
    () => (scope ? recordsForScope(scope) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, currentVersion],
  )
}

export interface ScopedROIRecord {
  record: ROIRecord
  /** The owner scope the record belongs to (the youth it is shown under). */
  scope: DocumentOwnerScope
}

/**
 * Records for several owners at once (US 20331, Admissions ROI Tracking),
 * each paired with the scope it belongs to. Scopes are read in order and a
 * record is listed once, under the first scope that owns it.
 */
export function recordsForScopes(
  scopes: readonly DocumentOwnerScope[],
): ScopedROIRecord[] {
  const seen = new Set<string>()
  const result: ScopedROIRecord[] = []
  scopes.forEach((scope) => {
    recordsForScope(scope).forEach((record) => {
      if (seen.has(record.id)) return
      seen.add(record.id)
      result.push({ record, scope })
    })
  })
  return result
}

export function useAllROIRecords(
  scopes: readonly DocumentOwnerScope[],
): ScopedROIRecord[] {
  const currentVersion = useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  )
  const key = scopes.map(scopeKey).join("||")
  return useMemo(
    () => recordsForScopes(scopes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, currentVersion],
  )
}

function linkedDocument(
  linkedDocumentId: string | null,
  scope: DocumentOwnerScope | null,
) {
  if (!linkedDocumentId || !scope) return null
  const result = resolveYouthDocument(linkedDocumentId, { scope })
  return result.ok ? result.value : null
}

export function validateROIInput(
  input: ROIInput,
  scope: DocumentOwnerScope | null,
): ROIFieldErrors {
  const errors: ROIFieldErrors = {}
  if (!input.organization.trim())
    errors.organization = "Organization/Individual is required."
  if (!input.documentName) {
    errors.documentName = "Document Name is required."
  } else if (!findEntryByTypeAndName(DOCUMENT_TYPE, input.documentName)) {
    errors.documentName =
      "Select an approved Release of Information Document Name."
  }
  if (!linkedDocument(input.linkedDocumentId, scope) && !input.receivedDate)
    errors.receivedDate = "Received Date is required."

  const dates: Array<[keyof Pick<ROIInput, "receivedDate" | "executedDate" | "roiPassedDate" | "dateSent">, string | null]> =
    [
      ["receivedDate", input.receivedDate],
      ["executedDate", input.executedDate],
      ["roiPassedDate", input.roiPassedDate],
      ["dateSent", input.dateSent],
    ]
  dates.forEach(([field, value]) => {
    if (value && !isValidIsoDate(value)) errors[field] = "Enter a valid date."
  })
  if (!(ROI_STATUSES as readonly unknown[]).includes(input.status))
    errors.status = "Select a valid status."
  return errors
}

function writeBlocked(hasActor: boolean): ROIResult<never> | null {
  if (!storageReadable)
    return {
      ok: false,
      fieldErrors: {
        _form: "Saved ROI records could not be read, so nothing was changed.",
      },
    }
  if (!hasActor)
    return {
      ok: false,
      fieldErrors: { _form: "The current user could not be identified." },
    }
  return null
}

function invalidScope(): ROIResult<never> {
  return {
    ok: false,
    fieldErrors: { _form: "The record owner could not be verified." },
  }
}

function storageFailure(): ROIResult<never> {
  return {
    ok: false,
    fieldErrors: { _form: "The ROI record could not be saved." },
  }
}

const cleaned = (input: ROIInput): ROIInput => ({
  ...input,
  organization: input.organization.trim(),
  documentName: input.documentName.trim(),
  recipient: input.recipient.trim(),
  followUpNotes: input.followUpNotes.trim(),
})

export function createROIRecord(
  scope: DocumentOwnerScope,
  input: ROIInput,
): ROIResult {
  const actor = currentDocumentAccess().actor
  const blocked = writeBlocked(actor !== null)
  if (blocked) return blocked
  if (!scopeIsValid(scope)) return invalidScope()
  const fieldErrors = validateROIInput(input, scope)
  const entry = findEntryByTypeAndName(DOCUMENT_TYPE, input.documentName)
  if (Object.keys(fieldErrors).length || !entry)
    return { ok: false, fieldErrors }

  const now = new Date().toISOString()
  const record: ROIRecord = {
    id: `ROI-${String(state.nextSeq).padStart(6, "0")}`,
    ownerKey: ownerKey(scope),
    ...cleaned(input),
    catalogEntryId: entry.id,
    createdAt: now,
    createdBy: actor!.name,
    updatedAt: now,
    updatedBy: actor!.name,
  }
  return commit({
    records: [...state.records, record],
    nextSeq: state.nextSeq + 1,
  })
    ? { ok: true, value: record }
    : storageFailure()
}

export function updateROIRecord(
  id: string,
  scope: DocumentOwnerScope,
  input: ROIInput,
): ROIResult {
  const actor = currentDocumentAccess().actor
  const blocked = writeBlocked(actor !== null)
  if (blocked) return blocked
  if (!scopeIsValid(scope)) return invalidScope()
  const keys = ownerKeys(scope)
  const current = state.records.find(
    (record) => record.id === id && keys.has(record.ownerKey),
  )
  if (!current)
    return {
      ok: false,
      fieldErrors: { _form: "This ROI record could not be found." },
    }
  const fieldErrors = validateROIInput(input, scope)
  const entry = findEntryByTypeAndName(DOCUMENT_TYPE, input.documentName)
  if (Object.keys(fieldErrors).length || !entry)
    return { ok: false, fieldErrors }

  const updated: ROIRecord = {
    ...current,
    ...cleaned(input),
    catalogEntryId: entry.id,
    updatedAt: new Date().toISOString(),
    updatedBy: actor!.name,
  }
  return commit({
    ...state,
    records: state.records.map((record) =>
      record.id === id ? updated : record,
    ),
  })
    ? { ok: true, value: updated }
    : storageFailure()
}

export function deleteROIRecord(
  id: string,
  scope: DocumentOwnerScope,
): ROIResult {
  const actor = currentDocumentAccess().actor
  const blocked = writeBlocked(actor !== null)
  if (blocked) return blocked
  if (!scopeIsValid(scope)) return invalidScope()
  const keys = ownerKeys(scope)
  const current = state.records.find(
    (record) => record.id === id && keys.has(record.ownerKey),
  )
  if (!current)
    return {
      ok: false,
      fieldErrors: { _form: "This ROI record could not be found." },
    }
  return commit({
    ...state,
    records: state.records.filter((record) => record.id !== id),
  })
    ? { ok: true, value: current }
    : storageFailure()
}

export function effectiveROI(
  record: ROIRecord,
  scope: DocumentOwnerScope | null,
): EffectiveROIRecord {
  const document = linkedDocument(record.linkedDocumentId, scope)
  if (document)
    return {
      ...record,
      documentName: document.documentName,
      receivedDate: document.dateFiled,
      executedDate: document.dateExecuted,
      expirationDate: document.expirationDate,
    }

  const entry =
    findCatalogEntry(record.catalogEntryId) ??
    findEntryByTypeAndName(DOCUMENT_TYPE, record.documentName)
  return {
    ...record,
    expirationDate: calculateExpiration(entry?.renewal, {
      dateExecuted: record.executedDate,
      dateFiled: record.receivedDate,
    }),
  }
}

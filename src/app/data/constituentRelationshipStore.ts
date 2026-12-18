// Saved Relationships rows per constituent (US 20580 Part D1), keyed by the
// constituent's ID. Linking a school in Academics adds a "School"
// relationship (Related To = the School org, Start Date = the link date);
// ending the school relationship sets that row's End Date; linking the
// school again later adds a NEW row. No reverse row on the school's side.
//
// The Relationships tab shows its existing sample rows plus these.
// Same pattern as youthSchoolStore: localStorage + useSyncExternalStore,
// all-or-nothing writes, demo seed only while nothing has ever been saved.

import { useSyncExternalStore } from "react"
import { findSchool } from "./academicSchools"

export const CONSTITUENT_RELATIONSHIPS_STORAGE_KEY = "mh.constituentRelationships.us20580.v1"
const SCHEMA_VERSION = 1

/** Same fields as a Relationships row. Dates are YYYY-MM-DD ("" = none). */
export interface ConstituentRelationship {
  id: string
  /** Whose relationship this is (Constituent ID). */
  constituentId: string
  /** The related constituent's ID. */
  relatedTo: string
  /** "{Name} ({Constituent ID})" */
  relatedToName: string
  relationship: string
  startDate: string
  endDate: string
  involvementLevel: string
  relationshipQuality: string
  comments: string
  emergencyContact: boolean
  legalGuardian: boolean
  eligibleForPass: boolean
  hasNotes: boolean
  /** The Academics school link this row was made for. */
  schoolLinkId?: string
}

interface Persisted {
  version: number
  nextSeq: number
  rows: ConstituentRelationship[]
}

export type RelationshipEdit = Partial<
  Pick<
    ConstituentRelationship,
    | "relatedTo"
    | "relationship"
    | "startDate"
    | "endDate"
    | "involvementLevel"
    | "relationshipQuality"
    | "comments"
    | "emergencyContact"
    | "legalGuardian"
    | "eligibleForPass"
    | "hasNotes"
  >
>

const seqId = (n: number) => `CR-${String(n).padStart(4, "0")}`

function schoolRow(
  seq: number,
  constituentId: string,
  school: { constituentId: number; name: string },
  startDate: string,
  schoolLinkId: string,
  endDate = "",
): ConstituentRelationship {
  return {
    id: seqId(seq),
    constituentId,
    relatedTo: String(school.constituentId),
    relatedToName: `${school.name} (${school.constituentId})`,
    relationship: "School",
    startDate,
    endDate,
    involvementLevel: "",
    relationshipQuality: "",
    comments: "",
    emergencyContact: false,
    legalGuardian: false,
    eligibleForPass: false,
    hasNotes: false,
    schoolLinkId,
  }
}

// The demo school links in youthSchoolStore (same dates).
function seeded(): Persisted {
  return {
    version: SCHEMA_VERSION,
    nextSeq: 5,
    rows: [
      // Emily Johnson — Lincoln Elementary (ended).
      schoolRow(1, "1", { constituentId: 9501, name: "Lincoln Elementary" }, "2025-08-20", "YSL-0001", "2026-12-04"),
      // Michael Rodriguez — Washington Middle School (ended), Roosevelt High
      // School and Simeon Career Academy (active).
      schoolRow(2, "2", { constituentId: 9502, name: "Washington Middle School" }, "2023-08-21", "YSL-0002", "2024-06-07"),
      schoolRow(3, "2", { constituentId: 9503, name: "Roosevelt High School" }, "2024-08-26", "YSL-0003"),
      schoolRow(4, "2", { constituentId: 9508, name: "Simeon Career Academy" }, "2026-11-02", "YSL-0004"),
    ],
  }
}

const ISO_OR_EMPTY = /^(\d{4}-\d{2}-\d{2})?$/
const isText = (v: unknown): v is string => typeof v === "string"

function isRow(v: unknown): v is ConstituentRelationship {
  if (!v || typeof v !== "object") return false
  const r = v as Record<string, unknown>
  return (
    ["id", "constituentId", "relatedTo", "relatedToName", "relationship", "involvementLevel", "relationshipQuality", "comments"].every(
      (k) => isText(r[k]),
    ) &&
    isText(r.startDate) &&
    ISO_OR_EMPTY.test(r.startDate) &&
    isText(r.endDate) &&
    ISO_OR_EMPTY.test(r.endDate) &&
    ["emergencyContact", "legalGuardian", "eligibleForPass", "hasNotes"].every((k) => typeof r[k] === "boolean") &&
    (r.schoolLinkId === undefined || isText(r.schoolLinkId))
  )
}

type Health = "ok" | "unreadable"

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(CONSTITUENT_RELATIONSHIPS_STORAGE_KEY)
  } catch {
    return { data: seeded(), health: "ok" }
  }
  if (raw === null) return { data: seeded(), health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.rows) &&
      p.rows.every(isRow)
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

let snapshot: readonly ConstituentRelationship[] = health === "ok" ? state.rows : []

function publish() {
  snapshot = health === "ok" ? state.rows : []
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function refreshConstituentRelationshipsFromStorage(): void {
  const fresh = load()
  if (fresh.health !== health || JSON.stringify(fresh.data) !== JSON.stringify(state)) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === CONSTITUENT_RELATIONSHIPS_STORAGE_KEY || e.key === null)
      refreshConstituentRelationshipsFromStorage()
  })

function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(CONSTITUENT_RELATIONSHIPS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Read ───────────────────────────────────────────────────────────────────

/** Saved rows of one constituent (none when storage is unreadable). */
export function relationshipsOf(
  rows: readonly ConstituentRelationship[],
  constituentId: string,
): ConstituentRelationship[] {
  return rows.filter((r) => r.constituentId === constituentId)
}

export function getConstituentRelationships(constituentId: string): ConstituentRelationship[] {
  return relationshipsOf(snapshot, constituentId)
}

/** All saved rows (re-renders on change). */
export function useConstituentRelationships(): readonly ConstituentRelationship[] {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

// ─── Write ──────────────────────────────────────────────────────────────────

/** One "School" row per newly linked school (Start Date = the link date). */
export function addSchoolRelationships(
  constituentId: string,
  links: readonly { linkId: string; startDate: string; school: { constituentId: number; name: string } }[],
): boolean {
  refreshConstituentRelationshipsFromStorage()
  if (health !== "ok" || links.length === 0) return false
  let seq = state.nextSeq
  const made = links.map((l) => schoolRow(seq++, constituentId, l.school, l.startDate, l.linkId))
  return commit({ ...state, nextSeq: seq, rows: [...state.rows, ...made] })
}

/** Academics → link school(s): one "School" row per new link (school
 *  looked up by its Academics id; unknown schools are skipped). */
export function addSchoolRelationshipsForLinks(
  youthId: string,
  links: readonly { id: string; schoolId: string; startDate: string }[],
): boolean {
  const rows = links.flatMap((l) => {
    const school = findSchool(l.schoolId)
    return school ? [{ linkId: l.id, startDate: l.startDate, school }] : []
  })
  return addSchoolRelationships(youthId, rows)
}

/** Ending a school relationship sets the End Date of its row. */
export function endSchoolRelationshipRow(schoolLinkId: string, endDate: string): boolean {
  refreshConstituentRelationshipsFromStorage()
  if (health !== "ok" || !ISO_OR_EMPTY.test(endDate)) return false
  if (!state.rows.some((r) => r.schoolLinkId === schoolLinkId)) return false
  return commit({
    ...state,
    rows: state.rows.map((r) => (r.schoolLinkId === schoolLinkId ? { ...r, endDate } : r)),
  })
}

/** Edit Relationship on a saved row. */
export function updateConstituentRelationship(id: string, edit: RelationshipEdit): boolean {
  refreshConstituentRelationshipsFromStorage()
  if (health !== "ok") return false
  const row = state.rows.find((r) => r.id === id)
  if (!row) return false
  const next = { ...row, ...edit }
  if (!isRow(next)) return false
  return commit({ ...state, rows: state.rows.map((r) => (r.id === id ? next : r)) })
}

export function __resetConstituentRelationshipsForTest(seed = true): void {
  try {
    window.localStorage.removeItem(CONSTITUENT_RELATIONSHIPS_STORAGE_KEY)
  } catch {
    // ignore
  }
  health = "ok"
  if (seed) {
    state = seeded()
    publish()
  } else commit({ version: SCHEMA_VERSION, nextSeq: 1, rows: [] })
}

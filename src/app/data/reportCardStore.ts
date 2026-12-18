// Saved report cards (US 20580 Part D2), per youth (Constituent ID) → period
// id → record. The Report Cards tab enters / edits them; the Courses tab's
// "View grades" reads the same records, so both stay in sync.
//
// Same pattern as youthSchoolStore / schoolSetupStore: localStorage +
// useSyncExternalStore, all-or-nothing writes, demo seed only while nothing
// has ever been saved. Unreadable saved data is shown as nothing and never
// overwritten.

import { useSyncExternalStore } from "react"
import { seededReportCards, type ReportCardRecord } from "./academicReportCards"

export const REPORT_CARDS_STORAGE_KEY = "mh.reportCards.us20580.v1"
const SCHEMA_VERSION = 1

type CardsByYouth = Record<string, Record<number, ReportCardRecord>>

interface Persisted {
  version: number
  cards: CardsByYouth
}

type Health = "ok" | "unreadable"

export const REPORT_CARDS_UNREADABLE =
  "Saved report cards can't be read, so they aren't shown or changed. The saved data has been left as it is."
export const REPORT_CARD_SAVE_FAILED =
  "The report card couldn't be saved. Nothing was changed. Please try again."

const seeded = (): Persisted => ({ version: SCHEMA_VERSION, cards: seededReportCards() })

// ─── Validation ─────────────────────────────────────────────────────────────

const isText = (v: unknown): v is string => typeof v === "string"
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)

export function isReportCardRecord(v: unknown): v is ReportCardRecord {
  if (!isObj(v)) return false
  if (!isText(v.reportCardDate) || !isText(v.absences) || !isText(v.gpa)) return false
  if (v.attendancePercent !== undefined && !isText(v.attendancePercent)) return false
  if (!isObj(v.finalGrades)) return false
  for (const [k, g] of Object.entries(v.finalGrades))
    if (!/^\d+$/.test(k) || !isObj(g) || !isText(g.grade) || !isText(g.creditEarned)) return false
  if (v.document !== undefined) {
    const d = v.document
    if (!isObj(d) || !isText(d.name) || !isText(d.type)) return false
    if (d.dataUrl !== undefined && !isText(d.dataUrl)) return false
    if (d.sampleId !== undefined && !isText(d.sampleId)) return false
  }
  return true
}

function isCards(v: unknown): v is CardsByYouth {
  if (!isObj(v)) return false
  return Object.values(v).every(
    (byPeriod) =>
      isObj(byPeriod) &&
      Object.entries(byPeriod).every(([k, r]) => /^\d+$/.test(k) && isReportCardRecord(r)),
  )
}

function load(): { data: Persisted; health: Health } {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(REPORT_CARDS_STORAGE_KEY)
  } catch {
    return { data: seeded(), health: "ok" }
  }
  if (raw === null) return { data: seeded(), health: "ok" }
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null
    if (p && p.version === SCHEMA_VERSION && isCards(p.cards)) return { data: p as Persisted, health: "ok" }
  } catch {
    // fall through
  }
  return { data: seeded(), health: "unreadable" }
}

// ─── State ──────────────────────────────────────────────────────────────────

const initial = load()
let state = initial.data
let health: Health = initial.health
const listeners = new Set<() => void>()

const NO_CARDS: Readonly<Record<number, ReportCardRecord>> = Object.freeze({})

function publish() {
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function refreshReportCardsFromStorage(): void {
  const fresh = load()
  if (fresh.health !== health || JSON.stringify(fresh.data) !== JSON.stringify(state)) {
    state = fresh.data
    health = fresh.health
    publish()
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === REPORT_CARDS_STORAGE_KEY || e.key === null) refreshReportCardsFromStorage()
  })

function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(REPORT_CARDS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  state = next
  health = "ok"
  publish()
  return true
}

// ─── Read ───────────────────────────────────────────────────────────────────

/** A youth's report cards by period id (none when storage is unreadable). */
export function getReportCards(youthId: string): Readonly<Record<number, ReportCardRecord>> {
  return health === "ok" ? (state.cards[youthId] ?? NO_CARDS) : NO_CARDS
}

export function useReportCards(youthId: string): Readonly<Record<number, ReportCardRecord>> {
  return useSyncExternalStore(
    subscribe,
    () => getReportCards(youthId),
    () => getReportCards(youthId),
  )
}

const getHealth = () => health
/** false = saved report cards can't be read (nothing is shown or saved). */
export function useReportCardsReadable(): boolean {
  return useSyncExternalStore(subscribe, getHealth, getHealth) === "ok"
}

// ─── Write ──────────────────────────────────────────────────────────────────

/** Saves (adds or replaces) one period's report card. false = not saved. */
export function saveReportCard(youthId: string, periodId: number, record: ReportCardRecord): boolean {
  if (health !== "ok" || !isReportCardRecord(record)) return false
  return commit({
    ...state,
    cards: { ...state.cards, [youthId]: { ...(state.cards[youthId] ?? {}), [periodId]: record } },
  })
}

export function __resetReportCardsForTest(seed = true): void {
  try {
    window.localStorage.removeItem(REPORT_CARDS_STORAGE_KEY)
  } catch {
    // ignore
  }
  health = "ok"
  state = seed ? seeded() : { version: SCHEMA_VERSION, cards: {} }
  publish()
}

// Community Care engagement (the "Engaged" column on Community Care →
// Members). Moved as-is out of CommunityCarePage.tsx so the Re-Admittance
// Request form (US 20445, "Connection Level in Community Care") reads the
// SAME rule: a member is engaged with at least one active relationship with
// Community Care Staff, OR (if none) a finalized Connection attended in the
// last 180 days. All values are the page's existing mocks.

// Mock: members with no active relationship AND no finalized Connection in
// the last 180 days (Imani Scott, Nia Washington) — shown as Engaged: No.
const NOT_ENGAGED_IDS = new Set([9408, 9406])

// Mock: each member has at least one active relationship with a Community
// Care Staff member, in one of these four relationship types.
const CC_STAFF_RELATIONSHIPS: [string, string][] = [
  ["Housing Coordinator", "Maya Patel"],
  ["Vocation Coach", "Jordan Ellis"],
  ["Care Manager", "Rachel Nguyen"],
  ["Therapist", "Dr. Samuel Brooks"],
]
// Shuffled leading relationship for page-1 members (index into
// CC_STAFF_RELATIONSHIPS: 0 Housing Coordinator, 1 Vocation Coach,
// 2 Care Manager, 3 Therapist).
const LEADING_RELATIONSHIP: Record<number, number> = {
  9402: 0, // Aaliyah Turner — Housing Coordinator
  9405: 3, // Devin Carter — Therapist
  9406: 1, // Nia Washington — Vocation Coach
  9409: 2, // Tyler Hughes — Care Manager
  9407: 0, // Ethan Price — Housing Coordinator
  9410: 3, // Grace Kim — Therapist
  1: 2, // Emily Johnson — Care Manager
  2: 1, // Michael Rodriguez — Vocation Coach
}

/** Active Community Care Staff relationships, as "Staff (Relationship)". */
export function activeRelationshipsFor(id: number): string[] {
  // Mock: roughly 1 in 4 members (plus the not-engaged ones) has no active
  // staff relationship.
  if (id % 4 === 0 || NOT_ENGAGED_IDS.has(id)) return []
  const start = LEADING_RELATIONSHIP[id] ?? id % CC_STAFF_RELATIONSHIPS.length
  const count = 1 + (id % 3) // 1–3 relationships
  return Array.from({ length: count }, (_, i) => {
    const [rel, staff] =
      CC_STAFF_RELATIONSHIPS[(start + i) % CC_STAFF_RELATIONSHIPS.length]
    return `${staff} (${rel})`
  })
}

// Mock: date of the member's most recent finalized Connection they attended.
// Members with no active relationship always have one within 180 days.
const TODAY = new Date(2026, 10, 6)
const DAY_MS = 24 * 60 * 60 * 1000
const WINDOW_MS = 180 * DAY_MS

export function lastFinalizedConnectionFor(id: number): Date {
  if (NOT_ENGAGED_IDS.has(id))
    return new Date(TODAY.getTime() - (200 + (id % 60)) * DAY_MS)
  return new Date(TODAY.getTime() - ((id * 37) % 170) * DAY_MS)
}

/** The member's finalized Connection when it falls in the last 180 days;
 *  null otherwise. */
export function recentFinalizedConnectionFor(id: number): Date | null {
  const d = lastFinalizedConnectionFor(id)
  return TODAY.getTime() - d.getTime() <= WINDOW_MS ? d : null
}

/** Community Care membership rule: at least one active relationship with
 *  Community Care Staff, OR (if none) at least one finalized Connection
 *  attended in the last 180 days. */
export function qualifiesForCommunityCare(id: number): boolean {
  if (activeRelationshipsFor(id).length > 0) return true
  return recentFinalizedConnectionFor(id) !== null
}

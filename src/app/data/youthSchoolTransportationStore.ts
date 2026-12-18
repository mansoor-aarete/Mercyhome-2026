import { useSyncExternalStore } from "react";

// Youth School Transportation Details (US 20232) — owned by a Youth, per
// Academic Term, keyed by the stable Constituent ID + Term ID (never the
// display name, and never configured at the School level). The Academics
// tab writes it; the Program Log Observation dialog only reads it, so the
// profile stays the source of truth. In-memory only: records survive tab
// switches and in-app navigation, but not a full page reload (prototype, no
// backend) — same as constituentEducationVocationStore.

export interface SchoolTransportationDetails {
  departureTime: string; // "h:mm AM/PM" or ""
  returnTime: string; // "h:mm AM/PM" or ""
  transportationType: string;
  transportationNotes: string;
}

export interface SchoolTransportationRecord
  extends SchoolTransportationDetails {
  termId: number;
  /** The term's dates (MM/DD/YYYY), recorded at save time so the current
   *  term can be resolved without reading the Academics screen. */
  termStartDate: string;
  termEndDate: string;
}

/** One Youth's records, by Academic Term ID. */
type OwnerRecords = Record<number, SchoolTransportationRecord>;

/** Transportation Type choices (US 20580 Part C — the field becomes a
 *  dropdown). There was no agreed list yet (the field was free text): these
 *  are PROTOTYPE values, "Other" last. A saved value that isn't listed is
 *  still shown as its own choice. */
export const TRANSPORTATION_TYPES = [
  "School bus",
  "CTA Bus",
  "Mercy Home vehicle",
  "Walk",
  "Other",
] as const;

export const EMPTY_SCHOOL_TRANSPORTATION: SchoolTransportationDetails = {
  departureTime: "",
  returnTime: "",
  transportationType: "",
  transportationNotes: "",
};

// Seed: Program Log "Fozzie Bear" → Constituent 1 (youthLocationKey), on the
// current 2026-2027 Semester 1 term (id 4), so the Observation pre-fill can
// be demoed. US 20580 Part C: Michael Rodriguez (2) has details on Roosevelt
// High School's earlier term 2, so "Copy from previous term" can be demoed
// on term 4.
let recordsByOwner: Record<string, OwnerRecords> = {
  "2": {
    2: {
      termId: 2,
      termStartDate: "01/21/2025",
      termEndDate: "05/30/2025",
      departureTime: "7:30 AM",
      returnTime: "3:45 PM",
      transportationType: "School bus",
      transportationNotes: "Pick-up at the front gate",
    },
  },
  "1": {
    4: {
      termId: 4,
      termStartDate: "08/24/2026",
      termEndDate: "01/15/2027",
      departureTime: "7:15 AM",
      returnTime: "3:30 PM",
      transportationType: "CTA Bus",
      transportationNotes: "Picked up at the side entrance",
    },
  },
};

const listeners = new Set<() => void>();
const EMPTY: OwnerRecords = {};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return recordsByOwner;
}

function getOwner(ownerId: string): OwnerRecords {
  return recordsByOwner[ownerId] ?? EMPTY;
}

/** The only write path. Inserts or replaces one Youth's record for one term. */
export function saveSchoolTransportation(
  constituentId: number | string,
  record: SchoolTransportationRecord,
): void {
  const ownerId = String(constituentId);
  recordsByOwner = {
    ...recordsByOwner,
    [ownerId]: { ...getOwner(ownerId), [record.termId]: record },
  };
  listeners.forEach((l) => l());
}

/** Reactive records for one Youth. No constituentId yields no records. */
export function useYouthSchoolTransportation(
  constituentId: number | string | undefined,
): OwnerRecords {
  const all = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  );
  return (constituentId !== undefined && all[String(constituentId)]) ||
    EMPTY;
}

function parseMdy(mdy: string): Date | null {
  const m = mdy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2])) : null;
}

function hasAnyValue(d: SchoolTransportationDetails): boolean {
  return [
    d.departureTime,
    d.returnTime,
    d.transportationType,
    d.transportationNotes,
  ].some((v) => v.trim() !== "");
}

/** The Youth's saved details for the term whose start–end dates include
 *  `today` (the latest start date wins when several match). Returns null
 *  when no term matches or nothing is saved. */
export function getCurrentSchoolTransportation(
  constituentId: number | string,
  today: Date,
): SchoolTransportationDetails | null {
  const day = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const current = Object.values(getOwner(String(constituentId)))
    .map((r) => ({
      r,
      start: parseMdy(r.termStartDate),
      end: parseMdy(r.termEndDate),
    }))
    .filter(
      ({ start, end }) =>
        start && end && start.getTime() <= day && day <= end.getTime(),
    )
    .sort((a, b) => b.start!.getTime() - a.start!.getTime())[0];
  if (!current || !hasAnyValue(current.r)) return null;
  const { departureTime, returnTime, transportationType, transportationNotes } =
    current.r;
  return { departureTime, returnTime, transportationType, transportationNotes };
}

/** One readable line with only the fields that have values, e.g.
 *  "Departs 7:15 AM · Returns 3:30 PM · Transportation: CTA Bus · Notes: …". */
export function formatSchoolTransportationLine(
  d: SchoolTransportationDetails,
): string {
  return [
    d.departureTime.trim() && `Departs ${d.departureTime.trim()}`,
    d.returnTime.trim() && `Returns ${d.returnTime.trim()}`,
    d.transportationType.trim() &&
      `Transportation: ${d.transportationType.trim()}`,
    d.transportationNotes.trim() && `Notes: ${d.transportationNotes.trim()}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Test-only reset. */
export function resetYouthSchoolTransportationStore(): void {
  recordsByOwner = {};
  listeners.forEach((l) => l());
}

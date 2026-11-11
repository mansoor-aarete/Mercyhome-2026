import { useSyncExternalStore } from "react";
import { CONSTITUENTS, type Constituent } from "./mockConstituents";

// MHBG Staff — Med Leader Eligibility (US 20234): Eligible Med Leader + Start
// / End Date, keyed by the stable Constituent ID. Persisted to this
// browser's localStorage (same convention as staffDetailsStore) so saved
// values survive navigation and a page reload. Prototype only: there is no
// server persistence. The Med Leader assignment and Medication Error
// Assignee dropdowns read it through useMedLeaderEligibility, so a save
// shows up in both right away.

/** Dates are MM/DD/YYYY or "" (End Date "" = no end date yet). */
export interface MedLeaderEligibility {
  eligible: boolean;
  startDate: string;
  endDate: string;
}

export const DEFAULT_MED_LEADER_ELIGIBILITY: MedLeaderEligibility = {
  eligible: false,
  startDate: "",
  endDate: "",
};

const STORAGE_KEY = "mh.medLeaderEligibility.v1";

const mdy = (d: Date) =>
  `${String(d.getMonth() + 1).padStart(2, "0")}/${String(
    d.getDate(),
  ).padStart(2, "0")}/${d.getFullYear()}`;

function daysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return mdy(d);
}

// Demo seed (dates relative to today); a saved record always wins.
// Noah Reed (9204) has no record, so he is not eligible.
const SEED: Record<string, MedLeaderEligibility> = {
  // Eligible: past Start Date, no End Date.
  "6": { eligible: true, startDate: daysFromToday(-300), endDate: "" }, // Gaurav Kamble
  "9201": { eligible: true, startDate: daysFromToday(-200), endDate: "" }, // Maya Bennett
  "9202": { eligible: true, startDate: daysFromToday(-120), endDate: "" }, // Ethan Parker
  "9203": { eligible: true, startDate: daysFromToday(-60), endDate: "" }, // Sophia Collins
  // Expired: End Date in the past.
  "9205": {
    eligible: true,
    startDate: daysFromToday(-240),
    endDate: daysFromToday(-10),
  }, // Olivia Brooks
  // Not yet eligible: Start Date in the future.
  "9206": { eligible: true, startDate: daysFromToday(21), endDate: "" }, // Lucas Morgan
  // Marked No.
  "9207": { eligible: false, startDate: "", endDate: "" }, // Amelia Foster
};

const isDateValue = (v: unknown): v is string =>
  typeof v === "string" && (v === "" || /^\d{2}\/\d{2}\/\d{4}$/.test(v));

/** Reads saved records; malformed values load as defaults. */
function load(): Record<string, MedLeaderEligibility> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<
      string,
      Partial<MedLeaderEligibility>
    >;
    const out: Record<string, MedLeaderEligibility> = {};
    for (const [id, r] of Object.entries(parsed ?? {})) {
      if (!r || typeof r !== "object") continue;
      out[id] = {
        eligible: r.eligible === true,
        startDate: isDateValue(r.startDate) ? r.startDate : "",
        endDate: isDateValue(r.endDate) ? r.endDate : "",
      };
    }
    return out;
  } catch {
    return {};
  }
}

let recordsByConstituent: Record<string, MedLeaderEligibility> = {
  ...SEED,
  ...load(),
};

const listeners = new Set<() => void>();

export function subscribeMedLeaderEligibility(
  listener: () => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return recordsByConstituent;
}

/** Saved eligibility, or the default (No, no dates). */
export function getMedLeaderEligibility(
  constituentId: string,
): MedLeaderEligibility {
  return (
    recordsByConstituent[constituentId] ?? DEFAULT_MED_LEADER_ELIGIBILITY
  );
}

/**
 * Saves eligibility for one constituent. Writes the complete next snapshot
 * to storage first and only then updates memory, so a failed write (private
 * mode / quota / blocked) leaves the previous save intact and returns false.
 */
export function saveMedLeaderEligibility(
  constituentId: string,
  eligibility: MedLeaderEligibility,
): boolean {
  const next = {
    ...recordsByConstituent,
    [constituentId]: { ...eligibility },
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  recordsByConstituent = next;
  listeners.forEach((l) => l());
  return true;
}

/** MM/DD/YYYY → local Date (null when not a complete, real date). */
export function parseMedLeaderDate(value: string): Date | null {
  const m = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
  return d.getMonth() === Number(m[1]) - 1 && d.getDate() === Number(m[2])
    ? d
    : null;
}

const dayOf = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** True only if Eligible = Yes AND Start Date ≤ onDate AND (End Date is
 *  blank OR End Date ≥ onDate). */
export function isEligibleMedLeader(
  constituentId: number | string,
  onDate: Date,
): boolean {
  const r = recordsByConstituent[String(constituentId)];
  if (!r || !r.eligible) return false;
  const start = parseMedLeaderDate(r.startDate);
  if (!start || dayOf(start) > dayOf(onDate)) return false;
  if (!r.endDate) return true;
  const end = parseMedLeaderDate(r.endDate);
  return !!end && dayOf(end) >= dayOf(onDate);
}

/** MHBG Staff constituents eligible on `onDate`, sorted by name. */
export function getEligibleMedLeaders(onDate: Date): Constituent[] {
  return CONSTITUENTS.filter(
    (c) =>
      c.type === "Individual" &&
      c.role === "MHBG Staff" &&
      isEligibleMedLeader(c.id, onDate),
  ).sort((a, b) => a.name.localeCompare(b.name));
}

/** Re-renders the caller after any eligibility save. */
export function useMedLeaderEligibility(): Record<
  string,
  MedLeaderEligibility
> {
  return useSyncExternalStore(
    subscribeMedLeaderEligibility,
    getSnapshot,
    getSnapshot,
  );
}

// Transition Automation run records (US 20274, Phase 4). One record per
// Transition Summary id: a summary with a run record never runs again
// (AC-19). Each record keeps every action's result and the in-memory
// effects (enrollments, relationships, medication assignments) so they can
// be re-applied after a reload (lib/transitionAutomation).
//
// Persistence: same convention as the other stores — one versioned
// localStorage key, all-or-nothing writes. Unreadable saved data is left
// untouched, reported, and NO automation runs while it can't be read (so a
// run can never be repeated). PROTOTYPE PERSISTENCE ONLY.

import { useSyncExternalStore } from "react";

export const AUTOMATION_STORAGE_KEY = "mh.transitionAutomationRuns.v1";

export type AutomationActionId =
  | "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7" | "A8" | "A9" | "A10";

export interface AutomationActionResult {
  id: AutomationActionId;
  status: "succeeded" | "failed" | "skipped";
  /** What was done (e.g. "Youth", "Moved out of Bernardin"). */
  detail: string;
  reason?: string;
}

/** In-memory effects to re-apply on load. */
export interface AutomationEffects {
  endedEnrollment?: {
    constituentId: number;
    programId: number;
    moveOutDateTime: string;
  };
  newEnrollment?: { constituentId: number; programId: number };
  endedRelationships?: {
    youthId: string;
    constituentId: string;
    endDate: string;
  }[];
  endedMedications?: { id: string; endsAt: string }[];
}

export interface AutomationRun {
  summaryId: string;
  youthId: string;
  type: "Internal" | "External";
  /** ISO timestamp. */
  ranAt: string;
  actions: AutomationActionResult[];
  effects: AutomationEffects;
  emailSent: boolean;
}

interface Persisted {
  version: 1;
  runs: AutomationRun[];
}

const EMPTY: Persisted = { version: 1, runs: [] };

function load(): { data: Persisted; ok: boolean } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(AUTOMATION_STORAGE_KEY);
  } catch {
    return { data: EMPTY, ok: true };
  }
  if (raw === null) return { data: EMPTY, ok: true };
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null;
    if (
      p &&
      p.version === 1 &&
      Array.isArray(p.runs) &&
      p.runs.every(
        (r) =>
          r &&
          typeof r.summaryId === "string" &&
          typeof r.youthId === "string" &&
          typeof r.ranAt === "string" &&
          Array.isArray(r.actions) &&
          typeof r.effects === "object" &&
          typeof r.emailSent === "boolean",
      ) &&
      new Set(p.runs.map((r) => r.summaryId)).size === p.runs.length
    )
      return { data: p as Persisted, ok: true };
  } catch {
    // fall through
  }
  return { data: EMPTY, ok: false };
}

const initial = load();
let state = initial.data;
let readable = initial.ok;
const listeners = new Set<() => void>();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function refreshAutomationRuns(): void {
  const fresh = load();
  state = fresh.data;
  readable = fresh.ok;
}

/** False when saved run data can't be read — nothing may run then. */
export function automationRunsReadable(): boolean {
  return readable;
}

export function getAutomationRuns(): readonly AutomationRun[] {
  return state.runs;
}

export function useAutomationRuns(): readonly AutomationRun[] {
  return useSyncExternalStore(subscribe, () => state.runs, () => state.runs);
}

export function runForSummary(summaryId: string): AutomationRun | undefined {
  return state.runs.find((r) => r.summaryId === summaryId);
}

/** Saves a new run (refused if the summary already has one). */
export function recordAutomationRun(run: AutomationRun): boolean {
  refreshAutomationRuns();
  if (!readable || runForSummary(run.summaryId)) return false;
  return write({ version: 1, runs: [...state.runs, run] });
}

/** Marks the run's email as sent. */
export function markAutomationEmailSent(summaryId: string): boolean {
  refreshAutomationRuns();
  if (!readable) return false;
  return write({
    version: 1,
    runs: state.runs.map((r) =>
      r.summaryId === summaryId ? { ...r, emailSent: true } : r,
    ),
  });
}

function write(next: Persisted): boolean {
  try {
    localStorage.setItem(AUTOMATION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

/** Test support. */
export function __resetAutomationRunsForTest(): void {
  try {
    localStorage.removeItem(AUTOMATION_STORAGE_KEY);
  } catch {
    // ignore
  }
  state = EMPTY;
  readable = true;
}

// Transition Summary tasks (US 20274): "Contribute to Transition Summary"
// (one per contributor, due = Submit for review by) and "Review Transition
// Summary" (the reviewer, due = Finalize by). Created / completed /
// cancelled by lib/transitionTasks; a task stays until it is Completed or
// Cancelled. Integration point: replace with the task service.
//
// Persistence: same convention as the other stores — one versioned
// localStorage key, all-or-nothing writes, useSyncExternalStore. Data that
// cannot be read is reported, left in storage as found and never
// overwritten. PROTOTYPE PERSISTENCE ONLY.

import { useSyncExternalStore } from "react";

export const SUMMARY_TASK_STORAGE_KEY = "mh.transitionSummaryTasks.v1";

export type SummaryTaskKind =
  | "Contribute to Transition Summary"
  | "Review Transition Summary"
  /** US 20533 (External): the Finalizing Director, after Reviewed. */
  | "Finalize Transition Summary"
  /** US 20533 (External): the author, when the summary is created (due 7
   *  days after the Actual Transition Date). */
  | "Complete Transition Summary";

const SUMMARY_TASK_KINDS: readonly unknown[] = [
  "Contribute to Transition Summary",
  "Review Transition Summary",
  "Finalize Transition Summary",
  "Complete Transition Summary",
];

export type SummaryTaskStatus = "Open" | "Completed" | "Cancelled";

export interface SummaryTask {
  id: string;
  kind: SummaryTaskKind;
  /** US 20533: the task subject where it names the summary type, e.g.
   *  "Finalize External Transition Summary – <Youth>". */
  subject?: string;
  summaryId: string;
  youth: { id: string; name: string };
  /** Staff member (Constituent ID as a string). */
  assignedTo: { id: string; name: string };
  /** MM/DD/YYYY; "" while the deadline can't be calculated. */
  dueDate: string;
  status: SummaryTaskStatus;
  /** ISO timestamps. */
  createdAt: string;
  completedAt?: string;
  /** Route to the summary. */
  link: string;
}

interface Persisted {
  version: 1;
  tasks: SummaryTask[];
}

const EMPTY: Persisted = { version: 1, tasks: [] };

const isStr = (v: unknown): v is string => typeof v === "string";
const isRef = (v: unknown) =>
  !!v && typeof v === "object" && isStr((v as { id?: unknown }).id) &&
  isStr((v as { name?: unknown }).name);

function isTask(v: unknown): v is SummaryTask {
  const t = v as Partial<SummaryTask> | null;
  return (
    !!t &&
    typeof t === "object" &&
    isStr(t.id) &&
    SUMMARY_TASK_KINDS.includes(t.kind) &&
    (t.subject === undefined || isStr(t.subject)) &&
    isStr(t.summaryId) &&
    isRef(t.youth) &&
    isRef(t.assignedTo) &&
    isStr(t.dueDate) &&
    (t.status === "Open" || t.status === "Completed" || t.status === "Cancelled") &&
    isStr(t.createdAt) &&
    (t.completedAt === undefined || isStr(t.completedAt)) &&
    isStr(t.link)
  );
}

function load(): { data: Persisted; ok: boolean } {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SUMMARY_TASK_STORAGE_KEY);
  } catch {
    return { data: EMPTY, ok: true };
  }
  if (raw === null) return { data: EMPTY, ok: true };
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null;
    if (
      p &&
      p.version === 1 &&
      Array.isArray(p.tasks) &&
      p.tasks.every(isTask) &&
      new Set(p.tasks.map((t) => t.id)).size === p.tasks.length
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

export function refreshSummaryTasksFromStorage(): void {
  const fresh = load();
  if (
    fresh.ok !== readable ||
    JSON.stringify(fresh.data) !== JSON.stringify(state)
  ) {
    state = fresh.data;
    readable = fresh.ok;
    listeners.forEach((l) => l());
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === SUMMARY_TASK_STORAGE_KEY || e.key === null)
      refreshSummaryTasksFromStorage();
  });

/** Every saved summary task ([] when saved data can't be read). */
export function getSummaryTasks(): readonly SummaryTask[] {
  return state.tasks;
}

/** False when saved data can't be read (nothing is changed then). */
export function summaryTasksReadable(): boolean {
  return readable;
}

export function useSummaryTasks(): readonly SummaryTask[] {
  return useSyncExternalStore(
    subscribe,
    () => state.tasks,
    () => state.tasks,
  );
}

/**
 * All-or-nothing: applies `update` to the current task list and saves it in
 * one write. Refused (false) when saved data can't be read or storage
 * rejects the write; nothing changes then.
 */
export function writeSummaryTasks(
  update: (tasks: readonly SummaryTask[]) => SummaryTask[],
): boolean {
  refreshSummaryTasksFromStorage();
  if (!readable) return false;
  const next: Persisted = { version: 1, tasks: update(state.tasks) };
  try {
    window.localStorage.setItem(
      SUMMARY_TASK_STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch {
    return false;
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

/** Open and past its due date (AC-07). `today` is MM/DD/YYYY. */
export function isSummaryTaskOverdue(
  t: SummaryTask,
  today: string,
): boolean {
  const key = (d: string) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d);
    return m ? `${m[3]}${m[1]}${m[2]}` : "";
  };
  return (
    t.status === "Open" &&
    !!key(t.dueDate) &&
    !!key(today) &&
    key(t.dueDate) < key(today)
  );
}

/** Test support. */
export function __resetSummaryTasksForTest(): void {
  try {
    window.localStorage.removeItem(SUMMARY_TASK_STORAGE_KEY);
  } catch {
    // ignore
  }
  state = EMPTY;
  readable = true;
  listeners.forEach((l) => l());
}

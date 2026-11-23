// Compliance follow-up Tasks (US 20359, agency-wide Compliance page).
//
// One task per follow-up on a compliance item (ComplianceItem.key). Same
// fields and statuses as the Community Care tasks (PlTask / PlTaskStatus).
// A task never changes or resolves its source record: completing it leaves
// the item listed until the record itself is finalized / fixed.
//
// Persistence: same convention as the other stores (riskFactorStore,
// roiTrackingStore) — one versioned localStorage key, all-or-nothing writes,
// useSyncExternalStore. Data that cannot be read is reported, left in
// storage as found and never overwritten. PROTOTYPE PERSISTENCE ONLY.

import { useSyncExternalStore } from "react";
import type {
  PlHistEntry,
  PlTaskStatus,
} from "./communityCareTaskStore";
import { CURRENT_USER_NAME } from "./mockProgramsData";

export const COMPLIANCE_TASK_STORAGE_KEY = "mh.complianceTasks.v1";
const SCHEMA_VERSION = 1 as const;

export const COMPLIANCE_TASK_STATUSES: readonly PlTaskStatus[] = [
  "Open",
  "In Progress",
  "Completed",
  "On Hold",
  "Cancelled",
];

export interface ComplianceTask {
  id: string;
  /** The compliance item this task follows up (ComplianceItem.key). */
  itemKey: string;
  subject: string;
  description?: string;
  assignedTo: string;
  /** MM/DD/YYYY or "". */
  dueDate: string;
  status: PlTaskStatus;
  /** ISO timestamps. */
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  history: PlHistEntry[];
}

export interface ComplianceTaskInput {
  itemKey: string;
  subject: string;
  description?: string;
  assignedTo: string;
  dueDate: string;
}

interface Persisted {
  version: typeof SCHEMA_VERSION;
  nextSeq: number;
  tasks: ComplianceTask[];
}

const EMPTY: Persisted = { version: SCHEMA_VERSION, nextSeq: 1, tasks: [] };
const ID_PREFIX = "CT-";
const seqId = (n: number) => `${ID_PREFIX}${String(n).padStart(6, "0")}`;

const isStr = (v: unknown): v is string => typeof v === "string";

function isTask(v: unknown): v is ComplianceTask {
  const t = v as Partial<ComplianceTask> | null;
  return (
    !!t &&
    typeof t === "object" &&
    isStr(t.id) &&
    /^CT-\d{6,}$/.test(t.id) &&
    isStr(t.itemKey) &&
    isStr(t.subject) &&
    (t.description === undefined || isStr(t.description)) &&
    isStr(t.assignedTo) &&
    isStr(t.dueDate) &&
    COMPLIANCE_TASK_STATUSES.includes(t.status as PlTaskStatus) &&
    isStr(t.createdAt) &&
    isStr(t.createdBy) &&
    isStr(t.updatedAt) &&
    Array.isArray(t.history)
  );
}

type Health = "ok" | "unreadable";

function load(): { data: Persisted; health: Health } {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(COMPLIANCE_TASK_STORAGE_KEY);
  } catch {
    return { data: EMPTY, health: "ok" };
  }
  if (raw === null) return { data: EMPTY, health: "ok" };
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null;
    if (
      p &&
      p.version === SCHEMA_VERSION &&
      typeof p.nextSeq === "number" &&
      Number.isInteger(p.nextSeq) &&
      Array.isArray(p.tasks) &&
      p.tasks.every(isTask) &&
      new Set(p.tasks.map((t) => t.id)).size === p.tasks.length &&
      p.tasks.every((t) => Number(t.id.slice(ID_PREFIX.length)) < p.nextSeq!)
    )
      return { data: p as Persisted, health: "ok" };
  } catch {
    // fall through
  }
  return { data: EMPTY, health: "unreadable" };
}

const initial = load();
let state = initial.data;
let health: Health = initial.health;
const listeners = new Set<() => void>();

export type ComplianceTaskRead =
  | { status: "ok"; tasks: readonly ComplianceTask[] }
  | { status: "error"; message: string };

const UNREADABLE =
  "Saved compliance task data can't be read, so tasks aren't shown or changed. The saved data has been left as it is.";

function toRead(): ComplianceTaskRead {
  return health === "ok"
    ? { status: "ok", tasks: state.tasks }
    : { status: "error", message: UNREADABLE };
}
let snapshot = toRead();

function publish() {
  snapshot = toRead();
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Picks up saves from another tab (or a reload) before reading/writing. */
export function refreshComplianceTasksFromStorage(): void {
  const fresh = load();
  if (
    fresh.health !== health ||
    JSON.stringify(fresh.data) !== JSON.stringify(state)
  ) {
    state = fresh.data;
    health = fresh.health;
    publish();
  }
}

if (typeof window !== "undefined" && window.addEventListener)
  window.addEventListener("storage", (e) => {
    if (e.key === COMPLIANCE_TASK_STORAGE_KEY || e.key === null)
      refreshComplianceTasksFromStorage();
  });

/** All-or-nothing: memory changes only after the storage write succeeded. */
function commit(next: Persisted): boolean {
  try {
    window.localStorage.setItem(
      COMPLIANCE_TASK_STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch {
    return false;
  }
  state = next;
  health = "ok";
  publish();
  return true;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export function useComplianceTasks(): ComplianceTaskRead {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function getComplianceTasks(): ComplianceTaskRead {
  refreshComplianceTasksFromStorage();
  return snapshot;
}

const isOpen = (t: ComplianceTask) =>
  t.status !== "Completed" && t.status !== "Cancelled";

/** The newest task for a compliance item, if any. */
export function taskForItem(
  tasks: readonly ComplianceTask[],
  itemKey: string,
): ComplianceTask | undefined {
  let newest: ComplianceTask | undefined;
  for (const t of tasks)
    if (t.itemKey === itemKey && (!newest || t.id > newest.id)) newest = t;
  return newest;
}

/** The item's open task (status not Completed / Cancelled), if any. */
export function openTaskForItem(
  tasks: readonly ComplianceTask[],
  itemKey: string,
): ComplianceTask | undefined {
  return tasks.find((t) => t.itemKey === itemKey && isOpen(t));
}

export type ComplianceTaskState =
  | "Not Assigned"
  | "Assigned / Open"
  | "Completed";

/** Not Assigned (no task, or only Cancelled) · Assigned / Open (Open, In
 *  Progress, On Hold) · Completed. The open task wins over older ones. */
export function taskState(
  tasks: readonly ComplianceTask[],
  itemKey: string,
): ComplianceTaskState {
  if (openTaskForItem(tasks, itemKey)) return "Assigned / Open";
  const done = tasks.some(
    (t) => t.itemKey === itemKey && t.status === "Completed",
  );
  return done ? "Completed" : "Not Assigned";
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export type ComplianceTaskResult =
  | { ok: true; task: ComplianceTask }
  | {
      ok: false;
      reason: "unreadable" | "storage" | "invalid" | "duplicate" | "not-found";
      error: string;
    };

const STORAGE_ERROR =
  "The task could not be saved. Your entries are kept — please try again.";

function blocked(): ComplianceTaskResult | null {
  refreshComplianceTasksFromStorage();
  return health === "ok"
    ? null
    : { ok: false, reason: "unreadable", error: UNREADABLE };
}

/** "MM/DD/YYYY hh:mm AM/PM" — the task history timestamp format. */
function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const h = d.getHours() % 12 || 12;
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${p(h)}:${p(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/** Creates the follow-up task. A second OPEN task for the same item is
 *  refused (view the existing one instead). */
export function createComplianceTask(
  input: ComplianceTaskInput,
  now: Date = new Date(),
): ComplianceTaskResult {
  const stop = blocked();
  if (stop) return stop;
  if (!input.itemKey || !input.subject.trim() || !input.assignedTo)
    return {
      ok: false,
      reason: "invalid",
      error: "Enter a subject and who the task is assigned to.",
    };
  if (input.dueDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(input.dueDate))
    return { ok: false, reason: "invalid", error: "Enter a valid due date." };
  if (openTaskForItem(state.tasks, input.itemKey))
    return {
      ok: false,
      reason: "duplicate",
      error: "This item already has an open task.",
    };
  const at = now.toISOString();
  const task: ComplianceTask = {
    id: seqId(state.nextSeq),
    itemKey: input.itemKey,
    subject: input.subject.trim(),
    ...(input.description?.trim()
      ? { description: input.description.trim() }
      : {}),
    assignedTo: input.assignedTo,
    dueDate: input.dueDate,
    status: "Open",
    createdAt: at,
    createdBy: CURRENT_USER_NAME,
    updatedAt: at,
    history: [
      {
        id: 1,
        type: "log",
        timestamp: stamp(now),
        author: CURRENT_USER_NAME,
        field: "Status",
        oldValue: "",
        newValue: "Open",
      },
    ],
  };
  return commit({
    version: SCHEMA_VERSION,
    nextSeq: state.nextSeq + 1,
    tasks: [...state.tasks, task],
  })
    ? { ok: true, task }
    : { ok: false, reason: "storage", error: STORAGE_ERROR };
}

/** Changes a task's status (logged in its history). The source record and
 *  the compliance item are never changed by this. */
export function updateComplianceTaskStatus(
  id: string,
  status: PlTaskStatus,
  now: Date = new Date(),
): ComplianceTaskResult {
  const stop = blocked();
  if (stop) return stop;
  const prev = state.tasks.find((t) => t.id === id);
  if (!prev)
    return { ok: false, reason: "not-found", error: "This task no longer exists." };
  if (!COMPLIANCE_TASK_STATUSES.includes(status))
    return { ok: false, reason: "invalid", error: "Select a status." };
  if (prev.status === status) return { ok: true, task: prev };
  // Re-opening is refused while another task for the item is open.
  if (
    status !== "Completed" &&
    status !== "Cancelled" &&
    state.tasks.some(
      (t) => t.id !== id && t.itemKey === prev.itemKey && isOpen(t),
    )
  )
    return {
      ok: false,
      reason: "duplicate",
      error: "This item already has an open task.",
    };
  const task: ComplianceTask = {
    ...prev,
    status,
    updatedAt: now.toISOString(),
    history: [
      ...prev.history,
      {
        id: prev.history.length + 1,
        type: "log",
        timestamp: stamp(now),
        author: CURRENT_USER_NAME,
        field: "Status",
        oldValue: prev.status,
        newValue: status,
      },
    ],
  };
  return commit({
    ...state,
    tasks: state.tasks.map((t) => (t.id === id ? task : t)),
  })
    ? { ok: true, task }
    : { ok: false, reason: "storage", error: STORAGE_ERROR };
}

// ─── Test support ───────────────────────────────────────────────────────────

export function __reloadComplianceTasksForTest(): void {
  refreshComplianceTasksFromStorage();
}

export function __resetComplianceTasksForTest(): void {
  try {
    window.localStorage.removeItem(COMPLIANCE_TASK_STORAGE_KEY);
  } catch {
    // ignore
  }
  state = EMPTY;
  health = "ok";
  publish();
}

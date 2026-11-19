// Transition requests (Transition Planning, Step 0 / Step 01).
//
// Each submission is its own record, keyed by request id; a new request
// never overwrites an old one, and a decision is recorded on its own
// request. Old requests and decisions stay visible. A Pending request can
// be edited or deleted (Program Manager persona); a decided one cannot.
//
// A decision never changes the Transitioning role, never clears the
// Expected Transition Date and never blocks other transition work. The
// Expected Transition Date never triggers deadlines or any automation.
//
// Same storage convention as transitionSummaryStore.ts: one versioned
// localStorage key, all-or-nothing writes, useSyncExternalStore for
// subscribers. Saved data that cannot be read is reported and never
// overwritten. Prototype only: there is no server persistence.

import { useSyncExternalStore } from "react";
import { isValidMdy } from "./transitionSummaryStore";
import {
  TRANSITIONING_DEMO_SEEDS,
  TRANSITIONING_DEMO_SEED_IDS,
} from "./transitioningDemoData";

export type TransitionRequestStatus = "Pending" | "Approved" | "Rejected";
export type TransitionRequestSource = "Manual" | "Care Planning Meeting";

export interface TransitionRequest {
  id: string;
  /** The youth's Constituent ID. */
  youthId: string;
  /** MM/DD/YYYY, or "" when not given (optional). */
  expectedTransitionDate: string;
  /** Transition Rationale / Request Description ("" when not given). */
  rationale: string;
  /** Display name of the requester (auto). */
  requester: string;
  /** MM/DD/YYYY (auto: the day it was submitted). */
  requestDate: string;
  status: TransitionRequestStatus;
  /** The youth's current Program when the request was submitted. */
  programId: number | null;
  programName: string;
  /** The approver configured for that Program (display name). */
  approver: string;
  /** "" until decided. */
  decisionComment: string;
  /** MM/DD/YYYY, "" until decided. */
  decisionDate: string;
  /** Who decided ("" until decided). */
  decidedBy: string;
  source: TransitionRequestSource;
  /** ISO timestamps. `dateSetAt` is when the Expected Transition Date was
   *  last entered or changed (decisions never touch it). */
  createdAt: string;
  updatedAt: string;
  dateSetAt: string;
}

interface Snapshot {
  version: 1;
  records: Record<string, TransitionRequest>;
  /** PROTOTYPE sample data already added (transitioningDemoData.ts). */
  appliedSeeds?: string[];
}

export type TransitionRequestResult =
  | { ok: true; request: TransitionRequest }
  | { ok: false; message: string };

// ─── Validation of saved data ──────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";

function isRequest(id: string, v: unknown): v is TransitionRequest {
  return (
    isObj(v) &&
    v.id === id &&
    str(v.youthId) &&
    str(v.expectedTransitionDate) &&
    str(v.rationale) &&
    str(v.requester) &&
    str(v.requestDate) &&
    (v.status === "Pending" ||
      v.status === "Approved" ||
      v.status === "Rejected") &&
    (v.programId === null || typeof v.programId === "number") &&
    str(v.programName) &&
    str(v.approver) &&
    str(v.decisionComment) &&
    str(v.decisionDate) &&
    str(v.decidedBy) &&
    (v.source === "Manual" || v.source === "Care Planning Meeting") &&
    str(v.createdAt) &&
    str(v.updatedAt) &&
    str(v.dateSetAt)
  );
}

// ─── State + persistence ────────────────────────────────────────────────────

const STORAGE_KEY = "mh.transitionRequests.v1";

/**
 * PROTOTYPE sample data (transitioningDemoData.ts): each sample set is added
 * once — its requests whose id isn't saved yet. Kept in memory and saved
 * with the next change, together with the set's id, so a sample request
 * deleted later never comes back. Nothing already saved is changed.
 */
function withDemoSeed(s: Snapshot): Snapshot {
  let next = s;
  for (const seed of TRANSITIONING_DEMO_SEEDS) {
    const applied = next.appliedSeeds ?? [];
    if (applied.includes(seed.id)) continue;
    const records = { ...next.records };
    for (const r of seed.requests) if (!records[r.id]) records[r.id] = r;
    next = {
      version: 1,
      records,
      appliedSeeds: [...applied, seed.id],
    };
  }
  return next;
}

function load(): { snapshot: Snapshot; issue: string | null } {
  const empty: Snapshot = { version: 1, records: {} };
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === null) return { snapshot: withDemoSeed(empty), issue: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      isObj(parsed) &&
      parsed.version === 1 &&
      isObj(parsed.records) &&
      Object.entries(parsed.records).every(([id, r]) => isRequest(id, r)) &&
      (parsed.appliedSeeds === undefined ||
        (Array.isArray(parsed.appliedSeeds) &&
          parsed.appliedSeeds.every((x) => typeof x === "string")))
    )
      return {
        snapshot: withDemoSeed({
          version: 1,
          records: parsed.records as Snapshot["records"],
          appliedSeeds: parsed.appliedSeeds as string[] | undefined,
        }),
        issue: null,
      };
  } catch {
    // fall through
  }
  return {
    snapshot: empty,
    issue: "Saved transition requests could not be read.",
  };
}

const loaded = load();
let state: Snapshot = loaded.snapshot;
const loadIssue = loaded.issue;
const listeners = new Set<() => void>();

/** All-or-nothing: write the full next snapshot, then publish it. */
function commit(next: Snapshot): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTransitionRequestSnapshot(): Readonly<Snapshot> {
  return useSyncExternalStore(subscribe, () => state);
}

/** Non-null when saved data was left untouched because it was unreadable. */
export function getTransitionRequestLoadIssue(): string | null {
  return loadIssue;
}

// ─── Reads (never write) ────────────────────────────────────────────────────

/** The youth's requests, newest first. */
export function transitionRequestsForYouth(
  youthId: string,
  s: Readonly<Snapshot> = state,
): TransitionRequest[] {
  return Object.values(s.records)
    .filter((r) => r.youthId === youthId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// The youth's Expected Transition Date (requests + Transition Planning
// Meetings, latest change wins) is expectedTransitionDateForYouth() in
// lib/transitionTasks.ts.

// ─── Writes ─────────────────────────────────────────────────────────────────

const fail = (message: string) => ({ ok: false as const, message });
const UNREADABLE = () =>
  fail(
    "Saved transition requests could not be read, so the change was not saved.",
  );
const PERSIST_FAILED = () =>
  fail("The transition request could not be saved. Nothing was changed.");
const BAD_DATE = () =>
  fail("Expected Transition Date must be a valid date (MM/DD/YYYY).");

/** Today as MM/DD/YYYY in local time. */
function todayMdy(now: Date): string {
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getDate()).padStart(2, "0")}/${now.getFullYear()}`;
}

export function createTransitionRequest(
  input: {
    youthId: string;
    expectedTransitionDate: string;
    rationale: string;
    requester: string;
    programId: number | null;
    programName: string;
    approver: string;
    source: TransitionRequestSource;
  },
  now: Date = new Date(),
): TransitionRequestResult {
  if (loadIssue) return UNREADABLE();
  const date = input.expectedTransitionDate.trim();
  if (date && !isValidMdy(date)) return BAD_DATE();
  const at = now.toISOString();
  const request: TransitionRequest = {
    id: `TRQ-${now.getTime().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    youthId: input.youthId,
    expectedTransitionDate: date,
    rationale: input.rationale.trim(),
    requester: input.requester,
    requestDate: todayMdy(now),
    status: "Pending",
    programId: input.programId,
    programName: input.programName,
    approver: input.approver,
    decisionComment: "",
    decisionDate: "",
    decidedBy: "",
    source: input.source,
    createdAt: at,
    updatedAt: at,
    dateSetAt: at,
  };
  return commit({
    ...state,
    records: { ...state.records, [request.id]: request },
  })
    ? { ok: true, request }
    : PERSIST_FAILED();
}

/** Edits a Pending request's Expected Transition Date and rationale. */
export function updatePendingTransitionRequest(
  id: string,
  patch: { expectedTransitionDate: string; rationale: string },
  now: Date = new Date(),
): TransitionRequestResult {
  if (loadIssue) return UNREADABLE();
  const current = state.records[id];
  if (!current) return fail("This transition request could not be found.");
  if (current.status !== "Pending")
    return fail("Only a Pending transition request can be edited.");
  const date = patch.expectedTransitionDate.trim();
  if (date && !isValidMdy(date)) return BAD_DATE();
  const at = now.toISOString();
  const request: TransitionRequest = {
    ...current,
    expectedTransitionDate: date,
    rationale: patch.rationale.trim(),
    updatedAt: at,
    dateSetAt:
      date !== current.expectedTransitionDate ? at : current.dateSetAt,
  };
  return commit({
    ...state,
    records: { ...state.records, [id]: request },
  })
    ? { ok: true, request }
    : PERSIST_FAILED();
}

/** Deletes a Pending request. Decided requests are kept. */
export function deletePendingTransitionRequest(
  id: string,
): TransitionRequestResult {
  if (loadIssue) return UNREADABLE();
  const current = state.records[id];
  if (!current) return fail("This transition request could not be found.");
  if (current.status !== "Pending")
    return fail("Only a Pending transition request can be deleted.");
  const records = { ...state.records };
  delete records[id];
  return commit({ ...state, records })
    ? { ok: true, request: current }
    : PERSIST_FAILED();
}

/** Records the approver's decision on a Pending request. */
export function decideTransitionRequest(
  id: string,
  decision: { status: "Approved" | "Rejected"; comment: string; by: string },
  now: Date = new Date(),
): TransitionRequestResult {
  if (loadIssue) return UNREADABLE();
  const current = state.records[id];
  if (!current) return fail("This transition request could not be found.");
  if (current.status !== "Pending")
    return fail("This transition request has already been decided.");
  const request: TransitionRequest = {
    ...current,
    status: decision.status,
    decisionComment: decision.comment.trim(),
    decisionDate: todayMdy(now),
    decidedBy: decision.by,
    updatedAt: now.toISOString(),
  };
  return commit({
    ...state,
    records: { ...state.records, [id]: request },
  })
    ? { ok: true, request }
    : PERSIST_FAILED();
}

/** Test seam: start from no requests (sample data already applied). */
export function __resetTransitionRequestsForTest(): void {
  state = {
    version: 1,
    records: {},
    appliedSeeds: [...TRANSITIONING_DEMO_SEED_IDS],
  };
  listeners.forEach((l) => l());
}

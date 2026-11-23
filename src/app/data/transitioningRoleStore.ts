// Transitioning role (Transition Planning, Step 0 / Step 01).
//
// "Transitioning" is an ADDITIONAL constituent role: the youth keeps their
// Youth role, and hasRole(c, "Transitioning") (mockConstituents.ts) reads
// this store. The role is keyed by the youth's Constituent ID only.
//
// Every add / remove is kept as its own history entry (date, by whom,
// source). The role is active when the youth's latest entry is "Added".
// It is added when a transition request is submitted (source "Transition
// Request") or a Care Planning Meeting is finalized with "Add
// Transitioning Role" checked. "Manual" entries come from the earlier
// Add / Remove role buttons (removed 11/18/2026) and stay valid. A
// request's approval, rejection or deletion never changes the role.
//
// Same storage convention as transitionSummaryStore.ts: one versioned
// localStorage key, all-or-nothing writes, useSyncExternalStore for
// subscribers. Saved data that cannot be read is reported and never
// overwritten. Prototype only: there is no server persistence.
//
// This module must not import mockConstituents.ts (that file imports it).

import { useSyncExternalStore } from "react";
import {
  TRANSITIONING_DEMO_SEEDS,
  TRANSITIONING_DEMO_SEED_IDS,
} from "./transitioningDemoData";

export type TransitioningRoleSource =
  | "Manual"
  | "Care Planning Meeting"
  | "Transition Request"
  // US 20274: removed by Transition Automation at the Actual date / time.
  | "Transition Automation";

export interface TransitioningRoleEvent {
  id: string;
  /** The youth's Constituent ID. */
  youthId: string;
  action: "Added" | "Removed";
  /** ISO timestamp of the change. */
  at: string;
  /** Display name of the person who made the change. */
  by: string;
  source: TransitioningRoleSource;
}

interface Snapshot {
  version: 1;
  /** Oldest first. Never rewritten; new entries are appended. */
  history: TransitioningRoleEvent[];
  /** PROTOTYPE sample data already added (transitioningDemoData.ts). */
  appliedSeeds?: string[];
}

export type TransitioningRoleResult =
  | { ok: true; changed: boolean }
  | { ok: false; message: string };

// ─── Validation of saved data ──────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function isEvent(v: unknown): v is TransitioningRoleEvent {
  return (
    isObj(v) &&
    typeof v.id === "string" &&
    typeof v.youthId === "string" &&
    (v.action === "Added" || v.action === "Removed") &&
    typeof v.at === "string" &&
    typeof v.by === "string" &&
    (v.source === "Manual" ||
      v.source === "Care Planning Meeting" ||
      v.source === "Transition Request" ||
      v.source === "Transition Automation")
  );
}

// ─── State + persistence ────────────────────────────────────────────────────

const STORAGE_KEY = "mh.transitioningRole.v1";

/**
 * PROTOTYPE sample data (transitioningDemoData.ts): each sample set is added
 * once — its role entries for youth that have no entries yet, so a youth
 * someone already worked with is never changed. Kept in memory and saved
 * with the next change, together with the set's id, so it is never added
 * twice. Sample entries go before the saved ones (they are older); each
 * youth's own entries stay in order.
 */
function withDemoSeed(s: Snapshot): Snapshot {
  let next = s;
  for (const seed of TRANSITIONING_DEMO_SEEDS) {
    const applied = next.appliedSeeds ?? [];
    if (applied.includes(seed.id)) continue;
    const touched = new Set(next.history.map((e) => e.youthId));
    next = {
      version: 1,
      history: [
        ...seed.roleEvents.filter((e) => !touched.has(e.youthId)),
        ...next.history,
      ],
      appliedSeeds: [...applied, seed.id],
    };
  }
  return next;
}

function load(): { snapshot: Snapshot; issue: string | null } {
  const empty: Snapshot = { version: 1, history: [] };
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
      Array.isArray(parsed.history) &&
      parsed.history.every(isEvent) &&
      (parsed.appliedSeeds === undefined ||
        (Array.isArray(parsed.appliedSeeds) &&
          parsed.appliedSeeds.every((x) => typeof x === "string")))
    )
      return {
        snapshot: withDemoSeed({
          version: 1,
          history: parsed.history as TransitioningRoleEvent[],
          appliedSeeds: parsed.appliedSeeds as string[] | undefined,
        }),
        issue: null,
      };
  } catch {
    // fall through
  }
  return {
    snapshot: empty,
    issue: "Saved Transitioning role data could not be read.",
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

export function useTransitioningRoleSnapshot(): Readonly<Snapshot> {
  return useSyncExternalStore(subscribe, () => state);
}

/** Non-null when saved data was left untouched because it was unreadable. */
export function getTransitioningRoleLoadIssue(): string | null {
  return loadIssue;
}

// ─── Reads (never write) ────────────────────────────────────────────────────

/** The youth's latest role entry, or undefined when there is none. */
export function latestTransitioningRoleEvent(
  youthId: string,
  s: Readonly<Snapshot> = state,
): TransitioningRoleEvent | undefined {
  for (let i = s.history.length - 1; i >= 0; i--)
    if (s.history[i].youthId === youthId) return s.history[i];
  return undefined;
}

/** True while the youth holds the Transitioning role. */
export function isTransitioningRoleActive(
  youthId: string,
  s: Readonly<Snapshot> = state,
): boolean {
  return latestTransitioningRoleEvent(youthId, s)?.action === "Added";
}

/** Constituent IDs of every youth who holds the role now. */
export function activeTransitioningYouthIds(
  s: Readonly<Snapshot> = state,
): string[] {
  const latest = new Map<string, TransitioningRoleEvent>();
  for (const e of s.history) latest.set(e.youthId, e);
  return [...latest.values()]
    .filter((e) => e.action === "Added")
    .map((e) => e.youthId);
}

/** The youth's add / remove history, oldest first. */
export function transitioningRoleHistory(
  youthId: string,
  s: Readonly<Snapshot> = state,
): TransitioningRoleEvent[] {
  return s.history.filter((e) => e.youthId === youthId);
}

// ─── Writes ─────────────────────────────────────────────────────────────────

const UNREADABLE = {
  ok: false as const,
  message:
    "Saved Transitioning role data could not be read, so the change was not saved.",
};
const PERSIST_FAILED = {
  ok: false as const,
  message:
    "The Transitioning role could not be saved. Nothing was changed.",
};

function append(
  youthId: string,
  action: TransitioningRoleEvent["action"],
  by: string,
  source: TransitioningRoleSource,
  now: Date,
): TransitioningRoleResult {
  if (loadIssue) return UNREADABLE;
  const event: TransitioningRoleEvent = {
    id: `TR-${now.getTime().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    youthId,
    action,
    at: now.toISOString(),
    by,
    source,
  };
  return commit({ ...state, history: [...state.history, event] })
    ? { ok: true, changed: true }
    : PERSIST_FAILED;
}

/** Test seam: start from no role entries (sample data already applied). */
export function __resetTransitioningRoleStoreForTest(): void {
  state = {
    version: 1,
    history: [],
    appliedSeeds: [...TRANSITIONING_DEMO_SEED_IDS],
  };
  listeners.forEach((l) => l());
}

/** Adds the role. Already active → nothing is written (changed: false). */
export function addTransitioningRole(
  input: {
    youthId: string;
    by: string;
    source: TransitioningRoleSource;
  },
  now: Date = new Date(),
): TransitioningRoleResult {
  if (isTransitioningRoleActive(input.youthId))
    return { ok: true, changed: false };
  return append(input.youthId, "Added", input.by, input.source, now);
}

/** Removes the role. No screen calls this now (the Remove action was taken
 *  off Transition Planning, 11/18/2026); kept with the role history. */
export function removeTransitioningRole(
  input: {
    youthId: string;
    by: string;
    /** US 20274: "Transition Automation"; default "Manual". */
    source?: TransitioningRoleSource;
  },
  now: Date = new Date(),
): TransitioningRoleResult {
  if (!isTransitioningRoleActive(input.youthId))
    return { ok: true, changed: false };
  return append(
    input.youthId,
    "Removed",
    input.by,
    input.source ?? "Manual",
    now,
  );
}

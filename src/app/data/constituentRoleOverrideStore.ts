// Constituent role changes made by Transition Automation (US 20274, A1 /
// A3): roles ENDED (e.g. Youth) and roles ADDED (e.g. Community Care
// Member) per constituent. hasRole (mockConstituents) consults this store —
// ended → false, added → true — so role-based lists (Community Care,
// Transitioning) update without editing the constituent seed. This module
// must not import mockConstituents (hasRole imports it).
//
// Persistence: same convention as the other stores — one versioned
// localStorage key, all-or-nothing writes. Unreadable saved data is left
// untouched and nothing is overridden. PROTOTYPE PERSISTENCE ONLY.

const STORAGE_KEY = "mh.constituentRoleOverrides.v1";

export interface RoleOverride {
  constituentId: number;
  ended: string[];
  added: string[];
}

interface Persisted {
  version: 1;
  overrides: RoleOverride[];
}

const EMPTY: Persisted = { version: 1, overrides: [] };

const isStrList = (v: unknown) =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

function load(): { data: Persisted; ok: boolean } {
  let raw: string | null = null;
  try {
    raw = typeof localStorage !== "undefined"
      ? localStorage.getItem(STORAGE_KEY)
      : null;
  } catch {
    return { data: EMPTY, ok: true };
  }
  if (raw === null) return { data: EMPTY, ok: true };
  try {
    const p = JSON.parse(raw) as Partial<Persisted> | null;
    if (
      p &&
      p.version === 1 &&
      Array.isArray(p.overrides) &&
      p.overrides.every(
        (o) =>
          o &&
          Number.isInteger(o.constituentId) &&
          isStrList(o.ended) &&
          isStrList(o.added),
      )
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

export function subscribeRoleOverrides(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The saved override for one constituent, if any. */
export function roleOverrideFor(
  constituentId: number,
): RoleOverride | undefined {
  return state.overrides.find((o) => o.constituentId === constituentId);
}

/** true / false when an override decides the role; undefined otherwise. */
export function roleOverrideDecision(
  constituentId: number,
  role: string,
): boolean | undefined {
  const o = roleOverrideFor(constituentId);
  if (!o) return undefined;
  if (o.added.includes(role)) return true;
  if (o.ended.includes(role)) return false;
  return undefined;
}

/** Ends / adds roles in one write. False when refused (nothing changes). */
export function applyRoleOverride(input: {
  constituentId: number;
  end?: string[];
  add?: string[];
}): boolean {
  const fresh = load();
  state = fresh.data;
  readable = fresh.ok;
  if (!readable) return false;
  const prev = roleOverrideFor(input.constituentId) ?? {
    constituentId: input.constituentId,
    ended: [],
    added: [],
  };
  const end = input.end ?? [];
  const add = input.add ?? [];
  const next: RoleOverride = {
    constituentId: input.constituentId,
    ended: [...new Set([...prev.ended.filter((r) => !add.includes(r)), ...end])],
    added: [...new Set([...prev.added.filter((r) => !end.includes(r)), ...add])],
  };
  const all: Persisted = {
    version: 1,
    overrides: [
      ...state.overrides.filter((o) => o.constituentId !== input.constituentId),
      next,
    ],
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    return false;
  }
  state = all;
  listeners.forEach((l) => l());
  return true;
}

/** Test support. */
export function __resetRoleOverridesForTest(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  state = EMPTY;
  readable = true;
  listeners.forEach((l) => l());
}

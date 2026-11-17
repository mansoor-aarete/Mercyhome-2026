// Friends First mentee store — same pattern as tutorApplicantStore.ts:
// saved records live in localStorage so they survive a page refresh, and
// pages subscribe through useSyncExternalStore so an edit made on the
// mentee record (stage, sub-program, intake…) shows up immediately on
// Mentee Search, Mentor Match and anywhere else that reads mentees.
//
// Saved mentees are also written back into MOCK_FF_MENTEES, so plain
// readers of that array (e.g. approvedMentees() in mockMentorMatchData)
// see the same values without subscribing.

import { useSyncExternalStore } from "react";
import {
  EMPTY_FF_REFERRAL,
  MOCK_FF_MENTEES,
  MOCK_FF_REFERRALS,
  type FFGridRow,
  type FFIntakeConnection,
  type FFMentee,
  type FFMenteeStage,
  type FFReferralRecord,
  type FFReferralStatus,
} from "./mockFriendsFirstData";
import { formatMdy } from "../lib/dateFormat";
import { CONSTITUENTS, type Constituent } from "./mockConstituents";
import {
  applicableDocuments,
  localStamp,
  normalizeMentee,
} from "./ffMenteeIntake";
import {
  allocateDocumentId,
  getOwnerDocuments,
  updateOwnerDocuments,
} from "./constituentDocumentStore";
import type { DocRecord } from "../components/admissions/DocumentsSection";
import {
  HISTORY_KEYS,
  STAFF_KEYS,
  fieldLabel,
  legacyFields,
  referralValues,
  validateReferral,
  type RefError,
  type RefInput,
} from "./ffReferralDefinitions";
import {
  canEditStaffObservations,
  type FFReferralActor,
} from "./ffReferralPermissions";

const STORAGE_KEY = "mh.ffMenteeRecords.v1";

/**
 * Mentor-match closures made by a confirmed Inactive action. Saved in the
 * same storage write as the mentee's Inactive flag, so the two are durable
 * together (one setItem — no rollback writes). The match store applies a
 * closure only when it is newer than the match's last edit (`at` vs the
 * match's `updatedAt`), so later ordinary edits are never overridden.
 */
export interface FFMatchClosure {
  endDate: string;
  endTime: string;
  /** Epoch ms of the confirmed action. */
  at: number;
}

interface Persisted {
  /** Every mentee that has been saved or added, by id. */
  mentees: Record<string, FFMentee>;
  referrals: Record<string, FFReferralRecord>;
  /** By match id. Absent in records saved before US 20040 follow-up. */
  matchClosures: Record<string, FFMatchClosure>;
  /** Constituent records created when a referral is submitted (US 20002),
   *  by constituent id. Kept in this state so the mentee, the referral and
   *  the constituent commit in one write. Absent in older saved data. */
  constituents: Record<string, Constituent>;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/**
 * True when saved data exists but could not be read. Writes are then
 * refused, so the next save never replaces that unreadable dataset with
 * defaults (the stored text is left exactly as it was).
 */
let unreadable = false;

/**
 * The seed mentees exactly as shipped, captured before any saved overlay or
 * runtime mutation touches MOCK_FF_MENTEES. Every (re)build starts from a
 * fresh copy of this, so removed overrides revert and removed records go.
 */
const SEED_BASELINE: FFMentee[] = MOCK_FF_MENTEES.map((m) =>
  structuredClone(m),
);

const emptySaved = (): Persisted => ({
  mentees: {},
  referrals: {},
  matchClosures: {},
  constituents: {},
});

type SavedRead =
  | { ok: true; data: Persisted }
  | { ok: false; reason: "unavailable" | "corrupt" };

/**
 * Reads and validates the saved data. A successful read with nothing saved
 * is `ok` with empty collections; a failed read, bad JSON or a malformed
 * shape is NOT, so callers never mistake it for "no data".
 */
function readSaved(): SavedRead {
  // No storage at all (e.g. a non-browser test environment): seed only.
  if (typeof localStorage === "undefined")
    return { ok: true, data: emptySaved() };
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!raw) return { ok: true, data: emptySaved() };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed)) throw new Error("not an object");
    const part = (k: keyof Persisted) => {
      const v = parsed[k];
      if (v === undefined) return {};
      if (!isObj(v)) throw new Error(`bad ${k}`);
      for (const rec of Object.values(v))
        if (
          k !== "matchClosures" &&
          (!isObj(rec) ||
            typeof rec.id !==
              (k === "constituents" ? "number" : "string"))
        )
          throw new Error(`bad ${k} record`);
      return v;
    };
    return {
      ok: true,
      data: {
        mentees: part("mentees") as Persisted["mentees"],
        referrals: part("referrals") as Persisted["referrals"],
        matchClosures: part(
          "matchClosures",
        ) as Persisted["matchClosures"],
        constituents: part(
          "constituents",
        ) as Persisted["constituents"],
      },
    };
  } catch {
    return { ok: false, reason: "corrupt" };
  }
}

/**
 * The complete mentee list for a saved dataset: a fresh normalized copy of
 * the seed baseline with each saved mentee laid over it (same ordering the
 * store has always used: replaced in place, new ones unshifted). Returns
 * null when any record can't be prepared, so nothing is applied half-way.
 */
function prepareDataset(saved: Persisted): FFMentee[] | null {
  try {
    const list = SEED_BASELINE.map((m) =>
      normalizeMentee(structuredClone(m)),
    );
    for (const raw of Object.values(saved.mentees)) {
      const mentee = normalizeMentee(raw);
      const idx = list.findIndex((m) => m.id === mentee.id);
      if (idx === -1) list.unshift(mentee);
      else list[idx] = mentee;
    }
    return list;
  } catch {
    return null;
  }
}

/** Replaces the shared array's contents in place (identity preserved). */
function applyDataset(list: FFMentee[]) {
  MOCK_FF_MENTEES.splice(0, MOCK_FF_MENTEES.length, ...list);
}

const state: Persisted = emptySaved();
{
  const first = readSaved();
  const prepared = first.ok ? prepareDataset(first.data) : null;
  if (first.ok && prepared) {
    state.mentees = first.data.mentees;
    state.referrals = first.data.referrals;
    state.matchClosures = first.data.matchClosures;
    state.constituents = first.data.constituents;
    applyDataset(prepared);
  } else {
    // Saved data exists but can't be used: seed only, and saving stays
    // disabled so the stored text is never replaced.
    unreadable = true;
    const seedOnly = prepareDataset(emptySaved());
    if (seedOnly) applyDataset(seedOnly);
  }
}

// ─── Constituents created from submitted referrals (US 20002) ────────────────
//
// Same approach as the mentor constituents in ffMentorApplicationStore: the
// saved records are mirrored into the shared CONSTITUENTS array (what the
// Constituents list and profile route read) on load and after every write.

const MENTEE_ROLE: Constituent["role"] = "Friends First Mentee";
/** Every mentee constituent also holds this role (US 20040), so the
 *  existing Community Care Member sections and lists include it. */
const MENTEE_ADDITIONAL_ROLE: Constituent["role"] =
  "Community Care Member";

/** True for a record this workflow created and still owns. */
function isMenteeConstituent(c: Constituent): boolean {
  return (
    !!c.ffMenteeId &&
    c.type === "Individual" &&
    c.role === MENTEE_ROLE
  );
}

/** The constituent with the Community Care Member role added (no
 *  duplicate; other additional roles kept). */
function withMenteeRoles(c: Constituent): Constituent {
  const roles = c.additionalRoles ?? [];
  return roles.includes(MENTEE_ADDITIONAL_ROLE)
    ? c
    : { ...c, additionalRoles: [...roles, MENTEE_ADDITIONAL_ROLE] };
}

/**
 * The mentee's name, birth date and sex in the constituent's individual
 * details — the fields the Constituent Details view and the Community Care
 * DOB column read. Everything the mentee record doesn't hold stays as it
 * was (blank on a new record).
 */
function menteeDetails(
  m: FFMentee,
  prev: Constituent["mentorDetails"],
): NonNullable<Constituent["mentorDetails"]> {
  const parts = m.name.trim().split(/\s+/);
  return {
    middleName: "",
    ethnicity: "",
    maritalStatus: "",
    religion: "",
    address: { line1: "", city: "", state: "", zip: "" },
    ...(prev ?? {}),
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
    dob: m.dob ?? "",
    sex: m.gender ?? "",
  };
}

// ─── Constituents of the seeded mentees (US 20040) ──────────────────────────
// The seeded mentees predate the referral workflow, so they never got the
// constituent a submitted referral creates. Each one gets the same record
// here so the mentee record's General views work for every mentee. Ids are
// reserved (91000 + the mentee number, MT-101 → 91101), far above every
// seeded id, so ids generated as "highest + 1" never collide with them.
// A saved record with the same id (after an edit) takes precedence.

const SEED_CONSTITUENT_BASE = 91000;

const isoFromMdy = (mdy: string) => {
  const m = mdy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1]}-${m[2]}` : "";
};

/** The seeded mentee's constituent, from the mentee's current values. Last
 *  Updated is its referral's submitted date (when the record would have
 *  been created). */
function seedConstituentFor(m: FFMentee): Constituent | null {
  const n = Number(m.id.match(/^MT-(\d+)$/)?.[1]);
  if (!Number.isInteger(n)) return null;
  const ref = m.referralId
    ? MOCK_FF_REFERRALS.find((r) => r.id === m.referralId)
    : undefined;
  // Household contact from the guardian intake (the youth lives there).
  const g = m.guardianIntake;
  return {
    id: SEED_CONSTITUENT_BASE + n,
    name: m.name.trim(),
    type: "Individual",
    role: MENTEE_ROLE,
    additionalRoles: [MENTEE_ADDITIONAL_ROLE],
    status: "Active",
    program: "Friends First",
    lastUpdated: isoFromMdy(ref?.submittedDate ?? ""),
    startDate: ref?.submittedDate || undefined,
    phone: g?.phone || undefined,
    ffMenteeId: m.id,
    mentorDetails: menteeDetails(m, householdDetails(g?.address)),
  };
}

/** Individual details holding only a household address. */
function householdDetails(
  a: { street: string; city: string; state: string; zip: string } | undefined,
): Constituent["mentorDetails"] {
  if (!a || ![a.street, a.city, a.state, a.zip].some(Boolean))
    return undefined;
  return {
    firstName: "",
    middleName: "",
    lastName: "",
    dob: "",
    sex: "",
    ethnicity: "",
    maritalStatus: "",
    religion: "",
    address: {
      line1: a.street,
      city: a.city,
      state: a.state,
      zip: a.zip,
    },
  };
}

/** Every mentee constituent by id: the seeded mentees' records (built from
 *  the current mentee values) with saved records laid over them. */
function menteeConstituents(): Record<string, Constituent> {
  const out: Record<string, Constituent> = {};
  for (const seed of SEED_BASELINE) {
    const current =
      MOCK_FF_MENTEES.find((m) => m.id === seed.id) ?? seed;
    const c = seedConstituentFor(current);
    if (c) out[String(c.id)] = c;
  }
  return { ...out, ...state.constituents };
}

/**
 * Saved constituents with the mentee's own constituent brought in line with
 * the mentee (name, birth date, sex), so the header, Mentee Search and the
 * constituent never disagree. Unchanged when the mentee has no constituent
 * or nothing differs. A seeded mentee's record is saved once it changes.
 */
function constituentsSyncedTo(
  m: FFMentee,
  now: Date,
): Record<string, Constituent> {
  const entry = Object.entries(menteeConstituents()).find(
    ([, c]) => c && isMenteeConstituent(c) && c.ffMenteeId === m.id,
  );
  if (!entry) return state.constituents;
  const [key, c] = entry;
  const details = menteeDetails(m, c.mentorDetails);
  const name = m.name.trim();
  if (
    c.name === name &&
    JSON.stringify(c.mentorDetails) === JSON.stringify(details)
  )
    return state.constituents;
  return {
    ...state.constituents,
    [key]: {
      ...c,
      name,
      mentorDetails: details,
      lastUpdated: localIsoDate(now),
    },
  };
}

/**
 * Makes CONSTITUENTS match the mentee constituents (seeded mentees' plus
 * saved): adds missing ones, refreshes owned ones in place and removes owned
 * entries no longer present. Records this workflow does not own are never
 * touched. Saved records from before US 20040 gain the Community Care
 * Member role here (on load).
 */
function syncMenteeConstituents(): void {
  const savedIds = new Set<number>();
  for (const [key, saved] of Object.entries(menteeConstituents())) {
    if (
      !saved ||
      typeof saved.id !== "number" ||
      !isMenteeConstituent(saved)
    )
      continue;
    const c = withMenteeRoles(saved);
    if (c !== saved && key in state.constituents)
      state.constituents[key] = c;
    savedIds.add(c.id);
    const live = CONSTITUENTS.find((x) => x.id === c.id);
    if (!live) CONSTITUENTS.unshift({ ...c });
    else if (isMenteeConstituent(live)) Object.assign(live, c);
  }
  for (let i = CONSTITUENTS.length - 1; i >= 0; i--)
    if (
      isMenteeConstituent(CONSTITUENTS[i]) &&
      !savedIds.has(CONSTITUENTS[i].id)
    )
      CONSTITUENTS.splice(i, 1);
}
syncMenteeConstituents();

/**
 * General › Documents for the seeded mentees (prototype data): one document
 * per Document Checklist item marked complete, dated when it was completed,
 * in the owner-keyed constituent document store the Documents views read.
 * That store is in memory, so this runs on every load; an owner that already
 * has documents is left alone.
 */
function seedMenteeDocuments(): void {
  for (const seed of SEED_BASELINE) {
    const m = MOCK_FF_MENTEES.find((x) => x.id === seed.id) ?? seed;
    const c = seedConstituentFor(m);
    if (!c) continue;
    const owner = String(c.id);
    if (getOwnerDocuments(owner).length) continue;
    const docs: DocRecord[] = applicableDocuments(m.programme)
      .filter((d) => m.documents?.[d.id]?.complete)
      .map((d) => {
        const on = isoFromMdy(
          (m.documents?.[d.id]?.updatedAt ?? "").slice(0, 10),
        );
        return {
          id: allocateDocumentId(),
          documentName: d.label,
          documentType: "Other",
          dateExecuted: on,
          dateFiledReceived: on,
          testDate: "",
          readDate: "",
          documentDate: "",
          dateReceived: "",
          expirationRenewalDate: "",
          renewalCadence: "",
          documentUrl: "#",
          notes: "Marked complete on the mentee's Document Checklist.",
          restricted: false,
          fileName: "",
          createdBy: m.coordinator,
          createdDate: on,
          lastModifiedBy: m.coordinator,
          lastModifiedDate: on,
        };
      });
    if (docs.length) updateOwnerDocuments(owner, () => docs);
  }
}
seedMenteeDocuments();

/** Constituent ids saved by Mentor Applications, even when that store has
 *  not loaded in this session, so a new id never collides with them. */
function savedMentorConstituentIds(): number[] {
  try {
    const raw = localStorage.getItem("mh.ffMentorApplications.v1");
    const saved = raw ? JSON.parse(raw)?.constituents : null;
    return isObj(saved)
      ? Object.values(saved)
          .map((c) => (isObj(c) ? c.id : undefined))
          .filter((id): id is number => typeof id === "number")
      : [];
  } catch {
    return [];
  }
}

/** Next constituent id: above every seeded, in-memory and saved id. */
function nextConstituentId(): number {
  return (
    Math.max(
      0,
      ...CONSTITUENTS.map((c) => c.id),
      ...Object.values(state.constituents).map((c) => c.id),
      ...savedMentorConstituentIds(),
    ) + 1
  );
}

const localIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Saved data exists but is corrupt; saving is disabled until fixed. */
export function isFFStoreUnreadable() {
  return unreadable;
}

function writeBack(raw: FFMentee) {
  // Older saved records and the seed get safe defaults for the US 20040
  // fields; existing values are kept untouched.
  const mentee = normalizeMentee(raw);
  const idx = MOCK_FF_MENTEES.findIndex(
    (m) => m.id === mentee.id,
  );
  if (idx === -1) MOCK_FF_MENTEES.unshift(mentee);
  else MOCK_FF_MENTEES[idx] = mentee;
}

let snapshot: FFMentee[] = [...MOCK_FF_MENTEES];
const listeners = new Set<() => void>();

/**
 * All-or-nothing save of one mentee plus match closures: the next state is
 * written in a single setItem first, and memory/subscribers change only if
 * that write succeeded. On failure nothing changes, in memory or on reload.
 */
export function commitFFMenteeAtomic(
  raw: FFMentee,
  closures: Record<string, FFMatchClosure> = {},
): boolean {
  // Unreadable stored data is never replaced.
  if (unreadable) return false;
  // Prepare the candidate and the complete next state from committed data
  // without mutating it.
  let mentee: FFMentee;
  try {
    mentee = normalizeMentee(raw);
  } catch {
    return false;
  }
  const next: Persisted = {
    ...state,
    mentees: { ...state.mentees, [mentee.id]: mentee },
    matchClosures: { ...state.matchClosures, ...closures },
    // A name / birth date / sex change reaches the mentee's constituent
    // in the same write (US 20040).
    constituents: constituentsSyncedTo(mentee, new Date()),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state.mentees = next.mentees;
  state.matchClosures = next.matchClosures;
  state.constituents = next.constituents;
  syncMenteeConstituents();
  writeBack(mentee);
  snapshot = [...MOCK_FF_MENTEES];
  listeners.forEach((l) => l());
  return true;
}

/** Saved Inactive-action closures, by match id. */
export function getFFMatchClosures(): Readonly<
  Record<string, FFMatchClosure>
> {
  return state.matchClosures;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getFFMentee(id: string): FFMentee | undefined {
  return snapshot.find((m) => m.id === id);
}

export function useFFMentees(): FFMentee[] {
  return useSyncExternalStore(subscribe, () => snapshot);
}

export function useFFMentee(id: string): FFMentee | undefined {
  return useSyncExternalStore(subscribe, () => getFFMentee(id));
}

/**
 * Applies `update` to the latest saved record (never a stale draft), so a
 * section save only changes that section's fields. All-or-nothing: the
 * candidate record and next state are prepared without touching committed
 * data, written once, and only then applied to memory, the shared array, the
 * snapshot and subscribers. Returns false — leaving everything as it was —
 * when the record is missing, the store is unreadable, or the write fails.
 */
export function updateFFMentee(
  id: string,
  update: (m: FFMentee) => FFMentee,
): boolean {
  const current = getFFMentee(id);
  if (!current) return false;
  return commitFFMenteeAtomic(update(current));
}

export type FFStageChangeResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "missing" | "storage" };

/**
 * Changes the pipeline stage. The first move to Referral Accepted stamps
 * today as the Promotion Date (shown on Mentee Search only; US 20040 — was
 * Ready for Match). A redundant
 * update to the same stage is ignored, and an existing Promotion Date is
 * kept on later promotions (first-promotion policy — pending confirmation).
 *
 * The stage and Promotion Date are saved together in ONE write; memory and
 * subscribers change only if it succeeds, so a failed save leaves both
 * values exactly as they were.
 */
export function setFFMenteeStage(
  id: string,
  stage: FFMenteeStage,
): FFStageChangeResult {
  const current = getFFMentee(id);
  if (!current) return { ok: false, reason: "missing" };
  if (current.stage === stage)
    return { ok: true, changed: false };
  const saved = commitFFMenteeAtomic({
    ...current,
    stage,
    promotionDate:
      stage === "Referral Accepted" && !current.promotionDate
        ? formatMdy(new Date())
        : current.promotionDate,
  });
  return saved
    ? { ok: true, changed: true }
    : { ok: false, reason: "storage" };
}

/** Creates or replaces one Intake Connection on its own mentee only. */
export function saveFFIntakeConnection(
  conn: FFIntakeConnection,
): boolean {
  return updateFFMentee(conn.menteeId, (m) => {
    const list = m.intakeConnections ?? [];
    const exists = list.some((c) => c.id === conn.id);
    return {
      ...m,
      intakeConnections: exists
        ? list.map((c) => (c.id === conn.id ? conn : c))
        : [...list, conn],
    };
  });
}

/** Marks one checklist document Complete/Incomplete with a local stamp. */
export function setFFMenteeDocument(
  menteeId: string,
  docId: string,
  complete: boolean,
): boolean {
  const { date, time } = localStamp(new Date());
  return updateFFMentee(menteeId, (m) => ({
    ...m,
    documents: {
      ...(m.documents ?? {}),
      [docId]: { complete, updatedAt: `${date} ${time}` },
    },
  }));
}

// ─── Mentee Referrals (US 20002) ─────────────────────────────────────────────
//
// Referrals share this store's single storage key so a promotion saves the
// mentee, the referral link and the Promoted status in one write. Every
// referral operation below computes the next complete state, writes it once,
// and only then changes memory and notifies subscribers.

export type FFReferralFailure =
  | "storage"
  | "unreadable"
  | "invalid"
  | "locked"
  | "not-found"
  | "identity";

export type FFReferralResult =
  | { ok: true; referral: FFReferralRecord }
  | {
      ok: false;
      reason: FFReferralFailure;
      errors?: RefError[];
    };

export type FFPromoteResult =
  | {
      ok: true;
      referral: FFReferralRecord;
      mentee: FFMentee;
      /** True when the referral was already promoted. */
      existing: boolean;
    }
  | { ok: false; reason: FFReferralFailure };

/** Safe defaults for seeded and older saved referrals; nothing invented. */
function normalizeReferral(
  r: FFReferralRecord,
): FFReferralRecord {
  const linked = r.menteeId
    ? r.menteeId
    : (MOCK_FF_MENTEES.find((m) => m.referralId === r.id)?.id ??
      null);
  const status: FFReferralStatus =
    r.status ?? (linked ? "promoted" : "submitted");
  return {
    ...r,
    submittedDate: r.submittedDate ?? "",
    status,
    referralDate: r.referralDate ?? "",
    answers: isObj(r.answers)
      ? (r.answers as Record<string, string>)
      : {},
    grids: isObj(r.grids)
      ? (r.grids as Record<string, FFGridRow[]>)
      : {},
    detailsHistory: Array.isArray(r.detailsHistory)
      ? r.detailsHistory
      : [],
    menteeId: linked,
  };
}

/** Saved referral by id (drafts included), normalized. */
export function getSavedFFReferral(
  id: string,
): FFReferralRecord | undefined {
  const r = state.referrals[id];
  return r ? normalizeReferral(r) : undefined;
}

const byUpdatedDesc = (
  a: FFReferralRecord,
  b: FFReferralRecord,
) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");

let referralWork: FFReferralRecord[] = [];
function refreshReferralWork() {
  referralWork = Object.values(state.referrals)
    .map(normalizeReferral)
    .sort(byUpdatedDesc);
}
refreshReferralWork();

/** Every referral saved from the Mentee Referral page, newest first. */
export function useFFReferralWork(): FFReferralRecord[] {
  return useSyncExternalStore(subscribe, () => referralWork);
}

function writeState(next: Persisted): FFReferralFailure | null {
  if (unreadable) return "unreadable";
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return "storage";
  }
  state.mentees = next.mentees;
  state.referrals = next.referrals;
  state.matchClosures = next.matchClosures;
  state.constituents = next.constituents;
  return null;
}

function notify() {
  syncMenteeConstituents();
  refreshReferralWork();
  snapshot = [...MOCK_FF_MENTEES];
  listeners.forEach((l) => l());
}

function newReferralId(now: Date) {
  let id: string;
  let n = 0;
  do {
    id = `RF-${now.getTime()}${n ? `-${n}` : ""}`;
    n += 1;
  } while (
    state.referrals[id] ||
    MOCK_FF_REFERRALS.some((r) => r.id === id)
  );
  return id;
}

export interface FFReferralInput extends RefInput {
  /** Omitted for a referral that has never been saved. */
  id?: string | null;
}

/**
 * Next referral record for a draft save or submission. Staff Observations
 * from an unauthorized user are ignored (saved values kept). Details
 * History gains one entry only when Contact Details or Follow Up changed.
 */
function nextReferral(
  existing: FFReferralRecord | undefined,
  input: FFReferralInput,
  actor: FFReferralActor,
  now: Date,
  id: string,
): FFReferralRecord {
  const values: Record<string, string> = { ...input.values };
  if (!canEditStaffObservations(actor)) {
    const prev = existing?.answers ?? {};
    for (const k of STAFF_KEYS) {
      if (k in prev) values[k] = prev[k];
      else delete values[k];
    }
  }
  const before = existing?.answers ?? {};
  const changes = HISTORY_KEYS.filter(
    (k) =>
      (before[k] ?? "").trim() !== (values[k] ?? "").trim(),
  ).map((k) => ({
    key: k,
    label: fieldLabel(k),
    from: before[k] ?? "",
    to: values[k] ?? "",
  }));
  const { date, time } = localStamp(now);
  const history = [...(existing?.detailsHistory ?? [])];
  if (changes.length)
    history.push({
      id: `hist-${now.getTime()}-${history.length}`,
      savedAt: `${date} ${time}`,
      changes,
    });
  return {
    ...EMPTY_FF_REFERRAL,
    ...(existing ?? {}),
    ...legacyFields(values),
    id,
    recommendedProgram: input.program,
    referralDate: values.referralDate ?? "",
    answers: values,
    grids: input.grids,
    detailsHistory: history,
    status: "draft",
    submittedDate: "",
    menteeId: null,
    createdAt: existing?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

/** What a save does: keep as Pending, submit, or close (US 20002). */
type SaveMode = "draft" | "submit" | "close";

function saveReferral(
  input: FFReferralInput,
  actor: FFReferralActor,
  now: Date,
  mode: SaveMode,
): FFReferralResult {
  const submit = mode === "submit";
  if (unreadable) return { ok: false, reason: "unreadable" };
  const existing = input.id
    ? getSavedFFReferral(input.id)
    : undefined;
  if (input.id && !existing)
    return { ok: false, reason: "not-found" };
  // Only a Pending referral is editable; Closed stays locked until reopened.
  if (existing && existing.status !== "draft")
    return { ok: false, reason: "locked" };
  if (submit) {
    const errors = validateReferral(
      input,
      canEditStaffObservations(actor),
      now,
    );
    if (errors.length)
      return { ok: false, reason: "invalid", errors };
  }
  const id = existing?.id ?? newReferralId(now);
  let referral = nextReferral(existing, input, actor, now, id);
  if (submit)
    referral = {
      ...referral,
      status: "submitted",
      submittedAt: now.toISOString(),
      submittedDate: formatMdy(now),
    };
  if (mode === "close")
    referral = { ...referral, status: "closed" };
  const fail = writeState({
    ...state,
    referrals: { ...state.referrals, [id]: referral },
  });
  if (fail) return { ok: false, reason: fail };
  notify();
  return { ok: true, referral: normalizeReferral(referral) };
}

/** Saves an incomplete or complete draft; repeated saves update one id. */
export function saveFFReferralDraft(
  input: FFReferralInput,
  actor: FFReferralActor,
  now: Date = new Date(),
): FFReferralResult {
  return saveReferral(input, actor, now, "draft");
}

/**
 * Validates and submits. Re-checks validation and the draft status here so
 * a bypassed UI cannot submit an invalid or already-submitted referral.
 * Submission itself never creates a mentee; the page then calls
 * promoteFFReferral in the same action.
 */
export function submitFFReferral(
  input: FFReferralInput,
  actor: FFReferralActor,
  now: Date = new Date(),
): FFReferralResult {
  return saveReferral(input, actor, now, "submit");
}

/**
 * Close Referral: saves the current values (no validation) with status
 * Closed. A Closed referral is read-only until reopened.
 */
export function closeFFReferral(
  input: FFReferralInput,
  actor: FFReferralActor,
  now: Date = new Date(),
): FFReferralResult {
  return saveReferral(input, actor, now, "close");
}

/** Reopen Referral: a Closed referral goes back to Pending (draft). */
export function reopenFFReferral(
  id: string,
  now: Date = new Date(),
): FFReferralResult {
  if (unreadable) return { ok: false, reason: "unreadable" };
  const existing = getSavedFFReferral(id);
  if (!existing) return { ok: false, reason: "not-found" };
  if (existing.status !== "closed")
    return { ok: false, reason: "locked" };
  const reopened: FFReferralRecord = {
    ...existing,
    status: "draft",
    updatedAt: now.toISOString(),
  };
  const fail = writeState({
    ...state,
    referrals: { ...state.referrals, [id]: reopened },
  });
  if (fail) return { ok: false, reason: fail };
  notify();
  return { ok: true, referral: normalizeReferral(reopened) };
}

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Whether a submitted referral carries what a mentee needs: a selected
 * program and the Mentee Name (General tab, every program). Birthdate is
 * optional.
 */
export function referralHasCandidateIdentity(
  r: FFReferralRecord,
) {
  const a = r.answers ?? {};
  return (
    !!r.recommendedProgram && !!(a.candidateName ?? "").trim()
  );
}

/**
 * Creates the mentee — and the mentee's Constituent record (role Friends
 * First Mentee) — from the saved, submitted referral and links them, in one
 * write. Repeating returns the existing
 * mentee. The coordinator is left unassigned — the app has no
 * current-user/assignment source yet.
 */
export function promoteFFReferral(
  id: string,
  now: Date = new Date(),
): FFPromoteResult {
  if (unreadable) return { ok: false, reason: "unreadable" };
  const referral = getSavedFFReferral(id);
  if (!referral) return { ok: false, reason: "not-found" };
  if (referral.status === "promoted" && referral.menteeId) {
    const mentee = getFFMentee(referral.menteeId);
    if (mentee)
      return { ok: true, referral, mentee, existing: true };
  }
  if (referral.status === "draft" || referral.status === "closed")
    return { ok: false, reason: "locked" };
  if (
    !referralHasCandidateIdentity(referral) ||
    !referral.recommendedProgram
  )
    return { ok: false, reason: "identity" };
  const programme = referral.recommendedProgram;
  const a = referral.answers ?? {};
  let menteeId = `MT-${now.getTime()}`;
  while (state.mentees[menteeId] || getFFMentee(menteeId))
    menteeId += "1";
  const mentee = normalizeMentee({
    id: menteeId,
    name: a.candidateName.trim(),
    initials: initialsOf(a.candidateName),
    dob: a.candidateDob ?? "",
    gender: a.candidateGender ?? "",
    programme,
    // US 20040: a submitted referral starts at Referral Accepted, which
    // stamps the Promotion Date.
    stage: "Referral Accepted",
    promotionDate: formatMdy(now),
    referralId: referral.id,
    referralSource: a.referralSource || "Unknown",
    // Public Transportation free text is not converted into an
    // arrangement; staff choose it on the mentee record.
    transportation: "",
    coordinator: "",
    intakeScheduledDate: null,
    guardianIntakeDate: null,
    youthIntakeDate: null,
    // Staff Recommendation was removed from the referral (US 20002
    // feedback), so Notes no longer starts from it.
    notes: "",
  });
  const promoted: FFReferralRecord = {
    ...referral,
    status: "promoted",
    menteeId,
    promotedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  // The mentee's Constituent record (US 20002): role Friends First Mentee
  // plus Community Care Member (US 20040). Only what the referral captured
  // is mapped (name, birth date, sex).
  const constituent: Constituent = {
    id: nextConstituentId(),
    name: mentee.name,
    type: "Individual",
    role: MENTEE_ROLE,
    additionalRoles: [MENTEE_ADDITIONAL_ROLE],
    status: "Active",
    program: "Friends First",
    lastUpdated: localIsoDate(now),
    startDate: formatMdy(now),
    // Household contact captured on the referral (Basic Client
    // Demographics).
    phone: (a.bd_guardianPhone ?? "").trim() || undefined,
    ffMenteeId: menteeId,
    mentorDetails: menteeDetails(
      mentee,
      householdDetails({
        street: (a.bd_address ?? "").trim(),
        city: (a.bd_city ?? "").trim(),
        state: (a.bd_state ?? "").trim(),
        zip: (a.bd_zip ?? "").trim(),
      }),
    ),
  };
  const fail = writeState({
    ...state,
    mentees: { ...state.mentees, [menteeId]: mentee },
    referrals: { ...state.referrals, [referral.id]: promoted },
    constituents: {
      ...state.constituents,
      [String(constituent.id)]: constituent,
    },
  });
  if (fail) return { ok: false, reason: fail };
  writeBack(mentee);
  notify();
  return {
    ok: true,
    referral: normalizeReferral(promoted),
    mentee: getFFMentee(menteeId) ?? mentee,
    existing: false,
  };
}

/** Referral answers that are also the mentee's own identity fields. */
const IDENTITY_SYNC = [
  ["candidateName", "name"],
  ["candidateDob", "dob"],
  ["candidateGender", "gender"],
] as const;

/**
 * Mentee record › Mentee Referral Save (US 20040): saves the answers and
 * grids of a submitted or promoted referral WITHOUT changing its status
 * (saveReferral stays Pending-only). Runs the same mandatory checks as
 * Submit, keeps recording Details History, and copies a changed Mentee Name
 * / Birthdate / Sex to the linked mentee and its constituent. Recommended
 * Program Type is saved on the referral only — it never changes the
 * mentee's Sub-Program Assignment. Everything commits in one write.
 */
export function updateFFReferralAnswers(
  input: FFReferralInput & { id: string },
  actor: FFReferralActor,
  now: Date = new Date(),
): FFReferralResult {
  if (unreadable) return { ok: false, reason: "unreadable" };
  const existing =
    getSavedFFReferral(input.id) ?? getFFReferral(input.id);
  if (!existing) return { ok: false, reason: "not-found" };
  if (existing.status === "draft" || existing.status === "closed")
    return { ok: false, reason: "locked" };
  const errors = validateReferral(
    input,
    canEditStaffObservations(actor),
    now,
  );
  if (errors.length) return { ok: false, reason: "invalid", errors };
  // Seeded referrals keep some values in their older top-level fields;
  // compare against what the form showed so history stays accurate.
  const before = referralValues(existing);
  const next = nextReferral(
    { ...existing, answers: before },
    input,
    actor,
    now,
    existing.id,
  );
  const referral: FFReferralRecord = {
    ...next,
    status: existing.status,
    submittedDate: existing.submittedDate,
    menteeId: existing.menteeId,
  };
  const current = existing.menteeId
    ? getFFMentee(existing.menteeId)
    : undefined;
  let mentee: FFMentee | undefined;
  if (current) {
    const after = referral.answers ?? {};
    const patch: Partial<FFMentee> = {};
    for (const [ans, field] of IDENTITY_SYNC) {
      const v = (after[ans] ?? "").trim();
      if (v !== (before[ans] ?? "").trim()) patch[field] = v;
    }
    if (patch.name) patch.initials = initialsOf(patch.name);
    if (Object.keys(patch).length)
      mentee = normalizeMentee({ ...current, ...patch });
  }
  const fail = writeState({
    ...state,
    referrals: { ...state.referrals, [referral.id]: referral },
    mentees: mentee
      ? { ...state.mentees, [mentee.id]: mentee }
      : state.mentees,
    constituents: mentee
      ? constituentsSyncedTo(mentee, now)
      : state.constituents,
  });
  if (fail) return { ok: false, reason: fail };
  if (mentee) writeBack(mentee);
  notify();
  return { ok: true, referral: normalizeReferral(referral) };
}

/**
 * Saves a referral and the mentee created from it, linked by id, in one
 * write. Returns false (and changes nothing) if the write failed.
 */
export function addFFMenteeFromReferral(
  mentee: FFMentee,
  referral: FFReferralRecord,
): boolean {
  const linked = normalizeMentee({
    ...mentee,
    referralId: referral.id,
  });
  const fail = writeState({
    ...state,
    mentees: { ...state.mentees, [linked.id]: linked },
    referrals: {
      ...state.referrals,
      [referral.id]: {
        ...referral,
        status: "promoted",
        menteeId: linked.id,
      },
    },
  });
  if (fail) return false;
  writeBack(linked);
  notify();
  return true;
}

/**
 * Submitted and promoted referrals — seeded plus saved, one row per id with
 * the saved version taking precedence. Pending (draft) and Closed referrals
 * are excluded, so a mentee's Referral Source can only link to a submitted
 * referral.
 */
export function listFFReferrals(): FFReferralRecord[] {
  const saved = Object.values(state.referrals).map(
    normalizeReferral,
  );
  const savedIds = new Set(saved.map((r) => r.id));
  return [
    ...MOCK_FF_REFERRALS.filter((r) => !savedIds.has(r.id)).map(
      normalizeReferral,
    ),
    ...saved,
  ].filter((r) => r.status !== "draft" && r.status !== "closed");
}

export function getFFReferral(
  id: string | null | undefined,
): FFReferralRecord | undefined {
  return id
    ? listFFReferrals().find((r) => r.id === id)
    : undefined;
}

/**
 * Re-reads the saved data from storage (as a page refresh would) and
 * rebuilds the whole dataset from the untouched seed baseline plus what was
 * read, then notifies subscribers. It never writes to storage.
 *
 * Returns false — changing nothing, in memory or in the shared arrays — when
 * the data can't be read, parsed or prepared; saving then stays disabled so
 * the stored text can't be overwritten. A later successful read re-enables
 * saving. A successful read of nothing restores the seed baseline.
 */
export function refreshFFStoreFromStorage(): boolean {
  const read = readSaved();
  if (!read.ok) {
    unreadable = true;
    return false;
  }
  // Prepare and validate everything before touching live state.
  const prepared = prepareDataset(read.data);
  if (!prepared) {
    unreadable = true;
    return false;
  }
  try {
    for (const r of Object.values(read.data.referrals))
      normalizeReferral(r);
  } catch {
    unreadable = true;
    return false;
  }
  unreadable = false;
  state.mentees = read.data.mentees;
  state.referrals = read.data.referrals;
  state.matchClosures = read.data.matchClosures;
  state.constituents = read.data.constituents;
  applyDataset(prepared);
  notify();
  return true;
}

/**
 * Test-only: behave like a fresh page load from (fake) storage. Unlike
 * Refresh, an unreadable dataset yields seed data with saving disabled.
 */
export function __reloadFFStoreForTest() {
  if (refreshFFStoreFromStorage()) return;
  state.mentees = {};
  state.referrals = {};
  state.matchClosures = {};
  state.constituents = {};
  const seedOnly = prepareDataset(emptySaved());
  if (seedOnly) applyDataset(seedOnly);
  unreadable = true;
  notify();
}
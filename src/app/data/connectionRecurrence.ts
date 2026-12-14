// Recurring Connections (US 20507) — pure rules, next to the Tutor Session
// recurrence engine (tutorRecurrence.ts) and in the same style: wall-clock
// MM/DD/YYYY dates and h:mm AM/PM times, UTC day numbers for arithmetic.
//
// Data shape follows Passes (lib/passes.ts): ONE series record plus one
// normal Connection per occurrence, linked by `seriesId` (+ occurrence
// index). The series record is never a connection; every occurrence is.
//
//  • Weekly reuses the Tutor engine (weeklyDayNumbers) — one weekly engine.
//  • Daily = every N days. Monthly = the same calendar day every N months;
//    a month without that day (e.g. the 31st) uses its last day. Yearly =
//    the same date every N years; Feb 29 falls on Feb 28 in other years.
//  • Each occurrence keeps the first one's length (End Date/Time minus
//    Start Date/Time), so End Date/Time stay "the end of each occurrence".
//  • Guard: at most 104 occurrences and at most 2 years.

import {
  WEEKDAY_NAMES,
  dayNumber,
  formatDayNumber,
  minutesOf,
  weeklyDayNumbers,
} from "./tutorRecurrence";

export const RECURRENCE_FREQUENCIES = ["Daily", "Weekly", "Monthly", "Yearly"] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const MAX_SERIES_OCCURRENCES = 104;
export const MAX_SERIES_YEARS = 2;

/** "day(s)" … shown after Repeat Every. */
export const RECURRENCE_UNIT: Record<RecurrenceFrequency, string> = {
  Daily: "day(s)",
  Weekly: "week(s)",
  Monthly: "month(s)",
  Yearly: "year(s)",
};

export type SeriesEnds = "afterCount" | "onDate";

export interface ConnectionRecurrence {
  frequency: RecurrenceFrequency;
  every: number;
  /** Weekly only: full weekday names (WEEKDAY_NAMES). */
  weekdays: string[];
  ends: SeriesEnds;
  /** ends = "afterCount" */
  count?: number;
  /** ends = "onDate" (MM/DD/YYYY): no occurrence starts after it. */
  endsOnDate?: string;
}

export type SeriesStatus = "Active" | "Ended" | "Cancelled";

/** The series record (US 20507 §3). Not a connection. */
export interface ConnectionSeries {
  seriesId: string;
  /** Youth (Constituent ID) whose connections hold the occurrences. */
  youthId: string;
  type: string;
  /** Therapy: Session Type / Variant, when the type has them. */
  sessionType?: string;
  therapySessionVariant?: string;
  recurrence: ConnectionRecurrence;
  /** First occurrence (MM/DD/YYYY) and each occurrence's times. */
  startDate: string;
  startTime: string;
  endTime: string;
  /** Days from an occurrence's Start Date to its End Date (0 = same day). */
  durationDays: number;
  location?: string;
  locationOther?: string;
  participants?: string;
  /** Stored status: Active until the series is cancelled. "Ended" is
   *  derived (seriesStatus) once no occurrence is still upcoming. */
  status: "Active" | "Cancelled";
  createdAt: string;
}

/** The fields an occurrence needs from a Connection. */
export interface OccurrenceLike {
  id: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  status?: string;
  seriesId?: string;
  occurrenceIndex?: number;
}

export interface OccurrenceSlot {
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
}

export type RecurrenceFieldErrors = Partial<
  Record<"frequency" | "every" | "weekdays" | "ends" | "count" | "endsOnDate" | "limit", string>
>;

export const RECURRENCE_LIMIT_MESSAGE = `A series can have at most ${MAX_SERIES_OCCURRENCES} occurrences and span at most ${MAX_SERIES_YEARS} years.`;

// ─── Dates ──────────────────────────────────────────────────────────────

const weekdayOf = (n: number) => new Date(n * 86_400_000).getUTCDay();

/** Full weekday name of an MM/DD/YYYY date ("" when invalid). */
export function weekdayName(date: string): string {
  const n = dayNumber(date);
  return n === null ? "" : WEEKDAY_NAMES[weekdayOf(n)];
}

/** Day number of `date` + `months`, clamped to the target month's last day. */
function addMonthsClamped(date: string, months: number, day: number): number {
  const n = dayNumber(date)!;
  const d = new Date(n * 86_400_000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(day, last)) / 86_400_000;
}

/** Last day the guard allows: the same date 2 years later. */
function guardEnd(start: string): number {
  const n = dayNumber(start)!;
  return addMonthsClamped(start, MAX_SERIES_YEARS * 12, new Date(n * 86_400_000).getUTCDate());
}

// ─── Validation + generation ────────────────────────────────────────────

/**
 * Validates the recurrence and returns every occurrence date (MM/DD/YYYY),
 * first to last. Errors are keyed by field, for the form's FieldError.
 */
export function generateRecurrenceDates(
  startDate: string,
  r: Partial<ConnectionRecurrence>,
): { ok: true; dates: string[] } | { ok: false; errors: RecurrenceFieldErrors } {
  const errors: RecurrenceFieldErrors = {};
  const start = dayNumber(startDate);
  const frequency = r.frequency;
  const every = Number(r.every);
  if (!frequency) errors.frequency = "Repeat Frequency is required.";
  if (!Number.isInteger(every) || every < 1) errors.every = "Repeat Every must be 1 or more.";
  const dayIdx = [...new Set((r.weekdays ?? []).map((d) => (WEEKDAY_NAMES as readonly string[]).indexOf(d)))].filter((i) => i >= 0);
  if (frequency === "Weekly" && !dayIdx.length) errors.weekdays = "Select at least one day.";
  if (!r.ends) errors.ends = "Ends is required.";
  else if (r.ends === "afterCount") {
    const count = Number(r.count);
    if (!Number.isInteger(count) || count < 2) errors.count = "Enter 2 or more occurrences.";
    else if (count > MAX_SERIES_OCCURRENCES) errors.limit = RECURRENCE_LIMIT_MESSAGE;
  } else {
    const endN = dayNumber(r.endsOnDate ?? "");
    if (!r.endsOnDate?.trim()) errors.endsOnDate = "End date is required.";
    else if (endN === null) errors.endsOnDate = "Enter a valid date (MM/DD/YYYY).";
    else if (start !== null && endN <= start) errors.endsOnDate = "End date must be after Start Date.";
    else if (start !== null && endN > guardEnd(startDate)) errors.limit = RECURRENCE_LIMIT_MESSAGE;
  }
  if (start === null) return { ok: false, errors: { ...errors } };
  if (Object.keys(errors).length) return { ok: false, errors };

  const last =
    r.ends === "onDate" ? dayNumber(r.endsOnDate!)! : guardEnd(startDate);
  const max = r.ends === "afterCount" ? Number(r.count) : MAX_SERIES_OCCURRENCES + 1;
  const days: number[] = [];
  if (frequency === "Weekly") {
    days.push(...weeklyDayNumbers(start, last, dayIdx, every).slice(0, max));
  } else {
    const dom = new Date(start * 86_400_000).getUTCDate();
    for (let k = 0; days.length < max; k++) {
      const n =
        frequency === "Daily"
          ? start + k * every
          : addMonthsClamped(startDate, k * every * (frequency === "Yearly" ? 12 : 1), dom);
      if (n > last) break;
      days.push(n);
    }
  }
  if (days.length > MAX_SERIES_OCCURRENCES || (days.length && days[days.length - 1] > guardEnd(startDate)))
    return { ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } };
  if (r.ends === "afterCount" && days.length < Number(r.count))
    return { ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } };
  if (days.length < 2)
    return { ok: false, errors: { [r.ends === "onDate" ? "endsOnDate" : "count"]: "A recurring connection needs at least 2 occurrences." } };
  return { ok: true, dates: days.map(formatDayNumber) };
}

/** Days between a Start Date and End Date (0 when the same or invalid). */
export function durationDaysOf(startDate: string, endDate: string): number {
  const a = dayNumber(startDate);
  const b = dayNumber(endDate);
  return a !== null && b !== null && b > a ? b - a : 0;
}

/** Each date as an occurrence with the first one's times and length. */
export function occurrenceSlots(
  dates: string[],
  startTime: string,
  endTime: string,
  durationDays: number,
): OccurrenceSlot[] {
  return dates.map((d) => ({
    startDate: d,
    endDate: formatDayNumber(dayNumber(d)! + durationDays),
    startTime,
    endTime,
  }));
}

/** Preview line: "MM/DD/YYYY h:mm AM/PM – h:mm AM/PM (Tuesday)". */
export function formatOccurrenceLine(s: OccurrenceSlot): string {
  const endDate = s.endDate && s.endDate !== s.startDate ? `${s.endDate} ` : "";
  return `${s.startDate} ${s.startTime} – ${endDate}${s.endTime} (${weekdayName(s.startDate)})`;
}

/** describeRecurrence-style text, e.g. "Weekly – every 1 week on Tue, Thu". */
export function describeConnectionRecurrence(r: ConnectionRecurrence, startDate?: string): string {
  const unit = { Daily: "day", Weekly: "week", Monthly: "month", Yearly: "year" }[r.frequency];
  const every = `every ${r.every} ${unit}${r.every === 1 ? "" : "s"}`;
  if (r.frequency === "Weekly") {
    const days = WEEKDAY_NAMES.filter((d) => r.weekdays.includes(d)).map((d) => d.slice(0, 3));
    return `Weekly – ${every} on ${days.join(", ")}`;
  }
  if (r.frequency === "Monthly" && startDate) return `Monthly – ${every} on day ${Number(startDate.slice(3, 5))}`;
  if (r.frequency === "Yearly" && startDate) return `Yearly – ${every} on ${startDate.slice(0, 5)}`;
  return `${r.frequency} – ${every}`;
}

/** "MM/DD/YYYY – MM/DD/YYYY": first to last occurrence Start Date. */
export function seriesPeriod(occurrences: OccurrenceLike[]): string {
  const sorted = sortOccurrences(occurrences);
  if (!sorted.length) return "";
  return `${sorted[0].startDate} – ${sorted[sorted.length - 1].startDate}`;
}

// ─── Series management ──────────────────────────────────────────────────

const startKey = (o: { startDate: string; startTime: string }) =>
  (dayNumber(o.startDate) ?? 0) * 1440 + (minutesOf(o.startTime) ?? 0);

/** Minutes since the epoch day of an occurrence's start (wall clock). */
export const occurrenceStartKey = startKey;

/** "Now" as the same key (local wall clock). */
export function nowKey(now: Date = new Date()): number {
  return (
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000) * 1440 +
    now.getHours() * 60 +
    now.getMinutes()
  );
}

export function sortOccurrences<T extends OccurrenceLike>(list: T[]): T[] {
  return [...list].sort((a, b) => startKey(a) - startKey(b) || (a.occurrenceIndex ?? 0) - (b.occurrenceIndex ?? 0));
}

/** Still changeable by a series edit / cancel: starts after now and is
 *  still Scheduled (not Completed, Submitted/Finalized, Cancelled, …). */
export function isFutureScheduled(o: OccurrenceLike, now: Date = new Date()): boolean {
  return (o.status === undefined || o.status === "Scheduled") && startKey(o) > nowKey(now);
}

/** Active / Ended / Cancelled for the Series Status badge. */
export function seriesStatus(
  series: Pick<ConnectionSeries, "status">,
  occurrences: OccurrenceLike[],
  now: Date = new Date(),
): SeriesStatus {
  if (series.status === "Cancelled") return "Cancelled";
  return occurrences.some((o) => isFutureScheduled(o, now)) ? "Active" : "Ended";
}

/** Occurrences of one series, first to last. */
export function occurrencesOf<T extends OccurrenceLike>(list: T[], seriesId: string): T[] {
  return sortOccurrences(list.filter((c) => c.seriesId === seriesId));
}

/** All Connections tab: only connections that belong to no series. */
export function nonRecurring<T extends { seriesId?: string }>(list: T[]): T[] {
  return list.filter((c) => !c.seriesId);
}

/**
 * Builds the occurrence records for a schedule: each is `base` (every form
 * detail) with its own dates, the seriesId and its occurrence index.
 */
export function buildOccurrences<T extends object>(
  base: T,
  slots: OccurrenceSlot[],
  seriesId: string,
  makeId: (i: number) => string,
  firstIndex = 1,
): (T & OccurrenceSlot & { id: string; seriesId: string; occurrenceIndex: number })[] {
  return slots.map((s, i) => ({
    ...base,
    ...s,
    id: makeId(i),
    seriesId,
    occurrenceIndex: firstIndex + i,
  }));
}

/**
 * Edit Series: future Scheduled occurrences are removed and regenerated
 * from the new settings; past and finalized ones stay exactly as they
 * were (and a new occurrence is never added on a day one of them holds).
 * Returns the kept, removed and new occurrences.
 */
export function regenerateSeries<T extends OccurrenceLike>(
  occurrences: T[],
  newSlots: OccurrenceSlot[],
  build: (slots: OccurrenceSlot[], firstIndex: number) => T[],
  now: Date = new Date(),
): { kept: T[]; removed: T[]; added: T[] } {
  const kept = occurrences.filter((o) => !isFutureScheduled(o, now));
  const removed = occurrences.filter((o) => isFutureScheduled(o, now));
  const taken = new Set(kept.map((o) => o.startDate));
  const fresh = newSlots.filter((s) => startKey(s) > nowKey(now) && !taken.has(s.startDate));
  const nextIndex = Math.max(0, ...occurrences.map((o) => o.occurrenceIndex ?? 0)) + 1;
  return { kept, removed, added: build(fresh, nextIndex) };
}

/** Cancel Series: future Scheduled occurrences → Cancelled; history stays.
 *  (There is no series delete.) */
export function cancelSeriesOccurrences<T extends OccurrenceLike>(occurrences: T[], now: Date = new Date()): T[] {
  return occurrences.map((o) => (isFutureScheduled(o, now) ? { ...o, status: "Cancelled" } : o));
}

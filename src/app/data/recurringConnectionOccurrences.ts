// Recurring Connections (US 20507 section 6): the saved recurring
// occurrences, for screens that otherwise read fixed mock connections
// (Program Compliance / Program record "Unfinalized Connections", Community
// Care Compliance & Auditing, Community Care "Upcoming Connection", the
// Utility Bar's upcoming connections). Those screens keep their own rows
// and ALSO list these, each occurrence judged on its own date and status.
//
// Occurrences are normal connections in youthConnectionStore (with a
// seriesId). The series record lives in its own store and is never read
// here, so it is never listed or counted.

import {
  isFutureScheduled,
  nowKey,
  occurrenceStartKey,
  type OccurrenceLike,
} from "./connectionRecurrence";
import { DEMO_SERIES, DEMO_SERIES_YOUTH_ID } from "./connectionSeriesDemo";
import { getAllYouthConnections } from "./youthConnectionStore";

/** The fields these screens need from a recurring occurrence. */
export interface RecurringOccurrence extends OccurrenceLike {
  seriesId: string;
  type: string;
  participants?: string;
  finalized?: boolean;
}

export interface OwnedOccurrence {
  /** Constituent ID whose connections hold the occurrence. */
  ownerId: string;
  occurrence: RecurringOccurrence;
}

/**
 * Every recurring occurrence in the youths' connections — each youth's
 * saved list, or the demo youth's seed until that list is first saved (the
 * same list the youth's Connections shows). Only records with a seriesId;
 * de-duplicated by id.
 */
export function getRecurringOccurrences(
  saved: Record<string, unknown[]> = getAllYouthConnections(),
): OwnedOccurrence[] {
  const lists: [string, unknown[]][] = Object.entries(saved);
  if (!(DEMO_SERIES_YOUTH_ID in saved))
    lists.push([DEMO_SERIES_YOUTH_ID, DEMO_SERIES.occurrences]);
  const seen = new Set<string>();
  const out: OwnedOccurrence[] = [];
  for (const [ownerId, list] of lists)
    for (const record of list) {
      const o = record as Partial<RecurringOccurrence> | null;
      if (!o || !o.seriesId || !o.id || seen.has(o.id)) continue;
      seen.add(o.id);
      out.push({ ownerId, occurrence: o as RecurringOccurrence });
    }
  return out;
}

/** Unfinalized: it has started and is not Submitted/Finalized, Cancelled
 *  or finalized. */
export function isUnfinalizedOccurrence(
  o: RecurringOccurrence,
  now: Date = new Date(),
): boolean {
  return (
    occurrenceStartKey(o) <= nowKey(now) &&
    o.status !== "Submitted/Finalized" &&
    o.status !== "Cancelled" &&
    !o.finalized
  );
}

/** Upcoming: it starts after now and is still Scheduled. */
export function isUpcomingOccurrence(
  o: RecurringOccurrence,
  now: Date = new Date(),
): boolean {
  return isFutureScheduled(o, now);
}

/** "YYYY-MM-DDTHH:MM:00" (local wall clock) of an occurrence's start. */
export function occurrenceStartIso(o: OccurrenceLike): string {
  const key = occurrenceStartKey(o);
  const d = new Date(Math.floor(key / 1440) * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(Math.floor((key % 1440) / 60))}:${pad(key % 60)}:00`;
}

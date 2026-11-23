// Transition Summary → Plan calendar rules (US 20274, Phase 3). Pure: which
// day(s) a Plan connection is drawn on, and the list edits the calendar
// makes (through the Plan's existing onChange). Plan connection dates are
// the Connection form's MM/DD/YYYY values.

import { mdyToIso } from "./dateFormat";
import type { PlanConnection } from "../data/transitionSummaryStore";

/** ISO start / end day of a connection (["", ""] when its date is unusable). */
export function planEventDays(c: PlanConnection): [string, string] {
  const iso = (v: unknown) => {
    const s = mdyToIso(String(v ?? ""));
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  };
  const start = iso(c.startDate);
  const end = iso(c.endDate);
  return [start, end && end >= start ? end : start];
}

/** Connections drawn on one ISO day, by start time. */
export function planConnectionsOn(
  list: readonly PlanConnection[],
  iso: string,
): PlanConnection[] {
  return list
    .filter((c) => {
      const [s, e] = planEventDays(c);
      return !!s && s <= iso && e >= iso;
    })
    .sort((a, b) =>
      String(a.startTime ?? "").localeCompare(String(b.startTime ?? "")),
    );
}

/** Connections overlapping an inclusive ISO range (what is printed). */
export function planConnectionsInRange(
  list: readonly PlanConnection[],
  from: string,
  to: string,
): PlanConnection[] {
  return list.filter((c) => {
    const [s, e] = planEventDays(c);
    return !!s && s <= to && e >= from;
  });
}

/** The Plan list without one connection (Delete). */
export function removePlanConnection(
  list: readonly PlanConnection[],
  id: string,
): PlanConnection[] {
  return list.filter((c) => c.id !== id);
}

export const planParticipants = (c: PlanConnection) =>
  c.participantList
    .map((p) => (p.role ? `${p.participant} (${p.role})` : p.participant))
    .filter(Boolean)
    .join(", ");

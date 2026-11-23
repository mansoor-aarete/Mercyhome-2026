// Transition Summary deadlines (US 20274, AC-05). Pure: counted from the
// ACTUAL Transition Date only — the Expected Transition Date is never used.
//
//   Planned Transition    contributors submit by +7 days, reviewer finalizes by +14
//   Unplanned Transition  contributors submit by +14 days, reviewer finalizes by +21

import type { PlannedStatus } from "../data/transitionSummaryStore";

const OFFSETS: Record<PlannedStatus, { submit: number; finalize: number }> = {
  "Planned Transition": { submit: 7, finalize: 14 },
  "Unplanned Transition": { submit: 14, finalize: 21 },
};

const MDY = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** MM/DD/YYYY + days → MM/DD/YYYY (local calendar, no time zone drift). */
export function addDaysMdy(mdy: string, days: number): string | null {
  const m = MDY.exec(mdy);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]) + days);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`;
}

export interface TransitionDeadlines {
  /** Contributors submit for review by (MM/DD/YYYY). */
  submitBy: string;
  /** The reviewer finalizes by (MM/DD/YYYY). */
  finalizeBy: string;
}

/** Null until both the Actual Transition Date and Planned/Unplanned are set. */
export function transitionDeadlines(input: {
  actualDate?: string | null;
  plannedStatus?: PlannedStatus | null;
}): TransitionDeadlines | null {
  if (!input.actualDate || !input.plannedStatus) return null;
  const o = OFFSETS[input.plannedStatus];
  if (!o) return null;
  const submitBy = addDaysMdy(input.actualDate, o.submit);
  const finalizeBy = addDaysMdy(input.actualDate, o.finalize);
  return submitBy && finalizeBy ? { submitBy, finalizeBy } : null;
}

/** MM/DD/YYYY → sortable YYYYMMDD ("" when invalid). */
export const mdyKey = (mdy: string) => {
  const m = MDY.exec(mdy);
  return m ? `${m[3]}${m[1]}${m[2]}` : "";
};

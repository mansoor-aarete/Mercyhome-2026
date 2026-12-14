// Agency-wide Compliance (US 20359): the outstanding compliance items of a
// set of Programs, in seven categories. Pure — every item comes from the
// SAME per-Program queries the Program record's compliance cards use
// (mockYouthProgramData), called once per Program; a record that more than
// one Program would list appears once, with the first Program that lists it.

import { getProgramById } from "./mockProgramsData";
import {
  ANNUAL_PHYSICAL_CONNECTION_TYPE,
  DENTIST_CONNECTION_TYPE,
  getActiveYouthForProgram,
  getComplianceItpsForProgram,
  getExpiringDocumentsForProgram,
  getOverdueDentalsForProgram,
  getOverduePhysicalsForProgram,
  getUnfinalizedConnectionsForProgram,
  getUnfinalizedIncidentsForProgram,
  getUnfinalizedTransitionSummariesForProgram,
  getYouthNames,
} from "./mockYouthProgramData";
import { getTransitionSummarySnapshot } from "./transitionSummaryStore";

export const COMPLIANCE_CATEGORIES = [
  "Incidents",
  "ITPs",
  "Transition Summaries",
  "Connections",
  "Documents",
  "Physicals",
  "Dentals",
] as const;
export type ComplianceCategory = (typeof COMPLIANCE_CATEGORIES)[number];

export type ComplianceSubStatus =
  | "Due soon"
  | "Overdue"
  | "Pending submission"
  | "Awaiting review";

export interface ComplianceItem {
  /** Stable record key, e.g. "ir:12", "itp:5", "ts:TS-…", "conn:7",
   *  "doc:D-3", "physical:9", "dental:10". Tasks link to it. */
  key: string;
  category: ComplianceCategory;
  recordType: string;
  youthName: string;
  constituentId: number;
  programId: number;
  programName: string;
  /** ISO "YYYY-MM-DD"; null when the record has none. */
  date: string | null;
  /** What `date` is: "Started", "Due", "Transition", "Expires",
   *  "Appointment". */
  dateLabel: string;
  /** The source record's status text. */
  status: string;
  subStatus?: ComplianceSubStatus;
  /** US 20274: a Transition Summary with an overdue open task. */
  overdue?: boolean;
  /** Route of the source record. */
  sourceLink: string;
}

/** MM/DD/YYYY → ISO, or null. */
const mdyToIso = (d: string) =>
  /^\d{2}\/\d{2}\/\d{4}$/.test(d)
    ? `${d.slice(6, 10)}-${d.slice(0, 2)}-${d.slice(3, 5)}`
    : null;

function daysUntil(iso: string, today: Date): number {
  const [y, m, d] = iso.split("-").map(Number);
  const a = new Date(y, m - 1, d).getTime();
  const b = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  return Math.round((a - b) / 86_400_000);
}

/** Expiring document status, same wording as Compliance & Auditing's
 *  consents ("Expiring in N days"). */
function expiringStatus(iso: string, today: Date): string {
  const n = daysUntil(iso, today);
  return n <= 0
    ? "Expiring today"
    : `Expiring in ${n} day${n === 1 ? "" : "s"}`;
}

/** The record's youth that belong to this Program (else all of them). */
function programYouth(constituentIds: number[], programId: number) {
  const ids = new Set(
    getActiveYouthForProgram(programId).map((y) => y.constituentId),
  );
  const mine = constituentIds.filter((id) => ids.has(id));
  const shown = mine.length ? mine : constituentIds;
  return { youthName: getYouthNames(shown), constituentId: shown[0] };
}

function itemsForProgram(programId: number, today: Date): ComplianceItem[] {
  const programName = getProgramById(programId)?.name ?? "";
  const base = { programId, programName };
  const out: ComplianceItem[] = [];

  for (const r of getUnfinalizedIncidentsForProgram(programId))
    out.push({
      ...base,
      key: `ir:${r.id}`,
      category: "Incidents",
      recordType: "Incident Report",
      ...programYouth(r.constituentIds, programId),
      date: r.incidentStartDateTime.slice(0, 10),
      dateLabel: "Started",
      status: r.status,
      sourceLink: `/youth-ir-details/${r.id}`,
    });

  for (const { itp, flag } of getComplianceItpsForProgram(programId))
    out.push({
      ...base,
      key: `itp:${itp.id}`,
      category: "ITPs",
      recordType: "ITP",
      ...programYouth([itp.constituentId], programId),
      date: itp.itpDate,
      dateLabel: "Due",
      status: itp.status,
      subStatus: flag,
      sourceLink: `/itp-module/${itp.itpWorkspaceId}`,
    });

  const summaries = getTransitionSummarySnapshot().records;
  for (const s of getUnfinalizedTransitionSummariesForProgram(programId))
    out.push({
      ...base,
      key: `ts:${s.id}`,
      category: "Transition Summaries",
      recordType: "Transition Summary",
      youthName: s.youthName,
      constituentId: s.constituentId,
      date: mdyToIso(s.transitionDate),
      dateLabel: "Transition",
      status: summaries[s.id]?.status ?? s.status,
      // Draft / Not Started / In Progress = Pending submission; Ready for
      // Review / Reviewed = Awaiting review.
      subStatus: s.status === "Open" ? "Pending submission" : "Awaiting review",
      ...(s.overdue ? { overdue: true } : {}),
      sourceLink: `/constituents/${s.constituentId}?section=transition-summary`,
    });

  for (const c of getUnfinalizedConnectionsForProgram(programId)) {
    // Physical / Dentist appointments are their own categories.
    if (
      c.connectionType === ANNUAL_PHYSICAL_CONNECTION_TYPE ||
      c.connectionType === DENTIST_CONNECTION_TYPE
    )
      continue;
    const youth = programYouth(c.constituentIds, programId);
    out.push({
      ...base,
      key: `conn:${c.id}`,
      category: "Connections",
      recordType: `Connection – ${c.connectionType}`,
      ...youth,
      date: c.startDateTime.slice(0, 10),
      dateLabel: "Started",
      status: c.status,
      sourceLink: `/constituents/${youth.constituentId}`,
    });
  }

  for (const { document: d, youth } of getExpiringDocumentsForProgram(
    programId,
  ))
    out.push({
      ...base,
      key: `doc:${d.id}`,
      category: "Documents",
      recordType: d.name,
      youthName: youth.name,
      constituentId: youth.constituentId,
      date: d.expirationDate,
      dateLabel: "Expires",
      status: expiringStatus(d.expirationDate, today),
      sourceLink: `/constituents/${youth.constituentId}?section=documents`,
    });

  for (const [category, prefix, rows] of [
    ["Physicals", "physical", getOverduePhysicalsForProgram(programId)],
    ["Dentals", "dental", getOverdueDentalsForProgram(programId)],
  ] as const)
    for (const c of rows) {
      const youth = programYouth(c.constituentIds, programId);
      out.push({
        ...base,
        key: `${prefix}:${c.id}`,
        category,
        recordType: c.connectionType,
        ...youth,
        date: c.startDateTime.slice(0, 10),
        dateLabel: "Appointment",
        status: c.status,
        sourceLink: `/constituents/${youth.constituentId}`,
      });
    }

  return out;
}

/** Every outstanding compliance item of these Programs, each record once,
 *  in category order (then each query's own order). */
export function buildComplianceItems(
  programIds: readonly number[],
  today: Date = new Date(),
): ComplianceItem[] {
  const seen = new Set<string>();
  const all: ComplianceItem[] = [];
  for (const id of programIds)
    for (const item of itemsForProgram(id, today)) {
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      all.push(item);
    }
  return COMPLIANCE_CATEGORIES.flatMap((c) =>
    all.filter((i) => i.category === c),
  );
}

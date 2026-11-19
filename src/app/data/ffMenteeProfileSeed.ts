// Starting rows for a Friends First mentee's constituent views (US 20040):
// General › Relationships and General › Connections, on the mentee record
// and on the constituent profile. Built only from what the mentee's own
// records hold — the guardian (intake or referral), the assigned
// coordinator, mentor matches and the intake meetings — so nothing is
// invented. Any other constituent gets no rows from here.

import type { Constituent } from "./mockConstituents";
import { getFFMentee, getFFReferral } from "./ffMenteeStore";
import { MENTEE_SCHEDULE_INTAKE_TYPE } from "../lib/friendsFirstSession";
import {
  getMentorMatches,
  mentorName,
} from "./mockMentorMatchData";

export interface MenteeRelationshipRow {
  id: string;
  relatedConstituent: string;
  relationship: string;
  startDate: string;
  endDate: string;
  comments: string;
}

export interface MenteeConnectionRow {
  id: string;
  type: string;
  status: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  attended: boolean;
  participants: string;
  programs: string;
  homeVisit: boolean;
  department?: string;
  location?: string;
  summary?: string;
}

/** Connection type shown for the mentee's intake meetings: Mentee Schedule
 *  Intake (US 20268). */
const INTAKE_CONNECTION_TYPE = MENTEE_SCHEDULE_INTAKE_TYPE;
const PROGRAM = "Friends First";

const mdyKey = (d: string) => {
  const m = d.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}${m[1]}${m[2]}` : "";
};
const newestFirst = <T extends { startDate: string }>(rows: T[]) =>
  [...rows].sort((a, b) =>
    mdyKey(b.startDate).localeCompare(mdyKey(a.startDate)),
  );
const join = (...names: (string | undefined)[]) =>
  names.map((n) => (n ?? "").trim()).filter(Boolean).join(", ");

function menteeOf(c: Constituent) {
  return c.ffMenteeId ? getFFMentee(c.ffMenteeId) : undefined;
}

function guardianName(c: Constituent): string {
  const m = menteeOf(c);
  if (!m) return "";
  return (
    m.guardianIntake?.guardianName?.trim() ||
    getFFReferral(m.referralId)?.answers?.bd_guardianName?.trim() ||
    ""
  );
}

/** Guardian, Friends First Coordinator and every mentor match. */
export function menteeRelationshipsFor(
  c: Constituent,
): MenteeRelationshipRow[] {
  const m = menteeOf(c);
  if (!m) return [];
  const referral = getFFReferral(m.referralId);
  const since =
    referral?.referralDate || referral?.submittedDate || "";
  const rows: MenteeRelationshipRow[] = [];
  const guardian = guardianName(c);
  if (guardian)
    rows.push({
      id: `R-${m.id}-G`,
      relatedConstituent: guardian,
      relationship: "Guardian",
      startDate: since,
      endDate: "",
      comments: m.guardianIntake?.guardianName
        ? "From the guardian intake."
        : "From the mentee referral.",
    });
  if (m.coordinator.trim())
    rows.push({
      id: `R-${m.id}-C`,
      relatedConstituent: m.coordinator.trim(),
      relationship: "Friends First Coordinator",
      startDate: since,
      endDate: "",
      comments: "Assigned Friends First coordinator.",
    });
  for (const match of getMentorMatches())
    if (match.menteeId === m.id)
      rows.push({
        id: `R-${match.id}`,
        relatedConstituent: mentorName(match.mentorId),
        relationship: "Mentor",
        startDate: match.startDate,
        endDate: match.endDate,
        comments: `Mentor Match ${match.id}.`,
      });
  return newestFirst(rows);
}

/** The mentee's intake meetings: saved Intake Connections plus the guardian
 *  and youth intakes (or the scheduled intake) recorded on the mentee. */
export function menteeConnectionsFor(
  c: Constituent,
): MenteeConnectionRow[] {
  const m = menteeOf(c);
  if (!m) return [];
  const guardian = guardianName(c);
  const coordinator = m.coordinator.trim();
  const rows: MenteeConnectionRow[] = (m.intakeConnections ?? []).map(
    (ic) => ({
      id: `CN-${ic.id}`,
      type: INTAKE_CONNECTION_TYPE,
      status: ic.attended ? "Completed" : "Scheduled",
      startDate: ic.startDate,
      endDate: ic.endDate,
      startTime: ic.startTime,
      endTime: ic.endTime,
      attended: ic.attended,
      participants: join(...ic.participants.map((p) => p.label)),
      programs: PROGRAM,
      homeVisit: false,
      location: ic.location,
      summary: "Intake connection.",
    }),
  );
  const taken = new Set(rows.map((r) => r.startDate));
  const milestone = (
    key: string,
    date: string | null,
    summary: string,
    participants: string,
    done: boolean,
  ) => {
    if (!date || taken.has(date)) return;
    taken.add(date);
    rows.push({
      id: `CN-${m.id}-${key}`,
      type: INTAKE_CONNECTION_TYPE,
      status: done ? "Completed" : "Scheduled",
      startDate: date,
      endDate: date,
      startTime: "",
      endTime: "",
      attended: done,
      participants,
      programs: PROGRAM,
      homeVisit: false,
      summary,
    });
  };
  milestone(
    "GI",
    m.guardianIntakeDate,
    "Guardian intake.",
    join(guardian, coordinator),
    true,
  );
  milestone(
    "YI",
    m.youthIntakeDate,
    "Youth intake.",
    join(m.name, coordinator),
    true,
  );
  if (!m.guardianIntakeDate)
    milestone(
      "IS",
      m.intakeScheduledDate,
      "Intake scheduled.",
      join(guardian, m.name, coordinator),
      false,
    );
  return newestFirst(rows);
}

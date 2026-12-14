// PROTOTYPE — Transitioning configuration (Transition Planning, Step 0).
// There is no approver or Community Care leadership source in the app yet,
// so this file stands in for them until real ones exist:
//
//   - TRANSITION_APPROVER_BY_PROGRAM → the configured Director / VP who
//     approves transition requests for each Program. Sample picks from the
//     existing MHBG Staff constituents (by Constituent ID), not real people.
//   - communityCareLeadership()      → the Community Care staff with the
//     "Director" position, read from data/communityCareTeam.ts (not copied).
//
// There is no permission check: every Transition Planning action (create /
// edit / delete, approve / reject) is available to every user. The
// Transitioning role has no action of its own: submitting a request or
// finalizing a Care Planning Meeting adds it.

import { CONSTITUENTS } from "./mockConstituents";
import { COMMUNITY_CARE_TEAM } from "./communityCareTeam";
import { getYouthProgramEnrollments } from "./mockYouthProgramData";
import { getProgramById, type ProgramRecord } from "./mockProgramsData";

// ─── Approver per Program (PROTOTYPE) ──────────────────────────────────────

/** Program ID → approver's Constituent ID (an existing MHBG Staff record). */
const TRANSITION_APPROVER_BY_PROGRAM: Record<number, number> = {
  1: 9201, // Self-Awareness → Maya Bennett
  2: 9202, // A Program #2 → Ethan Parker
  3: 9203, // Bernardin → Sophia Collins
  4: 9204, // Couderc → Noah Reed
  5: 9205, // Seton → Olivia Brooks
  6: 9206, // Bosco → Lucas Morgan
  7: 9207, // Campbell → Amelia Foster
  8: 9202, // Cooke → Ethan Parker
};

export interface TransitionStaffRef {
  /** Constituent ID as a string, or a name-based id when there is none. */
  id: string;
  name: string;
}

/** The configured approver for a Program, or null when none is set up. */
export function transitionApproverForProgram(
  programId: number,
): TransitionStaffRef | null {
  const constituentId = TRANSITION_APPROVER_BY_PROGRAM[programId];
  const c = CONSTITUENTS.find((x) => x.id === constituentId);
  return c ? { id: String(c.id), name: c.name } : null;
}

// ─── Youth's current Program ────────────────────────────────────────────────

/** The youth's current Program: their first active enrollment, by
 *  Constituent ID only. Null when they have no active enrollment. */
export function currentProgramForYouth(
  youthId: string,
): ProgramRecord | null {
  const e = getYouthProgramEnrollments().find(
    (x) => String(x.constituentId) === youthId && x.active,
  );
  return (e && getProgramById(e.programId)) ?? null;
}

/** US 20533: the Program the youth is leaving — the active enrollment, or
 *  else the one they moved out of last (Transition Automation's move-out).
 *  Null when neither exists. */
export function outgoingProgramForYouth(
  youthId: string,
): ProgramRecord | null {
  const current = currentProgramForYouth(youthId);
  if (current) return current;
  const key = (v?: string) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v ?? "");
    return m ? `${m[3]}${m[1]}${m[2]}` : "";
  };
  const last = getYouthProgramEnrollments()
    .filter((x) => String(x.constituentId) === youthId && !!key(x.moveOutDateTime))
    .sort((a, b) => key(b.moveOutDateTime).localeCompare(key(a.moveOutDateTime)))[0];
  return (last && getProgramById(last.programId)) ?? null;
}

// ─── Community Care leadership ──────────────────────────────────────────────

/** Community Care leadership audience: every staff member whose position
 *  is "Director" in data/communityCareTeam.ts. */
export function communityCareLeadership(): TransitionStaffRef[] {
  return COMMUNITY_CARE_TEAM.filter((s) => s.position === "Director").map(
    (s) => ({ id: String(s.constituentId), name: s.name }),
  );
}

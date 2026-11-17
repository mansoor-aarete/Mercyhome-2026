// PROTOTYPE — Community Care team (Community care 001). There is no
// Community Care staff title data in the app (the staff title assignment
// store holds Program titles only), so this file stands in for it until a
// real source exists. Used by the Community Care Team tab and the My
// Members supervisor view. Not real people.
//
// Each staff member is also a Constituent with the "Community Care Staff"
// role (seeded in mockConstituents.ts with the same ids), so the name link
// opens their constituent profile.

/** Community Care staff positions (POSITION column), as given by the client. */
export const COMMUNITY_CARE_POSITIONS = [
  "Care Manager",
  "Coordinator",
  "Director",
  "Manager",
  "Clinical Director",
  "Therapist",
  "Vice President",
  "Intern",
  "Other",
] as const;
export type CommunityCarePosition = (typeof COMMUNITY_CARE_POSITIONS)[number];

export interface CommunityCareStaffMember {
  /** Same id as the staff member's Constituent record. */
  constituentId: number;
  name: string;
  /** First name, for "Cynthia's Members". */
  firstName: string;
  /** Shown as POSITION; one of COMMUNITY_CARE_POSITIONS. */
  position: CommunityCarePosition;
  /** constituentId of the person this staff member reports to. */
  reportsTo: number | null;
  /** My Members rows (MEMBER_ROWS ids) this staff member serves. */
  memberIds: number[];
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// PROTOTYPE: Susan → Cynthia → Jasmen. Susan is the current user (the
// supervisor at the top); her own members are every My Members row, as the
// page shows today. Positions are sample picks from COMMUNITY_CARE_POSITIONS.
export const COMMUNITY_CARE_TEAM: CommunityCareStaffMember[] = [
  {
    constituentId: 9601,
    name: "Susan Whitfield",
    firstName: "Susan",
    position: "Director",
    reportsTo: null,
    memberIds: range(1, 33),
  },
  {
    constituentId: 9602,
    name: "Cynthia Lowe",
    firstName: "Cynthia",
    position: "Manager",
    reportsTo: 9601,
    memberIds: range(1, 16),
  },
  {
    constituentId: 9603,
    name: "Jasmen Ortiz",
    firstName: "Jasmen",
    position: "Care Manager",
    reportsTo: 9602,
    memberIds: range(17, 24),
  },
];

/** PROTOTYPE: the signed-in Community Care user (top of the team). */
export const CURRENT_COMMUNITY_CARE_STAFF_ID = 9601;

/** Everyone who reports to `staffId`, directly or indirectly, in order
 *  (direct reports first, then theirs). */
export function reportsOf(staffId: number): CommunityCareStaffMember[] {
  const out: CommunityCareStaffMember[] = [];
  const queue = [staffId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const s of COMMUNITY_CARE_TEAM)
      if (s.reportsTo === id && !out.includes(s)) {
        out.push(s);
        queue.push(s.constituentId);
      }
  }
  return out;
}

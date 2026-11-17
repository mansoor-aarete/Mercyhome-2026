// Community Care → My Members → Plans (supplemental plans), shared for the
// session (Community care 001) so the Community Care Member profile header
// can show the Suicide Attempt History flag for a Suicide Prevention
// Agreement. Same sample rows the Plans tab started with (moved as-is from
// TreatmentPlanningView), plus one PROTOTYPE row. Prototype only: no server
// persistence; resets on reload like before.

import { useSyncExternalStore } from "react";

export interface CommunityCarePlan {
  id: number;
  startDate: string;
  /** Members, stored "A, B" (each "Name (Relationship)" or a name). */
  member?: string;
  planType: string;
  description: string;
  reEvaluationDate: string;
  endDate: string;
  [key: string]: unknown;
}

let plans: CommunityCarePlan[] = [
  // Community Care "Plans" sample rows (prototype data).
  {
    id: 1,
    startDate: "2026-09-01",
    member: "Maya Patel (Housing Coordinator)",
    planType: "Scholarship Agreement",
    description:
      "Tuition support for the fall semester at the community college, renewed each term with good standing",
    reEvaluationDate: "2026-12-15",
    endDate: "2027-05-31",
  },
  {
    id: 2,
    startDate: "2026-08-15",
    member: "Dr. Samuel Brooks (Therapist)",
    planType: "Community Launch Plan",
    description:
      "Move-out plan covering housing search, monthly budget and job applications before launch",
    reEvaluationDate: "2026-11-15",
    endDate: "2027-02-28",
  },
  {
    id: 3,
    startDate: "2026-06-01",
    member: "Jordan Ellis (Vocation Coach)",
    planType: "Scholarship Agreement",
    description:
      "Certification program scholarship for a food handler and safety course",
    reEvaluationDate: "2026-09-01",
    endDate: "2026-12-31",
  },
  {
    id: 4,
    startDate: "2026-10-01",
    member: "Rachel Nguyen (Care Manager)",
    planType: "Community Launch Plan",
    description:
      "Weekly check-ins with care manager and transit plan for the new apartment",
    reEvaluationDate: "2027-01-05",
    endDate: "2027-06-30",
  },
  // PROTOTYPE (Community care 001): a Suicide Prevention Agreement for a
  // Community Care Member constituent, so the profile header's Suicide
  // Attempt History flag can be demoed. Not a real record.
  {
    id: 5,
    startDate: "2026-10-15",
    member: "Devin Carter",
    planType: "Suicide Prevention Agreement",
    description: "Safety agreement reviewed with the member and their care manager",
    reEvaluationDate: "2027-01-15",
    endDate: "",
  },
];

const listeners = new Set<() => void>();

export function getCommunityCarePlans(): CommunityCarePlan[] {
  return plans;
}

export function setCommunityCarePlans(next: CommunityCarePlan[]): void {
  if (next === plans) return;
  plans = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useCommunityCarePlans(): CommunityCarePlan[] {
  return useSyncExternalStore(subscribe, getCommunityCarePlans);
}

/** "Maya Patel (Housing Coordinator)" → "Maya Patel". */
const nameOf = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, "").trim();

/** Suicide Prevention Agreements whose Members include `memberName`. */
export function suicidePreventionAgreementsFor(
  all: readonly CommunityCarePlan[],
  memberName: string,
): CommunityCarePlan[] {
  return all.filter(
    (p) =>
      p.planType === "Suicide Prevention Agreement" &&
      String(p.member ?? "")
        .split(", ")
        .some((m) => nameOf(m) === memberName),
  );
}

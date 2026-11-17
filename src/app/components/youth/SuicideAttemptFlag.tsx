// Community care 001 — "Suicide Attempt History" flag for the Community
// Care Member profile header, next to the Restraints / Medical / Dietary
// icons (same 34px round icon button). Shown when the member has an
// incident report of type "Suicide Attempt" (same lookup as the C-SSRS
// Related IR choices) OR a Suicide Prevention Agreement plan. The tooltip
// names each source. Absent (no placeholder) when neither exists.

import { useSyncExternalStore } from "react";
import { TriangleAlert } from "@/app/lib/lucide-icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import {
  getIncidentReports,
  subscribeIncidentReports,
} from "../../data/mockYouthProgramData";
import { suicideAttemptIncidentReports } from "../../lib/cssrsRelatedIr";
import {
  suicidePreventionAgreementsFor,
  useCommunityCarePlans,
} from "../../data/communityCarePlansStore";
import { isoToMdy } from "../../lib/dateFormat";

const LABEL = "Suicide Attempt History";

export function SuicideAttemptFlag({
  constituentId,
  memberName,
}: {
  /** The member's verified Constituent ID. */
  constituentId: number;
  memberName: string;
}) {
  const reports = useSyncExternalStore(
    subscribeIncidentReports,
    getIncidentReports,
  );
  const plans = useCommunityCarePlans();
  const sources = [
    ...suicideAttemptIncidentReports(String(constituentId), reports).map(
      (r) => `Incident Report ${isoToMdy(r.date) || r.date}`,
    ),
    ...(suicidePreventionAgreementsFor(plans, memberName).length > 0
      ? ["Suicide Prevention Agreement"]
      : []),
  ];
  if (sources.length === 0) return null;

  const description = `${LABEL}: ${sources.join("; ")}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={description}
          className="flex items-center justify-center h-[34px] w-[34px] rounded-full flex-shrink-0 p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          style={{
            backgroundColor: "var(--slds-g-color-background-error-lighter)",
            color: "var(--slds-g-color-text-error)",
          }}
        >
          <TriangleAlert size={20} aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-semibold">{LABEL}</p>
        {sources.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

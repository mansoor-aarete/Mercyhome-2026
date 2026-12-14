import { FieldError } from "./InternalTransitionDetailsForm";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { PtpSummaryTable } from "./PtpSummaryTable";
import type { InternalTransitionSummarySection } from "../../data/transitionSummaryStore";

// Internal Transition Summary → Summary tab (US 20101). Controlled by the
// summary editor's draft; the PTP table reads the PTP store live and the
// Recommendations section is passed in by the editor.
// US 20531: the External Summary tab reuses the Reason for Transition field
// through optional props (no PTP table, chosen fields, an error per field);
// without them Internal renders exactly as before.

const NARRATIVES = [
  {
    key: "reasonForTransition",
    id: "its-reason-for-transition",
    label: "Reason for Transition",
  },
  {
    key: "involvementSummary",
    id: "its-involvement-summary",
    label: "Summary of Involvement in Program and Therapy",
  },
] as const;

export function InternalTransitionSummaryTab({
  youthId,
  draft,
  readOnly,
  onChange,
  recommendationsSection,
  showPtp = true,
  narrativeKeys,
  errors,
}: {
  youthId: string;
  draft: InternalTransitionSummarySection;
  readOnly: boolean;
  onChange: (next: InternalTransitionSummarySection) => void;
  recommendationsSection: React.ReactNode;
  /** US 20531 (optional): false hides the Summary of PTP table. */
  showPtp?: boolean;
  /** US 20531 (optional): which long-text fields to show (default both). */
  narrativeKeys?: readonly (typeof NARRATIVES)[number]["key"][];
  /** US 20531 (optional): a message under a field. */
  errors?: Partial<Record<(typeof NARRATIVES)[number]["key"], string>>;
}) {
  return (
    <div className="space-y-6">
      {showPtp && (
        <section className="space-y-3">
          <h4 className="slds-text-5 font-semibold text-[var(--slds-g-color-text-default)]">
            Summary of PTP
          </h4>
          <PtpSummaryTable youthId={youthId} />
        </section>
      )}

      {NARRATIVES.filter(
        (n) => !narrativeKeys || narrativeKeys.includes(n.key),
      ).map((n) => (
        <section key={n.key} className="space-y-1.5">
          {readOnly ? (
            <>
              <p className="slds-form-label text-[var(--slds-g-color-text-weak)]">
                {n.label}
              </p>
              <p className="slds-text-4 text-[var(--slds-g-color-text-default)] whitespace-pre-wrap break-words">
                {draft[n.key] || "—"}
              </p>
            </>
          ) : (
            <>
              <Label htmlFor={n.id} className="slds-form-label">
                {n.label}
              </Label>
              <Textarea
                id={n.id}
                value={draft[n.key] ?? ""}
                aria-invalid={errors?.[n.key] ? true : undefined}
                aria-describedby={
                  errors?.[n.key] ? `${n.id}-error` : undefined
                }
                onChange={(e) =>
                  onChange({
                    ...draft,
                    [n.key]: e.target.value,
                  })
                }
              />
            </>
          )}
          {errors?.[n.key] && (
            <FieldError id={`${n.id}-error`} msg={errors[n.key]} />
          )}
        </section>
      ))}

      {recommendationsSection}
    </div>
  );
}
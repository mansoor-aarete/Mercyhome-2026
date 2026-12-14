import { DateInput } from "../ui/date-input";
import { Label } from "../ui/label";
import { MultiSelect } from "../ui/multi-select";
import { TimeInput } from "../ui/time-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  FieldError,
  IdSelect,
  ReadValue,
  Section,
} from "./InternalTransitionDetailsForm";
import { eligibleStaffOptions } from "../../data/programStaffAssignmentForm";
import {
  PLANNED_STATUS_OPTIONS,
  type PlannedStatus,
  type TransitionWorkflowFields,
} from "../../data/transitionSummaryStore";
import { transitionDeadlines } from "../../lib/transitionDeadlines";

// Transition Workflow (US 20274, Step 03) — top of the Details tab of both
// Internal and External summaries. Controlled by the parent's draft; never
// reads or writes the store. Same Section / field markup as
// InternalTransitionDetailsForm.
//
// US 20531 (External): `fields` splits the section — "schedule" (dates,
// Planned/Unplanned, deadlines) on the Details tab and "review"
// (Contributors, Reviewer, Finalizing Director) as "Review assignment" on
// the Summary tab, so each field is edited in one place. Omitted = "all",
// exactly as before (Internal).

export interface WorkflowErrors {
  expectedDate?: string;
  actualDate?: string;
  actualTime?: string;
  reviewerId?: string;
  contributorIds?: string;
}

const required = <span className="text-red-600">*</span>;

export function TransitionWorkflowSection({
  draft,
  saved,
  plannedStatus,
  showPlannedStatus,
  onPlannedStatusChange,
  readOnly,
  errors,
  onChange,
  showFinalizingDirector,
  fields = "all",
}: {
  draft: TransitionWorkflowFields;
  saved: TransitionWorkflowFields;
  /** Planned/Unplanned the deadlines are counted with (Internal: the
   *  Details value; External: draft.plannedStatus). */
  plannedStatus?: PlannedStatus;
  /** Planned/Unplanned is entered here (both types). */
  showPlannedStatus?: boolean;
  /** Internal: Planned/Unplanned is saved on the summary Details, so the
   *  field shows `plannedStatus` and reports changes here. Omitted
   *  (External) = draft.plannedStatus. */
  onPlannedStatusChange?: (v: PlannedStatus) => void;
  readOnly: boolean;
  errors: WorkflowErrors;
  onChange: (next: TransitionWorkflowFields) => void;
  /** US 20533 (External only): optional Finalizing Director after the
   *  Reviewer. Internal omits it and renders exactly as before. */
  showFinalizingDirector?: boolean;
  /** US 20531 (optional): which part of the section to show. */
  fields?: "all" | "schedule" | "review";
}) {
  const showSchedule = fields !== "review";
  const showReview = fields !== "schedule";
  const title =
    fields === "review" ? "Review assignment" : "Transition Workflow";
  const staff = eligibleStaffOptions();
  const staffName = (id: number) =>
    staff.find((o) => o.id === id)?.label;
  const set = <K extends keyof TransitionWorkflowFields>(
    k: K,
    v: TransitionWorkflowFields[K],
  ) => onChange({ ...draft, [k]: v });
  const deadlines = transitionDeadlines({
    actualDate: draft.actualDate,
    plannedStatus,
  });
  // A saved contributor who is no longer offered still shows.
  const contributorOptions = [
    ...staff.map((o) => String(o.id)),
    ...(saved.contributorIds ?? [])
      .map(String)
      .filter((id) => !staff.some((o) => String(o.id) === id)),
  ];

  const reviewerName =
    draft.reviewerId !== undefined
      ? (staffName(draft.reviewerId) ?? `Record ${draft.reviewerId}`)
      : "";

  if (readOnly)
    return (
      <Section title={title}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {showSchedule && (
          <>
          <ReadValue
            label="Expected Transition Date"
            value={draft.expectedDate}
          />
          <ReadValue
            label="Actual Transition Date and Time"
            value={[draft.actualDate, draft.actualTime]
              .filter(Boolean)
              .join(" ")}
          />
          {showPlannedStatus && (
            <ReadValue
              label="Planned/Unplanned"
              value={
                onPlannedStatusChange ? plannedStatus : draft.plannedStatus
              }
            />
          )}
          </>
          )}
          {showReview && (
          <>
          <ReadValue
            label="Contributors"
            value={(draft.contributorIds ?? [])
              .map((id) => staffName(id) ?? `Record ${id}`)
              .join(", ")}
          />
          {fields === "review" ? (
            <div>
              <ReadValue label="Reviewer" value={reviewerName} />
              <FieldError id="tw-reviewer-error" msg={errors.reviewerId} />
            </div>
          ) : (
            <ReadValue label="Reviewer" value={reviewerName} />
          )}
          {showFinalizingDirector && (
            <ReadValue
              label="Finalizing Director"
              value={
                draft.finalizingDirectorId !== undefined
                  ? (staffName(draft.finalizingDirectorId) ??
                    `Record ${draft.finalizingDirectorId}`)
                  : ""
              }
            />
          )}
          </>
          )}
          {showSchedule && (
          <>
          <ReadValue
            label="Submit for review by"
            value={deadlines?.submitBy ?? "-"}
          />
          <ReadValue
            label="Finalize by"
            value={deadlines?.finalizeBy ?? "-"}
          />
          </>
          )}
        </div>
      </Section>
    );

  return (
    <Section title={title}>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {showSchedule && (
        <>
        <div className="space-y-1.5">
          <Label htmlFor="tw-expected-date" className="slds-form-label">
            Expected Transition Date
          </Label>
          <DateInput
            id="tw-expected-date"
            value={draft.expectedDate ?? ""}
            onChange={(v) => set("expectedDate", v)}
            aria-invalid={errors.expectedDate ? true : undefined}
            aria-describedby={[
              "tw-expected-date-hint",
              errors.expectedDate && "tw-expected-date-error",
            ]
              .filter(Boolean)
              .join(" ")}
          />
          <p
            id="tw-expected-date-hint"
            className="slds-text-3 text-[var(--slds-g-color-text-weak)]"
          >
            Provisional only – not used for deadlines or automation.
          </p>
          <FieldError
            id="tw-expected-date-error"
            msg={errors.expectedDate}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tw-actual-date" className="slds-form-label">
            Actual Transition Date {required}
          </Label>
          <DateInput
            id="tw-actual-date"
            value={draft.actualDate ?? ""}
            onChange={(v) => set("actualDate", v)}
            aria-required
            aria-invalid={errors.actualDate ? true : undefined}
            aria-describedby={
              errors.actualDate ? "tw-actual-date-error" : undefined
            }
          />
          <FieldError id="tw-actual-date-error" msg={errors.actualDate} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tw-actual-time" className="slds-form-label">
            Actual Transition Time {required}
          </Label>
          <TimeInput
            id="tw-actual-time"
            value={draft.actualTime ?? ""}
            onChange={(v) => set("actualTime", v)}
            aria-required
            aria-invalid={errors.actualTime ? true : undefined}
            aria-describedby={
              errors.actualTime ? "tw-actual-time-error" : undefined
            }
          />
          <FieldError id="tw-actual-time-error" msg={errors.actualTime} />
        </div>
        {showPlannedStatus && (
          <div className="space-y-1.5">
            <Label htmlFor="tw-planned" className="slds-form-label">
              Planned/Unplanned
            </Label>
            <Select
              value={
                (onPlannedStatusChange
                  ? plannedStatus
                  : draft.plannedStatus) ?? ""
              }
              onValueChange={(v) =>
                onPlannedStatusChange
                  ? onPlannedStatusChange(v as PlannedStatus)
                  : set("plannedStatus", v as PlannedStatus)
              }
            >
              <SelectTrigger id="tw-planned">
                <SelectValue placeholder="Select Planned/Unplanned" />
              </SelectTrigger>
              <SelectContent>
                {PLANNED_STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        </>
        )}
        {showReview && (
        <>
        <div className="space-y-1.5">
          <Label htmlFor="tw-contributors" className="slds-form-label">
            Contributors
          </Label>
          <MultiSelect
            id="tw-contributors"
            value={(draft.contributorIds ?? []).map(String)}
            onValueChange={(v) =>
              set(
                "contributorIds",
                v.length ? v.map(Number) : undefined,
              )
            }
            options={contributorOptions}
            getOptionLabel={(v) =>
              staffName(Number(v)) ?? `Record ${v} (no longer available)`
            }
            placeholder="Select Contributors"
          />
          <FieldError
            id="tw-contributors-error"
            msg={errors.contributorIds}
          />
        </div>
        <IdSelect
          id="tw-reviewer"
          label="Reviewer"
          value={draft.reviewerId}
          savedValue={saved.reviewerId}
          options={staff}
          unavailableLabel={staffName}
          emptyText="No active staff are available."
          error={errors.reviewerId}
          onChange={(v) => set("reviewerId", v)}
        />
        {showFinalizingDirector && (
          <IdSelect
            id="tw-finalizing-director"
            label="Finalizing Director"
            value={draft.finalizingDirectorId}
            savedValue={saved.finalizingDirectorId}
            options={staff}
            unavailableLabel={staffName}
            emptyText="No active staff are available."
            onChange={(v) => set("finalizingDirectorId", v)}
          />
        )}
        </>
        )}
        {showSchedule && (
        <>
        <ReadValue
          label="Submit for review by"
          value={deadlines?.submitBy ?? "-"}
        />
        <ReadValue
          label="Finalize by"
          value={deadlines?.finalizeBy ?? "-"}
        />
        </>
        )}
      </div>
      {showSchedule && !deadlines && (
        <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
          Submit for review by and Finalize by are calculated once the Actual
          Transition Date and Planned/Unplanned are set.
        </p>
      )}
    </Section>
  );
}

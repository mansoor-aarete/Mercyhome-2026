// Readmit (US 20446) — shared pieces for an Admissions profile that was
// reopened as Attempt 2 by an approved readmission. Existing ui/* only:
//   - ReadmitChip: the Badge used for the "Readmit" youth type
//     (WaitlistQueue YouthTypeBadge — orange; closed = neutral bordered)
//   - ReadmissionChip (BA feedback 12/07): "Readmission Requested" (warning
//     Badge) while the youth's role is active, otherwise the ReadmitChip of
//     the youth's Admissions profile — for any name next to which a youth's
//     readmission state is shown
//   - ReadmitStrip: Alert (info) under the profile header
//   - AttemptSelect: Label + small Select, as the "Viewing as" switch
//   - ClinicalAttemptStart: how Attempt 2's Clinical Assessments start
//     (start new / copy forward), saved once with who / when
// The Attempt 1 / Attempt 2 split for Connections (by start date vs the
// approval date) is in lib/readmissions (connectionAttempt / inAttemptView).

import { useId, useState, useSyncExternalStore } from "react"
import { toast } from "sonner@2.0.3"
import { subscribeRoleOverrides } from "../../data/constituentRoleOverrideStore"
import { CONSTITUENTS, hasRole } from "../../data/mockConstituents"
import {
  READMIT_FLAG_ACTIVE,
  recordClinicalAssessmentChoice,
  readmitFlagFrom,
  attemptFrom,
  useReadmissionAttempts,
  type ClinicalAssessmentChoice,
  type ReadmissionAttempt,
} from "../../data/readmissionAttemptStore"
import {
  getRequest,
  useReadmissionRequests,
} from "../../data/readmissionRequestStore"
import { CURRENT_USER_NAME } from "../../data/mockProgramsData"
import { formatMdy } from "../../lib/dateFormat"
import {
  admissionsProfileForYouth,
  READMISSION_REQUESTED_ROLE,
  type AttemptView,
} from "../../lib/readmissions"
import { Alert, AlertDescription } from "../ui/alert"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { FieldError, FieldLabel } from "../ui/field"
import { Label } from "../ui/label"
import { RadioGroup, RadioGroupItem } from "../ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"

/** The readmit attempt of one Admissions profile (reactive). */
export function useReadmitAttempt(
  leadId: string | undefined,
): ReadmissionAttempt | undefined {
  const read = useReadmissionAttempts()
  return leadId ? attemptFrom(read, leadId) : undefined
}

// ─── Chip ───────────────────────────────────────────────────────────────────

export function ReadmitChip({ leadId }: { leadId: string }) {
  const read = useReadmissionAttempts()
  const flag = readmitFlagFrom(read, leadId)
  if (!flag) return null
  return flag === READMIT_FLAG_ACTIVE ? (
    <Badge variant="orange">{flag}</Badge>
  ) : (
    <Badge variant="neutral" bordered>
      {flag}
    </Badge>
  )
}

/** True while the youth (Constituent ID) has the "Readmission Requested"
 *  role (added on a Recommended submit, ended by the decision). */
export function isReadmissionRequested(
  youthId: number | string | null | undefined,
): boolean {
  if (youthId === null || youthId === undefined || youthId === "") return false
  const c = CONSTITUENTS.find((x) => String(x.id) === String(youthId))
  return !!c && hasRole(c, READMISSION_REQUESTED_ROLE)
}

/**
 * The readmission chip next to a youth's name: "Readmission Requested"
 * while that role is active, otherwise the ReadmitChip ("Readmit (Attempt
 * 2)" / "Readmit closed") of the given Admissions profile, or of the youth's
 * linked profile when none is given. Nothing when neither applies.
 */
export function ReadmissionChip({
  youthId,
  leadId,
}: {
  /** Constituent ID of the youth (an Admissions lead's youthConstituentId). */
  youthId?: number | string | null
  /** The Admissions profile, when the name belongs to one. */
  leadId?: string
}) {
  const requested = useSyncExternalStore(
    subscribeRoleOverrides,
    () => isReadmissionRequested(youthId),
    () => isReadmissionRequested(youthId),
  )
  if (requested) return <Badge variant="warning">{READMISSION_REQUESTED_ROLE}</Badge>
  const profileId =
    leadId ??
    (youthId !== null && youthId !== undefined && youthId !== ""
      ? admissionsProfileForYouth(String(youthId))?.id
      : undefined)
  return profileId ? <ReadmitChip leadId={profileId} /> : null
}

// ─── Strip ──────────────────────────────────────────────────────────────────

/** "Approved on" date: the request's Decided On, else the attempt start. */
export function readmitApprovedOn(attempt: ReadmissionAttempt): string {
  const request = getRequest(attempt.requestId)
  return request?.decidedOn || formatMdy(attempt.startedAt)
}

export function ReadmitStrip({ leadId }: { leadId: string }) {
  const attempt = useReadmitAttempt(leadId)
  // Re-render when the request is changed (Decided On).
  useReadmissionRequests()
  if (!attempt || attempt.state !== "active") return null
  return (
    <Alert variant="info" className="mt-4">
      <AlertDescription>
        Readmit – Attempt 2. Approved on {readmitApprovedOn(attempt)}. Review
        carried-forward details and collect new consents.
      </AlertDescription>
    </Alert>
  )
}

// ─── Attempt selector ───────────────────────────────────────────────────────

export type { AttemptView }

const ATTEMPT_OPTIONS: { value: AttemptView; label: string }[] = [
  { value: "1", label: "Attempt 1" },
  { value: "2", label: "Attempt 2" },
  { value: "all", label: "All" },
]

export function AttemptSelect({
  value,
  onChange,
}: {
  value: AttemptView
  onChange: (value: AttemptView) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="slds-text-3">
        Attempt
      </Label>
      <Select value={value} onValueChange={(v) => onChange(v as AttemptView)}>
        <SelectTrigger id={id} size="sm" className="w-[140px]">
          <SelectValue placeholder="Please Select" />
        </SelectTrigger>
        <SelectContent>
          {ATTEMPT_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

// ─── Clinical Assessments: how Attempt 2 starts ─────────────────────────────

const CHOICE_LABEL: Record<ClinicalAssessmentChoice, string> = {
  new: "Start a new assessment",
  copy: "Copy Attempt 1 forward",
}

/** "Copied from Attempt 1 by X on MM/DD/YYYY" / "Started new by X on …". */
export function clinicalChoiceText(
  saved: NonNullable<ReadmissionAttempt["clinicalAssessmentChoice"]>,
): string {
  return `${saved.choice === "copy" ? "Copied from Attempt 1" : "Started new"} by ${saved.by} on ${formatMdy(saved.at)}`
}

/**
 * Attempt 2 of Clinical Assessments: before anything is shown, the user
 * chooses to start new or copy forward Attempt 1. The choice is saved once
 * ({ choice, by, at }) and then shown read-only.
 */
export function ClinicalAttemptStart({
  attempt,
}: {
  attempt: ReadmissionAttempt
}) {
  const base = useId()
  const [choice, setChoice] = useState<ClinicalAssessmentChoice | "">("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const saved = attempt.clinicalAssessmentChoice

  if (saved)
    return (
      <Alert variant="info">
        <AlertDescription>Attempt 2: {clinicalChoiceText(saved)}.</AlertDescription>
      </Alert>
    )

  const save = () => {
    if (!choice) {
      setError("Select how Attempt 2 starts.")
      document.getElementById(`${base}-new`)?.focus()
      return
    }
    setSaving(true)
    const result = recordClinicalAssessmentChoice(
      attempt.leadId,
      choice,
      CURRENT_USER_NAME,
    )
    setSaving(false)
    if (!result) {
      toast.error("The choice could not be saved. Please try again.")
      return
    }
    toast.success(`Attempt 2 Clinical Assessments: ${CHOICE_LABEL[choice]}.`)
  }

  return (
    <section className="space-y-3">
      <h3 className="slds-text-4 font-semibold">
        Start Attempt 2 Clinical Assessments
      </h3>
      <div>
        <FieldLabel id={`${base}-label`} required>
          How should Attempt 2 start?
        </FieldLabel>
        <RadioGroup
          className="flex gap-6"
          value={choice}
          disabled={saving}
          aria-labelledby={`${base}-label`}
          aria-invalid={!!error}
          aria-describedby={`${base}-err`}
          onValueChange={(v) => {
            setChoice(v as ClinicalAssessmentChoice)
            setError("")
          }}
        >
          {(["new", "copy"] as const).map((option) => (
            <div key={option} className="flex items-center gap-2">
              <RadioGroupItem value={option} id={`${base}-${option}`} />
              <Label
                htmlFor={`${base}-${option}`}
                className="slds-text-4 font-normal cursor-pointer text-[var(--slds-g-color-text-default)]"
              >
                {CHOICE_LABEL[option]}
              </Label>
            </div>
          ))}
        </RadioGroup>
        <FieldError id={`${base}-err`} role="alert">
          {error}
        </FieldError>
      </div>
      <Button type="button" size="sm" disabled={saving} onClick={save}>
        {saving ? "Saving…" : "Continue"}
      </Button>
    </section>
  )
}

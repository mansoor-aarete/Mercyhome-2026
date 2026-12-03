// Former Resident Re-Admittance Request (YC-FORM-100.50), US 20445.
// Same large form dialog as ROIFormDialog (ROITrackingSection.tsx): header,
// "Fields marked * are required.", FieldLabel / FieldError, unsaved-changes
// guard + Discard confirmation, footer buttons. Sections use the dialog
// section heading of WaitlistCandidateDialog. The same dialog shows a
// submitted request (or someone else's / a read-only viewer's) read-only.

import { useId, useState } from "react"
import { Plus, Trash2 } from "@/app/lib/lucide-icons"
import { toast } from "sonner@2.0.3"
import {
  DECIDABLE_STATUSES,
  emptyReadmissionInput,
  hasDecision,
  saveReadmissionDraft,
  validateDecision,
  validateReadmission,
  type DecisionFieldErrors,
  type DecisionInput,
  type PreviousStay,
  type ReadmissionFieldErrors,
  type ReadmissionInput,
  type ReadmissionRequest,
  type ReadmissionStatus,
} from "../../data/readmissionRequestStore"
import { CURRENT_USER_NAME } from "../../data/mockProgramsData"
import { STAFF_DIRECTORY } from "../../lib/admissionShadowReportTask"
import {
  activeRelationshipsFor,
  recentFinalizedConnectionFor,
} from "../../lib/communityCareEngagement"
import { formatMdy } from "../../lib/dateFormat"
import {
  decideReadmissionRequest,
  previousStaysForYouth,
  stamp,
  submitReadmissionRequest,
  youthName,
} from "../../lib/readmissions"
import { useUnsavedChangesGuard } from "../../lib/useUnsavedChangesGuard"
import { Alert, AlertDescription } from "../ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { DateInput } from "../ui/date-input"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog"
import { FieldError, FieldLabel } from "../ui/field"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { RadioGroup, RadioGroupItem } from "../ui/radio-group"
import { SearchableSelect } from "../ui/searchable-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"
import { Textarea } from "../ui/textarea"

export const READMISSION_FORM_TITLE =
  "Former Resident Re-Admittance Request (YC-FORM-100.50)"

/** Existing Badge variants only. */
export const READMISSION_STATUS_VARIANT: Record<
  ReadmissionStatus,
  "neutral" | "warning" | "info" | "success" | "error" | "dark"
> = {
  Draft: "neutral",
  "Not Recommended": "warning",
  Submitted: "info",
  Approved: "success",
  Denied: "error",
  Closed: "dark",
}

const EMPTY = "—"

function Help({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p
      id={id}
      className="slds-text-3 mt-1 text-[var(--slds-g-color-text-weak)]"
    >
      {children}
    </p>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      <h3 className="slds-text-4 font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** A read-only value under its label. */
function ReadValue({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="slds-form-label mb-1.5 text-[var(--slds-g-color-text-weak)]">
        {label}
      </p>
      <div className="slds-text-4 whitespace-pre-wrap break-words text-[var(--slds-g-color-text-default)]">
        {value || EMPTY}
      </div>
    </div>
  )
}

/** Order in which errors are focused (form order). */
const FIELD_ORDER = [
  "youthId",
  "previousStays",
  "recommended",
  "notRecommendedReason",
  "summary",
  "goals",
  "notifyStaffId",
] as const

const SUMMARY_HELP =
  "Include the reasons the youth/guardian is asking for readmission, feedback from previous staff, medical/psychiatric concerns, education/vocation and anything else relevant."

export interface ReadmissionRequestDialogProps {
  /** null = new request. */
  request: ReadmissionRequest | null
  /** Profile tab: the profile's youth (read-only Youth field). */
  fixedYouthId?: string
  /** Module tab, new request: Community Care Members to pick from. */
  youthOptions?: { value: string; label: string }[]
  /** "Viewing as" Clinical Director of Community Care. */
  canEdit: boolean
  /** "Viewing as" Director of Admissions (US 20446): approve / deny, and
   *  change a saved decision with a comment. */
  canDecide?: boolean
  onClose: () => void
}

const EMPTY_DECISION: DecisionInput = { decision: "", reason: "", comment: "" }

export function ReadmissionRequestDialog({
  request,
  fixedYouthId,
  youthOptions,
  canEdit,
  canDecide = false,
  onClose,
}: ReadmissionRequestDialogProps) {
  const base = useId()
  // ─── Decision (US 20446) ───
  const decidable =
    canDecide && !!request && DECIDABLE_STATUSES.includes(request.status)
  const changingDecision = !!request && hasDecision(request)
  const [initialDecision] = useState<DecisionInput>(() =>
    request && hasDecision(request)
      ? {
          decision: request.status as DecisionInput["decision"],
          reason: request.decisionReason ?? "",
          comment: "",
        }
      : EMPTY_DECISION,
  )
  const [decisionDraft, setDecisionDraft] =
    useState<DecisionInput>(initialDecision)
  const [decisionErrors, setDecisionErrors] = useState<DecisionFieldErrors>({})
  const [noProfile, setNoProfile] = useState(false)
  const [confirmDecision, setConfirmDecision] = useState(false)
  const decisionDirty =
    decidable &&
    JSON.stringify(decisionDraft) !== JSON.stringify(initialDecision)
  const decisionIds = {
    decision: `${base}-decision`,
    reason: `${base}-decision-reason`,
    comment: `${base}-decision-comment`,
  }
  const setDecisionField = <K extends keyof DecisionInput>(
    key: K,
    value: DecisionInput[K],
  ) => {
    setDecisionDraft((current) => ({ ...current, [key]: value }))
    setDecisionErrors((current) => ({
      ...current,
      [key]: undefined,
      _form: undefined,
    }))
    setNoProfile(false)
  }
  const editable =
    canEdit &&
    (request === null ||
      (request.status === "Draft" && request.createdBy === CURRENT_USER_NAME))
  const pickYouth = editable && !fixedYouthId && youthOptions !== undefined
  const [initial] = useState<ReadmissionInput>(() => {
    if (request) {
      const { previousStays, ...rest } = request
      return {
        ...emptyReadmissionInput(),
        ...pick(rest),
        previousStays: previousStays.map((s) => ({ ...s })),
      }
    }
    const youthId = fixedYouthId ?? ""
    return {
      ...emptyReadmissionInput(youthId),
      previousStays: youthId ? previousStaysForYouth(youthId) : [],
    }
  })
  const [draft, setDraft] = useState<ReadmissionInput>(initial)
  const [errors, setErrors] = useState<ReadmissionFieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const dirty =
    (editable && JSON.stringify(draft) !== JSON.stringify(initial)) ||
    decisionDirty
  const guard = useUnsavedChangesGuard(dirty, onClose, "readmission request")

  const ids = {
    youthId: `${base}-youth`,
    previousStays: `${base}-stays`,
    recommended: `${base}-recommended`,
    notRecommendedReason: `${base}-reason`,
    noConnection: `${base}-no-connection`,
    engagementComment: `${base}-engagement`,
    summary: `${base}-summary`,
    goals: `${base}-goals`,
    notifyStaffId: `${base}-notify`,
  }

  const set = <K extends keyof ReadmissionInput>(
    key: K,
    value: ReadmissionInput[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined, _form: undefined }))
  }

  // Previous stays belong to the youth: picking another youth reloads them.
  const changeYouth = (youthId: string) => {
    if (youthId === draft.youthId) return
    setDraft((current) => ({
      ...current,
      youthId,
      previousStays: previousStaysForYouth(youthId),
    }))
    setErrors((current) => ({
      ...current,
      youthId: undefined,
      previousStays: undefined,
      _form: undefined,
    }))
  }

  const setStay = (index: number, patch: Partial<PreviousStay>) =>
    set(
      "previousStays",
      draft.previousStays.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    )

  const focusFirstError = (fieldErrors: ReadmissionFieldErrors) => {
    const first = FIELD_ORDER.find((key) => fieldErrors[key])
    if (!first) return
    requestAnimationFrame(() => {
      const target =
        first === "recommended"
          ? document.getElementById(`${ids.recommended}-yes`)
          : first === "previousStays"
            ? (document.querySelector<HTMLElement>(
                `#${CSS.escape(ids.previousStays)} input, #${CSS.escape(ids.previousStays)}-add`,
              ) ?? document.getElementById(`${ids.previousStays}-add`))
            : document.getElementById(ids[first])
      target?.focus()
    })
  }

  const requestClose = () => {
    if (saving) return
    if (dirty) setConfirmDiscard(true)
    else onClose()
  }

  const saveDraft = () => {
    if (saving) return
    const fieldErrors = validateReadmission(draft, "draft")
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors)
      focusFirstError(fieldErrors)
      return
    }
    setSaving(true)
    const result = saveReadmissionDraft(draft, request?.id)
    setSaving(false)
    if (!result.ok) {
      setErrors(result.fieldErrors)
      if (result.fieldErrors._form) toast.error(result.fieldErrors._form)
      return
    }
    toast.success("Draft saved")
    onClose()
  }

  const startSubmit = () => {
    if (saving) return
    const fieldErrors = validateReadmission(draft, "submit")
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors)
      focusFirstError(fieldErrors)
      return
    }
    setConfirmSubmit(true)
  }

  const submit = () => {
    setSaving(true)
    const result = submitReadmissionRequest(draft, request?.id)
    setSaving(false)
    setConfirmSubmit(false)
    if (!result.ok) {
      setErrors(result.fieldErrors)
      toast.error(
        result.fieldErrors._form ?? "The request could not be submitted.",
      )
      return
    }
    const name = youthName(result.request.youthId)
    toast.success(
      result.request.status === "Submitted"
        ? `Readmission request submitted for ${name}. ${result.request.notifyStaffName} has a task to review it.`
        : `Readmission request for ${name} saved as Not Recommended.`,
    )
    onClose()
  }

  const startDecision = () => {
    if (saving) return
    const fieldErrors = validateDecision(decisionDraft, changingDecision)
    if (Object.keys(fieldErrors).length) {
      setDecisionErrors(fieldErrors)
      const first = (["decision", "reason", "comment"] as const).find(
        (key) => fieldErrors[key],
      )
      if (first)
        requestAnimationFrame(() =>
          document
            .getElementById(
              first === "decision"
                ? `${decisionIds.decision}-approved`
                : decisionIds[first],
            )
            ?.focus(),
        )
      return
    }
    setConfirmDecision(true)
  }

  const saveDecision = () => {
    if (!request) return
    setSaving(true)
    const result = decideReadmissionRequest(request.id, decisionDraft)
    setSaving(false)
    setConfirmDecision(false)
    if (!result.ok) {
      setDecisionErrors(result.fieldErrors)
      setNoProfile(!!result.noProfile)
      if (!result.noProfile)
        toast.error(
          result.fieldErrors._form ?? "The decision could not be saved.",
        )
      return
    }
    const name = youthName(result.request.youthId)
    toast.success(
      result.request.status === "Approved"
        ? `Readmission approved for ${name}.${result.attempt ? " The Admissions profile has reopened as Attempt 2." : ""}`
        : `Readmission denied for ${name}.`,
    )
    onClose()
  }

  const youthId = draft.youthId
  const memberId = Number(youthId)
  const relationships = youthId ? activeRelationshipsFor(memberId) : []
  const recentConnection = youthId ? recentFinalizedConnectionFor(memberId) : null
  const status = request?.status ?? "Draft"
  const showSystemFields = !!request && request.status !== "Draft"
  const staffOptions = STAFF_DIRECTORY.map((s) => ({
    value: s.id,
    label: s.name,
  }))
  const recommendedNo = draft.recommended === "No"

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          size="xl"
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{READMISSION_FORM_TITLE}</DialogTitle>
            <DialogDescription>
              {editable ? (
                "Fields marked * are required."
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2">
                  {youthName(youthId) || EMPTY}
                  <Badge variant={READMISSION_STATUS_VARIANT[status]} bordered>
                    {status}
                  </Badge>
                  {!decidable && (
                    <Badge variant="neutral" bordered>
                      Read only
                    </Badge>
                  )}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form
              id={`${base}-form`}
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                startSubmit()
              }}
              className="space-y-6"
            >
              {errors._form && (
                <Alert variant="error">
                  <AlertDescription>{errors._form}</AlertDescription>
                </Alert>
              )}

              {/* a) Youth */}
              <Section title="Youth">
                {pickYouth ? (
                  <div>
                    <FieldLabel htmlFor={ids.youthId} required>
                      Youth
                    </FieldLabel>
                    <SearchableSelect
                      id={ids.youthId}
                      value={draft.youthId}
                      disabled={saving}
                      placeholder="Select a Community Care Member…"
                      searchPlaceholder="Search members…"
                      emptyMessage="No Community Care Members found."
                      options={youthOptions ?? []}
                      aria-invalid={!!errors.youthId}
                      aria-describedby={`${ids.youthId}-err`}
                      onValueChange={changeYouth}
                    />
                    <FieldError id={`${ids.youthId}-err`} role="alert">
                      {errors.youthId}
                    </FieldError>
                  </div>
                ) : (
                  <ReadValue label="Youth" value={youthName(youthId)} />
                )}
              </Section>

              {/* b) Previous stays */}
              <Section title="Previous Stays at Mercy Home">
                <div id={ids.previousStays}>
                  {editable && (
                    <FieldLabel required>Previous Stays</FieldLabel>
                  )}
                  {draft.previousStays.length === 0 ? (
                    <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                      {youthId
                        ? "No previous stays found in Program Enrollments."
                        : "Select a youth to load their previous stays."}
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow hoverable={false}>
                          <TableHead variant="slds">Previous Program</TableHead>
                          <TableHead variant="slds">Move-In Date</TableHead>
                          <TableHead variant="slds">Transition Date</TableHead>
                          {editable && (
                            <TableHead variant="slds" className="w-12">
                              <span className="sr-only">Actions</span>
                            </TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {draft.previousStays.map((stay, index) => (
                          <TableRow key={index} hoverable={false}>
                            {editable ? (
                              <>
                                <TableCell>
                                  <Input
                                    aria-label={`Previous program, row ${index + 1}`}
                                    value={stay.program}
                                    disabled={saving}
                                    onChange={(e) =>
                                      setStay(index, { program: e.target.value })
                                    }
                                  />
                                </TableCell>
                                <TableCell>
                                  <DateInput
                                    id={`${ids.previousStays}-in-${index}`}
                                    value={stay.moveInDate}
                                    disabled={saving}
                                    onChange={(v) =>
                                      setStay(index, { moveInDate: v })
                                    }
                                  />
                                </TableCell>
                                <TableCell>
                                  <DateInput
                                    id={`${ids.previousStays}-out-${index}`}
                                    value={stay.transitionDate}
                                    disabled={saving}
                                    onChange={(v) =>
                                      setStay(index, { transitionDate: v })
                                    }
                                  />
                                </TableCell>
                                <TableCell>
                                  <Button
                                    type="button"
                                    variant="ghost-destructive"
                                    size="icon-xs"
                                    aria-label={`Remove previous stay, row ${index + 1}`}
                                    disabled={saving}
                                    onClick={() =>
                                      set(
                                        "previousStays",
                                        draft.previousStays.filter(
                                          (_, i) => i !== index,
                                        ),
                                      )
                                    }
                                  >
                                    <Trash2 aria-hidden />
                                  </Button>
                                </TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell>{stay.program || EMPTY}</TableCell>
                                <TableCell tone="muted">
                                  {stay.moveInDate || EMPTY}
                                </TableCell>
                                <TableCell tone="muted">
                                  {stay.transitionDate || EMPTY}
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                  {editable && (
                    <Button
                      id={`${ids.previousStays}-add`}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      disabled={saving}
                      onClick={() =>
                        set("previousStays", [
                          ...draft.previousStays,
                          { program: "", moveInDate: "", transitionDate: "" },
                        ])
                      }
                    >
                      <Plus aria-hidden />
                      Add Stay
                    </Button>
                  )}
                  <FieldError id={`${ids.previousStays}-err`} role="alert">
                    {errors.previousStays}
                  </FieldError>
                </div>
              </Section>

              {/* c) Connection Level in Community Care */}
              <Section title="Connection Level in Community Care">
                <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                  <ReadValue
                    label="Active Relationships"
                    value={
                      relationships.length > 0 ? (
                        <ul className="space-y-1">
                          {relationships.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      ) : youthId ? (
                        "None"
                      ) : (
                        ""
                      )
                    }
                  />
                  <ReadValue
                    label="Recent Connections or Events (last 180 days)"
                    value={
                      recentConnection
                        ? `Finalized Connection attended ${formatMdy(recentConnection)}`
                        : youthId
                          ? "None"
                          : ""
                    }
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={ids.noConnection}
                    checked={draft.noConnectionReachedOut}
                    disabled={!editable || saving}
                    onCheckedChange={(v) =>
                      set("noConnectionReachedOut", v === true)
                    }
                  />
                  <Label
                    htmlFor={ids.noConnection}
                    className="slds-text-4 font-normal cursor-pointer text-[var(--slds-g-color-text-default)]"
                  >
                    None: reached out for readmission
                  </Label>
                </div>
                {editable ? (
                  <div>
                    <FieldLabel htmlFor={ids.engagementComment}>
                      Please explain, including length of time engaged
                    </FieldLabel>
                    <Textarea
                      id={ids.engagementComment}
                      value={draft.engagementComment}
                      disabled={saving}
                      onChange={(e) => set("engagementComment", e.target.value)}
                    />
                  </div>
                ) : (
                  <ReadValue
                    label="Please explain, including length of time engaged"
                    value={draft.engagementComment}
                  />
                )}
              </Section>

              {/* d) Recommended */}
              <Section title="Recommendation">
                <div>
                  <FieldLabel id={`${ids.recommended}-label`} required={editable}>
                    Recommended for Re-Admittance?
                  </FieldLabel>
                  <RadioGroup
                    className="flex gap-6"
                    value={draft.recommended}
                    disabled={!editable || saving}
                    aria-labelledby={`${ids.recommended}-label`}
                    aria-invalid={!!errors.recommended}
                    aria-describedby={`${ids.recommended}-err`}
                    onValueChange={(v) =>
                      set("recommended", v as ReadmissionInput["recommended"])
                    }
                  >
                    {(["Yes", "No"] as const).map((option) => (
                      <div key={option} className="flex items-center gap-2">
                        <RadioGroupItem
                          value={option}
                          id={`${ids.recommended}-${option.toLowerCase()}`}
                        />
                        <Label
                          htmlFor={`${ids.recommended}-${option.toLowerCase()}`}
                          className="slds-text-4 font-normal cursor-pointer text-[var(--slds-g-color-text-default)]"
                        >
                          {option}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  <FieldError id={`${ids.recommended}-err`} role="alert">
                    {errors.recommended}
                  </FieldError>
                </div>
                {recommendedNo &&
                  (editable ? (
                    <div>
                      <FieldLabel htmlFor={ids.notRecommendedReason} required>
                        If no, please explain
                      </FieldLabel>
                      <Textarea
                        id={ids.notRecommendedReason}
                        value={draft.notRecommendedReason}
                        disabled={saving}
                        aria-invalid={!!errors.notRecommendedReason}
                        aria-describedby={`${ids.notRecommendedReason}-err`}
                        onChange={(e) =>
                          set("notRecommendedReason", e.target.value)
                        }
                      />
                      <FieldError
                        id={`${ids.notRecommendedReason}-err`}
                        role="alert"
                      >
                        {errors.notRecommendedReason}
                      </FieldError>
                    </div>
                  ) : (
                    <ReadValue
                      label="If no, please explain"
                      value={draft.notRecommendedReason}
                    />
                  ))}
              </Section>

              {/* e) + f) Summary and goals */}
              <Section title="Request Details">
                {editable ? (
                  <>
                    <div>
                      <FieldLabel htmlFor={ids.summary} required>
                        Summary of Re-Admittance Request
                      </FieldLabel>
                      <Textarea
                        id={ids.summary}
                        value={draft.summary}
                        disabled={saving}
                        aria-invalid={!!errors.summary}
                        aria-describedby={`${ids.summary}-help ${ids.summary}-err`}
                        onChange={(e) => set("summary", e.target.value)}
                      />
                      <Help id={`${ids.summary}-help`}>{SUMMARY_HELP}</Help>
                      <FieldError id={`${ids.summary}-err`} role="alert">
                        {errors.summary}
                      </FieldError>
                    </div>
                    <div>
                      <FieldLabel htmlFor={ids.goals} required>
                        Youth/guardian goals for treatment
                      </FieldLabel>
                      <Textarea
                        id={ids.goals}
                        value={draft.goals}
                        disabled={saving}
                        aria-invalid={!!errors.goals}
                        aria-describedby={`${ids.goals}-err`}
                        onChange={(e) => set("goals", e.target.value)}
                      />
                      <FieldError id={`${ids.goals}-err`} role="alert">
                        {errors.goals}
                      </FieldError>
                    </div>
                  </>
                ) : (
                  <>
                    <ReadValue
                      label="Summary of Re-Admittance Request"
                      value={draft.summary}
                    />
                    <ReadValue
                      label="Youth/guardian goals for treatment"
                      value={draft.goals}
                    />
                  </>
                )}
              </Section>

              {/* g) Notification — hidden when not recommended */}
              {!recommendedNo && (
                <Section title="Notification">
                  {editable ? (
                    <div className="sm:w-1/2">
                      <FieldLabel
                        htmlFor={ids.notifyStaffId}
                        required={draft.recommended === "Yes"}
                      >
                        Who should receive this notification
                      </FieldLabel>
                      <SearchableSelect
                        id={ids.notifyStaffId}
                        value={draft.notifyStaffId}
                        disabled={saving}
                        placeholder="Select a staff member…"
                        searchPlaceholder="Search staff…"
                        emptyMessage="No staff found."
                        options={staffOptions}
                        aria-invalid={!!errors.notifyStaffId}
                        aria-describedby={`${ids.notifyStaffId}-help ${ids.notifyStaffId}-err`}
                        onValueChange={(value) => {
                          setDraft((current) => ({
                            ...current,
                            notifyStaffId: value,
                            notifyStaffName:
                              STAFF_DIRECTORY.find((s) => s.id === value)
                                ?.name ?? "",
                          }))
                          setErrors((current) => ({
                            ...current,
                            notifyStaffId: undefined,
                            _form: undefined,
                          }))
                        }}
                      />
                      <Help id={`${ids.notifyStaffId}-help`}>
                        Select the Director of Admissions.
                      </Help>
                      <FieldError id={`${ids.notifyStaffId}-err`} role="alert">
                        {errors.notifyStaffId}
                      </FieldError>
                    </div>
                  ) : (
                    <ReadValue
                      label="Who should receive this notification"
                      value={draft.notifyStaffName}
                    />
                  )}
                </Section>
              )}

              {/* h) System fields + decision (decision set by US 20446) */}
              {showSystemFields && request && (
                <Section title="Status">
                  <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
                    <ReadValue label="Submitted By" value={request.submittedBy} />
                    <ReadValue label="Submitted On" value={request.submittedOn} />
                    <ReadValue
                      label="Status"
                      value={
                        <Badge
                          variant={READMISSION_STATUS_VARIANT[request.status]}
                          bordered
                        >
                          {request.status}
                        </Badge>
                      }
                    />
                    <ReadValue label="Decided By" value={request.decidedBy} />
                    <ReadValue label="Decided On" value={request.decidedOn} />
                    <ReadValue
                      label="Decision Reason"
                      value={request.decisionReason}
                    />
                  </div>
                </Section>
              )}

              {/* i) Decision — Director of Admissions (US 20446) */}
              {decidable && (
                <Section
                  title={changingDecision ? "Change Decision" : "Decision"}
                >
                  {noProfile && decisionErrors._form && (
                    <Alert variant="error">
                      <AlertDescription>{decisionErrors._form}</AlertDescription>
                    </Alert>
                  )}
                  <div>
                    <FieldLabel id={`${decisionIds.decision}-label`} required>
                      Decision
                    </FieldLabel>
                    <RadioGroup
                      className="flex gap-6"
                      value={decisionDraft.decision}
                      disabled={saving}
                      aria-labelledby={`${decisionIds.decision}-label`}
                      aria-invalid={!!decisionErrors.decision}
                      aria-describedby={`${decisionIds.decision}-err`}
                      onValueChange={(v) =>
                        setDecisionField(
                          "decision",
                          v as DecisionInput["decision"],
                        )
                      }
                    >
                      {(["Approved", "Denied"] as const).map((option) => (
                        <div key={option} className="flex items-center gap-2">
                          <RadioGroupItem
                            value={option}
                            id={`${decisionIds.decision}-${option.toLowerCase()}`}
                          />
                          <Label
                            htmlFor={`${decisionIds.decision}-${option.toLowerCase()}`}
                            className="slds-text-4 font-normal cursor-pointer text-[var(--slds-g-color-text-default)]"
                          >
                            {option}
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                    <FieldError id={`${decisionIds.decision}-err`} role="alert">
                      {decisionErrors.decision}
                    </FieldError>
                  </div>
                  <div>
                    <FieldLabel
                      htmlFor={decisionIds.reason}
                      required={decisionDraft.decision === "Denied"}
                    >
                      Reason
                    </FieldLabel>
                    <Textarea
                      id={decisionIds.reason}
                      value={decisionDraft.reason}
                      disabled={saving}
                      aria-invalid={!!decisionErrors.reason}
                      aria-describedby={`${decisionIds.reason}-err`}
                      onChange={(e) => setDecisionField("reason", e.target.value)}
                    />
                    <FieldError id={`${decisionIds.reason}-err`} role="alert">
                      {decisionErrors.reason}
                    </FieldError>
                  </div>
                  {changingDecision && (
                    <div>
                      <FieldLabel htmlFor={decisionIds.comment} required>
                        Comment on change
                      </FieldLabel>
                      <Textarea
                        id={decisionIds.comment}
                        value={decisionDraft.comment}
                        disabled={saving}
                        aria-invalid={!!decisionErrors.comment}
                        aria-describedby={`${decisionIds.comment}-err`}
                        onChange={(e) =>
                          setDecisionField("comment", e.target.value)
                        }
                      />
                      <FieldError id={`${decisionIds.comment}-err`} role="alert">
                        {decisionErrors.comment}
                      </FieldError>
                    </div>
                  )}
                </Section>
              )}

              {/* j) Decision history (read-only) */}
              {request && (request.decisionHistory?.length ?? 0) > 0 && (
                <Section title="Decision History">
                  <Table>
                    <TableHeader>
                      <TableRow hoverable={false}>
                        <TableHead variant="slds">Decision</TableHead>
                        <TableHead variant="slds">Reason</TableHead>
                        <TableHead variant="slds">Comment on Change</TableHead>
                        <TableHead variant="slds">Decided By</TableHead>
                        <TableHead variant="slds">Decided On</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...(request.decisionHistory ?? [])]
                        .reverse()
                        .map((entry, index) => (
                          <TableRow key={`${entry.at}-${index}`} hoverable={false}>
                            <TableCell>
                              <Badge
                                variant={READMISSION_STATUS_VARIANT[entry.decision]}
                                bordered
                              >
                                {entry.decision}
                              </Badge>
                            </TableCell>
                            <TableCell className="whitespace-pre-wrap break-words">
                              {entry.reason || EMPTY}
                            </TableCell>
                            <TableCell className="whitespace-pre-wrap break-words">
                              {entry.comment || EMPTY}
                            </TableCell>
                            <TableCell tone="muted">{entry.by}</TableCell>
                            <TableCell tone="muted">
                              {stamp(new Date(entry.at))}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </Section>
              )}
            </form>
          </DialogBody>
          <DialogFooter>
            {editable ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={requestClose}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={saveDraft}
                >
                  Save Draft
                </Button>
                <Button type="submit" form={`${base}-form`} disabled={saving}>
                  {saving ? "Saving…" : "Submit"}
                </Button>
              </>
            ) : decidable ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={requestClose}
                >
                  Cancel
                </Button>
                <Button type="button" disabled={saving} onClick={startDecision}>
                  {saving ? "Saving…" : "Save Decision"}
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" onClick={onClose}>
                Close
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmSubmit} onOpenChange={setConfirmSubmit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit this request?</AlertDialogTitle>
            <AlertDialogDescription>
              {draft.recommended === "Yes"
                ? `The request becomes read-only, ${youthName(draft.youthId) || "the youth"} gets the Readmission Requested role and ${draft.notifyStaffName} gets a task to review it.`
                : "The request is saved as Not Recommended and becomes read-only. No one is notified."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(event) => {
                event.preventDefault()
                submit()
              }}
            >
              Submit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDecision} onOpenChange={setConfirmDecision}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {decisionDraft.decision === "Approved"
                ? "Approve this readmission?"
                : "Deny this readmission?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {decisionDraft.decision === "Approved"
                ? `${youthName(youthId) || "The youth"}'s existing Admissions profile reopens as Attempt 2 with the Readmit flag, and ${request?.submittedBy ?? "the Clinical Director"} gets a task.`
                : `The request is denied, the Readmission Requested role ends and ${request?.submittedBy ?? "the Clinical Director"} gets a task.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(event) => {
                event.preventDefault()
                saveDecision()
              }}
            >
              Save Decision
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes have not been saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDiscard(false)
                onClose()
              }}
            >
              Discard Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {guard}
    </>
  )
}

/** The form fields of a saved request. */
function pick(r: Omit<ReadmissionRequest, "previousStays">): Omit<
  ReadmissionInput,
  "previousStays"
> {
  return {
    youthId: r.youthId,
    recommended: r.recommended,
    notRecommendedReason: r.notRecommendedReason,
    noConnectionReachedOut: r.noConnectionReachedOut,
    engagementComment: r.engagementComment,
    summary: r.summary,
    goals: r.goals,
    notifyStaffId: r.notifyStaffId,
    notifyStaffName: r.notifyStaffName,
  }
}

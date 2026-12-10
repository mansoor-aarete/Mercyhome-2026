// Former Resident Re-Admittance Request (YC-FORM-100.50), US 20445.
// Same large form dialog as ROIFormDialog (ROITrackingSection.tsx): header,
// "Fields marked * are required.", FieldLabel / FieldError, unsaved-changes
// guard + Discard confirmation, footer buttons. Sections use the dialog
// section heading of WaitlistCandidateDialog. The same dialog shows a
// submitted request (or someone else's / a read-only viewer's) read-only.
//
// BA feedback 12/07: Connection Level in Community Care follows the paper
// form (three checkboxes, "None" exclusive) with snapshots of the youth's
// active relationships and recent connections — the same rows as the
// profile's Relationships / Connections tabs (shared selectors in
// OrganizationConstituentDetailPage), added to with the profile's own
// Create Relationship / Connection dialogs. Rows added here are saved on the
// request only. Notification is a multi-select.

import { useId, useRef, useState } from "react"
import { Plus, Trash2 } from "@/app/lib/lucide-icons"
import { toast } from "sonner@2.0.3"
import {
  DECIDABLE_STATUSES,
  emptyReadmissionInput,
  hasDecision,
  saveReadmissionDraft,
  validateDecision,
  validateReadmission,
  type ConnectionLevel,
  type ConnectionSnapshot,
  type DecisionFieldErrors,
  type DecisionInput,
  type PreviousStay,
  type ReadmissionFieldErrors,
  type ReadmissionInput,
  type ReadmissionRequest,
  type ReadmissionStatus,
  type RelationshipSnapshot,
} from "../../data/readmissionRequestStore"
import { getFriendsFirstSessions } from "../../data/friendsFirstSessionStore"
import { CONSTITUENTS, hasRole } from "../../data/mockConstituents"
import { CURRENT_USER_NAME } from "../../data/mockProgramsData"
import { STAFF_DIRECTORY } from "../../lib/admissionShadowReportTask"
import {
  decideReadmissionRequest,
  previousStaysForYouth,
  stamp,
  submitReadmissionRequest,
  youthName,
} from "../../lib/readmissions"
import {
  connectionSubject,
  isActiveRelationship,
  isRecentConnection,
  orgConnectionRowsFor,
  orgRelationshipRowsFor,
  RelationshipFormDialog,
  type OrgConnRecord,
} from "../pages/OrganizationConstituentDetailPage"
import { ConnectionFormDialog } from "./ConnectionFormDialog"
import { MultiSelect } from "../ui/multi-select"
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
import { useIsMobile } from "../ui/use-mobile"
import { MobileCardList, MobileRecordCard } from "../pages/CommunityCareMobileList"

export const READMISSION_FORM_TITLE =
  "Former Resident Re-Admittance Request (YC-FORM-100.50)"

/** Existing Badge variants only. */
export const READMISSION_STATUS_VARIANT: Record<
  ReadmissionStatus,
  "neutral" | "warning" | "info" | "success" | "error" | "dark"
> = {
  Draft: "neutral",
  Recommended: "info",
  "Not Recommended": "warning",
  Approved: "success",
  Denied: "error",
  Closed: "dark",
}

// Data Table cell spec from the Mercy Home design system (as Transitioning),
// shared with the Readmissions grid.
export const dsCell = "px-4 py-2.5 text-[13px]"
export const dsMeta: React.CSSProperties = {
  color: "var(--slds-g-color-text-weak)",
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
  action,
  children,
}: {
  title: string
  /** Optional control on the title row, at the right (e.g. "+ Add Stay"). */
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      {action ? (
        <div className="flex items-center justify-between gap-2 max-md:flex-wrap">
          <h3 className="slds-text-4 font-semibold">{title}</h3>
          {action}
        </div>
      ) : (
        <h3 className="slds-text-4 font-semibold">{title}</h3>
      )}
      {children}
    </section>
  )
}

/** A sub-heading inside a section, with an optional control at the right. */
function SubHeading({
  title,
  action,
}: {
  title: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2 max-md:flex-wrap">
      <h4 className="slds-text-3 font-semibold">{title}</h4>
      {action}
    </div>
  )
}

/** Bordered card around a table, as the Readmissions grid. */
function TableCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden border border-[var(--slds-g-color-border-base-1)] rounded-[var(--slds-c-card-radius-border)]">
      {children}
    </div>
  )
}

/** One full-width row with the weak-text empty message. */
function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <TableRow hoverable={false}>
      <TableCell colSpan={colSpan} className={dsCell} style={dsMeta}>
        {children}
      </TableCell>
    </TableRow>
  )
}

// ─── Connection Level (paper form YC-FORM-100.50) ───────────────────────────

const CONNECTION_LEVEL_LABEL: Record<ConnectionLevel, string> = {
  staff:
    "Working with a Care Manager, Therapist, Vocation Coach, or other CC staff",
  events: "Attending Drop-ins or Events",
  none: "None – reached out for readmission",
}
const CONNECTION_HELP =
  "Select all that apply. These are the youth's relationships and connections with Community Care."
const ENGAGEMENT_LABEL =
  "Please explain, including length of time engaged with Community Care"

const relationshipSnapshot = (r: {
  relatedConstituent: string
  relationship: string
  startDate: string
}): RelationshipSnapshot => ({
  name: r.relatedConstituent,
  relationship: r.relationship,
  startDate: r.startDate,
})

const connectionSnapshot = (c: OrgConnRecord): ConnectionSnapshot => ({
  type: c.type ?? "",
  subject: connectionSubject(c),
  date: c.startDate ?? "",
  status: c.status ?? "",
})

/**
 * Connection Level prefill for a youth: the active rows of their
 * Relationships tab, the last-180-day rows of their Connections tab, and
 * the matching checkboxes ("None" when there are neither).
 */
function connectionPrefill(
  youthId: string,
): Pick<ReadmissionInput, "connectionLevels" | "relationships" | "connections"> {
  const c = CONSTITUENTS.find((x) => String(x.id) === youthId)
  if (!c) return { connectionLevels: [], relationships: [], connections: [] }
  const relationships = orgRelationshipRowsFor(c)
    .filter((r) => isActiveRelationship(r))
    .map(relationshipSnapshot)
  const connections = orgConnectionRowsFor(c, getFriendsFirstSessions())
    .filter((x) => isRecentConnection(x))
    .map(connectionSnapshot)
  const connectionLevels: ConnectionLevel[] = [
    ...(relationships.length > 0 ? (["staff"] as const) : []),
    ...(connections.length > 0 ? (["events"] as const) : []),
  ]
  return {
    connectionLevels: connectionLevels.length > 0 ? connectionLevels : ["none"],
    relationships,
    connections,
  }
}

/** One connection level: the Checkbox + Label pattern of this form. */
function LevelCheckbox({
  id,
  label,
  checked,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled: boolean
  invalid: boolean
  describedBy: string
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onCheckedChange={(v) => onChange(v === true)}
      />
      <Label
        htmlFor={id}
        className="slds-text-4 font-normal cursor-pointer text-[var(--slds-g-color-text-default)]"
      >
        {label}
      </Label>
    </div>
  )
}

/** Checking "None" unchecks the others; checking another unchecks "None". */
function toggleLevel(
  levels: readonly ConnectionLevel[],
  level: ConnectionLevel,
  checked: boolean,
): ConnectionLevel[] {
  if (!checked) return levels.filter((l) => l !== level)
  if (level === "none") return ["none"]
  return [...levels.filter((l) => l !== "none" && l !== level), level]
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
  "connectionLevels",
  "recommended",
  "notRecommendedReason",
  "summary",
  "goals",
  "notifyStaffIds",
] as const

/** "A", "A and B", "A, B and C". */
const namesList = (names: readonly string[]) =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`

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
  // Phones (< md): the form's tables as Card rows. Desktop is unchanged.
  const isMobile = useIsMobile()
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
      ...(youthId ? connectionPrefill(youthId) : {}),
    }
  })
  const [draft, setDraft] = useState<ReadmissionInput>(initial)
  const [errors, setErrors] = useState<ReadmissionFieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  // The profile's own Create Relationship / Connection dialogs.
  const [relationshipOpen, setRelationshipOpen] = useState(false)
  const [connectionOpen, setConnectionOpen] = useState(false)
  const participantIdRef = useRef(100)
  const dirty =
    (editable && JSON.stringify(draft) !== JSON.stringify(initial)) ||
    decisionDirty
  const guard = useUnsavedChangesGuard(dirty, onClose, "readmission request")

  const ids = {
    youthId: `${base}-youth`,
    previousStays: `${base}-stays`,
    connectionLevels: `${base}-connection`,
    recommended: `${base}-recommended`,
    notRecommendedReason: `${base}-reason`,
    engagementComment: `${base}-engagement`,
    summary: `${base}-summary`,
    goals: `${base}-goals`,
    notifyStaffIds: `${base}-notify`,
  }

  const set = <K extends keyof ReadmissionInput>(
    key: K,
    value: ReadmissionInput[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined, _form: undefined }))
  }

  // Previous stays and the connection level belong to the youth: picking
  // another youth reloads them.
  const changeYouth = (youthId: string) => {
    if (youthId === draft.youthId) return
    setDraft((current) => ({
      ...current,
      youthId,
      previousStays: previousStaysForYouth(youthId),
      ...connectionPrefill(youthId),
    }))
    setErrors((current) => ({
      ...current,
      youthId: undefined,
      previousStays: undefined,
      connectionLevels: undefined,
      _form: undefined,
    }))
  }

  const setLevel = (level: ConnectionLevel, checked: boolean) =>
    set("connectionLevels", toggleLevel(draft.connectionLevels, level, checked))

  // A relationship / connection created here joins the request's snapshot
  // and ticks its checkbox (unticking "None").
  const addRelationship = (r: RelationshipSnapshot) => {
    setDraft((current) => ({
      ...current,
      relationships: [...current.relationships, r],
      connectionLevels: toggleLevel(current.connectionLevels, "staff", true),
    }))
    setErrors((current) => ({
      ...current,
      connectionLevels: undefined,
      _form: undefined,
    }))
  }
  const addConnections = (added: ConnectionSnapshot[]) => {
    if (added.length === 0) return
    setDraft((current) => ({
      ...current,
      connections: [...current.connections, ...added],
      connectionLevels: toggleLevel(current.connectionLevels, "events", true),
    }))
    setErrors((current) => ({
      ...current,
      connectionLevels: undefined,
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
          : first === "connectionLevels"
            ? document.getElementById(`${ids.connectionLevels}-staff`)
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
    const notified = result.request.notifyStaffNames
    toast.success(
      result.request.status === "Recommended"
        ? `Readmission request for ${name} saved as Recommended. ${namesList(notified)} ${notified.length > 1 ? "each have" : "has"} a task to review it.`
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
  const youth = youthId
    ? CONSTITUENTS.find((c) => String(c.id) === youthId)
    : undefined
  const status = request?.status ?? "Draft"
  const showSystemFields = !!request && request.status !== "Draft"
  const staffIds = STAFF_DIRECTORY.map((s) => s.id)
  const staffName = (id: string) =>
    STAFF_DIRECTORY.find((s) => s.id === id)?.name ?? id
  const recommendedNo = draft.recommended === "No"
  const levels = draft.connectionLevels
  const canAddRows = editable && !!youth && !saving
  const levelErrorIds = `${ids.connectionLevels}-help ${ids.connectionLevels}-err`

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
              <Section
                title="Previous Stays at Mercy Home"
                action={
                  editable && (
                    <Button
                      id={`${ids.previousStays}-add`}
                      type="button"
                      variant="outline"
                      size="sm"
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
                  )
                }
              >
                <div id={ids.previousStays}>
                  {editable && (
                    <FieldLabel required>Previous Stays</FieldLabel>
                  )}
                  <TableCard>
                    {isMobile ? (
                      draft.previousStays.length === 0 ? (
                        <p className={dsCell} style={dsMeta}>
                          {youthId
                            ? "No previous stays found in Program Enrollments."
                            : "Select a youth to load their previous stays."}
                        </p>
                      ) : (
                        <MobileCardList label="Previous Stays">
                          {draft.previousStays.map((stay, index) =>
                            editable ? (
                              <MobileRecordCard
                                key={index}
                                title={`Previous stay, row ${index + 1}`}
                                fields={[
                                  [
                                    "Previous Program",
                                    <Input
                                      aria-label={`Previous program, row ${index + 1}`}
                                      value={stay.program}
                                      disabled={saving}
                                      onChange={(e) =>
                                        setStay(index, { program: e.target.value })
                                      }
                                    />,
                                  ],
                                  [
                                    "Move-In Date",
                                    <DateInput
                                      id={`${ids.previousStays}-in-${index}`}
                                      value={stay.moveInDate}
                                      disabled={saving}
                                      onChange={(v) =>
                                        setStay(index, { moveInDate: v })
                                      }
                                    />,
                                  ],
                                  [
                                    "Transition Date",
                                    <DateInput
                                      id={`${ids.previousStays}-out-${index}`}
                                      value={stay.transitionDate}
                                      disabled={saving}
                                      onChange={(v) =>
                                        setStay(index, { transitionDate: v })
                                      }
                                    />,
                                  ],
                                ]}
                                menuLabel={`previous stay, row ${index + 1}`}
                                menu={
                                  saving
                                    ? []
                                    : [
                                        {
                                          label: "Remove",
                                          icon: <Trash2 aria-hidden />,
                                          destructive: true,
                                          onSelect: () =>
                                            set(
                                              "previousStays",
                                              draft.previousStays.filter(
                                                (_, i) => i !== index,
                                              ),
                                            ),
                                        },
                                      ]
                                }
                              />
                            ) : (
                              <MobileRecordCard
                                key={index}
                                title={stay.program || EMPTY}
                                fields={[
                                  ["Move-In Date", stay.moveInDate || EMPTY],
                                  ["Transition Date", stay.transitionDate || EMPTY],
                                ]}
                              />
                            ),
                          )}
                        </MobileCardList>
                      )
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
                        {draft.previousStays.length === 0 && (
                          <EmptyRow colSpan={editable ? 4 : 3}>
                            {youthId
                              ? "No previous stays found in Program Enrollments."
                              : "Select a youth to load their previous stays."}
                          </EmptyRow>
                        )}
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
                  </TableCard>
                  <FieldError id={`${ids.previousStays}-err`} role="alert">
                    {errors.previousStays}
                  </FieldError>
                </div>
              </Section>

              {/* c) Connection Level in Community Care (YC-FORM-100.50) */}
              <Section title="Connection Level in Community Care">
                <div
                  role="group"
                  aria-label="Connection Level in Community Care"
                  aria-describedby={levelErrorIds}
                  className="space-y-3"
                >
                  <Help id={`${ids.connectionLevels}-help`}>
                    {CONNECTION_HELP}
                  </Help>

                  {/* 1. Working with CC staff → Active Relationships */}
                  <div className="space-y-2">
                    <LevelCheckbox
                      id={`${ids.connectionLevels}-staff`}
                      label={CONNECTION_LEVEL_LABEL.staff}
                      checked={levels.includes("staff")}
                      disabled={!editable || saving}
                      invalid={!!errors.connectionLevels}
                      describedBy={levelErrorIds}
                      onChange={(v) => setLevel("staff", v)}
                    />
                    {levels.includes("staff") && (
                      <div className="ml-6 space-y-2">
                        <SubHeading
                          title="Active Relationships"
                          action={
                            editable && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!canAddRows}
                                onClick={() => setRelationshipOpen(true)}
                              >
                                <Plus aria-hidden />
                                Add Relationship
                              </Button>
                            )
                          }
                        />
                        <TableCard>
                          {isMobile ? (
                            draft.relationships.length === 0 ? (
                              <p className={dsCell} style={dsMeta}>
                                No active relationships found in Relationships.
                              </p>
                            ) : (
                              <MobileCardList label="Active Relationships">
                                {draft.relationships.map((r, index) => (
                                  <MobileRecordCard
                                    key={index}
                                    title={r.name || EMPTY}
                                    fields={[
                                      ["Relationship", r.relationship || EMPTY],
                                      ["Start Date", r.startDate || EMPTY],
                                    ]}
                                  />
                                ))}
                              </MobileCardList>
                            )
                          ) : (
                          <Table>
                            <TableHeader>
                              <TableRow hoverable={false}>
                                <TableHead variant="slds">Name</TableHead>
                                <TableHead variant="slds">Relationship</TableHead>
                                <TableHead variant="slds">Start Date</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {draft.relationships.length === 0 ? (
                                <EmptyRow colSpan={3}>
                                  No active relationships found in Relationships.
                                </EmptyRow>
                              ) : (
                                draft.relationships.map((r, index) => (
                                  <TableRow key={index} hoverable={false}>
                                    <TableCell className={dsCell}>
                                      {r.name || EMPTY}
                                    </TableCell>
                                    <TableCell className={dsCell} style={dsMeta}>
                                      {r.relationship || EMPTY}
                                    </TableCell>
                                    <TableCell className={dsCell} style={dsMeta}>
                                      {r.startDate || EMPTY}
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                          )}
                        </TableCard>
                      </div>
                    )}
                  </div>

                  {/* 2. Attending drop-ins or events → Recent Connections */}
                  <div className="space-y-2">
                    <LevelCheckbox
                      id={`${ids.connectionLevels}-events`}
                      label={CONNECTION_LEVEL_LABEL.events}
                      checked={levels.includes("events")}
                      disabled={!editable || saving}
                      invalid={!!errors.connectionLevels}
                      describedBy={levelErrorIds}
                      onChange={(v) => setLevel("events", v)}
                    />
                    {levels.includes("events") && (
                      <div className="ml-6 space-y-2">
                        <SubHeading
                          title="Recent Connections or Events (last 180 days)"
                          action={
                            editable && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!canAddRows}
                                onClick={() => setConnectionOpen(true)}
                              >
                                <Plus aria-hidden />
                                Add Connection
                              </Button>
                            )
                          }
                        />
                        <TableCard>
                          {isMobile ? (
                            draft.connections.length === 0 ? (
                              <p className={dsCell} style={dsMeta}>
                                No connections in the last 180 days found in
                                Connections.
                              </p>
                            ) : (
                              <MobileCardList label="Recent Connections or Events">
                                {draft.connections.map((c, index) => (
                                  <MobileRecordCard
                                    key={index}
                                    title={c.type || EMPTY}
                                    fields={[
                                      ["Subject", c.subject || EMPTY],
                                      ["Date", c.date || EMPTY],
                                      ["Status", c.status || EMPTY],
                                    ]}
                                  />
                                ))}
                              </MobileCardList>
                            )
                          ) : (
                          <Table>
                            <TableHeader>
                              <TableRow hoverable={false}>
                                <TableHead variant="slds">Type</TableHead>
                                <TableHead variant="slds">Subject</TableHead>
                                <TableHead variant="slds">Date</TableHead>
                                <TableHead variant="slds">Status</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {draft.connections.length === 0 ? (
                                <EmptyRow colSpan={4}>
                                  No connections in the last 180 days found in
                                  Connections.
                                </EmptyRow>
                              ) : (
                                draft.connections.map((c, index) => (
                                  <TableRow key={index} hoverable={false}>
                                    <TableCell className={dsCell}>
                                      {c.type || EMPTY}
                                    </TableCell>
                                    <TableCell wrap className={dsCell} style={dsMeta}>
                                      {c.subject || EMPTY}
                                    </TableCell>
                                    <TableCell className={dsCell} style={dsMeta}>
                                      {c.date || EMPTY}
                                    </TableCell>
                                    <TableCell className={dsCell} style={dsMeta}>
                                      {c.status || EMPTY}
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                          )}
                        </TableCard>
                      </div>
                    )}
                  </div>

                  {/* 3. None — exclusive */}
                  <LevelCheckbox
                    id={`${ids.connectionLevels}-none`}
                    label={CONNECTION_LEVEL_LABEL.none}
                    checked={levels.includes("none")}
                    disabled={!editable || saving}
                    invalid={!!errors.connectionLevels}
                    describedBy={levelErrorIds}
                    onChange={(v) => setLevel("none", v)}
                  />
                  <FieldError id={`${ids.connectionLevels}-err`} role="alert">
                    {errors.connectionLevels}
                  </FieldError>
                </div>
                {editable ? (
                  <div>
                    <FieldLabel htmlFor={ids.engagementComment}>
                      {ENGAGEMENT_LABEL}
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
                    label={ENGAGEMENT_LABEL}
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
                        htmlFor={ids.notifyStaffIds}
                        required={draft.recommended === "Yes"}
                      >
                        Who should receive this notification
                      </FieldLabel>
                      <MultiSelect
                        id={ids.notifyStaffIds}
                        value={draft.notifyStaffIds}
                        disabled={saving}
                        placeholder="Select staff members…"
                        options={staffIds}
                        getOptionLabel={staffName}
                        aria-invalid={!!errors.notifyStaffIds}
                        aria-describedby={`${ids.notifyStaffIds}-help ${ids.notifyStaffIds}-err`}
                        onValueChange={(value) => {
                          setDraft((current) => ({
                            ...current,
                            notifyStaffIds: value,
                            notifyStaffNames: value.map(staffName),
                          }))
                          setErrors((current) => ({
                            ...current,
                            notifyStaffIds: undefined,
                            _form: undefined,
                          }))
                        }}
                      />
                      <Help id={`${ids.notifyStaffIds}-help`}>
                        Include the Director of Admissions.
                      </Help>
                      <FieldError id={`${ids.notifyStaffIds}-err`} role="alert">
                        {errors.notifyStaffIds}
                      </FieldError>
                    </div>
                  ) : (
                    <ReadValue
                      label="Who should receive this notification"
                      value={draft.notifyStaffNames.join(", ")}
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
                    <ReadValue label="Reviewed By" value={request.decidedBy} />
                    <ReadValue label="Reviewed On" value={request.decidedOn} />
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
                  {isMobile ? (
                    <MobileCardList label="Decision History">
                      {[...(request.decisionHistory ?? [])]
                        .reverse()
                        .map((entry, index) => (
                          <MobileRecordCard
                            key={`${entry.at}-${index}`}
                            title={
                              <Badge
                                variant={READMISSION_STATUS_VARIANT[entry.decision]}
                                bordered
                              >
                                {entry.decision}
                              </Badge>
                            }
                            fields={[
                              [
                                "Reason",
                                <span className="whitespace-pre-wrap">
                                  {entry.reason || EMPTY}
                                </span>,
                              ],
                              [
                                "Comment on Change",
                                <span className="whitespace-pre-wrap">
                                  {entry.comment || EMPTY}
                                </span>,
                              ],
                              ["Reviewed By", entry.by],
                              ["Reviewed On", stamp(new Date(entry.at))],
                            ]}
                          />
                        ))}
                    </MobileCardList>
                  ) : (
                  <Table>
                    <TableHeader>
                      <TableRow hoverable={false}>
                        <TableHead variant="slds">Decision</TableHead>
                        <TableHead variant="slds">Reason</TableHead>
                        <TableHead variant="slds">Comment on Change</TableHead>
                        <TableHead variant="slds">Reviewed By</TableHead>
                        <TableHead variant="slds">Reviewed On</TableHead>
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
                  )}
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
                ? `The request is saved as Recommended and becomes read-only, ${youthName(draft.youthId) || "the youth"} gets the Readmission Requested role and ${namesList(draft.notifyStaffNames)} ${draft.notifyStaffNames.length > 1 ? "each get" : "gets"} a task to review it.`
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

      {/* The profile's own dialogs (Relationships / Connections tabs). What
          is saved here goes on this request only. */}
      {editable && youth && (
        <>
          <RelationshipFormDialog
            mode={relationshipOpen ? "create" : "none"}
            record={null}
            onClose={() => setRelationshipOpen(false)}
            onSave={(form) => addRelationship(relationshipSnapshot(form))}
          />
          <ConnectionFormDialog
            isOpen={connectionOpen}
            onOpenChange={setConnectionOpen}
            editingConnection={null}
            setEditingConnection={() => {}}
            connections={[]}
            // Only new connections are created here: every record handed
            // back is a new one.
            setConnections={(next: unknown) =>
              addConnections(
                (Array.isArray(next) ? (next as OrgConnRecord[]) : []).map(
                  connectionSnapshot,
                ),
              )
            }
            getNextParticipantId={() => ++participantIdRef.current}
            communityCareMemberContext={
              youth.type === "Individual" &&
              hasRole(youth, "Community Care Member")
            }
            menteeForIntake={
              youth.ffMenteeId
                ? { id: String(youth.id), name: youth.name }
                : undefined
            }
          />
        </>
      )}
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
    connectionLevels: [...r.connectionLevels],
    relationships: r.relationships.map((x) => ({ ...x })),
    connections: r.connections.map((x) => ({ ...x })),
    engagementComment: r.engagementComment,
    summary: r.summary,
    goals: r.goals,
    notifyStaffIds: [...r.notifyStaffIds],
    notifyStaffNames: [...r.notifyStaffNames],
  }
}

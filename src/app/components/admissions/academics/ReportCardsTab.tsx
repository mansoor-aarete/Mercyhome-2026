// Report Cards tab (US 20580 Part D2, Flow A) for the selected school + term:
// the term's attendance, then one row per reporting period — Complete (date,
// absences, GPA; View + Edit) or Not entered (Enter). One dialog enters /
// edits a report card: date, absences, attendance %, the report card
// document (required upload) and each assigned course's final grade + credit
// earned; the GPA is worked out from the final grades. View shows it all
// read-only, with the document in the existing preview pattern.
//
// Past schools / read-only terms: View only (Not entered rows: no action).
// Phones are view-only in Academics (US 20513): View only, cards, and the
// dialogs are full screen. Saved in reportCardStore — the Courses tab's View
// grades reads the same report cards.

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "../../ui/alert"
import { Badge } from "../../ui/badge"
import { Button } from "../../ui/button"
import { DateInput } from "../../ui/date-input"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog"
import { FieldError, FieldLabel } from "../../ui/field"
import { FileUpload } from "../../ui/file-upload"
import { Input } from "../../ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table"
import { useIsMobile } from "../../ui/use-mobile"
import { MobileCardList, MobileRecordCard } from "../../pages/CommunityCareMobileList"
import { termCourseList, type SchoolTerm, type SystemSchool } from "../../../data/academicSchools"
import {
  DEFAULT_GRADE_CODES,
  formatGpa,
  gpaFromGrades,
  reportCardCourseRows,
  reportCardPeriodRows,
  termAttendancePercent,
  type ReportCardDocument,
  type ReportCardPeriodRow,
  type ReportCardRecord,
} from "../../../data/academicReportCards"
import {
  REPORT_CARDS_UNREADABLE,
  REPORT_CARD_SAVE_FAILED,
  saveReportCard,
  useReportCards,
  useReportCardsReadable,
} from "../../../data/reportCardStore"
import { ACCEPTED_MEDIA_TYPES } from "../../../data/youthDocumentTypes"
import { buildTablePdf } from "../../../lib/simplePdf"

const NONE = "—"
const ACCEPT = [".png", ".jpg", ".jpeg", ".pdf", ...ACCEPTED_MEDIA_TYPES].join(",")
// Uploads are kept in the browser (prototype), so one file is held to 2 MB.
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

type Course = { id: number; courseName: string }

const absencesText = (r: ReportCardRecord) => r.absences.trim() || NONE
const gpaText = (r: ReportCardRecord) => formatGpa(r.gpa) || NONE
const attendanceText = (r: ReportCardRecord) =>
  r.attendancePercent?.trim() ? `${r.attendancePercent.trim()}%` : NONE

function StatusBadge({ row }: { row: ReportCardPeriodRow }) {
  return row.record ? (
    <Badge variant="success">Complete</Badge>
  ) : (
    <Badge variant="warning">Not entered</Badge>
  )
}

export function ReportCardsTab({
  youthId,
  school,
  term,
  assigned,
  editable,
}: {
  youthId: string
  school: SystemSchool
  term: SchoolTerm
  /** The youth's courses for this school + term (final grades rows). */
  assigned: readonly Course[]
  /** false = past school / read-only: View only. */
  editable: boolean
}) {
  const isMobile = useIsMobile()
  const readable = useReportCardsReadable()
  const cards = useReportCards(youthId)
  const rows = reportCardPeriodRows(term, cards)
  // BA to confirm attendance source (entered vs. worked out from absences).
  const attendance = termAttendancePercent(rows)
  // Phones are view-only in Academics (US 20513).
  const canEdit = editable && readable && !isMobile

  const [formRow, setFormRow] = useState<ReportCardPeriodRow | null>(null)
  const [viewing, setViewing] = useState<ReportCardPeriodRow | null>(null)

  const action = (label: string, row: ReportCardPeriodRow, onClick: () => void) => (
    <Button
      key={label}
      variant="link"
      size="inline"
      className="max-md:min-h-11 max-md:self-start"
      aria-label={`${label} report card for ${row.label}`}
      onClick={onClick}
    >
      {label}
    </Button>
  )
  const actionsFor = (row: ReportCardPeriodRow) =>
    row.record
      ? [
          action("View", row, () => setViewing(row)),
          ...(canEdit ? [action("Edit", row, () => setFormRow(row))] : []),
        ]
      : canEdit
        ? [action("Enter", row, () => setFormRow(row))]
        : []

  const tableLabel = `Report cards · ${term.term}`

  return (
    <div className="space-y-4">
      {!readable && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            <p>{REPORT_CARDS_UNREADABLE}</p>
          </AlertDescription>
        </Alert>
      )}
      <p className="slds-text-4">
        Attendance: <strong>{attendance === null ? NONE : `${attendance}%`}</strong>
      </p>

      {isMobile ? (
        <MobileCardList label={tableLabel}>
          {rows.map((row) => {
            const actions = actionsFor(row)
            return (
              <MobileRecordCard
                key={row.periodId}
                title={row.label}
                fields={[
                  ["Date", row.record?.reportCardDate || NONE],
                  ["Absences", row.record ? absencesText(row.record) : NONE],
                  ["GPA", row.record ? gpaText(row.record) : NONE],
                  ["Status", <StatusBadge key="status" row={row} />],
                ]}
                actions={
                  actions.length > 0 ? <div className="flex flex-wrap gap-4">{actions}</div> : undefined
                }
              />
            )
          })}
        </MobileCardList>
      ) : (
        <div className="overflow-x-auto rounded-[8px] border">
          <Table aria-label={tableLabel}>
            <TableHeader>
              <TableRow>
                <TableHead>Reporting period</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Absences</TableHead>
                <TableHead>GPA</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.periodId}>
                  <TableCell className="whitespace-normal break-words">{row.label}</TableCell>
                  <TableCell>{row.record?.reportCardDate || NONE}</TableCell>
                  <TableCell>{row.record ? absencesText(row.record) : NONE}</TableCell>
                  <TableCell>{row.record ? gpaText(row.record) : NONE}</TableCell>
                  <TableCell>
                    <StatusBadge row={row} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-4">{actionsFor(row)}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
        GPA is worked out from the final grades.
      </p>

      {formRow && (
        <ReportCardFormDialog
          youthId={youthId}
          school={school}
          term={term}
          row={formRow}
          assigned={assigned}
          onClose={() => setFormRow(null)}
        />
      )}
      {viewing?.record && (
        <ReportCardViewDialog
          school={school}
          term={term}
          row={viewing}
          record={viewing.record}
          assigned={assigned}
          onEdit={
            canEdit
              ? () => {
                  const row = viewing
                  setViewing(null)
                  setFormRow(row)
                }
              : undefined
          }
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}

// ─── Enter / Edit ───────────────────────────────────────────────────────────

interface Draft {
  reportCardDate: string
  absences: string
  attendancePercent: string
  document: ReportCardDocument | null
  grades: Record<number, string>
  credits: Record<number, string>
}

type Errors = Partial<Record<"date" | "absences" | "attendance" | "document" | "save", string>> & {
  grades?: Record<number, string>
  credits?: Record<number, string>
}

function draftFrom(record: ReportCardRecord | undefined): Draft {
  const grades: Record<number, string> = {}
  const credits: Record<number, string> = {}
  for (const [id, g] of Object.entries(record?.finalGrades ?? {})) {
    grades[Number(id)] = g.grade
    credits[Number(id)] = g.creditEarned
  }
  return {
    reportCardDate: record?.reportCardDate ?? "",
    absences: record?.absences ?? "",
    attendancePercent: record?.attendancePercent ?? "",
    document: record?.document ?? null,
    grades,
    credits,
  }
}

const WHOLE = /^\d+$/
const MDY = /^(\d{2})\/(\d{2})\/(\d{4})$/
/** A real MM/DD/YYYY date (same check as DateInput's own). */
function isValidMdy(v: string): boolean {
  const m = MDY.exec(v)
  if (!m) return false
  const [mm, dd, yyyy] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (yyyy < 1900 || yyyy > 2100) return false
  const d = new Date(yyyy, mm - 1, dd)
  return d.getMonth() === mm - 1 && d.getDate() === dd
}
const NUMBER = /^\d+(\.\d+)?$/

function ReportCardFormDialog({
  youthId,
  school,
  term,
  row,
  assigned,
  onClose,
}: {
  youthId: string
  school: SystemSchool
  term: SchoolTerm
  row: ReportCardPeriodRow
  assigned: readonly Course[]
  onClose: () => void
}) {
  const editing = !!row.record
  const [draft, setDraft] = useState<Draft>(() => draftFrom(row.record))
  const [errors, setErrors] = useState<Errors>({})
  const ids = {
    period: "report-card-period",
    date: "report-card-date",
    absences: "report-card-absences",
    attendance: "report-card-attendance",
    document: "report-card-document",
    gpa: "report-card-gpa",
  }

  // The assigned courses, plus (when editing) any course already graded on
  // this report card that is no longer assigned.
  const courses: Course[] = useMemo(() => {
    const extra = row.record
      ? reportCardCourseRows(row.record, term.id, assigned, termCourseList(school))
          .filter((r) => !assigned.some((a) => a.id === r.courseId))
          .map((r) => ({ id: r.courseId, courseName: r.course }))
      : []
    return [...assigned, ...extra]
  }, [row.record, term.id, assigned, school])
  const noCourses = courses.length === 0
  const gradeCodes = term.gradingCodes?.length ? term.gradingCodes : DEFAULT_GRADE_CODES
  const gpaScale = term.gpaScale ?? 4
  const gpa = gpaFromGrades(
    courses.map((c) => draft.grades[c.id] ?? ""),
    gpaScale,
  )

  const set = <K extends keyof Draft>(key: K, value: Draft[K], clear: keyof Errors) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [clear]: undefined, save: undefined }))
  }

  const pickFile = (files: FileList) => {
    const file = files[0]
    if (!file) return
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrors((e) => ({ ...e, document: "This file is larger than the maximum upload size." }))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      set(
        "document",
        { name: file.name, type: file.type || "application/octet-stream", dataUrl: String(reader.result) },
        "document",
      )
    }
    reader.onerror = () =>
      setErrors((e) => ({ ...e, document: "The file couldn't be read. Please try again." }))
    reader.readAsDataURL(file)
  }

  const validate = (): Errors => {
    const next: Errors = {}
    const date = draft.reportCardDate.trim()
    if (!date) next.date = "Enter the report card date."
    else if (!isValidMdy(date)) next.date = "Enter a valid date (MM/DD/YYYY)."
    if (!WHOLE.test(draft.absences.trim())) next.absences = "Enter absences as a whole number (0 or more)."
    const att = draft.attendancePercent.trim()
    if (att && (!NUMBER.test(att) || Number(att) > 100)) next.attendance = "Enter a number from 0 to 100."
    if (!draft.document) next.document = "Upload the report card document."
    const grades: Record<number, string> = {}
    const credits: Record<number, string> = {}
    for (const c of courses) {
      if (!draft.grades[c.id]?.trim()) grades[c.id] = "Select a final grade."
      const credit = draft.credits[c.id]?.trim() ?? ""
      if (credit && !NUMBER.test(credit)) credits[c.id] = "Enter a number (0 or more)."
    }
    if (Object.keys(grades).length) next.grades = grades
    if (Object.keys(credits).length) next.credits = credits
    return next
  }

  const save = () => {
    if (noCourses) return
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    const record: ReportCardRecord = {
      reportCardDate: draft.reportCardDate.trim(),
      absences: String(Number(draft.absences.trim())),
      attendancePercent: draft.attendancePercent.trim(),
      gpa,
      finalGrades: Object.fromEntries(
        courses.map((c) => [
          c.id,
          { grade: draft.grades[c.id].trim(), creditEarned: draft.credits[c.id]?.trim() ?? "" },
        ]),
      ),
      document: draft.document!,
    }
    if (!saveReportCard(youthId, row.periodId, record)) {
      setErrors({ save: REPORT_CARD_SAVE_FAILED })
      return
    }
    toast.success("Report card saved.")
    onClose()
  }

  const describe = (id: string, err?: string) => (err ? `${id}-err` : undefined)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit report card" : "Enter report card"}</DialogTitle>
          <DialogDescription>
            {school.name} · {row.label}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-5 max-md:max-h-none">
          <div className="space-y-2">
            <FieldLabel htmlFor={ids.period} className="mb-0">
              Reporting period
            </FieldLabel>
            {/* Read-only: kept out of the tab order so focus starts on the date. */}
            <Input id={ids.period} size="md" readOnly tabIndex={-1} value={row.label} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <FieldLabel htmlFor={ids.date} required error={!!errors.date} className="mb-0">
                Report card date
              </FieldLabel>
              <DateInput
                id={ids.date}
                value={draft.reportCardDate}
                onChange={(v) => set("reportCardDate", v, "date")}
                aria-invalid={!!errors.date}
                aria-describedby={describe(ids.date, errors.date)}
              />
              <FieldError id={`${ids.date}-err`} role="alert">
                {errors.date}
              </FieldError>
            </div>
            <div className="min-w-0 space-y-2">
              <FieldLabel htmlFor={ids.absences} required error={!!errors.absences} className="mb-0">
                Absences
              </FieldLabel>
              <Input
                id={ids.absences}
                size="md"
                inputMode="numeric"
                value={draft.absences}
                onChange={(e) => set("absences", e.target.value, "absences")}
                aria-invalid={!!errors.absences}
                aria-describedby={describe(ids.absences, errors.absences)}
              />
              <FieldError id={`${ids.absences}-err`} role="alert">
                {errors.absences}
              </FieldError>
            </div>
            <div className="min-w-0 space-y-2">
              <FieldLabel htmlFor={ids.attendance} error={!!errors.attendance} className="mb-0">
                Attendance %
              </FieldLabel>
              <Input
                id={ids.attendance}
                size="md"
                inputMode="decimal"
                value={draft.attendancePercent}
                onChange={(e) => set("attendancePercent", e.target.value, "attendance")}
                aria-invalid={!!errors.attendance}
                aria-describedby={describe(ids.attendance, errors.attendance)}
              />
              <FieldError id={`${ids.attendance}-err`} role="alert">
                {errors.attendance}
              </FieldError>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor={ids.document} required error={!!errors.document} className="mb-0">
              Report card document
            </FieldLabel>
            <FileUpload
              variant="browse"
              id={ids.document}
              aria-required
              rejectedMessage="Unsupported file type. Select a PNG, JPG/JPEG or PDF."
              accept={ACCEPT}
              fileName={draft.document?.name}
              placeholder="Drag & drop a file here, or click to upload"
              state={errors.document ? "error" : undefined}
              aria-describedby={
                errors.document ? `${ids.document}-help ${ids.document}-err` : `${ids.document}-help`
              }
              onFilesSelected={pickFile}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 slds-text-3">
              <p id={`${ids.document}-help`} className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                One file: PNG, JPG/JPEG or PDF.
              </p>
              {draft.document && (
                <Button
                  variant="link"
                  size="inline"
                  className="max-md:min-h-11"
                  aria-label={`Remove ${draft.document.name}`}
                  onClick={() => set("document", null, "document")}
                >
                  Remove
                </Button>
              )}
            </div>
            <FieldError id={`${ids.document}-err`} role="alert">
              {errors.document}
            </FieldError>
          </div>

          <div className="space-y-2">
            <p className="slds-text-4 font-semibold">Final grades</p>
            {noCourses ? (
              <div className="rounded-[8px] border px-4 py-6 text-center">
                <p className="slds-text-5 font-semibold">No courses assigned yet</p>
                <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                  Assign courses on the Courses tab to enter final grades.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[8px] border">
                <Table aria-label="Final grades">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead>Final grade</TableHead>
                      <TableHead>Credit earned</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {courses.map((c) => {
                      const gradeId = `report-card-grade-${c.id}`
                      const creditId = `report-card-credit-${c.id}`
                      const gradeErr = errors.grades?.[c.id]
                      const creditErr = errors.credits?.[c.id]
                      const value = draft.grades[c.id] ?? ""
                      const options =
                        value && !gradeCodes.includes(value) ? [...gradeCodes, value] : gradeCodes
                      return (
                        <TableRow key={c.id}>
                          <TableCell className="whitespace-normal break-words align-top">
                            {c.courseName}
                          </TableCell>
                          <TableCell className="min-w-[9rem] align-top">
                            <Select
                              value={value}
                              onValueChange={(v) => {
                                setDraft((d) => ({ ...d, grades: { ...d.grades, [c.id]: v } }))
                                setErrors((e) => ({
                                  ...e,
                                  save: undefined,
                                  grades: { ...e.grades, [c.id]: "" },
                                }))
                              }}
                            >
                              <SelectTrigger
                                id={gradeId}
                                className="w-full"
                                aria-label={`Final grade for ${c.courseName}`}
                                aria-invalid={!!gradeErr}
                                aria-describedby={gradeErr ? `${gradeId}-err` : undefined}
                              >
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {options.map((g) => (
                                  <SelectItem key={g} value={g}>
                                    {g}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FieldError id={`${gradeId}-err`} role="alert">
                              {gradeErr}
                            </FieldError>
                          </TableCell>
                          <TableCell className="min-w-[7rem] align-top">
                            <Input
                              id={creditId}
                              size="md"
                              inputMode="decimal"
                              placeholder="0.00"
                              aria-label={`Credit earned for ${c.courseName}`}
                              value={draft.credits[c.id] ?? ""}
                              aria-invalid={!!creditErr}
                              aria-describedby={creditErr ? `${creditId}-err` : undefined}
                              onChange={(e) => {
                                const v = e.target.value
                                setDraft((d) => ({ ...d, credits: { ...d.credits, [c.id]: v } }))
                                setErrors((er) => ({
                                  ...er,
                                  save: undefined,
                                  credits: { ...er.credits, [c.id]: "" },
                                }))
                              }}
                            />
                            <FieldError id={`${creditId}-err`} role="alert">
                              {creditErr}
                            </FieldError>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor={ids.gpa} className="mb-0">
              GPA
            </FieldLabel>
            <Input id={ids.gpa} size="md" readOnly value={gpa || NONE} className="sm:w-40" />
            <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
              Worked out from the final grades ({gpaScale.toFixed(1)} scale).
            </p>
          </div>
          <FieldError role="alert">{errors.save}</FieldError>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={noCourses}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── View ───────────────────────────────────────────────────────────────────

function ReportCardViewDialog({
  school,
  term,
  row,
  record,
  assigned,
  onEdit,
  onClose,
}: {
  school: SystemSchool
  term: SchoolTerm
  row: ReportCardPeriodRow
  record: ReportCardRecord
  assigned: readonly Course[]
  onEdit?: () => void
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  const [previewing, setPreviewing] = useState(false)
  const grades = reportCardCourseRows(record, term.id, assigned, termCourseList(school))
  const details: [string, string][] = [
    ["Reporting period", row.label],
    ["Report card date", record.reportCardDate || NONE],
    ["Absences", absencesText(record)],
    ["Attendance %", attendanceText(record)],
    ["GPA", gpaText(record)],
  ]

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Report card</DialogTitle>
            <DialogDescription>
              {school.name} · {row.label}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-[65vh] overflow-y-auto space-y-5 max-md:max-h-none">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {details.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="slds-text-3 text-[var(--slds-g-color-text-weak)]">{label}</dt>
                  <dd className="slds-text-4 break-words">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-2">
              <p className="slds-text-4 font-semibold">Final grades</p>
              {grades.length === 0 ? (
                <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">No final grades.</p>
              ) : isMobile ? (
                <MobileCardList label="Final grades">
                  {grades.map((g) => (
                    <MobileRecordCard
                      key={g.courseId}
                      title={g.course}
                      fields={[
                        ["Final grade", g.grade || NONE],
                        ["Credit earned", g.credit || NONE],
                      ]}
                    />
                  ))}
                </MobileCardList>
              ) : (
                <div className="overflow-x-auto rounded-[8px] border">
                  <Table aria-label="Final grades">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Course</TableHead>
                        <TableHead>Final grade</TableHead>
                        <TableHead>Credit earned</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grades.map((g) => (
                        <TableRow key={g.courseId}>
                          <TableCell className="whitespace-normal break-words">{g.course}</TableCell>
                          <TableCell>{g.grade || NONE}</TableCell>
                          <TableCell>{g.credit || NONE}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">Report card document</p>
              {record.document ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 slds-text-4">
                  <span className="slds-text-4 min-w-0 [overflow-wrap:anywhere]">{record.document.name}</span>
                  <Button
                    variant="link"
                    size="inline"
                    className="max-md:min-h-11"
                    onClick={() => setPreviewing(true)}
                  >
                    View document
                  </Button>
                </div>
              ) : (
                <p className="slds-text-4">{NONE}</p>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {onEdit && <Button onClick={onEdit}>Edit</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {previewing && record.document && (
        <ReportCardDocumentPreview
          document={record.document}
          subtitle={`${school.name} · ${row.label}`}
          grades={grades.map((g) => [g.course, g.grade || NONE, g.credit || NONE])}
          details={details}
          onClose={() => setPreviewing(false)}
        />
      )}
    </>
  )
}

// ─── Document preview (YouthDocumentPreviewDialog pattern) ──────────────────

function dataUrlToBlob(dataUrl: string): Blob | null {
  const m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(dataUrl)
  if (!m) return null
  try {
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3])
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    return new Blob([bytes], { type: m[1] || "application/octet-stream" })
  } catch {
    return null
  }
}

function ReportCardDocumentPreview({
  document: doc,
  subtitle,
  grades,
  details,
  onClose,
}: {
  document: ReportCardDocument
  subtitle: string
  grades: string[][]
  details: [string, string][]
  onClose: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // An upload keeps its own file; the demo records use a sample document
    // built from the report card (the existing sample-PDF approach).
    const blob = doc.dataUrl
      ? dataUrlToBlob(doc.dataUrl)
      : buildTablePdf({
          title: "Report card",
          subtitle,
          note: `Sample document (prototype). ${details
            .slice(1)
            .map(([l, v]) => `${l}: ${v}`)
            .join(" · ")}`,
          columns: ["Course", "Final grade", "Credit earned"],
          rows: grades,
        })
    if (!blob || typeof URL.createObjectURL !== "function") {
      setFailed(true)
      return
    }
    const objectUrl = URL.createObjectURL(blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
    // Built once per opened document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc])

  const isPdf = doc.type === "application/pdf" || !!doc.sampleId

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">{doc.name}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{subtitle}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="min-h-[360px]">
            {failed ? (
              <p role="alert" className="slds-text-4">
                The document couldn't be opened.
              </p>
            ) : !url ? (
              <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">Loading preview…</p>
            ) : isPdf ? (
              <iframe title={`Preview of ${doc.name}`} src={url} className="h-[60vh] w-full border border-border" />
            ) : (
              <img src={url} alt={`Preview of ${doc.name}`} className="mx-auto max-h-[60vh] max-w-full object-contain" />
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

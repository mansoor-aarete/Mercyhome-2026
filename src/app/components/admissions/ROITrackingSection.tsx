import { useId, useMemo, useState } from "react"
import {
  ChevronDown,
  ChevronUp,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "@/app/lib/lucide-icons"
import { toast } from "sonner@2.0.3"
import {
  createROIRecord,
  deleteROIRecord,
  effectiveROI,
  ROI_STATUSES,
  updateROIRecord,
  useAllROIRecords,
  useROIRecords,
  validateROIInput,
  type EffectiveROIRecord,
  type ROIFieldErrors,
  type ROIInput,
  type ROIRecord,
} from "../../data/roiTrackingStore"
import {
  resolveYouthDocument,
  useYouthDocuments,
} from "../../data/youthDocumentStore"
import type {
  DocumentOwnerScope,
  YouthDocument,
} from "../../data/youthDocumentTypes"
import {
  findEntryByTypeAndName,
  getCatalog,
  namesForType,
} from "../../data/youthDocumentCatalog"
import { can, useDocumentAccess } from "../../data/youthDocumentAccess"
import {
  gatewaySupportsAdmissionOwner,
  getDocumentGateway,
} from "../../data/youthDocumentGateway"
import { isoToMdy, mdyToIso } from "../../lib/dateFormat"
import { BLANK_FILTER_VALUE, dateSortKey } from "../../lib/mentorSearch"
import { uploadAvailability } from "../../lib/youthDocumentsAvailability"
import { useUnsavedChangesGuard } from "../../lib/useUnsavedChangesGuard"
import { admissionScope, scopeKey } from "../../lib/youthDocumentOwner"
import { ALL_LEADS } from "../../data/mockLeadsData"
import { useLeadsWithSavedCategories } from "../../data/admissionsCategoryStore"
import { useCaseClosures } from "../../data/caseClosureStore"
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
import { Card } from "../ui/card"
import { ColumnFilter } from "../ui/column-filter"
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
import { EmptyState } from "../ui/empty-state"
import { FieldError, FieldLabel } from "../ui/field"
import { Input } from "../ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover"
import { SearchableSelect } from "../ui/searchable-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"
import { TableToolbar } from "../ui/table-toolbar"
import { Textarea } from "../ui/textarea"
import { YouthDocumentFormDialog } from "./youth-documents/YouthDocumentFormDialog"
import { YouthDocumentPreviewDialog } from "./youth-documents/YouthDocumentPreviewDialog"

const STATUS_OPTIONS = ROI_STATUSES.filter(
  (status): status is Exclude<typeof ROI_STATUSES[number], ""> => status !== "",
)
const DOCUMENT_TYPE = "Release of Information"

const STATUS_VARIANT = {
  Signed: "neutral",
  Sent: "info",
  "Partially Received": "warning",
  Completed: "success",
} as const

type ColumnKey = "admissions" | "organization" | "executedDate" | "roiPassedDate" | "dateSent" | "receivedDate" | "status" | "linkedDocument"

type SortDirection = "asc" | "desc"
type ColumnFilters = Partial<Record<ColumnKey, string[]>>

interface ROITrackingRow {
  record: ROIRecord
  effective: EffectiveROIRecord
  linkedDocument: YouthDocument | null
  /** The owner scope this record belongs to. */
  scope: DocumentOwnerScope
  /** Youth full name (all-admissions mode only; "" per youth). */
  youthName: string
}

/** A youth currently in admissions (US 20331), with its document scope. */
interface AdmissionsYouth {
  id: string
  name: string
  scope: DocumentOwnerScope
}

/**
 * Youth currently in admissions (US 20331): the same leads the Admissions
 * Pipeline lists (ALL_LEADS with saved categories), excluding the same cases
 * its default view excludes — any case in closure (Closing List / Closed) and
 * category "Closed". Each youth uses the same owner scope as its Documents
 * panel (admissionScope), so ROI records are shared with that panel. A youth
 * linked to one Youth record is listed once.
 */
function useCurrentAdmissionsYouth(): AdmissionsYouth[] {
  const { leads } = useLeadsWithSavedCategories(ALL_LEADS)
  const { closures } = useCaseClosures()
  return useMemo(() => {
    const seen = new Set<string>()
    const youth: AdmissionsYouth[] = []
    leads.forEach((lead) => {
      if (closures[lead.id] || lead.status === "Closed") return
      const scope = admissionScope(String(lead.id))
      if (!scope) return
      const key = scopeKey(scope)
      if (seen.has(key)) return
      seen.add(key)
      youth.push({ id: String(lead.id), name: lead.name, scope })
    })
    return youth.sort((a, b) => a.name.localeCompare(b.name))
  }, [leads, closures])
}

interface SortableColumn {
  key: ColumnKey
  label: string
  sortable: true
}

interface StaticColumn {
  key: "followUpNotes" | "actions"
  label: string
  sortable: false
}

const COLUMNS: Array<SortableColumn | StaticColumn> = [
  {
    key: "organization",
    label: "ORGANIZATION/INDIVIDUAL",
    sortable: true,
  },
  { key: "executedDate", label: "EXECUTED DATE", sortable: true },
  { key: "roiPassedDate", label: "ROI PASSED DATE", sortable: true },
  { key: "dateSent", label: "DATE SENT", sortable: true },
  { key: "receivedDate", label: "RECEIVED DATE", sortable: true },
  { key: "status", label: "STATUS", sortable: true },
  { key: "followUpNotes", label: "FOLLOW UP NOTES", sortable: false },
  { key: "linkedDocument", label: "LINKED DOCUMENT", sortable: true },
  { key: "actions", label: "ACTIONS", sortable: false },
]

/** All-admissions mode only: the youth column, shown first. */
const ADMISSIONS_COLUMNS: Array<SortableColumn | StaticColumn> = [
  { key: "admissions", label: "ADMISSIONS", sortable: true },
  ...COLUMNS,
]

const DATE_COLUMNS: ColumnKey[] = [
  "executedDate",
  "roiPassedDate",
  "dateSent",
  "receivedDate",
]

function columnText(row: ROITrackingRow, key: ColumnKey): string {
  switch (key) {
    case "admissions":
      return row.youthName
    case "organization":
      return row.effective.organization
    case "executedDate":
      return row.effective.executedDate
        ? isoToMdy(row.effective.executedDate)
        : ""
    case "roiPassedDate":
      return row.effective.roiPassedDate
        ? isoToMdy(row.effective.roiPassedDate)
        : ""
    case "dateSent":
      return row.effective.dateSent ? isoToMdy(row.effective.dateSent) : ""
    case "receivedDate":
      return row.effective.receivedDate
        ? isoToMdy(row.effective.receivedDate)
        : ""
    case "status":
      return row.effective.status
    case "linkedDocument":
      return row.linkedDocument ? row.effective.documentName : ""
  }
}

function columnFilterOptions(rows: ROITrackingRow[], key: ColumnKey): string[] {
  const values = new Set<string>()
  let hasBlank = false
  rows.forEach((row) => {
    const value = columnText(row, key)
    if (value) values.add(value)
    else hasBlank = true
  })
  const sorted = [...values].sort((a, b) =>
    DATE_COLUMNS.includes(key)
      ? dateSortKey(a).localeCompare(dateSortKey(b))
      : a.localeCompare(b),
  )
  return hasBlank ? [BLANK_FILTER_VALUE, ...sorted] : sorted
}

function matchesColumnFilters(
  row: ROITrackingRow,
  filters: ColumnFilters,
): boolean {
  return (Object.entries(filters) as [ColumnKey, string[]][]).every(
    ([key, selected]) => {
      if (!selected.length) return true
      const value = columnText(row, key)
      return selected.includes(value || BLANK_FILTER_VALUE)
    },
  )
}

function sortRows(
  rows: ROITrackingRow[],
  key: ColumnKey | null,
  direction: SortDirection,
): ROITrackingRow[] {
  if (!key) return rows
  const sign = direction === "asc" ? 1 : -1
  return [...rows].sort((a, b) => {
    const aText = columnText(a, key)
    const bText = columnText(b, key)
    if (!aText && !bText)
      return a.effective.organization.localeCompare(b.effective.organization)
    if (!aText) return 1
    if (!bText) return -1
    const aValue = DATE_COLUMNS.includes(key)
      ? dateSortKey(aText)
      : aText.toLocaleLowerCase()
    const bValue = DATE_COLUMNS.includes(key)
      ? dateSortKey(bText)
      : bText.toLocaleLowerCase()
    const comparison = aValue.localeCompare(bValue)
    return comparison
      ? comparison * sign
      : a.effective.organization.localeCompare(b.effective.organization) * sign
  })
}

export function ROITrackingSection({
  scope = null,
  mode = "youth",
}: {
  /** Per-youth mode: the youth's verified owner scope. */
  scope?: DocumentOwnerScope | null
  /** "all-admissions" (US 20331): every youth currently in admissions. */
  mode?: "youth" | "all-admissions"
}) {
  return mode === "all-admissions" ? (
    <AllAdmissionsROITracking />
  ) : (
    <ROITrackingView scope={scope} admissions={null} />
  )
}

function AllAdmissionsROITracking() {
  const admissions = useCurrentAdmissionsYouth()
  return <ROITrackingView scope={null} admissions={admissions} />
}

const NO_SCOPES: DocumentOwnerScope[] = []

interface ROIFormTarget {
  record: ROIRecord | null
  scope: DocumentOwnerScope | null
  initialAdmissionId?: string
}

function ROITrackingView({
  scope,
  admissions,
}: {
  scope: DocumentOwnerScope | null
  /** Set in all-admissions mode; null per youth. */
  admissions: AdmissionsYouth[] | null
}) {
  const allMode = admissions !== null
  const youthRecords = useROIRecords(allMode ? null : scope)
  const admissionScopes = useMemo(
    () => admissions?.map((youth) => youth.scope) ?? NO_SCOPES,
    [admissions],
  )
  const allRecords = useAllROIRecords(admissionScopes)
  const nameByScope = useMemo(
    () =>
      new Map(
        (admissions ?? []).map((youth) => [scopeKey(youth.scope), youth.name]),
      ),
    [admissions],
  )
  const recordCount = allMode ? allRecords.length : youthRecords.length
  const columns = allMode ? ADMISSIONS_COLUMNS : COLUMNS
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({})
  const [sortKey, setSortKey] = useState<ColumnKey | null>(null)
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc")
  const [previewDocument, setPreviewDocument] = useState<YouthDocument | null>(
    null,
  )
  const [previewScope, setPreviewScope] = useState<DocumentOwnerScope | null>(
    null,
  )
  const [formTarget, setFormTarget] = useState<ROIFormTarget | undefined>(
    undefined,
  )
  const [deleteRow, setDeleteRow] = useState<ROITrackingRow | null>(null)

  const rows = useMemo<ROITrackingRow[]>(() => {
    const scoped = allMode
      ? allRecords
      : scope
        ? youthRecords.map((record) => ({ record, scope }))
        : []
    return scoped.map(({ record, scope: owner }) => {
      const result = record.linkedDocumentId
        ? resolveYouthDocument(record.linkedDocumentId, { scope: owner })
        : null
      return {
        record,
        effective: effectiveROI(record, owner),
        linkedDocument: result?.ok ? result.value : null,
        scope: owner,
        youthName: allMode ? (nameByScope.get(scopeKey(owner)) ?? "") : "",
      }
    })
  }, [allMode, allRecords, youthRecords, scope, nameByScope])

  const optionsByColumn = useMemo(() => {
    const options = {} as Record<ColumnKey, string[]>
    columns.forEach((column) => {
      if (column.sortable)
        options[column.key] = columnFilterOptions(rows, column.key)
    })
    return options
  }, [rows, columns])

  const visibleRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const filtered = rows.filter(
      (row) =>
        (!query ||
          row.effective.documentName.toLocaleLowerCase().includes(query) ||
          row.effective.organization.toLocaleLowerCase().includes(query) ||
          row.youthName.toLocaleLowerCase().includes(query)) &&
        (statusFilter === "all" || row.effective.status === statusFilter) &&
        matchesColumnFilters(row, columnFilters),
    )
    return sortRows(filtered, sortKey, sortDirection)
  }, [rows, search, statusFilter, columnFilters, sortKey, sortDirection])

  // Per youth the preview always uses this youth's scope; in all-admissions
  // mode it uses the scope of the row whose document was opened.
  const previewOwner = allMode ? previewScope : scope

  // "+ Add ROI": per youth the youth is fixed. In all-admissions mode the
  // youth is picked in the form, pre-selected when the ADMISSIONS column
  // filter has exactly one youth selected.
  const openAdd = () => {
    if (!allMode) {
      setFormTarget({ record: null, scope })
      return
    }
    const selected = columnFilters.admissions ?? []
    const preselected =
      selected.length === 1
        ? admissions.find((youth) => youth.name === selected[0])
        : undefined
    setFormTarget({
      record: null,
      scope: null,
      initialAdmissionId: preselected?.id,
    })
  }

  if (!allMode && !scope)
    return (
      <div className="py-10">
        <EmptyState
          icon={FileText}
          title="Releases of Information can be tracked once this profile has a verified owner."
        />
      </div>
    )

  const handleSort = (key: ColumnKey) => {
    if (sortKey === key)
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDirection("asc")
    }
  }

  return (
    <>
      <Card variant="container" elevation="sm">
        <TableToolbar title={`Releases of Information (${recordCount})`}>
          <Input
            size="sm"
            className="w-72"
            aria-label="Search releases of information"
            placeholder={
              allMode
                ? "Search document name, organization or youth…"
                : "Search document name or organization…"
            }
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger
              size="sm"
              className="w-44"
              aria-label="Filter by status"
            >
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {STATUS_OPTIONS.map((status) => (
                <SelectItem key={status} value={status}>
                  {status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" onClick={openAdd}>
            <Plus aria-hidden />
            Add ROI
          </Button>
        </TableToolbar>

        {recordCount === 0 ? (
          <div className="py-12">
            <EmptyState
              icon={FileText}
              title="No releases of information yet. Use + Add ROI to record one."
            />
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-12">
            <EmptyState
              icon={Search}
              title="No records match your search or filters."
            />
          </div>
        ) : (
          <Table className="min-w-[1320px]">
            <TableHeader>
              <TableRow hoverable={false}>
                {columns.map((column) => {
                  if (!column.sortable)
                    return (
                      <TableHead key={column.key} variant="slds" size="md">
                        {column.label}
                      </TableHead>
                    )
                  const active = sortKey === column.key
                  const SortIcon =
                    active && sortDirection === "asc" ? ChevronUp : ChevronDown
                  return (
                    <TableHead
                      key={column.key}
                      variant="slds"
                      size="md"
                      active={active}
                      aria-sort={
                        active
                          ? sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="inline"
                          onClick={() => handleSort(column.key)}
                          aria-label={`Sort by ${column.label}`}
                        >
                          {column.label}
                          <SortIcon
                            className={active ? "size-3" : "size-3 opacity-40"}
                          />
                        </Button>
                        <ColumnFilter
                          label={column.label}
                          options={optionsByColumn[column.key]}
                          value={columnFilters[column.key] ?? []}
                          onValueChange={(value) =>
                            setColumnFilters((current) => ({
                              ...current,
                              [column.key]: value,
                            }))
                          }
                        />
                      </div>
                    </TableHead>
                  )
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((row) => {
                const roi = row.effective
                return (
                  <TableRow key={roi.id}>
                    {allMode && <TableCell>{row.youthName || "-"}</TableCell>}
                    <TableCell className="font-medium">
                      {roi.organization}
                    </TableCell>
                    <DateCell value={roi.executedDate} />
                    <DateCell value={roi.roiPassedDate} />
                    <DateCell value={roi.dateSent} />
                    <DateCell value={roi.receivedDate} />
                    <TableCell>
                      {roi.status ? (
                        <Badge variant={STATUS_VARIANT[roi.status]}>
                          {roi.status}
                        </Badge>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      {roi.followUpNotes ? (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Follow up notes for ${roi.organization}`}
                            >
                              <MessageSquare aria-hidden />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-72">
                            <p className="slds-text-4 whitespace-pre-wrap break-words">
                              {roi.followUpNotes}
                            </p>
                          </PopoverContent>
                        </Popover>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      {row.linkedDocument ? (
                        <Button
                          type="button"
                          variant="link-info"
                          size="inline"
                          onClick={() => {
                            setPreviewScope(row.scope)
                            setPreviewDocument(row.linkedDocument)
                          }}
                        >
                          {roi.documentName}
                        </Button>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Edit ROI for ${roi.organization}`}
                          onClick={() =>
                            setFormTarget({
                              record: row.record,
                              scope: row.scope,
                            })
                          }
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost-destructive"
                          size="icon-xs"
                          aria-label={`Delete ROI for ${roi.organization}`}
                          onClick={() => setDeleteRow(row)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {previewOwner && (
        <YouthDocumentPreviewDialog
          document={previewDocument}
          scope={previewOwner}
          onClose={() => setPreviewDocument(null)}
        />
      )}
      {formTarget !== undefined && (
        <ROIFormDialog
          key={formTarget.record?.id ?? "new"}
          scope={formTarget.scope}
          record={formTarget.record}
          admissions={
            allMode && !formTarget.record ? (admissions ?? []) : undefined
          }
          initialAdmissionId={formTarget.initialAdmissionId}
          onClose={() => setFormTarget(undefined)}
        />
      )}
      <AlertDialog
        open={deleteRow !== null}
        onOpenChange={(open) => !open && setDeleteRow(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this ROI record?</AlertDialogTitle>
            <AlertDialogDescription>
              The linked document is not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deleteRow) return
                const result = deleteROIRecord(deleteRow.record.id, deleteRow.scope)
                if (result.ok) {
                  toast.success("ROI deleted")
                  setDeleteRow(null)
                } else {
                  toast.error(
                    result.fieldErrors._form ??
                      "The ROI record could not be deleted.",
                  )
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function DateCell({ value }: { value: string | null }) {
  return <TableCell tone="muted">{value ? isoToMdy(value) : "-"}</TableCell>
}

interface HelpProps {
  id?: string
  children: React.ReactNode
}

function Help({ id, children }: HelpProps) {
  return (
    <p
      id={id}
      className="slds-text-3 mt-1 text-[var(--slds-g-color-text-weak)]"
    >
      {children}
    </p>
  )
}

function initialROIDraft(
  record: ROIRecord | null,
  scope: DocumentOwnerScope | null,
): ROIInput {
  const linked =
    record?.linkedDocumentId &&
    scope &&
    resolveYouthDocument(record.linkedDocumentId, { scope })
  return {
    organization: record?.organization ?? "",
    documentName:
      linked && linked.ok
        ? linked.value.documentName
        : (record?.documentName ?? ""),
    recipient: record?.recipient ?? "",
    receivedDate:
      linked && linked.ok
        ? linked.value.dateFiled
        : (record?.receivedDate ?? null),
    executedDate:
      linked && linked.ok
        ? linked.value.dateExecuted
        : (record?.executedDate ?? null),
    roiPassedDate: record?.roiPassedDate ?? null,
    dateSent: record?.dateSent ?? null,
    followUpNotes: record?.followUpNotes ?? "",
    status: record?.status ?? "",
    linkedDocumentId: linked && linked.ok ? linked.value.id : null,
  }
}

interface ROIFormDialogProps {
  /** The fixed owner (per youth, and when editing). */
  scope: DocumentOwnerScope | null
  record: ROIRecord | null
  /** All-admissions Add (US 20331): youth to pick the owner from. */
  admissions?: AdmissionsYouth[]
  initialAdmissionId?: string
  onClose: () => void
}

function ROIFormDialog({
  scope: fixedScope,
  record,
  admissions,
  initialAdmissionId = "",
  onClose,
}: ROIFormDialogProps) {
  const base = useId()
  const pickYouth = admissions !== undefined
  const [admissionId, setAdmissionId] = useState(initialAdmissionId)
  const [admissionError, setAdmissionError] = useState<string>()
  const scope = pickYouth
    ? (admissions.find((youth) => youth.id === admissionId)?.scope ?? null)
    : fixedScope
  const [initial] = useState(() => initialROIDraft(record, scope))
  const [draft, setDraft] = useState<ROIInput>(initial)
  const [errors, setErrors] = useState<ROIFieldErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const { documents } = useYouthDocuments(scope)
  const access = useDocumentAccess()

  const roiDocuments = documents.filter(
    (document) => document.documentType === DOCUMENT_TYPE,
  )
  const linkedDocument =
    roiDocuments.find((document) => document.id === draft.linkedDocumentId) ??
    null
  const catalogEntries = namesForType(DOCUMENT_TYPE)
  const currentEntry = findEntryByTypeAndName(DOCUMENT_TYPE, draft.documentName)
  const availability = uploadAvailability({
    hasOwner: scope !== null,
    canUpload: can(access, "upload"),
    catalogReady: getCatalog().status === "available",
    storageReady: getDocumentGateway() !== null,
    ownerIsAdmission: scope?.primary.kind === "admission",
    admissionFilingReady: gatewaySupportsAdmissionOwner(),
  })

  const previewRecord: ROIRecord = {
    ...(record ?? {
      id: "",
      ownerKey: scope ? `${scope.primary.kind}:${scope.primary.id}` : "",
      catalogEntryId: null,
      createdAt: "",
      createdBy: "",
      updatedAt: "",
      updatedBy: "",
    }),
    ...draft,
    catalogEntryId: currentEntry?.id ?? null,
  }
  const effective = effectiveROI(previewRecord, scope)
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(initial) ||
    admissionId !== initialAdmissionId
  const guard = useUnsavedChangesGuard(dirty, onClose, "ROI record")

  const ids = {
    admissions: `${base}-admissions`,
    organization: `${base}-organization`,
    type: `${base}-type`,
    name: `${base}-name`,
    recipient: `${base}-recipient`,
    received: `${base}-received`,
    executed: `${base}-executed`,
    passed: `${base}-passed`,
    sent: `${base}-sent`,
    expiration: `${base}-expiration`,
    notes: `${base}-notes`,
    status: `${base}-status`,
    linked: `${base}-linked`,
  }

  const set = <K extends keyof ROIInput>(key: K, value: ROIInput[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined, _form: undefined }))
  }

  const setDate = (
    key: "receivedDate" | "executedDate" | "roiPassedDate" | "dateSent",
    value: string,
  ) => set(key, mdyToIso(value) || null)

  const linkDocument = (document: YouthDocument) => {
    setDraft((current) => ({
      ...current,
      documentName: document.documentName,
      receivedDate: document.dateFiled,
      executedDate: document.dateExecuted,
      linkedDocumentId: document.id,
    }))
    setErrors((current) => ({
      ...current,
      documentName: undefined,
      receivedDate: undefined,
      executedDate: undefined,
      linkedDocumentId: undefined,
      _form: undefined,
    }))
  }

  const requestClose = () => {
    if (submitting) return
    if (dirty) setConfirmDiscard(true)
    else onClose()
  }

  // Changing the youth switches the form's owner; a linked document belongs
  // to the previous youth, so the link is cleared.
  const changeAdmission = (id: string) => {
    if (id === admissionId) return
    setAdmissionId(id)
    setAdmissionError(undefined)
    if (draft.linkedDocumentId) set("linkedDocumentId", null)
  }

  const submit = () => {
    if (submitting) return
    const fieldErrors = validateROIInput(draft, scope)
    const missingYouth = pickYouth && !scope
    if (missingYouth) setAdmissionError("Admissions is required.")
    if (Object.keys(fieldErrors).length || missingYouth || !scope) {
      setErrors(fieldErrors)
      return
    }
    setSubmitting(true)
    const result = record
      ? updateROIRecord(record.id, scope, draft)
      : createROIRecord(scope, draft)
    setSubmitting(false)
    if (!result.ok) {
      setErrors(result.fieldErrors)
      return
    }
    toast.success(record ? "ROI updated" : "ROI saved")
    onClose()
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          size="xl"
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{record ? "Edit ROI" : "Add ROI"}</DialogTitle>
            <DialogDescription>Fields marked * are required.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form
              id={`${base}-form`}
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                submit()
              }}
              className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2"
            >
              {errors._form && (
                <Alert variant="error" className="sm:col-span-2">
                  <AlertDescription>{errors._form}</AlertDescription>
                </Alert>
              )}

              {pickYouth && (
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor={ids.admissions} required>
                    Admissions
                  </FieldLabel>
                  <SearchableSelect
                    id={ids.admissions}
                    value={admissionId}
                    disabled={submitting}
                    placeholder="Select a youth…"
                    searchPlaceholder="Search youth…"
                    emptyMessage="No youth currently in admissions."
                    options={admissions.map((youth) => ({
                      value: youth.id,
                      label: youth.name,
                    }))}
                    aria-invalid={!!admissionError}
                    aria-describedby={`${ids.admissions}-err`}
                    onValueChange={changeAdmission}
                  />
                  <FieldError id={`${ids.admissions}-err`} role="alert">
                    {admissionError}
                  </FieldError>
                </div>
              )}

              <div>
                <FieldLabel htmlFor={ids.organization} required>
                  Organization/Individual
                </FieldLabel>
                <Input
                  id={ids.organization}
                  value={draft.organization}
                  disabled={submitting}
                  aria-invalid={!!errors.organization}
                  aria-describedby={`${ids.organization}-err`}
                  onChange={(event) => set("organization", event.target.value)}
                />
                <FieldError id={`${ids.organization}-err`} role="alert">
                  {errors.organization}
                </FieldError>
              </div>

              <div>
                <FieldLabel htmlFor={ids.type}>Document Type</FieldLabel>
                <Input id={ids.type} readOnly value={DOCUMENT_TYPE} />
              </div>

              <div>
                <FieldLabel htmlFor={ids.name} required>
                  Document Name
                </FieldLabel>
                <Select
                  value={draft.documentName}
                  disabled={!!linkedDocument || submitting}
                  onValueChange={(value) => set("documentName", value)}
                >
                  <SelectTrigger
                    id={ids.name}
                    surface="base"
                    aria-required
                    aria-invalid={!!errors.documentName}
                    aria-describedby={`${ids.name}-help ${ids.name}-err`}
                  >
                    <SelectValue placeholder="Select a name…" />
                  </SelectTrigger>
                  <SelectContent wrapOptions>
                    {catalogEntries.map((entry) => (
                      <SelectItem key={entry.id} value={entry.documentName}>
                        {entry.documentName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {linkedDocument ? (
                  <Help id={`${ids.name}-help`}>
                    Edit these on the document.
                  </Help>
                ) : (
                  catalogEntries.length === 0 && (
                    <Help id={`${ids.name}-help`}>
                      No Release of Information names are configured.
                    </Help>
                  )
                )}
                <FieldError id={`${ids.name}-err`} role="alert">
                  {errors.documentName}
                </FieldError>
              </div>

              <div>
                <FieldLabel htmlFor={ids.recipient}>Recipient</FieldLabel>
                <Input
                  id={ids.recipient}
                  value={draft.recipient}
                  disabled={submitting}
                  onChange={(event) => set("recipient", event.target.value)}
                />
              </div>

              <ROIDateField
                id={ids.received}
                label="Received Date"
                required
                value={effective.receivedDate}
                disabled={!!linkedDocument || submitting}
                error={errors.receivedDate}
                linked={!!linkedDocument}
                onChange={(value) => setDate("receivedDate", value)}
              />
              <ROIDateField
                id={ids.executed}
                label="Executed Date"
                value={effective.executedDate}
                disabled={!!linkedDocument || submitting}
                error={errors.executedDate}
                linked={!!linkedDocument}
                onChange={(value) => setDate("executedDate", value)}
              />
              <ROIDateField
                id={ids.passed}
                label="ROI Passed Date"
                value={draft.roiPassedDate}
                disabled={submitting}
                error={errors.roiPassedDate}
                onChange={(value) => setDate("roiPassedDate", value)}
              />
              <ROIDateField
                id={ids.sent}
                label="Date Sent"
                value={draft.dateSent}
                disabled={submitting}
                error={errors.dateSent}
                onChange={(value) => setDate("dateSent", value)}
              />

              <div>
                <FieldLabel htmlFor={ids.expiration}>
                  Expiration Date
                </FieldLabel>
                <Input
                  id={ids.expiration}
                  readOnly
                  value={
                    effective.expirationDate
                      ? isoToMdy(effective.expirationDate)
                      : "-"
                  }
                  aria-describedby={`${ids.expiration}-help`}
                />
                <Help id={`${ids.expiration}-help`}>
                  {linkedDocument
                    ? "Edit these on the document."
                    : "Calculated from the document name's renewal rule"}
                </Help>
              </div>

              <div>
                <FieldLabel htmlFor={ids.status}>Status</FieldLabel>
                <Select
                  value={draft.status || "none"}
                  disabled={submitting}
                  onValueChange={(value) =>
                    set(
                      "status",
                      value === "none" ? "" : value as ROIInput["status"],
                    )
                  }
                >
                  <SelectTrigger
                    id={ids.status}
                    surface="base"
                    aria-invalid={!!errors.status}
                    aria-describedby={`${ids.status}-err`}
                  >
                    <SelectValue placeholder="Select a status…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {STATUS_OPTIONS.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError id={`${ids.status}-err`} role="alert">
                  {errors.status}
                </FieldError>
              </div>

              <div className="sm:col-span-2">
                <FieldLabel htmlFor={ids.notes}>Follow Up Notes</FieldLabel>
                <Textarea
                  id={ids.notes}
                  value={draft.followUpNotes}
                  disabled={submitting}
                  onChange={(event) => set("followUpNotes", event.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <FieldLabel htmlFor={ids.linked}>Linked Document</FieldLabel>
                {linkedDocument ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      id={ids.linked}
                      className="slds-text-4 font-medium text-[var(--slds-g-color-text-default)]"
                    >
                      {linkedDocument.documentName}
                    </span>
                    <Button
                      type="button"
                      variant="link-info"
                      size="inline"
                      disabled={submitting}
                      onClick={() => set("linkedDocumentId", null)}
                    >
                      Remove link
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Select
                      onValueChange={(id) => {
                        const document = roiDocuments.find(
                          (candidate) => candidate.id === id,
                        )
                        if (document) linkDocument(document)
                      }}
                    >
                      <SelectTrigger
                        id={ids.linked}
                        surface="base"
                        disabled={roiDocuments.length === 0 || submitting}
                      >
                        <SelectValue placeholder="Select an existing document…" />
                      </SelectTrigger>
                      <SelectContent wrapOptions>
                        {roiDocuments.map((document) => (
                          <SelectItem key={document.id} value={document.id}>
                            {document.documentName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {availability.state !== "hidden" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          availability.state === "disabled" || submitting
                        }
                        onClick={() => setUploadOpen(true)}
                      >
                        <Upload aria-hidden />
                        Upload Document
                      </Button>
                    )}
                    {availability.state === "disabled" && (
                      <Help>{availability.reason}</Help>
                    )}
                  </div>
                )}
                <FieldError id={`${ids.linked}-err`} role="alert">
                  {errors.linkedDocumentId}
                </FieldError>
              </div>
            </form>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button type="submit" form={`${base}-form`} disabled={submitting}>
              {submitting ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {uploadOpen && scope && (
        <YouthDocumentFormDialog
          mode="create"
          scope={scope}
          document={null}
          open
          initialValues={{
            documentType: DOCUMENT_TYPE,
            documentName: draft.documentName,
            dateFiled: draft.receivedDate ?? "",
            dateExecuted: draft.executedDate ?? "",
          }}
          lockDocumentType
          onClose={() => setUploadOpen(false)}
          onSaved={(document) => {
            linkDocument(document)
            setUploadOpen(false)
          }}
        />
      )}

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

interface ROIDateFieldProps {
  id: string
  label: string
  value: string | null
  required?: boolean
  disabled: boolean
  linked?: boolean
  error?: string
  onChange: (value: string) => void
}

function ROIDateField({
  id,
  label,
  value,
  required,
  disabled,
  linked,
  error,
  onChange,
}: ROIDateFieldProps) {
  return (
    <div>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <DateInput
        id={id}
        value={isoToMdy(value)}
        required={required}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={`${id}-help ${id}-err`}
        onChange={onChange}
      />
      {linked && <Help id={`${id}-help`}>Edit these on the document.</Help>}
      <FieldError id={`${id}-err`} role="alert">
        {error}
      </FieldError>
    </div>
  )
}

// Program → Compliance (US 20359): agency-wide outstanding compliance items
// across every Program the user may access, with follow-up Tasks.
//
// Assembled from existing pieces only: the Community Care page header, the
// Compliance & Auditing KPI cards (StatCardContent, toggle filter) and
// panels (SectionCard, RecordTable, SnapshotHeaderAction, EmptyState), the
// Medications Program filter (accessibleProgramIds + "All Programs") and the
// Community Care New Task dialog (saving through onSubmit into the
// compliance task store). Items come from the same per-Program queries the
// Program record's compliance cards use (data/complianceItems).

import { useState, useSyncExternalStore } from "react"
import { useNavigate } from "react-router"
import {
  ArrowRightLeft,
  CalendarClock,
  ClipboardList,
  FileWarning,
  Network,
  Search,
  ShieldCheck,
  Smile,
  Stethoscope,
} from "lucide-react"
import { Plus } from "@/app/lib/lucide-icons"
import { toast } from "sonner@2.0.3"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { EmptyState } from "../ui/empty-state"
import { Input } from "../ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import { TableCell, TableRow } from "../ui/table"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog"
import {
  FieldLabel,
  FieldRow,
  ReadText,
  RecordTable,
  SectionCard,
  SnapshotHeaderAction,
  cellClass,
} from "../dashboard/DashboardPanels"
import { STAT_CARD_CLASS, StatCardContent, card } from "./CommunityCareMemberPage"
import { CommunityCareNewTaskDialog } from "./CommunityCareNewTaskDialog"
import { getPrograms } from "../../data/mockProgramsData"
import { accessibleProgramIds } from "../../data/medReviewStore"
import {
  getIncidentReports,
  subscribeIncidentReports,
} from "../../data/mockYouthProgramData"
import { useTransitionSummarySnapshot } from "../../data/transitionSummaryStore"
import {
  COMPLIANCE_CATEGORIES,
  buildComplianceItems,
  type ComplianceCategory,
  type ComplianceItem,
  type ComplianceSubStatus,
} from "../../data/complianceItems"
import {
  COMPLIANCE_TASK_STATUSES,
  createComplianceTask,
  openTaskForItem,
  taskForItem,
  taskState,
  updateComplianceTaskStatus,
  useComplianceTasks,
  type ComplianceTask,
  type ComplianceTaskState,
} from "../../data/complianceTaskStore"
import type { PlTaskStatus } from "../../data/communityCareTaskStore"
import { isoToMdy } from "../../lib/dateFormat"

const sldsDefault = "var(--slds-g-color-text-default)"
const sldsWeak = "var(--slds-g-color-text-weak)"
const ALL = "all"

/** KPI card, panel title, date column and empty state per category. The
 *  card colors are the existing KPI card colors (My Members / Compliance &
 *  Auditing). */
const CATEGORY: Record<
  ComplianceCategory,
  {
    kpi: string
    title: string
    dateHeader: string
    icon: React.ElementType
    bg: string
    fg: string
    empty: string
    emptyDescription: string
  }
> = {
  Incidents: {
    kpi: "INCIDENT REPORTS",
    title: "Unfinalized Incident Reports",
    dateHeader: "STARTED",
    icon: FileWarning,
    bg: "#fce4ec",
    fg: "#A82031",
    empty: "No unfinalized incident reports",
    emptyDescription:
      "No incidents started in the last 30 days are awaiting finalization.",
  },
  ITPs: {
    kpi: "ITPs",
    title: "ITPs Due or Overdue",
    dateHeader: "DUE DATE",
    icon: ClipboardList,
    bg: "#dbeafe",
    fg: "#2563eb",
    empty: "No ITPs due or overdue",
    emptyDescription:
      "No unfinalized ITPs are due within 30 days or overdue by up to 30 days.",
  },
  "Transition Summaries": {
    kpi: "TRANSITION SUMMARIES",
    title: "Pending Transition Summaries",
    dateHeader: "TRANSITION DATE",
    icon: ArrowRightLeft,
    bg: "#dbeafe",
    fg: "#2563eb",
    empty: "No pending transition summaries",
    emptyDescription: "Every transition summary is finalized.",
  },
  Connections: {
    kpi: "CONNECTIONS",
    title: "Unfinalized Connections",
    dateHeader: "STARTED",
    icon: Network,
    bg: "#f3e8ff",
    fg: "#9333ea",
    empty: "No unfinalized connections",
    emptyDescription:
      "No connections started in the last 30 days are awaiting finalization.",
  },
  Documents: {
    kpi: "DOCUMENTS EXPIRING",
    title: "Documents Expiring Within 30 Days",
    dateHeader: "EXPIRATION DATE",
    icon: CalendarClock,
    bg: "#fef3c7",
    fg: "#d97706",
    empty: "No documents expiring",
    emptyDescription: "No documents expire in the next 30 days.",
  },
  Physicals: {
    kpi: "PHYSICALS",
    title: "Overdue Physicals",
    dateHeader: "APPOINTMENT DATE",
    icon: Stethoscope,
    bg: "#fce7f3",
    fg: "#db2777",
    empty: "No overdue physicals",
    emptyDescription:
      "No Annual Physical Appointments from the last 30 days are awaiting finalization.",
  },
  Dentals: {
    kpi: "DENTALS",
    title: "Overdue Dentals",
    dateHeader: "APPOINTMENT DATE",
    icon: Smile,
    bg: "var(--slds-g-color-background-success-lighter)",
    fg: "var(--slds-g-color-text-success)",
    empty: "No overdue dentals",
    emptyDescription:
      "No Dentist Appointments from the last 30 days are awaiting finalization.",
  },
}

const SUB_STATUS_BADGE: Record<
  ComplianceSubStatus,
  "error" | "warning" | "info"
> = {
  Overdue: "error",
  "Due soon": "warning",
  "Pending submission": "warning",
  "Awaiting review": "info",
}

type TaskFilter = "all" | ComplianceTaskState

const TASK_FILTERS: { value: TaskFilter; label: string }[] = [
  { value: "all", label: "All tasks" },
  { value: "Not Assigned", label: "Not Assigned" },
  { value: "Assigned / Open", label: "Assigned / Open" },
  { value: "Completed", label: "Completed" },
]

const taskSubject = (i: ComplianceItem) =>
  `${i.category}: ${i.recordType} – ${i.youthName} – ${isoToMdy(i.date) || "—"}`

export function CompliancePage() {
  const navigate = useNavigate()
  // Access: only the Programs the user may access (Medications convention).
  const scope = accessibleProgramIds()
  const programs = getPrograms()
    .filter((p) => scope === "all" || scope.includes(p.id))
    .map((p) => ({ id: String(p.id), name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const [program, setProgram] = useState(ALL)
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState<ComplianceCategory | null>(null)
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all")

  // Live: re-render when a source record or a task changes; Refresh re-reads
  // everything (same "Last updated" + Refresh as the dashboards).
  useSyncExternalStore(subscribeIncidentReports, getIncidentReports, getIncidentReports)
  useTransitionSummarySnapshot()
  const tasksRead = useComplianceTasks()
  const tasks = tasksRead.status === "ok" ? tasksRead.tasks : []
  const [updatedAt, setUpdatedAt] = useState(() => new Date())
  const refresh = () => setUpdatedAt(new Date())

  const programIds =
    program === ALL
      ? programs.map((p) => Number(p.id))
      : programs.some((p) => p.id === program)
        ? [Number(program)]
        : []
  const items = buildComplianceItems(programIds)
  const q = search.trim().toLowerCase()
  const shown = items.filter(
    (i) =>
      (!q ||
        i.youthName.toLowerCase().includes(q) ||
        i.recordType.toLowerCase().includes(q)) &&
      (taskFilter === "all" || taskState(tasks, i.key) === taskFilter),
  )
  const byCategory = (c: ComplianceCategory) =>
    shown.filter((i) => i.category === c)
  const count = (c: ComplianceCategory) =>
    items.filter((i) => i.category === c)
  const subCount = (c: ComplianceCategory, s: ComplianceSubStatus) =>
    count(c).filter((i) => i.subStatus === s).length

  // New Task (prefilled from a row) and View Task dialogs.
  const [newTaskFor, setNewTaskFor] = useState<ComplianceItem | null>(null)
  const [viewing, setViewing] = useState<ComplianceTask | null>(null)

  if (programs.length === 0)
    return (
      <div
        className="flex flex-col h-full"
        style={{ backgroundColor: "var(--slds-g-color-background-alt-2)" }}
      >
        <PageHeader />
        <div className="px-4 sm:px-6 pt-4">
          <EmptyState
            icon={ShieldCheck}
            title="You don't have access to any programs."
          />
        </div>
      </div>
    )

  return (
    <div
      className="flex flex-col h-full"
      style={{ backgroundColor: "var(--slds-g-color-background-alt-2)" }}
    >
      <PageHeader>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-full sm:w-56">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
              style={{ color: sldsWeak }}
            />
            <Input
              aria-label="Search youth or record type"
              placeholder="Search youth or record type..."
              surface="base"
              className="pl-9 h-8 w-full text-[13px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {/* Program filter — same Select as Medications' "All Programs". */}
          <Select value={program} onValueChange={setProgram}>
            <SelectTrigger size="default" className="w-48" aria-label="Program">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All Programs</SelectItem>
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PageHeader>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-16 space-y-6">
        {/* KPI cards — Compliance & Auditing markup; each is a toggle filter
            (aria-pressed), one at a time; none = every category. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {COMPLIANCE_CATEGORIES.map((c) => {
            const meta = CATEGORY[c]
            const on = category === c
            const subtext =
              c === "ITPs"
                ? `${subCount(c, "Overdue")} Overdue · ${subCount(c, "Due soon")} Due soon`
                : c === "Transition Summaries"
                  ? `${subCount(c, "Pending submission")} Pending submission · ${subCount(c, "Awaiting review")} Awaiting review`
                  : undefined
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                title={on ? "Show all compliance items" : `Show only ${meta.kpi.toLowerCase()}`}
                onClick={() => setCategory(on ? null : c)}
                className={`${STAT_CARD_CLASS} text-left w-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
                style={
                  on
                    ? { ...card, border: "1px solid #145F33", boxShadow: "inset 0 0 0 1px #145F33" }
                    : card
                }
              >
                <StatCardContent
                  label={meta.kpi}
                  value={count(c).length}
                  icon={meta.icon}
                  bg={meta.bg}
                  fg={meta.fg}
                  subtext={subtext}
                />
              </button>
            )
          })}
        </div>

        {/* Heading for the tables (follows the selected card) + Task filter,
            which finds assigned-but-unresolved items. Heading style = the
            Documents area title. */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2
            className="slds-text-heading-small font-semibold"
            style={{ color: sldsDefault }}
          >
            {category ? `Outstanding Items · ${category}` : "Outstanding Items"}
          </h2>
          <Select
            value={taskFilter}
            onValueChange={(v) => setTaskFilter(v as TaskFilter)}
          >
            <SelectTrigger size="default" className="w-56" aria-label="Task">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_FILTERS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {tasksRead.status === "error" && (
          <p className="slds-text-4" role="alert" style={{ color: "#c23934" }}>
            {tasksRead.message}
          </p>
        )}

        {COMPLIANCE_CATEGORIES.filter((c) => !category || category === c).map(
          (c) => {
            const meta = CATEGORY[c]
            const rows = byCategory(c)
            return (
              <SectionCard
                key={c}
                title={meta.title}
                headerAction={
                  <SnapshotHeaderAction
                    count={rows.length}
                    updatedAt={updatedAt}
                    onRefresh={refresh}
                    sectionLabel={meta.title}
                  />
                }
              >
                {rows.length === 0 ? (
                  <EmptyState
                    icon={meta.icon}
                    tone="success"
                    title={meta.empty}
                    description={
                      q || taskFilter !== "all"
                        ? "No items match your search or task filter."
                        : meta.emptyDescription
                    }
                  />
                ) : (
                  <RecordTable
                    headers={[
                      "YOUTH",
                      "PROGRAM",
                      "RECORD TYPE",
                      meta.dateHeader,
                      "STATUS",
                      "COMPLIANCE",
                      "TASK",
                      "ACTIONS",
                    ]}
                  >
                    {rows.map((i) => {
                      const state = taskState(tasks, i.key)
                      const latest = taskForItem(tasks, i.key)
                      const open = openTaskForItem(tasks, i.key)
                      return (
                        <TableRow key={i.key}>
                          <TableCell className={cellClass}>
                            <Button
                              type="button"
                              variant="link-info"
                              size="sm"
                              onClick={() =>
                                navigate(`/constituents/${i.constituentId}`)
                              }
                            >
                              {i.youthName || "—"}
                            </Button>
                          </TableCell>
                          <TableCell className={cellClass} style={{ color: sldsDefault }}>
                            {i.programName || "—"}
                          </TableCell>
                          <TableCell className={cellClass} style={{ color: sldsDefault }}>
                            {i.recordType}
                          </TableCell>
                          <TableCell className={cellClass} style={{ color: sldsDefault }}>
                            {isoToMdy(i.date) || "—"}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="neutral">{i.status}</Badge>
                              {i.subStatus && (
                                <Badge variant={SUB_STATUS_BADGE[i.subStatus]}>
                                  {i.subStatus}
                                </Badge>
                              )}
                              {i.overdue && <Badge variant="error">Overdue</Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <Badge variant="warning">Outstanding</Badge>
                          </TableCell>
                          <TableCell className={cellClass} style={{ color: sldsDefault }}>
                            {state === "Assigned / Open" && open ? (
                              `Assigned · ${open.assignedTo} · ${open.status}`
                            ) : state === "Completed" && latest ? (
                              <>
                                {`Completed · ${latest.assignedTo}`}
                                <div className="slds-text-3" style={{ color: sldsWeak }}>
                                  Completed – item still outstanding
                                </div>
                              </>
                            ) : (
                              "Not Assigned"
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Button
                                variant="outline"
                                size="sm"
                                aria-label={`Open record: ${i.recordType} – ${i.youthName}`}
                                onClick={() => navigate(i.sourceLink)}
                              >
                                Open record
                              </Button>
                              {open ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  aria-label={`View task for ${i.recordType} – ${i.youthName}`}
                                  onClick={() => setViewing(open)}
                                >
                                  View Task
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  aria-label={`Create task for ${i.recordType} – ${i.youthName}`}
                                  disabled={tasksRead.status !== "ok"}
                                  onClick={() => setNewTaskFor(i)}
                                >
                                  <Plus aria-hidden="true" />
                                  Create Task
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </RecordTable>
                )}
              </SectionCard>
            )
          },
        )}
      </div>

      {/* Shared New Task dialog — saved as a compliance task (onSubmit). */}
      <CommunityCareNewTaskDialog
        open={newTaskFor !== null}
        onOpenChange={(o) => {
          if (!o) setNewTaskFor(null)
        }}
        initialSubject={newTaskFor ? taskSubject(newTaskFor) : ""}
        hideRelatedTo
        onSubmit={(v) => {
          if (!newTaskFor) return false
          const r = createComplianceTask({ itemKey: newTaskFor.key, ...v })
          if (!r.ok) {
            toast.error(r.error)
            return false
          }
        }}
      />

      {viewing && (
        <ViewTaskDialog task={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  )
}

/** Page header — same markup as the Community Care page header. */
function PageHeader({ children }: { children?: React.ReactNode }) {
  return (
    <div
      className="px-4 sm:px-6 py-2"
      style={{
        backgroundColor: "var(--slds-g-color-background-alt-2)",
        borderBottom: "1px solid var(--slds-g-color-border-base-1)",
        boxShadow: "var(--slds-g-shadow-1)",
      }}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div
            className="h-9 w-9 flex items-center justify-center text-white"
            style={{
              borderRadius: "var(--slds-c-card-radius-border)",
              backgroundColor: "var(--color-brand-primary)",
              boxShadow: "var(--slds-g-shadow-1)",
            }}
          >
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div
              className="text-[11px] leading-[14px] font-medium uppercase tracking-wide"
              style={{ color: sldsWeak }}
            >
              Dashboard
            </div>
            <h1
              className="text-[22px] leading-7 font-medium tracking-tight"
              style={{ color: sldsDefault }}
            >
              Compliance
            </h1>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

/** View Task — the task's fields, a Status select + Save, and its history. */
function ViewTaskDialog({
  task,
  onClose,
}: {
  task: ComplianceTask
  onClose: () => void
}) {
  const [status, setStatus] = useState<PlTaskStatus>(task.status)
  const save = () => {
    const r = updateComplianceTaskStatus(task.id, status)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success("Task updated.")
    onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>View Task</DialogTitle>
          <DialogDescription className="sr-only">
            Compliance follow-up task.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <FieldRow>
            <div className="space-y-1.5">
              <FieldLabel>Subject</FieldLabel>
              <ReadText value={task.subject} />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Assigned To</FieldLabel>
              <ReadText value={task.assignedTo} />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Due Date</FieldLabel>
              <ReadText value={task.dueDate} />
            </div>
          </FieldRow>
          <div className="space-y-1.5">
            <FieldLabel>Description</FieldLabel>
            <ReadText value={task.description ?? ""} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="ct-status">Status</FieldLabel>
            <Select value={status} onValueChange={(v) => setStatus(v as PlTaskStatus)}>
              <SelectTrigger id="ct-status" surface="base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COMPLIANCE_TASK_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>History</FieldLabel>
            <ul className="space-y-1">
              {[...task.history].reverse().map((h) => (
                <li key={h.id} className="slds-text-3" style={{ color: sldsDefault }}>
                  <span style={{ color: sldsWeak }}>{h.timestamp}</span>
                  {" · "}
                  {h.author}
                  {" · "}
                  {h.field}: {h.oldValue || "—"} → {h.newValue}
                </li>
              ))}
            </ul>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={status === task.status}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

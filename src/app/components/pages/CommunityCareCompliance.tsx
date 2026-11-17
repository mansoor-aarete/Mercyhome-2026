// Community Care → Compliance & Auditing ("Community care 001"). One place
// to see outstanding compliance items across ALL Community Care members and
// create follow-up Tasks. Assembled from existing pieces only: My Members'
// KPI card markup, the Program dashboard panels (SectionCard, RecordTable,
// SnapshotHeaderAction, EmptyState, MasonryGrid, read-only record view) and
// the shared Community Care New Task dialog / task store.

import { useState } from "react"
import { FileText, Network, Plus, Users } from "@/app/lib/lucide-icons"
import { CalendarClock, CalendarX, ClipboardCheck } from "lucide-react"
import { Button } from "../ui/button"
import { Badge } from "../ui/badge"
import { Checkbox } from "../ui/checkbox"
import { EmptyState } from "../ui/empty-state"
import { MasonryGrid, MasonryItem } from "../ui/masonry-grid"
import { OverflowList } from "../ui/overflow-list"
import { TableCell, TableRow } from "../ui/table"
import type { Connection } from "../admissions/ConnectionFormDialog"
import {
  RecordTable,
  RecordViewDialog,
  SectionCard,
  SnapshotHeaderAction,
  cellClass,
  formatTimestamp,
  useSnapshot,
  type RecordView,
} from "../dashboard/DashboardPanels"
import {
  STAT_CARD_CLASS,
  StatCardContent,
  card,
  getUnfinalizedCommunityCareConnections,
  MEMBER_ROWS,
} from "./CommunityCareMemberPage"
import { connectionMember } from "./useCommunityCareConnectionFilters"
import { CommunityCareNewTaskDialog } from "./CommunityCareNewTaskDialog"
import {
  getCommunityCareConsentsForCompliance,
  type ComplianceConsent,
} from "../../data/communityCareConsentData"
import { ssmDueRows, type SsmDueRow } from "../../data/communityCareSsmData"
import { PL_STAFF } from "../../data/communityCareTaskStore"
import { connectionSubType } from "../../lib/connectionSubType"

const sldsDefault = "var(--slds-g-color-text-default)"

/** "CN-<digits of the record id>", e.g. mock-cc-3 → CN-3. */
const connectionLabel = (c: Connection) =>
  `CN-${String(c.id).replace(/\D/g, "") || c.id}`
const typeLabel = (t: string) =>
  t === "Community Care File Request" ? "File Request" : t
/** MM/DD/YYYY + "h:mm AM/PM" → Date (for the dashboard timestamp format). */
function startedAt(c: Connection): Date {
  const [m, d, y] = (c.startDate || "").split("/").map(Number)
  const t = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(c.startTime || "")
  const h = t ? (Number(t[1]) % 12) + (t[3].toUpperCase() === "PM" ? 12 : 0) : 0
  return new Date(y, (m || 1) - 1, d || 1, h, t ? Number(t[2]) : 0)
}
const organizerOf = (c: Connection) =>
  ((c as { participantList?: { participant: string; role?: string; isOrganizer?: boolean }[] })
    .participantList ?? []
  ).find((p) => p.isOrganizer || p.role === "Organizer")?.participant || "—"
/** Row New Task subject: "<Type>[ – <Subtype>] – <date MM/DD/YYYY>". */
const connectionTaskSubject = (c: Connection) => {
  const sub = connectionSubType(c.type)
  return [typeLabel(c.type), sub === "—" ? "" : sub, c.startDate]
    .filter(Boolean)
    .join(" – ")
}
/** The organizer when they are an Assigned To option, else blank. */
const connectionTaskAssignee = (c: Connection) => {
  const organizer = organizerOf(c)
  return (PL_STAFF as readonly string[]).includes(organizer) ? organizer : ""
}
const ssmMembers = () =>
  MEMBER_ROWS.map((r) => ({
    label: `${r.name} (${r.relationship})`,
    name: r.name,
  }))
const ssmBadge: Record<SsmDueRow["status"], "error" | "warning" | "neutral"> = {
  Overdue: "error",
  "Due soon": "warning",
  "Never completed": "neutral",
}
const consentStatus = (c: ComplianceConsent) =>
  c.expired
    ? "Expired"
    : `Expiring in ${c.daysUntilExpiration} day${c.daysUntilExpiration === 1 ? "" : "s"}`

/** Select-all checkbox state, same pattern as the other selectable tables. */
const allState = (selected: Set<string>, ids: string[]) =>
  ids.length > 0 && ids.every((id) => selected.has(id))
    ? true
    : ids.some((id) => selected.has(id))
      ? ("indeterminate" as const)
      : false

export function CommunityCareCompliance() {
  // Snapshot data with "Last updated" + Refresh, like the Program dashboard.
  const connections = useSnapshot(getUnfinalizedCommunityCareConnections, 0)
  const consents = useSnapshot(() => getCommunityCareConsentsForCompliance(), 0)
  const ssm = useSnapshot(() => ssmDueRows(ssmMembers()), 0)
  const expiredCount = consents.data.filter((c) => c.expired).length
  const expiringCount = consents.data.length - expiredCount

  // KPI card filter (toggle, one at a time): limits the panels below.
  type KpiFilter = "connections" | "expiring" | "expired" | "ssm"
  const [kpiFilter, setKpiFilter] = useState<KpiFilter | null>(null)
  const showConnections = kpiFilter === null || kpiFilter === "connections"
  const showConsents =
    kpiFilter === null || kpiFilter === "expiring" || kpiFilter === "expired"
  const showSsm = kpiFilter === null || kpiFilter === "ssm"
  const shownConsents = consents.data.filter((c) =>
    kpiFilter === "expiring"
      ? !c.expired
      : kpiFilter === "expired"
        ? c.expired
        : true,
  )

  const [recordView, setRecordView] = useState<RecordView | null>(null)
  const [selectedConnections, setSelectedConnections] = useState<Set<string>>(
    new Set(),
  )
  const [selectedConsents, setSelectedConsents] = useState<Set<string>>(
    new Set(),
  )
  // New Task dialog: empty (+ New Task), prefilled (Create Task) or from a
  // row's New Task action (Related To hidden, optional Assigned To).
  const [task, setTask] = useState<{
    subject: string
    relatedTo: string
    from: "connections" | "consents" | "row" | null
    assignedTo?: string
  } | null>(null)
  const openRowTask = (subject: string, assignedTo?: string) =>
    setTask({ subject, relatedTo: "", from: "row", assignedTo })

  const toggle =
    (set: React.Dispatch<React.SetStateAction<Set<string>>>) =>
    (id: string, on: boolean) =>
      set((prev) => {
        const next = new Set(prev)
        if (on) next.add(id)
        else next.delete(id)
        return next
      })
  const toggleConnection = toggle(setSelectedConnections)
  const toggleConsent = toggle(setSelectedConsents)

  const connectionIds = connections.data.map((c) => String(c.id))
  const consentIds = shownConsents.map((c) => c.id)

  const createConnectionsTask = () => {
    const picked = connections.data.filter((c) =>
      selectedConnections.has(String(c.id)),
    )
    setTask({
      subject: `Finalize ${picked.length} Connection(s)`,
      relatedTo: picked.map(connectionLabel).join(", "),
      from: "connections",
    })
  }
  const createConsentsTask = () => {
    const picked = shownConsents.filter((c) => selectedConsents.has(c.id))
    setTask({
      subject: `Renew ${picked.length} Consent(s)`,
      relatedTo: Array.from(new Set(picked.map((c) => c.memberName))).join(", "),
      from: "consents",
    })
  }

  const stats: {
    filter: KpiFilter
    label: string
    value: number
    icon: React.ElementType
    bg: string
    fg: string
  }[] = [
    {
      filter: "connections",
      label: "UNFINALIZED CONNECTIONS",
      value: connections.data.length,
      icon: Network,
      bg: "#f3e8ff",
      fg: "#9333ea",
    },
    {
      filter: "expiring",
      label: "CONSENTS EXPIRING ≤ 30 DAYS",
      value: expiringCount,
      icon: CalendarClock,
      bg: "#fef3c7",
      fg: "#d97706",
    },
    {
      filter: "expired",
      label: "EXPIRED CONSENTS",
      value: expiredCount,
      icon: CalendarX,
      bg: "#fce4ec",
      fg: "#A82031",
    },
    {
      filter: "ssm",
      label: "SSM DUE ≤ 30 DAYS",
      value: ssm.data.length,
      icon: ClipboardCheck,
      bg: "var(--slds-g-color-background-success-lighter)",
      fg: "var(--slds-g-color-text-success)",
    },
  ]

  return (
    <div className="space-y-6">
      {/* + New Task — same button as My Tasks. */}
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => setTask({ subject: "", relatedTo: "", from: null })}
        >
          <Plus aria-hidden="true" />
          New Task
        </Button>
      </div>

      {/* KPI cards — My Members STATS markup. Each is a toggle filter, same
          pattern as My Members' Upcoming Birthdays card (aria-pressed, brand
          border when on, focus ring); one active at a time. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map(({ filter, ...s }) => {
          const on = kpiFilter === filter
          return (
            <button
              key={s.label}
              type="button"
              aria-pressed={on}
              title={on ? "Show all compliance items" : `Show only ${s.label.toLowerCase()}`}
              onClick={() => {
                setKpiFilter(on ? null : filter)
                // Rows hidden by the filter can't stay selected.
                setSelectedConsents(new Set())
                if (filter !== "connections" || on) setSelectedConnections(new Set())
              }}
              className={`${STAT_CARD_CLASS} text-left w-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
              style={
                on
                  ? { ...card, border: "1px solid #145F33", boxShadow: "inset 0 0 0 1px #145F33" }
                  : card
              }
            >
              <StatCardContent {...s} />
            </button>
          )
        })}
      </div>

      <MasonryGrid minColumnWidth={440} maxColumns={kpiFilter ? 1 : 2} gap={16}>
        {/* Panel A — Unfinalized Connections */}
        {showConnections && (
        <MasonryItem column={1}>
          <SectionCard
            title="Unfinalized Connections"
            headerAction={
              <div className="flex items-center gap-3 flex-wrap justify-end">
                {selectedConnections.size > 0 && (
                  <Button size="sm" onClick={createConnectionsTask}>
                    <Plus aria-hidden="true" />
                    Create Task
                  </Button>
                )}
                <SnapshotHeaderAction
                  count={connections.data.length}
                  updatedAt={connections.updatedAt}
                  onRefresh={() => {
                    connections.refresh()
                    setSelectedConnections(new Set())
                  }}
                  sectionLabel="Unfinalized Connections"
                />
              </div>
            }
          >
            {connections.data.length === 0 ? (
              <EmptyState
                icon={Users}
                tone="success"
                title="No unfinalized connections"
                description="No Community Care connections across members are awaiting finalization."
              />
            ) : (
              <RecordTable
                headers={["CONNECTION", "SUBTYPE", "MEMBER(S)", "STARTED", "STATUS", "ORGANIZER", "ACTIONS"]}
                leadingHeader={
                  <Checkbox
                    aria-label="Select all unfinalized connections"
                    checked={allState(selectedConnections, connectionIds)}
                    onCheckedChange={(v) =>
                      setSelectedConnections(
                        v === true ? new Set(connectionIds) : new Set(),
                      )
                    }
                  />
                }
              >
                {connections.data.map((c) => {
                  const id = String(c.id)
                  const label = connectionLabel(c)
                  const members = connectionMember(c)
                  return (
                    <TableRow key={id}>
                      <TableCell className="px-3 py-2.5 w-10">
                        <Checkbox
                          aria-label={`Select ${label}`}
                          checked={selectedConnections.has(id)}
                          onCheckedChange={(v) => toggleConnection(id, v === true)}
                        />
                      </TableCell>
                      <TableCell className={cellClass}>
                        {/* No Connection record page exists — open the record
                            read-only in place (same viewer as the Program
                            dashboard). */}
                        <Button
                          type="button"
                          variant="link-info"
                          size="sm"
                          onClick={() =>
                            setRecordView({
                              title: `Connection ${label}`,
                              description: "Connection record",
                              fields: [
                                { label: "MEMBER(S)", value: members || "—" },
                                { label: "TYPE", value: typeLabel(c.type) },
                                {
                                  label: "STARTED",
                                  value: formatTimestamp(startedAt(c)),
                                },
                                {
                                  label: "STATUS",
                                  value: (
                                    <Badge variant="neutral">{c.status}</Badge>
                                  ),
                                },
                                { label: "ORGANIZER", value: organizerOf(c) },
                                { label: "LOCATION", value: c.location || "—" },
                              ],
                            })
                          }
                        >
                          {typeLabel(c.type)}
                        </Button>
                      </TableCell>
                      <TableCell className={cellClass} style={{ color: sldsDefault }}>
                        {connectionSubType(c.type)}
                      </TableCell>
                      <TableCell className={cellClass} style={{ color: sldsDefault }}>
                        <OverflowList
                          maxVisible={1}
                          label="Members"
                          items={members.split(", ").filter(Boolean)}
                        />
                      </TableCell>
                      <TableCell className={cellClass} style={{ color: sldsDefault }}>
                        {formatTimestamp(startedAt(c))}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge variant="neutral">{c.status}</Badge>
                      </TableCell>
                      <TableCell className={cellClass} style={{ color: sldsDefault }}>
                        {organizerOf(c)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`New task for ${typeLabel(c.type)} ${label}`}
                          onClick={() =>
                            openRowTask(
                              connectionTaskSubject(c),
                              connectionTaskAssignee(c),
                            )
                          }
                        >
                          <Plus aria-hidden="true" />
                          New Task
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </RecordTable>
            )}
          </SectionCard>
        </MasonryItem>
        )}

        {/* Panel B — Consents Expiring Within 30 Days */}
        {showConsents && (
        <MasonryItem column={kpiFilter ? 1 : 2}>
          <SectionCard
            title={
              kpiFilter === "expired"
                ? "Expired Consents"
                : kpiFilter === "expiring"
                  ? "Consents Expiring Within 30 Days (not yet expired)"
                  : "Consents Expiring Within 30 Days"
            }
            headerAction={
              <div className="flex items-center gap-3 flex-wrap justify-end">
                {selectedConsents.size > 0 && (
                  <Button size="sm" onClick={createConsentsTask}>
                    <Plus aria-hidden="true" />
                    Create Task
                  </Button>
                )}
                <SnapshotHeaderAction
                  count={shownConsents.length}
                  updatedAt={consents.updatedAt}
                  onRefresh={() => {
                    consents.refresh()
                    setSelectedConsents(new Set())
                  }}
                  sectionLabel="Consents Expiring Within 30 Days"
                />
              </div>
            }
          >
            {shownConsents.length === 0 ? (
              <EmptyState
                icon={FileText}
                tone="success"
                title={kpiFilter === "expired" ? "No expired consents" : "No consents expiring"}
                description="No Community Care member consents are expired or expiring in the next 30 days."
              />
            ) : (
              <RecordTable
                headers={["MEMBER", "CONSENT", "EXPIRATION DATE", "STATUS", "ACTIONS"]}
                leadingHeader={
                  <Checkbox
                    aria-label="Select all expiring consents"
                    checked={allState(selectedConsents, consentIds)}
                    onCheckedChange={(v) =>
                      setSelectedConsents(
                        v === true ? new Set(consentIds) : new Set(),
                      )
                    }
                  />
                }
              >
                {shownConsents.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="px-3 py-2.5 w-10">
                      <Checkbox
                        aria-label={`Select ${c.consentType} for ${c.memberName}`}
                        checked={selectedConsents.has(c.id)}
                        onCheckedChange={(v) => toggleConsent(c.id, v === true)}
                      />
                    </TableCell>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {c.memberName}
                    </TableCell>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {c.consentType}
                    </TableCell>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {c.expirationDate}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge variant={c.expired ? "error" : "warning"}>
                        {consentStatus(c)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`New task for ${c.consentType} – ${c.memberName}`}
                        onClick={() =>
                          openRowTask(`${c.consentType} – ${c.memberName}`)
                        }
                      >
                        <Plus aria-hidden="true" />
                        New Task
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </RecordTable>
            )}
          </SectionCard>
        </MasonryItem>
        )}

        {/* Panel C — SSM Due Within 30 Days (SSM every 6 months) */}
        {showSsm && (
        <MasonryItem column={1}>
          <SectionCard
            title="SSM Due Within 30 Days"
            headerAction={
              <SnapshotHeaderAction
                count={ssm.data.length}
                updatedAt={ssm.updatedAt}
                onRefresh={ssm.refresh}
                sectionLabel="SSM Due Within 30 Days"
              />
            }
          >
            {ssm.data.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                tone="success"
                title="No SSMs due"
                description="Every member's Self Sufficiency Matrix is current for the next 30 days."
              />
            ) : (
              <RecordTable
                headers={["MEMBER", "LAST SSM", "DUE DATE", "STATUS", "ACTIONS"]}
              >
                {ssm.data.map((r) => (
                  <TableRow key={r.memberLabel}>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {r.memberName}
                    </TableCell>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {r.lastSsm || "—"}
                    </TableCell>
                    <TableCell className={cellClass} style={{ color: sldsDefault }}>
                      {r.dueDate || "—"}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge variant={ssmBadge[r.status]}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`New task for SSM due – ${r.memberName}`}
                        onClick={() => openRowTask(`SSM due – ${r.memberName}`)}
                      >
                        <Plus aria-hidden="true" />
                        New Task
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </RecordTable>
            )}
          </SectionCard>
        </MasonryItem>
        )}
      </MasonryGrid>

      <RecordViewDialog
        recordView={recordView}
        onClose={() => setRecordView(null)}
      />

      {/* Shared New Task dialog — saves into the task store (My Tasks). */}
      <CommunityCareNewTaskDialog
        open={task !== null}
        onOpenChange={(open) => {
          if (!open) setTask(null)
        }}
        initialSubject={task?.subject ?? ""}
        initialRelatedTo={task?.relatedTo ?? ""}
        initialAssignedTo={task?.assignedTo}
        hideRelatedTo={task?.from === "row"}
        onCreated={() => {
          if (task?.from === "connections") setSelectedConnections(new Set())
          if (task?.from === "consents") setSelectedConsents(new Set())
        }}
      />
    </div>
  )
}

// Community Care module landing page (Chunk 2): a read-only directory of the
// existing Constituents that are an Individual with the explicit
// "Community Care Member" role, in every status. It is not the full
// engaged-member population or a staff caseload: membership is never
// inferred from Community Needs, and nothing here creates or edits records.
// Data comes from the same sources the Constituents page reads
// (CONSTITUENTS, communityNeedsStore); names open /constituents/:id.
// Add Connection (Community care 001) opens the My Members connection
// dialog with the table's filtered members as participants.

import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import {
  ArrowRightLeft,
  BookUser,
  ListChecks,
  RefreshCw,
  RotateCcw,
} from "@/app/lib/lucide-icons"
import { ColumnFilter } from "../ui/column-filter"
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react"
import { Tabs, TabsContent } from "../ui/tabs"
import { TableToolbar } from "../ui/table-toolbar"
import {
  COMMUNITY_CARE_CONNECTION_TYPES,
  CommunityCareMemberPage,
  CommunityCareViewingSelect,
  getMemberConnections,
  memberRowEmail,
  MY_MEMBERS_PAGE_MEMBER_ID,
  saveMemberConnections,
} from "./CommunityCareMemberPage"
import {
  ConnectionFormDialog,
  type Connection,
} from "../admissions/ConnectionFormDialog"
import { CommunityCareMyTasks } from "./CommunityCareMyTasks"
import { CommunityCareCompliance } from "./CommunityCareCompliance"
import { CommunityCareTeam } from "./CommunityCareTeam"
import { CommunityCareTransitioning } from "./CommunityCareTransitioning"
import { CommunityCareReadmissions } from "./CommunityCareReadmissions"
import {
  DEFAULT_READMISSION_ROLE,
  ReadmissionViewingAsSelect,
  type ReadmissionRole,
} from "../admissions/ReadmissionRequestsTable"
import { UsersRound } from "lucide-react"
import { ReadmissionChip } from "../admissions/ReadmitFlag"
import { useIsMobile } from "../ui/use-mobile"
import {
  MobileCardList,
  MobileFilterSheet,
  MobilePager,
  MobileRecordCard,
} from "./CommunityCareMobileList"
import { Button } from "../ui/button"
import { Badge } from "../ui/badge"
import { Input } from "../ui/input"
import { OverflowList } from "../ui/overflow-list"
import { EmptyState } from "../ui/empty-state"
import { PaginationInfo, PaginationPageLabel } from "../ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"
import {
  CONSTITUENTS,
  getConstituentStatus,
  hasRole,
} from "../../data/mockConstituents"
import { formatMdy } from "../../lib/dateFormat"
import {
  activeRelationshipsFor,
  lastFinalizedConnectionFor,
  qualifiesForCommunityCare,
} from "../../lib/communityCareEngagement"
import { CURRENT_COMMUNITY_CARE_STAFF_ID } from "../../data/communityCareTeam"
import { MEMBER_ROWS } from "../../data/communityCareMemberRows"
// Brings constituents created from Mentor Applications into CONSTITUENTS,
// exactly as the Constituents page does (side-effect import).
import "../../data/ffMentorApplicationStore"
import {
  distinctNeeds,
  useAllCommunityCare,
} from "../../data/communityNeedsStore"

const PAGE_SIZE = 12
// The page member whose My Members view this page embeds; Add Connection
// saves into the same connection list.
const MY_MEMBERS_PAGE_ID = MY_MEMBERS_PAGE_MEMBER_ID

// Engaged rule (active relationship, or a finalized Connection in the last
// 180 days): lib/communityCareEngagement.ts, shared with the Re-Admittance
// Request form (US 20445).
// DOB column (Community care 001), MM/DD/YYYY as in My Members. Uses the
// record's own DOB when it has one (mentor-created records), then the My
// Members row's DOB (US 20512, linked by constituentId); otherwise a
// stable mock derived from the id, like the other mocks on this page.
function dobFor(c: { id: number; mentorDetails?: { dob: string } }): string {
  if (c.mentorDetails?.dob) return c.mentorDetails.dob
  const memberRowDob = MEMBER_ROWS.find((r) => r.constituentId === c.id)?.dob
  if (memberRowDob) return memberRowDob
  const pad = (n: number) => String(n).padStart(2, "0")
  const month = ((c.id * 7) % 12) + 1
  const day = ((c.id * 13) % 28) + 1
  const year = 1970 + ((c.id * 17) % 30)
  return `${pad(month)}/${pad(day)}/${year}`
}

// Column header filters on the member table (Community care 001).
const FILTER_KEYS = [
  "name",
  "need",
  "relationship",
  "status",
  "engaged",
  "dob",
] as const
type FilterKey = (typeof FILTER_KEYS)[number]
type ColumnFilters = Partial<Record<FilterKey, string[]>>
/** Column names, as in the table header (phones' Filters sheet). */
const FILTER_LABELS: Record<FilterKey, string> = {
  name: "Name",
  need: "Community Need",
  relationship: "Active Relationship",
  status: "Status",
  engaged: "Engaged",
  dob: "DOB",
}
/** Blank cell value in a column filter (shared ColumnFilter convention). */
const BLANK = "—"
/** MM/DD/YYYY → YYYYMMDD, so dates sort chronologically. */
const mdyKey = (d: string) => d.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3$1$2")

// Data Table cell spec from the Mercy Home design system.
const dsCell = "px-4 py-2.5 text-[13px]"
const dsMeta: React.CSSProperties = { color: "var(--slds-g-color-text-weak)" }
const COMMUNITY_CARE_MEMBER_ROLE = "Community Care Member"

export type CommunityCareView =
  | "community-care"
  | "my-members"
  | "compliance"
  | "team"
  | "transitioning"
  | "readmissions"
  | "my-tasks"

export function CommunityCarePage({
  view = "community-care",
}: {
  view?: CommunityCareView
}) {
  const navigate = useNavigate()
  // Phones (< md): the members table re-stacks as Card rows (same data,
  // order and pagination); desktop/tablet render the table unchanged.
  const isMobile = useIsMobile()
  const communityCare = useAllCommunityCare()
  const [searchTerm, setSearchTerm] = useState("")
  // US 20293: the supervisor "Viewing" selection lives in the page header
  // (main level) and scopes the whole My Members tab, side panel included.
  const [viewingStaffId, setViewingStaffId] = useState(
    CURRENT_COMMUNITY_CARE_STAFF_ID,
  )
  // US 20445: prototype "Viewing as" role on Readmissions (UI-level only).
  const [readmissionRole, setReadmissionRole] = useState<ReadmissionRole>(
    DEFAULT_READMISSION_ROLE,
  )
  const [page, setPage] = useState(1)
  // Column header filters (Community care 001, ui/column-filter). Status
  // starts on Active, as the old Status dropdown did; empty = no filter.
  const [colFilters, setColFilters] = useState<ColumnFilters>({
    status: ["Active"],
  })
  const setColumnFilter = (key: FilterKey, value: string[]) =>
    setColFilters((prev) => ({ ...prev, [key]: value }))
  const needsFor = (id: number) => {
    const record = communityCare[String(id)]
    return record ? distinctNeeds(record) : []
  }

  // Add Connection (Community care 001): the same dialog as My Members' Add
  // Connection, with no member picker; every member matching the current
  // filters + search (all pages) is added as a participant. Saved into My
  // Members' connection list.
  const [addConnectionOpen, setAddConnectionOpen] = useState(false)
  const [connectionMembers, setConnectionMembers] = useState<string[]>([])
  const [connections, setConnectionsState] = useState<Connection[]>([])
  const [editingConnection, setEditingConnection] =
    useState<Connection | null>(null)
  const nextParticipantId = useRef(1000)
  const getNextParticipantId = () => nextParticipantId.current++
  // Same tagging as My Members: a new connection's memberName is its
  // participants, so it lists under My Members → Connections.
  const setConnections: React.Dispatch<React.SetStateAction<Connection[]>> = (
    update,
  ) =>
    setConnectionsState((prev) => {
      const next = typeof update === "function" ? update(prev) : update
      const tagged = next.map((c) =>
        prev.some((p) => p.id === c.id)
          ? c
          : ({
              ...c,
              memberName: c.participants ?? "",
            } as Connection & { memberName: string }),
      )
      saveMemberConnections(MY_MEMBERS_PAGE_ID, tagged)
      return tagged
    })

  // Read on every render (and the page remounts on each visit), so a member
  // created through the Constituents flow shows according to that source.
  const members = CONSTITUENTS.filter(
    (c) =>
      c.type === "Individual" &&
      // Community Care Member only, or Youth + Community Care Member.
      // Youth-only constituents are not listed.
      hasRole(c, COMMUNITY_CARE_MEMBER_ROLE),
  )
  // Each column's values for a member; "—" stands for a blank cell (the
  // shared ColumnFilter convention). Multi-value cells match on any value.
  const columnValues = (
    c: (typeof members)[number],
  ): Record<FilterKey, string[]> => {
    const orBlank = (xs: string[]) => (xs.length ? xs : [BLANK])
    return {
      name: [c.name],
      need: orBlank(needsFor(c.id) as string[]),
      relationship: orBlank(activeRelationshipsFor(c.id)),
      status: [getConstituentStatus(c)],
      engaged: [qualifiesForCommunityCare(c.id) ? "Yes" : "No"],
      dob: [dobFor(c)],
    }
  }
  const memberValues = members.map(columnValues)
  const distinct = (key: FilterKey) => {
    const values = Array.from(new Set(memberValues.flatMap((v) => v[key])))
    return key === "dob"
      ? values.sort((a, b) => mdyKey(a).localeCompare(mdyKey(b)))
      : values.sort((a, b) =>
          // "—" (blank) last.
          a === BLANK ? 1 : b === BLANK ? -1 : a.localeCompare(b),
        )
  }
  const query = searchTerm.trim().toLowerCase()
  const results = members.filter((c) => {
    const values = columnValues(c)
    return (
      FILTER_KEYS.every((key) => {
        const picked = colFilters[key] ?? []
        return (
          picked.length === 0 || values[key].some((v) => picked.includes(v))
        )
      }) &&
      (!query || c.name.toLowerCase().includes(query))
    )
  })

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = results.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  useEffect(() => {
    setPage(1)
  }, [searchTerm, colFilters])

  const title =
    view === "my-members"
      ? "My Members"
      : view === "my-tasks"
        ? "My Tasks"
        : view === "compliance"
          ? "Compliance & Auditing"
          : view === "team"
            ? "Community Care Team"
            : view === "transitioning"
              ? "Transitioning"
              : view === "readmissions"
                ? "Readmissions"
                : "Community Care"
  const HeaderIcon =
    view === "my-tasks"
      ? ListChecks
      : view === "my-members"
        ? BookUser
        : view === "compliance"
          ? ShieldCheck
          : view === "team"
            ? UsersRound
            : view === "transitioning"
              ? ArrowRightLeft
              : view === "readmissions"
                ? RotateCcw
                : Users

  return (
    <div
      className="flex flex-col h-full"
      style={{ backgroundColor: "var(--slds-g-color-background-alt-2)" }}
    >
      {/* Page header — same pattern as Friends First Applications. */}
      <div
        className="px-4 sm:px-6 py-2"
        style={{
          backgroundColor: "var(--slds-g-color-background-alt-2)",
          borderBottom: "1px solid var(--slds-g-color-border-base-1)",
          boxShadow: "var(--slds-g-shadow-1)",
        }}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* Phones, My Members and Readmissions: title + refresh on the
              first row, the Viewing select full width below (the group's
              children join the header row via display: contents). */}
          <div
            className={`flex items-center gap-3${
              view === "my-members" || view === "readmissions"
                ? " max-md:contents"
                : ""
            }`}
          >
            <div
              className="h-9 w-9 flex items-center justify-center text-white"
              style={{
                borderRadius: "var(--slds-c-card-radius-border)",
                backgroundColor: "var(--color-brand-primary)",
                boxShadow: "var(--slds-g-shadow-1)",
              }}
            >
              <HeaderIcon className="h-5 w-5" />
            </div>
            <div className="max-md:mr-auto max-md:min-w-0">
              <div
                className="text-[11px] leading-[14px] font-medium uppercase tracking-wide"
                style={{ color: "var(--slds-g-color-text-weak)" }}
              >
                Dashboard
              </div>
              <h1
                className="text-[22px] leading-7 font-medium tracking-tight"
                style={{ color: "var(--slds-g-color-text-default)" }}
              >
                {title}
              </h1>
            </div>
            {view === "my-members" && (
              <div className="ml-3 max-md:ml-0 max-md:w-full max-md:order-last">
                <CommunityCareViewingSelect
                  value={viewingStaffId}
                  onChange={setViewingStaffId}
                />
              </div>
            )}
            {view === "readmissions" && (
              <div className="ml-3 max-md:ml-0 max-md:w-full max-md:order-last">
                <ReadmissionViewingAsSelect
                  value={readmissionRole}
                  onChange={setReadmissionRole}
                />
              </div>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 max-md:shrink-0 max-md:relative max-md:before:absolute max-md:before:-inset-1.5 max-md:before:content-['']"
            style={{ backgroundColor: "white", borderRadius: "50%" }}
            onClick={() => window.location.reload()}
            aria-label={`Refresh ${title}`}
            title="Refresh"
          >
            <RefreshCw
              className="h-4 w-4"
              style={{ color: "var(--slds-g-color-text-default)" }}
            />
          </Button>
        </div>
      </div>

      <div
        className={`flex-1 min-h-0 overflow-y-auto pb-16 ${
          view === "my-members" ? "!pb-0 overflow-hidden" : "px-4 sm:px-6 pt-4"
        }`}
      >
        <Tabs
          value={view}
          className={view === "my-members" ? "h-full" : undefined}
        >
          <TabsContent value="my-members" className="mt-0 h-full">
            {/* Same working sections, dialogs and filters as the member page. */}
            <CommunityCareMemberPage
              embedded
              memberId={MY_MEMBERS_PAGE_ID}
              viewingStaffId={viewingStaffId}
            />
          </TabsContent>
          <TabsContent value="compliance" className="mt-0">
            <CommunityCareCompliance />
          </TabsContent>
          <TabsContent value="team" className="mt-0">
            <CommunityCareTeam />
          </TabsContent>
          <TabsContent value="transitioning" className="mt-0">
            <CommunityCareTransitioning />
          </TabsContent>
          <TabsContent value="readmissions" className="mt-0">
            <CommunityCareReadmissions role={readmissionRole} />
          </TabsContent>
          <TabsContent value="my-tasks" className="mt-0">
            <CommunityCareMyTasks />
          </TabsContent>
          <TabsContent value="community-care" className="mt-0">
            <section
              aria-label="Community Care Members"
              className="overflow-hidden"
              style={{
                border: "1px solid var(--slds-g-color-border-base-1)",
                borderRadius: "var(--slds-c-card-radius-border)",
                backgroundColor: "var(--slds-g-color-background-base)",
              }}
            >
              <TableToolbar
                live
                title="Community Care Members"
                count={results.length}
              >
                <div className="relative w-full sm:w-64">
                  <Search
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
                    style={{ color: "var(--slds-g-color-text-weak)" }}
                  />
                  <Input
                    aria-label="Search members by name"
                    placeholder="Search by name"
                    className="pl-9 pr-9 h-9 w-full text-[13px] max-md:h-11"
                    surface="base"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 z-10 max-md:right-0 max-md:size-11 max-md:flex max-md:items-center max-md:justify-center"
                      style={{ color: "var(--slds-g-color-text-weak)" }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* Phones: the header funnel filters, behind one button. */}
                {isMobile && (
                  <MobileFilterSheet
                    filters={FILTER_KEYS.map((key) => ({
                      key,
                      label: FILTER_LABELS[key],
                      options: distinct(key),
                      value: colFilters[key] ?? [],
                      onValueChange: (v: string[]) => setColumnFilter(key, v),
                    }))}
                  />
                )}
                {/* Same button as My Members' Add Connection. */}
                <Button
                  className="max-md:w-full max-md:h-11"
                  onClick={() => {
                    setConnectionsState(getMemberConnections(MY_MEMBERS_PAGE_ID))
                    setEditingConnection(null)
                    setConnectionMembers(results.map((c) => c.name))
                    setAddConnectionOpen(true)
                  }}
                >
                  <Plus aria-hidden="true" />
                  Add Connection
                </Button>
              </TableToolbar>

              {results.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={members.length === 0 ? Users : Search}
                    title={
                      members.length === 0
                        ? "No Community Care members found"
                        : "No members match your search or filters"
                    }
                    description={
                      members.length === 0
                        ? "No constituents currently have the Community Care Member role."
                        : undefined
                    }
                    actionLabel={
                      members.length === 0 ? undefined : "Clear filters"
                    }
                    actionVariant="outline"
                    onAction={
                      members.length === 0
                        ? undefined
                        : () => {
                            setSearchTerm("")
                            setColFilters({})
                          }
                    }
                    className="py-6"
                  />
                </div>
              ) : isMobile ? (
                // Phones: the same page of rows as Card rows; same order,
                // same name link, columns re-stacked.
                <>
                  <MobileCardList label="Community Care Members">
                    {pageRows.map((c) => {
                      const engaged = qualifiesForCommunityCare(c.id)
                      const status = getConstituentStatus(c)
                      const relationships = activeRelationshipsFor(c.id)
                      return (
                        <MobileRecordCard
                          key={c.id}
                          title={
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/constituents/${c.id}`, {
                                    state: {
                                      backTo: "/community-care",
                                      backLabel: "Community Care",
                                    },
                                  })
                                }
                                className="min-h-11 text-left font-medium break-words hover:underline focus-visible:underline outline-none"
                                style={{
                                  color: "var(--color-link-blue)",
                                  fontSize: "inherit",
                                }}
                                title={`View profile for ${c.name}`}
                              >
                                {c.name}
                              </button>
                              {/* BA feedback 12/07: Readmission Requested / Readmit. */}
                              <span className="ml-2 inline-flex align-middle">
                                <ReadmissionChip youthId={c.id} />
                              </span>
                            </>
                          }
                          badges={[c.role, ...(c.additionalRoles ?? [])].map(
                            (r) => (
                              <Badge
                                key={r}
                                variant="outline"
                                className="rounded-full font-medium"
                              >
                                {r}
                              </Badge>
                            ),
                          )}
                          fields={[
                            [
                              "Status",
                              <Badge
                                variant={
                                  status === "Active" ? "success" : "neutral"
                                }
                                bordered
                              >
                                {status}
                              </Badge>,
                            ],
                            [
                              "Engaged",
                              <Badge
                                variant={engaged ? "success" : "error"}
                                bordered
                              >
                                {engaged ? "Yes" : "No"}
                              </Badge>,
                            ],
                            [
                              "Community Need",
                              needsFor(c.id).join(", ") || "—",
                            ],
                          ]}
                          moreFields={[
                            [
                              "Active Relationship",
                              relationships.length > 0
                                ? relationships.join(", ")
                                : `${
                                    engaged
                                      ? "Connection attended "
                                      : "None · last Connection "
                                  }${formatMdy(lastFinalizedConnectionFor(c.id))}`,
                            ],
                            ["DOB", dobFor(c)],
                            ["Last Updated", formatMdy(new Date(c.lastUpdated))],
                          ]}
                        />
                      )
                    })}
                  </MobileCardList>
                  {totalPages > 1 && (
                    <MobilePager
                      page={safePage}
                      totalPages={totalPages}
                      onPrevious={() => setPage((p) => Math.max(1, p - 1))}
                      onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
                    />
                  )}
                </>
              ) : (
                <>
                  {/* Mercy Home DS — Component Patterns > Data Table:
                      slds header (11px uppercase), 13px cells with
                      10px/16px padding, link cell #005EA2/500, meta cells
                      text-weak, bordered status badges. */}
                  <Table className="table-fixed" style={{ minWidth: "980px" }}>
                    <TableHeader>
                      <TableRow hoverable={false}>
                        {([
                          ["Name", "w-[14%]", "name"],
                          ["Role", "w-[13%]", null],
                          ["Community Need", "w-[15%]", "need"],
                          ["Active Relationship", "w-[20%]", "relationship"],
                          ["Status", "w-[9%]", "status"],
                          ["Engaged", "w-[9%]", "engaged"],
                          ["DOB", "w-[9%]", "dob"],
                          ["Last Updated", "w-[11%]", null],
                        ] as const).map(([h, w, key]) => (
                          <TableHead key={h} variant="slds" className={w}>
                            {key ? (
                              <div className="inline-flex items-center gap-1">
                                {h}
                                <ColumnFilter
                                  label={h}
                                  options={distinct(key)}
                                  value={colFilters[key] ?? []}
                                  onValueChange={(v) =>
                                    setColumnFilter(key, v)
                                  }
                                />
                              </div>
                            ) : (
                              h
                            )}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pageRows.map((c) => {
                        return (
                          <TableRow
                            key={c.id}
                            className="border-[var(--slds-g-color-border-base-1)]"
                          >
                            <TableCell wrap className={dsCell}>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/constituents/${c.id}`, {
                                    state: {
                                      backTo: "/community-care",
                                      backLabel: "Community Care",
                                    },
                                  })
                                }
                                className="text-left font-medium hover:underline focus-visible:underline outline-none"
                                style={{
                                  color: "var(--color-link-blue)",
                                  fontSize: "inherit",
                                }}
                                title={`View profile for ${c.name}`}
                              >
                                {c.name}
                              </button>
                              {/* BA feedback 12/07: Readmission Requested / Readmit. */}
                              <span className="ml-2 inline-flex align-middle">
                                <ReadmissionChip youthId={c.id} />
                              </span>
                            </TableCell>
                            <TableCell wrap className={dsCell} style={dsMeta}>
                              {[c.role, ...(c.additionalRoles ?? [])].join(
                                ", ",
                              )}
                            </TableCell>
                            <TableCell
                              className={`${dsCell} overflow-hidden`}
                              style={dsMeta}
                            >
                              <OverflowList
                                items={needsFor(c.id)}
                                label="Community Needs"
                              />
                            </TableCell>
                            <TableCell
                              className={`${dsCell} overflow-hidden`}
                              style={dsMeta}
                            >
                              {activeRelationshipsFor(c.id).length > 0 ? (
                                <OverflowList
                                  items={activeRelationshipsFor(c.id)}
                                  label="Active Relationships"
                                />
                              ) : (
                                <span
                                  className="block truncate"
                                  title={
                                    qualifiesForCommunityCare(c.id)
                                      ? "No active relationship — engaged through a finalized Connection in the last 180 days"
                                      : "No active relationship and no finalized Connection in the last 180 days"
                                  }
                                >
                                  {qualifiesForCommunityCare(c.id)
                                    ? "Connection attended "
                                    : "None · last Connection "}
                                  {formatMdy(lastFinalizedConnectionFor(c.id))}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className={dsCell}>
                              <Badge
                                variant={
                                  getConstituentStatus(c) === "Active"
                                    ? "success"
                                    : "neutral"
                                }
                                bordered
                              >
                                {getConstituentStatus(c)}
                              </Badge>
                            </TableCell>
                            <TableCell className={dsCell}>
                              {/* Engaged = has an active relationship, or a finalized Connection in the last 180 days. */}
                              <Badge
                                variant={
                                  qualifiesForCommunityCare(c.id)
                                    ? "success"
                                    : "error"
                                }
                                bordered
                              >
                                {qualifiesForCommunityCare(c.id) ? "Yes" : "No"}
                              </Badge>
                            </TableCell>
                            <TableCell className={dsCell} style={dsMeta}>
                              {dobFor(c)}
                            </TableCell>
                            <TableCell className={dsCell} style={dsMeta}>
                              {formatMdy(new Date(c.lastUpdated))}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-border">
                    <PaginationInfo
                      start={(safePage - 1) * PAGE_SIZE + 1}
                      end={Math.min(safePage * PAGE_SIZE, results.length)}
                      total={results.length}
                      label="records"
                    />
                    {totalPages > 1 && (
                      <div className="flex items-center gap-3">
                        <Button
                          variant="outline"
                          size="icon-xs"
                          aria-label="Previous page"
                          disabled={safePage === 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          <ChevronLeft aria-hidden="true" />
                        </Button>
                        <PaginationPageLabel
                          current={safePage}
                          total={totalPages}
                        />
                        <Button
                          variant="outline"
                          size="icon-xs"
                          aria-label="Next page"
                          disabled={safePage === totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                        >
                          <ChevronRight aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          </TabsContent>
        </Tabs>
      </div>
      <ConnectionFormDialog
        isOpen={addConnectionOpen}
        onOpenChange={(open) => {
          if (!open) {
            setAddConnectionOpen(false)
            setEditingConnection(null)
          }
        }}
        editingConnection={editingConnection}
        setEditingConnection={setEditingConnection}
        connections={connections}
        setConnections={setConnections}
        getNextParticipantId={getNextParticipantId}
        communityCareMemberContext
        participantEmailFallback={memberRowEmail}
        typeOptionsOverride={COMMUNITY_CARE_CONNECTION_TYPES}
        newConnectionTitle="New Connection"
        typeOptionLabels={{ "Community Care File Request": "File Request" }}
        // The filtered table rows are the participants; no picker shown.
        memberOptions={connectionMembers}
        initialMembers={connectionMembers}
        hideMemberPicker
      />
    </div>
  )
}

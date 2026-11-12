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
import { BookUser, ListChecks, RefreshCw } from "@/app/lib/lucide-icons"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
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
  getMemberConnections,
  MY_MEMBERS_PAGE_MEMBER_ID,
  saveMemberConnections,
} from "./CommunityCareMemberPage"
import {
  ConnectionFormDialog,
  type Connection,
} from "../admissions/ConnectionFormDialog"
import { CommunityCareMyTasks } from "./CommunityCareMyTasks"
import { CommunityCareCompliance } from "./CommunityCareCompliance"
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

// Mock: members with no active relationship AND no finalized Connection in
// the last 180 days (Imani Scott, Nia Washington) — shown as Engaged: No.
const NOT_ENGAGED_IDS = new Set([9408, 9406])

// Mock: each member has at least one active relationship with a Community
// Care Staff member, in one of these four relationship types.
const CC_STAFF_RELATIONSHIPS: [string, string][] = [
  ["Housing Coordinator", "Maya Patel"],
  ["Vocation Coach", "Jordan Ellis"],
  ["Care Manager", "Rachel Nguyen"],
  ["Therapist", "Dr. Samuel Brooks"],
]
// Shuffled leading relationship for page-1 members (index into
// CC_STAFF_RELATIONSHIPS: 0 Housing Coordinator, 1 Vocation Coach,
// 2 Care Manager, 3 Therapist).
const LEADING_RELATIONSHIP: Record<number, number> = {
  9402: 0, // Aaliyah Turner — Housing Coordinator
  9405: 3, // Devin Carter — Therapist
  9406: 1, // Nia Washington — Vocation Coach
  9409: 2, // Tyler Hughes — Care Manager
  9407: 0, // Ethan Price — Housing Coordinator
  9410: 3, // Grace Kim — Therapist
  1: 2, // Emily Johnson — Care Manager
  2: 1, // Michael Rodriguez — Vocation Coach
}
function activeRelationshipsFor(id: number): string[] {
  // Mock: roughly 1 in 4 members (plus the not-engaged ones) has no active
  // staff relationship.
  if (id % 4 === 0 || NOT_ENGAGED_IDS.has(id)) return []
  const start = LEADING_RELATIONSHIP[id] ?? id % CC_STAFF_RELATIONSHIPS.length
  const count = 1 + (id % 3) // 1–3 relationships
  return Array.from({ length: count }, (_, i) => {
    const [rel, staff] =
      CC_STAFF_RELATIONSHIPS[(start + i) % CC_STAFF_RELATIONSHIPS.length]
    return `${staff} (${rel})`
  })
}

// Mock: date of the member's most recent finalized Connection they attended.
// Members with no active relationship always have one within 180 days.
const TODAY = new Date(2026, 10, 6)
const DAY_MS = 24 * 60 * 60 * 1000
function lastFinalizedConnectionFor(id: number): Date {
  if (NOT_ENGAGED_IDS.has(id))
    return new Date(TODAY.getTime() - (200 + (id % 60)) * DAY_MS)
  return new Date(TODAY.getTime() - ((id * 37) % 170) * DAY_MS)
}

/** Community Care membership rule: at least one active relationship with
 *  Community Care Staff, OR (if none) at least one finalized Connection
 *  attended in the last 180 days. */
function qualifiesForCommunityCare(id: number): boolean {
  if (activeRelationshipsFor(id).length > 0) return true
  return (
    TODAY.getTime() - lastFinalizedConnectionFor(id).getTime() <= 180 * DAY_MS
  )
}
// DOB column (Community care 001), MM/DD/YYYY as in My Members. Uses the
// record's own DOB when it has one (mentor-created records); otherwise a
// stable mock derived from the id, like the other mocks on this page.
function dobFor(c: { id: number; mentorDetails?: { dob: string } }): string {
  if (c.mentorDetails?.dob) return c.mentorDetails.dob
  const pad = (n: number) => String(n).padStart(2, "0")
  const month = ((c.id * 7) % 12) + 1
  const day = ((c.id * 13) % 28) + 1
  const year = 1970 + ((c.id * 17) % 30)
  return `${pad(month)}/${pad(day)}/${year}`
}

// Data Table cell spec from the Mercy Home design system.
const dsCell = "px-4 py-2.5 text-[13px]"
const dsMeta: React.CSSProperties = { color: "var(--slds-g-color-text-weak)" }
const COMMUNITY_CARE_MEMBER_ROLE = "Community Care Member"

export type CommunityCareView =
  | "community-care"
  | "my-members"
  | "compliance"
  | "my-tasks"

export function CommunityCarePage({
  view = "community-care",
}: {
  view?: CommunityCareView
}) {
  const navigate = useNavigate()
  const communityCare = useAllCommunityCare()
  const [searchTerm, setSearchTerm] = useState("")
  const [page, setPage] = useState(1)
  // Default to Active members; user can switch to Inactive or All.
  const [statusFilter, setStatusFilter] =
    useState<"Active" | "Inactive" | "All">("Active")
  const [titleFilter, setTitleFilter] = useState("All")
  const [relationshipFilter, setRelationshipFilter] = useState("All")
  const [engagedFilter, setEngagedFilter] = useState<"All" | "Yes" | "No">(
    "All",
  )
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
  const titleOptions = Array.from(
    new Set(members.flatMap((c) => needsFor(c.id))),
  ).sort((a, b) => a.localeCompare(b))
  // Staff the members have an active relationship with, e.g. "Maya Patel (Housing Coordinator)".
  const relationshipOptions = Array.from(
    new Set(members.flatMap((c) => activeRelationshipsFor(c.id))),
  ).sort((a, b) => a.localeCompare(b))
  const query = searchTerm.trim().toLowerCase()
  const results = members.filter(
    (c) =>
      (statusFilter === "All" || getConstituentStatus(c) === statusFilter) &&
      (titleFilter === "All" ||
        (needsFor(c.id) as string[]).includes(titleFilter)) &&
      (relationshipFilter === "All" ||
        activeRelationshipsFor(c.id).includes(relationshipFilter)) &&
      (engagedFilter === "All" ||
        qualifiesForCommunityCare(c.id) === (engagedFilter === "Yes")) &&
      (!query || c.name.toLowerCase().includes(query)),
  )

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = results.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  useEffect(() => {
    setPage(1)
  }, [searchTerm, statusFilter, titleFilter, relationshipFilter, engagedFilter])

  const title =
    view === "my-members"
      ? "My Members"
      : view === "my-tasks"
        ? "My Tasks"
        : view === "compliance"
          ? "Compliance & Auditing"
          : "Community Care"
  const HeaderIcon =
    view === "my-tasks"
      ? ListChecks
      : view === "my-members"
        ? BookUser
        : view === "compliance"
          ? ShieldCheck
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
          <div className="flex items-center gap-3">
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
            <div>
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
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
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
            <CommunityCareMemberPage embedded memberId={MY_MEMBERS_PAGE_ID} />
          </TabsContent>
          <TabsContent value="compliance" className="mt-0">
            <CommunityCareCompliance />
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
                <Select value={titleFilter} onValueChange={setTitleFilter}>
                  <SelectTrigger
                    aria-label="Filter by title"
                    className="h-9 w-full sm:w-40 text-[13px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-[260px]">
                    <SelectItem value="All">All Titles</SelectItem>
                    {titleOptions.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={relationshipFilter}
                  onValueChange={setRelationshipFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by active relationship"
                    className="h-9 w-full sm:w-52 text-[13px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-[260px]">
                    <SelectItem value="All">Relationship With: All</SelectItem>
                    {relationshipOptions.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter(v as "Active" | "Inactive" | "All")
                  }
                >
                  <SelectTrigger
                    aria-label="Filter by status"
                    className="h-9 w-full sm:w-36 text-[13px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                    <SelectItem value="All">All</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={engagedFilter}
                  onValueChange={(v) =>
                    setEngagedFilter(v as "All" | "Yes" | "No")
                  }
                >
                  <SelectTrigger
                    aria-label="Filter by engaged"
                    className="h-9 w-full sm:w-36 text-[13px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Engaged</SelectItem>
                    <SelectItem value="Yes">Engaged: Yes</SelectItem>
                    <SelectItem value="No">Engaged: No</SelectItem>
                  </SelectContent>
                </Select>
                <div className="relative w-full sm:w-64">
                  <Search
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
                    style={{ color: "var(--slds-g-color-text-weak)" }}
                  />
                  <Input
                    aria-label="Search members by name"
                    placeholder="Search by name"
                    className="pl-9 pr-9 h-9 w-full text-[13px]"
                    surface="base"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 z-10"
                      style={{ color: "var(--slds-g-color-text-weak)" }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* Same button as My Members' Add Connection. */}
                <Button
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
                            setStatusFilter("All")
                            setTitleFilter("All")
                            setRelationshipFilter("All")
                            setEngagedFilter("All")
                          }
                    }
                    className="py-6"
                  />
                </div>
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
                          ["Name", "w-[14%]"],
                          ["Role", "w-[15%]"],
                          ["Title", "w-[14%]"],
                          ["Active Relationship", "w-[21%]"],
                          ["Status", "w-[8%]"],
                          ["Engaged", "w-[8%]"],
                          ["DOB", "w-[9%]"],
                          ["Last Updated", "w-[11%]"],
                        ] as const).map(([h, w]) => (
                          <TableHead key={h} variant="slds" className={w}>
                            {h}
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
                                label="Titles"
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

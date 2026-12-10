// Re-Admittance Requests grid (US 20445) — shared by Community Care →
// Readmissions (every member's requests, Youth column, search + Status +
// Clinical Director filters) and a member profile's Readmissions tab
// (that member only, no Youth column). Same card + toolbar + table + paging
// layout as CommunityCareTransitioning. Newest first. A row opens the
// request: the current user's own Draft opens editable (Clinical Director
// only), anything else read-only. ?request=<id> opens that request.
//
// BA feedback 12/07: the Director of Admissions sees only recommended
// requests; a last "Actions" column holds Edit / Delete on the Clinical
// Director's own Drafts and "Review & Decide" for the Director of
// Admissions. "+ New Request" on a profile needs the Community Care Member
// role.

import { useEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner@2.0.3"
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Plus,
  Search,
  X,
} from "lucide-react"
import { ClipboardCheck, Pencil, Trash2 } from "@/app/lib/lucide-icons"
import { useIsMobile } from "../ui/use-mobile"
import {
  MobileCardList,
  MobilePager,
  MobileRecordCard,
} from "../pages/CommunityCareMobileList"
import {
  DECIDABLE_STATUSES,
  DIRECTOR_STATUSES,
  deleteReadmissionDraft,
  isRecommendedRequest,
  READMISSION_STATUSES,
  requestsForYouth,
  sortNewestFirst,
  useReadmissionRequests,
  visibleRequests,
  type ReadmissionRequest,
} from "../../data/readmissionRequestStore"
import { CONSTITUENTS, hasRole } from "../../data/mockConstituents"
import { CURRENT_USER_NAME } from "../../data/mockProgramsData"
import { youthName } from "../../lib/readmissions"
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
import { EmptyState } from "../ui/empty-state"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { PaginationInfo, PaginationPageLabel } from "../ui/pagination"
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
import {
  dsCell,
  dsMeta,
  READMISSION_STATUS_VARIANT,
  ReadmissionRequestDialog,
} from "./ReadmissionRequestDialog"

// ─── "Viewing as" (prototype role switch, as Projections & Waitlist) ────────

export const READMISSION_ROLES = [
  "Clinical Director of Community Care",
  "Community Care Staff",
  "Director of Admissions",
] as const
export type ReadmissionRole = (typeof READMISSION_ROLES)[number]
export const DEFAULT_READMISSION_ROLE: ReadmissionRole =
  "Clinical Director of Community Care"
/** Only the Clinical Director of Community Care creates / saves / submits. */
export const canEditReadmissions = (role: ReadmissionRole) =>
  role === "Clinical Director of Community Care"
/** Only the Director of Admissions approves / denies (US 20446). */
export const canDecideReadmissions = (role: ReadmissionRole) =>
  role === "Director of Admissions"

export function ReadmissionViewingAsSelect({
  value,
  onChange,
}: {
  value: ReadmissionRole
  onChange: (role: ReadmissionRole) => void
}) {
  return (
    <div className="flex items-center gap-2 max-md:flex-wrap">
      <Label htmlFor="readmissions-role" className="slds-text-3">
        Viewing as
      </Label>
      <Select
        value={value}
        onValueChange={(v) => onChange(v as ReadmissionRole)}
      >
        <SelectTrigger id="readmissions-role" size="sm" className="w-[260px]">
          <SelectValue placeholder="Please Select" />
        </SelectTrigger>
        <SelectContent>
          {READMISSION_ROLES.map((r) => (
            <SelectItem key={r} value={r}>
              {r}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!canEditReadmissions(value) && !canDecideReadmissions(value) && (
        <Badge variant="neutral" bordered>
          Read only
        </Badge>
      )}
    </div>
  )
}

/** The readmission flow is only for Community Care Members. */
const isCommunityCareMember = (c: (typeof CONSTITUENTS)[number]) =>
  c.type === "Individual" && hasRole(c, "Community Care Member")

/** Community Care Members, for the module tab's Youth picker. */
export function communityCareMemberOptions(): { value: string; label: string }[] {
  return CONSTITUENTS.filter(isCommunityCareMember)
    .map((c) => ({ value: String(c.id), label: c.name }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

/** True when a profile's constituent may start a request (profile tab
 *  "+ New Request"). */
export function canStartReadmission(youthId: string): boolean {
  const c = CONSTITUENTS.find((x) => String(x.id) === youthId)
  return !!c && isCommunityCareMember(c)
}

/** The requests a "Viewing as" role sees. Drafts only to their author; the
 *  Director of Admissions only recommended ones. */
export function requestsForRole(
  requests: readonly ReadmissionRequest[],
  role: ReadmissionRole,
): ReadmissionRequest[] {
  const visible = visibleRequests(requests)
  return canDecideReadmissions(role)
    ? visible.filter(isRecommendedRequest)
    : visible
}

// ─── Grid ───────────────────────────────────────────────────────────────────

const PAGE_SIZE = 12
const EMPTY = "—"
const ALL = "all"

type DialogTarget = { request: ReadmissionRequest | null }

export function ReadmissionRequestsTable({
  youthId,
  role,
}: {
  /** Profile tab: this member only (Youth column hidden). Omitted on the
   *  module tab (every member's requests). */
  youthId?: string
  role: ReadmissionRole
}) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // Phones (< md): Card rows instead of the table. Desktop is unchanged.
  const isMobile = useIsMobile()
  const read = useReadmissionRequests()
  const moduleTab = youthId === undefined
  const canEdit = canEditReadmissions(role)
  const canDecide = canDecideReadmissions(role)
  // Profile tab: only a Community Care Member's profile can start one.
  const canCreate = canEdit && (moduleTab || canStartReadmission(youthId))
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState(ALL)
  const [directorFilter, setDirectorFilter] = useState(ALL)
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<DialogTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ReadmissionRequest | null>(
    null,
  )
  const statusOptions = canDecide ? DIRECTOR_STATUSES : READMISSION_STATUSES
  // A status the new role can't see is cleared.
  useEffect(() => {
    if (statusFilter !== ALL && !statusOptions.includes(statusFilter as never))
      setStatusFilter(ALL)
  }, [statusOptions, statusFilter])

  const all = read.status === "ok" ? requestsForRole(read.requests, role) : []
  const scoped = sortNewestFirst(
    moduleTab ? all : requestsForYouth(all, youthId),
  ).map((r) => ({ request: r, name: youthName(r.youthId) }))
  const directors = Array.from(
    new Set(scoped.map((r) => r.request.submittedBy).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b))

  const query = searchTerm.trim().toLowerCase()
  const results = scoped.filter(
    ({ request, name }) =>
      (!query || name.toLowerCase().includes(query)) &&
      (statusFilter === ALL || request.status === statusFilter) &&
      (directorFilter === ALL || request.submittedBy === directorFilter),
  )
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = results.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )
  useEffect(() => {
    setPage(1)
  }, [searchTerm, statusFilter, directorFilter])

  // Deep link (task link): ?request=<id> opens that request.
  const linkedId = searchParams.get("request")
  useEffect(() => {
    if (!linkedId || read.status !== "ok") return
    const found = all.find(
      (r) => r.id === linkedId && (moduleTab || r.youthId === youthId),
    )
    if (found) setTarget({ request: found })
    else toast.error("This readmission request isn't available.")
    // Opened once per link; the param is dropped when the dialog closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedId, read.status])

  const closeDialog = () => {
    setTarget(null)
    if (searchParams.has("request")) {
      const next = new URLSearchParams(searchParams)
      next.delete("request")
      setSearchParams(next, { replace: true })
    }
  }

  const filtered =
    !!query || statusFilter !== ALL || directorFilter !== ALL
  const columns: [string, string][] = [
    ...(moduleTab ? ([["Youth", "w-[18%]"]] as [string, string][]) : []),
    ["Submitted On", moduleTab ? "w-[11%]" : "w-[14%]"],
    ["Submitted By", moduleTab ? "w-[14%]" : "w-[17%]"],
    ["Recommended", moduleTab ? "w-[11%]" : "w-[13%]"],
    ["Status", moduleTab ? "w-[13%]" : "w-[16%]"],
    ["Reviewed On", moduleTab ? "w-[11%]" : "w-[14%]"],
    ["Reviewed By", moduleTab ? "w-[13%]" : "w-[17%]"],
    ["Actions", "w-[9%]"],
  ]

  /** The current user's own Draft (Clinical Director: Edit / Delete). */
  const ownDraft = (r: ReadmissionRequest) =>
    canEdit && r.status === "Draft" && r.createdBy === CURRENT_USER_NAME
  /** Director of Admissions: Review & Decide. */
  const reviewable = (r: ReadmissionRequest) =>
    canDecide && DECIDABLE_STATUSES.includes(r.status)

  const confirmDelete = () => {
    if (!deleteTarget) return
    const result = deleteReadmissionDraft(deleteTarget.id)
    setDeleteTarget(null)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success("Draft deleted")
  }

  return (
    <>
      <section
        aria-label="Readmissions"
        className="overflow-hidden"
        style={{
          border: "1px solid var(--slds-g-color-border-base-1)",
          borderRadius: "var(--slds-c-card-radius-border)",
          backgroundColor: "var(--slds-g-color-background-base)",
        }}
      >
        <TableToolbar live title="Readmissions" count={results.length}>
          {moduleTab && (
            <>
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
                  style={{ color: "var(--slds-g-color-text-weak)" }}
                />
                <Input
                  aria-label="Search youth by name"
                  placeholder="Search youth"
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
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger
                  size="sm"
                  className="w-44"
                  aria-label="Filter by status"
                >
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Statuses</SelectItem>
                  {statusOptions.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={directorFilter} onValueChange={setDirectorFilter}>
                <SelectTrigger
                  size="sm"
                  className="w-52"
                  aria-label="Filter by Clinical Director"
                >
                  <SelectValue placeholder="All Clinical Directors" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Clinical Directors</SelectItem>
                  {directors.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
          {canCreate && (
            <Button onClick={() => setTarget({ request: null })}>
              <Plus aria-hidden="true" />
              New Request
            </Button>
          )}
        </TableToolbar>

        {read.status === "error" ? (
          <div className="p-4">
            <Alert variant="error">
              <AlertDescription>{read.message}</AlertDescription>
            </Alert>
          </div>
        ) : results.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={filtered ? Search : ClipboardList}
              title={
                filtered
                  ? "No requests match your search or filters"
                  : "No readmission requests yet"
              }
              actionLabel={filtered ? "Clear filters" : undefined}
              actionVariant="outline"
              onAction={
                filtered
                  ? () => {
                      setSearchTerm("")
                      setStatusFilter(ALL)
                      setDirectorFilter(ALL)
                    }
                  : undefined
              }
              className="py-6"
            />
          </div>
        ) : isMobile ? (
          <>
            <MobileCardList label="Readmissions">
              {pageRows.map(({ request: r, name }) => (
                <MobileRecordCard
                  key={r.id}
                  title={
                    moduleTab ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/constituents/${r.youthId}`, {
                            state: {
                              backTo: "/community-care/readmissions",
                              backLabel: "Readmissions",
                            },
                          })
                        }
                        className="min-h-11 text-left font-medium break-words hover:underline focus-visible:underline outline-none"
                        style={{
                          color: "var(--color-link-blue)",
                          fontSize: "inherit",
                        }}
                        title={`View profile for ${name}`}
                      >
                        {name || EMPTY}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTarget({ request: r })}
                        className="min-h-11 text-left font-medium break-words hover:underline focus-visible:underline outline-none"
                        style={{
                          color: "var(--color-link-blue)",
                          fontSize: "inherit",
                        }}
                      >
                        {r.submittedOn || EMPTY}
                      </button>
                    )
                  }
                  badges={
                    <Badge
                      variant={READMISSION_STATUS_VARIANT[r.status]}
                      bordered
                    >
                      {r.status}
                    </Badge>
                  }
                  fields={[
                    ...(moduleTab
                      ? ([["Submitted On", r.submittedOn || EMPTY]] as [
                          string,
                          string,
                        ][])
                      : []),
                    ["Submitted By", r.submittedBy || EMPTY],
                    ["Recommended", r.recommended || EMPTY],
                  ]}
                  moreFields={[
                    ["Reviewed On", r.decidedOn || EMPTY],
                    ["Reviewed By", r.decidedBy || EMPTY],
                  ]}
                  menuLabel={`readmission request for ${name || "youth"}`}
                  // The desktop Actions column (Edit / Delete on the
                  // current user's own Draft, Review & Decide) in the ⋯ menu.
                  menu={[
                    ...(moduleTab
                      ? [
                          {
                            label: "Open request",
                            icon: <Eye aria-hidden="true" />,
                            onSelect: () => setTarget({ request: r }),
                          },
                        ]
                      : []),
                    ...(ownDraft(r)
                      ? [
                          {
                            label: "Edit",
                            icon: <Pencil aria-hidden="true" />,
                            onSelect: () => setTarget({ request: r }),
                          },
                          {
                            label: "Delete",
                            icon: <Trash2 aria-hidden="true" />,
                            destructive: true,
                            onSelect: () => setDeleteTarget(r),
                          },
                        ]
                      : reviewable(r)
                        ? [
                            {
                              label: "Review & Decide",
                              icon: <ClipboardCheck aria-hidden="true" />,
                              onSelect: () => setTarget({ request: r }),
                            },
                          ]
                        : []),
                  ]}
                />
              ))}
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
            <Table className="table-fixed" style={{ minWidth: "760px" }}>
              <TableHeader>
                <TableRow hoverable={false}>
                  {columns.map(([h, w]) => (
                    <TableHead key={h} variant="slds" className={w}>
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map(({ request: r, name }) => (
                  <TableRow
                    key={r.id}
                    tabIndex={0}
                    aria-label={`Open readmission request for ${name || "youth"}, ${r.status}`}
                    onClick={() => setTarget({ request: r })}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        setTarget({ request: r })
                      }
                    }}
                    className="cursor-pointer border-[var(--slds-g-color-border-base-1)]"
                  >
                    {moduleTab && (
                      <TableCell wrap className={dsCell}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/constituents/${r.youthId}`, {
                              state: {
                                backTo: "/community-care/readmissions",
                                backLabel: "Readmissions",
                              },
                            })
                          }}
                          className="text-left font-medium hover:underline focus-visible:underline outline-none"
                          style={{
                            color: "var(--color-link-blue)",
                            fontSize: "inherit",
                          }}
                          title={`View profile for ${name}`}
                        >
                          {name || EMPTY}
                        </button>
                      </TableCell>
                    )}
                    <TableCell wrap className={dsCell} style={dsMeta}>
                      {r.submittedOn || EMPTY}
                    </TableCell>
                    <TableCell wrap className={dsCell} style={dsMeta}>
                      {r.submittedBy || EMPTY}
                    </TableCell>
                    <TableCell wrap className={dsCell} style={dsMeta}>
                      {r.recommended || EMPTY}
                    </TableCell>
                    <TableCell className={dsCell}>
                      <Badge
                        variant={READMISSION_STATUS_VARIANT[r.status]}
                        bordered
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell wrap className={dsCell} style={dsMeta}>
                      {r.decidedOn || EMPTY}
                    </TableCell>
                    <TableCell wrap className={dsCell} style={dsMeta}>
                      {r.decidedBy || EMPTY}
                    </TableCell>
                    <TableCell className={dsCell}>
                      {ownDraft(r) ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Edit draft for ${name || "youth"}`}
                            title="Edit"
                            onClick={(e) => {
                              e.stopPropagation()
                              setTarget({ request: r })
                            }}
                          >
                            <Pencil aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost-destructive"
                            size="icon-xs"
                            aria-label={`Delete draft for ${name || "youth"}`}
                            title="Delete"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeleteTarget(r)
                            }}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      ) : reviewable(r) ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Review & Decide: ${name || "youth"}`}
                          title="Review & Decide"
                          onClick={(e) => {
                            e.stopPropagation()
                            setTarget({ request: r })
                          }}
                        >
                          <ClipboardCheck aria-hidden />
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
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
                  <PaginationPageLabel current={safePage} total={totalPages} />
                  <Button
                    variant="outline"
                    size="icon-xs"
                    aria-label="Next page"
                    disabled={safePage === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {target && (
        <ReadmissionRequestDialog
          key={target.request?.id ?? "new"}
          request={target.request}
          fixedYouthId={youthId}
          youthOptions={moduleTab ? communityCareMemberOptions() : undefined}
          canEdit={canEdit}
          canDecide={canDecide}
          onClose={closeDialog}
        />
      )}

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
            <AlertDialogDescription>
              {`The draft request for ${deleteTarget ? youthName(deleteTarget.youthId) || "this youth" : "this youth"} will be deleted. This can't be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** Member profile → Readmissions tab: the "Viewing as" switch, then
 *  this member's requests. */
export function ProfileReadmissions({ youthId }: { youthId: string }) {
  const [role, setRole] = useState<ReadmissionRole>(DEFAULT_READMISSION_ROLE)
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ReadmissionViewingAsSelect value={role} onChange={setRole} />
      </div>
      <ReadmissionRequestsTable youthId={youthId} role={role} />
    </div>
  )
}

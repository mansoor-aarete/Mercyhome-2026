// Community Care → Transitioning (Transitioning, Phase 3). Every youth who
// holds the Transitioning role right now (data/transitioningRoleStore.ts) —
// not filtered by relationship, recent connections or the engaged filter —
// with their current Program and Expected Transition Date (the same value
// the youth's Treatment > Transition Planning page shows). Same card +
// search + table + paging layout as the Community Care Team tab; names open
// the youth's constituent profile like Community Care member names do.

import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { ChevronLeft, ChevronRight, Search, UsersRound, X } from "lucide-react"
import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { EmptyState } from "../ui/empty-state"
import { TableToolbar } from "../ui/table-toolbar"
import { PaginationInfo, PaginationPageLabel } from "../ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"
import { CONSTITUENTS } from "../../data/mockConstituents"
import { currentProgramForYouth } from "../../data/transitionConfig"
import {
  transitionRequestsForYouth,
  useTransitionRequestSnapshot,
} from "../../data/transitionRequestStore"
import {
  activeTransitioningYouthIds,
  useTransitioningRoleSnapshot,
} from "../../data/transitioningRoleStore"
import { useAllYouthConnections } from "../../data/youthConnectionStore"
import { expectedTransitionDateForYouth } from "../../lib/transitionTasks"

const PAGE_SIZE = 12
const EMPTY = "—"
// Data Table cell spec from the Mercy Home design system (as the Team tab).
const dsCell = "px-4 py-2.5 text-[13px]"
const dsMeta: React.CSSProperties = { color: "var(--slds-g-color-text-weak)" }

export function CommunityCareTransitioning() {
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState("")
  const [page, setPage] = useState(1)
  const roleSnapshot = useTransitioningRoleSnapshot()
  const requestSnapshot = useTransitionRequestSnapshot()
  // Transition Planning Meetings hold an Expected Transition Date too.
  const allConnections = useAllYouthConnections()

  const youth = activeTransitioningYouthIds(roleSnapshot)
    .flatMap((id) => {
      const c = CONSTITUENTS.find((x) => String(x.id) === id)
      return c
        ? [
            {
              id: c.id,
              name: c.name,
              program: currentProgramForYouth(id)?.name ?? EMPTY,
              expectedDate:
                expectedTransitionDateForYouth(
                  id,
                  allConnections[id],
                  transitionRequestsForYouth(id, requestSnapshot),
                ) || EMPTY,
            },
          ]
        : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const query = searchTerm.trim().toLowerCase()
  const results = youth.filter(
    (y) => !query || y.name.toLowerCase().includes(query),
  )
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = results.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )
  useEffect(() => {
    setPage(1)
  }, [searchTerm])

  return (
    <section
      aria-label="Transitioning"
      className="overflow-hidden"
      style={{
        border: "1px solid var(--slds-g-color-border-base-1)",
        borderRadius: "var(--slds-c-card-radius-border)",
        backgroundColor: "var(--slds-g-color-background-base)",
      }}
    >
      <TableToolbar live title="Transitioning" count={results.length}>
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
      </TableToolbar>

      {results.length === 0 ? (
        <div className="p-4">
          {/* The search box's ✕ clears a search (the shared EmptyState
              draws no action button). */}
          <EmptyState
            icon={youth.length === 0 ? UsersRound : Search}
            title={
              youth.length === 0
                ? "No youth are transitioning"
                : "No youth match your search"
            }
            className="py-6"
          />
        </div>
      ) : (
        <>
          <Table className="table-fixed" style={{ minWidth: "640px" }}>
            <TableHeader>
              <TableRow hoverable={false}>
                {([
                  ["Youth Name", "w-[40%]"],
                  ["Current Program", "w-[30%]"],
                  ["Expected Transition Date", "w-[30%]"],
                ] as const).map(([h, w]) => (
                  <TableHead key={h} variant="slds" className={w}>
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((y) => (
                <TableRow
                  key={y.id}
                  className="border-[var(--slds-g-color-border-base-1)]"
                >
                  <TableCell wrap className={dsCell}>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/constituents/${y.id}`, {
                          state: {
                            backTo: "/community-care/transitioning",
                            backLabel: "Transitioning",
                          },
                        })
                      }
                      className="text-left font-medium hover:underline focus-visible:underline outline-none"
                      style={{
                        color: "var(--color-link-blue)",
                        fontSize: "inherit",
                      }}
                      title={`View profile for ${y.name}`}
                    >
                      {y.name}
                    </button>
                  </TableCell>
                  <TableCell wrap className={dsCell} style={dsMeta}>
                    {y.program}
                  </TableCell>
                  <TableCell wrap className={dsCell} style={dsMeta}>
                    {y.expectedDate}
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
  )
}

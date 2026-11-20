// Community Care → Community Care Team (Community care 001). Staff who hold
// a Community Care title, with their role, the members they have an active
// relationship with (shown like the Community Care tab's Active Relationship
// column: "Name (Relationship)", then "+N"), and their title. Same search
// + table + pagination pattern as the Community Care members table; names
// open the staff member's constituent profile. PROTOTYPE data: see
// data/communityCareTeam.ts.

import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { ChevronLeft, ChevronRight, Search, UsersRound, X } from "lucide-react"
import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { EmptyState } from "../ui/empty-state"
import { TableToolbar } from "../ui/table-toolbar"
import { OverflowList } from "../ui/overflow-list"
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
import { COMMUNITY_CARE_TEAM } from "../../data/communityCareTeam"
import {
  currentConstituentTitle,
  titlesForConstituent,
  useAllConstituentTitles,
} from "../../data/constituentTitleStore"
import { MEMBER_ROWS } from "./CommunityCareMemberPage"

const PAGE_SIZE = 12
// Data Table cell spec from the Mercy Home design system (as the members table).
const dsCell = "px-4 py-2.5 text-[13px]"
const dsMeta: React.CSSProperties = { color: "var(--slds-g-color-text-weak)" }

export function CommunityCareTeam() {
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState("")
  const [page, setPage] = useState(1)
  const titlesByConstituent = useAllConstituentTitles()

  const staff = COMMUNITY_CARE_TEAM.map((s) => ({
    ...s,
    role:
      CONSTITUENTS.find((c) => c.id === s.constituentId)?.role ??
      "Community Care Staff",
    // Members served, labelled as on My Members: "Name (Relationship)".
    activeRelationships: s.memberIds.flatMap((id) => {
      const m = MEMBER_ROWS.find((r) => r.id === id)
      return m ? [`${m.name} (${m.relationship})`] : []
    }),
    title:
      currentConstituentTitle(
        titlesForConstituent(
          titlesByConstituent,
          String(s.constituentId),
        ),
      )?.title ?? "—",
  })).sort((a, b) => a.name.localeCompare(b.name))

  const query = searchTerm.trim().toLowerCase()
  const results = staff.filter(
    (s) =>
      !query ||
      [s.name, s.role, s.title].join(" ").toLowerCase().includes(query),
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
      aria-label="Community Care Team"
      className="overflow-hidden"
      style={{
        border: "1px solid var(--slds-g-color-border-base-1)",
        borderRadius: "var(--slds-c-card-radius-border)",
        backgroundColor: "var(--slds-g-color-background-base)",
      }}
    >
      <TableToolbar live title="Community Care Team" count={results.length}>
        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          />
          <Input
            aria-label="Search staff by name, role or title"
            placeholder="Search staff"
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
          <EmptyState
            icon={staff.length === 0 ? UsersRound : Search}
            title={
              staff.length === 0
                ? "No Community Care staff found"
                : "No staff match your search"
            }
            actionLabel={staff.length === 0 ? undefined : "Clear search"}
            actionVariant="outline"
            onAction={staff.length === 0 ? undefined : () => setSearchTerm("")}
            className="py-6"
          />
        </div>
      ) : (
        <>
          <Table className="table-fixed" style={{ minWidth: "720px" }}>
            <TableHeader>
              <TableRow hoverable={false}>
                {([
                  ["Staff Name", "w-[22%]"],
                  ["Role", "w-[20%]"],
                  ["Title", "w-[20%]"],
                  ["Active Relationships", "w-[38%]"],
                ] as const).map(([h, w]) => (
                  <TableHead key={h} variant="slds" className={w}>
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((s) => (
                <TableRow
                  key={s.constituentId}
                  className="border-[var(--slds-g-color-border-base-1)]"
                >
                  <TableCell wrap className={dsCell}>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/constituents/${s.constituentId}`, {
                          state: {
                            backTo: "/community-care/team",
                            backLabel: "Community Care Team",
                          },
                        })
                      }
                      className="text-left font-medium hover:underline focus-visible:underline outline-none"
                      style={{
                        color: "var(--color-link-blue)",
                        fontSize: "inherit",
                      }}
                      title={`View profile for ${s.name}`}
                    >
                      {s.name}
                    </button>
                  </TableCell>
                  <TableCell wrap className={dsCell} style={dsMeta}>
                    {s.role}
                  </TableCell>
                  <TableCell wrap className={dsCell} style={dsMeta}>
                    {s.title}
                  </TableCell>
                  <TableCell
                    className={`${dsCell} overflow-hidden`}
                    style={dsMeta}
                  >
                    <OverflowList
                      items={s.activeRelationships}
                      label="Active Relationships"
                    />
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

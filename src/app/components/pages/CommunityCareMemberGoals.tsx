// Community Care → My Members → Goals ("Community care 001"): a member goals
// dashboard. Reads and writes the SAME member goals data as the My Members
// Goals button (useGoalsProgress), and opens the same Goals & Progress modal,
// so changes show up here and there immediately. Built only from existing
// ui/* components (Accordion, Progress, Badge, Avatar, ToggleGroup brand
// pills, Select, Input, Checkbox, Button, EmptyState) and the My Members KPI
// card markup. The goal groups below are filters, not new statuses.

import { useState } from "react"
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Target,
  Users,
} from "@/app/lib/lucide-icons"
import { FieldLabel } from "../ui/field"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion"
import { Avatar, AvatarFallback } from "../ui/avatar"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { EmptyState } from "../ui/empty-state"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Progress } from "../ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group"
import { isoToMdy } from "../../lib/dateFormat"
import type { GoalsProgressState } from "../goals/useGoalsProgress"
import { STAT_CARD_CLASS, StatCardContent, card } from "./CommunityCareMemberPage"

type MemberRow = { id: number; name: string; relationship: string; program: string }
type Goal = {
  id: number
  goal: string
  progress: number
  status?: string
  category?: string
  targetDate?: string
  parentId: number | null
  comments?: unknown[]
}
type Group = "at-risk" | "in-progress" | "not-started" | "achieved"
type Sort = "attention" | "name" | "progress"

const ALL = "__all__"
const weak = { color: "var(--slds-g-color-text-weak)" }
const strong = { color: "var(--slds-g-color-text-default)" }
// Same pill styling as CommunityCareObservationSheet's brand ToggleGroup.
const PILL_CLASS =
  "flex-none data-[variant=brand]:flex-none rounded-full px-4 first:rounded-full last:rounded-full border data-[variant=brand]:border-l data-[state=on]:!bg-[#145F33] data-[state=on]:!text-white data-[state=on]:!border-[#145F33]"

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const isAchieved = (g: Goal) => g.status === "Achieved" || g.progress === 100
const isOverdue = (g: Goal, today: string) =>
  !isAchieved(g) && !!g.targetDate && g.targetDate.slice(0, 10) < today
/** Filter group (not a status). Overdue wins over Not started. */
const groupOf = (g: Goal, today: string): Group =>
  isAchieved(g)
    ? "achieved"
    : isOverdue(g, today)
      ? "at-risk"
      : g.progress === 0
        ? "not-started"
        : "in-progress"
/** The goals modal's own status label (derived from progress). */
const modalStatus = (g: Goal) =>
  g.progress === 100 ? "Achieved" : g.progress >= 50 ? "On Track" : "In Progress"
const statusVariant = (s: string) =>
  s === "Achieved" ? "success" : s === "On Track" ? "info" : "neutral"
/** Same calculation as the modal's calculateOverallProgress. */
const overallProgress = (goals: Goal[]) =>
  goals.length === 0
    ? 0
    : Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length)
const initials = (name: string) =>
  name
    .replace(/^Dr\.\s+/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")
const firstName = (name: string) => name.replace(/^Dr\.\s+/, "").split(/\s+/)[0]

const GROUPS: { value: Group | "all"; label: string }[] = [
  { value: "all", label: "All goals" },
  { value: "at-risk", label: "At risk" },
  { value: "in-progress", label: "In progress" },
  { value: "not-started", label: "Not started" },
  { value: "achieved", label: "Achieved" },
]

export function CommunityCareMemberGoals({
  memberGoals,
  memberRows,
  onNewGoal,
}: {
  memberGoals: GoalsProgressState
  memberRows: MemberRow[]
  /** "+ New Goal": opens the Goals modal with a member picker. */
  onNewGoal: () => void
}) {
  const today = todayIso()
  const [query, setQuery] = useState("")
  // Filters toggle + bar, same pattern as the Connections tab: edits go to
  // a draft and apply on Submit; Clear resets. Sort lives in the bar too.
  const EMPTY_FILTERS = { relationship: ALL, program: ALL, category: ALL, sort: "attention" as Sort }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [draft, setDraft] = useState(EMPTY_FILTERS)
  const [applied, setApplied] = useState<typeof EMPTY_FILTERS | null>(null)
  const { relationship, program, category, sort } = applied ?? EMPTY_FILTERS
  const [group, setGroup] = useState<Group | "all">("all")
  const [showWithout, setShowWithout] = useState(false)
  const [expanded, setExpanded] = useState<string[]>([])

  // Top-level goals per member, from the shared goals data.
  const goalsFor = (id: number): Goal[] =>
    ((memberGoals.goalsData[id] ?? []) as Goal[]).filter(
      (g) => g.parentId === null,
    )
  const allGoals = memberRows.flatMap((r) => goalsFor(r.id))
  const withGoals = memberRows.filter((r) => goalsFor(r.id).length > 0)

  // KPI cards (computed from all member goals).
  const achievedCount = allGoals.filter(isAchieved).length
  const kpis = [
    {
      label: "MEMBERS WITH GOALS",
      value: withGoals.length,
      subtext: `${memberRows.length - withGoals.length} without goals`,
      icon: Users,
      bg: "#dbeafe",
      fg: "#2563eb",
    },
    {
      label: "ACTIVE GOALS",
      value: allGoals.length - achievedCount,
      subtext: `${allGoals.filter((g) => groupOf(g, today) === "not-started").length} not started yet`,
      icon: Target,
      bg: "#f3e8ff",
      fg: "#9333ea",
    },
    {
      label: "ACHIEVED",
      value: achievedCount,
      subtext: `of ${allGoals.length} total goals`,
      icon: CheckCircle2,
      bg: "#e6f4ea",
      fg: "#145F33",
    },
    {
      label: "NEEDS ATTENTION",
      value: allGoals.filter((g) => isOverdue(g, today)).length,
      subtext: "overdue or at risk",
      icon: AlertTriangle,
      bg: "#fef3c7",
      fg: "#d97706",
    },
  ]

  // Filters — all combine. Member-level: relationship, program.
  const q = query.trim().toLowerCase()
  const memberPasses = (r: MemberRow) =>
    (relationship === ALL || r.relationship === relationship) &&
    (program === ALL || r.program === program)
  /** Goals of a member that match search (member name or goal title),
   *  category and, optionally, the status group. */
  const matchingGoals = (r: MemberRow, withGroup: boolean) => {
    const nameHit = !q || r.name.toLowerCase().includes(q)
    return goalsFor(r.id).filter(
      (g) =>
        (nameHit || g.goal.toLowerCase().includes(q)) &&
        (category === ALL || (g.category ?? "") === category) &&
        (!withGroup || group === "all" || groupOf(g, today) === group),
    )
  }
  const filteredMembers = memberRows.filter(memberPasses)
  // Pill counts reflect every other filter.
  const groupCounts = Object.fromEntries(
    GROUPS.map(({ value }) => [
      value,
      filteredMembers
        .flatMap((r) => matchingGoals(r, false))
        .filter((g) => value === "all" || groupOf(g, today) === value).length,
    ]),
  ) as Record<Group | "all", number>

  const membersWithMatches = filteredMembers
    .map((r) => ({ member: r, goals: matchingGoals(r, true) }))
    .filter((x) => x.goals.length > 0)
  // Members without goals: only with no category / status filter applied.
  const withoutGoals = filteredMembers.filter(
    (r) =>
      goalsFor(r.id).length === 0 &&
      (!q || r.name.toLowerCase().includes(q)),
  )
  const showWithoutRows = showWithout && category === ALL && group === "all"

  const stats = (r: MemberRow) => {
    const all = goalsFor(r.id)
    return {
      total: all.length,
      achieved: all.filter(isAchieved).length,
      atRisk: all.filter((g) => isOverdue(g, today)).length,
      pct: overallProgress(all),
    }
  }
  const rows = [
    ...membersWithMatches,
    ...(showWithoutRows ? withoutGoals.map((member) => ({ member, goals: [] as Goal[] })) : []),
  ].sort((a, b) => {
    const sa = stats(a.member)
    const sb = stats(b.member)
    if (sort === "name") return a.member.name.localeCompare(b.member.name)
    if (sort === "progress") return sa.pct - sb.pct || a.member.name.localeCompare(b.member.name)
    return (
      sb.atRisk - sa.atRisk ||
      sa.pct - sb.pct ||
      a.member.name.localeCompare(b.member.name)
    )
  })

  const visibleIds = rows.map((x) => String(x.member.id))
  const allExpanded =
    visibleIds.length > 0 && visibleIds.every((id) => expanded.includes(id))
  const categories = Array.from(
    new Set(allGoals.map((g) => g.category ?? "").filter(Boolean)),
  ).sort()
  const relationships = Array.from(new Set(memberRows.map((r) => r.relationship))).sort()
  const programs = Array.from(new Set(memberRows.map((r) => r.program))).sort()

  const openFor = (r: MemberRow) => {
    memberGoals.setShowAddGoal(null)
    memberGoals.openGoals({ id: r.id, name: r.name })
  }
  const newGoalFor = (r: MemberRow) =>
    memberGoals.openGoalsWithAdd({ id: r.id, name: r.name })

  return (
    <div className="space-y-6">
      {/* KPI cards — My Members STATS markup (not clickable). */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className={STAT_CARD_CLASS} style={card}>
            <StatCardContent {...k} />
          </div>
        ))}
      </div>

      <section aria-label="Member Goals" className="overflow-hidden" style={card}>
        {/* Section header — same layout as Connections: search, primary
            action, then the Filters toggle on the right. */}
        <div
          className="px-5 py-3 border-b border-border flex items-center justify-between gap-3"
          style={{ backgroundColor: "var(--slds-g-color-background-alt)" }}
        >
          <h2 className="text-[13px] font-semibold" style={strong}>
            Member Goals
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
                style={weak}
              />
              <Input
                aria-label="Search members or goals"
                placeholder="Search members or goals..."
                surface="base"
                className="pl-9 h-8 w-full text-[13px]"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Button onClick={onNewGoal}>
              <Plus aria-hidden="true" />
              New Goal
            </Button>
            <Button
              variant={filtersOpen ? "outline-primary" : "outline"}
              size="sm"
              aria-expanded={filtersOpen}
              aria-controls="cc-goals-filters"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal aria-hidden="true" />
              Filters
              {filtersOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            </Button>
            {applied && <Badge variant="success">Filters active</Badge>}
          </div>
        </div>

        {/* Collapsible filter bar — same markup as the Connections tab. */}
        {filtersOpen && (
          <div
            id="cc-goals-filters"
            className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            style={{
              borderBottom: "1px solid var(--slds-g-color-border-base-1)",
              backgroundColor: "var(--slds-g-color-background-alt)",
            }}
          >
            {(
              [
                ["relationship", "Relationship", relationships],
                ["program", "Community Need", programs],
                ["category", "Category", categories],
              ] as const
            ).map(([key, label, options]) => (
              <div key={key} className="space-y-1.5">
                <FieldLabel htmlFor={`cc-goals-${key}`}>{label}</FieldLabel>
                <Select
                  value={draft[key]}
                  onValueChange={(v) => setDraft((d) => ({ ...d, [key]: v }))}
                >
                  <SelectTrigger id={`cc-goals-${key}`} surface="base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-[260px]">
                    <SelectItem value={ALL}>All</SelectItem>
                    {options.map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
            <div className="space-y-1.5">
              <FieldLabel htmlFor="cc-goals-sort">Sort</FieldLabel>
              <Select
                value={draft.sort}
                onValueChange={(v) => setDraft((d) => ({ ...d, sort: v as Sort }))}
              >
                <SelectTrigger id="cc-goals-sort" surface="base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="attention">Needs attention first</SelectItem>
                  <SelectItem value="name">Name A–Z</SelectItem>
                  <SelectItem value="progress">Progress: low to high</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft(EMPTY_FILTERS)
                  setApplied(null)
                }}
              >
                Clear
              </Button>
              <Button size="sm" onClick={() => setApplied({ ...draft })}>
                Submit
              </Button>
            </div>
          </div>
        )}

        {/* Toolbar row 2: status pills + without-goals + expand/collapse. */}
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <ToggleGroup
            type="single"
            variant="brand"
            value={group}
            onValueChange={(v) => v && setGroup(v as Group | "all")}
            aria-label="Filter goals by group"
            className="flex-wrap gap-2 shadow-none data-[variant=brand]:shadow-none"
          >
            {GROUPS.map((g) => (
              <ToggleGroupItem key={g.value} value={g.value} className={PILL_CLASS}>
                {g.label}
                <Badge variant="neutral">{groupCounts[g.value]}</Badge>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="goals-show-without"
                checked={showWithout}
                onCheckedChange={(v) => setShowWithout(v === true)}
              />
              <Label htmlFor="goals-show-without" className="text-[13px] font-normal cursor-pointer" style={strong}>
                Show members without goals ({withoutGoals.length})
              </Label>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={visibleIds.length === 0}
              onClick={() => setExpanded(allExpanded ? [] : visibleIds)}
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </Button>
          </div>
        </div>

        {/* Member list */}
        <div className="p-4">
          {rows.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No goals match your filters"
              className="py-6"
            />
          ) : (
            <Accordion
              type="multiple"
              value={expanded}
              onValueChange={setExpanded}
              className="space-y-3"
            >
              {rows.map(({ member: r, goals }) => {
                const s = stats(r)
                return (
                  <AccordionItem
                    key={r.id}
                    value={String(r.id)}
                    className="overflow-hidden border-b-0"
                    style={card}
                  >
                    <AccordionTrigger className="px-4 py-3 items-center hover:no-underline">
                      <div className="flex flex-1 flex-wrap items-center gap-3 min-w-0">
                        <Avatar size="lg">
                          <AvatarFallback size="lg" color="brand-soft">
                            {initials(r.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-semibold truncate" style={strong}>
                            {r.name}
                          </div>
                          <div className="text-[12px] font-normal truncate" style={weak}>
                            {r.relationship} · {r.program}
                          </div>
                        </div>
                        {s.total > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="neutral">
                              {s.total} {s.total === 1 ? "goal" : "goals"}
                            </Badge>
                            <Badge variant="success">{s.achieved} achieved</Badge>
                            {s.atRisk > 0 && (
                              <Badge variant="warning">{s.atRisk} at risk</Badge>
                            )}
                            <Progress
                              value={s.pct}
                              tone={s.atRisk > 0 ? "accent" : "primary"}
                              trackTone="neutral"
                              className="w-40"
                              aria-label={`${r.name} overall progress`}
                            />
                            <span className="text-[13px] font-semibold w-10 text-right" style={strong}>
                              {s.pct}%
                            </span>
                          </div>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent
                      className="px-4 pt-0 pb-4"
                      style={{ borderTop: "1px solid var(--slds-g-color-border-base-1)" }}
                    >
                      {goals.length === 0 ? (
                        <p className="py-3 text-[13px]" style={weak}>
                          No goals yet.
                        </p>
                      ) : (
                        <ul className="divide-y divide-border">
                          {goals.map((g) => {
                            const status = modalStatus(g)
                            const overdue = isOverdue(g, today)
                            const comments = Array.isArray(g.comments) ? g.comments.length : 0
                            return (
                              <li
                                key={g.id}
                                // Fixed widths for date / comments / Open so every goal
                                // row's progress bar lines up, even with no comments.
                                className="py-3 grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_7rem_7.5rem_3.5rem] items-center gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[13px] font-semibold" style={strong}>
                                      {g.goal}
                                    </span>
                                    <Badge variant={statusVariant(status)}>{status}</Badge>
                                  </div>
                                  {g.category && (
                                    <div className="text-[12px]" style={weak}>
                                      {g.category}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-3">
                                  <Progress
                                    value={g.progress}
                                    tone={overdue ? "accent" : "primary"}
                                    trackTone="neutral"
                                    aria-label={`${g.goal} progress`}
                                  />
                                  <span className="text-[13px] font-semibold w-10 text-right" style={strong}>
                                    {g.progress}%
                                  </span>
                                </div>
                                <div
                                  className={`flex items-center gap-1.5 text-[13px] ${overdue ? "text-destructive" : ""}`}
                                  style={overdue ? undefined : weak}
                                >
                                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                  {g.targetDate ? isoToMdy(g.targetDate.slice(0, 10)) : "—"}
                                  {overdue && <span className="sr-only">(overdue)</span>}
                                </div>
                                <div className="flex items-center gap-1.5 text-[13px]" style={weak}>
                                  {comments > 0 && (
                                    <>
                                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                      {comments} {comments === 1 ? "comment" : "comments"}
                                    </>
                                  )}
                                </div>
                                <Button
                                  variant="link-info"
                                  size="sm"
                                  onClick={() => openFor(r)}
                                  aria-label={`Open goals for ${r.name}`}
                                >
                                  Open
                                </Button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                      <div className="pt-3">
                        <Button onClick={() => newGoalFor(r)}>
                          <Plus aria-hidden="true" />
                          New Goal for {firstName(r.name)}
                        </Button>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                )
              })}
            </Accordion>
          )}
        </div>
      </section>
    </div>
  )
}

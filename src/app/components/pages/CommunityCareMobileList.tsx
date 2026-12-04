// Community Care on phones (< md) only — responsive phases 1 and 2. A
// re-stack of the existing Community Care / My Members / member-profile
// tables as existing Card rows, and of the profile navigation into a Sheet,
// composed only from ui/* pieces already in the app (Card, Collapsible,
// Sheet, Accordion, Checkbox, Badge, Button, Select, DropdownMenu,
// PaginationPageLabel). Callers render these only when useIsMobile() is
// true, so desktop and tablet keep their tables exactly as they are.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  MoreHorizontal,
  SlidersHorizontal,
} from "@/app/lib/lucide-icons"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Card } from "../ui/card"
import { Checkbox } from "../ui/checkbox"
import { Label } from "../ui/label"
import { PaginationPageLabel } from "../ui/pagination"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../ui/collapsible"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../ui/sheet"

export type MobileField = [label: string, value: ReactNode]

/** Label / value lines — the My Members card view's <dl> pattern. */
function FieldList({ fields }: { fields: MobileField[] }) {
  return (
    <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-[13px]">
      {fields.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[var(--slds-g-color-text-weak)]">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The list that replaces a table on phones. */
export function MobileCardList({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <ul aria-label={label} className="flex flex-col gap-3 p-4">
      {children}
    </ul>
  )
}

/** One row action (the table row's view / edit / delete icon buttons). */
export interface MobileAction {
  label: string
  icon?: ReactNode
  onSelect: () => void
  destructive?: boolean
}

/**
 * Phones have no row selection, so a list whose desktop toolbar acts on the
 * selected row ("select, then Edit") gets those actions in each card's ⋯
 * menu instead. `run(id, action)` selects nothing itself: the caller sets
 * its own selection to that row, and once the selection has rendered the
 * list's existing handler (`handlers[action]`, read fresh every render)
 * runs, so it sees the row exactly as it does after a desktop click.
 */
export function useRunAfterSelect<Id, Action extends string>(
  selectedId: Id | null,
  handlers: Record<Action, () => void>,
): (id: Id, action: Action) => void {
  const latest = useRef(handlers)
  latest.current = handlers
  const [pending, setPending] = useState<{ id: Id; action: Action } | null>(
    null,
  )
  useEffect(() => {
    if (pending && pending.id === selectedId) {
      setPending(null)
      latest.current[pending.action]()
    }
  }, [pending, selectedId])
  return useCallback((id: Id, action: Action) => setPending({ id, action }), [])
}

/** The row's actions behind one ⋯ Button (existing DropdownMenu). */
function RowActionsMenu({
  actions,
  label,
}: {
  actions: MobileAction[]
  label: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xl"
          className="-mr-2 -mt-2 shrink-0"
          aria-label={`Actions for ${label}`}
        >
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((a) => (
          <DropdownMenuItem
            key={a.label}
            variant={a.destructive ? "destructive" : "default"}
            onSelect={a.onSelect}
          >
            {a.icon}
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * One table row as a Card: title (the row's existing link), badges, the most
 * important columns, and the remaining columns inside a "More" Collapsible.
 * The row's action icons sit in a ⋯ menu (`menu`, labelled by `menuLabel`).
 */
export function MobileRecordCard({
  title,
  badges,
  fields,
  moreFields,
  actions,
  menu,
  menuLabel,
}: {
  title: ReactNode
  badges?: ReactNode
  fields: MobileField[]
  moreFields?: MobileField[]
  actions?: ReactNode
  menu?: MobileAction[]
  menuLabel?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <Card variant="section" className="p-4 gap-3">
        <div className="flex items-start gap-2">
          <div className="flex-1 text-[14px] font-semibold min-w-0 break-words">
            {title}
          </div>
          {menu && menu.length > 0 && (
            <RowActionsMenu actions={menu} label={menuLabel ?? "this record"} />
          )}
        </div>
        {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
        {fields.length > 0 && <FieldList fields={fields} />}
        {moreFields && moreFields.length > 0 && (
          <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="link-info" size="xl" className="px-0 has-[>svg]:px-0">
                {open ? "Less" : "More"}
                <ChevronDown
                  aria-hidden="true"
                  className={open ? "rotate-180 transition-transform" : "transition-transform"}
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <FieldList fields={moreFields} />
            </CollapsibleContent>
          </Collapsible>
        )}
        {actions}
      </Card>
    </li>
  )
}

/** Compact "‹ Page X of Y ›" with the existing pagination pieces. */
export function MobilePager({
  page,
  totalPages,
  onPrevious,
  onNext,
}: {
  page: number
  totalPages: number
  onPrevious: () => void
  onNext: () => void
}) {
  return (
    <div className="flex items-center justify-center gap-3 px-4 py-2 border-t border-border">
      <Button
        variant="outline"
        size="icon-xl"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={onPrevious}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <PaginationPageLabel current={page} total={totalPages} />
      <Button
        variant="outline"
        size="icon-xl"
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={onNext}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  )
}

/**
 * Phones: a profile's left navigation, unchanged, inside the existing Sheet.
 * The full-width "Sections" Button shows where you are (e.g. "General ›
 * Constituent Details"); the caller closes the sheet when an item is picked.
 */
export function MobileSectionsSheet({
  title,
  current,
  open,
  onOpenChange,
  children,
}: {
  title: string
  current: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="w-full h-auto min-h-11 justify-between whitespace-normal text-left has-[>svg]:px-4"
          aria-label={`Sections: ${current}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Menu aria-hidden="true" className="shrink-0" />
            <span className="break-words">{current}</span>
          </span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="gap-0">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
      </SheetContent>
    </Sheet>
  )
}

export interface MobileSortOption {
  value: string
  label: string
}

/**
 * Phones: the table's sortable column headers as one "Sort" Select plus a
 * reverse-order button. Both call the table's own header click handler
 * (onSort): choosing a column = clicking its header, the arrow = clicking
 * that header again. Same sort logic and defaults as the table.
 */
export function MobileSortControl({
  options,
  value,
  direction,
  onSort,
}: {
  options: MobileSortOption[]
  value: string | null | undefined
  direction: "asc" | "desc"
  onSort: (value: string) => void
}) {
  const active = options.find((o) => o.value === value)
  return (
    <div className="flex w-full items-center gap-2">
      <Select value={active ? active.value : ""} onValueChange={onSort}>
        <SelectTrigger
          surface="base"
          className="h-11 flex-1 min-w-0 justify-start [&>[data-slot=select-value]]:flex-1 [&>[data-slot=select-value]]:text-left"
        >
          <span className="shrink-0 text-[var(--slds-g-color-text-weak)]">
            Sort:
          </span>
          <SelectValue placeholder="Default order" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="min-h-11">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon-xl"
        disabled={!active}
        aria-label={`Reverse sort order (now ${
          direction === "asc" ? "ascending" : "descending"
        })`}
        onClick={() => active && onSort(active.value)}
      >
        {direction === "asc" ? (
          <ArrowUp aria-hidden="true" />
        ) : (
          <ArrowDown aria-hidden="true" />
        )}
      </Button>
    </div>
  )
}

export interface MobileFilter {
  key: string
  label: string
  options: readonly string[]
  value: string[]
  onValueChange: (value: string[]) => void
}

/**
 * Phones: the table's column filters (funnel icons) behind one "Filters"
 * Button, in the existing bottom Sheet. Each column keeps the ColumnFilter
 * controls — a checklist of the column's values (Checkbox + Label) with
 * Clear — and applies as you tick, exactly like the header filters.
 */
export function MobileFilterSheet({ filters }: { filters: MobileFilter[] }) {
  const idBase = useId()
  const activeCount = filters.filter((f) => f.value.length > 0).length
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="w-full h-11"
          aria-label={
            activeCount
              ? `Filters (${activeCount} active)`
              : "Filters"
          }
        >
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {activeCount > 0 && <Badge variant="success">{activeCount}</Badge>}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85vh] gap-0">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>
        <div className="flex-1 min-h-0 overflow-y-auto px-4">
          <Accordion type="multiple">
            {filters.map((f) => (
              <AccordionItem key={f.key} value={f.key}>
                <AccordionTrigger className="min-h-11 items-center">
                  <span>
                    {f.label}
                    {f.value.length > 0 && (
                      <span className="text-[var(--slds-g-color-text-weak)] font-normal">
                        {" "}
                        ({f.value.length} selected)
                      </span>
                    )}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {f.options.length === 0 ? (
                    <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                      No values
                    </p>
                  ) : (
                    f.options.map((o, i) => {
                      const id = `${idBase}-${f.key}-${i}`
                      const checked = f.value.includes(o)
                      return (
                        <div key={o} className="flex items-center gap-3">
                          <Checkbox
                            id={id}
                            checked={checked}
                            onCheckedChange={() =>
                              f.onValueChange(
                                checked
                                  ? f.value.filter((v) => v !== o)
                                  : [...f.value, o],
                              )
                            }
                          />
                          <Label
                            htmlFor={id}
                            className="flex-1 min-h-11 font-normal cursor-pointer"
                          >
                            {o}
                          </Label>
                        </div>
                      )
                    })
                  )}
                  {f.value.length > 0 && (
                    <div className="flex justify-end">
                      <Button
                        variant="link-info"
                        size="xl"
                        onClick={() => f.onValueChange([])}
                      >
                        Clear
                      </Button>
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button size="xl" className="w-full">
              Done
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

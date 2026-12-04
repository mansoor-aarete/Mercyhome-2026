// Search + filters for Community Care connection tables (same pattern as
// Admissions > Connections: search box, Filters toggle, filter bar applied
// with Submit, Clear, "Filters active"). Shared by the Community Care
// directory and the member page.
//
// Community care 001: the Filters toggle + bar is generalized as
// useCommunityCareTableFilters, so every My Members table with a Members
// column (Connections, Relationships, Plans, Assessments, Referral,
// Financial Support) uses the same filter UI, including a Members
// multi-select.
//
// US 20293: the supervisor "Viewing" selection (My Members page header)
// scopes every one of those tables through CommunityCareViewingScope — rows
// show only when one of their Members is a viewed member, and the Members
// filter lists only viewed members.

import { createContext, useContext, useState } from "react";
import { ChevronDown, ChevronUp, Search, SlidersHorizontal } from "@/app/lib/lucide-icons";
import type { Connection } from "../admissions/ConnectionFormDialog";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { DateInput } from "../ui/date-input";
import { FieldLabel } from "../ui/field";
import { MultiSelect } from "../ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const ANY = "__any__";

export const connectionMember = (c: Connection) =>
  (c as { memberName?: string }).memberName || c.participants || "";
const typeLabel = (t: string) =>
  t === "Community Care File Request" ? "File Request" : t;
/** MM/DD/YYYY or YYYY-MM-DD (tables store either) → local midnight ms. */
const dateToTime = (v: string) => {
  const mdy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || "");
  if (mdy) return new Date(+mdy[3], +mdy[1] - 1, +mdy[2]).getTime();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
  return iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]).getTime() : NaN;
};
const uniq = (xs: string[]) => Array.from(new Set(xs.filter(Boolean))).sort();
const splitMembers = (v: string) => v.split(", ").filter(Boolean);

/**
 * US 20293: the member names the supervisor "Viewing" selection shows
 * (another staff member's members). null = no restriction (My Members).
 * Provided around the My Members sections; every table built with
 * useCommunityCareTableFilters reads it.
 */
export const CommunityCareViewingScope = createContext<string[] | null>(
  null,
);

/** True when one name in "A, B" is a viewed member. Table values are a
 *  plain name or "Name (Relationship)". No scope → always true. */
export function inViewingScope(
  scope: readonly string[] | null,
  members: string,
): boolean {
  if (!scope) return true;
  return splitMembers(members).some((m) =>
    scope.some((name) => m === name || m.startsWith(`${name} (`)),
  );
}

/** One filter in the bar. */
export type TableFilterField<R> =
  /** "Start Date" / "End Date" pair: rows whose date is within the range. */
  | { kind: "dateRange"; key: string; fromLabel: string; toLabel: string; get: (r: R) => string }
  /** One date: rows on exactly that date. */
  | { kind: "date"; key: string; label: string; get: (r: R) => string }
  /** Single-choice Select ("All" + the values present in the rows). */
  | { kind: "select"; key: string; label: string; get: (r: R) => string; format?: (v: string) => string }
  /** Multi-select of names; a row matches if it has any selected name.
   *  `get` returns the row's names as "A, B". */
  | { kind: "members"; key: string; label: string; get: (r: R) => string };

type Values = Record<string, string | string[]>;

/** Filters toggle + collapsible filter bar (Submit / Clear / "Filters
 *  active") for any table; same markup as the Connections tab. */
export function useCommunityCareTableFilters<R>(
  allRows: R[],
  idPrefix: string,
  fields: TableFilterField<R>[],
) {
  // US 20293: only rows of the members the "Viewing" selection shows.
  const scope = useContext(CommunityCareViewingScope);
  const memberFields = fields.filter((f) => f.kind === "members");
  const rows =
    scope && memberFields.length > 0
      ? allRows.filter((r) =>
          memberFields.some((f) => inViewingScope(scope, f.get(r))),
        )
      : allRows;
  const empty = (): Values =>
    Object.fromEntries(
      fields.flatMap((f): [string, string | string[]][] =>
        f.kind === "dateRange"
          ? [[`${f.key}From`, ""], [`${f.key}To`, ""]]
          : f.kind === "date"
            ? [[f.key, ""]]
            : f.kind === "members"
              ? [[f.key, []]]
              : [[f.key, ANY]],
      ),
    );
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Values>(empty);
  const [applied, setApplied] = useState<Values | null>(null);
  const set = (key: string, value: string | string[]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const matches = (r: R) => {
    const f = applied;
    if (!f) return true;
    return fields.every((field) => {
      if (field.kind === "dateRange") {
        const from = f[`${field.key}From`] as string;
        const to = f[`${field.key}To`] as string;
        const t = dateToTime(field.get(r));
        if (from && !(t >= dateToTime(from))) return false;
        if (to && !(t <= dateToTime(to))) return false;
        return true;
      }
      if (field.kind === "date") {
        const on = f[field.key] as string;
        return !on || dateToTime(field.get(r)) === dateToTime(on);
      }
      if (field.kind === "members") {
        const picked = f[field.key] as string[];
        return (
          picked.length === 0 ||
          splitMembers(field.get(r)).some((m) => picked.includes(m))
        );
      }
      const v = f[field.key] as string;
      return v === ANY || field.get(r) === v;
    });
  };
  const visible = rows.filter(matches);

  const panelId = `${idPrefix}-filters`;

  /** Filters toggle + "Filters active" (place at the right of the header). */
  const filtersButton = (
    <>
      <Button
        variant={open ? "outline-primary" : "outline"}
        size="sm"
        className="max-md:h-11"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontal aria-hidden="true" />
        Filters
        {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
      </Button>
      {applied && <Badge variant="success">Filters active</Badge>}
    </>
  );

  /** Collapsible filter bar (place between the header and the table). */
  const panel = open ? (
    <div
      id={panelId}
      className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
      style={{
        borderBottom: "1px solid var(--slds-g-color-border-base-1)",
        backgroundColor: "var(--slds-g-color-background-alt)",
      }}
    >
      {fields.map((field) => {
        if (field.kind === "dateRange")
          return (["From", "To"] as const).map((end) => {
            const key = `${field.key}${end}`;
            return (
              <div key={key} className="space-y-1.5">
                <FieldLabel htmlFor={`${idPrefix}-${key}`}>
                  {end === "From" ? field.fromLabel : field.toLabel}
                </FieldLabel>
                <DateInput
                  id={`${idPrefix}-${key}`}
                  value={draft[key] as string}
                  onChange={(v) => set(key, v)}
                />
              </div>
            );
          });
        if (field.kind === "date")
          return (
            <div key={field.key} className="space-y-1.5">
              <FieldLabel htmlFor={`${idPrefix}-${field.key}`}>{field.label}</FieldLabel>
              <DateInput
                id={`${idPrefix}-${field.key}`}
                value={draft[field.key] as string}
                onChange={(v) => set(field.key, v)}
              />
            </div>
          );
        if (field.kind === "members")
          return (
            <div key={field.key} className="space-y-1.5">
              <FieldLabel htmlFor={`${idPrefix}-${field.key}`}>{field.label}</FieldLabel>
              <MultiSelect
                id={`${idPrefix}-${field.key}`}
                aria-label={field.label}
                options={uniq(
                  rows.flatMap((r) => splitMembers(field.get(r))),
                ).filter((m) => inViewingScope(scope, m))}
                value={draft[field.key] as string[]}
                onValueChange={(v) => set(field.key, v)}
                placeholder="All"
                display="inline"
              />
            </div>
          );
        return (
          <div key={field.key} className="space-y-1.5">
            <FieldLabel htmlFor={`${idPrefix}-${field.key}`}>{field.label}</FieldLabel>
            <Select value={draft[field.key] as string} onValueChange={(v) => set(field.key, v)}>
              <SelectTrigger id={`${idPrefix}-${field.key}`} surface="base"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-[260px]">
                <SelectItem value={ANY}>All</SelectItem>
                {uniq(rows.map(field.get)).map((o) => (
                  <SelectItem key={o} value={o}>{field.format ? field.format(o) : o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
      <div className="sm:col-span-3 flex justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setDraft(empty());
            setApplied(null);
          }}
        >
          Clear
        </Button>
        <Button size="sm" onClick={() => setApplied({ ...draft })}>
          Submit
        </Button>
      </div>
    </div>
  ) : null;

  return { visible, filtersButton, panel, active: applied !== null };
}

export function useCommunityCareConnectionFilters(rows: Connection[], idPrefix: string) {
  const [search, setSearch] = useState("");

  const searched = rows.filter((c) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      [typeLabel(c.type), connectionMember(c), c.status || "", c.location || "", c.startDate, c.endDate]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  });
  // Members first (as on every My Members filter bar); no Start / End Date.
  const { visible, filtersButton, panel } = useCommunityCareTableFilters(
    searched,
    `${idPrefix}-connection`,
    [
      { kind: "members", key: "member", label: "Members", get: connectionMember },
      { kind: "select", key: "type", label: "Type", get: (c) => c.type, format: typeLabel },
      { kind: "select", key: "status", label: "Status", get: (c) => c.status || "" },
      { kind: "select", key: "location", label: "Location", get: (c) => c.location || "" },
    ],
  );

  /** Search box (place before Add Connection). */
  const searchBox = (
    <div className="relative w-full sm:w-56">
      <Search
        aria-hidden="true"
        className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
        style={{ color: "var(--slds-g-color-text-weak)" }}
      />
      <Input
        aria-label="Search connections"
        placeholder="Search connections..."
        surface="base"
        className="pl-9 h-8 w-full text-[13px] max-md:h-11"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </div>
  );

  return { visible, searchBox, filtersButton, panel };
}

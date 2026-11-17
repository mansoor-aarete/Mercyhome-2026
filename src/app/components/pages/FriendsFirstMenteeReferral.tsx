// Friends First › Mentee Referral (US 20236 + US 20002). Lists the Pending
// (draft) and Closed mentee referrals; submitted referrals become mentees
// and are listed on Mentee Search instead. "+ Add Mentee Referral" and the
// Mentee Name links open the referral form in MenteeReferralDialog.
// Built from the same shared pieces as Mentee Search (PageHeader, container
// Card, TableToolbar, TableFooterBar) with the Volunteer Applications
// column set.

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ClipboardList,
  Heart,
  Plus,
  RefreshCw,
  Search,
  X,
} from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { EmptyState } from "../ui/empty-state";
import { Input } from "../ui/input";
import { MultiSelect } from "../ui/multi-select";
import { PageHeader } from "../ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  TableFooterBar,
  TableToolbar,
} from "../ui/table-toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip";
import { MenteeReferralDialog } from "../ff-mentee/MenteeReferralDialog";
import {
  refreshFFStoreFromStorage,
  useFFReferralWork,
} from "../../data/ffMenteeStore";
import {
  SUB_PROGRAMMES,
  SUB_PROGRAMME_BADGE_VARIANT,
  type FFReferralRecord,
} from "../../data/mockFriendsFirstData";

const PAGE_SIZE = 12;
/** Placeholder for a missing value. */
const EMPTY = "—";

const REFERRAL_STAGES = ["Pending", "Closed"] as const;
type ReferralStage = (typeof REFERRAL_STAGES)[number];

/** Pending reuses the Draft badge colour; Closed the Inactive one. */
const STAGE_BADGE_VARIANT = {
  Pending: "warning",
  Closed: "neutral",
} as const satisfies Record<ReferralStage, string>;

const COLUMNS = [
  "App ID",
  "Mentee Name",
  "Sub-Program",
  "Coordinator",
  // US 20236 feedback: the form's Referral Date (MM/DD/YYYY).
  "Referral Date",
  "Submitted",
  "Stage",
] as const;

interface ReferralRow {
  id: string;
  name: string;
  program: FFReferralRecord["recommendedProgram"];
  referralDate: string;
  submitted: string;
  stage: ReferralStage;
}

const toRow = (r: FFReferralRecord): ReferralRow => ({
  id: r.id,
  name:
    (r.answers?.candidateName ?? r.candidateName ?? "").trim() ||
    "Unnamed referral",
  program: r.recommendedProgram,
  referralDate:
    (r.answers?.referralDate ?? r.referralDate ?? "").trim() || EMPTY,
  submitted: r.submittedDate || EMPTY,
  stage: r.status === "closed" ? "Closed" : "Pending",
});

export function FriendsFirstMenteeReferral() {
  // Saved referrals, newest updated first.
  const work = useFFReferralWork();
  const [search, setSearch] = useState("");
  const [programs, setPrograms] = useState<string[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{
    open: boolean;
    /** New key per opening so the form starts from the saved values. */
    key: number;
    id: string | null;
  }>({ open: false, key: 0, id: null });

  const rows = useMemo(
    () =>
      work
        .filter(
          (r) => r.status === "draft" || r.status === "closed",
        )
        .map(toRow),
    [work],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.name.toLowerCase().includes(q)) &&
        (programs.length === 0 ||
          programs.includes(r.program)) &&
        (stages.length === 0 || stages.includes(r.stage)),
    );
  }, [rows, search, programs, stages]);

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(
    pageStart,
    pageStart + PAGE_SIZE,
  );

  const hasFilters =
    search.trim() !== "" ||
    programs.length > 0 ||
    stages.length > 0;

  // Any change to search/filter criteria returns to page 1.
  const withPageReset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  const clearFilters = () => {
    setSearch("");
    setPrograms([]);
    setStages([]);
    setPage(1);
  };

  const openReferral = (id: string | null) =>
    setDialog((d) => ({ open: true, key: d.key + 1, id }));

  // Re-reads saved data through the store; search and filters are kept.
  const refresh = () => {
    if (!refreshFFStoreFromStorage())
      toast.error("Mentee referrals can't be refreshed", {
        description:
          "Saved data could not be read. What you see has not been changed.",
      });
  };

  return (
    <div className="flex h-full flex-col bg-[var(--slds-g-color-background-alt-2)]">
      <PageHeader
        icon={Heart}
        eyebrow="Friends First"
        title="Mentee Referral"
        actions={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={refresh}
                aria-label="Refresh mentee referrals"
              >
                <RefreshCw />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        }
      />

      {/* Extra bottom padding clears the fixed 40px utility bar. */}
      <div className="app-page-x flex min-h-0 flex-1 flex-col gap-[var(--app-section-gap)] overflow-y-auto pb-16 pt-[var(--app-section-gap)]">
        <Card variant="container" elevation="sm">
          <TableToolbar
            live
            title={`Mentee Referrals (${filtered.length})`}
          >
            <div
              className="flex flex-wrap items-center justify-end gap-2"
              role="search"
              aria-label="Mentee referral filters"
            >
              <MultiSelect
                id="referral-filter-subprogram"
                aria-label="Sub-Program"
                display="inline"
                className="w-48"
                placeholder="All Sub-Programs"
                options={SUB_PROGRAMMES}
                value={programs}
                onValueChange={withPageReset(setPrograms)}
              />
              <MultiSelect
                id="referral-filter-stage"
                aria-label="Stage"
                display="inline"
                className="w-40"
                placeholder="All Stages"
                options={REFERRAL_STAGES}
                value={stages}
                onValueChange={withPageReset(setStages)}
              />
              <Input
                id="referral-search-name"
                size="md"
                aria-label="Mentee Name"
                placeholder="Search"
                leadingIcon={<Search className="size-4" />}
                value={search}
                onChange={(e) =>
                  withPageReset(setSearch)(e.target.value)
                }
                className="w-56"
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearFilters}
                >
                  <X /> Clear Filters
                </Button>
              )}
              <Button
                type="button"
                onClick={() => openReferral(null)}
              >
                <Plus /> Add Mentee Referral
              </Button>
            </div>
          </TableToolbar>

          <Table
            containerClassName="overflow-x-auto"
            className="min-w-[900px]"
          >
            <TableHeader>
              <TableRow hoverable={false}>
                {COLUMNS.map((label) => (
                  <TableHead
                    key={label}
                    variant="slds"
                    size="md"
                  >
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell
                    tone="muted"
                    className="font-mono whitespace-nowrap"
                  >
                    {r.id}
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="link-info"
                      size="inline"
                      onClick={() => openReferral(r.id)}
                    >
                      {r.name}
                    </Button>
                  </TableCell>
                  <TableCell>
                    {r.program ? (
                      <Badge
                        variant={
                          SUB_PROGRAMME_BADGE_VARIANT[r.program]
                        }
                      >
                        {r.program}
                      </Badge>
                    ) : (
                      <span className="text-[var(--slds-g-color-text-weak)]">
                        {EMPTY}
                      </span>
                    )}
                  </TableCell>
                  <TableCell tone="muted">{EMPTY}</TableCell>
                  <TableCell
                    tone="muted"
                    className="whitespace-nowrap"
                  >
                    {r.referralDate}
                  </TableCell>
                  <TableCell
                    tone="muted"
                    className="whitespace-nowrap"
                  >
                    {r.submitted}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STAGE_BADGE_VARIANT[r.stage]}>
                      {r.stage}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {pageRows.length === 0 && (
                <TableRow hoverable={false}>
                  <TableCell colSpan={COLUMNS.length}>
                    <div className="py-16">
                      {rows.length === 0 ? (
                        <EmptyState
                          icon={ClipboardList}
                          title="No mentee referrals yet"
                          description="Select Add Mentee Referral to start one."
                        />
                      ) : (
                        <EmptyState
                          icon={Search}
                          title="No applications match your filters"
                          description="Try adjusting your search or filters."
                          actionLabel="Clear filters"
                          onAction={clearFilters}
                        />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {pageRows.length > 0 && (
            <TableFooterBar
              start={pageStart + 1}
              end={pageStart + pageRows.length}
              total={filtered.length}
              countLabel="records"
              currentPage={safePage}
              totalPages={totalPages}
              onPrevious={() => setPage(safePage - 1)}
              onNext={() => setPage(safePage + 1)}
            />
          )}
        </Card>
      </div>

      <MenteeReferralDialog
        key={dialog.key}
        open={dialog.open}
        referralId={dialog.id}
        onOpenChange={(open) =>
          setDialog((d) => ({ ...d, open }))
        }
      />
    </div>
  );
}

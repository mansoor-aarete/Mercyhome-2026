import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Printer,
} from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import { badgeVariants } from "../ui/badge";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { cn } from "../ui/utils";
import {
  monthGridWeeks,
  shiftIso,
  startOfWeekIso,
  viewRange,
  type CalendarView,
} from "../../lib/passCalendar";
import { addDaysIso } from "../../lib/passes";
import { isoToMdy, mdyToIso } from "../../lib/dateFormat";
import { printTransitionPlan } from "../../lib/printTransitionPlan";
import {
  planConnectionsInRange,
  planConnectionsOn,
  planEventDays,
  planParticipants,
} from "../../lib/transitionPlanCalendar";
import type { PlanConnection } from "../../data/transitionSummaryStore";

// Transition Summary → Plan calendar (US 20274, Phase 3). Same toolbar and
// month / week / day markup as the Pass Calendar (PassCalendar.tsx) and
// its lib/passCalendar layout helpers, showing this summary's Plan
// connections. Adding / opening an event goes through the Plan's existing
// Connection dialog (the parent owns it).

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

function rangeLabel(iso: string, view: CalendarView): string {
  const { y, m, d } = parts(iso);
  if (view === "month") return `${MONTHS[m - 1]} ${y}`;
  if (view === "day") {
    const dow = new Date(y, m - 1, d).getDay();
    return `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dow]}, ${MONTHS[m - 1]} ${d}, ${y}`;
  }
  const [s, e] = viewRange(iso, "week");
  return `${isoToMdy(s)} – ${isoToMdy(e)}`;
}

const todayIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const daysOf = planEventDays;
const participantsOf = planParticipants;

export function TransitionPlanCalendar({
  connections,
  readOnly,
  youthName,
  summaryId,
  onAdd,
  onOpen,
}: {
  connections: PlanConnection[];
  readOnly: boolean;
  youthName: string;
  summaryId: string;
  /** New connection on that day (MM/DD/YYYY), or with no date. */
  onAdd: (startDateMdy?: string) => void;
  onOpen: (c: PlanConnection) => void;
}) {
  const [view, setView] = useState<CalendarView>("month");
  const [selected, setSelected] = useState(() => {
    const first = connections
      .map((c) => daysOf(c)[0])
      .filter(Boolean)
      .sort()[0];
    return first ?? todayIso();
  });
  const today = todayIso();

  const on = (iso: string) => planConnectionsOn(connections, iso);
  const [from, to] = viewRange(selected, view);
  const inRange = planConnectionsInRange(connections, from, to);

  const print = () =>
    printTransitionPlan({
      youthName,
      summaryId,
      period: rangeLabel(selected, view),
      events: inRange
        .map((c) => ({
          date: isoToMdy(daysOf(c)[0]),
          time: [c.startTime, c.endTime].filter(Boolean).join(" – "),
          type: c.type,
          participants: participantsOf(c),
          location: String(c.location ?? ""),
        }))
        .sort((a, b) =>
          mdyToIso(a.date).localeCompare(mdyToIso(b.date)) ||
          a.time.localeCompare(b.time),
        ),
    });

  function EventChip({ c }: { c: PlanConnection }) {
    return (
      <button
        type="button"
        onClick={() => onOpen(c)}
        className={cn(
          badgeVariants({ variant: "neutral" }),
          "w-full justify-start gap-1 overflow-hidden cursor-pointer",
        )}
        aria-label={`${c.type} on ${isoToMdy(daysOf(c)[0])}`}
        title={participantsOf(c)}
      >
        <span className="truncate">
          {[c.startTime, c.type].filter(Boolean).join(" ")}
        </span>
      </button>
    );
  }

  function WeekRow({ days, mode }: { days: string[]; mode: "week" | "month" }) {
    const month = parts(selected).m;
    return (
      <div className="grid grid-cols-7" data-week-start={days[0]}>
        {days.map((d, i) => (
          <div
            key={d}
            className={cn(
              "border-r border-b border-border last:border-r-0 min-h-[5.5rem] pb-2",
              mode === "month" &&
                parts(d).m !== month &&
                "bg-[var(--slds-g-color-background-alt)]",
            )}
          >
            <div className="flex items-center justify-between px-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelected(d);
                  setView("day");
                }}
                aria-label={`Open ${isoToMdy(d)} in Day view`}
                className={cn(
                  "slds-text-3 h-6 min-w-6 px-1 rounded-full",
                  d === today
                    ? "bg-[var(--color-brand-primary)] text-white font-semibold"
                    : "text-[var(--slds-g-color-text-default)] hover:underline",
                )}
              >
                {mode === "week" ? `${WEEKDAY_SHORT[i]} ${parts(d).d}` : parts(d).d}
              </button>
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost-primary"
                  size="icon-xs"
                  onClick={() => onAdd(isoToMdy(d))}
                  aria-label={`Add connection on ${isoToMdy(d)}`}
                  title={`Add connection on ${isoToMdy(d)}`}
                >
                  <Plus />
                </Button>
              )}
            </div>
            <div className="space-y-1 px-1 pt-1">
              {on(d).map((c) => (
                <EventChip key={c.id} c={c} />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  const weekDays = Array.from({ length: 7 }, (_, i) =>
    addDaysIso(startOfWeekIso(selected), i),
  );

  return (
    <div className="overflow-hidden rounded-[var(--slds-c-card-radius-border)] border border-border bg-[var(--slds-g-color-background-base)]">
      {/* Toolbar — same controls as the Pass Calendar. */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setSelected(todayIso())}>
            Today
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous"
            onClick={() => setSelected(shiftIso(selected, view, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next"
            onClick={() => setSelected(shiftIso(selected, view, 1))}
          >
            <ChevronRight />
          </Button>
          <h2
            className="slds-text-5 font-semibold px-1 text-[var(--slds-g-color-text-default)]"
            data-range-label
          >
            {rangeLabel(selected, view)}
          </h2>
          <ToggleGroup
            type="single"
            variant="outline"
            value={view}
            onValueChange={(v) => v && setView(v as CalendarView)}
            aria-label="Calendar view"
          >
            <ToggleGroupItem value="day" aria-label="Day">
              Day
            </ToggleGroupItem>
            <ToggleGroupItem value="week" aria-label="Week">
              Week
            </ToggleGroupItem>
            <ToggleGroupItem value="month" aria-label="Month">
              Month
            </ToggleGroupItem>
          </ToggleGroup>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={print}>
              <Printer /> Print
            </Button>
            {!readOnly && (
              <Button
                variant="outline-primary"
                onClick={() =>
                  onAdd(view === "day" ? isoToMdy(selected) : undefined)
                }
              >
                <Plus /> Add Connection
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className={view === "day" ? "" : "min-w-[700px]"} data-view={view}>
          {view === "day" && (
            <div className="p-4 space-y-2">
              {on(selected).length === 0 ? (
                <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                  No connections on this day.
                </p>
              ) : (
                on(selected).map((c) => (
                  <div
                    key={c.id}
                    className="grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-2 items-center border-b border-border pb-2"
                  >
                    <EventChip c={c} />
                    <div className="slds-text-3 text-[var(--slds-g-color-text-default)] min-w-0">
                      <p>
                        {[c.startTime, c.endTime].filter(Boolean).join(" – ") || "—"}
                      </p>
                      <p className="truncate text-[var(--slds-g-color-text-weak)]">
                        {participantsOf(c) || "—"}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
          {view === "week" && <WeekRow days={weekDays} mode="week" />}
          {view === "month" && (
            <>
              <div className="grid grid-cols-7 border-b border-border bg-[var(--slds-g-color-background-alt)]">
                {WEEKDAY_SHORT.map((w) => (
                  <div
                    key={w}
                    className="slds-text-3 px-1.5 py-1 font-semibold text-[var(--slds-g-color-text-weak)]"
                  >
                    {w}
                  </div>
                ))}
              </div>
              {monthGridWeeks(selected).map((wk) => (
                <WeekRow key={wk[0]} days={wk} mode="month" />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

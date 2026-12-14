import { useState } from "react";
import { Pencil, Plus, Trash2 } from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  ConnectionFormDialog,
  EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES,
  type Connection,
} from "./ConnectionFormDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { TransitionPlanCalendar } from "./TransitionPlanCalendar";
import { isoToMdy } from "../../lib/dateFormat";
import { removePlanConnection } from "../../lib/transitionPlanCalendar";
import type {
  PlanConnection,
  TransitionSummaryType,
} from "../../data/transitionSummaryStore";
import { useIsMobile } from "../ui/use-mobile";
import {
  MobileCardList,
  MobileRecordCard,
} from "../pages/CommunityCareMobileList";

// Internal Transition Summary → Plan (US 20101). Reuses the existing
// Connection form in "transition-summary" mode (three types, participants
// with Constituent IDs, no Admissions automation). The form writes into
// the summary editor's draft through `onChange`; nothing is published or
// persisted until the summary itself is saved. The shared youth
// connection store is in-memory only, so Plan connections are stored in
// the summary record (one persisted copy).
//
// External Transition Summary → Plan (US 20532): the same Plan, switched by
// `summaryType`. External offers only EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES
// and has no Service Coordination (form, grid). Internal is unchanged.

/** The types a Plan's Connection popup offers. External: its two types,
 *  plus an edited record's own saved type when it is another one (so an
 *  older External connection can still be saved). Internal: the form's own
 *  transition-summary list (no override). */
export function planTypeOptions(
  summaryType: TransitionSummaryType,
  editing: { type?: string } | null | undefined,
): string[] | undefined {
  if (summaryType !== "External") return undefined;
  const saved = editing?.type;
  return saved && !EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES.includes(saved)
    ? [...EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES, saved]
    : EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES;
}

/** The Plan grid's columns (External: no Service Coordination). */
export function planColumns(summaryType: TransitionSummaryType): string[] {
  return [
    "Type",
    "Start Date",
    "End Date",
    "Location",
    ...(summaryType === "External" ? [] : ["Service Coordination"]),
    "Participants",
  ];
}

export interface PlanDialogState {
  /** null = adding a new connection. */
  editing: PlanConnection | null;
  /** US 20274: a new connection's day, from the calendar (MM/DD/YYYY). */
  startDate?: string;
}

let participantSeq = 0;

const newPlanConnectionId = () =>
  `PC-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export function TransitionPlanSection({
  connections,
  readOnly,
  dialog,
  onDialogChange,
  onChange,
  youthName = "",
  summaryId = "",
  summaryType = "Internal",
}: {
  connections: PlanConnection[];
  readOnly: boolean;
  dialog: PlanDialogState | null;
  onDialogChange: (d: PlanDialogState | null) => void;
  onChange: (next: PlanConnection[]) => void;
  /** US 20274: shown on the printed calendar. */
  youthName?: string;
  summaryId?: string;
  /** US 20532: "External" → two types, no Service Coordination. Default
   *  "Internal" keeps today's Plan. */
  summaryType?: TransitionSummaryType;
}) {
  const [deleting, setDeleting] = useState<PlanConnection | null>(null);
  const isExternal = summaryType === "External";
  const columns = planColumns(summaryType);
  // Phones (< md): the grid as cards. Desktop / tablet unchanged.
  const isMobile = useIsMobile();
  const participantsText = (c: PlanConnection) =>
    c.participantList
      .map((p) =>
        p.role ? `${p.participant} (${p.role})` : p.participant,
      )
      .filter(Boolean)
      .join(", ") || "—";
  // Adapter for the form's list setter. Rows the form adds get a stable
  // Plan id; existing rows keep theirs.
  const setConnections: React.Dispatch<
    React.SetStateAction<Connection[]>
  > = (update) => {
    const prev = connections as unknown as Connection[];
    const next =
      typeof update === "function" ? update(prev) : update;
    const known = new Set(connections.map((c) => c.id));
    onChange(
      next.map((c) =>
        known.has(c.id)
          ? c
          : { ...c, id: newPlanConnectionId() },
      ) as unknown as PlanConnection[],
    );
  };
  // Unique per call: above every saved participant id and never repeated.
  const nextParticipantId = () =>
    Math.max(
      0,
      ...connections.flatMap((c) =>
        c.participantList.map((p) => p.id),
      ),
    ) + ++participantSeq;

  return (
    <div className="space-y-3">
      {/* US 20274: every Plan connection on a calendar (Pass Calendar
          markup); add on a day / open an event → the same dialog. */}
      <TransitionPlanCalendar
        connections={connections}
        readOnly={readOnly}
        youthName={youthName}
        summaryId={summaryId}
        onAdd={(startDate) => onDialogChange({ editing: null, startDate })}
        onOpen={(c) => !readOnly && onDialogChange({ editing: c })}
      />
      <div className="flex items-center justify-between gap-2 pt-3">
        <h4
          id="its-plan-heading"
          className="slds-text-5 font-semibold text-[var(--slds-g-color-text-default)]"
        >
          Connections
        </h4>
        {!readOnly && (
          <Button
            type="button"
            variant="outline-primary"
            size="sm"
            className="max-md:h-11"
            onClick={() => onDialogChange({ editing: null })}
          >
            <Plus />
            Add Connection
          </Button>
        )}
      </div>
      <Card variant="container">
        {isMobile ? (
          connections.length === 0 ? (
            <p className="p-4 slds-text-4 text-[var(--slds-g-color-text-weak)]">
              No connections added.
            </p>
          ) : (
            <MobileCardList label="Connections">
              {connections.map((c) => (
                <MobileRecordCard
                  key={c.id}
                  title={c.type}
                  fields={[
                    ["Start Date", isoToMdy(c.startDate) || "—"],
                    ["End Date", isoToMdy(c.endDate) || "—"],
                    ["Location", (c.location as string) || "—"],
                    ...(isExternal
                      ? []
                      : ([
                          [
                            "Service Coordination",
                            c.serviceCoordination ? "Yes" : "No",
                          ],
                        ] as [string, string][])),
                    ["Participants", participantsText(c)],
                  ]}
                  menuLabel={`${c.type} connection`}
                  menu={
                    readOnly
                      ? undefined
                      : [
                          {
                            label: "Modify",
                            icon: <Pencil aria-hidden="true" />,
                            onSelect: () => onDialogChange({ editing: c }),
                          },
                          {
                            label: "Delete",
                            icon: <Trash2 aria-hidden="true" />,
                            onSelect: () => setDeleting(c),
                            destructive: true,
                          },
                        ]
                  }
                />
              ))}
            </MobileCardList>
          )
        ) : (
        <Table aria-labelledby="its-plan-heading">
          <TableHeader>
            <TableRow hoverable={false}>
              {columns.map((h) => (
                <TableHead key={h} variant="slds">
                  {h}
                </TableHead>
              ))}
              {!readOnly && (
                <TableHead variant="slds">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {connections.length === 0 && (
              <TableRow hoverable={false}>
                <TableCell
                  tone="muted"
                  colSpan={columns.length + (readOnly ? 0 : 1)}
                >
                  No connections added.
                </TableCell>
              </TableRow>
            )}
            {connections.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{c.type}</TableCell>
                <TableCell>
                  {isoToMdy(c.startDate) || "—"}
                </TableCell>
                <TableCell>
                  {isoToMdy(c.endDate) || "—"}
                </TableCell>
                <TableCell wrap>
                  {(c.location as string) || "—"}
                </TableCell>
                {!isExternal && (
                  <TableCell>
                    {c.serviceCoordination ? "Yes" : "No"}
                  </TableCell>
                )}
                <TableCell wrap>{participantsText(c)}</TableCell>
                {!readOnly && (
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost-primary"
                      size="icon-xs"
                      aria-label={`Modify ${c.type} connection`}
                      onClick={() =>
                        onDialogChange({ editing: c })
                      }
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Delete ${c.type} connection`}
                      className="text-[#c23934] hover:text-[#c23934]"
                      onClick={() => setDeleting(c)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        )}
      </Card>

      {!readOnly && (
        <ConnectionFormDialog
          isOpen={!!dialog}
          onOpenChange={(o) => !o && onDialogChange(null)}
          editingConnection={
            (dialog?.editing as unknown as Connection | null) ??
            null
          }
          // Unused by the form; dialog state is owned by the summary editor.
          setEditingConnection={() => {}}
          connections={connections as unknown as Connection[]}
          setConnections={setConnections}
          getNextParticipantId={nextParticipantId}
          initialStartDate={dialog?.startDate}
          mode="transition-summary"
          typeOptionsOverride={planTypeOptions(
            summaryType,
            dialog?.editing,
          )}
          omitServiceCoordination={isExternal || undefined}
        />
      )}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this connection?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `${deleting.type} on ${isoToMdy(deleting.startDate) || "—"} is removed from the Plan when the summary is saved.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              style={{ backgroundColor: "#c23934" }}
              onClick={() => {
                if (deleting)
                  onChange(removePlanConnection(connections, deleting.id));
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
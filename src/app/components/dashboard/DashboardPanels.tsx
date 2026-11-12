// Program dashboard panels (moved as-is from ProgramRecordPage, "Community
// care 001") so other dashboards can reuse them: SectionCard, RecordTable,
// SnapshotHeaderAction + useSnapshot, and the read-only record viewer.
// ProgramRecordPage imports them back unchanged.

import { useState } from "react";
import { RefreshCw } from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip";

// ─── Shared style helpers (mirrors Programs.tsx) ───────────────────────────

const sldsBorder =
  "1px solid var(--slds-g-color-border-base-1)";
const sldsWeak = "var(--slds-g-color-text-weak)";
const sldsDefault = "var(--slds-g-color-text-default)";
const sldsBase = "var(--slds-g-color-background-base)";
const sldsAlt = "var(--slds-g-color-background-alt)";

export function SectionCard({
  title,
  header,
  headerAction,
  children,
}: {
  title?: string;
  /** Replaces the title row — e.g. a separated TabsList for a tabbed card. */
  header?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="overflow-hidden"
      style={{
        border: sldsBorder,
        borderRadius: "var(--slds-c-card-radius-border)",
        backgroundColor: sldsBase,
      }}
    >
      {header ?? (
        <div
          className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
          style={{
            borderBottom: sldsBorder,
            backgroundColor: sldsAlt,
          }}
        >
          <h3
            className="text-[13px] font-semibold min-w-0"
            style={{ color: sldsDefault }}
          >
            {title}
          </h3>
          {headerAction}
        </div>
      )}
      <div className="px-4 py-4 space-y-4">{children}</div>
    </div>
  );
}

// Columns follow the row's own width (container queries), not the viewport,
// so the same fields read as 2 columns in the narrow Program card and 3 at
// full width in Edit/Create.
export function FieldRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 @3xs:grid-cols-2 @2xl:grid-cols-3 gap-x-6 gap-y-4">
        {children}
      </div>
    </div>
  );
}

export function FieldLabel({
  children,
  required,
  htmlFor,
}: {
  children: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="slds-form-label block"
      style={{ color: sldsWeak }}
    >
      {children}
      {required && <span style={{ color: "#c23934" }}> *</span>}
    </label>
  );
}

// Read-only record value — plain text, never boxed like an input, so it
// can't be mistaken for an editable field (same treatment as the Field
// helper on the other record pages, e.g. TutorApplicantRecord).
export function ReadText({ value }: { value: string }) {
  return (
    <p className="slds-text-4" style={{ color: sldsDefault }}>
      {value || "—"}
    </p>
  );
}

// Loads a Program-scoped query and re-runs it on manual Refresh (no polling),
// stamping when the data was last read. Each component owns its own instance,
// so Refresh reloads only that component. The data is keyed by `scopeKey`
// (the Program ID): when navigating between Program records (which reuses
// this page) the new Program's data is loaded during the same render, so a
// previous Program's rows are never shown, even for one frame.
export function useSnapshot<T>(load: () => T, scopeKey: number) {
  const [state, setState] = useState(() => ({
    scopeKey,
    data: load(),
    updatedAt: new Date(),
  }));
  const refresh = () =>
    setState({ scopeKey, data: load(), updatedAt: new Date() });
  if (state.scopeKey !== scopeKey) {
    const next = {
      scopeKey,
      data: load(),
      updatedAt: new Date(),
    };
    setState(next);
    return {
      data: next.data,
      updatedAt: next.updatedAt,
      refresh,
    };
  }
  return {
    data: state.data,
    updatedAt: state.updatedAt,
    refresh,
  };
}

export function formatTimestamp(d: Date): string {
  return d.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function SnapshotHeaderAction({
  count,
  updatedAt,
  onRefresh,
  sectionLabel,
}: {
  count: number;
  updatedAt: Date;
  onRefresh: () => void;
  /** Names the section in the icon-only Refresh button's label. */
  sectionLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 flex-wrap justify-end">
      <Badge variant={count > 0 ? "warning" : "neutral"}>
        {count}
      </Badge>
      <span className="slds-text-3" style={{ color: sldsWeak }}>
        Last updated: {formatTimestamp(updatedAt)}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label={`Refresh ${sectionLabel}`}
            onClick={onRefresh}
          >
            <RefreshCw />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Refresh</TooltipContent>
      </Tooltip>
    </div>
  );
}

// Same table framing as Capacity History.
export function RecordTable({
  headers,
  children,
  leadingHeader,
}: {
  headers: string[];
  children: React.ReactNode;
  /** Optional, additive (Community care 001): a first header cell before
   *  the text headers, e.g. a select-all checkbox. Omitted on the Program
   *  dashboard, which renders exactly as before. */
  leadingHeader?: React.ReactNode;
}) {
  return (
    <div
      className="overflow-x-auto"
      style={{
        border: sldsBorder,
        borderRadius: "var(--slds-c-card-radius-border)",
      }}
    >
      <Table>
        <TableHeader style={{ backgroundColor: sldsAlt }}>
          <TableRow>
            {leadingHeader !== undefined && (
              <TableHead className="px-3 h-9 w-10">{leadingHeader}</TableHead>
            )}
            {headers.map((h) => (
              <TableHead
                key={h}
                className="px-3 h-9"
                style={{ color: sldsWeak, fontSize: 12 }}
              >
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

export const cellClass = "px-3 py-2.5 slds-text-4";

// Read-only view of an underlying record (or a Program-scoped record list)
// for objects that have no record page in the app yet — Documents,
// Connections, Med Documentation Reviews and Missing Med Documentation.
// Reuses the app Dialog + field/table patterns.
export interface RecordView {
  title: string;
  description: string;
  fields?: { label: string; value: React.ReactNode }[];
  body?: React.ReactNode;
  action?: { label: string; onClick: () => void };
}

/** The read-only record dialog (was inline in ProgramRecordPage). */
export function RecordViewDialog({
  recordView,
  onClose,
}: {
  recordView: RecordView | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={recordView !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size={recordView?.body ? "lg" : "md"}>
        <DialogHeader>
          <DialogTitle>{recordView?.title}</DialogTitle>
          <DialogDescription>
            {recordView?.description}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4 bg-white">
          {recordView?.fields && (
            <FieldRow>
              {recordView.fields.map((f) => (
                <div key={f.label} className="space-y-1.5">
                  <FieldLabel>{f.label}</FieldLabel>
                  {typeof f.value === "string" ? (
                    <ReadText value={f.value} />
                  ) : (
                    <div>{f.value}</div>
                  )}
                </div>
              ))}
            </FieldRow>
          )}
          {recordView?.body}
        </DialogBody>
        <DialogFooter>
          {recordView?.action && (
            <Button
              type="button"
              variant="outline"
              onClick={recordView.action.onClick}
            >
              {recordView.action.label}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

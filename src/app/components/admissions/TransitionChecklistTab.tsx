import { useNavigate } from "react-router";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Section } from "./InternalTransitionDetailsForm";
import {
  checklistGroups,
  type ChecklistCode,
  type ChecklistLink,
} from "../../data/transitionChecklistCodes";
import {
  CHECKLIST_STATUS_OPTIONS,
  type ChecklistEntry,
  type ChecklistStatus,
  type TransitionSummaryType,
} from "../../data/transitionSummaryStore";

// Transition Summary → Checklist (US 20274, Phase 2). Three titled
// sections read from the code list (data/transitionChecklistCodes): TASK
// NAME and STATUS only (AC-10). Controlled by the parent's draft; never
// writes the store. Automation rows show what the system did.

/** The page a Section 1 task name opens (DEFAULT targets); "plan" switches
 *  to this summary's Plan tab. */
export function checklistLinkRoute(
  link: ChecklistLink,
  youthId: string,
): string | null {
  const base = `/constituents/${encodeURIComponent(youthId)}`;
  switch (link) {
    case "contact":
      return base;
    case "relationships":
      return `${base}?section=relationships`;
    case "medications":
      return `${base}?tab=healthOverview`;
    case "goals":
      return `${base}?tab=treatmentPlanning`;
    case "programEnrollment":
      return `${base}?tab=programEnrollment`;
    case "pass":
      return `${base}?section=pass`;
    default:
      return null;
  }
}

/** MM/DD/YYYY hh:mm AM/PM */
function stamp(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${p(d.getHours() % 12 || 12)}:${p(d.getMinutes())} ${d.getHours() >= 12 ? "PM" : "AM"}`;
}

export function TransitionChecklistTab({
  type,
  youthId,
  value,
  readOnly,
  onChange,
  onOpenPlan,
  footer,
}: {
  type: TransitionSummaryType;
  youthId: string;
  value: Record<string, ChecklistEntry>;
  readOnly: boolean;
  onChange: (code: string, status: ChecklistStatus) => void;
  onOpenPlan: () => void;
  /** e.g. the tab's own Save. */
  footer?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const groups = checklistGroups(type);

  const name = (task: ChecklistCode) => {
    if (task.section !== "blueprint" || !task.link) return task.name;
    const route = checklistLinkRoute(task.link, youthId);
    return (
      <Button
        type="button"
        variant="link-info"
        size="sm"
        className="h-auto p-0 text-left whitespace-normal"
        onClick={() => (route ? navigate(route) : onOpenPlan())}
      >
        {task.name}
      </Button>
    );
  };

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <Section key={g.id} title={g.title}>
          <Card variant="container">
            <Table>
              <TableHeader>
                <TableRow hoverable={false}>
                  <TableHead variant="slds">Task Name</TableHead>
                  <TableHead variant="slds" className="w-[260px]">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {g.tasks.map((task) => {
                  const entry = value[task.code];
                  const status = entry?.status ?? "Incomplete";
                  return (
                    <TableRow key={task.code} hoverable={false}>
                      <TableCell wrap>{name(task)}</TableCell>
                      <TableCell>
                        {readOnly ? (
                          <span>{status}</span>
                        ) : (
                          <Select
                            value={status}
                            onValueChange={(v) =>
                              onChange(task.code, v as ChecklistStatus)
                            }
                          >
                            <SelectTrigger aria-label={`Status: ${task.name}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {CHECKLIST_STATUS_OPTIONS.map((o) => (
                                <SelectItem key={o} value={o}>
                                  {o}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        {task.performedBy === "automation" &&
                          (entry?.completedBySystem ? (
                            <p className="slds-text-3 mt-1 text-[var(--slds-g-color-text-weak)]">
                              Completed by system · {stamp(entry.at)}
                            </p>
                          ) : entry?.reason ? (
                            <p className="slds-text-3 mt-1 text-destructive">
                              {entry.reason}
                            </p>
                          ) : null)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </Section>
      ))}
      {footer}
    </div>
  );
}

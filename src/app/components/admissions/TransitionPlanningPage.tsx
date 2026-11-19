import {
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { toast } from "sonner@2.0.3";
import {
  AlertCircle,
  Eye,
  FileText,
  Gavel,
  Pencil,
  Plus,
  Trash2,
} from "@/app/lib/lucide-icons";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "../ui/alert";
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
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { DateInput } from "../ui/date-input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { EmptyState } from "../ui/empty-state";
import { FieldError, FieldLabel } from "../ui/field";
import { PaginationInfo } from "../ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { TablePaginationBar } from "../ui/table-toolbar";
import { Textarea } from "../ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip";
import { TransitionSummaryWorkspace } from "./TransitionSummaryWorkspace";
import { CONSTITUENTS, hasRole } from "../../data/mockConstituents";
import {
  currentProgramForYouth,
  transitionApproverForProgram,
} from "../../data/transitionConfig";
import {
  getTransitionRequestLoadIssue,
  transitionRequestsForYouth,
  updatePendingTransitionRequest,
  deletePendingTransitionRequest,
  useTransitionRequestSnapshot,
  type TransitionRequest,
  type TransitionRequestStatus,
} from "../../data/transitionRequestStore";
import { isValidMdy } from "../../data/transitionSummaryStore";
import {
  getTransitioningRoleLoadIssue,
  isTransitioningRoleActive,
  useTransitioningRoleSnapshot,
} from "../../data/transitioningRoleStore";
import { getDemoUserName } from "../../lib/demoIdentity";
import { isoToMdy, localTodayIso } from "../../lib/dateFormat";
import {
  decideTransitionRequestAndNotify,
  expectedTransitionDateForYouth,
  submitTransitionRequestAndAddRole,
  transitionRequestSubmittedMessages,
} from "../../lib/transitionTasks";
import { useAllYouthConnections } from "../../data/youthConnectionStore";
import type { YouthRef } from "../../lib/youthIdentity";

// Treatment > Transition Planning (Transitioning, Step 0). Top to bottom:
// Transition Requests, then the existing Transition Summaries workspace
// unchanged. There is no Add / Remove role here (BA call, 11/18/2026):
// submitting a request also adds the Transitioning role, as does a
// finalized Care Planning Meeting. The requests section is for Youth
// constituents only; any other profile (e.g. a Community Care Member who
// isn't a Youth) shows the Transition Summaries alone, as before. Every
// action is available to every user (no permission check in this
// prototype); Edit, Delete and Approve / Reject apply to Pending requests
// only. Card / table / dialog patterns copy TransitionSummaryWorkspace.

const PAGE_SIZE = 10;
const EMPTY = "—";

const STATUS_VARIANT: Record<
  TransitionRequestStatus,
  "warning" | "success" | "error"
> = {
  Pending: "warning",
  Approved: "success",
  Rejected: "error",
};

function RequestStatusBadge({
  status,
}: {
  status: TransitionRequestStatus;
}) {
  return (
    <Badge variant={STATUS_VARIANT[status]} bordered>
      {status}
    </Badge>
  );
}

/** A disabled control with the reason in a tooltip (Components showcase
 *  TTP-01: the trigger wraps the disabled button in a focusable span). */
function DisabledReason({
  reason,
  children,
}: {
  reason: string | null;
  children: ReactElement;
}) {
  if (!reason) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent tone="dark">{reason}</TooltipContent>
    </Tooltip>
  );
}

/** Icon-only row action with a tooltip (Program Staff History pattern). */
function RowAction({
  tip,
  label,
  icon: Icon,
  onClick,
}: {
  /** Short tooltip text, e.g. "Edit". */
  tip: string;
  /** Full accessible name, e.g. "Edit transition request from …". */
  label: string;
  icon: typeof Eye;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-primary"
          size="icon-xs"
          aria-label={label}
          onClick={onClick}
        >
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** Read-only label / value pair. */
function ReadOnlyField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5 min-w-0">
      <dt className="slds-form-label text-[var(--slds-g-color-text-weak)]">
        {label}
      </dt>
      <dd className="text-[13px] text-[var(--slds-g-color-text-default)] whitespace-pre-wrap break-words">
        {children}
      </dd>
    </div>
  );
}

export function TransitionPlanningPage({
  youth,
  initialSummaryId,
}: {
  /** null when the profile can't be verified (the workspace says so). */
  youth: YouthRef | null;
  /** Deep link to an External summary (passed to the workspace). */
  initialSummaryId?: string;
}) {
  const constituent = youth
    ? CONSTITUENTS.find((c) => String(c.id) === youth.id)
    : undefined;
  const isYouth =
    !!constituent &&
    constituent.type === "Individual" &&
    hasRole(constituent, "Youth");
  // Expected Transition Date (Step 02): latest change across this youth's
  // requests and Transition Planning Meetings; "" when none / cleared.
  const requestSnapshot = useTransitionRequestSnapshot();
  const allConnections = useAllYouthConnections();
  const expectedDate =
    youth && isYouth
      ? expectedTransitionDateForYouth(
          youth.id,
          allConnections[youth.id],
          transitionRequestsForYouth(youth.id, requestSnapshot),
        )
      : "";
  return (
    <div className="space-y-4">
      {youth && isYouth && (
        <PlanningSections youth={youth} expectedDate={expectedDate} />
      )}
      <TransitionSummaryWorkspace
        key={youth?.id ?? "unverified"}
        youth={youth}
        initialSummaryId={initialSummaryId}
        initialTransitionDate={expectedDate || undefined}
      />
    </div>
  );
}

type RequestForm = {
  mode: "create" | "edit";
  /** Edit only. */
  request?: TransitionRequest;
  date: string;
  rationale: string;
  dateError?: string;
  submitError?: string;
};

function PlanningSections({
  youth,
  expectedDate,
}: {
  youth: YouthRef;
  /** The youth's Expected Transition Date ("" = none / cleared). */
  expectedDate: string;
}) {
  // ── Role ── (submitting a request adds it; the create dialog says so)
  const roleSnapshot = useTransitioningRoleSnapshot();
  const roleActive = isTransitioningRoleActive(youth.id, roleSnapshot);

  // ── Requests ──
  const requestSnapshot = useTransitionRequestSnapshot();
  const requestLoadIssue = getTransitionRequestLoadIssue();
  // Unreadable saved requests or role data block Create (reason shown).
  const createBlocked = requestLoadIssue ?? getTransitioningRoleLoadIssue();
  const requests = requestLoadIssue
    ? []
    : transitionRequestsForYouth(youth.id, requestSnapshot);
  // The approver configured for the youth's current program; null when
  // there is none — a request can still be created (no one is notified).
  const program = currentProgramForYouth(youth.id);
  const approver = program
    ? transitionApproverForProgram(program.id)
    : null;

  const [page, setPage] = useState(1);
  const totalPages = Math.max(
    1,
    Math.ceil(requests.length / PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const pageRows = requests.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );
  const showStart = requests.length
    ? (safePage - 1) * PAGE_SIZE + 1
    : 0;
  const showEnd = (safePage - 1) * PAGE_SIZE + pageRows.length;

  // ── Create / Edit ──
  const [form, setForm] = useState<RequestForm | null>(null);
  const openCreate = () =>
    setForm({ mode: "create", date: "", rationale: "" });
  const openEdit = (r: TransitionRequest) =>
    setForm({
      mode: "edit",
      request: r,
      date: r.expectedTransitionDate,
      rationale: r.rationale,
    });

  const saveForm = () => {
    if (!form) return;
    const date = form.date.trim();
    if (date && !isValidMdy(date)) {
      setForm({
        ...form,
        dateError: "Enter a valid date (MM/DD/YYYY).",
      });
      return;
    }
    if (form.mode === "create") {
      const r = submitTransitionRequestAndAddRole({
        youth,
        expectedTransitionDate: date,
        rationale: form.rationale,
        requester: getDemoUserName(),
      });
      if (!r.ok) {
        setForm({ ...form, submitError: r.message });
        return;
      }
      setForm(null);
      setPage(1);
      for (const m of transitionRequestSubmittedMessages(r))
        toast[m.kind](m.title, { description: m.description });
      return;
    }
    if (!form.request) return;
    const r = updatePendingTransitionRequest(form.request.id, {
      expectedTransitionDate: date,
      rationale: form.rationale,
    });
    if (!r.ok) {
      setForm({ ...form, submitError: r.message });
      return;
    }
    setForm(null);
    toast.success("Transition request updated.");
  };

  // ── View / Delete / Decide ──
  const [viewing, setViewing] = useState<TransitionRequest | null>(
    null,
  );
  const [deleting, setDeleting] = useState<TransitionRequest | null>(
    null,
  );
  const confirmDelete = () => {
    if (!deleting) return;
    const r = deletePendingTransitionRequest(deleting.id);
    setDeleting(null);
    if (!r.ok) {
      toast.error("Transition request not deleted", {
        description: r.message,
      });
      return;
    }
    toast.success("Transition request deleted.");
  };

  const [deciding, setDeciding] = useState<{
    request: TransitionRequest;
    comment: string;
    error?: string;
  } | null>(null);
  const decide = (status: "Approved" | "Rejected") => {
    if (!deciding) return;
    const r = decideTransitionRequestAndNotify({
      requestId: deciding.request.id,
      youth,
      status,
      comment: deciding.comment,
      // Prototype: recorded as the request's configured approver (the
      // current user when none is configured).
      by: deciding.request.approver || getDemoUserName(),
      // Step 02: the youth's current Expected Transition Date (requests and
      // Transition Planning Meetings) goes into the Advocate message.
      expectedTransitionDate: expectedDate,
    });
    if (!r.ok) {
      setDeciding({ ...deciding, error: r.message });
      return;
    }
    setDeciding(null);
    if (status === "Approved")
      toast.success("Transition request approved", {
        description: r.advocate
          ? `${r.advocate.name} (${r.advocate.source}) was notified to schedule the Transition Planning Meeting.`
          : "No Advocate, Therapist or Program Manager was found to notify.",
      });
    else
      toast.success("Transition request rejected", {
        description:
          "The Transitioning role and Expected Transition Date are unchanged.",
      });
  };

  const requestLabel = (r: TransitionRequest) =>
    `transition request from ${r.requestDate}`;

  return (
    <>
      {/* Transition Requests */}
      <Card variant="section">
        <CardHeader>
          <CardTitle className="slds-section-title text-[var(--slds-g-color-text-default)]">
            Transition Requests
          </CardTitle>
          <CardDescription className="slds-text-4">
            Every transition request and decision for {youth.name},
            newest first.
          </CardDescription>
          <CardAction>
            <DisabledReason reason={createBlocked}>
              <Button
                type="button"
                onClick={openCreate}
                disabled={!!createBlocked}
              >
                <Plus />
                Create Transition Request
              </Button>
            </DisabledReason>
          </CardAction>
        </CardHeader>
        <CardContent className="pt-4">
          {requestLoadIssue ? (
            <Alert variant="error">
              <AlertCircle />
              <AlertTitle>
                Saved transition requests can't be read
              </AlertTitle>
              <AlertDescription>
                To protect the saved requests, they aren't shown and new
                requests can't be submitted right now. Contact support if
                this continues.
              </AlertDescription>
            </Alert>
          ) : requests.length === 0 ? (
            <EmptyState
              icon={FileText}
              tone="brand"
              title="No transition requests yet"
              description="Use Create Transition Request to send a transition request to the program's approver."
            />
          ) : (
            <Card variant="container">
              <Table>
                <TableHeader>
                  <TableRow hoverable={false}>
                    {[
                      "Requester",
                      "Request Date",
                      "Expected Transition Date",
                      "Rationale",
                      "Status",
                      "Approver",
                      "Decision Comment",
                      "Actions",
                    ].map((c) => (
                      <TableHead key={c} variant="slds">
                        {c}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((r) => {
                    const pending = r.status === "Pending";
                    return (
                      <TableRow key={r.id}>
                        <TableCell>{r.requester}</TableCell>
                        <TableCell>{r.requestDate}</TableCell>
                        <TableCell>
                          {r.expectedTransitionDate || EMPTY}
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-[16rem] truncate"
                            title={r.rationale || undefined}
                          >
                            {r.rationale || EMPTY}
                          </span>
                        </TableCell>
                        <TableCell>
                          <RequestStatusBadge status={r.status} />
                        </TableCell>
                        <TableCell>{r.approver || EMPTY}</TableCell>
                        <TableCell>
                          <span
                            className="block max-w-[14rem] truncate"
                            title={r.decisionComment || undefined}
                          >
                            {r.decisionComment || EMPTY}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <RowAction
                              tip="View"
                              label={`View ${requestLabel(r)}`}
                              icon={Eye}
                              onClick={() => setViewing(r)}
                            />
                            {pending && (
                              <>
                                <RowAction
                                  tip="Edit"
                                  label={`Edit ${requestLabel(r)}`}
                                  icon={Pencil}
                                  onClick={() => openEdit(r)}
                                />
                                <RowAction
                                  tip="Delete"
                                  label={`Delete ${requestLabel(r)}`}
                                  icon={Trash2}
                                  onClick={() => setDeleting(r)}
                                />
                                <RowAction
                                  tip="Approve / Reject"
                                  label={`Approve or Reject ${requestLabel(r)}`}
                                  icon={Gavel}
                                  onClick={() =>
                                    setDeciding({
                                      request: r,
                                      comment: "",
                                    })
                                  }
                                />
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <CardContent size="sm">
                {totalPages > 1 ? (
                  <TablePaginationBar
                    className="w-full"
                    start={showStart}
                    end={showEnd}
                    total={requests.length}
                    countLabel="Transition Requests"
                    currentPage={safePage}
                    totalPages={totalPages}
                    onPrevious={() => setPage(safePage - 1)}
                    onNext={() => setPage(safePage + 1)}
                  />
                ) : (
                  <PaginationInfo
                    start={showStart}
                    end={showEnd}
                    total={requests.length}
                    label="Transition Requests"
                  />
                )}
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit request */}
      <Dialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {form?.mode === "edit"
                ? "Edit Transition Request"
                : "Create Transition Request"}
            </DialogTitle>
            <DialogDescription>
              {form?.mode === "edit"
                ? "Only a Pending request can be edited."
                : (approver
                    ? `The request for ${youth.name} is saved as Pending and sent to the program's approver.`
                    : `The request for ${youth.name} is saved as Pending.`) +
                  (roleActive
                    ? ""
                    : " Submitting also adds the Transitioning role.")}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <DialogBody className="space-y-4">
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <ReadOnlyField label="Requester">
                  {form.request?.requester ?? getDemoUserName()}
                </ReadOnlyField>
                <ReadOnlyField label="Request Date">
                  {form.request?.requestDate ??
                    isoToMdy(localTodayIso())}
                </ReadOnlyField>
                <ReadOnlyField label="Approver">
                  {(form.request ? form.request.approver : approver?.name) ||
                    EMPTY}
                </ReadOnlyField>
              </dl>
              {form.mode === "create" && !approver && (
                <Alert variant="warning">
                  <AlertCircle />
                  <AlertTitle>No approver configured</AlertTitle>
                  <AlertDescription>
                    No approver is configured for this youth's current
                    program. The request is saved as Pending, but no one is
                    notified.
                  </AlertDescription>
                </Alert>
              )}
              <div>
                <FieldLabel
                  htmlFor="tr-expected-date"
                  error={!!form.dateError}
                >
                  Expected Transition Date
                </FieldLabel>
                <DateInput
                  id="tr-expected-date"
                  value={form.date}
                  onChange={(v) =>
                    setForm({ ...form, date: v, dateError: undefined })
                  }
                  aria-invalid={form.dateError ? true : undefined}
                  aria-describedby={
                    form.dateError ? "tr-expected-date-error" : undefined
                  }
                />
                <FieldError id="tr-expected-date-error" role="alert">
                  {form.dateError}
                </FieldError>
              </div>
              <div>
                <FieldLabel htmlFor="tr-rationale">
                  Transition Rationale / Request Description
                </FieldLabel>
                <Textarea
                  id="tr-rationale"
                  rows={4}
                  value={form.rationale}
                  onChange={(e) =>
                    setForm({ ...form, rationale: e.target.value })
                  }
                />
              </div>
              {form.submitError && (
                <Alert variant="error" role="alert">
                  <AlertCircle />
                  <AlertTitle>Transition request not saved</AlertTitle>
                  <AlertDescription>{form.submitError}</AlertDescription>
                </Alert>
              )}
            </DialogBody>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setForm(null)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={saveForm}>
              {form?.mode === "edit" ? "Save" : "Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View request (read-only) */}
      <Dialog
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Transition Request</DialogTitle>
            <DialogDescription>
              {viewing
                ? `Submitted for ${youth.name} on ${viewing.requestDate}.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <DialogBody>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ReadOnlyField label="Requester">
                  {viewing.requester}
                </ReadOnlyField>
                <ReadOnlyField label="Request Date">
                  {viewing.requestDate}
                </ReadOnlyField>
                <ReadOnlyField label="Expected Transition Date">
                  {viewing.expectedTransitionDate || EMPTY}
                </ReadOnlyField>
                <ReadOnlyField label="Status">
                  <RequestStatusBadge status={viewing.status} />
                </ReadOnlyField>
                <ReadOnlyField label="Approver">
                  {viewing.approver || EMPTY}
                </ReadOnlyField>
                <ReadOnlyField label="Decision Date">
                  {viewing.decisionDate || EMPTY}
                </ReadOnlyField>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Transition Rationale / Request Description">
                    {viewing.rationale || EMPTY}
                  </ReadOnlyField>
                </div>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Decision Comment">
                    {viewing.decisionComment || EMPTY}
                  </ReadOnlyField>
                </div>
              </dl>
            </DialogBody>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setViewing(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete a Pending request — confirmation */}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete transition request?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `The Pending request from ${deleting.requestDate} will be deleted. Other requests, decisions and the Transitioning role are not affected.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Approve / Reject */}
      <Dialog
        open={deciding !== null}
        onOpenChange={(open) => !open && setDeciding(null)}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Approve or Reject Transition Request</DialogTitle>
            <DialogDescription>
              {deciding
                ? `Request for ${youth.name} from ${deciding.request.requestDate}. A decision doesn't change the Transitioning role or the Expected Transition Date.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {deciding && (
            <DialogBody className="space-y-4">
              <dl className="grid grid-cols-1 gap-4">
                <ReadOnlyField label="Expected Transition Date">
                  {deciding.request.expectedTransitionDate || EMPTY}
                </ReadOnlyField>
                <ReadOnlyField label="Transition Rationale / Request Description">
                  {deciding.request.rationale || EMPTY}
                </ReadOnlyField>
              </dl>
              <div>
                <FieldLabel htmlFor="tr-decision-comment">
                  Decision Comment
                </FieldLabel>
                <Textarea
                  id="tr-decision-comment"
                  rows={3}
                  value={deciding.comment}
                  onChange={(e) =>
                    setDeciding({
                      ...deciding,
                      comment: e.target.value,
                    })
                  }
                />
              </div>
              {deciding.error && (
                <Alert variant="error" role="alert">
                  <AlertCircle />
                  <AlertTitle>Decision not saved</AlertTitle>
                  <AlertDescription>{deciding.error}</AlertDescription>
                </Alert>
              )}
            </DialogBody>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeciding(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => decide("Rejected")}
            >
              Reject
            </Button>
            <Button type="button" onClick={() => decide("Approved")}>
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

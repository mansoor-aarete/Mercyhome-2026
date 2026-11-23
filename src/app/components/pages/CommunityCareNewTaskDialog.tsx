// New Task dialog for Community Care tasks ("Community care 001"), moved
// as-is from CommunityCareMyTasks: same fields, validation, toast and
// styling. Saves into the shared task store, so the task shows in My Tasks
// immediately. Optional prefill (Subject, Related To) for follow-up tasks,
// e.g. from Compliance & Auditing.

import { useState } from "react";
import { toast } from "sonner@2.0.3";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { DateInput } from "../ui/date-input";
import { SearchableSelect } from "../ui/searchable-select";
import { FieldError, FieldLabel } from "../ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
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
  PL_STAFF,
  PL_TODAY,
  PL_USER,
  setCommunityCareTasks,
} from "../../data/communityCareTaskStore";
import { MEMBER_ROWS } from "./CommunityCareMemberPage";

// Community Care: Related To = My Members, shown as "Name (Role)".
const PL_CONSTITUENTS = MEMBER_ROWS.map(
  (r) => `${r.name} (${r.relationship})`,
);

/** What New Task submits (US 20359: onSubmit). */
export interface NewTaskValues {
  subject: string;
  dueDate: string;
  assignedTo: string;
  description: string;
}

export function CommunityCareNewTaskDialog({
  open,
  onOpenChange,
  initialSubject = "",
  initialRelatedTo = "",
  initialAssignedTo,
  hideRelatedTo = false,
  onCreated,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional prefill, e.g. "Finalize 2 Connection(s)". */
  initialSubject?: string;
  /** Optional prefill, e.g. "CN-1, CN-3"; added as an option if it isn't
   *  one of the My Members values, so it displays. */
  initialRelatedTo?: string;
  /** Optional, additive: Assigned To prefill ("" = blank). Omitted = the
   *  current user, as before. */
  initialAssignedTo?: string;
  /** Optional, additive: hide the Related To field (Compliance & Auditing
   *  row actions). */
  hideRelatedTo?: boolean;
  /** Called after the task is saved. */
  onCreated?: () => void;
  /** Optional, additive (US 20359, agency Compliance): saves the task
   *  somewhere else instead of the Community Care task store. Return false
   *  to keep the dialog open (e.g. the save was refused). Omitted = the
   *  Community Care store, as before. */
  onSubmit?: (values: NewTaskValues) => boolean | void;
}) {
  const [ntSubject, setNtSubject] = useState("");
  const [ntDue, setNtDue] = useState("");
  const [ntRelated, setNtRelated] = useState("");
  const [ntAssigned, setNtAssigned] = useState(PL_USER);
  const [ntRelatedType, setNtRelatedType] = useState("Account");
  const NT_RELATED_TYPES = [
    "Account",
    "Account Account Relationship",
    "Accreditation",
    "Action Plan Template Assignment",
    "Activity History",
    "Admission",
    "Applicant",
    "Applicant-Applicant Relation",
    "Application Decision",
    "Application Form",
    "Application Form Evaluation",
  ];
  const [ntSubmitted, setNtSubmitted] = useState(false);
  // Optional Description (Community care 001).
  const [ntDescription, setNtDescription] = useState("");
  // Each open starts a fresh form (was openNewTask), with any prefill.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setNtSubject(initialSubject);
      setNtDue("");
      setNtRelated(initialRelatedTo);
      setNtDescription("");
      setNtAssigned(initialAssignedTo ?? PL_USER);
      setNtRelatedType("Account");
      setNtSubmitted(false);
    }
  }
  const relatedOptions =
    initialRelatedTo && !PL_CONSTITUENTS.includes(initialRelatedTo)
      ? [initialRelatedTo, ...PL_CONSTITUENTS]
      : PL_CONSTITUENTS;
  function saveNewTask() {
    setNtSubmitted(true);
    if (!ntSubject.trim() || !ntAssigned) return;
    if (ntDue && !/^\d{2}\/\d{2}\/\d{4}$/.test(ntDue)) return;
    if (onSubmit) {
      const saved = onSubmit({
        subject: ntSubject.trim(),
        dueDate: ntDue,
        assignedTo: ntAssigned,
        description: ntDescription.trim(),
      });
      if (saved === false) return;
      onOpenChange(false);
      toast.success("Task created.");
      onCreated?.();
      return;
    }
    setCommunityCareTasks((ts) => [
      {
        id: Date.now(),
        subject: ntSubject.trim(),
        dueDate: ntDue,
        assignedTo: ntAssigned,
        relatedTo: ntRelated,
        description: ntDescription.trim(),
        createDate: PL_TODAY,
        modifiedDate: PL_TODAY,
        status: "Open",
        createdBy: PL_USER,
        history: [],
      },
      ...ts,
    ]);
    onOpenChange(false);
    toast.success("Task created.");
    onCreated?.();
  }

  // New Task — Mercy Home DS (Dialog, FieldLabel, Input, DateInput,
  // Select, SearchableSelect, Button).
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>New Task</DialogTitle>
          <DialogDescription className="sr-only">Create a new task.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel required htmlFor="nt-subject" error={ntSubmitted && !ntSubject.trim()}>
              Subject
            </FieldLabel>
            <Input
              id="nt-subject"
              surface="base"
              placeholder="Enter task subject..."
              value={ntSubject}
              onChange={(e) => setNtSubject(e.target.value)}
              aria-invalid={(ntSubmitted && !ntSubject.trim()) || undefined}
            />
            {ntSubmitted && !ntSubject.trim() && <FieldError>Enter a subject.</FieldError>}
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nt-due">Due Date</FieldLabel>
            <DateInput id="nt-due" value={ntDue} onChange={setNtDue} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel required htmlFor="nt-assigned" error={ntSubmitted && !ntAssigned}>
              Assigned To
            </FieldLabel>
            <Select value={ntAssigned || undefined} onValueChange={setNtAssigned}>
              <SelectTrigger id="nt-assigned" surface="base" aria-invalid={(ntSubmitted && !ntAssigned) || undefined}>
                <SelectValue placeholder="Please Select" />
              </SelectTrigger>
              <SelectContent className="max-h-[260px]">
                {PL_STAFF.map((n) => (
                  <SelectItem key={n} value={n}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {ntSubmitted && !ntAssigned && <FieldError>Select who the task is assigned to.</FieldError>}
          </div>
          {!hideRelatedTo && (
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nt-related">Related To</FieldLabel>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
              <Select value={ntRelatedType} onValueChange={(v) => { setNtRelatedType(v); setNtRelated(""); }}>
                <SelectTrigger aria-label="Related to type" surface="base">
                  <SelectValue placeholder="Please Select" />
                </SelectTrigger>
                <SelectContent className="max-h-[260px]">
                  {NT_RELATED_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <SearchableSelect
                id="nt-related"
                value={ntRelated}
                onValueChange={setNtRelated}
                options={relatedOptions.map((c) => ({ value: c, label: c }))}
                placeholder="Search..."
                searchPlaceholder="Search..."
                emptyMessage="No records found."
              />
            </div>
          </div>
          )}
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nt-description">Description</FieldLabel>
            <Textarea
              id="nt-description"
              size="md"
              surface="base"
              rows={4}
              placeholder="Enter task details..."
              value={ntDescription}
              onChange={(e) => setNtDescription(e.target.value)}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={saveNewTask}>Create Task</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Friends First Mentee Referral form (US 20002) in a modal (US 20236). The
// form was moved here from the Mentee Referral page, which now lists the
// Pending and Closed referrals. Footer: Close Referral · Save as Pending ·
// Submit Referral (a Closed referral is read-only with Reopen Referral).
// Submit validates, submits and creates the mentee (promoteFFReferral) in
// one action, then opens Mentee Search.

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  AlertCircle,
  ClipboardList,
  Plus,
  Trash2,
} from "@/app/lib/lucide-icons";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "../ui/alert";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { DateInput } from "../ui/date-input";
import { TimeInput } from "../ui/time-input";
import { EmptyState } from "../ui/empty-state";
import { FieldError, FieldLabel } from "../ui/field";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "../ui/toggle-group";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../ui/tabs";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { toast } from "sonner";
import { GroupSection } from "./IntakeQuestionnaire";
import {
  closeFFReferral,
  getSavedFFReferral,
  isFFStoreUnreadable,
  promoteFFReferral,
  reopenFFReferral,
  saveFFReferralDraft,
  submitFFReferral,
  useFFReferralWork,
  type FFReferralFailure,
} from "../../data/ffMenteeStore";
import {
  GLOBAL_FIELDS,
  SUPPORT_LEVELS,
  calcAge,
  isRefRequired,
  refCellId,
  refFieldId,
  refGridAddId,
  referralValues,
  showsStaffRecommendation,
  validateReferral,
  visibleRefGroups,
  visibleRefItems,
  type RefCtx,
  type RefError,
  type RefField,
  type RefGrid,
  type RefGroup,
  type RefTab,
} from "../../data/ffReferralDefinitions";
import {
  FF_REFERRAL_PERSONAS,
  canEditStaffObservations,
} from "../../data/ffReferralPermissions";
import { newRowId } from "../../data/ffMenteeIntake";
import {
  SUB_PROGRAMMES,
  type FFGridRow,
  type FFReferralRecord,
  type FFSubProgramme,
} from "../../data/mockFriendsFirstData";

const HELP = "slds-text-3 text-[var(--slds-g-color-text-weak)]";

/** The form always runs as Friends First staff (Staff Observations shown).
 *  The prototype persona code stays in ffReferralPermissions. */
const ACTOR = FF_REFERRAL_PERSONAS["ff-staff"];

interface Draft {
  id: string | null;
  program: FFSubProgramme | "";
  values: Record<string, string>;
  grids: Record<string, FFGridRow[]>;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  program: "",
  values: {},
  grids: {},
};

const draftOf = (r: FFReferralRecord): Draft => ({
  id: r.id,
  program: r.recommendedProgram,
  values: referralValues(r),
  grids: r.grids ?? {},
});

const FAILURE_TEXT: Record<FFReferralFailure, string> = {
  storage:
    "Browser storage could not be written. Your entries are still on this page — try again.",
  unreadable:
    "Saved Friends First data could not be read, so saving is disabled to avoid overwriting it. Contact support.",
  invalid: "Complete the highlighted fields.",
  locked: "This referral can't be changed in its current status.",
  "not-found": "This referral could not be found.",
  identity:
    "Mentee Name and Recommended Program Type are required before a mentee can be created.",
};

/** Long question prompts span both columns. */
const isQuestion = (label: string) =>
  label.length > 40 || label.trim().endsWith("?");

export interface MenteeReferralDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saved referral to open; null for a new, empty referral. */
  referralId: string | null;
}

/**
 * Mount with a fresh `key` per opening: the form state is read from the
 * referral once, when the dialog mounts.
 */
export function MenteeReferralDialog({
  open,
  onOpenChange,
  referralId,
}: MenteeReferralDialogProps) {
  const navigate = useNavigate();
  const canStaff = canEditStaffObservations(ACTOR);
  // Subscribes to saved referrals so the status (e.g. after Reopen) is live.
  useFFReferralWork();

  const saved = referralId
    ? getSavedFFReferral(referralId)
    : undefined;

  const [draft, setDraft] = useState<Draft>(() =>
    saved ? draftOf(saved) : EMPTY_DRAFT,
  );
  /** JSON of the last saved/loaded draft — drives the unsaved guard. */
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(saved ? draftOf(saved) : EMPTY_DRAFT),
  );
  const [tab, setTab] = useState<RefTab>("general");
  const [errors, setErrors] = useState<RefError[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | (() => void)>(
    null,
  );
  /** Set once the user confirms discarding, so reload is not re-prompted. */
  const discarding = useRef(false);
  /** Element that opened the discard dialog; focus returns to it. */
  const opener = useRef<HTMLElement | null>(null);

  const record = draft.id
    ? getSavedFFReferral(draft.id)
    : undefined;
  const status = record?.status ?? "draft";
  const locked = status !== "draft";
  const dirty = !locked && JSON.stringify(draft) !== baseline;

  const errorMap = useMemo(
    () =>
      Object.fromEntries(errors.map((e) => [e.id, e.message])),
    [errors],
  );
  const ctx: RefCtx = {
    program: draft.program,
    values: draft.values,
    canStaff,
  };

  // Unsaved-changes guard on browser close/reload.
  useEffect(() => {
    if (!open || !dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (discarding.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () =>
      window.removeEventListener("beforeunload", handler);
  }, [open, dirty]);

  // Focus the first error after its tab panel has mounted.
  useEffect(() => {
    if (!focusId) return;
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(focusId);
      if (el) {
        el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: true });
      }
      setFocusId(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [focusId, tab]);

  const guard = (action: () => void) => {
    if (!dirty) return action();
    opener.current =
      document.activeElement as HTMLElement | null;
    setConfirm(() => action);
  };

  /** X / Esc / outside click: confirm first when there are unsaved changes. */
  const requestClose = () => guard(() => onOpenChange(false));

  const setValue = (key: string, v: string) => {
    setDraft((d) => ({
      ...d,
      values: { ...d.values, [key]: v },
    }));
    if (errorMap[refFieldId(key)])
      setErrors((es) =>
        es.filter((e) => e.id !== refFieldId(key)),
      );
  };
  const setRows = (key: string, rows: FFGridRow[]) =>
    setDraft((d) => ({
      ...d,
      grids: { ...d.grids, [key]: rows },
    }));

  const afterSave = (r: FFReferralRecord) => {
    const next = draftOf(r);
    setDraft(next);
    setBaseline(JSON.stringify(next));
  };

  const handleSaveDraft = () => {
    if (busy || locked) return;
    setBusy(true);
    const res = saveFFReferralDraft(draft, ACTOR);
    setBusy(false);
    if (!res.ok) {
      toast.error("Referral not saved", {
        description: FAILURE_TEXT[res.reason],
      });
      return;
    }
    afterSave(res.referral);
    toast.success("Saved as Pending", {
      description: `Referral ${res.referral.id}`,
    });
  };

  const handleCloseReferral = () => {
    if (busy || locked) return;
    setBusy(true);
    const res = closeFFReferral(draft, ACTOR);
    setBusy(false);
    if (!res.ok) {
      toast.error("Referral not closed", {
        description: FAILURE_TEXT[res.reason],
      });
      return;
    }
    afterSave(res.referral);
    onOpenChange(false);
    toast.success("Referral closed", {
      description: `Referral ${res.referral.id}`,
    });
  };

  const handleReopen = () => {
    if (busy || !record || status !== "closed") return;
    setBusy(true);
    const res = reopenFFReferral(record.id);
    setBusy(false);
    if (!res.ok) {
      toast.error("Referral not reopened", {
        description: FAILURE_TEXT[res.reason],
      });
      return;
    }
    afterSave(res.referral);
    toast.success("Referral reopened", {
      description: `Referral ${res.referral.id}`,
    });
  };

  const showErrors = (es: RefError[]) => {
    setErrors(es);
    const first = es[0];
    if (first.tab) setTab(first.tab);
    // The summary is announced (role=alert); focus moves to the field.
    setFocusId(first.id);
  };

  const handleSubmit = () => {
    if (busy || locked) return;
    const es = validateReferral(draft, canStaff);
    if (es.length) return showErrors(es);
    setBusy(true);
    const res = submitFFReferral(draft, ACTOR);
    if (!res.ok) {
      setBusy(false);
      if (res.errors?.length) return showErrors(res.errors);
      toast.error("Referral not submitted", {
        description: FAILURE_TEXT[res.reason],
      });
      return;
    }
    setErrors([]);
    afterSave(res.referral);
    // Creates the mentee from the submitted referral (existing logic).
    const promoted = promoteFFReferral(res.referral.id);
    setBusy(false);
    if (!promoted.ok) {
      toast.error("Referral submitted, but the mentee was not created", {
        description: FAILURE_TEXT[promoted.reason],
      });
      return;
    }
    discarding.current = true;
    onOpenChange(false);
    toast.success("Referral submitted");
    navigate("/friends-first-mentee-search");
  };

  // ── Field rendering ──

  const describe = (...ids: (string | false | undefined)[]) =>
    ids.filter(Boolean).join(" ") || undefined;

  const renderField = (field: RefField, context: string) => {
    const id = refFieldId(field.key);
    const v = draft.values[field.key] ?? "";
    const required = isRefRequired(field, ctx);
    const err = errorMap[id];
    const invalid = !!err || undefined;
    const errId = err ? `${id}-error` : undefined;
    const helpId = field.help ? `${id}-help` : undefined;
    const describedBy = describe(errId, helpId);
    const wide =
      field.type === "long" ||
      field.type === "level" ||
      isQuestion(field.label);

    if (field.type === "age") {
      const age = calcAge(draft.values.candidateDob ?? "");
      return (
        <div key={field.key}>
          <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
          <Input
            id={id}
            size="md"
            readOnly
            value={age === null ? "" : `${age}`}
            placeholder="Calculated from birthdate"
          />
        </div>
      );
    }

    if (field.type === "level") {
      const labelId = `${id}-label`;
      return (
        <div key={field.key} className="sm:col-span-2">
          <FieldLabel
            id={labelId}
            required={required}
            error={!!err}
          >
            {field.label}
            <span className="sr-only"> — {context}</span>
          </FieldLabel>
          <ToggleGroup
            type="single"
            variant="brand"
            disabled={locked}
            value={v}
            onValueChange={(val) => setValue(field.key, val)}
            aria-labelledby={labelId}
            aria-describedby={describedBy}
          >
            {SUPPORT_LEVELS.map((level, i) => (
              <ToggleGroupItem
                key={level}
                value={level}
                // Error focus target: the selected item, else the first.
                id={
                  (v ? v === level : i === 0) ? id : undefined
                }
                aria-invalid={invalid}
              >
                {level}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldError id={`${id}-error`}>{err}</FieldError>
        </div>
      );
    }

    let control: React.ReactNode;
    switch (field.type) {
      case "long":
        control = (
          <Textarea
            id={id}
            size="md"
            rows={3}
            disabled={locked}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            value={v}
            onChange={(e) =>
              setValue(field.key, e.target.value)
            }
          />
        );
        break;
      case "date":
        control = (
          <DateInput
            id={id}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            disabled={locked}
            value={v}
            onChange={(val) => setValue(field.key, val)}
          />
        );
        break;
      case "time":
        control = (
          <TimeInput
            id={id}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            disabled={locked}
            value={v}
            onChange={(val) => setValue(field.key, val)}
          />
        );
        break;
      default:
        control = (
          <Input
            id={id}
            size="md"
            disabled={locked}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            type={
              field.type === "email"
                ? "email"
                : field.type === "phone" ||
                    field.type === "extension"
                  ? "tel"
                  : "text"
            }
            inputMode={
              field.type === "extension"
                ? "numeric"
                : field.type === "phone"
                  ? "tel"
                  : undefined
            }
            autoComplete="off"
            value={v}
            onChange={(e) =>
              setValue(field.key, e.target.value)
            }
          />
        );
    }
    return (
      <div
        key={field.key}
        className={wide ? "sm:col-span-2" : undefined}
      >
        <FieldLabel
          htmlFor={id}
          required={required}
          error={!!err}
        >
          {field.label}
          <span className="sr-only"> — {context}</span>
        </FieldLabel>
        {control}
        {field.help && (
          <p id={helpId} className={`${HELP} mt-1`}>
            {field.help}
          </p>
        )}
        <FieldError id={`${id}-error`}>{err}</FieldError>
      </div>
    );
  };

  const renderGrid = (grid: RefGrid) => {
    const rows = draft.grids[grid.key] ?? [];
    const update = (
      rowId: string,
      col: string,
      val: string,
    ) =>
      setRows(
        grid.key,
        rows.map((r) =>
          r.id === rowId ? { ...r, [col]: val } : r,
        ),
      );
    return (
      <fieldset
        key={grid.key}
        className="sm:col-span-2 space-y-3"
      >
        <legend>
          <FieldLabel>{grid.label}</FieldLabel>
        </legend>
        {rows.length === 0 && (
          <p className={HELP}>No authorizations added.</p>
        )}
        {rows.map((row, i) => (
          <Card key={row.id} variant="section">
            <CardContent
              size="sm"
              className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_2fr_auto] gap-3 items-end"
            >
              {grid.columns.map((c) => {
                const cid = refCellId(grid.key, row.id, c.key);
                return (
                  <div key={c.key}>
                    <FieldLabel htmlFor={cid}>
                      {c.label}
                      <span className="sr-only">
                        , authorization {i + 1}
                      </span>
                    </FieldLabel>
                    {c.type === "date" ? (
                      <DateInput
                        id={cid}
                        disabled={locked}
                        value={row[c.key] ?? ""}
                        onChange={(val) =>
                          update(row.id, c.key, val)
                        }
                      />
                    ) : (
                      <Input
                        id={cid}
                        size="md"
                        disabled={locked}
                        value={row[c.key] ?? ""}
                        onChange={(e) =>
                          update(row.id, c.key, e.target.value)
                        }
                      />
                    )}
                  </div>
                );
              })}
              {!locked && (
                <Button
                  type="button"
                  variant="ghost-destructive"
                  size="icon"
                  aria-label={`Remove authorization ${i + 1}`}
                  onClick={() =>
                    setRows(
                      grid.key,
                      rows.filter((r) => r.id !== row.id),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
        {!locked && (
          <Button
            id={refGridAddId(grid.key)}
            type="button"
            variant="outline"
            onClick={() =>
              setRows(grid.key, [
                ...rows,
                {
                  id: newRowId(),
                  dateSent: "",
                  dateReceived: "",
                  consentWith: "",
                },
              ])
            }
          >
            <Plus />
            {grid.addLabel}
          </Button>
        )}
      </fieldset>
    );
  };

  const renderGroup = (g: RefGroup, first: boolean) => (
    <GroupSection key={g.id} title={g.title} first={first}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {visibleRefItems(g, ctx).map((item) =>
          item.kind === "grid"
            ? renderGrid(item)
            : renderField(item, g.title),
        )}
        {g.staffOnly &&
          draft.program === "Community-Based" && (
            <div>
              <FieldLabel htmlFor="rf-so-program">
                Recommended Program Type
              </FieldLabel>
              <Input
                id="rf-so-program"
                size="md"
                readOnly
                value={draft.program}
              />
            </div>
          )}
      </div>
    </GroupSection>
  );

  const programId = refFieldId(GLOBAL_FIELDS.program);
  const programErr = errorMap[programId];
  const history = record?.detailsHistory ?? [];
  const tabErrors = (t: RefTab) =>
    errors.filter((e) => e.tab === t).length;
  const tabLabel = (t: RefTab, name: string) =>
    tabErrors(t) ? `${name} (${tabErrors(t)})` : name;
  const noProgram = (what: string) => (
    <div className="p-6">
      <EmptyState
        icon={ClipboardList}
        title="Select a program"
        description={`Choose a Recommended Program Type above to see ${what}.`}
      />
    </div>
  );

  const statusBadge =
    status === "closed"
      ? { variant: "neutral" as const, label: "Closed" }
      : status === "submitted" || status === "promoted"
        ? { variant: "info" as const, label: "Submitted" }
        : {
            variant: "warning" as const,
            label: dirty ? "Pending — unsaved changes" : "Pending",
          };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o) requestClose();
        }}
      >
        <DialogContent size="xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <DialogTitle>
                {draft.id
                  ? `Mentee Referral ${draft.id}`
                  : "New Mentee Referral"}
              </DialogTitle>
              <Badge variant={statusBadge.variant}>
                {statusBadge.label}
              </Badge>
            </div>
            <DialogDescription>
              Choose a program, then complete the General and
              Referral Questions tabs.
              {record?.submittedDate
                ? ` Submitted ${record.submittedDate}.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="p-0">
            {(isFFStoreUnreadable() || errors.length > 0) && (
              <div className="space-y-4 px-6 pt-5">
                {isFFStoreUnreadable() && (
                  <Alert variant="error">
                    <AlertCircle />
                    <AlertTitle>Saving is unavailable</AlertTitle>
                    <AlertDescription>
                      {FAILURE_TEXT.unreadable}
                    </AlertDescription>
                  </Alert>
                )}

                {errors.length > 0 && (
                  <Alert variant="error">
                    <AlertCircle />
                    <AlertTitle>
                      {errors.length === 1
                        ? "1 field needs attention"
                        : `${errors.length} fields need attention`}{" "}
                      before this referral can be submitted.
                    </AlertTitle>
                    <AlertDescription>
                      <ul className="list-disc pl-5">
                        {errors.slice(0, 8).map((e) => (
                          <li key={e.id}>
                            <Button
                              type="button"
                              variant="link"
                              size="xs"
                              onClick={() => {
                                if (e.tab) setTab(e.tab);
                                setFocusId(e.id);
                              }}
                            >
                              {e.label}
                              {e.tab
                                ? ` (${e.tab === "general" ? "General" : "Referral Questions"})`
                                : ""}
                            </Button>
                            {" — "}
                            {e.message}
                          </li>
                        ))}
                        {errors.length > 8 && (
                          <li>and {errors.length - 8} more.</li>
                        )}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            )}

            <GroupSection title="Program Recommendation" first>
              <div className="space-y-4">
                <div>
                  <FieldLabel
                    id={`${programId}-label`}
                    required
                    error={!!programErr}
                  >
                    Recommended Program Type
                  </FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="brand"
                    size="lg"
                    disabled={locked}
                    value={draft.program}
                    onValueChange={(p) => {
                      // Single choice: re-clicking the selection keeps it.
                      if (!p) return;
                      setDraft((d) => ({
                        ...d,
                        program: p as FFSubProgramme,
                      }));
                      setErrors((es) =>
                        es.filter((e) => e.id !== programId),
                      );
                    }}
                    aria-labelledby={`${programId}-label`}
                    aria-describedby={
                      programErr
                        ? `${programId}-error`
                        : undefined
                    }
                  >
                    {SUB_PROGRAMMES.map((p, i) => (
                      <ToggleGroupItem
                        key={p}
                        value={p}
                        // Error focus target: the selected item, else the first.
                        id={
                          (
                            draft.program
                              ? draft.program === p
                              : i === 0
                          )
                            ? programId
                            : undefined
                        }
                        aria-invalid={!!programErr || undefined}
                      >
                        {p}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <FieldError id={`${programId}-error`}>
                    {programErr}
                  </FieldError>
                </div>
                {showsStaffRecommendation(draft.program) &&
                  renderField(
                    {
                      kind: "field",
                      key: GLOBAL_FIELDS.staffRecommendation,
                      label: "Staff Recommendation",
                      type: "long",
                    },
                    "Program Recommendation",
                  )}
              </div>
            </GroupSection>

            <div className="border-t border-[var(--slds-g-color-border-base-1)]">
              <Tabs
                value={tab}
                onValueChange={(t) => setTab(t as RefTab)}
              >
                <div className="px-6 pt-4">
                  <TabsList aria-label="Referral sections">
                    <TabsTrigger value="general">
                      {tabLabel("general", "General")}
                    </TabsTrigger>
                    <TabsTrigger value="questions">
                      {tabLabel(
                        "questions",
                        "Referral Questions",
                      )}
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="general">
                  {!draft.program ? (
                    noProgram("the fields for this referral")
                  ) : (
                    <>
                      {visibleRefGroups(ctx, "general").map(
                        (g, i) => renderGroup(g, i === 0),
                      )}
                      {draft.program === "Community-Based" && (
                        <GroupSection title="Details History">
                          <div className="space-y-3">
                            {history.length === 0 ? (
                              <p className={HELP}>
                                No details history recorded.
                              </p>
                            ) : (
                              <ol
                                className="space-y-3"
                                aria-label="Details history, newest first"
                              >
                                {[...history]
                                  .reverse()
                                  .map((h) => (
                                    <li key={h.id}>
                                      <Card
                                        variant="section"
                                        surface="alt"
                                      >
                                        <CardContent
                                          size="xs"
                                          className="slds-text-4 space-y-1"
                                        >
                                          <p className="font-semibold">
                                            Saved {h.savedAt}
                                          </p>
                                          <ul>
                                            {h.changes.map(
                                              (c) => (
                                                <li key={c.key}>
                                                  <span className="text-[var(--slds-g-color-text-weak)]">
                                                    {c.label}:
                                                  </span>{" "}
                                                  {c.from
                                                    ? `${c.from} → `
                                                    : ""}
                                                  {c.to ||
                                                    "(cleared)"}
                                                </li>
                                              ),
                                            )}
                                          </ul>
                                        </CardContent>
                                      </Card>
                                    </li>
                                  ))}
                              </ol>
                            )}
                            <p className={HELP}>
                              Changes to Contact Details and
                              Follow Up are recorded here each
                              time the referral is saved.
                            </p>
                          </div>
                        </GroupSection>
                      )}
                    </>
                  )}
                </TabsContent>

                <TabsContent value="questions">
                  {!draft.program
                    ? noProgram("the referral questions")
                    : visibleRefGroups(ctx, "questions").map(
                        (g, i) => renderGroup(g, i === 0),
                      )}
                </TabsContent>
              </Tabs>
            </div>
          </DialogBody>

          <DialogFooter className="flex-wrap gap-2">
            {status === "draft" && (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={handleCloseReferral}
                >
                  Close Referral
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={handleSaveDraft}
                >
                  Save as Pending
                </Button>
                <Button disabled={busy} onClick={handleSubmit}>
                  Submit Referral
                </Button>
              </>
            )}
            {status === "closed" && (
              <Button disabled={busy} onClick={handleReopen}>
                Reopen Referral
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            // Opened programmatically (no Trigger): return focus to the opener.
            opener.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              Discard unsaved changes?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This referral has changes that have not been
              saved. Select Save as Pending first to keep them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const action = confirm;
                setConfirm(null);
                discarding.current = true;
                action?.();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

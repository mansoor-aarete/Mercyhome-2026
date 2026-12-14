import { useRef, useState } from "react";
import { AlertCircle, Pencil, Printer } from "@/app/lib/lucide-icons";
import { toast } from "sonner@2.0.3";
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
import { Button } from "../ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DIALOG_PHONE_FULL_SCREEN,
} from "../ui/dialog";
import { FieldError, FieldLabel } from "../ui/field";
import { Separator } from "../ui/separator";
import { Textarea } from "../ui/textarea";
import { useIsMobile } from "../ui/use-mobile";
import { TransitionSummarySection } from "./TransitionSummarySection";
import {
  KeyStaffHistorySection,
  staffFormDirty,
  type StaffDraftRow,
  type StaffFormState,
} from "./KeyStaffHistorySection";
import {
  TransitionContactsSection,
  contactFormDirty,
  type ContactFormState,
} from "./TransitionContactsSection";
import {
  TransitionRecommendationsSection,
  recommendationFormDirty,
  type RecommendationFormState,
} from "./TransitionRecommendationsSection";
import { InternalTransitionSummaryTab } from "./InternalTransitionSummaryTab";
import { TransitionWorkflowSection } from "./TransitionWorkflowSection";
import {
  AddAddressModal,
  AddEmailModal,
  AddPhoneModal,
} from "./ConstituentContactView";
import { useUnsavedChangesGuard } from "../../lib/useUnsavedChangesGuard";
import {
  SET_TO_IN_PROGRESS_COMMENT_MESSAGE,
  canActOnTransitionSummary,
  isEditableSummaryStatus,
  readyForReviewIssues,
  updateTransitionSummaryContent,
  type ExternalTransitionSummaryRecord,
  type TransitionContact,
  type TransitionRecommendation,
  type TransitionWorkflowFields,
  type WorkflowAction,
} from "../../data/transitionSummaryStore";
import { useItpGoalSnapshot } from "../../data/itpGoalStore";
import {
  DEFAULT_NARRATIVE_TITLES,
  PROTOTYPE_ACTOR_NOTE,
  captureSnapshot,
  resolveExternalReport,
  summaryOfCarePrefill,
  type ReportItp,
} from "../../data/externalReportModel";
import {
  addressLine,
  constituentContactInfo,
  saveConstituentContactInfo,
} from "../../data/transitionSummaryDetailsSources";
import { CURRENT_USER_NAME } from "../../data/mockProgramsData";
import { printExternalReport } from "../../lib/printExternalReport";
import {
  advanceSummaryWorkflow,
  syncContributorTasks,
} from "../../lib/transitionTasks";
import type {
  TransitionSummaryNarrative,
  TransitionSummaryStaff,
} from "../../data/mockTransitionSummary";

// External Transition Summary editing (US 20103): narratives and Key Staff
// History on the existing report layout. Edit opens a draft; Save writes
// only the sections that changed (merged into the latest record by the
// store, which rechecks id, owner, type and Finalized status); Cancel
// drops the draft and returns to the saved report view.
//
// US 20531 (Summary tab): adds Key Contacts, Reason for Transition,
// Recommendations (the Internal sections, reused) and the Review
// assignment (the US 20533 workflow fields, edited here only), saved with
// the same Edit / Save; Summary of Care boxes start from the ITPs when
// empty; the youth's Phone / Email / Address open the Contact screen's
// modals and save to the profile.

type NarrativeDraft = TransitionSummaryNarrative & {
  saved: boolean;
};

/** Saved boxes (an empty one starts from the ITPs), then the offered boxes
 *  (also pre-filled). Saved text is never replaced. */
function narrativeDraft(
  saved: TransitionSummaryNarrative[],
  itp: ReportItp,
): NarrativeDraft[] {
  const titles = new Set(saved.map((n) => n.title));
  return [
    ...saved.map((n) => ({
      ...n,
      content:
        n.content.trim() === ""
          ? summaryOfCarePrefill(n.title, itp)
          : n.content,
      saved: true,
    })),
    ...DEFAULT_NARRATIVE_TITLES.filter(
      (t) => !titles.has(t),
    ).map((title) => ({
      title,
      content: summaryOfCarePrefill(title, itp),
      saved: false,
    })),
  ];
}

/** The Review assignment fields of the saved workflow. */
type ReviewFields = Pick<
  TransitionWorkflowFields,
  "contributorIds" | "reviewerId" | "finalizingDirectorId"
>;
const reviewOf = (t: TransitionWorkflowFields = {}): ReviewFields => ({
  ...(t.contributorIds?.length ? { contributorIds: t.contributorIds } : {}),
  ...(t.reviewerId !== undefined ? { reviewerId: t.reviewerId } : {}),
  ...(t.finalizingDirectorId !== undefined
    ? { finalizingDirectorId: t.finalizingDirectorId }
    : {}),
});
/** The saved workflow with new Review assignment values (the dates and
 *  Planned/Unplanned stay as saved on the Details tab). */
function withReview(
  t: TransitionWorkflowFields = {},
  r: ReviewFields,
): TransitionWorkflowFields {
  const {
    contributorIds: _c,
    reviewerId: _r,
    finalizingDirectorId: _f,
    createdBy: _by,
    ...rest
  } = t;
  return { ...rest, ...reviewOf(r) };
}

type AddInfoTarget = {
  constituentId: number;
  field: "phone" | "email" | "address";
  /** youth = Youth Primary Contact; contact = the open Key Contacts popup. */
  from: "youth" | "contact";
};

/** Saved sections always; an offered section only once it has text. */
const narrativesToSave = (
  d: NarrativeDraft[],
): TransitionSummaryNarrative[] =>
  d
    .filter((n) => n.saved || n.content.trim() !== "")
    .map(({ title, content }) => ({ title, content }));

/** Legacy rows have no id: a draft key keeps their position; nothing is
 *  rewritten unless the row itself is modified. */
const staffDraft = (
  rows: TransitionSummaryStaff[],
): StaffDraftRow[] =>
  rows.map((r, i) => ({ ...r, _key: r.id ?? `legacy-${i}` }));
const staffToSave = (
  rows: StaffDraftRow[],
): TransitionSummaryStaff[] => rows.map(({ _key, ...r }) => r);

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const READY_FOR_REVIEW_STEP = {
  action: "Ready for Review" as WorkflowAction,
  label: "Ready for Review",
  confirm:
    "This captures the current report, including its ITPs and goals, as the version for review. The report becomes read-only.",
};

/** The next workflow step for each status, with its button label.
 *  US 20533: Not Started / In Progress → Ready for Review (a legacy Draft is
 *  read as In Progress); Ready for Review also offers Set to In Progress. */
const NEXT_ACTION: Partial<
  Record<
    string,
    { action: WorkflowAction; label: string; confirm: string }
  >
> = {
  Draft: READY_FOR_REVIEW_STEP,
  "Not Started": READY_FOR_REVIEW_STEP,
  "In Progress": READY_FOR_REVIEW_STEP,
  "Ready for Review": {
    action: "Reviewed",
    label: "Reviewed",
    confirm:
      "This marks the captured report version as reviewed.",
  },
  Reviewed: {
    action: "Finalized",
    label: "Finalize",
    confirm:
      "This finalizes the reviewed report version. Finalized reports can't be edited.",
  },
};

/** MM/DD/YYYY h:mm AM/PM */
function stamp(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const h = d.getHours() % 12 || 12;
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() >= 12 ? "PM" : "AM"}`;
}

export function ExternalSummaryEditor({
  record,
  youthId,
  onBack,
}: {
  record: ExternalTransitionSummaryRecord;
  youthId: string;
  onBack: () => void;
}) {
  // Only Not Started / In Progress (Draft) content is editable; later
  // statuses show the captured version.
  const readOnly = !isEditableSummaryStatus(record.status);
  const isMobile = useIsMobile();
  const savedNarratives = record.content.narratives;
  const savedStaff = record.content.keyStaffHistory;
  const savedContacts = record.content.keyContacts ?? [];
  const savedReason = record.content.reasonForTransition ?? "";
  const savedRecs = record.content.recommendations ?? [];
  const savedReview = reviewOf(record.transition);
  const goalSnapshot = useItpGoalSnapshot();
  const resolved = resolveExternalReport(record, goalSnapshot);
  const itp: ReportItp = resolved.ok
    ? resolved.model.itp
    : { state: "unreadable" };

  const [editing, setEditing] = useState(false);
  const [narr, setNarr] = useState<NarrativeDraft[]>(() =>
    narrativeDraft(savedNarratives, itp),
  );
  const [staff, setStaff] = useState<StaffDraftRow[]>(() =>
    staffDraft(savedStaff),
  );
  const [staffForm, setStaffForm] =
    useState<StaffFormState | null>(null);
  const [contacts, setContacts] =
    useState<TransitionContact[]>(savedContacts);
  const [contactForm, setContactForm] =
    useState<ContactFormState | null>(null);
  const [reason, setReason] = useState(savedReason);
  const [recs, setRecs] =
    useState<TransitionRecommendation[]>(savedRecs);
  const [recForm, setRecForm] =
    useState<RecommendationFormState | null>(null);
  const [review, setReview] = useState<ReviewFields>(savedReview);
  const [addInfo, setAddInfo] = useState<AddInfoTarget | null>(null);
  // Ready for Review messages under each missing field (US 20531).
  const [rfrErrors, setRfrErrors] = useState<{
    reasonForTransition?: string;
    recommendations?: string;
    reviewerId?: string;
  }>({});
  const [saveError, setSaveError] = useState("");
  const [confirming, setConfirming] = useState(false);
  // US 20533: Set to In Progress (reviewer return) — Comments pop-up.
  const [returning, setReturning] = useState(false);
  const [returnComment, setReturnComment] = useState("");
  const [returnError, setReturnError] = useState("");
  // The confirmation opens from state (no trigger), so focus is returned
  // to the action button explicitly when it closes.
  const confirmReturnFocus = useRef<HTMLElement | null>(null);

  // A pre-filled box is the starting point, not an edit: only changes
  // from it count (and saving then stores the pre-filled text too).
  const narrBaseline = narrativesToSave(
    narrativeDraft(savedNarratives, itp),
  );
  const narrChanged = !same(narrativesToSave(narr), narrBaseline);
  const staffChanged = !same(staffToSave(staff), savedStaff);
  const contactsChanged = !same(contacts, savedContacts);
  const reasonChanged = reason !== savedReason;
  const recsChanged = !same(recs, savedRecs);
  const reviewChanged = !same(reviewOf(review), savedReview);
  const anyChange =
    narrChanged ||
    staffChanged ||
    contactsChanged ||
    reasonChanged ||
    recsChanged ||
    reviewChanged;
  const dirty =
    editing &&
    !readOnly &&
    (anyChange ||
      staffFormDirty(staffForm) ||
      contactFormDirty(contactForm) ||
      recommendationFormDirty(recForm));

  const resetDraft = () => {
    setNarr(narrativeDraft(savedNarratives, itp));
    setStaff(staffDraft(savedStaff));
    setStaffForm(null);
    setContacts(savedContacts);
    setContactForm(null);
    setReason(savedReason);
    setRecs(savedRecs);
    setRecForm(null);
    setReview(savedReview);
    setSaveError("");
  };
  // Leaving the report (route change, Back/Forward, another section, or
  // Back to Transition Summaries) while the draft has changes confirms
  // first; Discard drops the draft.
  const leaveGuard = useUnsavedChangesGuard(dirty, resetDraft);

  const startEdit = () => {
    resetDraft();
    setEditing(true);
  };
  const cancel = () => {
    resetDraft();
    setEditing(false);
  };

  const save = () => {
    if (staffForm || contactForm || recForm) {
      setSaveError(
        "Finish or cancel the open dialog before saving.",
      );
      return;
    }
    if (!anyChange) {
      setSaveError("");
      toast.info("No changes to save.");
      return;
    }
    const narratives = narrativesToSave(narr);
    const keyStaffHistory = staffToSave(staff);
    const result = updateTransitionSummaryContent({
      id: record.id,
      youthId,
      type: "External",
      content: {
        // Pre-filled Summary of Care text is stored with the first save.
        ...(!same(narratives, savedNarratives) ? { narratives } : {}),
        ...(staffChanged ? { keyStaffHistory } : {}),
        ...(contactsChanged ? { keyContacts: contacts } : {}),
        ...(reasonChanged ? { reasonForTransition: reason } : {}),
        ...(recsChanged ? { recommendations: recs } : {}),
      },
      ...(reviewChanged
        ? { transition: withReview(record.transition, review) }
        : {}),
    });
    if (!result.ok) {
      setSaveError(result.message);
      return;
    }
    // Contributor tasks follow the saved Contributors (as on Details).
    if (reviewChanged) syncContributorTasks(result.record);
    setSaveError("");
    setRfrErrors({});
    setNarr(narrativeDraft(narratives, itp));
    setStaff(staffDraft(keyStaffHistory));
    toast.success("Transition Summary saved.");
  };

  // ── Add Phone / Email / Address (the Contact screen's modals) ──
  const saveInfo = (value: string) => {
    if (!addInfo) return;
    const { constituentId, field, from } = addInfo;
    saveConstituentContactInfo(constituentId, { [field]: value });
    if (from === "contact") {
      const info = constituentContactInfo(constituentId);
      setContactForm((f) =>
        f && f.value.constituentId === constituentId
          ? { ...f, value: { ...f.value, [field]: info[field] } }
          : f,
      );
      // Rows of the same person that were missing it show it too.
      setContacts((cs) =>
        cs.map((c) =>
          c.constituentId === constituentId && !c[field]
            ? { ...c, [field]: info[field] }
            : c,
        ),
      );
    }
    setAddInfo(null);
  };

  /** Ready for Review needs (US 20531, External): Reason for Transition, a
   *  Recommendation and a Reviewer — each message under its field. */
  const checkReadyForReview = (): boolean => {
    const i = readyForReviewIssues(record);
    setRfrErrors({
      reasonForTransition: i.reasonForTransition,
      recommendations: i.recommendations,
      reviewerId: i.reviewerId,
    });
    const first =
      i.actualDateTime ??
      i.reviewerId ??
      i.reasonForTransition ??
      i.recommendations;
    if (first) setSaveError(first);
    return !first;
  };

  const nextStep = NEXT_ACTION[record.status];
  // Every button for every user today (Admin first); hiding by role is one
  // change in canActOnTransitionSummary.
  const next =
    nextStep && canActOnTransitionSummary(nextStep.action, CURRENT_USER_NAME)
      ? nextStep
      : undefined;
  const canReturn =
    record.status === "Ready for Review" &&
    canActOnTransitionSummary("Set to In Progress", CURRENT_USER_NAME);
  const openReturn = () => {
    setReturnComment("");
    setReturnError("");
    setReturning(true);
  };
  const saveReturn = () => {
    if (!returnComment.trim()) {
      setReturnError(SET_TO_IN_PROGRESS_COMMENT_MESSAGE);
      return;
    }
    const result = advanceSummaryWorkflow({
      id: record.id,
      youthId,
      action: "Set to In Progress",
      expectedRevision: record.revision ?? 0,
      actor: CURRENT_USER_NAME,
      comment: returnComment,
    });
    if (!result.ok) {
      setReturnError(result.message);
      return;
    }
    setReturning(false);
    setSaveError("");
    toast.success("Transition Summary marked In Progress.");
  };
  const advance = () => {
    setConfirming(false);
    if (!next) return;
    let snapshot: unknown;
    if (next.action === "Ready for Review") {
      const cap = captureSnapshot(
        record,
        goalSnapshot,
        new Date(),
      );
      if (!cap.ok) {
        setSaveError(cap.message);
        return;
      }
      snapshot = cap.snapshot;
    }
    // US 20274: same step plus its tasks (reviewer task at Ready for
    // Review, tasks completed at Finalized); Ready for Review needs the
    // Actual Transition Date and Time and a Reviewer (Details tab).
    const result = advanceSummaryWorkflow({
      id: record.id,
      youthId,
      action: next.action,
      expectedRevision: record.revision ?? 0,
      snapshot,
      // The prototype's current-user constant; there is no sign-in or
      // reviewer permission model to enforce.
      actor: CURRENT_USER_NAME,
    });
    if (!result.ok) {
      setSaveError(result.message);
      return;
    }
    setSaveError("");
    setRfrErrors({});
    toast.success(`Transition Summary marked ${next.action}.`);
  };

  const print = () => {
    if (!resolved.ok) return;
    if (!printExternalReport(resolved.model))
      setSaveError(
        "The print window was blocked by the browser.",
      );
  };

  if (!resolved.ok)
    return (
      <div className="space-y-4">
        <Alert variant="error" role="alert">
          <AlertCircle />
          <AlertTitle>Report version can't be shown</AlertTitle>
          <AlertDescription>
            {resolved.message}
          </AlertDescription>
        </Alert>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
          >
            Back to Transition Summaries
          </Button>
        </div>
      </div>
    );
  const model = resolved.model;

  const description = (
    <span className="block space-y-1">
      <span className="block">
        {model.source === "live"
          ? `${model.status} — shows the current saved report and current ITP and goal data.`
          : model.source === "captured"
            ? `Read-only — report version captured ${stamp(model.capturedAt)} at Ready for Review.`
            : "Finalized before report versions were captured — saved content is read-only and ITP/goal history isn't available."}
      </span>
      {model.events.map((e, i) => (
        <span key={i} className="block">
          {e.action}: {stamp(e.at)}
          {e.actor
            ? ` · ${e.actor} (${PROTOTYPE_ACTOR_NOTE})`
            : ""}
        </span>
      ))}
    </span>
  );

  return (
    <div className="space-y-4">
      {saveError && (
        <Alert variant="error" role="alert">
          <AlertCircle />
          <AlertTitle>Transition Summary not saved</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}
      <TransitionSummarySection
        summary={{ ...model.content, status: model.status }}
        onBack={onBack}
        description={description}
        headerAction={
          !readOnly && !editing ? (
            <Button
              type="button"
              variant="outline-primary"
              size="sm"
              onClick={startEdit}
            >
              <Pencil />
              Edit
            </Button>
          ) : undefined
        }
        onEditContact={
          readOnly
            ? undefined
            : (field) =>
                setAddInfo({
                  constituentId: Number(youthId),
                  field,
                  from: "youth",
                })
        }
        keyContacts={
          <TransitionContactsSection
            contacts={
              editing ? contacts : (model.content.keyContacts ?? [])
            }
            readOnly={!(editing && !readOnly)}
            form={contactForm}
            onFormChange={setContactForm}
            onApply={(c) =>
              setContacts((cs) =>
                cs.some((x) => x.id === c.id)
                  ? cs.map((x) => (x.id === c.id ? c : x))
                  : [...cs, c],
              )
            }
            keyContacts={{
              title: "Key Contacts",
              onApplyMany: (added) =>
                setContacts((cs) => [...cs, ...added]),
              onRemove: (id) =>
                setContacts((cs) => cs.filter((c) => c.id !== id)),
              onAddContactInfo: (constituentId, field) =>
                setAddInfo({ constituentId, field, from: "contact" }),
              suspended: !!addInfo,
              phoneCards: isMobile,
            }}
          />
        }
        reasonAndRecommendations={
          <InternalTransitionSummaryTab
            youthId={youthId}
            showPtp={false}
            narrativeKeys={["reasonForTransition"]}
            draft={{
              reasonForTransition: editing
                ? reason
                : (model.content.reasonForTransition ?? ""),
            }}
            readOnly={!(editing && !readOnly)}
            errors={{
              reasonForTransition: rfrErrors.reasonForTransition,
            }}
            onChange={(next) => {
              setReason(next.reasonForTransition ?? "");
              setRfrErrors((e) => ({
                ...e,
                reasonForTransition: undefined,
              }));
            }}
            recommendationsSection={
              <TransitionRecommendationsSection
                recommendations={
                  editing
                    ? recs
                    : (model.content.recommendations ?? [])
                }
                readOnly={!(editing && !readOnly)}
                form={recForm}
                onFormChange={setRecForm}
                onApply={(r) => {
                  setRecs((rs) =>
                    rs.some((x) => x.id === r.id)
                      ? rs.map((x) => (x.id === r.id ? r : x))
                      : [...rs, r],
                  );
                  setRfrErrors((e) => ({
                    ...e,
                    recommendations: undefined,
                  }));
                }}
                error={rfrErrors.recommendations}
                phoneCards={isMobile}
              />
            }
          />
        }
        reviewAssignment={
          <TransitionWorkflowSection
            fields="review"
            draft={editing ? review : savedReview}
            saved={savedReview}
            readOnly={!(editing && !readOnly)}
            showFinalizingDirector
            errors={{ reviewerId: rfrErrors.reviewerId }}
            onChange={(next) => {
              setReview(reviewOf(next));
              setRfrErrors((e) => ({ ...e, reviewerId: undefined }));
            }}
          />
        }
        staffHistory={
          <KeyStaffHistorySection
            rows={
              editing
                ? staff
                : staffDraft(model.content.keyStaffHistory)
            }
            editing={editing && !readOnly}
            form={staffForm}
            onFormChange={setStaffForm}
            onApply={applyStaff}
          />
        }
        narratives={
          editing && !readOnly ? (
            <>
              {narr.map((n, i) => (
                <div key={i} className="space-y-2">
                  <h4
                    id={`ets-narr-${i}-label`}
                    className="slds-text-5 font-semibold text-[var(--slds-g-color-text-default)]"
                  >
                    {n.title}
                  </h4>
                  <Textarea
                    id={`ets-narr-${i}`}
                    aria-labelledby={`ets-narr-${i}-label`}
                    value={n.content}
                    onChange={(e) =>
                      setNarr((d) =>
                        d.map((x, j) =>
                          j === i
                            ? { ...x, content: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                  {i < narr.length - 1 && (
                    <Separator className="mt-4" />
                  )}
                </div>
              ))}
            </>
          ) : undefined
        }
        footer={
          editing && !readOnly ? (
            // Workflow and Print are offered only outside editing, so
            // unsaved edits must be saved or cancelled first.
            <>
              <Button
                type="button"
                variant="outline"
                onClick={cancel}
              >
                Cancel
              </Button>
              <Button type="button" onClick={save}>
                Save
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={print}
              >
                <Printer />
                Print
              </Button>
              {canReturn && (
                <Button
                  type="button"
                  variant="outline"
                  className="max-md:h-11"
                  onClick={openReturn}
                >
                  Set to In Progress
                </Button>
              )}
              {next && (
                <Button
                  type="button"
                  className="max-md:h-11"
                  onClick={(e) => {
                    if (
                      next.action === "Ready for Review" &&
                      !checkReadyForReview()
                    )
                      return;
                    confirmReturnFocus.current =
                      e.currentTarget;
                    setConfirming(true);
                  }}
                >
                  {next.label}
                </Button>
              )}
            </>
          )
        }
      />
      <AlertDialog
        open={confirming}
        onOpenChange={setConfirming}
      >
        <AlertDialogContent
          className={DIALOG_PHONE_FULL_SCREEN}
          onCloseAutoFocus={(e) => {
            const el = confirmReturnFocus.current;
            if (el?.isConnected) {
              e.preventDefault();
              el.focus();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {next ? `Mark as ${next.action}?` : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {next?.confirm}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="max-md:mt-auto">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={advance}>
              {next?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* US 20533: Set to In Progress — the reviewer's required comment
          (same FieldLabel / Textarea / FieldError markup as the readmission
          "Comment on change"). */}
      <Dialog open={returning} onOpenChange={setReturning}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Set to In Progress</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <div>
              <FieldLabel htmlFor="ets-return-comment" required>
                Comments
              </FieldLabel>
              <Textarea
                id="ets-return-comment"
                value={returnComment}
                aria-invalid={!!returnError}
                aria-describedby="ets-return-comment-err"
                onChange={(e) => {
                  setReturnComment(e.target.value);
                  setReturnError("");
                }}
              />
              <FieldError id="ets-return-comment-err" role="alert">
                {returnError}
              </FieldError>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReturning(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={saveReturn}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* US 20531: the Contact screen's own modals; saving updates the
          constituent's profile. */}
      {addInfo?.field === "phone" && (
        <AddPhoneModal
          onClose={() => setAddInfo(null)}
          onSave={(v) => {
            saveInfo(v.number.trim());
            toast.success("Phone added successfully.");
          }}
        />
      )}
      {addInfo?.field === "email" && (
        <AddEmailModal
          onClose={() => setAddInfo(null)}
          onSave={(v) => {
            saveInfo(v.address.trim());
            toast.success("Email added successfully.");
          }}
        />
      )}
      {addInfo?.field === "address" && (
        <AddAddressModal
          onClose={() => setAddInfo(null)}
          onSave={(v) => {
            saveInfo(addressLine(v));
            toast.success("Address added successfully.");
          }}
        />
      )}
      {leaveGuard}
    </div>
  );

  function applyStaff(
    key: string,
    row: TransitionSummaryStaff,
  ) {
    setStaff((rows) =>
      rows.some((r) => r._key === key)
        ? rows.map((r) =>
            r._key === key ? { ...row, _key: key } : r,
          )
        : [...rows, { ...row, _key: key }],
    );
  }
}
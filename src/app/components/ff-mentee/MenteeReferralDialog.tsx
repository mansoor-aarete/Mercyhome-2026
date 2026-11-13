// Friends First Mentee Referral form (US 20002) in a modal (US 20236). The
// form was moved here from the Mentee Referral page, which now lists the
// Pending and Closed referrals. Footer: Close Referral · Save as Pending ·
// Submit Referral (a Closed referral is read-only with Reopen Referral).
// Submit validates, submits and creates the mentee (promoteFFReferral) in
// one action, then opens Mentee Search.
// The form body is the shared MenteeReferralFields (US 20040), also used by
// the mentee record's Mentee Referral section.

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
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
import {
  MenteeReferralFields,
  REFERRAL_FAILURE_TEXT as FAILURE_TEXT,
  referralFormOf,
  useFocusAfterRender,
  type ReferralFormValues,
} from "./MenteeReferralFields";
import {
  closeFFReferral,
  getSavedFFReferral,
  isFFStoreUnreadable,
  promoteFFReferral,
  reopenFFReferral,
  saveFFReferralDraft,
  submitFFReferral,
  useFFReferralWork,
} from "../../data/ffMenteeStore";
import {
  validateReferral,
  type RefError,
  type RefTab,
} from "../../data/ffReferralDefinitions";
import {
  FF_REFERRAL_PERSONAS,
  canEditStaffObservations,
} from "../../data/ffReferralPermissions";
import type { FFReferralRecord } from "../../data/mockFriendsFirstData";

/** The form always runs as Friends First staff (Staff Observations shown).
 *  The prototype persona code stays in ffReferralPermissions. */
const ACTOR = FF_REFERRAL_PERSONAS["ff-staff"];

interface Draft extends ReferralFormValues {
  id: string | null;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  program: "",
  values: {},
  grids: {},
};

const draftOf = (r: FFReferralRecord): Draft => ({
  id: r.id,
  ...referralFormOf(r),
});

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
  const setFocusId = useFocusAfterRender(tab);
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

  const guard = (action: () => void) => {
    if (!dirty) return action();
    opener.current =
      document.activeElement as HTMLElement | null;
    setConfirm(() => action);
  };

  /** X / Esc / outside click: confirm first when there are unsaved changes. */
  const requestClose = () => guard(() => onOpenChange(false));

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

  const selectError = (e: RefError) => {
    if (e.tab) setTab(e.tab);
    setFocusId(e.id);
  };

  const showErrors = (es: RefError[]) => {
    setErrors(es);
    // The summary is announced (role=alert); focus moves to the field.
    selectError(es[0]);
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
            <MenteeReferralFields
              form={draft}
              onFormChange={(update) =>
                setDraft((d) => ({ ...d, ...update(d) }))
              }
              errors={errors}
              onErrorsChange={setErrors}
              tab={tab}
              onTabChange={setTab}
              onErrorSelect={selectError}
              locked={locked}
              canStaff={canStaff}
              history={record?.detailsHistory ?? []}
              unreadable={isFFStoreUnreadable()}
            />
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

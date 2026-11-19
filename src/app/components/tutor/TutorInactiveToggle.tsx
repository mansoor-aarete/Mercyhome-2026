// Tutor Inactive toggle (US 20093), moved by US 20273 from the Tutor
// Application record's Overview to the Tutor's Constituent record header.
// Same Switch, ON/OFF label, confirmation text and save logic as before:
//   ON  → "Mark Tutor Inactive?" → Confirm ends the tutor's active matches
//         and saves the flag in one write (markTutorInactive).
//   OFF → saved immediately.
import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "../ui/switch";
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
import type { TutorApplicant } from "../../data/mockTutorApplicantData";
import { useTutorRecord } from "../../data/tutorApplicantStore";
import {
  markTutorApplicantActive,
  markTutorApplicantInactive,
} from "../../data/tutorMatchStore";

export function TutorInactiveToggle({
  applicant,
}: {
  applicant: TutorApplicant;
}) {
  const rec = useTutorRecord(applicant);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Shows ON while the confirmation is open; Cancel puts back the saved
  // value (nothing is persisted until Confirm).
  const checked = rec.inactive || confirmOpen;

  const onCheckedChange = (on: boolean) => {
    if (on) {
      setConfirmOpen(true);
      return;
    }
    markTutorApplicantActive(applicant);
    toast.success("Changes saved", {
      description: `${applicant.name}'s record has been updated.`,
    });
  };

  const confirmInactive = () => {
    setConfirmOpen(false);
    const result = markTutorApplicantInactive(applicant);
    if (!result.ok) {
      toast.error("Tutor not marked inactive", {
        description:
          "The change could not be saved, so the tutor and their matches are unchanged.",
      });
      return;
    }
    const total = result.ended;
    toast.success("Tutor marked inactive", {
      description:
        total > 0
          ? `${total} active tutor match${total > 1 ? "es" : ""} ended.`
          : "No active tutor matches to end.",
    });
  };

  return (
    <div className="flex items-center gap-2">
      <span
        id="tutor-inactive-label"
        className="slds-form-label text-[var(--slds-g-color-text-weak)]"
      >
        Inactive
      </span>
      <Switch
        id="tutor-inactive"
        aria-labelledby="tutor-inactive-label"
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
      <label
        htmlFor="tutor-inactive"
        className="slds-text-4 text-[var(--slds-g-color-text-default)] cursor-pointer"
      >
        {checked ? "ON" : "OFF"}
      </label>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => !open && setConfirmOpen(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark Tutor Inactive?</AlertDialogTitle>
            <AlertDialogDescription>
              The tutor will be marked inactive and will not be
              available for a new match while inactive. Also,
              any existing tutor matches will be ended.
            </AlertDialogDescription>
            <AlertDialogDescription>
              The applicant’s completed application and approval
              information will remain unchanged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Close ourselves so onOpenChange (= Cancel) never fires.
                e.preventDefault();
                confirmInactive();
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

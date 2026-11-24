import { FileText } from "@/app/lib/lucide-icons";
import { ROITrackingSection } from "../admissions/ROITrackingSection";
// Loaded for its setup: installs the documents demo catalog + storage the
// same way a youth's Documents area does, so the ROI Document Name list,
// expiration dates and Upload work when this page is opened directly.
import "../admissions/youth-documents/YouthDocumentsArea";

// Admissions ROI Tracking (US 20331): the youth Documents ROI table across
// every youth currently in admissions. Header copied from Projections &
// Waitlist; the table and form are the shared ROITrackingSection.
export function ROITrackingPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-[var(--slds-g-color-background-alt-2)]">
      <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <FileText className="h-8 w-8 mt-0.5 shrink-0 text-[var(--color-brand-primary)]" />
          <div>
            <p className="slds-text-3 uppercase tracking-widest font-semibold text-[var(--slds-g-color-text-weak)]">
              Admissions
            </p>
            <h1 className="slds-page-header-title text-[var(--slds-g-color-text-default)]">
              ROI Tracking
            </h1>
            <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
              Track Releases of Information across all youth currently
              in admissions.
            </p>
          </div>
        </div>
      </div>

      <div className="px-6 pb-6 space-y-6">
        <ROITrackingSection mode="all-admissions" />
      </div>
    </div>
  );
}

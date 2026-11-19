import { useState } from "react";
import {
  ChevronRight,
  Mail,
  Phone,
  User,
  CheckCircle,
  AlertCircle,
  Check,
  Download,
  RotateCcw,
  Edit2,
} from "@/app/lib/lucide-icons";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { Checkbox } from "./ui/checkbox";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { DateInput } from "./ui/date-input";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { SideNav, SideNavItem } from "./ui/side-nav";
import { Stepper } from "./ui/stepper";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "./ui/alert-dialog";
import { toast } from "sonner";
import {
  type TutorApplicant,
  type LanguageProficiency,
  type CheckResult,
  PGC_LABEL,
  PGC_BADGE_VARIANT,
  TUTOR_SUB_PROGRAMS,
  type TutorSubProgram,
  TUTOR_STAGES,
  APPLICATION_STAGE_BADGE_VARIANT,
  TUTOR_COORDINATORS,
  TUTOR_TYPES,
  type TutorType,
} from "../data/mockTutorApplicantData";
import {
  AVAILABILITY_CAMPUSES,
  AVAILABILITY_DAYS,
  AVAILABILITY_SLOT_COUNT,
  DOC_STATUS_BADGE_VARIANT,
  DOC_STATUS_LABEL,
  REFERENCES_MINIMUM,
  availabilityKey,
  availableDays,
  changeStage,
  checklist as buildChecklist,
  effectiveTutorDetails,
  formatDisplayDate,
  isAvailableForMatch,
  pgcStatus as derivePgcStatus,
  readinessPassed,
  referencesReceived,
  saveTutorApplicationDetails,
  updateTutorRecord,
  useTutorRecord,
  type ChecklistItem,
  type EffectiveTutorDetails,
  type ReferenceRecord,
  type TutorRecordState,
  type TutorStage,
} from "../data/tutorApplicantStore";
import { ErrMsg } from "./FriendsFirstMenteeRecord";
import { formatPhone, isCompletePhone } from "../lib/phone";
import { useUnsavedChangesGuard } from "../lib/useUnsavedChangesGuard";
import {
  changeTutorStage,
  isValidTutorEmail,
  sendTutorChecklistEmails,
  sendTutorReferenceRequestEmail,
  tutorEmailToast,
} from "../lib/tutorEmails";

// The record's subtabs — also the Tutor Application group on the Tutor's
// Constituent record (US 20273).
export const TUTOR_RECORD_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "application-details", label: "Application Details" },
  { id: "day-time", label: "Day / Time Preference" },
  { id: "references", label: "References" },
  { id: "documents", label: "Documents" },
  { id: "checklist", label: "Checklist" },
] as const;
export type TutorRecordSectionId =
  (typeof TUTOR_RECORD_SECTIONS)[number]["id"];
type SectionId = TutorRecordSectionId;

const CLOSE_REASONS = [
  "Applicant withdrew",
  "No longer available",
  "Program capacity reached",
  "Other",
];
const REJECT_REASONS = [
  "Failed background check",
  "Unsatisfactory references",
  "Did not complete orientation",
  "Policy violation",
  "Other",
];

const BORDER = "1px solid var(--slds-g-color-border-base-1)";

function Field({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-1">
        {label}
      </p>
      <p className="slds-text-6 text-[var(--slds-g-color-text-default)]">
        {value}
      </p>
    </div>
  );
}

// Read-only display of each selected language plus its Read/Write/Speak
// proficiency — keeps the three values scoped to their own language row so
// they can never be mistaken for a single shared value across languages.
function LanguageProficiencyList({
  languages,
}: {
  languages: LanguageProficiency[];
}) {
  return (
    <div className="space-y-2">
      {languages.map((lang) => (
        <div
          key={lang.language}
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md px-3 py-2"
          style={{ border: BORDER }}
        >
          <Badge variant="neutral">{lang.language}</Badge>
          <div className="flex items-center gap-4">
            <LanguageProficiencyItem
              label="Read"
              value={lang.read}
            />
            <LanguageProficiencyItem
              label="Write"
              value={lang.write}
            />
            <LanguageProficiencyItem
              label="Speak"
              value={lang.speak}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function LanguageProficiencyItem({
  label,
  value,
}: {
  label: string;
  value: boolean;
}) {
  return (
    <span className="slds-text-5 flex items-center gap-1 text-[var(--slds-g-color-text-weak)]">
      {label}
      {value ? (
        <Check
          className="h-3.5 w-3.5"
          style={{ color: "var(--color-brand-primary)" }}
        />
      ) : (
        <span>No</span>
      )}
    </span>
  );
}

// Overview fields staff edit in place and commit together with Save.
interface OverviewDraft {
  type: TutorType;
  coordinator: string;
  notes: string;
  subPrograms: TutorSubProgram[];
}

function overviewDraft(rec: TutorRecordState): OverviewDraft {
  return {
    type: rec.type,
    coordinator: rec.coordinator,
    notes: rec.notes,
    subPrograms: rec.subPrograms,
  };
}

// Application Details (US 20273): every scalar field is editable; the three
// lists are edited as comma-separated text. Program, Preferred Campus and
// Languages stay read-only.
const DETAIL_TEXT_KEYS = [
  "legalFirstName",
  "legalMiddleName",
  "legalLastName",
  "dateOfBirth",
  "email",
  "preferredPhone",
  "ssn",
  "streetAddress",
  "city",
  "state",
  "zip",
  "anticipatedLengthOfService",
  "howDidYouHear",
  "personalStrengths",
  "whyTutor",
  "employmentStatus",
  "currentEmployer",
  "jobTitle",
  "profession",
  "lengthOfEmployment",
  "employerContact",
  "volunteerHistory",
  "highestEducation",
  "mathProficiency",
  "scienceProficiency",
  "positiveExperience",
  "handlingStruggles",
  "convictedOfCrime",
] as const;
const DETAIL_LIST_KEYS = [
  "daysAvailable",
  "subjectAreas",
  "preferredAgeGroups",
] as const;
type DetailKey =
  | (typeof DETAIL_TEXT_KEYS)[number]
  | (typeof DETAIL_LIST_KEYS)[number];
type DetailsDraft = Record<DetailKey, string>;
type DetailErrors = Partial<Record<DetailKey, string>>;

const SSN_PATTERN = /^\d{3}-\d{2}-\d{4}$/;
const DATE_PATTERN = /^\d{2}\/\d{2}\/\d{4}$/;

function detailsDraft(d: EffectiveTutorDetails): DetailsDraft {
  const out = {} as DetailsDraft;
  DETAIL_TEXT_KEYS.forEach((k) => (out[k] = d[k] ?? ""));
  DETAIL_LIST_KEYS.forEach((k) => (out[k] = d[k].join(", ")));
  return out;
}

function detailsFromDraft(
  draft: DetailsDraft,
  base: EffectiveTutorDetails,
): EffectiveTutorDetails {
  const next: Record<string, unknown> = { ...base };
  DETAIL_TEXT_KEYS.forEach((k) => {
    const v = draft[k].trim();
    // Optional fields go back to "not provided" when cleared.
    next[k] = k === "legalMiddleName" || k === "ssn" ? v || undefined : v;
  });
  DETAIL_LIST_KEYS.forEach((k) => {
    next[k] = draft[k]
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  });
  return next as unknown as EffectiveTutorDetails;
}

/** Required names and email, email format, 10-digit phones (only when that
 *  field changed), SSN as ###-##-#### and Date of Birth as MM/DD/YYYY. */
function validateDetails(
  draft: DetailsDraft,
  saved: DetailsDraft,
): DetailErrors {
  const errors: DetailErrors = {};
  if (!draft.legalFirstName.trim())
    errors.legalFirstName = "Legal First Name is required.";
  if (!draft.legalLastName.trim())
    errors.legalLastName = "Legal Last Name is required.";
  if (!draft.email.trim()) errors.email = "Email is required.";
  else if (!isValidTutorEmail(draft.email))
    errors.email = "Enter a valid email address.";
  (["preferredPhone", "employerContact"] as const).forEach((k) => {
    if (draft[k] !== saved[k] && !isCompletePhone(draft[k]))
      errors[k] = "Enter a 10-digit phone number.";
  });
  if (draft.ssn.trim() && !SSN_PATTERN.test(draft.ssn.trim()))
    errors.ssn = "Enter the SSN as ###-##-####.";
  if (
    draft.dateOfBirth.trim() &&
    !DATE_PATTERN.test(draft.dateOfBirth.trim())
  )
    errors.dateOfBirth = "Enter the date as MM/DD/YYYY.";
  return errors;
}

// A titled block inside the single outer record card — border-top separates
// it from the block above instead of each group being its own gapped Card.
function Section({
  title,
  action,
  first,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className="p-6"
      style={!first ? { borderTop: BORDER } : undefined}
    >
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h3 className="slds-section-title text-[var(--slds-g-color-text-default)]">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </div>
  );
}

interface Props {
  applicant: TutorApplicant;
  /** Standalone page only (breadcrumb). */
  onBack?: () => void;
  /** US 20273: shown inside the Tutor's Constituent record — only this
   *  subtab's content card (no header, stage actions, pipeline or
   *  section nav; the Constituent's left nav picks the subtab). */
  embeddedSection?: TutorRecordSectionId;
  /** Embedded: opens another subtab through the Constituent's left nav. */
  onNavigateSection?: (id: TutorRecordSectionId) => void;
}

export function TutorApplicantRecord({
  applicant,
  onBack,
  embeddedSection,
  onNavigateSection,
}: Props) {
  // Persisted record state — the single source of truth (see
  // tutorApplicantStore.ts). Stage, documents, references, availability and
  // checklist reviews commit immediately; Overview fields commit with Save.
  const rec = useTutorRecord(applicant);
  const update = (
    fn: (r: TutorRecordState) => TutorRecordState,
  ) => updateTutorRecord(applicant, fn);
  const stageIdx = TUTOR_STAGES.indexOf(rec.stage);
  // US 20273 T1: a change INTO Awaiting Background Check emails each
  // reference with a valid address and sets its Sent date in the same save.
  const setStage = (stage: TutorStage) =>
    changeTutorStage(applicant, stage).forEach((email) =>
      toast.info(tutorEmailToast(email)),
    );
  const details = effectiveTutorDetails(applicant, rec);

  const [draft, setDraft] = useState<OverviewDraft>(() =>
    overviewDraft(rec),
  );
  const setDraftField = <K extends keyof OverviewDraft>(
    key: K,
    value: OverviewDraft[K],
  ) => setDraft((d) => ({ ...d, [key]: value }));
  const isDirty =
    JSON.stringify(draft) !==
    JSON.stringify(overviewDraft(rec));

  const [ownSection, setOwnSection] =
    useState<SectionId>("overview");
  const activeSection = embeddedSection ?? ownSection;
  const navigateSection = onNavigateSection ?? setOwnSection;

  // Application Details form (US 20273): its own draft and Save.
  const [detailDraft, setDetailDraft] = useState<DetailsDraft>(() =>
    detailsDraft(details),
  );
  const [detailErrors, setDetailErrors] = useState<DetailErrors>({});
  const savedDetailDraft = detailsDraft(details);
  const detailsDirty =
    JSON.stringify(detailDraft) !== JSON.stringify(savedDetailDraft);
  const setDetail = (key: DetailKey, value: string) => {
    setDetailDraft((d) => ({ ...d, [key]: value }));
    setDetailErrors((e) => ({ ...e, [key]: undefined }));
  };
  const discardDetails = () => {
    setDetailDraft(detailsDraft(effectiveTutorDetails(applicant, rec)));
    setDetailErrors({});
  };
  const leaveGuard = useUnsavedChangesGuard(
    detailsDirty,
    discardDetails,
    "these application details",
  );
  const saveDetails = () => {
    const errors = validateDetails(detailDraft, savedDetailDraft);
    setDetailErrors(errors);
    if (Object.values(errors).some(Boolean)) return;
    const next = detailsFromDraft(detailDraft, details);
    saveTutorApplicationDetails(applicant, next);
    setDetailDraft(detailsDraft(next));
    toast.success("Application details saved");
  };
  // One labelled field of the Application Details form (ErrMsg pattern).
  const detailInput = (
    key: DetailKey,
    label: string,
    opts: {
      required?: boolean;
      phone?: boolean;
      multiline?: boolean;
      type?: string;
      placeholder?: string;
      hint?: string;
    } = {},
  ) => {
    const id = `tutor-detail-${key}`;
    const error = detailErrors[key];
    const common = {
      id,
      value: detailDraft[key],
      "aria-invalid": !!error,
      "aria-describedby": error ? `${id}-error` : undefined,
      "aria-required": opts.required || undefined,
    };
    return (
      <div>
        <label
          htmlFor={id}
          className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-1 block"
        >
          {label}
          {opts.required && <span className="text-red-600">*</span>}
        </label>
        {opts.multiline ? (
          <Textarea
            size="md"
            rows={3}
            {...common}
            onChange={(e) => setDetail(key, e.target.value)}
          />
        ) : (
          <Input
            size="md"
            type={opts.type ?? (opts.phone ? "tel" : "text")}
            placeholder={opts.placeholder}
            {...common}
            onChange={(e) =>
              setDetail(
                key,
                opts.phone
                  ? formatPhone(e.target.value)
                  : e.target.value,
              )
            }
          />
        )}
        {opts.hint && !error && (
          <p className="slds-text-2 text-[var(--slds-g-color-text-weak)] mt-0.5">
            {opts.hint}
          </p>
        )}
        <ErrMsg id={id} msg={error} />
      </div>
    );
  };
  function toggleSubProgram(sp: TutorSubProgram) {
    setDraftField(
      "subPrograms",
      draft.subPrograms.includes(sp)
        ? draft.subPrograms.filter((x) => x !== sp)
        : [...draft.subPrograms, sp],
    );
  }

  const checklist = buildChecklist(applicant, rec);
  const pgcStatus = derivePgcStatus(rec);
  const documents = rec.documents;
  const references = rec.references;
  const [resendingRefId, setResendingRefId] = useState<
    string | null
  >(null);
  const [viewingRef, setViewingRef] =
    useState<ReferenceRecord | null>(null);
  const [editingAvailability, setEditingAvailability] =
    useState(false);
  const [availabilityDraft, setAvailabilityDraft] = useState<
    string[]
  >(rec.availability);

  const [confirmApprove, setConfirmApprove] = useState(false);
  const [reasonModal, setReasonModal] = useState<
    "close" | "reject" | null
  >(null);
  const [reason, setReason] = useState("");
  const [otherReasonText, setOtherReasonText] = useState("");

  const [autoRejectItem, setAutoRejectItem] =
    useState<ChecklistItem | null>(null);
  const [autoRejectConfirmed, setAutoRejectConfirmed] =
    useState(false);

  // Approve / Reject / Close are shortcuts for Stage changes only — there is
  // no separate Application Status. They hide once a terminal Stage is set.
  const isTerminal =
    rec.stage === "Ready for Match" ||
    rec.stage === "Closed/Rejected";

  const handleApprove = () => {
    setStage("Ready for Match");
    toast.success("Application approved", {
      description: `${applicant.name} moved to Ready for Match.`,
    });
    setConfirmApprove(false);
  };

  const handleReasonConfirm = () => {
    if (!reasonModal) return;
    const finalReason =
      reason === "Other" ? otherReasonText || "Other" : reason;
    setStage("Closed/Rejected");
    if (reasonModal === "close") {
      toast("Application closed", {
        description: `Reason: ${finalReason}`,
      });
    } else {
      toast.error("Application rejected", {
        description: `Reason: ${finalReason}`,
      });
    }
    setReasonModal(null);
    setReason("");
    setOtherReasonText("");
  };

  // Manual-review checklist items (Background Check, Orientation).
  const setChecklistResult = (
    item: ChecklistItem,
    result: CheckResult,
  ) => {
    if (item.id !== "background" && item.id !== "orientation")
      return;
    if (result === "failed") {
      setAutoRejectItem(item);
      setAutoRejectConfirmed(false);
      return;
    }
    const id = item.id;
    const before = rec.checks[id].result;
    update((r) => ({
      ...r,
      checks: {
        ...r.checks,
        [id]: { result, date: formatDisplayDate(new Date()) },
      },
    }));
    // US 20273 T3: only when Completed Background Check becomes Passed.
    sendTutorChecklistEmails({
      itemId: id,
      before,
      after: result,
      to: { name: applicant.name, email: details.email },
      applicantId: applicant.id,
    }).forEach((email) => toast.info(tutorEmailToast(email)));
  };

  const confirmAutoReject = () => {
    const item = autoRejectItem;
    if (
      !item ||
      (item.id !== "background" && item.id !== "orientation")
    )
      return;
    const id = item.id;
    update((r) =>
      changeStage(
        {
          ...r,
          checks: {
            ...r.checks,
            [id]: {
              result: "failed",
              date: formatDisplayDate(new Date()),
            },
          },
        },
        "Closed/Rejected",
      ),
    );
    toast.error("Application auto-rejected", {
      description: `${item.label} failed — applicant has been notified.`,
    });
    setAutoRejectItem(null);
  };

  // Resends to the same reference record (no duplicate is created).
  const handleResendReference = (ref: ReferenceRecord) => {
    setResendingRefId(ref.id);
    setTimeout(() => {
      update((r) => ({
        ...r,
        references: r.references.map((x) =>
          x.id === ref.id
            ? { ...x, sentDate: formatDisplayDate(new Date()) }
            : x,
        ),
      }));
      setResendingRefId(null);
      // US 20273 (DEFAULT): Resend sends the same T1 Reference Request.
      const email = sendTutorReferenceRequestEmail({
        reference: ref,
        applicantName: applicant.name,
        applicantId: applicant.id,
      });
      toast.success("Reference request resent", {
        description: email
          ? tutorEmailToast(email)
          : `Email sent to ${ref.email}`,
      });
    }, 1000);
  };

  // Inactive moved to the Constituent record header (US 20273).
  const handleSave = () => {
    update((r) => ({ ...r, ...draft }));
    toast.success("Changes saved", {
      description: `${applicant.name}'s record has been updated.`,
    });
  };

  const reviewDocument = (
    id: string,
    status: "approved" | "rejected",
  ) => {
    const doc = documents.find((d) => d.id === id);
    update((r) => ({
      ...r,
      documents: r.documents.map((d) =>
        d.id === id
          ? {
              ...d,
              status,
              date: formatDisplayDate(new Date()),
            }
          : d,
      ),
    }));
    if (status === "approved")
      toast.success(`${doc?.name ?? "Document"} approved`);
    else toast.error(`${doc?.name ?? "Document"} rejected`);
  };

  const startEditingAvailability = () => {
    setAvailabilityDraft(rec.availability);
    setEditingAvailability(true);
  };
  const saveAvailability = () => {
    update((r) => ({ ...r, availability: availabilityDraft }));
    setEditingAvailability(false);
    toast.success("Availability saved");
  };
  const cancelAvailability = () => {
    setAvailabilityDraft(rec.availability);
    setEditingAvailability(false);
  };
  const toggleAvailabilityCell = (key: string) => {
    if (!editingAvailability) return;
    setAvailabilityDraft((prev) =>
      prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key],
    );
  };

  const refsSubmitted = referencesReceived(rec);
  const docsDone = documents.filter(
    (d) => d.status === "complete" || d.status === "approved",
  ).length;
  const readyForMatch = readinessPassed(applicant, rec);
  const availableForMatch = isAvailableForMatch(applicant, rec);
  const matchAvailabilityNote = availableForMatch
    ? "Available for Tutor Search."
    : rec.stage !== "Ready for Match"
      ? "Not available for Tutor Search — Stage must be Ready for Match."
      : rec.inactive
        ? "Not available for Tutor Search — tutor is Inactive."
        : "Not available for Tutor Search — every required item must pass.";

  const shownAvailability = editingAvailability
    ? availabilityDraft
    : rec.availability;
  const availCount = shownAvailability.length;

  return (
    <div
      // Embedded (US 20273): no full-height frame — only the content card.
      className={
        embeddedSection
          ? undefined
          : "h-full flex flex-col overflow-hidden"
      }
      style={
        embeddedSection
          ? undefined
          : { backgroundColor: "var(--slds-g-color-background-alt-2)" }
      }
    >
      {/* Header — SLDS v2 (breadcrumb, identity, actions, pipeline all in one block) */}
      {!embeddedSection && (
      <div
        className="px-6 py-4 shadow-sm shrink-0"
        style={{
          backgroundColor:
            "var(--slds-g-color-background-base)",
          borderBottom: BORDER,
        }}
      >
        <div
          className="flex items-center gap-2 text-[11px] mb-3"
          style={{ color: "var(--slds-g-color-text-weak)" }}
        >
          <span
            className="hover:text-[#014486] hover:underline cursor-pointer transition-colors"
            onClick={onBack}
          >
            Tutor
          </span>
          <ChevronRight className="h-3 w-3" />
          <span
            style={{
              color: "var(--slds-g-color-text-default)",
            }}
          >
            {applicant.name}
          </span>
        </div>

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4">
            <Avatar size="lg" className="shadow-sm">
              <AvatarFallback size="lg" color="primary">
                {applicant.initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-[20px] font-bold text-[var(--slds-g-color-text-default)]">
                  {applicant.name}
                </h1>
                <Badge
                  variant={
                    APPLICATION_STAGE_BADGE_VARIANT[rec.stage]
                  }
                >
                  {rec.stage}
                </Badge>
              </div>
              <div
                className="flex items-center gap-3 text-[13px] flex-wrap"
                style={{
                  color: "var(--slds-g-color-text-weak)",
                }}
              >
                <span className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 shrink-0" />{" "}
                  {applicant.role}
                </span>
                <span className="text-[#c9c7c5]">•</span>
                <span className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0" />{" "}
                  {applicant.phone}
                </span>
                <span className="text-[#c9c7c5]">•</span>
                <span className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0" />{" "}
                  {details.email}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 flex-wrap">
            <Select
              value={rec.stage}
              onValueChange={(v) => setStage(v as TutorStage)}
            >
              <SelectTrigger
                surface="base"
                className="h-9 rounded-full text-[13px] shadow-none w-[190px]"
                style={{ border: BORDER }}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TUTOR_STAGES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {!isTerminal && (
              <>
                <Button
                  variant="outline"
                  className="h-9 rounded-full text-[13px] shadow-none"
                  style={{
                    backgroundColor:
                      "var(--slds-g-color-background-base)",
                    border: BORDER,
                  }}
                  onClick={() => setReasonModal("close")}
                >
                  Close
                </Button>
                <Button
                  variant="outline"
                  className="h-9 rounded-full text-[13px] shadow-none"
                  style={{
                    color: "#c23934",
                    borderColor: "#c23934",
                  }}
                  onClick={() => setReasonModal("reject")}
                >
                  Reject
                </Button>
                <Button
                  className="h-9 rounded-full text-[13px] text-white shadow-none"
                  style={{
                    backgroundColor:
                      "var(--color-brand-primary)",
                  }}
                  onClick={() => setConfirmApprove(true)}
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  Approve
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <span
              className="text-[11px] font-bold uppercase tracking-wide"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              Tutor Pipeline
            </span>
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              Stage{" "}
              <span
                className="font-bold"
                style={{
                  color: "var(--slds-g-color-text-default)",
                }}
              >
                {stageIdx + 1}
              </span>{" "}
              of {TUTOR_STAGES.length}
            </span>
          </div>
          <Stepper
            variant="chevron"
            steps={TUTOR_STAGES.map((stage, idx) => ({
              label: stage,
              status:
                idx < stageIdx
                  ? "completed"
                  : idx === stageIdx
                    ? "current"
                    : "upcoming",
            }))}
          />
        </div>
      </div>
      )}

      {/* Content with left navigation */}
      <div
        className={
          embeddedSection ? undefined : "flex-1 overflow-y-auto"
        }
      >
        <div className={embeddedSection ? undefined : "flex h-full"}>
          {/* LEFT NAVIGATION */}
          {!embeddedSection && (
          <SideNav className="w-64 shrink-0 overflow-y-auto border-0 border-r">
            <div className="py-2">
              {TUTOR_RECORD_SECTIONS.map((tab) => (
                <SideNavItem
                  key={tab.id}
                  active={activeSection === tab.id}
                  onClick={() => navigateSection(tab.id)}
                >
                  {tab.label}
                </SideNavItem>
              ))}
            </div>
          </SideNav>
          )}

          {/* RIGHT CONTENT — single unified card */}
          <div
            className={
              embeddedSection
                ? undefined
                : "flex-1 overflow-y-auto p-3 sm:p-6 pb-14 sm:pb-16"
            }
          >
            <div
              className="overflow-hidden w-full"
              style={{
                border: BORDER,
                borderRadius:
                  "var(--slds-c-card-radius-border)",
                backgroundColor:
                  "var(--slds-g-color-background-base)",
              }}
            >
              {activeSection === "overview" && (
                <>
                  <Section title="Applicant Summary" first>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      <Field
                        label="Program"
                        value={applicant.program}
                      />
                      <Field
                        label="Campus"
                        value={applicant.campus}
                      />
                      <Field
                        label="Assigned Site"
                        value={applicant.site}
                      />
                      <Field
                        label="Weekly Availability"
                        value={
                          availableDays(rec.availability).join(
                            ", ",
                          ) || "—"
                        }
                      />
                      <div>
                        <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-1">
                          Coordinator
                        </p>
                        <Select
                          value={draft.coordinator}
                          onValueChange={(v) =>
                            setDraftField("coordinator", v)
                          }
                        >
                          <SelectTrigger
                            surface="base"
                            aria-label="Coordinator"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TUTOR_COORDINATORS.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Field
                        label="Submitted"
                        value={applicant.submitted}
                      />
                    </div>
                    <div
                      className="mt-4 pt-4 flex flex-wrap gap-8"
                      style={{ borderTop: BORDER }}
                    >
                      <div>
                        <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-2">
                          Sub-Program
                        </p>
                        <div className="flex items-center gap-1.5">
                          {TUTOR_SUB_PROGRAMS.map((sp) => {
                            const selected =
                              draft.subPrograms.includes(sp);
                            return (
                              <Badge
                                key={sp}
                                asChild
                                variant={
                                  selected
                                    ? "default"
                                    : "outline"
                                }
                              >
                                <button
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    toggleSubProgram(sp)
                                  }
                                  className="cursor-pointer transition-opacity hover:opacity-80"
                                >
                                  {sp}
                                </button>
                              </Badge>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-2">
                          PGC Training
                        </p>
                        <Badge
                          variant={PGC_BADGE_VARIANT[pgcStatus]}
                        >
                          {PGC_LABEL[pgcStatus]}
                        </Badge>
                      </div>
                      <div className="w-48">
                        <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-2">
                          Type
                        </p>
                        <Select
                          value={draft.type}
                          onValueChange={(v) =>
                            setDraftField(
                              "type",
                              v as TutorType,
                            )
                          }
                        >
                          <SelectTrigger
                            surface="base"
                            aria-label="Type"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TUTOR_TYPES.map((t) => (
                              <SelectItem key={t} value={t}>
                                {t}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </Section>

                  <Section title="Stage Timeline">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Stage</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Date of Change</TableHead>
                          <TableHead>Changed By</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rec.stageHistory.map((entry, n) => {
                          const current =
                            n === rec.stageHistory.length - 1;
                          return (
                            <TableRow
                              key={n}
                              hoverable={false}
                              aria-current={
                                current ? "step" : undefined
                              }
                              className={
                                current
                                  ? "bg-[var(--slds-g-color-background-alt-2)] font-medium"
                                  : undefined
                              }
                            >
                              <TableCell>
                                {entry.stage}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    current ? "info" : "neutral"
                                  }
                                >
                                  {current
                                    ? "Current"
                                    : "Completed"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {entry.date}
                              </TableCell>
                              <TableCell>
                                {entry.user}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </Section>

                  <Section title="Coordinator Notes">
                    <Textarea
                      size="md"
                      aria-label="Coordinator Notes"
                      value={draft.notes}
                      onChange={(e) =>
                        setDraftField("notes", e.target.value)
                      }
                      rows={4}
                    />
                  </Section>
                </>
              )}

              {activeSection === "application-details" && (
                <>
                  <Section title="Personal Information" first>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      {detailInput("legalFirstName", "Legal First Name", {
                        required: true,
                      })}
                      {detailInput("legalMiddleName", "Legal Middle Name")}
                      {detailInput("legalLastName", "Legal Last Name", {
                        required: true,
                      })}
                      <div>
                        <label
                          htmlFor="tutor-detail-dateOfBirth"
                          className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-1 block"
                        >
                          Date of Birth
                        </label>
                        <DateInput
                          id="tutor-detail-dateOfBirth"
                          value={detailDraft.dateOfBirth}
                          onChange={(v) => setDetail("dateOfBirth", v)}
                          aria-invalid={!!detailErrors.dateOfBirth}
                          aria-describedby={
                            detailErrors.dateOfBirth
                              ? "tutor-detail-dateOfBirth-error"
                              : undefined
                          }
                        />
                        <ErrMsg
                          id="tutor-detail-dateOfBirth"
                          msg={detailErrors.dateOfBirth}
                        />
                      </div>
                      {detailInput("email", "Email", {
                        required: true,
                        type: "email",
                      })}
                      {detailInput("preferredPhone", "Preferred Phone", {
                        phone: true,
                      })}
                      {detailInput("ssn", "Social Security Number", {
                        placeholder: "###-##-####",
                      })}
                    </div>
                  </Section>

                  <Section title="Address">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      {detailInput("streetAddress", "Street Address")}
                      {detailInput("city", "City")}
                      {detailInput("state", "State")}
                      {detailInput("zip", "ZIP Code")}
                    </div>
                  </Section>

                  <Section title="Program Preferences">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      <Field
                        label="Program"
                        value={applicant.program}
                      />
                      <Field
                        label="Preferred Campus"
                        value={applicant.campus}
                      />
                      {detailInput(
                        "anticipatedLengthOfService",
                        "Anticipated Length of Service",
                      )}
                      {detailInput(
                        "howDidYouHear",
                        "How did you hear about us?",
                      )}
                    </div>
                    <div className="mt-4">
                      {detailInput("daysAvailable", "Days Available", {
                        hint: "Separate days with commas.",
                      })}
                    </div>
                  </Section>

                  <Section title="About the Applicant">
                    <div className="space-y-4">
                      {detailInput(
                        "personalStrengths",
                        "Personal strengths",
                        { multiline: true },
                      )}
                      {detailInput(
                        "whyTutor",
                        "Why do you want to tutor?",
                        { multiline: true },
                      )}
                    </div>
                  </Section>

                  <Section title="Employment">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      {detailInput("employmentStatus", "Employment Status")}
                      {detailInput("currentEmployer", "Current Employer")}
                      {detailInput("jobTitle", "Job Title")}
                      {detailInput("profession", "Profession")}
                      {detailInput(
                        "lengthOfEmployment",
                        "Length of Employment",
                      )}
                      {detailInput(
                        "employerContact",
                        "Employer Contact Information",
                        { phone: true },
                      )}
                    </div>
                  </Section>

                  <Section title="Volunteer History">
                    {detailInput("volunteerHistory", "Volunteer History", {
                      multiline: true,
                    })}
                  </Section>

                  <Section title="Education & Academic Skills">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 mb-4">
                      {detailInput(
                        "highestEducation",
                        "Highest Level of Education",
                      )}
                      {detailInput("mathProficiency", "Math Proficiency")}
                      {detailInput(
                        "scienceProficiency",
                        "Science Proficiency",
                      )}
                    </div>
                    <div className="space-y-3">
                      {detailInput("subjectAreas", "Subject Areas", {
                        hint: "Separate subjects with commas.",
                      })}
                      {detailInput(
                        "preferredAgeGroups",
                        "Preferred Age Groups",
                        { hint: "Separate age groups with commas." },
                      )}
                      <div>
                        <p className="slds-form-label text-[var(--slds-g-color-text-weak)] mb-1.5">
                          Languages Fluent In
                        </p>
                        <LanguageProficiencyList
                          languages={details.languagesFluent}
                        />
                      </div>
                    </div>
                  </Section>

                  <Section title="Experience with Youth">
                    <div className="space-y-4">
                      {detailInput(
                        "positiveExperience",
                        "Describe a positive experience working with young people",
                        { multiline: true },
                      )}
                      {detailInput(
                        "handlingStruggles",
                        "How do you handle a student who is struggling or disengaged?",
                        { multiline: true },
                      )}
                    </div>
                  </Section>

                  <Section title="Background Disclosure">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      {detailInput(
                        "convictedOfCrime",
                        "Convicted of a crime?",
                      )}
                    </div>
                  </Section>
                </>
              )}

              {activeSection === "day-time" && (
                <Section
                  title="Availability Schedule"
                  first
                  action={
                    editingAvailability ? (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-full slds-text-3"
                          onClick={cancelAvailability}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="h-8 rounded-full slds-text-3 text-white"
                          style={{
                            backgroundColor:
                              "var(--color-brand-primary)",
                          }}
                          onClick={saveAvailability}
                        >
                          Save Changes
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full slds-text-3"
                        onClick={startEditingAvailability}
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                        Availability
                      </Button>
                    )
                  }
                >
                  <p className="slds-text-3 text-[var(--slds-g-color-text-weak)] -mt-2 mb-4">
                    Tutoring takes place Monday–Thursday at West
                    Loop 6:15–7:15 PM and at Walsh-Morgan Park
                    6:15–7:15 PM and 7:15–8:15 PM.
                  </p>
                  <p className="slds-text-3 text-[var(--slds-g-color-text-weak)] -mt-2 mb-4">
                    {availCount} of {AVAILABILITY_SLOT_COUNT}{" "}
                    slots selected
                  </p>
                  <div className="flex items-center gap-5 mb-4">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded"
                        style={{
                          backgroundColor:
                            "var(--slds-g-color-background-alt-2)",
                          border:
                            "1px solid var(--color-brand-primary)",
                        }}
                      />
                      <span className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                        Available
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded"
                        style={{
                          backgroundColor:
                            "var(--slds-g-color-background-base)",
                          border: BORDER,
                        }}
                      />
                      <span className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                        Unavailable
                      </span>
                    </div>
                  </div>
                  <div
                    className="overflow-x-auto rounded-lg"
                    style={{ border: BORDER }}
                  >
                    <Table style={{ minWidth: 560 }}>
                      <TableHeader>
                        <TableRow
                          className="hover:bg-transparent"
                          style={{
                            backgroundColor:
                              "var(--slds-g-color-background-alt)",
                          }}
                        >
                          <TableHead
                            rowSpan={2}
                            className="px-4"
                            style={{
                              color:
                                "var(--slds-g-color-text-weak)",
                              borderRight: BORDER,
                            }}
                          >
                            Day
                          </TableHead>
                          {AVAILABILITY_CAMPUSES.map((c) => (
                            <TableHead
                              key={c.campus}
                              colSpan={c.slots.length}
                              scope="colgroup"
                              className="text-center whitespace-nowrap"
                              style={{
                                color:
                                  "var(--slds-g-color-text-default)",
                                borderRight: BORDER,
                              }}
                            >
                              {c.label}
                            </TableHead>
                          ))}
                        </TableRow>
                        <TableRow
                          className="hover:bg-transparent"
                          style={{
                            backgroundColor:
                              "var(--slds-g-color-background-alt)",
                          }}
                        >
                          {AVAILABILITY_CAMPUSES.flatMap((c) =>
                            c.slots.map((slot) => (
                              <TableHead
                                key={`${c.campus}-${slot}`}
                                scope="col"
                                className="text-center whitespace-nowrap"
                                style={{
                                  color:
                                    "var(--slds-g-color-text-weak)",
                                  borderRight: BORDER,
                                }}
                              >
                                {slot}
                              </TableHead>
                            )),
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {AVAILABILITY_DAYS.map((day) => (
                          <TableRow key={day} hoverable={false}>
                            <TableCell
                              className="px-4 font-medium"
                              style={{
                                color:
                                  "var(--slds-g-color-text-default)",
                                borderRight: BORDER,
                              }}
                            >
                              {day}
                            </TableCell>
                            {AVAILABILITY_CAMPUSES.flatMap(
                              (c) =>
                                c.slots.map((slot) => {
                                  const key = availabilityKey(
                                    c.campus,
                                    day,
                                    slot,
                                  );
                                  const isAvail =
                                    shownAvailability.includes(
                                      key,
                                    );
                                  return (
                                    <TableCell
                                      key={key}
                                      className="text-center"
                                      style={{
                                        borderRight: BORDER,
                                      }}
                                    >
                                      <button
                                        type="button"
                                        aria-pressed={isAvail}
                                        aria-label={`${day}, ${c.label} ${slot}: ${isAvail ? "available" : "unavailable"}`}
                                        onClick={() =>
                                          toggleAvailabilityCell(
                                            key,
                                          )
                                        }
                                        disabled={
                                          !editingAvailability
                                        }
                                        className="w-8 h-8 rounded mx-auto block transition-colors"
                                        style={{
                                          backgroundColor:
                                            isAvail
                                              ? "var(--slds-g-color-background-alt-2)"
                                              : "var(--slds-g-color-background-base)",
                                          border: `1px solid ${isAvail ? "var(--color-brand-primary)" : "var(--slds-g-color-border-base-1)"}`,
                                          cursor:
                                            editingAvailability
                                              ? "pointer"
                                              : "default",
                                        }}
                                      >
                                        {isAvail && (
                                          <Check
                                            className="h-4 w-4 mx-auto"
                                            style={{
                                              color:
                                                "var(--color-brand-primary)",
                                            }}
                                          />
                                        )}
                                      </button>
                                    </TableCell>
                                  );
                                }),
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Section>
              )}

              {activeSection === "references" && (
                <>
                  <Section
                    title="Reference Contacts"
                    first
                    action={
                      <div className="flex items-center gap-2 w-40">
                        <Progress
                          value={
                            (refsSubmitted /
                              references.length) *
                            100
                          }
                          trackTone="neutral"
                          className="h-1.5"
                        />
                        <span className="slds-text-3 font-semibold text-[var(--color-brand-primary)] whitespace-nowrap">
                          {refsSubmitted}/{references.length}
                        </span>
                      </div>
                    }
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-4">
                      <Field
                        label="References Requested"
                        value={String(references.length)}
                      />
                      <Field
                        label="Responses Received"
                        value={String(refsSubmitted)}
                      />
                      <Field
                        label="Minimum Required"
                        value={String(REFERENCES_MINIMUM)}
                      />
                      <Field
                        label="Completion"
                        value={
                          refsSubmitted >= REFERENCES_MINIMUM
                            ? "Complete"
                            : `${REFERENCES_MINIMUM - refsSubmitted} more response${REFERENCES_MINIMUM - refsSubmitted > 1 ? "s" : ""} needed`
                        }
                      />
                    </div>
                  </Section>

                  {references.map((ref) => (
                    <div
                      key={ref.id}
                      className="p-6"
                      style={{ borderTop: BORDER }}
                    >
                      <div className="flex items-start justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-3">
                          <Avatar size="sm">
                            <AvatarFallback
                              size="sm"
                              color="primary"
                            >
                              {ref.name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="slds-text-5 font-semibold text-[var(--slds-g-color-text-default)]">
                                {ref.name}
                              </p>
                              <Badge
                                variant={
                                  ref.status === "submitted"
                                    ? "success"
                                    : "warning"
                                }
                              >
                                {ref.status === "submitted"
                                  ? "Response Received"
                                  : "Awaiting Response"}
                              </Badge>
                            </div>
                            <p className="slds-text-3 text-[var(--slds-g-color-text-weak)] mt-0.5">
                              {ref.relationship}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {ref.status === "submitted" && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 rounded-full slds-text-3"
                              onClick={() => setViewingRef(ref)}
                            >
                              View Response
                            </Button>
                          )}
                          {ref.status !== "submitted" && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 rounded-full slds-text-3"
                              disabled={
                                resendingRefId === ref.id
                              }
                              onClick={() =>
                                handleResendReference(ref)
                              }
                            >
                              <RotateCcw className="h-3 w-3" />
                              {resendingRefId === ref.id
                                ? "Sending…"
                                : "Resend Request"}
                            </Button>
                          )}
                        </div>
                      </div>
                      <div
                        className="flex items-center flex-wrap gap-x-6 gap-y-1 mt-3 pt-3"
                        style={{ borderTop: BORDER }}
                      >
                        <span className="flex items-center gap-1.5 slds-text-4 text-[var(--slds-g-color-text-weak)]">
                          <Mail className="h-3.5 w-3.5" />{" "}
                          {ref.email}
                        </span>
                        <span className="flex items-center gap-1.5 slds-text-4 text-[var(--slds-g-color-text-weak)]">
                          <Phone className="h-3.5 w-3.5" />{" "}
                          {ref.phone}
                        </span>
                        <span className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                          {ref.status === "submitted"
                            ? `Received ${ref.submittedDate ?? ref.sentDate}`
                            : `Request sent ${ref.sentDate}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {activeSection === "documents" && (
                <>
                  <Section
                    title="Application Consents & Documents"
                    first
                    action={
                      <div className="flex items-center gap-2 w-40">
                        <Progress
                          value={
                            (docsDone / documents.length) * 100
                          }
                          trackTone="neutral"
                          className="h-1.5"
                        />
                        <span className="slds-text-3 font-semibold text-[var(--color-brand-primary)] whitespace-nowrap">
                          {docsDone}/{documents.length}
                        </span>
                      </div>
                    }
                  >
                    <p className="slds-text-3 text-[var(--slds-g-color-text-weak)] mb-4">
                      {docsDone} of {documents.length} documents
                      complete or approved
                    </p>
                    <div
                      className="overflow-x-auto rounded-lg"
                      style={{ border: BORDER }}
                    >
                      <Table>
                        <TableHeader>
                          <TableRow
                            className="hover:bg-transparent"
                            style={{
                              backgroundColor:
                                "var(--slds-g-color-background-alt)",
                            }}
                          >
                            {[
                              "Document Name",
                              "Document Type",
                              "Category",
                              "Completion Date",
                              "Status",
                              "Actions",
                            ].map((h) => (
                              <TableHead
                                key={h}
                                className="px-4"
                                style={{
                                  color:
                                    "var(--slds-g-color-text-weak)",
                                }}
                              >
                                {h}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {documents.map((doc) => {
                            // Approve / Reject only while an uploaded
                            // document is waiting for staff validation.
                            const canReview =
                              doc.requiresApproval &&
                              doc.status === "pending-approval";
                            const hasFile = !!doc.fileLabel;
                            return (
                              <TableRow
                                key={doc.id}
                                hoverable={false}
                              >
                                <TableCell
                                  className="px-4"
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-default)",
                                  }}
                                >
                                  {doc.name}
                                  {doc.fileLabel && (
                                    <p className="slds-text-2 text-[var(--slds-g-color-text-weak)] mt-0.5 whitespace-normal">
                                      {doc.fileLabel}
                                    </p>
                                  )}
                                </TableCell>
                                <TableCell
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-weak)",
                                  }}
                                >
                                  {doc.type === "e-signature"
                                    ? "E-Signature"
                                    : "Upload"}
                                </TableCell>
                                <TableCell
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-weak)",
                                  }}
                                >
                                  {doc.category}
                                </TableCell>
                                <TableCell
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-weak)",
                                  }}
                                >
                                  {doc.date ?? "—"}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      DOC_STATUS_BADGE_VARIANT[
                                        doc.status
                                      ]
                                    }
                                  >
                                    {
                                      DOC_STATUS_LABEL[
                                        doc.status
                                      ]
                                    }
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                  {canReview ? (
                                    <div className="flex items-center gap-1.5 justify-end">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 rounded-full slds-text-2"
                                        onClick={() =>
                                          reviewDocument(
                                            doc.id,
                                            "approved",
                                          )
                                        }
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 rounded-full slds-text-2"
                                        style={{
                                          color: "#c23934",
                                          borderColor:
                                            "#c23934",
                                        }}
                                        onClick={() =>
                                          reviewDocument(
                                            doc.id,
                                            "rejected",
                                          )
                                        }
                                      >
                                        Reject
                                      </Button>
                                    </div>
                                  ) : hasFile ? (
                                    <button
                                      className="inline-flex items-center gap-1 slds-text-3"
                                      style={{
                                        color:
                                          "var(--color-brand-primary)",
                                      }}
                                      onClick={() =>
                                        toast.success(
                                          `Downloading ${doc.name}…`,
                                        )
                                      }
                                    >
                                      <Download className="h-3.5 w-3.5" />{" "}
                                      Download
                                    </button>
                                  ) : null}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </Section>
                </>
              )}

              {activeSection === "checklist" && (
                <>
                  <Section
                    title="Match Readiness"
                    first
                    action={
                      <Badge
                        variant={
                          readyForMatch ? "success" : "warning"
                        }
                        size="lg"
                      >
                        {readyForMatch
                          ? "Ready"
                          : "In Progress"}
                      </Badge>
                    }
                  >
                    <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                      Every required item must pass before this
                      applicant can be matched with a youth.
                    </p>
                    <p className="slds-text-3 text-[var(--slds-g-color-text-default)] mt-1">
                      {matchAvailabilityNote}
                    </p>
                  </Section>

                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="px-6 py-4 flex items-center justify-between flex-wrap gap-3"
                      style={{ borderTop: BORDER }}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="slds-text-5 font-medium text-[var(--slds-g-color-text-default)]">
                            {item.label}
                          </p>
                          <Badge variant="neutral">
                            Required
                          </Badge>
                        </div>
                        {item.info && (
                          <p className="slds-text-3 text-[var(--slds-g-color-text-weak)] mt-1">
                            {item.info}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.result === "passed"
                              ? "success"
                              : item.result === "failed"
                                ? "error"
                                : "warning"
                          }
                        >
                          {item.result === "passed"
                            ? "Passed"
                            : item.result === "failed"
                              ? "Failed"
                              : "Pending"}
                        </Badge>
                        {item.manual &&
                          item.result === "pending" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 rounded-full slds-text-2"
                                onClick={() =>
                                  setChecklistResult(
                                    item,
                                    "passed",
                                  )
                                }
                              >
                                Mark Passed
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 rounded-full slds-text-2"
                                style={{
                                  color: "#c23934",
                                  borderColor: "#c23934",
                                }}
                                onClick={() =>
                                  setChecklistResult(
                                    item,
                                    "failed",
                                  )
                                }
                              >
                                Mark Failed
                              </Button>
                            </>
                          )}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
            {activeSection === "overview" && (
              <div className="flex justify-end mt-4">
                <Button onClick={handleSave} disabled={!isDirty}>
                  Save
                </Button>
              </div>
            )}
            {activeSection === "application-details" && (
              <div className="flex justify-end mt-4">
                <Button onClick={saveDetails} disabled={!detailsDirty}>
                  Save
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Approve confirmation */}
      <AlertDialog
        open={confirmApprove}
        onOpenChange={setConfirmApprove}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Approve Application
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are about to approve {applicant.name}'s
              application. They will receive a confirmation
              email and be moved to the active volunteer roster.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction
              style={{
                backgroundColor: "var(--color-brand-primary)",
              }}
              onClick={handleApprove}
            >
              Approve
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Close / Reject reason modal */}
      <AlertDialog
        open={reasonModal !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReasonModal(null);
            setReason("");
            setOtherReasonText("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {reasonModal === "close"
                ? "Close Application"
                : "Reject Application"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {reasonModal === "close"
                ? "Select a reason for closing this application. The applicant will be notified by email."
                : "Select a reason for rejecting this application. The applicant will receive a formal rejection notice."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            {(reasonModal === "close"
              ? CLOSE_REASONS
              : REJECT_REASONS
            ).map((r) => (
              <label
                key={r}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <input
                  type="radio"
                  name="reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  style={{
                    accentColor: "var(--color-brand-primary)",
                  }}
                />
                <span className="slds-text-5 text-[var(--slds-g-color-text-default)]">
                  {r}
                </span>
              </label>
            ))}
            {reason === "Other" && (
              <Textarea
                size="md"
                value={otherReasonText}
                onChange={(e) =>
                  setOtherReasonText(e.target.value)
                }
                placeholder="Describe the reason…"
                rows={3}
                className="mt-2"
              />
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setReason("");
                setOtherReasonText("");
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!reason}
              style={{
                backgroundColor:
                  reasonModal === "reject"
                    ? "#c23934"
                    : undefined,
              }}
              onClick={handleReasonConfirm}
            >
              {reasonModal === "close"
                ? "Close Application"
                : "Reject Application"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Checklist auto-reject confirmation */}
      <AlertDialog
        open={autoRejectItem !== null}
        onOpenChange={(open) =>
          !open && setAutoRejectItem(null)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle
                className="h-5 w-5"
                style={{ color: "#c23934" }}
              />
              Auto-Reject Triggered
            </AlertDialogTitle>
            <AlertDialogDescription>
              Recording a Failed result for{" "}
              {autoRejectItem?.label} will automatically reject
              this application and notify the applicant. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-start gap-2.5 py-2 cursor-pointer">
            <Checkbox
              checked={autoRejectConfirmed}
              onCheckedChange={(v) =>
                setAutoRejectConfirmed(v === true)
              }
            />
            <span className="slds-text-4 text-[var(--slds-g-color-text-default)]">
              I confirm this result is accurate and understand
              the application will be rejected immediately.
            </span>
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!autoRejectConfirmed}
              style={{ backgroundColor: "#c23934" }}
              onClick={confirmAutoReject}
            >
              Confirm &amp; Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {leaveGuard}

      {/* Reference response viewer */}
      <AlertDialog
        open={viewingRef !== null}
        onOpenChange={(open) => !open && setViewingRef(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {viewingRef?.name}'s Response
            </AlertDialogTitle>
            <AlertDialogDescription>
              {viewingRef?.relationship} · Submitted{" "}
              {viewingRef?.submittedDate}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="slds-text-5 text-[var(--slds-g-color-text-default)] leading-relaxed py-2">
            {viewingRef?.notes}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
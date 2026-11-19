// Mentee Application Record Detail (User Story 20040). Looks like the
// Constituent record (OrganizationConstituentDetailPage), per the 20040
// feedback "look & feel needs to be like a constituent record": the same
// header (breadcrumb, person icon, status pill, Individual · role · Since),
// the same left menu (General group + items) and content laid out on the
// page, with the mentee's header items, stage Select and chevron pipeline
// Stepper added (as the Admissions constituent record shows its pipeline).
// Each section is always editable with a single Save at the bottom right;
// Save is enabled once something changes.
// Saved values go through ffMenteeStore, so they persist across refresh and
// show up on Mentee Search / Mentor Match.
// US 20040 layout: header (Name · Program · Sub-Program · Stage ·
// Coordinator · Inactive toggle); left nav General (the mentee's
// constituent views, as on a Community Care Member profile) · Mentee
// Referral (the shared US 20002 form) · Mentee Process · Intake – Guardian ·
// Intake – Youth.

import { useEffect, useState, type CSSProperties } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  User,
} from "@/app/lib/lucide-icons";
import { toast } from "sonner";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Checkbox } from "./ui/checkbox";
import { EmptyState } from "./ui/empty-state";
import { Stepper } from "./ui/stepper";
import { DateInput } from "./ui/date-input";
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
  type FFGridRow,
  type FFGuardianIntake,
  type FFYouthIntake,
  type FFMentee,
  type FFMenteeStage,
  type FFReferralRecord,
  type FFSubProgramme,
  FF_AVAILABILITY_DAYS,
  FF_AVAILABILITY_TIMES,
  FF_MENTEE_STAGES,
  FF_MENTEE_STAGE_BADGE_VARIANT,
  FF_TRANSPORTATION_OPTIONS,
  REFERRER_ROLES,
  SUB_PROGRAMMES,
  SUB_PROGRAMME_BADGE_VARIANT,
  ffAvailabilityKey,
} from "../data/mockFriendsFirstData";
import {
  getFFMentee,
  getFFReferral,
  isFFStoreUnreadable,
  listFFReferrals,
  setFFMenteeStage,
  updateFFMentee,
  updateFFReferralAnswers,
  useFFMentee,
} from "../data/ffMenteeStore";
import { formatPhone, isCompletePhone } from "../lib/phone";
import {
  GUARDIAN_GROUPS,
  YOUTH_GROUPS,
  type Grids,
  type QGroup,
  documentCompletion,
  enteredRows,
  isCurrentTransportation,
  normalizeGuardianIntake,
  normalizeYouthIntake,
  parseCalendarDate,
  questionnaireCompletion,
  validateQuestionnaire,
} from "../data/ffMenteeIntake";
import {
  validateReferral,
  type RefError,
  type RefTab,
} from "../data/ffReferralDefinitions";
import {
  FF_REFERRAL_PERSONAS,
  canEditStaffObservations,
} from "../data/ffReferralPermissions";
import { CONSTITUENTS } from "../data/mockConstituents";
import {
  GroupSection,
  IntakeQuestionnaire,
  QuestionLabel,
  focusFirstError,
} from "./ff-mentee/IntakeQuestionnaire";
import { IntakeConnections } from "./ff-mentee/IntakeConnections";
import { MenteeInactiveToggle } from "./ff-mentee/MenteeInactiveToggle";
import { MenteeDocumentChecklist } from "./ff-mentee/MenteeDocumentChecklist";
import {
  MenteeReferralFields,
  REFERRAL_FAILURE_TEXT,
  referralFormOf,
  useFocusAfterRender,
  type ReferralFormValues,
} from "./ff-mentee/MenteeReferralFields";
import {
  OrgConnectionsView,
  OrgConstituentRolesView,
  OrgRelationshipsView,
  OrgconstituentDetailsView,
  mentorContactSeed,
} from "./pages/OrganizationConstituentDetailPage";
import { ConstituentContactView } from "./admissions/ConstituentContactView";
import { DocumentsSection } from "./admissions/DocumentsSection";

const BORDER = "1px solid var(--slds-g-color-border-base-1)";
/** Bordered white card, as the Constituent record uses for its sections. */
const CARD: CSSProperties = {
  border: BORDER,
  borderRadius: "var(--slds-c-card-radius-border)",
  backgroundColor: "var(--slds-g-color-background-base)",
};
/** "•" separator colour in the header meta rows (constituent style). */
const SEP: CSSProperties = {
  color: "var(--slds-g-color-neutral-base-60)",
};
/** Left-menu top-level item / group button, as on the Constituent record. */
const navItemCls = (active: boolean) =>
  `w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-[13px] font-medium rounded transition-colors ${
    active
      ? "bg-[var(--color-brand-primary)] text-white"
      : "text-[var(--slds-g-color-text-default)] hover:bg-[var(--slds-g-color-background-row-hover)]"
  }`;

/** General: the constituent views a Community Care Member profile shows. */
const GENERAL_VIEWS = [
  { id: "details", label: "Constituent Details" },
  { id: "contact", label: "Contact" },
  { id: "roles", label: "Constituent Roles" },
  { id: "relationships", label: "Relationships" },
  { id: "connections", label: "Connections" },
  { id: "documents", label: "Documents" },
] as const;
type GeneralViewId = (typeof GENERAL_VIEWS)[number]["id"];

const SECTION_TABS = [
  { id: "referral", label: "Mentee Referral" },
  { id: "process", label: "Mentee Process" },
  { id: "guardian", label: "Intake – Guardian" },
  { id: "youth", label: "Intake – Youth" },
] as const;
type SectionId =
  | "general"
  | (typeof SECTION_TABS)[number]["id"];

/** Referral edits run as Friends First staff, as in the referral modal. */
const REFERRAL_ACTOR = FF_REFERRAL_PERSONAS["ff-staff"];

const REQUIRED = "Required";

// ─── Field helpers (same treatment as the record pages and the
// Mentee Referral form) ─────────────────────────────────────────────────────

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
      className="block mb-1.5 text-[11px] font-semibold uppercase tracking-wide"
      style={{ color: "var(--slds-g-color-text-weak)" }}
    >
      {children}
      {required && <span className="text-red-600">*</span>}
    </label>
  );
}

export function ErrMsg({
  id,
  msg,
}: {
  id?: string;
  msg?: string;
}) {
  if (!msg) return null;
  return (
    <p
      id={id ? `${id}-error` : undefined}
      style={{
        fontSize: "11px",
        color: "#c23934",
        marginTop: "2px",
      }}
    >
      {msg}
    </p>
  );
}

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

const selectTriggerCls = "h-9 w-full slds-text-4";
const inputCls = "h-9 text-[13px]";

function PicklistField({
  id,
  label,
  required,
  value,
  options,
  onChange,
  error,
}: {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <div>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          surface="base"
          id={id}
          className={selectTriggerCls}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder="Please Select" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ErrMsg id={id} msg={error} />
    </div>
  );
}

// ─── Drafts ──────────────────────────────────────────────────────────────────

interface ProcessDraft {
  programme: FFSubProgramme | "";
  transportation: string;
  referralId: string;
  /** "Notes" (optional) — the existing `notes` field (empty for new
   *  referrals); it was the earlier "Comments". */
  notes: string;
  /** Schedule Intake "Comments" (optional, US 20040). */
  intakeComments: string;
}
const processDraft = (m: FFMentee): ProcessDraft => ({
  programme: m.programme,
  // A value from the earlier option list shows blank (must be re-picked);
  // the saved value is only replaced when the section is saved.
  transportation: isCurrentTransportation(m.transportation)
    ? m.transportation
    : "",
  referralId: m.referralId ?? "",
  notes: m.notes,
  intakeComments: m.intakeComments ?? "",
});

const referralLabel = (rf: FFReferralRecord) =>
  `${rf.callerName || rf.candidateName || rf.id} (${rf.referrerRole || "Relationship not recorded"}) — ${rf.referralDate || rf.submittedDate || "No date"}`;

/**
 * Saved guardian intake with safe defaults. For a mentee with no saved
 * guardian intake whose linked referral came from a Parent / Guardian, the
 * referrer's name pre-fills Guardian Name in the draft only — a saved
 * intake is never overwritten by the referral.
 */
const guardianDraft = (
  m: FFMentee,
  referral?: FFReferralRecord,
): FFGuardianIntake => {
  const g = normalizeGuardianIntake(m.guardianIntake);
  if (
    !m.guardianIntake &&
    referral?.referrerRole === "Parent / Guardian" &&
    referral.callerName
  )
    g.guardianName = referral.callerName;
  return g;
};

interface YouthDraft {
  youthName: string;
  dob: string;
  intake: FFYouthIntake;
}
// Youth Name and DOB are the mentee's own name/DOB — one source of truth,
// so the header, Mentee Search and the intake never disagree.
const youthDraft = (m: FFMentee): YouthDraft => ({
  youthName: m.name,
  dob: m.dob,
  intake: normalizeYouthIntake(m.youthIntake),
});

type ErrorMap = Record<string, string>;

const isBlank = (v: string) => !v.trim();
const isEmail = (v: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Drops grid rows the user left completely empty. */
function cleanGrids(groups: QGroup[], grids: Grids): Grids {
  const out: Grids = { ...grids };
  for (const g of groups)
    for (const it of g.items)
      if (it.kind === "grid" && out[it.key])
        out[it.key] = enteredRows(out[it.key], it);
  return out;
}

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Success only after a successful save; otherwise an accurate error. */
function savedToast(ok: boolean, title: string) {
  if (ok) toast.success(title);
  else
    toast.error(`${title.replace(/ saved$/, "")} not saved`, {
      description:
        "The change could not be saved (browser storage is unavailable or its saved data can't be read), so nothing was changed. Your entries are still on screen — try again.",
    });
  return ok;
}

// ─── Component ───────────────────────────────────────────────────────────────

interface Props {
  menteeId: string;
  onBack: () => void;
}

export function FriendsFirstMenteeRecord({
  menteeId,
  onBack,
}: Props) {
  const mentee = useFFMentee(menteeId)!;
  const [activeSection, setActiveSection] =
    useState<SectionId>("process");
  const [generalView, setGeneralView] =
    useState<GeneralViewId>("details");
  // Expanded by default, as on the Constituent record.
  const [generalExpanded, setGeneralExpanded] = useState(true);
  const stageIdx = FF_MENTEE_STAGES.indexOf(mentee.stage);
  // Referral Source lookup options: every saved Mentee Referral record.
  const referrals = listFFReferrals();
  const linkedReferral = getFFReferral(mentee.referralId);
  // The mentee's own Constituent record (created when its referral was
  // submitted); older mock mentees have none.
  const constituent = CONSTITUENTS.find(
    (c) => c.ffMenteeId === mentee.id,
  );
  // Header status pill: the Inactive toggle replaces "Active" with a grey
  // "Inactive" here (the Friends First flag; the constituent's own status
  // is not changed).
  const statusLabel = mentee.inactive
    ? "Inactive"
    : constituent?.status;

  // ── Mentee Referral (US 20040) ──
  // Draft kept here (not in a child) so switching sections keeps it; it is
  // re-read when a different referral becomes linked.
  const canStaff = canEditStaffObservations(REFERRAL_ACTOR);
  const [refFor, setRefFor] = useState(linkedReferral?.id ?? null);
  const [refForm, setRefForm] = useState<ReferralFormValues | null>(
    () => (linkedReferral ? referralFormOf(linkedReferral) : null),
  );
  const [refErrors, setRefErrors] = useState<RefError[]>([]);
  const [refTab, setRefTab] = useState<RefTab>("general");
  const focusRefField = useFocusAfterRender(refTab);
  if ((linkedReferral?.id ?? null) !== refFor) {
    setRefFor(linkedReferral?.id ?? null);
    setRefForm(
      linkedReferral ? referralFormOf(linkedReferral) : null,
    );
    setRefErrors([]);
  }
  const refDirty =
    !!refForm &&
    !!linkedReferral &&
    JSON.stringify(refForm) !==
      JSON.stringify(referralFormOf(linkedReferral));
  const selectRefError = (e: RefError) => {
    if (e.tab) setRefTab(e.tab);
    focusRefField(e.id);
  };
  const showRefErrors = (es: RefError[]) => {
    setRefErrors(es);
    selectRefError(es[0]);
  };

  // Each section keeps its own draft, so switching tabs never clears
  // unsaved edits and saving one section never resets another.
  const [process, setProcess] = useState(() =>
    processDraft(mentee),
  );
  const [processErrors, setProcessErrors] = useState<ErrorMap>(
    {},
  );

  const [guardian, setGuardian] = useState(() =>
    guardianDraft(mentee, linkedReferral),
  );
  const [guardianErrors, setGuardianErrors] =
    useState<ErrorMap>({});

  const [youth, setYouth] = useState(() => youthDraft(mentee));
  const [youthErrors, setYouthErrors] = useState<ErrorMap>({});

  // A saved Sub-Program change hides/shows questions: clear errors that may
  // now belong to hidden fields (their answers are kept).
  useEffect(() => {
    setGuardianErrors({});
    setYouthErrors({});
  }, [mentee.programme]);

  const changeStage = (stage: FFMenteeStage) => {
    const result = setFFMenteeStage(mentee.id, stage);
    if (!result.ok) {
      toast.error("Pipeline stage not saved", {
        description:
          result.reason === "storage"
            ? "The change could not be saved, so the stage and Promotion Date were left as they were."
            : "This mentee record could not be found.",
      });
      return;
    }
    if (!result.changed) return;
    toast.success("Pipeline stage updated", {
      description: `${mentee.name} is now "${stage}".`,
    });
  };

  // ── Mentee Referral ──
  // Same mandatory checks as Submit; the referral keeps its status. A
  // changed Mentee Name / Birthdate / Sex also updates the mentee and its
  // constituent (in the store, same write).
  const saveReferral = () => {
    if (!refForm || !linkedReferral) return;
    const es = validateReferral(refForm, canStaff);
    if (es.length) return showRefErrors(es);
    const before = { name: mentee.name, dob: mentee.dob };
    const res = updateFFReferralAnswers(
      { id: linkedReferral.id, ...refForm },
      REFERRAL_ACTOR,
    );
    if (!res.ok) {
      if (res.errors?.length) return showRefErrors(res.errors);
      toast.error("Mentee referral not saved", {
        description: REFERRAL_FAILURE_TEXT[res.reason],
      });
      return;
    }
    setRefErrors([]);
    setRefForm(referralFormOf(res.referral));
    // Youth Name / DOB on Intake – Youth show the mentee's own name and DOB:
    // follow the new values unless they have unsaved edits there.
    const after = getFFMentee(mentee.id);
    if (after)
      setYouth((y) => ({
        ...y,
        youthName:
          y.youthName === before.name ? after.name : y.youthName,
        dob: y.dob === before.dob ? after.dob : y.dob,
      }));
    toast.success("Mentee referral saved");
  };

  // ── Mentee Process ──
  const saveProcess = () => {
    const e: ErrorMap = {};
    if (!process.programme) e["mp-subprogram"] = REQUIRED;
    if (!process.transportation)
      e["mp-transportation"] = REQUIRED;
    setProcessErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return;
    }
    const ok = updateFFMentee(mentee.id, (m) => ({
      ...m,
      programme: process.programme as FFSubProgramme,
      transportation: process.transportation,
      referralId: process.referralId || null,
      notes: process.notes.trim(),
      intakeComments: process.intakeComments.trim(),
    }));
    savedToast(ok, "Mentee process saved");
  };
  const processDirty =
    JSON.stringify(process) !==
    JSON.stringify(processDraft(mentee));

  // ── Guardian intake ──
  const setG = <K extends keyof FFGuardianIntake>(
    k: K,
    v: FFGuardianIntake[K],
  ) => setGuardian((g) => ({ ...g, [k]: v }));
  const setAddr = (
    k: keyof FFGuardianIntake["address"],
    v: string,
  ) =>
    setGuardian((g) => ({
      ...g,
      address: { ...g.address, [k]: v },
    }));
  const toggleAvailability = (key: string) =>
    setGuardian((g) => ({
      ...g,
      youthAvailability: g.youthAvailability.includes(key)
        ? g.youthAvailability.filter((k) => k !== key)
        : [...g.youthAvailability, key],
    }));

  const saveGuardian = () => {
    const e: ErrorMap = {};
    if (isBlank(guardian.guardianName)) e["gi-name"] = REQUIRED;
    if (isBlank(guardian.phone)) e["gi-phone"] = REQUIRED;
    else if (!isCompletePhone(guardian.phone))
      e["gi-phone"] = "Enter a 10-digit phone number";
    if (isBlank(guardian.email)) e["gi-email"] = REQUIRED;
    else if (!isEmail(guardian.email))
      e["gi-email"] = "Enter a valid email address";
    if (isBlank(guardian.address.street))
      e["gi-street"] = REQUIRED;
    if (isBlank(guardian.address.city)) e["gi-city"] = REQUIRED;
    if (isBlank(guardian.address.state))
      e["gi-state"] = REQUIRED;
    if (isBlank(guardian.address.zip)) e["gi-zip"] = REQUIRED;
    Object.assign(
      e,
      validateQuestionnaire(
        GUARDIAN_GROUPS,
        guardian.answers ?? {},
        guardian.grids ?? {},
        mentee.programme,
      ),
    );
    setGuardianErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return;
    }
    const cleaned: FFGuardianIntake = {
      ...guardian,
      grids: cleanGrids(GUARDIAN_GROUPS, guardian.grids ?? {}),
    };
    const ok = updateFFMentee(mentee.id, (m) => ({
      ...m,
      guardianIntake: cleaned,
    }));
    // The draft is replaced by the cleaned copy only once it is saved; after
    // a failed save the user's entries stay exactly as typed for a retry.
    if (savedToast(ok, "Guardian intake saved"))
      setGuardian(cleaned);
  };
  const guardianDirty =
    JSON.stringify(guardian) !==
    JSON.stringify(
      normalizeGuardianIntake(mentee.guardianIntake),
    );

  // ── Youth intake ──
  const setYouthAnswer = (key: string, v: string) =>
    setYouth((y) => ({
      ...y,
      intake: {
        ...y.intake,
        answers: { ...(y.intake.answers ?? {}), [key]: v },
      },
    }));
  const setYouthGrid = (key: string, rows: FFGridRow[]) =>
    setYouth((y) => ({
      ...y,
      intake: {
        ...y.intake,
        grids: { ...(y.intake.grids ?? {}), [key]: rows },
      },
    }));

  const saveYouth = () => {
    const e: ErrorMap = {};
    if (isBlank(youth.youthName)) e["yi-name"] = REQUIRED;
    if (isBlank(youth.dob)) e["yi-dob"] = REQUIRED;
    else if (!parseCalendarDate(youth.dob))
      e["yi-dob"] = "Enter a valid date (MM/DD/YYYY)";
    Object.assign(
      e,
      validateQuestionnaire(
        YOUTH_GROUPS,
        youth.intake.answers ?? {},
        youth.intake.grids ?? {},
        mentee.programme,
      ),
    );
    setYouthErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return;
    }
    const intake: FFYouthIntake = {
      ...youth.intake,
      grids: cleanGrids(YOUTH_GROUPS, youth.intake.grids ?? {}),
    };
    const ok = updateFFMentee(mentee.id, (m) => ({
      ...m,
      name: youth.youthName.trim(),
      initials: initialsOf(youth.youthName),
      dob: youth.dob,
      youthIntake: intake,
    }));
    if (savedToast(ok, "Youth intake saved"))
      setYouth((y) => ({ ...y, intake }));
  };
  const youthDirty =
    JSON.stringify(youth) !==
    JSON.stringify(youthDraft(mentee));

  // Completion from the saved record only (drafts don't count).
  const guardianDone = questionnaireCompletion(
    GUARDIAN_GROUPS,
    mentee.guardianIntake?.answers ?? {},
    mentee.guardianIntake?.grids ?? {},
    mentee.programme,
  );
  const youthDone = questionnaireCompletion(
    YOUTH_GROUPS,
    mentee.youthIntake?.answers ?? {},
    mentee.youthIntake?.grids ?? {},
    mentee.programme,
  );
  const docsDone = documentCompletion(
    mentee.documents,
    mentee.programme,
  );

  const legacyGuardian = [
    ["Why mentoring is being sought", guardian.whyMentoring],
    ["Concerns or expectations", guardian.concernsExpectations],
  ].filter(([, v]) => v.trim());
  const legacyYouth = [
    ["Educational history", youth.intake.educationHistory],
    ["Interests and hobbies", youth.intake.interestsHobbies],
    [
      "Structure and boundaries",
      youth.intake.structureBoundaries,
    ],
    [
      "Special needs or accommodations",
      youth.intake.specialNeeds,
    ],
  ].filter(([, v]) => v.trim());

  const err = (map: ErrorMap, id: string) => ({
    "aria-invalid": !!map[id],
    "aria-describedby": map[id] ? `${id}-error` : undefined,
  });

  const renderGuardianSpecial = (kind: string) =>
    kind === "guardianContact" ? (
      <div className="space-y-4">
        <p
          className="text-[13px] font-semibold"
          style={{ color: "var(--slds-g-color-text-default)" }}
        >
          Guardian Contact Information
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="gi-name" required>
              Name
            </FieldLabel>
            <Input
              surface="base"
              id="gi-name"
              className={inputCls}
              value={guardian.guardianName}
              {...err(guardianErrors, "gi-name")}
              onChange={(e) =>
                setG("guardianName", e.target.value)
              }
            />
            <ErrMsg
              id="gi-name"
              msg={guardianErrors["gi-name"]}
            />
          </div>
          <PicklistField
            id="gi-relationship"
            label="Guardian's Relationship to Youth"
            value={guardian.relationship}
            options={REFERRER_ROLES}
            onChange={(v) => setG("relationship", v)}
          />
          <div>
            <FieldLabel htmlFor="gi-phone" required>
              Phone
            </FieldLabel>
            <Input
              surface="base"
              id="gi-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="(555) 555-5555"
              className={inputCls}
              value={guardian.phone}
              {...err(guardianErrors, "gi-phone")}
              onChange={(e) =>
                setG("phone", formatPhone(e.target.value))
              }
            />
            <ErrMsg
              id="gi-phone"
              msg={guardianErrors["gi-phone"]}
            />
          </div>
          <div>
            <FieldLabel htmlFor="gi-email" required>
              Email
            </FieldLabel>
            <Input
              surface="base"
              id="gi-email"
              type="email"
              className={inputCls}
              value={guardian.email}
              {...err(guardianErrors, "gi-email")}
              onChange={(e) => setG("email", e.target.value)}
            />
            <ErrMsg
              id="gi-email"
              msg={guardianErrors["gi-email"]}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="gi-street" required>
              Street Address
            </FieldLabel>
            <Input
              surface="base"
              id="gi-street"
              className={inputCls}
              value={guardian.address.street}
              {...err(guardianErrors, "gi-street")}
              onChange={(e) =>
                setAddr("street", e.target.value)
              }
            />
            <ErrMsg
              id="gi-street"
              msg={guardianErrors["gi-street"]}
            />
          </div>
          <div>
            <FieldLabel htmlFor="gi-city" required>
              City
            </FieldLabel>
            <Input
              surface="base"
              id="gi-city"
              className={inputCls}
              value={guardian.address.city}
              {...err(guardianErrors, "gi-city")}
              onChange={(e) => setAddr("city", e.target.value)}
            />
            <ErrMsg
              id="gi-city"
              msg={guardianErrors["gi-city"]}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="gi-state" required>
                State
              </FieldLabel>
              <Input
                surface="base"
                id="gi-state"
                className={inputCls}
                maxLength={2}
                value={guardian.address.state}
                {...err(guardianErrors, "gi-state")}
                onChange={(e) =>
                  setAddr("state", e.target.value.toUpperCase())
                }
              />
              <ErrMsg
                id="gi-state"
                msg={guardianErrors["gi-state"]}
              />
            </div>
            <div>
              <FieldLabel htmlFor="gi-zip" required>
                ZIP
              </FieldLabel>
              <Input
                surface="base"
                id="gi-zip"
                inputMode="numeric"
                maxLength={5}
                className={inputCls}
                value={guardian.address.zip}
                {...err(guardianErrors, "gi-zip")}
                onChange={(e) =>
                  setAddr(
                    "zip",
                    e.target.value.replace(/\D/g, ""),
                  )
                }
              />
              <ErrMsg
                id="gi-zip"
                msg={guardianErrors["gi-zip"]}
              />
            </div>
          </div>
        </div>
      </div>
    ) : kind === "availabilityGrid" ? (
      <div>
        <QuestionLabel>
          Typical weekly availability (optional)
        </QuestionLabel>
        <AvailabilityGrid
          selected={guardian.youthAvailability}
          onToggle={toggleAvailability}
        />
      </div>
    ) : null;

  const completionNote = (
    label: string,
    c: { done: number; total: number; pending?: string[] },
    noun = "mandatory items",
  ) => {
    const pending = c.pending ?? [];
    return (
      <p
        className="text-[13px]"
        style={{ color: "var(--slds-g-color-text-weak)" }}
      >
        {label}: {c.done} of {c.total} {noun} complete (saved,{" "}
        {mentee.programme})
        {pending.length
          ? ` — not complete: ${pending.length} mandatory requirement${pending.length > 1 ? "s" : ""} pending configuration (${pending.join(", ")}).`
          : c.done === c.total
            ? " — complete."
            : "."}
      </p>
    );
  };

  const LegacyBlock = ({ rows }: { rows: string[][] }) =>
    rows.length ? (
      <GroupSection title="Earlier Intake Responses">
        <p
          className="mb-3 text-[13px]"
          style={{ color: "var(--slds-g-color-text-weak)" }}
        >
          Recorded on the earlier summary form. Kept for
          reference; they are not copied into the questions
          above.
        </p>
        <dl className="space-y-3">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt
                className="text-[13px] font-medium"
                style={{
                  color: "var(--slds-g-color-text-default)",
                }}
              >
                {label}
              </dt>
              <dd
                className="text-[13px] whitespace-pre-wrap"
                style={{
                  color: "var(--slds-g-color-text-default)",
                }}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </GroupSection>
    ) : null;

  // One announcement per failed save (role="alert"); the individual field
  // errors are not live regions, so they don't all announce at once.
  // Called as a function (not a component) so the alert node is stable
  // across re-renders and doesn't re-announce on every keystroke.
  const saveBar = ({
    onSave,
    dirty,
    errors,
  }: {
    onSave: () => void;
    dirty: boolean;
    errors: ErrorMap;
  }) => {
    const n = Object.keys(errors).length;
    return (
      <div
        className="flex items-center justify-end gap-3 px-6 py-4 flex-wrap"
        style={{ borderTop: BORDER }}
      >
        <p
          role="alert"
          className="text-[13px]"
          style={{ color: "#c23934" }}
        >
          {n
            ? `Not saved: ${n} field${n > 1 ? "s need" : " needs"} attention. Focus moved to the first one.`
            : ""}
        </p>
        <Button onClick={onSave} disabled={!dirty}>
          Save
        </Button>
      </div>
    );
  };

  return (
    <div
      className="h-full flex flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--slds-g-color-background-alt-2)",
      }}
    >
      {/* Header — same look as the Constituent record's header. */}
      <div
        className="px-6 py-4 shadow-sm shrink-0"
        style={{
          backgroundColor:
            "var(--slds-g-color-background-base)",
          borderBottom: BORDER,
        }}
      >
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-[14px] mb-3"
          style={{ color: "var(--slds-g-color-text-weak)" }}
        >
          <button
            type="button"
            className="hover:text-[var(--color-link-blue)] hover:underline focus-visible:underline outline-none transition-colors"
            onClick={onBack}
          >
            Mentee Search
          </button>
          <ChevronRight className="h-3 w-3" aria-hidden="true" />
          <span
            className="font-medium"
            aria-current="page"
            style={{
              color: "var(--slds-g-color-text-default)",
            }}
          >
            {mentee.name}
          </span>
        </nav>

        {/* Wide screens: identity left, controls right. Narrower:
            controls drop below the identity as one row. */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className="h-12 w-12 rounded-full flex items-center justify-center text-white shadow-sm shrink-0"
              style={{
                backgroundColor: "var(--color-brand-primary)",
              }}
            >
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              {/* Name + one status pill: grey "Inactive" while the
                  Inactive toggle is on, otherwise the constituent's
                  status (green when Active). */}
              <div className="flex items-center gap-3 mb-1 flex-wrap">
                <h1 className="text-[20px] font-bold text-[var(--slds-g-color-text-default)]">
                  {mentee.name}
                </h1>
                {statusLabel && (
                  <Badge
                    variant={
                      statusLabel === "Active"
                        ? "success"
                        : "neutral"
                    }
                    bordered
                    className="gap-1.5 font-semibold"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {statusLabel}
                  </Badge>
                )}
              </div>
              {/* Constituent meta row: Individual · role · Since. */}
              {constituent && (
                <div
                  className="flex items-center gap-2 text-[13px] flex-wrap"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  <User
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[var(--slds-g-color-text-default)]">
                    {constituent.type}
                  </span>
                  <span style={SEP}>•</span>
                  <Badge
                    variant="outline"
                    className="font-medium text-[11px] text-[var(--slds-g-color-text-default)]"
                  >
                    {constituent.role}
                  </Badge>
                  {constituent.startDate && (
                    <>
                      <span style={SEP}>•</span>
                      <span>Since {constituent.startDate}</span>
                    </>
                  )}
                </div>
              )}
              {/* Mentee header items (US 20040). */}
              <div
                className="flex items-center gap-2 text-[13px] flex-wrap mt-1"
                style={{
                  color: "var(--slds-g-color-text-weak)",
                }}
              >
                <span>Program: Friends First</span>
                <span style={SEP}>•</span>
                <span className="flex items-center gap-1.5">
                  Sub-Program:
                  <Badge
                    variant={
                      SUB_PROGRAMME_BADGE_VARIANT[
                        mentee.programme
                      ]
                    }
                  >
                    {mentee.programme}
                  </Badge>
                </span>
                <span style={SEP}>•</span>
                <span className="flex items-center gap-1.5">
                  Stage:
                  <Badge
                    variant={
                      FF_MENTEE_STAGE_BADGE_VARIANT[mentee.stage]
                    }
                  >
                    {mentee.stage}
                  </Badge>
                </span>
                <span style={SEP}>•</span>
                <span>
                  Coordinator: {mentee.coordinator || "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Stage + Inactive: stacked in a fixed-width column on wide
              screens; side by side under the identity when narrower. */}
          <div className="flex flex-col sm:flex-row lg:flex-col sm:items-start gap-3 sm:gap-6 lg:gap-3 shrink-0 lg:w-[260px]">
            <Select
              value={mentee.stage}
              onValueChange={(v) =>
                changeStage(v as FFMenteeStage)
              }
            >
              <SelectTrigger
                surface="base"
                className="h-9 rounded-full text-[13px] shadow-none w-full sm:w-[220px] lg:w-full shrink-0"
                style={{ border: BORDER }}
                aria-label="Pipeline stage"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FF_MENTEE_STAGES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Inactive (US 20040): moved here from Mentee Process as-is;
                it never changes the stage. */}
            <div className="min-w-0 sm:max-w-[320px] lg:max-w-none">
              <MenteeInactiveToggle mentee={mentee} />
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <span
              className="text-[11px] font-bold uppercase tracking-wide"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              Mentee Pipeline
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
              of {FF_MENTEE_STAGES.length}
            </span>
          </div>
          <Stepper
            variant="chevron"
            steps={FF_MENTEE_STAGES.map((stage, idx) => ({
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

      {/* Content with left navigation */}
      <div className="flex-1 overflow-y-auto">
        <div className="flex h-full">
          {/* Left menu — same look as the Constituent record's. */}
          <nav
            aria-label="Mentee record sections"
            className="w-52 lg:w-64 border-r overflow-y-auto shrink-0"
            style={{
              borderColor: "var(--slds-g-color-border-base-1)",
              backgroundColor:
                "var(--slds-g-color-background-alt)",
            }}
          >
            {/* pb-12 clears the fixed UtilityBar. */}
            <div className="p-4 pb-12 space-y-1">
              <button
                type="button"
                aria-expanded={generalExpanded}
                onClick={() => setGeneralExpanded((x) => !x)}
                className={navItemCls(activeSection === "general")}
              >
                <span>General</span>
                {generalExpanded ? (
                  <ChevronUp
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
              {generalExpanded && (
                <div className="mt-1 space-y-0.5">
                  {GENERAL_VIEWS.map((v) => {
                    const on =
                      activeSection === "general" &&
                      generalView === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-current={on ? "true" : undefined}
                        onClick={() => {
                          setActiveSection("general");
                          setGeneralView(v.id);
                        }}
                        className={`w-full text-left rounded transition-colors pl-6 pr-3 py-1.5 text-[12px] ${
                          on
                            ? "font-semibold text-[var(--color-brand-primary)]"
                            : "font-medium text-[var(--slds-g-color-text-weak)]"
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {SECTION_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={
                    activeSection === tab.id ? "true" : undefined
                  }
                  onClick={() => setActiveSection(tab.id)}
                  className={navItemCls(activeSection === tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </nav>

          {/* Content laid out on the page as on the Constituent record.
              Extra bottom padding clears the fixed 40px UtilityBar. */}
          <div className="flex-1 min-w-0 overflow-y-auto">
            <div className="px-6 pt-6 pb-16 w-full">
              {activeSection === "general" &&
                (constituent ? (
                  // The same views a Community Care Member profile shows
                  // for General, for this mentee's own constituent, laid
                  // out as the Constituent record lays them out (the views
                  // bring their own cards; Relationships and Connections
                  // sit in one).
                  <>
                    {generalView === "details" && (
                      <OrgconstituentDetailsView
                        key={constituent.id}
                        constituent={constituent}
                      />
                    )}
                    {generalView === "contact" && (
                      <ConstituentContactView
                        key={constituent.id}
                        seed={mentorContactSeed(constituent)}
                      />
                    )}
                    {generalView === "roles" && (
                      <OrgConstituentRolesView
                        key={constituent.id}
                        constituent={constituent}
                      />
                    )}
                    {generalView === "relationships" && (
                      <div className="overflow-hidden" style={CARD}>
                        <OrgRelationshipsView
                          key={constituent.id}
                          constituent={constituent}
                        />
                      </div>
                    )}
                    {generalView === "connections" && (
                      <div className="overflow-hidden" style={CARD}>
                        <OrgConnectionsView
                          key={constituent.id}
                          constituent={constituent}
                        />
                      </div>
                    )}
                    {generalView === "documents" && (
                      <DocumentsSection
                        key={constituent.id}
                        ownerId={String(constituent.id)}
                        ownerName={constituent.name}
                        scoped
                      />
                    )}
                  </>
                ) : (
                  <div className="overflow-hidden p-6" style={CARD}>
                    <EmptyState
                      icon={User}
                      title="No constituent record is linked to this mentee."
                      description="A constituent record is created when a Mentee Referral is submitted."
                    />
                  </div>
                ))}

              {/* Friends First sections: one bordered card each, the
                  Constituent record's card style. */}
              {activeSection !== "general" && (
                <div className="overflow-hidden w-full" style={CARD}>
                  {activeSection === "referral" &&
                    (linkedReferral && refForm ? (
                      <>
                        <MenteeReferralFields
                          form={refForm}
                          onFormChange={(update) =>
                            setRefForm((f) => (f ? update(f) : f))
                          }
                          errors={refErrors}
                          onErrorsChange={setRefErrors}
                          tab={refTab}
                          onTabChange={setRefTab}
                          onErrorSelect={selectRefError}
                          locked={false}
                          canStaff={canStaff}
                          history={linkedReferral.detailsHistory ?? []}
                          unreadable={isFFStoreUnreadable()}
                          errorAction="saved"
                        />
                        {saveBar({
                          onSave: saveReferral,
                          dirty: refDirty,
                          errors: Object.fromEntries(
                            refErrors.map((e) => [e.id, e.message]),
                          ),
                        })}
                      </>
                    ) : (
                      <div className="p-6">
                        <EmptyState
                          icon={ClipboardList}
                          title="No referral is linked to this mentee."
                        />
                      </div>
                    ))}

                  {activeSection === "process" && (
                    <>
                      <Section title="Mentee Process" first>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <PicklistField
                            id="mp-subprogram"
                            label="Sub-Program Assignment"
                            required
                            value={process.programme}
                            options={SUB_PROGRAMMES}
                            onChange={(v) =>
                              setProcess((p) => ({
                                ...p,
                                programme: v as FFSubProgramme,
                              }))
                            }
                            error={processErrors["mp-subprogram"]}
                          />
                          <PicklistField
                            id="mp-transportation"
                            label="Transportation Source"
                            required
                            value={process.transportation}
                            options={FF_TRANSPORTATION_OPTIONS}
                            onChange={(v) =>
                              setProcess((p) => ({
                                ...p,
                                transportation: v,
                              }))
                            }
                            error={
                              processErrors["mp-transportation"]
                            }
                          />
                          <div className="sm:col-span-2">
                            <FieldLabel htmlFor="mp-notes">
                              Notes
                            </FieldLabel>
                            <Textarea
                              id="mp-notes"
                              size="md"
                              rows={3}
                              value={process.notes}
                              onChange={(e) =>
                                setProcess((p) => ({
                                  ...p,
                                  notes: e.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>
                      </Section>

                      <Section title="Referral Source Information">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="sm:col-span-2">
                            <FieldLabel htmlFor="mp-referral">
                              Linked Mentee Referral
                            </FieldLabel>
                            <Select
                              value={process.referralId}
                              onValueChange={(v) =>
                                setProcess((p) => ({
                                  ...p,
                                  referralId: v,
                                }))
                              }
                            >
                              <SelectTrigger
                                surface="base"
                                id="mp-referral"
                                className={selectTriggerCls}
                              >
                                <SelectValue placeholder="Select referral record" />
                              </SelectTrigger>
                              <SelectContent>
                                {referrals.map((rf) => (
                                  <SelectItem
                                    key={rf.id}
                                    value={rf.id}
                                  >
                                    {referralLabel(rf)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          {(() => {
                            const rf = referrals.find(
                              (r) => r.id === process.referralId,
                            );
                            const rows: [string, string][] = rf
                              ? [
                                  [
                                    "Referred By",
                                    rf.callerName || "—",
                                  ],
                                  [
                                    "Relationship to Youth",
                                    rf.referrerRole ||
                                      "Not recorded",
                                  ],
                                  // Entered Referral Date; older referrals
                                  // only know when they were submitted.
                                  rf.referralDate
                                    ? [
                                        "Referral Date",
                                        rf.referralDate,
                                      ]
                                    : [
                                        "Submitted Date",
                                        rf.submittedDate || "—",
                                      ],
                                  [
                                    "Recommended Program",
                                    rf.recommendedProgram || "—",
                                  ],
                                ]
                              : [
                                  [
                                    "Referral Source",
                                    mentee.referralSource || "—",
                                  ],
                                ];
                            return rows.map(([label, value]) => (
                              <div key={label}>
                                <p
                                  className="mb-1 text-[11px] font-semibold uppercase tracking-wide"
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-weak)",
                                  }}
                                >
                                  {label}
                                </p>
                                <p
                                  className="text-[13px]"
                                  style={{
                                    color:
                                      "var(--slds-g-color-text-default)",
                                  }}
                                >
                                  {value}
                                </p>
                              </div>
                            ));
                          })()}
                        </div>
                      </Section>

                      <Section title="Schedule Intake">
                        <div className="space-y-4">
                          <IntakeConnections
                            mentee={mentee}
                            referral={linkedReferral}
                            constituent={constituent}
                          />
                          <div>
                            <FieldLabel htmlFor="mp-intake-comments">
                              Comments
                            </FieldLabel>
                            <Input
                              surface="base"
                              id="mp-intake-comments"
                              className={inputCls}
                              value={process.intakeComments}
                              onChange={(e) =>
                                setProcess((p) => ({
                                  ...p,
                                  intakeComments: e.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>
                      </Section>
                      {saveBar({
                        onSave: saveProcess,
                        dirty: processDirty,
                        errors: processErrors,
                      })}
                    </>
                  )}

                  {activeSection === "guardian" && (
                    <>
                      <div className="px-6 pt-6">
                        <h2 className="text-[16px] font-semibold text-[var(--slds-g-color-text-default)]">
                          Intake – Guardian
                        </h2>
                        {completionNote(
                          "Saved guardian questionnaire",
                          guardianDone,
                        )}
                      </div>
                      <IntakeQuestionnaire
                        groups={GUARDIAN_GROUPS}
                        programme={mentee.programme}
                        answers={guardian.answers ?? {}}
                        grids={guardian.grids ?? {}}
                        errors={guardianErrors}
                        onAnswer={(k, v) =>
                          setGuardian((g) => ({
                            ...g,
                            answers: {
                              ...(g.answers ?? {}),
                              [k]: v,
                            },
                          }))
                        }
                        onGrid={(k, rows) =>
                          setGuardian((g) => ({
                            ...g,
                            grids: {
                              ...(g.grids ?? {}),
                              [k]: rows,
                            },
                          }))
                        }
                        renderSpecial={renderGuardianSpecial}
                      />
                      <LegacyBlock rows={legacyGuardian} />
                      {saveBar({
                        onSave: saveGuardian,
                        dirty: guardianDirty,
                        errors: guardianErrors,
                      })}
                    </>
                  )}

                  {activeSection === "youth" && (
                    <>
                      <Section title="Intake – Youth" first>
                        <div className="mb-4 space-y-1">
                          {completionNote(
                            "Saved youth questionnaire",
                            youthDone,
                          )}
                          {completionNote(
                            "Document checklist",
                            docsDone,
                            "required documents",
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <FieldLabel htmlFor="yi-name" required>
                              Youth Name
                            </FieldLabel>
                            <Input
                              surface="base"
                              id="yi-name"
                              className={inputCls}
                              value={youth.youthName}
                              {...err(youthErrors, "yi-name")}
                              onChange={(e) =>
                                setYouth((y) => ({
                                  ...y,
                                  youthName: e.target.value,
                                }))
                              }
                            />
                            <ErrMsg
                              id="yi-name"
                              msg={youthErrors["yi-name"]}
                            />
                          </div>
                          <div>
                            <FieldLabel htmlFor="yi-dob" required>
                              Date of Birth
                            </FieldLabel>
                            <DateInput
                              id="yi-dob"
                              required
                              {...err(youthErrors, "yi-dob")}
                              value={youth.dob}
                              onChange={(v) =>
                                setYouth((y) => ({ ...y, dob: v }))
                              }
                            />
                            <ErrMsg
                              id="yi-dob"
                              msg={youthErrors["yi-dob"]}
                            />
                          </div>
                        </div>
                      </Section>
                      <IntakeQuestionnaire
                        groups={YOUTH_GROUPS}
                        programme={mentee.programme}
                        answers={youth.intake.answers ?? {}}
                        grids={youth.intake.grids ?? {}}
                        errors={youthErrors}
                        onAnswer={setYouthAnswer}
                        onGrid={setYouthGrid}
                        continued
                      />
                      <MenteeDocumentChecklist mentee={mentee} />
                      <LegacyBlock rows={legacyYouth} />
                      {saveBar({
                        onSave: saveYouth,
                        dirty: youthDirty,
                        errors: youthErrors,
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Days × time-of-day multi-select, built from the shared Checkbox.
function AvailabilityGrid({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (key: string) => void;
}) {
  return (
    <div
      className="overflow-x-auto rounded-lg"
      style={{ border: BORDER }}
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="px-3">Day</TableHead>
            {FF_AVAILABILITY_TIMES.map((t) => (
              <TableHead key={t} className="px-3 text-center">
                {t}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {FF_AVAILABILITY_DAYS.map((day) => (
            <TableRow key={day} hoverable={false}>
              <TableCell className="px-3">{day}</TableCell>
              {FF_AVAILABILITY_TIMES.map((t) => {
                const key = ffAvailabilityKey(day, t);
                return (
                  <TableCell
                    key={t}
                    className="px-3 text-center"
                  >
                    <Checkbox
                      checked={selected.includes(key)}
                      onCheckedChange={() => onToggle(key)}
                      aria-label={`${day} ${t}`}
                    />
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
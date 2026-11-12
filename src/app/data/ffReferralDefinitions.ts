// Friends First Mentee Referral (US 20002) — field definitions, conditional
// predicates, age calculation and validation. Pure module (no storage, no
// React), so the page renders and the store validates from the same rules.
//
// Every field is optional unless marked `required`. Groups list the programs
// they apply to; fields inside a group can narrow that further with `when`.
// Keys are stable: renamed questions keep their original key so saved
// referrals still load. Answers saved under keys no longer on the form stay
// in the data; they are just not rendered.
//
// Kept separate from the US 20040 guardian/youth intake definitions in
// ffMenteeIntake.ts; only small generic helpers are shared.

import type {
  FFGridRow,
  FFReferralRecord,
  FFSubProgramme,
} from "./mockFriendsFirstData";
import { parseCalendarDate } from "./ffMenteeIntake";

export type RefFieldType =
  | "short"
  | "long"
  | "date"
  | "time"
  | "phone"
  | "extension"
  | "email"
  /** Single choice: Low / Medium / High (mentor support level). */
  | "level"
  | "age";

export type RefTab = "general" | "questions";

export interface RefCtx {
  program: FFSubProgramme | "";
  values: Record<string, string>;
  /** Whether the current user may see/edit Staff Observations. */
  canStaff: boolean;
}

export interface RefField {
  kind: "field";
  key: string;
  label: string;
  type: RefFieldType;
  /** Mandatory on submit when visible. Defaults to false (optional). */
  required?: boolean | ((ctx: RefCtx) => boolean);
  /** Shown (and validated) only when this returns true. */
  when?: (ctx: RefCtx) => boolean;
  /** Help text shown under the field. */
  help?: string;
}

export interface RefGridColumn {
  key: string;
  label: string;
  type?: "date";
}

export interface RefGrid {
  kind: "grid";
  key: string;
  label: string;
  columns: RefGridColumn[];
  addLabel: string;
}

export type RefItem = RefField | RefGrid;

export interface RefGroup {
  id: string;
  title: string;
  tab: RefTab;
  /** Programs the group applies to. */
  programs: FFSubProgramme[];
  /** Staff Observations: rendered only for authorized staff. */
  staffOnly?: boolean;
  items: RefItem[];
}

export const SUPPORT_LEVELS = ["Low", "Medium", "High"] as const;

// ─── Predicates ──────────────────────────────────────────────────────────────

const CB = "Community-Based" as const;
const WB = "Work-Based" as const;
const SB = "School-Based" as const;
const ALL: FFSubProgramme[] = [CB, WB, SB];

/** True when the selected program is one of `programs`. */
const only =
  (...programs: FFSubProgramme[]) =>
  (ctx: RefCtx) =>
    (programs as string[]).includes(ctx.program);

/** Staff Recommendation applies to Work-Based and School-Based only. */
export const showsStaffRecommendation = (
  program: FFSubProgramme | "",
) => program === WB || program === SB;

// ─── Definitions ─────────────────────────────────────────────────────────────

const f = (
  key: string,
  label: string,
  type: RefFieldType = "short",
  opts: Partial<RefField> = {},
): RefField => ({ kind: "field", key, label, type, ...opts });

/** Above the tabs. */
export const GLOBAL_FIELDS = {
  program: "recommendedProgram",
  staffRecommendation: "staffRecommendation",
} as const;

export const AUTH_RELEASE_GRID: RefGrid = {
  kind: "grid",
  key: "authRelease",
  label: "Authorization for Release of Information",
  addLabel: "Add authorization",
  columns: [
    { key: "dateSent", label: "Date Sent", type: "date" },
    {
      key: "dateReceived",
      label: "Date Received",
      type: "date",
    },
    {
      key: "consentWith",
      label: "Consent to speak with whom?",
    },
  ],
};

/** Keys of the Contact Details group (labels get a "Contact" prefix). */
const CONTACT_KEYS = [
  "contactDate",
  "contactTime",
  "contactType",
  "contactResult",
  "contactOrganization",
  "contactDetails",
];

export const REFERRAL_GROUPS: RefGroup[] = [
  // ── General ──
  {
    id: "referral",
    title: "Referral Information",
    tab: "general",
    programs: ALL,
    items: [
      f("referralDate", "Referral Date", "date", {
        required: true,
      }),
      ...[
        f("callerName", "Caller Name", "short", {
          required: true,
        }),
        f("language", "Language"),
        f("phone", "Phone", "phone"),
        f("extension", "Extension", "extension"),
        f("email", "Email", "email"),
        f("state", "State"),
        f("zipcode", "Zipcode"),
        f("referralSource", "Referral Source", "short", {
          help: "Complete if the caller is not the parent/guardian of the mentee.",
        }),
        f(
          "communityReferralOrg",
          "Community Referral Organization",
        ),
      ].map((x) => ({ ...x, when: only(CB) })),
    ],
  },
  {
    id: "mentee",
    title: "Mentee Information",
    tab: "general",
    programs: ALL,
    items: [
      f("candidateName", "Mentee Name", "short", {
        required: true,
      }),
      f("candidateDob", "Mentee Birthdate", "date"),
      f("candidateAge", "Mentee Age", "age"),
      f("candidateGender", "Mentee Sex"),
      f("candidateGrade", "Mentee Grade", "short", {
        required: true,
        when: only(WB, SB),
      }),
      f(
        "callerRelationship",
        "Caller Relationship to Mentee",
        "short",
        { when: only(CB) },
      ),
    ],
  },
  {
    id: "contact",
    title: "Contact Details",
    tab: "general",
    programs: [CB],
    items: [
      f("contactDate", "Date", "date"),
      f("contactTime", "Time", "time"),
      f("contactType", "Type"),
      f("contactResult", "Result"),
      f(
        "contactOrganization",
        "Community Referral Organization",
      ),
      f("contactDetails", "Details"),
      f("followUp", "Follow Up"),
    ],
  },

  // ── Referral Questions ──
  {
    id: "demographics",
    title: "Basic Client Demographics",
    tab: "questions",
    programs: ALL,
    items: [
      f("bd_guardianName", "Parent/Guardian Name", "short", {
        required: only(WB, SB),
      }),
      f("bd_guardianPhone", "Parent/Guardian Phone", "phone", {
        required: true,
      }),
      f("bd_addressType", "Address Type"),
      f("bd_address", "Address"),
      f("bd_city", "City"),
      f("bd_state", "State"),
      f("bd_zip", "Zip Code"),
      f("bd_neighborhood", "Neighborhood"),
      f("bd_ethnicity", "Ethnicity"),
    ],
  },
  {
    id: "reasons",
    title: "Reasons for Referral",
    tab: "questions",
    programs: [CB],
    items: [
      f(
        "rr_heardAbout",
        "If the Parent/Guardian was the referral source, how did they hear about Friends First?",
      ),
      f(
        "rr_motivated",
        "Is the youth interested/motivated to be in the program?",
      ),
      f(
        "rr_supportLevel",
        "What level of mentor support does this mentee need?",
        "level",
      ),
      f("rr_supportExplain", "Explain (optional)", "long"),
      AUTH_RELEASE_GRID,
      f(
        "rr_infoReceived",
        "Please specify information received from the individual(s) above to help make your determination.",
      ),
      f(
        "whyMentor",
        "How are you hoping a mentor will help the child/youth?",
      ),
      f(
        "familySituation",
        "Tell me about the family dynamics. (Parent/guardianship, Family Issues; Is the child in Foster Care? If so, any plan for adoption or reunification?)",
        "long",
      ),
      f(
        "bs_runaway",
        "Does the child have any history of running away? (comment if YES)",
        "long",
      ),
      f(
        "bs_selfHarm",
        "Does the child have any history of self-harm behaviors? (comment if YES)",
        "long",
      ),
      f(
        "bs_hospitalized",
        "Has the child ever been hospitalized for behavioral or mental health reasons? (comment if YES)",
        "long",
      ),
      f(
        "bs_aggressive",
        "Has the child ever been physically aggressive with adults such as teachers, parents, or other authority figures? (comment if YES)",
        "long",
      ),
      // Listed twice in the ticket; rendered once.
      f(
        "specialEducation",
        "Is the child receiving special education accommodations (IEP/504 Plan)?",
      ),
      f(
        "rr_otherSupport",
        "Is the youth/family receiving any supports from another organization or agency? If so, which ones and why?",
        "long",
      ),
      f(
        "rr_grades",
        "How is the youth doing in school, academically, socially, and behaviorally?",
        "long",
      ),
      f(
        "rr_legal",
        "Has your child had any involvement with the legal system?",
        "long",
      ),
      f("rr_legalExplain", "If Yes, Explain", "long"),
      f(
        "med_taking",
        "Is the child currently taking any medications?",
        "long",
      ),
      f(
        "med_details",
        "If yes, note what, why, who prescribed the medication? How long the youth has been on medication? Explain whether or not s/he is typically compliant with taking the medication:",
        "long",
      ),
      f("th_receiving", "Any therapy or counseling?", "long"),
      f(
        "th_details",
        "If so, please explain where, why and how long. Please note any other observations regarding the situation:",
        "long",
      ),
      f(
        "ya_personality",
        "Tell me about the mentee's personality and interests:",
        "long",
      ),
      f(
        "ya_strengths",
        "What is the mentee good at? What do they have difficulty with?",
        "long",
      ),
      f(
        "ya_availability",
        "What is the family/child's availability? (Weekend/weeknight schedule, time regularly spent with other family members, flexibility of schedule)",
        "long",
      ),
      f(
        "ya_publicTransport",
        "Are you open to a mentor who does not have access to a vehicle and would be transporting your child via public transit and or ride sharing.",
        "long",
      ),
    ],
  },
  {
    id: "staff",
    title: "Staff Observations",
    tab: "questions",
    programs: ALL,
    staffOnly: true,
    items: [
      f(
        "so_impressions",
        "Friends First Staff Overall Impressions, extra notations, etc.",
      ),
      f(
        "so_recommended",
        "Is this youth recommended for consideration?",
      ),
      f(
        "so_notReferredReason",
        "Reason Why Youth Was Not Referred",
      ),
      f(
        "so_referredOther",
        "Was the youth referred to other resources?",
        "short",
        { when: only(CB) },
      ),
      f("so_resourceDetails", "Resource Details", "short", {
        when: only(CB),
      }),
    ],
  },
  {
    id: "malachy",
    title: "St. Malachy Program Questions",
    tab: "questions",
    programs: [WB],
    items: [
      f(
        "wb_thursdays",
        "Is your child available to participate on Thursdays from 3:15 pm to 6:00 pm?",
      ),
      f(
        "wb_pickup",
        "Do you have any scheduling concerns that might conflict with the 6 PM pickup time?",
      ),
      f(
        "wb_extracurricular",
        "Do you anticipate your child being involved in extra-curricular activities this school year that might conflict with activities on Thursdays after school?",
      ),
    ],
  },
  {
    id: "rowe",
    title: "Rowe Program Questions",
    tab: "questions",
    programs: [SB],
    items: [
      f(
        "sb_enrolled",
        "Is your child currently enrolled in Rowe's After-School Program?",
      ),
      f(
        "sb_tuesdays",
        "Is the youth available to participate on Tuesdays from 3:30 PM to 5:00 PM?",
      ),
      f(
        "sb_pickup",
        "Do you have any scheduling concerns that might conflict with the 6 pm pick up time?",
      ),
      f(
        "sb_extracurricular",
        "Do you anticipate your child being involved in extra-curricular activities this school year that might conflict with activities on Tuesdays.",
      ),
    ],
  },
];

/** Staff Observations keys — never writable by an unauthorized user. */
export const STAFF_KEYS: string[] = REFERRAL_GROUPS.filter(
  (g) => g.staffOnly,
).flatMap((g) =>
  g.items.filter((i) => i.kind === "field").map((i) => i.key),
);

/** Saved changes to these are listed in Details History. */
export const HISTORY_KEYS = [
  "contactDate",
  "contactTime",
  "contactType",
  "contactResult",
  "contactOrganization",
  "contactDetails",
  "followUp",
] as const;

export function fieldLabel(key: string): string {
  for (const g of REFERRAL_GROUPS)
    for (const i of g.items)
      if (i.key === key)
        return CONTACT_KEYS.includes(key)
          ? `Contact ${i.label}`
          : i.label;
  return key;
}

// ─── Applicability ───────────────────────────────────────────────────────────

/** Groups applicable to the selected program and user. */
export function visibleRefGroups(
  ctx: RefCtx,
  tab?: RefTab,
): RefGroup[] {
  return REFERRAL_GROUPS.filter(
    (g) =>
      (g.programs as string[]).includes(ctx.program) &&
      (!tab || g.tab === tab) &&
      (!g.staffOnly || ctx.canStaff),
  );
}

export const visibleRefItems = (g: RefGroup, ctx: RefCtx) =>
  g.items.filter(
    (i) => i.kind === "grid" || !i.when || i.when(ctx),
  );

export function isRefRequired(field: RefField, ctx: RefCtx) {
  if (field.type === "age") return false;
  const r = field.required ?? false;
  return typeof r === "function" ? r(ctx) : r;
}

// ─── Values & helpers ────────────────────────────────────────────────────────

export const refFieldId = (key: string) => `rf-${key}`;
export const refCellId = (
  gridKey: string,
  rowId: string,
  col: string,
) => `rf-${gridKey}-${rowId}-${col}`;
export const refGridAddId = (gridKey: string) =>
  `rf-${gridKey}-add`;

const blank = (v: string | undefined) => !(v ?? "").trim();

/**
 * Completed calendar years at `today` (local), or null for an incomplete,
 * invalid or future birthdate. Calculated on display, never stored.
 */
export function calcAge(
  dob: string,
  today: Date = new Date(),
): number | null {
  const p = parseCalendarDate(dob ?? "");
  if (!p) return null;
  const [y, m, d] = p;
  const ty = today.getFullYear();
  const tm = today.getMonth() + 1;
  const td = today.getDate();
  if (y > ty || (y === ty && (m > tm || (m === tm && d > td))))
    return null;
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age -= 1;
  return age;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Digits with common separators: "(312) 555-0100", "312.555.0100". */
const PHONE_RE = /^\+?[\d\s().-]*\d[\d\s().-]*$/;
const DIGITS_RE = /^\d+$/;

function formatError(
  field: RefField,
  raw: string,
  today: Date,
): string | null {
  const v = raw.trim();
  if (!v) return null;
  switch (field.type) {
    case "date": {
      if (!parseCalendarDate(v))
        return "Enter a valid date (MM/DD/YYYY).";
      if (
        field.key === "candidateDob" &&
        calcAge(v, today) === null
      )
        return "Birthdate cannot be in the future.";
      return null;
    }
    case "email":
      return EMAIL_RE.test(v)
        ? null
        : "Enter a valid email address.";
    case "phone":
      return PHONE_RE.test(v)
        ? null
        : "Enter a phone number using digits.";
    case "extension":
      return DIGITS_RE.test(v)
        ? null
        : "Enter the extension using digits only.";
    default:
      return null;
  }
}

export interface RefInput {
  program: FFSubProgramme | "";
  values: Record<string, string>;
  grids: Record<string, FFGridRow[]>;
}

export interface RefError {
  id: string;
  message: string;
  label: string;
  /** null for the global fields above the tabs. */
  tab: RefTab | null;
}

/**
 * Submission validation: the Recommended Program Type (the fields depend on
 * it), then every visible mandatory field of the selected program (both
 * tabs) and the format checks on any entered value. Hidden branches (other
 * programs, Staff Observations for unauthorized users) are skipped. The
 * authorization grid is optional. Errors are returned in display order.
 */
export function validateReferral(
  input: RefInput,
  canStaff: boolean,
  today: Date = new Date(),
): RefError[] {
  const errors: RefError[] = [];
  const { values, program } = input;
  if (!program) {
    errors.push({
      id: refFieldId(GLOBAL_FIELDS.program),
      label: "Recommended Program Type",
      message: "Select a recommended program type.",
      tab: null,
    });
    return errors;
  }

  const ctx: RefCtx = { program, values, canStaff };
  for (const tab of ["general", "questions"] as const)
    for (const g of visibleRefGroups(ctx, tab))
      for (const item of visibleRefItems(g, ctx)) {
        if (item.kind === "grid") continue;
        const v = values[item.key] ?? "";
        if (isRefRequired(item, ctx) && blank(v)) {
          errors.push({
            id: refFieldId(item.key),
            label: fieldLabel(item.key),
            message:
              item.type === "level"
                ? "Select an option."
                : "This field is required.",
            tab,
          });
          continue;
        }
        const fmt = formatError(item, v, today);
        if (fmt)
          errors.push({
            id: refFieldId(item.key),
            label: fieldLabel(item.key),
            message: fmt,
            tab,
          });
      }
  return errors;
}

// ─── Record mapping ──────────────────────────────────────────────────────────

/** Answers that also live on the legacy top-level referral keys. */
const LEGACY_KEYS = [
  "callerName",
  "referrerRole",
  "candidateName",
  "candidateDob",
  "candidateGender",
  "familySituation",
  "whyMentor",
  "specialEducation",
  "staffRecommendation",
] as const;

const LEGACY_TRANSIT: Record<string, string> = {
  yes: "Yes",
  no: "No",
  unknown: "Unknown",
};

/**
 * Form values for a saved (or legacy/seeded) referral. Saved answers win;
 * legacy top-level keys fill gaps. Legacy yes/no/unknown public-transit
 * values map to readable text. Nothing else is inferred.
 */
export function referralValues(
  r: FFReferralRecord,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of LEGACY_KEYS) {
    const v = r[k];
    if (typeof v === "string" && v) out[k] = v;
  }
  if (r.referralDate) out.referralDate = r.referralDate;
  if (r.publicTransit && LEGACY_TRANSIT[r.publicTransit])
    out.ya_publicTransport = LEGACY_TRANSIT[r.publicTransit];
  for (const [k, v] of Object.entries(r.answers ?? {}))
    if (typeof v === "string") out[k] = v;
  return out;
}

/** Mirrors answers onto the legacy top-level keys existing readers use. */
export function legacyFields(values: Record<string, string>) {
  const out: Partial<
    Record<(typeof LEGACY_KEYS)[number], string>
  > = {};
  for (const k of LEGACY_KEYS) out[k] = values[k] ?? "";
  return out as Record<(typeof LEGACY_KEYS)[number], string>;
}

// Transition Planning Checklist code lists (US 20274, Step 03 — FR-10):
// "Transition Planning Checklist Blueprint Tasks" and "… Non-Blueprint
// Tasks", as configuration. The Checklist tab reads the ACTIVE rows, sorted
// by `sort` and grouped by section / performedBy, so adding a row adds a
// task with no UI change. Codes are keys only and are never shown.
//
// [Unclear in the story] The exact code lists are not final; these are the
// 17 rows the story lists. Sort numbers repeat across sections (as given).
//
// US 20519: the External list (HomeBase / Non HomeBase titles). Rows only
// External needs are appliesTo "external"; the Internal-only rows are
// appliesTo "internal", so the Internal list is unchanged.

export type ChecklistSection = "blueprint" | "nonBlueprint";
export type ChecklistPerformedBy = "manual" | "automation";
export type ChecklistAppliesTo = "internal" | "external" | "both";

/** Where a task name links to (Section 1 only; DEFAULT targets). */
export type ChecklistLink =
  | "contact"
  | "relationships"
  | "medications"
  | "goals"
  | "programEnrollment"
  | "pass"
  | "plan"
  // US 20519 (External): the closest existing profile screen per task.
  | "roles"
  | "restraints"
  | "academics"
  | "tutorMatches"
  | "employment"
  | "financialLiteracy"
  | "postSecondaryOptions"
  | "incidents"
  | "treatmentPlanning"
  | "itp"
  | "healthSubstance"
  | "testing"
  | "recurringConnections";

export interface ChecklistCode {
  sort: number;
  code: string;
  name: string;
  section: ChecklistSection;
  performedBy: ChecklistPerformedBy;
  /** Default "both". */
  appliesTo?: ChecklistAppliesTo;
  link?: ChecklistLink;
  active: boolean;
}

export const TRANSITION_CHECKLIST_CODES: readonly ChecklistCode[] = [
  // 1A — Blueprint Tasks, performed manually.
  { sort: 1, code: "BPTCONT", name: "Update Contact Information (Address, Phone, Email, Website)", section: "blueprint", performedBy: "manual", link: "contact", active: true },
  { sort: 8, code: "BPTSTFNR", name: "Create Relationships for New Program Staff", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "relationships", active: true },
  { sort: 9, code: "BPTTRNMTG", name: "Schedule All Necessary Transition Related Meetings", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 10, code: "BPTGBMIL", name: "Schedule Goodbye Milieu Meeting", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 11, code: "BPTINDTH", name: "Schedule Transition Therapy Session - Individual", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "plan", active: true },
  { sort: 12, code: "BPTFAMTH", name: "Schedule Transition Therapy Session - Family", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "plan", active: true },
  { sort: 13, code: "BPTSHADO", name: "Schedule Transition Shadow Day", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "plan", active: true },
  { sort: 23, code: "BPTMEDDH", name: "Dispose Of/Hand Off Excess Medication Associated With Prescriptions", section: "blueprint", performedBy: "manual", link: "medications", active: true },
  { sort: 29, code: "BPTGOALPP", name: "Update Point Person on Open Goal Records", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "goals", active: true },
  { sort: 39, code: "BPTSCHTAS", name: "Schedule Transition Academy Session", section: "blueprint", performedBy: "manual", appliesTo: "internal", link: "plan", active: true },
  // US 20519 — External only, manual, in the ticket's order (sort numbers
  // fill the gaps between the shared rows above). No link = plain text: the
  // app has no Organizational Systems or JP2 Paths screen.
  { sort: 5, code: "BPTRESDET", name: "Set End Date for Restraint Details (Contraindication, etc.) Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "restraints", active: true },
  { sort: 6, code: "BPTRELED", name: "Set End Date for Relationships", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "relationships", active: true },
  { sort: 14, code: "BPTORGSYS", name: "Set End Date for Organizational Systems", section: "blueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 15, code: "BPTSCHLYR", name: "Update Grade Assignment and Matriculation Details", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "academics", active: true },
  { sort: 16, code: "BPTGRADES", name: "Enter Most Recent Report Card/Grades If Applicable", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "academics", active: true },
  { sort: 17, code: "BPTTUTCON", name: "End Tutor Match and Delete Future Tutor Connections", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "tutorMatches", active: true },
  { sort: 18, code: "BPTTUTSES", name: "Cancel Future Tutor Sessions", section: "blueprint", performedBy: "manual", appliesTo: "external", active: false },
  { sort: 19, code: "BPTEMPLY", name: "Review Employment Records & Update As Needed", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "employment", active: true },
  { sort: 20, code: "BPTFINLIT", name: "Review Financial Literacy Curriculums & Update As Needed", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "financialLiteracy", active: true },
  { sort: 21, code: "BPTJPP", name: "Review JP2 Paths & Update As Needed", section: "blueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 22, code: "BPTPSOEN", name: "Set End Dates on Post Secondary Options Enrollments", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "postSecondaryOptions", active: true },
  { sort: 24, code: "BPTINCD", name: "Close Any Open Incident Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "incidents", active: true },
  { sort: 25, code: "BPTLEGAL", name: "Close Any Open Legal Involvement Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "incidents", active: true },
  { sort: 26, code: "BPTPTP", name: "Set End Dates & Status for Open PTP Statement Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "treatmentPlanning", active: true },
  { sort: 27, code: "BPTGOALS", name: "Set End Dates & Status for Open Goal Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "treatmentPlanning", active: true },
  { sort: 28, code: "BPTSUPPL", name: "Set End Dates for Open Supplemental Plan Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "treatmentPlanning", active: true },
  { sort: 30, code: "BPTTRANITP", name: "Complete Transition ITP", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "itp", active: true },
  { sort: 31, code: "BPTSUBTST", name: "Close Any Open Substance Use Testing Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "healthSubstance", active: true },
  { sort: 32, code: "BPTSUBPOA", name: "Close Any Open Plan of Action Records", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "healthSubstance", active: true },
  { sort: 33, code: "BPTDCFSIN", name: "Close Any Open DCFS Involvement Record", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "incidents", active: true },
  { sort: 34, code: "BPTSCHRLT", name: "Set End Date for School Relationship(s)", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "academics", active: true },
  // Internal key only (the ticket gives this row no code).
  { sort: 35, code: "SHOWRECCONN", name: "Show recurring Connections", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "recurringConnections", active: true },
  { sort: 36, code: "NBPTTEST", name: "Complete Any Required Testing", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "testing", active: true },
  { sort: 37, code: "NBPTSIXWK", name: "Schedule Six Week Post Transition Check In Meetings", section: "blueprint", performedBy: "manual", appliesTo: "external", link: "plan", active: true },
  // 1B — Blueprint Tasks, performed by Transition Automation.
  { sort: 2, code: "BPTROLE", name: "Set End Date for Roles", section: "blueprint", performedBy: "automation", appliesTo: "external", link: "roles", active: true },
  { sort: 3, code: "BPTPRGMO", name: "Set Move Out Date for Old Program Enrollment Record", section: "blueprint", performedBy: "automation", link: "programEnrollment", active: true },
  { sort: 4, code: "BPTPRGNW", name: "Create New Program Enrollment Record", section: "blueprint", performedBy: "automation", appliesTo: "internal", link: "programEnrollment", active: true },
  { sort: 7, code: "BPTSTFED", name: "Set End Date for Outgoing Program Staff", section: "blueprint", performedBy: "automation", link: "relationships", active: true },
  { sort: 24, code: "BPTMEDS", name: "Set End Dates on Prescriptions", section: "blueprint", performedBy: "automation", appliesTo: "external", link: "medications", active: true },
  { sort: 40, code: "BPTPASSCH", name: "Cancel Any Open Pass Schedules", section: "blueprint", performedBy: "automation", link: "pass", active: true },
  // Section 2 — Non-Blueprint Tasks (manual; names are plain text).
  { sort: 6, code: "NBPTNOTP", name: "Notify Parents", section: "nonBlueprint", performedBy: "manual", active: true },
  { sort: 7, code: "NBPTNOTAD", name: "Notify Admissions", section: "nonBlueprint", performedBy: "manual", active: true },
  { sort: 12, code: "NBPTTRMED", name: "Order Medications Needed for Transition Period", section: "nonBlueprint", performedBy: "manual", active: true },
  // US 20519 — External only, in the ticket's order.
  { sort: 1, code: "NBPTFINACT", name: "Close Out Financial Accounts", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 2, code: "NBPTHOMEN", name: "Evaluate Needs in the Home", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 3, code: "NBPTRECS", name: "Provide Youth & Family with Recommendations", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 4, code: "NBPTNOTAC", name: "Notify & Set Up Meeting with Community Care", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 5, code: "NBPTSCHLP", name: "School Planning & Transition Discussion", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 8, code: "NBPTSCHOLA", name: "Scholarship Application and/or Support (If Applicable)", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 9, code: "NBPTSCHLTR", name: "School Transportation Switch", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 10, code: "NBPTMHREF", name: "Provide Psychiatrist/Therapist Referrals", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 11, code: "NBPTVOCPL", name: "Vocation Planning & Transition Discussion", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 13, code: "NBPTNOTSC", name: "Notify School of Transition From Mercy Home", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
  { sort: 14, code: "NBPTSCHWTH", name: "School Withdrawal or Transfer", section: "nonBlueprint", performedBy: "manual", appliesTo: "external", active: true },
];

export type ChecklistGroupId = "blueprintManual" | "blueprintAutomation" | "nonBlueprint";

export const CHECKLIST_GROUPS: readonly { id: ChecklistGroupId; title: string }[] = [
  { id: "blueprintManual", title: "Blueprint Tasks – Manual" },
  { id: "blueprintAutomation", title: "Blueprint Tasks – Automation" },
  { id: "nonBlueprint", title: "Non-Blueprint Tasks" },
];

/** US 20519: External section titles (Internal keeps CHECKLIST_GROUPS). */
export const EXTERNAL_CHECKLIST_GROUP_TITLES: Record<ChecklistGroupId, string> = {
  blueprintManual: "HomeBase Tasks – Manual",
  blueprintAutomation: "HomeBase Tasks – Automation",
  nonBlueprint: "Non HomeBase Tasks",
};

const groupOf = (c: ChecklistCode): ChecklistGroupId =>
  c.section === "nonBlueprint"
    ? "nonBlueprint"
    : c.performedBy === "automation"
      ? "blueprintAutomation"
      : "blueprintManual";

/** Active tasks that apply to the summary type, grouped and sorted. */
export function checklistGroups(
  type: "Internal" | "External",
  codes: readonly ChecklistCode[] = TRANSITION_CHECKLIST_CODES,
): { id: ChecklistGroupId; title: string; tasks: ChecklistCode[] }[] {
  const applies = (c: ChecklistCode) =>
    !c.appliesTo ||
    c.appliesTo === "both" ||
    c.appliesTo === (type === "Internal" ? "internal" : "external");
  return CHECKLIST_GROUPS.map((g) => ({
    ...g,
    ...(type === "External" ? { title: EXTERNAL_CHECKLIST_GROUP_TITLES[g.id] } : {}),
    tasks: codes
      .filter((c) => c.active && applies(c) && groupOf(c) === g.id)
      .sort((a, b) => a.sort - b.sort),
  }));
}

// Transition Planning Checklist code lists (US 20274, Step 03 — FR-10):
// "Transition Planning Checklist Blueprint Tasks" and "… Non-Blueprint
// Tasks", as configuration. The Checklist tab reads the ACTIVE rows, sorted
// by `sort` and grouped by section / performedBy, so adding a row adds a
// task with no UI change. Codes are keys only and are never shown.
//
// [Unclear in the story] The exact code lists are not final; these are the
// 17 rows the story lists. Sort numbers repeat across sections (as given).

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
  | "plan";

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
  { sort: 8, code: "BPTSTFNR", name: "Create Relationships for New Program Staff", section: "blueprint", performedBy: "manual", link: "relationships", active: true },
  { sort: 9, code: "BPTTRNMTG", name: "Schedule All Necessary Transition Related Meetings", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 10, code: "BPTGBMIL", name: "Schedule Goodbye Milieu Meeting", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 11, code: "BPTINDTH", name: "Schedule Transition Therapy Session - Individual", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 12, code: "BPTFAMTH", name: "Schedule Transition Therapy Session - Family", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 13, code: "BPTSHADO", name: "Schedule Transition Shadow Day", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  { sort: 23, code: "BPTMEDDH", name: "Dispose Of/Hand Off Excess Medication Associated With Prescriptions", section: "blueprint", performedBy: "manual", link: "medications", active: true },
  { sort: 29, code: "BPTGOALPP", name: "Update Point Person on Open Goal Records", section: "blueprint", performedBy: "manual", link: "goals", active: true },
  { sort: 39, code: "BPTSCHTAS", name: "Schedule Transition Academy Session", section: "blueprint", performedBy: "manual", link: "plan", active: true },
  // 1B — Blueprint Tasks, performed by Transition Automation.
  { sort: 3, code: "BPTPRGMO", name: "Set Move Out Date for Old Program Enrollment Record", section: "blueprint", performedBy: "automation", link: "programEnrollment", active: true },
  { sort: 4, code: "BPTPRGNW", name: "Create New Program Enrollment Record", section: "blueprint", performedBy: "automation", appliesTo: "internal", link: "programEnrollment", active: true },
  { sort: 7, code: "BPTSTFED", name: "Set End Date for Outgoing Program Staff", section: "blueprint", performedBy: "automation", link: "relationships", active: true },
  { sort: 40, code: "BPTPASSCH", name: "Cancel Any Open Pass Schedules", section: "blueprint", performedBy: "automation", link: "pass", active: true },
  // Section 2 — Non-Blueprint Tasks (manual; names are plain text).
  { sort: 6, code: "NBPTNOTP", name: "Notify Parents", section: "nonBlueprint", performedBy: "manual", active: true },
  { sort: 7, code: "NBPTNOTAD", name: "Notify Admissions", section: "nonBlueprint", performedBy: "manual", active: true },
  { sort: 12, code: "NBPTTRMED", name: "Order Medications Needed for Transition Period", section: "nonBlueprint", performedBy: "manual", active: true },
];

export type ChecklistGroupId = "blueprintManual" | "blueprintAutomation" | "nonBlueprint";

export const CHECKLIST_GROUPS: readonly { id: ChecklistGroupId; title: string }[] = [
  { id: "blueprintManual", title: "Blueprint Tasks – Manual" },
  { id: "blueprintAutomation", title: "Blueprint Tasks – Automation" },
  { id: "nonBlueprint", title: "Non-Blueprint Tasks" },
];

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
    tasks: codes
      .filter((c) => c.active && applies(c) && groupOf(c) === g.id)
      .sort((a, b) => a.sort - b.sort),
  }));
}

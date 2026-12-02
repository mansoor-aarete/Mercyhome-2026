import { useSyncExternalStore } from "react";
import { MEMBER_ROWS } from "../components/pages/CommunityCareMemberPage";

// Community Care My Tasks — task list store ("Community care 001"). The task
// types, constants and mock tasks were moved as-is from CommunityCareMyTasks
// so other Community Care screens (Compliance & Auditing) can add tasks that
// show in My Tasks immediately. In-memory only, like the other stores:
// survives tab switches and in-app navigation, not a full page reload.

// ── Program Log My Tasks (table-based) ─────────────────────────────
export const PL_USER = "Sohan Jadhavrao";
export const PL_TODAY = "06/29/2026";
export const PL_TOMORROW = "06/30/2026";
export const PL_STAFF = [
  "Sohan Jadhavrao",
  "Maria Santos",
  "James Carter",
  "Linda Okafor",
  "David Reyes",
  "Priya Nair",
];
// Community Care: Related To = My Members, shown as "Name (Role)" (the mock
// tasks below use it, as they did inside CommunityCareMyTasks).
export const PL_CONSTITUENTS = MEMBER_ROWS.map(
  (r) => `${r.name} (${r.relationship})`,
);

export type PlTaskStatus =
  | "Open"
  | "In Progress"
  | "Completed"
  | "On Hold"
  | "Cancelled";
export type PlHistEntry = {
  id: number;
  type: "log" | "comment";
  timestamp: string;
  author: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  comment?: string;
};
export type PlTask = {
  id: number;
  subject: string;
  dueDate: string;
  assignedTo: string;
  relatedTo: string;
  /** Optional free-text details, entered in New Task (Community care 001). */
  description?: string;
  createDate: string;
  modifiedDate: string;
  status: PlTaskStatus;
  createdBy: string;
  isSystem?: boolean;
  /** Optional, additive (US 20445): app route the task detail's link opens
   *  (e.g. a Re-Admittance Request). */
  link?: string;
  history: PlHistEntry[];
};

export const mkL2 = (
  id: number,
  f: string,
  o: string,
  n: string,
  a = PL_USER,
): PlHistEntry => ({
  id,
  type: "log",
  timestamp: "06/29/2026 09:00 AM",
  author: a,
  field: f,
  oldValue: o,
  newValue: n,
});
export const mkC2 = (
  id: number,
  c: string,
  a = PL_USER,
): PlHistEntry => ({
  id,
  type: "comment",
  timestamp: "06/29/2026 09:30 AM",
  author: a,
  comment: c,
});

export const PL_INIT_TASKS: PlTask[] = [
  {
    id: 201,
    subject: "Complete intake assessment",
    dueDate: PL_TODAY,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[0],
    createDate: "06/20/2026",
    modifiedDate: "06/28/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [
      mkL2(1, "Status", "", "Open"),
      mkC2(
        2,
        "Working on sections 2 and 3. Need supervisor sign-off.",
      ),
    ],
  },
  {
    id: 202,
    subject: "Schedule care plan review",
    dueDate: PL_TOMORROW,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[1],
    createDate: "06/22/2026",
    modifiedDate: "06/27/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [mkL2(1, "Status", "", "Open")],
  },
  {
    id: 203,
    subject: "Follow up on employment referral",
    dueDate: "07/02/2026",
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[2],
    createDate: "06/18/2026",
    modifiedDate: "06/25/2026",
    status: "In Progress",
    createdBy: "Maria Santos",
    history: [
      mkL2(1, "Status", "", "In Progress", "Maria Santos"),
    ],
  },
  {
    id: 204,
    subject: "Upload signed consent form",
    dueDate: PL_TOMORROW,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[3],
    createDate: "06/24/2026",
    modifiedDate: "06/28/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [mkL2(1, "Status", "", "Open")],
  },
  {
    id: 205,
    subject: "Monthly check-in call",
    dueDate: "06/30/2026",
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[0],
    createDate: "06/23/2026",
    modifiedDate: "06/28/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [mkL2(1, "Status", "", "Open")],
  },
  {
    id: 206,
    subject: "ITP Review — Maya Patel (Annual)",
    dueDate: "07/10/2026",
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[0],
    createDate: "06/01/2026",
    modifiedDate: "06/01/2026",
    status: "Open",
    createdBy: "System",
    isSystem: true,
    history: [mkL2(1, "Status", "", "Open", "System")],
  },
  {
    id: 207,
    subject: "Call Back Follow-Up — Dr. Samuel Brooks",
    dueDate: PL_TODAY,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[1],
    createDate: "06/28/2026",
    modifiedDate: "06/28/2026",
    status: "Open",
    createdBy: "System",
    isSystem: true,
    history: [mkL2(1, "Status", "", "Open", "System")],
  },
  {
    id: 208,
    subject: "Medication Error Review — Rachel Nguyen",
    dueDate: PL_TODAY,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[3],
    createDate: "06/29/2026",
    modifiedDate: "06/29/2026",
    status: "Open",
    createdBy: "System",
    isSystem: true,
    history: [mkL2(1, "Status", "", "Open", "System")],
  },
  {
    id: 209,
    subject: "CPI Approval Required — Carlos Mendoza",
    dueDate: PL_TOMORROW,
    assignedTo: PL_USER,
    relatedTo: PL_CONSTITUENTS[4],
    createDate: "06/27/2026",
    modifiedDate: "06/27/2026",
    status: "Open",
    createdBy: "System",
    isSystem: true,
    history: [mkL2(1, "Status", "", "Open", "System")],
  },
  // Assigned by me to other staff (Community care 001: "Assigned by me" tab).
  {
    id: 210,
    subject: "Follow up on housing application — Maya Patel",
    dueDate: PL_TOMORROW,
    assignedTo: "Maria Santos",
    relatedTo: PL_CONSTITUENTS[0],
    createDate: "06/28/2026",
    modifiedDate: "06/28/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [mkL2(1, "Status", "", "Open")],
  },
  {
    id: 211,
    subject: "Schedule vocational assessment — Jordan Ellis",
    dueDate: "07/02/2026",
    assignedTo: "James Carter",
    relatedTo: PL_CONSTITUENTS[2],
    createDate: "06/27/2026",
    modifiedDate: "06/29/2026",
    status: "In Progress",
    createdBy: PL_USER,
    history: [
      mkL2(1, "Status", "", "Open"),
      mkL2(2, "Status", "Open", "In Progress", "James Carter"),
    ],
  },
  {
    id: 212,
    subject: "Send release of information form — Kevin O'Brien",
    dueDate: PL_TODAY,
    assignedTo: "Linda Okafor",
    relatedTo: PL_CONSTITUENTS[6],
    createDate: "06/26/2026",
    modifiedDate: "06/26/2026",
    status: "Open",
    createdBy: PL_USER,
    history: [mkL2(1, "Status", "", "Open")],
  },
];

let tasks: PlTask[] = PL_INIT_TASKS;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return tasks;
}

/** The only write path; accepts a value or an updater, like setState. */
export function setCommunityCareTasks(
  next: PlTask[] | ((prev: PlTask[]) => PlTask[]),
): void {
  tasks = typeof next === "function" ? next(tasks) : next;
  listeners.forEach((l) => l());
}

/** Reactive task list + setter (drop-in for useState<PlTask[]>). */
export function useCommunityCareTasks(): [
  PlTask[],
  typeof setCommunityCareTasks,
] {
  return [
    useSyncExternalStore(subscribe, getSnapshot, getSnapshot),
    setCommunityCareTasks,
  ];
}

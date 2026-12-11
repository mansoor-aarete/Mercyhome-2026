// Community Care member landing (/community-care/:id), opened from a member
// name in the Community Care directory. Layout prototype from the supplied
// design: breadcrumb, left section list, three summary cards and a
// "My Members" table. PROTOTYPE: summary counts and the member rows are
// placeholder values, not computed from any store.

import { useEffect, useRef, useState } from "react"
import { GoalsProgressDialog } from "../goals/GoalsProgressDialog"
import { CommunityCareMemberGoals } from "./CommunityCareMemberGoals"
import { useGoalsProgress } from "../goals/useGoalsProgress"
import { OverflowList } from "../ui/overflow-list"
import { useLocation, useNavigate, useParams } from "react-router"
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronLeft,
  HelpCircle,
  XCircle,
  ChevronRight,
  Network,
  Plus,
  LayoutGrid,
  List,
  Mail,
  Phone,
  Search,
  User,
  Users,
} from "@/app/lib/lucide-icons"
// Not in the generated @/app/lib/lucide-icons barrel; imported directly,
// as CommunityCarePage does for its other icons.
import { Cake } from "lucide-react"
import { toast } from "sonner@2.0.3"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog"
import { Input } from "../ui/input"
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"
import { PaginationInfo, PaginationPageLabel } from "../ui/pagination"
import { CONSTITUENTS, getConstituentStatus, hasRole } from "../../data/mockConstituents"
import { ContactMetaRow } from "../ui/contact-meta-row"
import { Badge } from "../ui/badge"
import { EmptyState } from "../ui/empty-state"
import {
  ConnectionFormDialog,
  type Connection,
} from "../admissions/ConnectionFormDialog"
import { RelationshipsSection } from "../admissions/RelationshipsSection"
import { TreatmentPlanningView } from "../admissions/TreatmentPlanningView"
import { DeterminationView } from "../admissions/DeterminationView"
import { LeadDetailView } from "../admissions/LeadDetailView"
import { constituentToLead } from "./ConstituentLeadDetailPage"
import { RestrictionsIndicator } from "../youth/RestrictionsIndicator"
import { useCampusRestrictions } from "../../data/campusRestrictionStore"
import { findYouthIdByName } from "../../data/mockYouthProgramData"
import {
  CommunityCareObservationSheet,
  type ObservationMember,
} from "./CommunityCareObservationSheet"
import {
  CommunityCareObservationsFeed,
  type FeedObservation,
} from "./CommunityCareObservationsFeed"
import { getDemoUserName } from "../../lib/demoIdentity"
import { MEMBER_ROWS } from "../../data/communityCareMemberRows"
import {
  connectionMember,
  useCommunityCareConnectionFilters,
  CommunityCareViewingScope,
  inViewingScope,
} from "./useCommunityCareConnectionFilters"
import { CommunityCareFinancialSupport } from "./CommunityCareFinancialSupport"
import { useIsMobile } from "../ui/use-mobile"
import {
  MobileCardList,
  MobilePager,
  MobileRecordCard,
  MobileSortControl,
} from "./CommunityCareMobileList"
import { COMMUNITY_NEED_OPTIONS } from "../../data/communityNeedsStore"
import { connectionSubType } from "../../lib/connectionSubType"
import { Label } from "../ui/label"
import {
  COMMUNITY_CARE_TEAM,
  CURRENT_COMMUNITY_CARE_STAFF_ID,
  reportsOf,
} from "../../data/communityCareTeam"

const SECTIONS = [
  "My Members",
  "Observations",
  // Member goals dashboard (Community care 001).
  "Goals",
  "Connections",
  "Relationships",
  "Plans",
  "Assessments",
  "Referral",
  "Financial Support",
]
// US 20512: sections left out of the phone section Select (the desktop
// section list still shows all of them).
const PHONE_HIDDEN_SECTIONS = new Set(["Observations", "Goals", "Relationships"])

const STATS = [
  {
    label: "MY MEMBERS",
    value: 33,
    icon: Users,
    bg: "#dbeafe",
    fg: "#2563eb",
  },
  {
    label: "UPCOMING CONNECTION",
    value: 7,
    icon: Network,
    bg: "#f3e8ff",
    fg: "#9333ea",
  },
  {
    label: "UPCOMING EVENTS",
    value: 1,
    icon: CalendarDays,
    bg: "#fef3c7",
    fg: "#d97706",
  },
  // Community care 001: birthdays in the next 30 days; clickable filter.
  {
    label: "UPCOMING BIRTHDAYS",
    value: 0,
    icon: Cake,
    bg: "#fce7f3",
    fg: "#db2777",
  },
]

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0


/** True when the birthday (month/day of a MM/DD/YYYY DOB) falls from today
 *  through today + `days`, inclusive. Handles the year wrap (Dec → Jan) and
 *  treats Feb 29 as Feb 28 in non-leap years. */
function hasUpcomingBirthday(dob: string, today: Date, days = 30): boolean {
  const m = dob.match(/^(\d{2})\/(\d{2})\/\d{4}$/)
  if (!m) return false
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const end = new Date(start)
  end.setDate(end.getDate() + days)
  for (const year of [start.getFullYear(), start.getFullYear() + 1]) {
    const month = Number(m[1]) - 1
    const day = month === 1 && Number(m[2]) === 29 && !isLeapYear(year) ? 28 : Number(m[2])
    const birthday = new Date(year, month, day)
    if (birthday >= start && birthday <= end) return true
  }
  return false
}

export { MEMBER_ROWS }

/** PROTOTYPE email for a My Members name (see MEMBER_ROWS). */
export const memberRowEmail = (name: string): string | undefined =>
  MEMBER_ROWS.find((r) => r.name === name)?.email
const PAGE_SIZE = 12

// MOCK connections (prototype only, not real records). Dates are relative
// to today: past ones Completed/Cancelled, upcoming ones Scheduled.
export function mockConnections(pageMember: string): Connection[] {
  const at = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`
  }
  const rows: [number, string, string, string, string, string, string][] = [
    [
      3,
      "Community Care Event",
      "10:00 AM",
      "12:00 PM",
      "Scheduled",
      "DePalmaGarden",
      "Maya Patel, Dr. Samuel Brooks, Jordan Ellis",
    ],
    [
      1,
      "Community Care Contact",
      "2:00 PM",
      "2:30 PM",
      "Scheduled",
      "Conference Room - Community Care Satellite Office",
      "Rachel Nguyen",
    ],
    [
      0,
      "Community Care Drop-In",
      "11:00 AM",
      "11:45 AM",
      "Completed",
      "Conference Room - Community Care Satellite Office",
      "Carlos Mendoza",
    ],
    [
      -2,
      "Community Care Individual Therapy Session",
      "3:00 PM",
      "4:00 PM",
      "Completed",
      "Conference Room - Daley Home Therapy Room",
      "Aisha Robinson",
    ],
    [
      -4,
      "Community Care Family Therapy Session",
      "5:30 PM",
      "6:30 PM",
      "Cancelled",
      "Conference Room - Daley Home Therapy Room",
      "Kevin O'Brien",
    ],
    [
      -6,
      "Community Care File Request",
      "9:00 AM",
      "9:20 AM",
      "Completed",
      "",
      "Dr. Lena Fischer",
    ],
    [
      -9,
      "Post-Transition Contact",
      "1:00 PM",
      "1:30 PM",
      "Completed",
      "",
      "Tasha Coleman",
    ],
    [
      -15,
      "Community Care Group Therapy Session",
      "4:00 PM",
      "5:30 PM",
      "Completed",
      "Conference Room - Daley Home Therapy Room",
      "Brian Okafor, Megan Walsh, Dr. Arjun Mehta, Lauren Diaz",
    ],
  ]
  // PROTOTYPE (Community care 001): each member is also a participant row,
  // so opening a connection lists the same members as the table (and a
  // Community Care Event can Copy emails / Export attendee list). Event
  // RSVPs are each member's sample RSVP (same as the My Members list).
  const sampleRsvp = (name: string) =>
    (["Accept", "Tentative", "Decline", "No Response"] as const)[
      ((MEMBER_ROWS.find((r) => r.name === name)?.id ?? 1) - 1) % 4
    ]
  return rows.map(
    ([offset, type, startTime, endTime, status, location, names], i) =>
      ({
        id: `mock-cc-${i + 1}`,
        type,
        status: status as Connection["status"],
        startDate: at(offset),
        endDate: at(offset),
        startTime,
        endTime,
        attended: status === "Completed",
        participants: names,
        programs: "",
        homeVisit: false,
        location,
        memberName: names,
        participantList: names.split(", ").map((name, j) => ({
          id: 90000 + i * 100 + j,
          constituentType: "Constituent",
          participant: name,
          role: "Community Care Member",
          attended: status === "Completed" ? true : null,
          reasonMissed: "",
          ...(type === "Community Care Event" ? { rsvp: sampleRsvp(name) } : {}),
        })),
      }) as Connection & { memberName: string },
  )
}

// MOCK observations (prototype only, not real records). Dates are relative
// to today so every feed filter has entries. Some are by other staff
// ("Created by Me" differs from "All"); two are about this page's member
// ("Created for Me").
function mockObservations(me: string, pageMember: string): FeedObservation[] {
  const at = (daysAgo: number) => {
    const d = new Date()
    d.setDate(d.getDate() - daysAgo)
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`
  }
  const rows: [number, string, string, string, string, string[], string][] = [
    [
      0,
      "9:15 AM",
      me,
      "Aaliyah Turner",
      "Belonging",
      ["Peer Interaction", "Communication"],
      "Joined the group check-in and helped a newer member find a seat.",
    ],
    [
      0,
      "2:40 PM",
      "Marcus Lee",
      "Devin Carter",
      "Socio-Emotional Wellness",
      ["Regulation/Bounce Back"],
      "Was frustrated after a missed bus but calmed down and rescheduled.",
    ],
    [
      1,
      "11:00 AM",
      me,
      pageMember,
      "Self-Empowerment",
      ["Education/Career"],
      "Asked for help updating a resume for a part-time role.",
    ],
    [
      2,
      "4:05 PM",
      "Dana Kim",
      "Marcus Bell",
      "Navigation",
      ["Timeliness/Attendance"],
      "Arrived on time for the third session in a row.",
    ],
    [3, "10:30 AM", me, "Sofia Ramirez", "Belonging", ["Adult Interaction"], ""],
    [
      5,
      "1:20 PM",
      "Priya Shah",
      "Jaylen Brooks",
      "Navigation",
      ["Problem Solving", "Organization"],
      "Worked out a weekly schedule for appointments and work shifts.",
    ],
    [
      6,
      "3:45 PM",
      me,
      "Nia Washington",
      "Socio-Emotional Wellness",
      ["Healthy Boundaries"],
      "Talked through setting limits with a roommate.",
    ],
    [
      9,
      "9:50 AM",
      "Marcus Lee",
      pageMember,
      "Navigation",
      ["Daily Living"],
      "Set up a budget for groceries and transit.",
    ],
    [
      12,
      "12:10 PM",
      me,
      "Imani Scott",
      "Self-Empowerment",
      ["Transitions"],
      "Shared plans to move into a new apartment next month.",
    ],
    [
      18,
      "5:00 PM",
      "Dana Kim",
      "Tyler Hughes",
      "Belonging",
      ["Communication"],
      "Led part of the community dinner conversation.",
    ],
    [
      24,
      "10:15 AM",
      me,
      "Ethan Price",
      "Socio-Emotional Wellness",
      ["Hygiene/Cleanliness", "Daily Living"],
      "",
    ],
    [
      40,
      "2:30 PM",
      "Priya Shah",
      "Pepe the Prawn",
      "Self-Empowerment",
      ["Other Skill"],
      "Completed a food handler certificate.",
    ],
  ]
  return rows.map(
    // "Observation for" names come from My Members (Community Care Members).
    ([days, time, author, , outcomeDomain, areas, comments], i) => ({
      memberId: 9000 + i,
      date: at(days),
      time,
      outcomeDomain,
      areas,
      comments,
      savedAt: new Date().toISOString(),
      author,
      memberName: MEMBER_ROWS[i % MEMBER_ROWS.length].name,
    }),
  )
}

/** "18:07" -> "6:07 PM"; 12-hour values pass through unchanged. */
export function to12h(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? "")
  if (!m) return t ?? ""
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`
}

// Connection types offered from this page's New Connection dialog.
// "Community Care File Request" keeps its stored value (its Details fields
// depend on it) and is displayed as "File Request".
export const COMMUNITY_CARE_CONNECTION_TYPES = [
  "Community Care Contact",
  "Community Care Event",
  "Community Care Drop-In",
  "Community Care Individual Therapy Session",
  "Community Care Family Therapy Session",
  "Community Care File Request",
  "Post-Transition Contact",
  "Community Care Group Therapy Session",
]

export const card = {
  border: "1px solid var(--slds-g-color-border-base-1)",
  borderRadius: "var(--slds-c-card-radius-border)",
  backgroundColor: "var(--slds-g-color-background-base)",
}

/** KPI card classes + inner markup (label, value, round icon), shared by
 *  My Members' STATS cards and Compliance & Auditing (Community care 001). */
export const STAT_CARD_CLASS =
  "p-4 flex items-start gap-6 shadow-sm justify-between min-w-0"
export function StatCardContent({
  label,
  value,
  icon: Icon,
  bg,
  fg,
  subtext,
}: {
  label: string
  value: number
  icon: React.ElementType
  bg: string
  fg: string
  /** Optional line under the value (Goals dashboard); omitted elsewhere. */
  subtext?: string
}) {
  return (
    <>
      <div>
        <div
          className="text-[12px] tracking-wide"
          style={{ color: "var(--slds-g-color-text-weak)" }}
        >
          {label}
        </div>
        <div
          className="text-[24px] font-semibold mt-1"
          style={{ color: "var(--slds-g-color-text-default)" }}
        >
          {value}
        </div>
        {subtext && (
          <div
            className="text-[12px] mt-0.5"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          >
            {subtext}
          </div>
        )}
      </div>
      <span
        className="h-10 w-10 rounded-full flex items-center justify-center max-md:shrink-0"
        style={{ backgroundColor: bg, color: fg }}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
    </>
  )
}

/** "A, B" → "A (Role), B (Role)" using each My Members relationship. */
function withRelationships(names: string): string {
  if (!names) return ""
  return names
    .split(", ")
    .map((n) => {
      if (/\)$/.test(n)) return n
      const row = MEMBER_ROWS.find((r) => r.name === n)
      return row ? `${n} (${row.relationship})` : n
    })
    .join(", ")
}

// Session-only store (prototype): page member id → connections.
const connectionCache = new Map<string, Connection[]>()

/** A page member's connections (cache, else the same mock list the page
 *  starts with). Shared with the Community Care page's Add Connection, so
 *  connections saved there show in My Members (Community care 001). */
export function getMemberConnections(memberId: number): Connection[] {
  const id = String(memberId)
  const name =
    CONSTITUENTS.find(
      (c) =>
        String(c.id) === id &&
        c.type === "Individual" &&
        hasRole(c, "Community Care Member"),
    )?.name ?? ""
  return connectionCache.get(id) ?? mockConnections(name)
}

export function saveMemberConnections(
  memberId: number,
  connections: Connection[],
): void {
  connectionCache.set(String(memberId), connections)
}

/** Page member whose My Members view the Community Care page embeds. */
export const MY_MEMBERS_PAGE_MEMBER_ID = 9301

/** Sortable key for a connection's start: MM/DD/YYYY + "h:mm AM/PM". */
function connectionStartKey(c: Connection): string {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c.startDate || "")
  const t = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(c.startTime || "")
  const h = t ? (Number(t[1]) % 12) + (t[3].toUpperCase() === "PM" ? 12 : 0) : 0
  return d
    ? `${d[3]}${d[1]}${d[2]}${String(h).padStart(2, "0")}${t ? t[2] : "00"}`
    : ""
}

/** Compliance & Auditing (Community care 001): Community Care connections
 *  across all members — My Members' list plus any member page opened this
 *  session, de-duplicated by id — whose status is not Submitted/Finalized or
 *  Cancelled and that aren't finalized. Oldest Started first. Same "get…"
 *  pattern as mockYouthProgramData. */
export function getUnfinalizedCommunityCareConnections(): Connection[] {
  const byId = new Map<string, Connection>()
  const lists = [
    getMemberConnections(MY_MEMBERS_PAGE_MEMBER_ID),
    ...connectionCache.values(),
  ]
  for (const list of lists)
    for (const c of list) if (!byId.has(String(c.id))) byId.set(String(c.id), c)
  return [...byId.values()]
    .filter(
      (c) =>
        c.status !== "Submitted/Finalized" &&
        c.status !== "Cancelled" &&
        !c.finalized,
    )
    .sort((a, b) => connectionStartKey(a).localeCompare(connectionStartKey(b)))
}

// Session-only store (prototype): page member id → observations.
const observationCache = new Map<string, FeedObservation[]>()

/** YYYY-MM-DD `days` from today (keeps overdue mock goals overdue). */
function isoDaysFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Member Goals & Progress (Community care 001): seed goals for a few My
// Members rows, keyed by MEMBER_ROWS id. Same goal shape as the Program Log
// youth goals; kept separate from them. Other members start empty.
const MEMBER_GOALS_SEED: Record<number, any[]> = {
  1: [
    // Maya Patel
    {
      id: 1,
      goal: "Secure Stable Long-Term Housing",
      targetDate: "2027-02-28",
      progress: 60,
      status: "On Track",
      category: "Housing",
      parentId: null,
      goalText:
        "Move from transitional housing into a stable long-term lease with a manageable monthly rent.",
      enrollee: "Maya Patel",
      comments: [
        {
          id: 1,
          author: "Staff User",
          date: "10/28/2026",
          time: "2:10 PM",
          text: "Housing application submitted; waiting on landlord reference check.",
        },
      ],
    },
    {
      id: 2,
      goal: "Build a Monthly Budget",
      targetDate: "2026-12-15",
      progress: 30,
      status: "In Progress",
      category: "Financial",
      parentId: null,
      goalText:
        "Create and follow a monthly budget that covers rent, utilities and savings.",
      enrollee: "Maya Patel",
      comments: [],
    },
  ],
  2: [
    // Dr. Samuel Brooks
    {
      id: 3,
      goal: "Complete Job Readiness Program",
      targetDate: "2027-01-31",
      progress: 100,
      status: "Achieved",
      category: "Employment",
      parentId: null,
      goalText:
        "Finish all job readiness sessions, including resume writing and interview practice.",
      enrollee: "Dr. Samuel Brooks",
      comments: [
        {
          id: 1,
          author: "Staff User",
          date: "11/02/2026",
          time: "10:45 AM",
          text: "Completed the final mock interview session.",
        },
      ],
    },
  ],
  3: [
    // Jordan Ellis
    {
      id: 4,
      goal: "Attend Weekly Support Group",
      targetDate: "2027-03-31",
      progress: 45,
      status: "In Progress",
      category: "Wellness",
      parentId: null,
      goalText:
        "Attend the weekly community support group for at least three months.",
      enrollee: "Jordan Ellis",
      comments: [],
    },
    // Overdue (target date before today) — shows under "At risk".
    {
      id: 5,
      goal: "Complete Resume Workshop",
      targetDate: isoDaysFromToday(-20),
      progress: 10,
      status: "In Progress",
      category: "Employment",
      parentId: null,
      goalText: "Finish the four-session resume workshop and submit a final resume.",
      enrollee: "Jordan Ellis",
      comments: [],
    },
  ],
  5: [
    // Carlos Mendoza
    {
      id: 6,
      goal: "Finish GED",
      targetDate: isoDaysFromToday(40),
      progress: 85,
      status: "On Track",
      category: "Education",
      parentId: null,
      goalText: "Pass the remaining GED subject tests.",
      enrollee: "Carlos Mendoza",
      comments: [
        {
          id: 1,
          author: "Staff User",
          date: "11/03/2026",
          time: "1:15 PM",
          text: "Passed the math section; science test scheduled.",
        },
      ],
    },
    {
      id: 7,
      goal: "Build a Monthly Budget",
      targetDate: isoDaysFromToday(-40),
      progress: 100,
      status: "Achieved",
      category: "Financial",
      parentId: null,
      goalText: "Create a budget covering rent, utilities and savings.",
      enrollee: "Carlos Mendoza",
      comments: [],
    },
    // Overdue (target date before today) — shows under "At risk".
    {
      id: 8,
      goal: "Apply to 5 Jobs",
      targetDate: isoDaysFromToday(-10),
      progress: 20,
      status: "In Progress",
      category: "Employment",
      parentId: null,
      goalText: "Submit applications to five entry-level positions.",
      enrollee: "Carlos Mendoza",
      comments: [
        {
          id: 1,
          author: "Staff User",
          date: "10/28/2026",
          time: "3:40 PM",
          text: "One application submitted; follow-up planned.",
        },
      ],
    },
  ],
  7: [
    // Kevin O'Brien
    {
      id: 9,
      goal: "Secure a Housing Voucher",
      targetDate: isoDaysFromToday(75),
      progress: 30,
      status: "In Progress",
      category: "Housing",
      parentId: null,
      goalText: "Complete the voucher application and attend the intake interview.",
      enrollee: "Kevin O'Brien",
      comments: [],
    },
  ],
  4: [
    // Rachel Nguyen
    {
      id: 10,
      goal: "Enroll in Parenting Class",
      targetDate: isoDaysFromToday(60),
      progress: 0,
      status: "Active",
      category: "Family",
      parentId: null,
      goalText: "Register for and start the community parenting class.",
      enrollee: "Rachel Nguyen",
      comments: [],
    },
    {
      id: 11,
      goal: "Schedule a Health Check-up",
      targetDate: isoDaysFromToday(20),
      progress: 50,
      status: "On Track",
      category: "Wellness",
      parentId: null,
      goalText: "Book and attend an annual check-up with a primary care provider.",
      enrollee: "Rachel Nguyen",
      comments: [],
    },
  ],
  9: [
    // Tasha Coleman
    {
      id: 12,
      goal: "Earn Food Handler Certificate",
      targetDate: isoDaysFromToday(-15),
      progress: 100,
      status: "Achieved",
      category: "Employment",
      parentId: null,
      goalText: "Complete the food handler course and pass the exam.",
      enrollee: "Tasha Coleman",
      comments: [],
    },
    {
      id: 13,
      goal: "Open a Savings Account",
      targetDate: isoDaysFromToday(30),
      progress: 90,
      status: "On Track",
      category: "Financial",
      parentId: null,
      goalText: "Open a savings account and set up an automatic deposit.",
      enrollee: "Tasha Coleman",
      comments: [],
    },
  ],
}

// Session-only store (prototype): member goals survive tab/page switches.
let memberGoalsCache: Record<number, any[]> | null = null

/**
 * Supervisor "Viewing" selection (Community care 001; moved to the page
 * header by US 20293): "My Members" or the members of anyone who reports to
 * the current user, directly or indirectly. It scopes the whole My Members
 * page — the list, the summary cards and every side-panel section. Users
 * without reports get no select.
 */
export function CommunityCareViewingSelect({
  value,
  onChange,
}: {
  value: number
  onChange: (staffId: number) => void
}) {
  const myReports = reportsOf(CURRENT_COMMUNITY_CARE_STAFF_ID)
  if (myReports.length === 0) return null
  return (
    <div className="flex items-center gap-2 max-md:w-full">
      <Label
        htmlFor="cc-viewing-staff"
        className="text-[13px] font-medium"
        style={{ color: "var(--slds-g-color-text-default)" }}
      >
        Viewing
      </Label>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger
          id="cc-viewing-staff"
          surface="base"
          className="w-[220px] h-9 max-md:w-auto max-md:flex-1 max-md:min-w-0 max-md:h-11"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={String(CURRENT_COMMUNITY_CARE_STAFF_ID)}>
            My Members
          </SelectItem>
          {myReports.map((s) => (
            <SelectItem key={s.constituentId} value={String(s.constituentId)}>
              {`${s.firstName}'s Members`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function CommunityCareMemberPage({
  embedded = false,
  memberId,
  viewingStaffId: viewingStaffIdProp,
}: {
  /** Rendered inside the Community Care "My Members" tab: no member header
   *  and no summary cards; the section list sits flush. */
  embedded?: boolean
  memberId?: number
  /** US 20293: the "Viewing" selection made in the Community Care page
   *  header. Omitted → this page shows the select in its own header. */
  viewingStaffId?: number
} = {}) {
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams()
  const id = memberId != null ? String(memberId) : params.id
  const member = CONSTITUENTS.find(
    (c) =>
      String(c.id) === id &&
      c.type === "Individual" &&
      hasRole(c, "Community Care Member"),
  )
  const restrictions = useCampusRestrictions(
    member ? String(member.id) : undefined,
  )
  const status = member ? getConstituentStatus(member) : null
  const statusCfg =
    status === "Active"
      ? { dot: "#2e7d32", bg: "#e8f5e9", text: "#1b5e20", border: "#a5d6a7" }
      : { dot: "#757575", bg: "#f5f5f5", text: "#424242", border: "#bdbdbd" }
  const contactItems = member
    ? [
        ...(member.phone ? [{ icon: Phone, label: member.phone }] : []),
        ...(member.email ? [{ icon: Mail, label: member.email }] : []),
      ]
    : []
  const [section, setSection] = useState(0)
  // Phones (< md): the section list becomes a full-width Select above the
  // content and tables re-stack as Card rows. Desktop/tablet unchanged.
  const isMobile = useIsMobile()
  // US 20512: if a phone-hidden section is open when the screen becomes
  // phone width, show My Members.
  useEffect(() => {
    if (isMobile && PHONE_HIDDEN_SECTIONS.has(SECTIONS[section].trim())) {
      setSection(0)
    }
  }, [isMobile, section])
  const [role, setRole] = useState("all")
  const [program, setProgram] = useState("all")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  // Supervisor view (Community care 001, PROTOTYPE team data): "My
  // Members" or the members of anyone who reports to the current user,
  // directly or indirectly. US 20293: chosen at the page level (Community
  // Care page header, or this page's header when standalone) and applied
  // to the list, STATS cards, Upcoming Birthdays AND every side-panel
  // section (CommunityCareViewingScope).
  const [ownViewingStaffId, setOwnViewingStaffId] = useState(
    CURRENT_COMMUNITY_CARE_STAFF_ID,
  )
  const viewingStaffId = viewingStaffIdProp ?? ownViewingStaffId
  useEffect(() => {
    setPage(1)
  }, [viewingStaffId])
  const viewingSelf = viewingStaffId === CURRENT_COMMUNITY_CARE_STAFF_ID
  const viewedStaff = COMMUNITY_CARE_TEAM.find(
    (s) => s.constituentId === viewingStaffId,
  )
  const viewedMemberIds = new Set(viewedStaff?.memberIds ?? [])
  const viewedRows = viewingSelf
    ? MEMBER_ROWS
    : MEMBER_ROWS.filter((r) => viewedMemberIds.has(r.id))
  // Names every side-panel table is limited to (null = My Members, all).
  const viewingScope = viewingSelf ? null : viewedRows.map((r) => r.name)
  type SortKey = "name" | "role" | "program" | "dob" | "lastContact"
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc")
  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDir("asc")
    }
    setPage(1)
  }
  const sortHead = (key: SortKey, label: string, width: string) => {
    const active = sortKey === key
    return (
      <TableHead
        variant="slds"
        size="md"
        active={active}
        className={width}
        aria-sort={
          active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          onClick={() => handleSort(key)}
          className="inline-flex items-center gap-1 uppercase [font:inherit] [letter-spacing:inherit] outline-none focus-visible:underline"
        >
          {label}
          <ChevronDown
            aria-hidden="true"
            className={`h-3 w-3 ${
              active ? (sortDir === "asc" ? "rotate-180" : "") : "opacity-30"
            }`}
          />
        </button>
      </TableHead>
    )
  }
  const [view, setView] = useState<"list" | "card">("card")
  type MemberRow = typeof MEMBER_ROWS[number]
  // RSVP shown after each name: latest RSVP saved on a connection for this
  // member, else a sample value (prototype).
  type Rsvp = "Accept" | "Tentative" | "Decline" | "No Response"
  const rsvpFor = (r: MemberRow): Rsvp => {
    for (let i = connections.length - 1; i >= 0; i--) {
      const list = ((connections[i] as any).participantList ?? []) as {
        participant: string
        rsvp?: string
      }[]
      const hit = list.find(
        (p) =>
          p.rsvp &&
          (p.participant === r.name || p.participant.startsWith(`${r.name} (`)),
      )
      if (hit) return hit.rsvp as Rsvp
    }
    return (["Accept", "Tentative", "Decline", "No Response"] as const)[(r.id - 1) % 4]
  }
  // Community Care Event: RSVP counts (Accept / Tentative / Decline / No
  // Response) from the saved participants; sample split when none saved.
  const rsvpSummary = (c: Connection) => {
    const list = ((c as any).participantList ?? []) as {
      role?: string
      rsvp?: string
    }[]
    const invited = list.filter((p) => p.role !== "Organizer")
    const counts = { Accept: 0, Tentative: 0, Decline: 0, "No Response": 0 }
    if (invited.length) {
      for (const p of invited) {
        const k = (p.rsvp || "No Response") as keyof typeof counts
        counts[k] = (counts[k] ?? 0) + 1
      }
    } else {
      const n = Math.max(
        1,
        (c.participants || "").split(", ").filter(Boolean).length,
      )
      counts.Accept = Math.ceil(n * 0.6)
      counts.Tentative = Math.min(n - counts.Accept, 1)
      counts.Decline = Math.min(n - counts.Accept - counts.Tentative, 1)
      counts["No Response"] =
        n - counts.Accept - counts.Tentative - counts.Decline
    }
    const items = [
      { k: "Accept", Icon: CheckCircle2, color: "#2e844a" },
      { k: "Tentative", Icon: HelpCircle, color: "#706e6b" },
      { k: "Decline", Icon: XCircle, color: "#c23934" },
      { k: "No Response", Icon: Clock, color: "#d97706" },
    ] as const
    return (
      <span
        className="ml-1.5 inline-flex items-center gap-1.5 text-[11px] font-normal leading-none whitespace-nowrap align-middle"
        style={{ color: "var(--slds-g-color-text-weak)" }}
      >
        (RSVP
        {items.map(({ k, Icon, color }) => (
          <span key={k} className="inline-flex items-center gap-0.5" title={`${k}: ${counts[k]}`}>
            <Icon aria-hidden="true" className="h-3.5 w-3.5" fill={color} stroke="#ffffff" strokeWidth={2.5} />
            {counts[k]}
            <span className="sr-only">{k}</span>
          </span>
        ))}
        )
      </span>
    )
  }
  const rsvpIcon = (r: MemberRow) => {
    const v = rsvpFor(r)
    const cfg =
      v === "Accept"
        ? { Icon: CheckCircle2, color: "#2e844a", label: "RSVP: Accept" }
        : v === "Tentative"
          ? { Icon: HelpCircle, color: "#706e6b", label: "RSVP: Tentative" }
          : v === "Decline"
            ? { Icon: XCircle, color: "#c23934", label: "RSVP: Decline" }
            : { Icon: Clock, color: "#d97706", label: "RSVP: No Response" }
    return (
      <span
        className="inline-flex items-center gap-0.5 flex-shrink-0 text-[11px] leading-none"
        style={{ color: "var(--slds-g-color-text-weak)" }}
        title={cfg.label}
      >
        (RSVP
        {/* Filled icon: coloured circle, white glyph */}
        <cfg.Icon
          aria-hidden="true"
          className="h-3.5 w-3.5 ml-0.5"
          fill={cfg.color}
          stroke="#ffffff"
          strokeWidth={2.5}
        />
        <span className="sr-only">{v}</span>)
      </span>
    )
  }
  // US 20512: the member name opens the Constituent profile (same link button
  // as the Community Care tab) when the row has a Constituent record
  // (`constituentId`); otherwise it stays plain text.
  const memberName = (r: MemberRow) => {
    const constituent =
      r.constituentId != null
        ? CONSTITUENTS.find((c) => c.id === r.constituentId)
        : undefined
    return constituent ? (
      <button
        type="button"
        onClick={() =>
          navigate(`/constituents/${constituent.id}`, {
            state: {
              backTo: `${location.pathname}${location.search}`,
              backLabel: "My Members",
            },
          })
        }
        className="max-md:min-h-11 text-left font-medium break-words hover:underline focus-visible:underline outline-none"
        style={{ color: "var(--color-link-blue)", fontSize: "inherit" }}
        title={`View profile for ${r.name}`}
      >
        {r.name}
      </button>
    ) : (
    <span
      className="inline-flex items-center gap-1.5 min-w-0"
      style={{ color: "var(--slds-g-color-text-default)" }}
    >
      <span className="truncate max-md:whitespace-normal max-md:break-words">{r.name}</span>
    </span>
    )
  }
  const memberActions = (r: MemberRow) => (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        className="rounded-full border-[#145F33] text-[#145F33] max-md:h-11"
        onClick={() => memberGoals.openGoals({ id: r.id, name: r.name })}
      >
        {isMobile ? "Update goal" : "Goals"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full border-[#145F33] text-[#145F33] max-md:h-11"
        onClick={() => {
          setViewingObservation(null)
          setAddingObservation(false)
          setObserving({
            id: r.id,
            name: r.name,
            program: r.program,
            profileId: profileIdFor(r.name),
          })
        }}
      >
        {isMobile ? "Add observation" : "Observation"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full border-[#145F33] text-[#145F33] max-md:h-11"
        onClick={() => {
          setEditingConnection(null)
          setConnectionFor(r)
        }}
      >
        {isMobile ? "Add connection" : "Add Connection"}
      </Button>
    </div>
  )
  // New Connection: the shared Admissions Connection / Interaction dialog.
  // Saved connections live in page memory only (prototype).
  const [connectionFor, setConnectionFor] = useState<MemberRow | null>(null)
  // "Add Connection" in My Members: no preset member; members are picked in
  // the dialog's Members multi-select.
  const [groupConnectionOpen, setGroupConnectionOpen] = useState(false)
  // Connections table actions: view (read-only) / edit / delete.
  const [viewOnlyConn, setViewOnlyConn] = useState(false)
  const [deleteConnId, setDeleteConnId] = useState<string | null>(null)
  const openConnection = (c: Connection, readOnlyView: boolean) => {
    setViewOnlyConn(readOnlyView)
    setEditingConnection(c)
    setConnectionFor({
      id: -1,
      name: member?.name ?? "",
      roles: [],
      relationship: "",
      program: member?.program ?? "",
      assigned: "",
      lastContact: "",
    } as unknown as MemberRow)
  }
  // Add Connection opened from the Connections section (shows Members).
  const [connectionsTabAdd, setConnectionsTabAdd] = useState(false)
  const allConnectionNames = MEMBER_ROWS.map((r) => r.name)
  const [editingConnection, setEditingConnection] = useState<Connection | null>(
    null,
  )
  // Session cache per page member so added connections survive tab switches.
  const [connections, setConnectionsState] = useState<Connection[]>(
    () => connectionCache.get(id ?? "") ?? mockConnections(member?.name ?? ""),
  )
  const setConnections: typeof setConnectionsState = (next) =>
    setConnectionsState((prev) => {
      const value = typeof next === "function" ? next(prev) : next
      connectionCache.set(id ?? "", value)
      return value
    })
  // Summary cards: Community Care Events → Upcoming Events; every other
  // connection → Upcoming Connection. Viewing a report's members: only
  // connections with at least one of those members.
  const viewedNames = new Set(viewedRows.map((r) => r.name))
  const statConnections = viewingSelf
    ? connections
    : connections.filter((c) =>
        connectionMember(c)
          .split(", ")
          .some((n) => viewedNames.has(n.replace(/\s*\([^)]*\)\s*$/, ""))),
      )
  const eventCount = statConnections.filter(
    (c) => c.type === "Community Care Event",
  ).length
  // Upcoming Birthdays (Community care 001): all viewed members (not the
  // filtered rows) whose birthday falls today through today + 30 days.
  const upcomingBirthdayIds = new Set(
    viewedRows.filter((r) => hasUpcomingBirthday(r.dob, new Date())).map(
      (r) => r.id,
    ),
  )
  const [birthdaysOnly, setBirthdaysOnly] = useState(false)
  const statValue = (label: string, fallback: number) =>
    label === "UPCOMING EVENTS"
      ? eventCount
      : label === "UPCOMING CONNECTION"
        ? statConnections.length - eventCount
        : label === "UPCOMING BIRTHDAYS"
          ? upcomingBirthdayIds.size
          : label === "MY MEMBERS" && !viewingSelf
            ? viewedRows.length
            : fallback
  const connFilters = useCommunityCareConnectionFilters(
    connections.filter((c) =>
      inViewingScope(viewingScope, connectionMember(c)),
    ),
    "ccm",
  )
  // A ref, not state: the dialog asks for many ids in one pass and each
  // must be unique (they are the participant rows' keys).
  const nextParticipantId = useRef(1000)
  const getNextParticipantId = () => nextParticipantId.current++
  const [observing, setObserving] = useState<ObservationMember | null>(null)
  // Add Observation (Observations section): member chosen in the form.
  const [addingObservation, setAddingObservation] = useState(false)
  const [viewingObservation, setViewingObservation] =
    useState<FeedObservation | null>(null)
  // Kept in a session cache per page member so observations added from
  // My Members still show under Observations after switching tabs/pages.
  const [observations, setObservationsState] = useState<FeedObservation[]>(
    () =>
      observationCache.get(id ?? "") ??
      mockObservations(getDemoUserName(), member?.name ?? ""),
  )
  const setObservations: typeof setObservationsState = (next) =>
    setObservationsState((prev) => {
      const value = typeof next === "function" ? next(prev) : next
      observationCache.set(id ?? "", value)
      return value
    })
  const profileIdFor = (name: string) =>
    CONSTITUENTS.find((c) => c.name === name)?.id ?? findYouthIdByName(name)

  // Member Goals & Progress (Community care 001): the shared Goals modal,
  // with its own goals keyed by member id (never the youth goals).
  const memberGoals = useGoalsProgress<{ id: number; name: string }>(
    memberGoalsCache ?? MEMBER_GOALS_SEED,
  )
  useEffect(() => {
    memberGoalsCache = memberGoals.goalsData
  }, [memberGoals.goalsData])
  // Goals dashboard "+ New Goal": the modal first asks for the member.
  const [goalsPickingMember, setGoalsPickingMember] = useState(false)

  const rows = viewedRows.filter(
    (r) =>
      (role === "all" || r.relationship === role) &&
      (program === "all" || r.program === program) &&
      (!birthdaysOnly || upcomingBirthdayIds.has(r.id)) &&
      r.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const sortedRows = sortKey
    ? [...rows].sort((a, b) => {
        const v = (r: MemberRow) =>
          sortKey === "name"
            ? r.name
            : sortKey === "role"
              ? r.relationship
              : sortKey === "program"
                ? r.program
                : // MM/DD/YYYY -> YYYYMMDD so it compares chronologically
                  (sortKey === "dob" ? r.dob : r.lastContact).replace(
                    /(\d{2})\/(\d{2})\/(\d{4})/,
                    "$3$1$2",
                  )
        const c = v(a).localeCompare(v(b), undefined, { sensitivity: "base" })
        return sortDir === "asc" ? c : -c
      })
    : rows
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = sortedRows.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )
  const programs: readonly string[] = COMMUNITY_NEED_OPTIONS
  const roleOptions = Array.from(
    new Set(MEMBER_ROWS.map((r) => r.relationship)),
  ).sort()

  return (
    <div className="h-full flex flex-col">
      {!embedded && (
      <header
        className="px-6 py-4 space-y-3"
        style={{
          backgroundColor: "var(--slds-g-color-background-base)",
          borderBottom: "1px solid var(--slds-g-color-border-base-1)",
        }}
      >
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-[12px]"
        >
          <button
            type="button"
            onClick={() => navigate("/community-care")}
            className="hover:underline outline-none focus-visible:underline"
            style={{ color: "var(--color-link-blue)", fontSize: "inherit" }}
          >
            Community Care
          </button>
          <ChevronRight
            aria-hidden="true"
            className="h-3 w-3"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          />
          <span
            aria-current="page"
            className="font-medium"
            style={{ color: "var(--slds-g-color-text-default)" }}
          >
            {member?.name ?? "Member not found"}
          </span>
        </nav>
        {member && (
          <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="h-12 w-12 flex-shrink-0 rounded-full flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: "var(--color-brand-primary)" }}
            >
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1
                  className="text-[20px] font-bold"
                  style={{ color: "var(--slds-g-color-text-default)" }}
                >
                  {member.name}
                </h1>
                {restrictions && <RestrictionsIndicator read={restrictions} />}
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold leading-none"
                  style={{
                    backgroundColor: statusCfg.bg,
                    border: `1px solid ${statusCfg.border}`,
                    color: statusCfg.text,
                  }}
                  aria-label={`Status: ${status}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: statusCfg.dot }}
                  />
                  {status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span
                  className="flex items-center gap-1.5 font-medium"
                  style={{ color: "var(--slds-g-color-text-default)" }}
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  {member.type}
                </span>
                <span
                  aria-hidden="true"
                  style={{ color: "var(--slds-g-color-text-weak)" }}
                >
                  •
                </span>
                <Badge variant="outline" className="rounded-full font-medium">
                  {member.role}
                </Badge>
                {contactItems.length > 0 && (
                  <>
                    <span
                      aria-hidden="true"
                      style={{ color: "var(--slds-g-color-text-weak)" }}
                    >
                      •
                    </span>
                    <ContactMetaRow
                      items={contactItems}
                      className="text-[13px]"
                    />
                  </>
                )}
              </div>
            </div>
          </div>
          {/* US 20293: Viewing at the page level (standalone page). */}
          {viewingStaffIdProp === undefined && (
            <CommunityCareViewingSelect
              value={viewingStaffId}
              onChange={setOwnViewingStaffId}
            />
          )}
          </div>
        )}
      </header>
      )}

      <div className="flex-1 flex min-h-0">
        {!isMobile && (
        <aside
          className={`w-[208px] flex-shrink-0 overflow-y-auto ${embedded ? "p-0 pb-16" : "p-4 pb-16"}`}
          style={{
            backgroundColor: "var(--slds-g-color-background-base)",
            borderRight: "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <nav
            aria-label="Community Care member sections"
            className="space-y-1"
          >
            {SECTIONS.map((label, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSection(i)}
                aria-current={section === i ? "page" : undefined}
                className={`w-full text-left px-3 py-2.5 text-[13px] ${embedded ? "rounded-none" : "rounded"} outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                  section === i
                    ? "bg-[#145F33] text-white font-medium"
                    : "text-[#080707] hover:bg-[#f3f3f3]"
                }`}
              >
                {label.trim()}
              </button>
            ))}
          </nav>
        </aside>
        )}

        <div className="flex-1 overflow-y-auto p-6 pb-16 max-md:p-4 max-md:pb-16 max-md:min-w-0">
          <CommunityCareViewingScope.Provider value={viewingScope}>
          {isMobile && (
            // Phones: the same sections, order and selection as the left
            // section list, as a full-width Select.
            <div className="mb-4">
              <Select
                value={String(section)}
                onValueChange={(v) => setSection(Number(v))}
              >
                <SelectTrigger
                  surface="base"
                  className="w-full h-11"
                  aria-label="Community Care member sections"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SECTIONS.map((label, i) => PHONE_HIDDEN_SECTIONS.has(label.trim()) ? null : (
                    <SelectItem key={i} value={String(i)} className="min-h-11">
                      {label.trim()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!member ? (
            <p
              className="text-[13px]"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              No Community Care Member was found for this link.
            </p>
          ) : SECTIONS[section] === "Financial Support" ? (
            <CommunityCareFinancialSupport
              memberName={member.name}
              memberRole={member.role}
              memberOptions={MEMBER_ROWS.map((r) => `${r.name} (${r.relationship})`)}
            />
          ) : SECTIONS[section] === "Referral" ? (
            // Same Referrals screen as Admissions > Determination > Referrals.
            <DeterminationView
              referralsOnly
              memberOptions={MEMBER_ROWS.map((r) => `${r.name} (${r.relationship})`)}
            />
          ) : SECTIONS[section] === "Assessments" ? (
            // Same Testing & Assessments screen as Admissions, for this
            // member (records are kept per member).
            <LeadDetailView
              key={member.id}
              lead={{
                ...constituentToLead(member),
                communityCareSsmOnly: true,
                // MEMBER column + member picker: "Name (Relationship)".
                communityCareMemberOptions: MEMBER_ROWS.map(
                  (r) => `${r.name} (${r.relationship})`,
                ),
              }}
              onBack={() => {}}
              initialTab="testing"
              contentOnly
              hideConvertButton
              hidePipelineProgress
              hideStatusSelect
            />
          ) : SECTIONS[section] === "Plans" ? (
            // Same Supplemental Plans screen as Admissions > Treatment
            // Planning, shown on its own (no Treatment Planning sub-tabs).
            <TreatmentPlanningView
              initialSubSection="supplementalPlans"
              supplementalOnly
              showMemberColumn
              memberOptions={MEMBER_ROWS.map((r) => `${r.name} (${r.relationship})`)}
            />
          ) : SECTIONS[section] === "Relationships" ? (
            // Same Relationships + Emergency Contacts screen as Admissions.
            <RelationshipsSection
              subjectName={member.name}
              showEmergencyContacts={false}
              relationshipOptions={["Housing Coordinator", "Vocation Coach", "Care Manager", "Therapist"]}
              relationshipColumnLabel="RELATIONSHIP"
              memberOptions={MEMBER_ROWS.map((r) => `${r.name} (${r.relationship})`)}
            />
          ) : SECTIONS[section] === "Goals" ? (
            // Member goals dashboard: same goals data + modal as the
            // My Members Goals button.
            <CommunityCareMemberGoals
              memberGoals={memberGoals}
              memberRows={viewedRows}
              onNewGoal={() => {
                memberGoals.setViewingPerson(null)
                setGoalsPickingMember(true)
                memberGoals.setOpen(true)
              }}
            />
          ) : SECTIONS[section] === "Observations" ? (
            <div className="space-y-3">
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setViewingObservation(null)
                  setAddingObservation(true)
                  // Placeholder opens the form; the member is picked inside.
                  setObserving({ id: -1, name: "", program: "", profileId: null })
                }}
              >
                <Plus aria-hidden="true" />
                Add Observation
              </Button>
            </div>
            <CommunityCareObservationsFeed
              observations={observations.filter((o) =>
                inViewingScope(viewingScope, o.memberName),
              )}
              currentUser={getDemoUserName()}
              pageMemberName={member.name}
              onOpenObservation={(o) => {
                const row = MEMBER_ROWS.find((r) => r.name === o.memberName)
                setViewingObservation(o)
                setAddingObservation(false)
                setObserving({
                  id: row?.id ?? o.memberId,
                  name: o.memberName,
                  program: row?.program ?? member.program,
                  profileId: profileIdFor(o.memberName),
                })
              }}
            />
            </div>
          ) : SECTIONS[section] === "Connections" ? (
            <section
              aria-label="Connections"
              className="overflow-hidden"
              style={card}
            >
              <div
                className="px-5 py-3 border-b border-border flex items-center justify-between gap-3 max-md:flex-col max-md:items-stretch max-md:px-4"
                style={{ backgroundColor: "var(--slds-g-color-background-alt)" }}
              >
                <h2
                  className="text-[13px] font-semibold"
                  style={{ color: "var(--slds-g-color-text-default)" }}
                >
                  Connections
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {connFilters.searchBox}
                  <Button
                    className="max-md:w-full max-md:h-11"
                    onClick={() => {
                      // A connection for the member whose page this is.
                      setEditingConnection(null)
                      setConnectionsTabAdd(true)
                      setConnectionFor({
                        id: member.id,
                        name: member.name,
                        roles: [member.role],
                        program: member.program,
                        assigned: "",
                        lastContact: "",
                      } as MemberRow)
                    }}
                  >
                    <Plus aria-hidden="true" />
                    Add Connection
                  </Button>
                  {connFilters.filtersButton}
                </div>
              </div>
              {connFilters.panel}
              {connections.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={Network}
                    title="No connections yet"
                    description="Use Add Connection above, or Add Connection in My Members, to add one."
                    className="py-6"
                  />
                </div>
              ) : isMobile ? (
                // Phones: the same filtered connections as Card rows.
                connFilters.visible.length === 0 ? (
                  <p
                    className="px-4 py-6 text-center text-[13px]"
                    style={{ color: "var(--slds-g-color-text-weak)" }}
                  >
                    No connections match your search or filters.
                  </p>
                ) : (
                  <MobileCardList label="Connections">
                    {connFilters.visible.map((c) => (
                      <MobileRecordCard
                        key={c.id}
                        title={
                          <>
                            <button
                              type="button"
                              onClick={() => openConnection(c, true)}
                              className="min-h-11 text-left break-words hover:underline focus-visible:underline outline-none"
                              style={{ color: "var(--color-link-blue)", fontSize: "inherit", fontWeight: "inherit" }}
                              title={`View ${c.type}`}
                            >
                              {c.type === "Community Care File Request"
                                ? "File Request"
                                : c.type}
                            </button>
                            {c.type === "Community Care Event" &&
                              rsvpSummary(c)}
                          </>
                        }
                        fields={[
                          [
                            "Members",
                            (withRelationships(
                              (c as Connection & { memberName?: string })
                                .memberName ||
                                c.participants ||
                                "",
                            ) || "—"),
                          ],
                          [
                            "Start Date & Time",
                            <button
                              type="button"
                              onClick={() => openConnection(c, true)}
                              className="min-h-11 text-left hover:underline focus-visible:underline outline-none"
                              style={{ color: "var(--color-link-blue)", fontSize: "inherit" }}
                              title={`View ${c.type}`}
                            >
                              {c.startDate} {to12h(c.startTime)}
                            </button>,
                          ],
                          ["Status", c.status || "—"],
                        ]}
                        moreFields={[
                          ["Sub Type", connectionSubType(c.type)],
                          [
                            "End Date & Time",
                            c.endDate ? `${c.endDate} ${to12h(c.endTime)}` : "—",
                          ],
                          ["Location", c.location || "—"],
                          [
                            "Attended",
                            <Checkbox
                              checked={!!c.attended}
                              disabled
                              aria-label={`Attended: ${c.attended ? "Yes" : "No"}`}
                            />,
                          ],
                        ]}
                        menuLabel={
                          c.type === "Community Care File Request"
                            ? "File Request"
                            : c.type
                        }
                        menu={[
                          {
                            label: "View",
                            icon: <Eye aria-hidden="true" />,
                            onSelect: () => openConnection(c, true),
                          },
                          {
                            label: "Edit",
                            icon: <Pencil aria-hidden="true" />,
                            onSelect: () => openConnection(c, false),
                          },
                          {
                            label: "Delete",
                            icon: <Trash2 aria-hidden="true" />,
                            onSelect: () => setDeleteConnId(c.id),
                            destructive: true,
                          },
                        ]}
                      />
                    ))}
                  </MobileCardList>
                )
              ) : (
                <div className="overflow-x-auto">
                  <Table style={{ minWidth: "1100px" }}>
                    <TableHeader>
                      <TableRow>
                        {[
                          "CONNECTION TYPE",
                          "MEMBERS",
                          "SUB TYPE",
                          "START DATE & TIME",
                          "END DATE & TIME",
                          "LOCATION",
                          "ATTENDED",
                          "STATUS",
                          "ACTIONS",
                        ].map((h) => (
                          <TableHead
                            key={h}
                            variant="slds"
                            size="md"
                            className={h === "ATTENDED" ? "text-center" : h === "ACTIONS" ? "text-right" : undefined}
                          >
                            {h}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {connFilters.visible.length === 0 && (
                        <TableRow>
                          <TableCell
                            colSpan={9}
                            className="px-4 py-6 text-center"
                            style={{ color: "var(--slds-g-color-text-weak)" }}
                          >
                            No connections match your search or filters.
                          </TableCell>
                        </TableRow>
                      )}
                      {connFilters.visible.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="px-4 font-medium">
                            {/* Click opens the connection in view mode. */}
                            <button
                              type="button"
                              onClick={() => openConnection(c, true)}
                              className="text-left hover:underline focus-visible:underline outline-none"
                              style={{ color: "var(--color-link-blue)", fontSize: "inherit", fontWeight: "inherit" }}
                              title={`View ${c.type}`}
                            >
                              {c.type === "Community Care File Request"
                                ? "File Request"
                                : c.type}
                            </button>
                            {c.type === "Community Care Event" &&
                              rsvpSummary(c)}
                          </TableCell>
                          <TableCell className="px-4 max-w-[280px]" style={{ color: "var(--slds-g-color-text-weak)" }}>
                            <OverflowList
                              maxVisible={1}
                              label="Members"
                              items={(withRelationships(
                                (c as Connection & { memberName?: string })
                                  .memberName ||
                                  c.participants ||
                                  "",
                              ) || "")
                                .split(", ")
                                .filter(Boolean)}
                            />
                          </TableCell>
                          <TableCell className="px-4" style={{ color: "var(--slds-g-color-text-weak)" }}>
                            {connectionSubType(c.type)}
                          </TableCell>
                          <TableCell className="px-4 whitespace-nowrap">
                            {/* Click opens the connection in view mode. */}
                            <button
                              type="button"
                              onClick={() => openConnection(c, true)}
                              className="hover:underline focus-visible:underline outline-none"
                              style={{ color: "var(--color-link-blue)", fontSize: "inherit" }}
                              title={`View ${c.type}`}
                            >
                              {c.startDate} {to12h(c.startTime)}
                            </button>
                          </TableCell>
                          <TableCell className="px-4 whitespace-nowrap" style={{ color: "var(--slds-g-color-text-weak)" }}>
                            {c.endDate ? `${c.endDate} ${to12h(c.endTime)}` : "—"}
                          </TableCell>
                          <TableCell className="px-4" style={{ color: "var(--slds-g-color-text-weak)" }}>
                            {c.location || "—"}
                          </TableCell>
                          <TableCell className="px-4">
                            <div className="flex justify-center">
                              <Checkbox
                                checked={!!c.attended}
                                disabled
                                aria-label={`Attended: ${c.attended ? "Yes" : "No"}`}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="px-4" style={{ color: "var(--slds-g-color-text-weak)" }}>
                            {c.status || "—"}
                          </TableCell>
                          <TableCell className="px-4">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="icon-xs" title="View" aria-label={`View ${c.type}`} onClick={() => openConnection(c, true)}>
                                <Eye aria-hidden="true" />
                              </Button>
                              <Button variant="ghost" size="icon-xs" title="Edit" aria-label={`Edit ${c.type}`} onClick={() => openConnection(c, false)}>
                                <Pencil aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                title="Delete"
                                aria-label={`Delete ${c.type}`}
                                className="text-[#c23934] hover:text-[#c23934]"
                                onClick={() => setDeleteConnId(c.id)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-md:hidden">
                {STATS.map((s, i) => {
                  const content = (
                    <StatCardContent
                      label={s.label}
                      value={statValue(s.label, s.value)}
                      icon={s.icon}
                      bg={s.bg}
                      fg={s.fg}
                    />
                  )
                  // Only Upcoming Birthdays is clickable: it toggles the
                  // My Members filter (Community care 001).
                  return s.label === "UPCOMING BIRTHDAYS" ? (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={birthdaysOnly}
                      title={
                        birthdaysOnly
                          ? "Show all members"
                          : "Show members with a birthday in the next 30 days"
                      }
                      onClick={() => {
                        setBirthdaysOnly((on) => !on)
                        setPage(1)
                      }}
                      className="p-4 flex items-start gap-6 shadow-sm justify-between min-w-0 text-left w-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      style={
                        birthdaysOnly
                          ? {
                              ...card,
                              border: "1px solid #145F33",
                              boxShadow: "inset 0 0 0 1px #145F33",
                            }
                          : card
                      }
                    >
                      {content}
                    </button>
                  ) : (
                    <div
                      key={i}
                      className="p-4 flex items-start gap-6 shadow-sm justify-between min-w-0"
                      style={card}
                    >
                      {content}
                    </div>
                  )
                })}
              </div>

              <section
                aria-label="My Members"
                className="overflow-hidden flex flex-col min-h-[480px]"
                style={card}
              >
                <div className="px-5 py-2 flex flex-wrap items-center justify-between gap-3 border-b border-border max-md:px-4">
                  <h2
                    className="text-[13px] font-semibold"
                    style={{ color: "var(--slds-g-color-text-default)" }}
                  >
                    My Members
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 max-md:w-full">
                    <Select
                      value={role}
                      onValueChange={(v) => {
                        setRole(v)
                        setPage(1)
                      }}
                    >
                      <SelectTrigger
                        surface="base"
                        className="w-[180px] h-9 max-md:w-full max-md:h-11"
                        aria-label="Filter by relationship"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Relationships</SelectItem>
                        {roleOptions.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={program}
                      onValueChange={(v) => {
                        setProgram(v)
                        setPage(1)
                      }}
                    >
                      <SelectTrigger
                        surface="base"
                        className="w-[200px] h-9 max-md:w-full max-md:h-11"
                        aria-label="Filter by community need"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Community Needs</SelectItem>
                        {programs.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="relative w-[270px] max-md:w-full">
                      <Search
                        aria-hidden="true"
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 z-10"
                        style={{ color: "var(--slds-g-color-text-weak)" }}
                      />
                      <Input
                        aria-label="Search members"
                        placeholder="Search Members"
                        surface="base"
                        className="pl-9 h-9 w-full text-[13px] max-md:h-11"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value)
                          setPage(1)
                        }}
                      />
                    </div>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={view}
                      onValueChange={(v) => v && setView(v as "list" | "card")}
                      aria-label="Members layout"
                      // Phones always show the card layout.
                      className="max-md:hidden"
                    >
                      <ToggleGroupItem
                        value="card"
                        aria-label="Card view"
                        title="Card view"
                        className="data-[state=on]:!bg-[#145F33] data-[state=on]:!text-white"
                      >
                        <LayoutGrid aria-hidden="true" />
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="list"
                        aria-label="List view"
                        title="List view"
                        className="data-[state=on]:!bg-[#145F33] data-[state=on]:!text-white"
                      >
                        <List aria-hidden="true" />
                      </ToggleGroupItem>
                    </ToggleGroup>
                    {isMobile && (
                      // Phones: the List view's sortable headers, as one control.
                      <MobileSortControl
                        options={[
                          { value: "name", label: "Name" },
                          { value: "role", label: "Relationship" },
                          { value: "program", label: "Community Need" },
                          { value: "dob", label: "DOB" },
                          { value: "lastContact", label: "Last Contact" },
                        ]}
                        value={sortKey}
                        direction={sortDir}
                        onSort={(k) => handleSort(k as SortKey)}
                      />
                    )}
                    <Button
                      className="max-md:w-full max-md:h-11"
                      onClick={() => {
                        setEditingConnection(null)
                        setConnectionFor(null)
                        setGroupConnectionOpen(true)
                      }}
                    >
                      <Plus aria-hidden="true" />
                      Add Connection
                    </Button>
                  </div>
                </div>

                {view === "card" || isMobile ? (
                  <div className="flex-1 p-4 max-md:p-3">
                    {rows.length === 0 ? (
                      <p
                        className="py-6 text-center text-[13px]"
                        style={{ color: "var(--slds-g-color-text-weak)" }}
                      >
                        No members match your filters.
                      </p>
                    ) : (
                      <ul
                        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
                        aria-label="Members"
                      >
                        {pageRows.map((r) => (
                          <li
                            key={r.id}
                            className="p-4 flex flex-col gap-3"
                            style={card}
                          >
                            <div className="text-[14px] font-semibold min-w-0">
                              {memberName(r)}
                            </div>
                            <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-[13px]">
                              <dt
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                Relationship
                              </dt>
                              <dd className="truncate">{r.relationship}</dd>
                              <dt
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                Community Need
                              </dt>
                              <dd>{r.program}</dd>
                              <dt
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                DOB
                              </dt>
                              <dd>{r.dob}</dd>
                              <dt
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                Last Contact
                              </dt>
                              <dd>{r.lastContact}</dd>
                            </dl>
                            {memberActions(r)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 overflow-x-auto">
                    <Table
                      className="table-fixed"
                      style={{ minWidth: "960px" }}
                    >
                      <TableHeader>
                        <TableRow>
                          {sortHead("name", "NAME", "w-[17%]")}
                          {sortHead("role", "RELATIONSHIP", "w-[13%]")}
                          {sortHead("program", "COMMUNITY NEED", "w-[13%]")}
                          {sortHead("dob", "DOB", "w-[10%]")}
                          {sortHead("lastContact", "LAST CONTACT", "w-[12%]")}
                          <TableHead
                            variant="slds"
                            size="md"
                            className="w-[35%]"
                          >
                            ACTIONS
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="px-4 py-6 text-center"
                              style={{ color: "var(--slds-g-color-text-weak)" }}
                            >
                              No members match your filters.
                            </TableCell>
                          </TableRow>
                        ) : (
                          pageRows.map((r) => (
                            <TableRow key={r.id}>
                              <TableCell className="px-4">
                                {memberName(r)}
                              </TableCell>
                              <TableCell
                                className="px-4 truncate"
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                {r.relationship}
                              </TableCell>
                              <TableCell
                                className="px-4"
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                {r.program}
                              </TableCell>
                              <TableCell
                                className="px-4"
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                {r.dob}
                              </TableCell>
                              <TableCell
                                className="px-4"
                                style={{
                                  color: "var(--slds-g-color-text-weak)",
                                }}
                              >
                                {r.lastContact}
                              </TableCell>
                              <TableCell className="px-4">
                                {memberActions(r)}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {isMobile ? (
                  <MobilePager
                    page={safePage}
                    totalPages={totalPages}
                    onPrevious={() => setPage((p) => Math.max(1, p - 1))}
                    onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
                  />
                ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-border">
                  <PaginationInfo
                    start={rows.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}
                    end={Math.min(safePage * PAGE_SIZE, rows.length)}
                    total={rows.length}
                    label="records"
                  />
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="icon-xs"
                      aria-label="Previous page"
                      disabled={safePage === 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft aria-hidden="true" />
                    </Button>
                    <PaginationPageLabel
                      current={safePage}
                      total={totalPages}
                    />
                    <Button
                      variant="outline"
                      size="icon-xs"
                      aria-label="Next page"
                      disabled={safePage === totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                    >
                      <ChevronRight aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                )}
              </section>
            </div>
          )}
          </CommunityCareViewingScope.Provider>
        </div>
      </div>
      <ConnectionFormDialog
        isOpen={connectionFor !== null || groupConnectionOpen}
        onOpenChange={(open) => {
          if (!open) {
            setViewOnlyConn(false)
            setConnectionsTabAdd(false)
            setGroupConnectionOpen(false)
            setConnectionFor(null)
            setEditingConnection(null)
          }
        }}
        editingConnection={editingConnection}
        setEditingConnection={setEditingConnection}
        readOnly={viewOnlyConn}
        onEditFromView={() => setViewOnlyConn(false)}
        connections={connections}
        // Tag each newly saved connection with the member it was opened for.
        setConnections={(update) =>
          setConnections((prev) => {
            const next = typeof update === "function" ? update(prev) : update
            const memberName = connectionFor?.name ?? ""
            // Group connections carry their picked members in participants.
            return next.map((c) =>
              prev.some((p) => p.id === c.id)
                ? c
                : {
                    ...c,
                    memberName: c.participants || memberName,
                  } as Connection & { memberName: string },
            )
          })
        }
        getNextParticipantId={getNextParticipantId}
        communityCareMemberContext
        participantEmailFallback={memberRowEmail}
        typeOptionsOverride={COMMUNITY_CARE_CONNECTION_TYPES}
        newConnectionTitle="New Connection"
        // Name multi-select (all grid names, all selected) only for the
        // top-right Add Connection. A row's New Connection is for that
        // member alone, so it has no Name field.
        // Connections tab Add Connection: a Members multi-select of My
        // Members ("Name (Role)"), nothing preselected.
        memberOptions={
          connectionsTabAdd
            ? MEMBER_ROWS.map((r) => `${r.name} (${r.relationship})`)
            : groupConnectionOpen
              ? allConnectionNames
              : undefined
        }
        initialMembers={
          connectionsTabAdd ? [] : groupConnectionOpen ? allConnectionNames : undefined
        }
        memberFieldLabel={connectionsTabAdd ? "Members" : undefined}
        typeOptionLabels={{ "Community Care File Request": "File Request" }}
        youth={
          connectionFor
            ? {
                id: String(
                  profileIdFor(connectionFor.name) ?? `ccm-${connectionFor.id}`,
                ),
                name: connectionFor.name,
              }
            : undefined
        }
      />
      {/* Member Goals & Progress — shared modal (Community care 001) */}
      <GoalsProgressDialog
        open={memberGoals.open}
        onOpenChange={(open) => {
          memberGoals.setOpen(open)
          if (!open) setGoalsPickingMember(false)
        }}
        person={memberGoals.viewingPerson}
        onClose={() => memberGoals.setViewingPerson(null)}
        title="Member Goals & Progress"
        state={memberGoals}
        // Goals dashboard "+ New Goal": pick the member first (same field
        // as Add Observation), then Add Goal opens for that member.
        memberChoices={
          goalsPickingMember
            ? MEMBER_ROWS.map((r) => ({
                id: r.id,
                name: r.name,
                label: `${r.name} (${r.relationship})`,
              }))
            : undefined
        }
        onChooseMember={(p) => {
          setGoalsPickingMember(false)
          memberGoals.openGoalsWithAdd(p)
        }}
      />
      <CommunityCareObservationSheet
        member={observing}
        memberChoices={
          addingObservation
            ? MEMBER_ROWS.map((r) => ({
                id: r.id,
                name: r.name,
                program: r.program,
                profileId: null,
                label: `${r.name} (${r.relationship})`,
              }))
            : undefined
        }
        viewing={viewingObservation}
        onOpenChange={(open) => {
          if (!open) {
            setObserving(null)
            setAddingObservation(false)
            setViewingObservation(null)
          }
        }}
        onSave={(obs) => {
          if (viewingObservation) {
            // Editing an existing observation: update it in place.
            setObservations((list) =>
              list.map((o) =>
                o === viewingObservation
                  ? {
                      ...o,
                      ...obs,
                      memberId: o.memberId,
                      author: o.author,
                      memberName: o.memberName,
                    }
                  : o,
              ),
            )
            setViewingObservation(null)
          } else {
            setObservations((list) => [
              ...list,
              {
                ...obs,
                author: getDemoUserName(),
                memberName: addingObservation
                  ? (MEMBER_ROWS.find((r) => r.id === obs.memberId)?.name ?? "")
                  : (observing?.name ?? ""),
              },
            ])
          }
          // Add Observation picks the member in the form, so `observing` is
          // only a placeholder there: name the member that was saved.
          const savedFor = addingObservation
            ? MEMBER_ROWS.find((r) => r.id === obs.memberId)?.name
            : observing?.name
          setObserving(null)
          setAddingObservation(false)
          toast.success(`Observation saved for ${savedFor ?? "the member"}.`)
        }}
      />
      {/* Delete connection confirmation */}
      <Dialog open={deleteConnId !== null} onOpenChange={(o) => !o && setDeleteConnId(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Delete Connection</DialogTitle>
            <DialogDescription>
              This connection will be removed. This can't be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConnId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConnections((list) => list.filter((x) => x.id !== deleteConnId))
                setDeleteConnId(null)
                toast.success("Connection deleted.")
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// PROTOTYPE — sample Transitioning data (not real records), so every
// Transitioning screen has something to show the first time it is opened:
//   • Community Care → Transitioning lists eight youth, with their
//     Expected Transition Date;
//   • each youth's Treatment > Transition Planning shows a request history
//     (Pending / Approved / Rejected, some from a Care Planning Meeting),
//     and Constituent Details → Roles shows the Transitioning role;
//   • every Active Program's dashboard "Transition Summaries" card shows
//     Open and / or Awaiting Review summaries (Rachel Clark's Finalized one
//     drops off). Seton, Bosco and Cooke had no youth, so one sample youth
//     each is enrolled there (mockYouthProgramData.ts). A Program #2 and
//     Campbell are Inactive Programs: no active youth, so their card stays
//     empty.
// Every role entry matches what added it (BA call, 11/18/2026: there is no
// manual add): the youth's first request — source "Transition Request",
// same day and person — or a Care Planning Meeting.
// Daniel White (Bernardin) is left without the role on purpose, so Create
// Transition Request (which adds it) or a Care Planning Meeting can still
// be tried from scratch; Jaylen Brooks has no Program, so a request
// without an approver can still be tried.
//
// The stores add each sample set below once — as defaults for a browser
// with nothing saved, and additively for a browser that already has saved
// data — and remember its id (appliedSeeds in the role and request stores),
// so a browser only gets the sets it doesn't have yet.
// Names are the existing mock Program Managers / configured approvers
// (transitionConfig). Dates are relative to today so the story always
// reads as current.
//
// Type-only imports: the stores import this file, never the other way.

import type { TransitioningRoleEvent } from "./transitioningRoleStore";
import type { TransitionRequest } from "./transitionRequestStore";
import type { TransitionSummaryRecord } from "./transitionSummaryStore";

const DEMO_NOW = Date.now();
const DAY = 86_400_000;
/** ISO timestamp `days` before (negative = after) now. */
const iso = (daysAgo: number) =>
  new Date(DEMO_NOW - daysAgo * DAY).toISOString();
/** Local MM/DD/YYYY `days` before (negative = after) today. */
const mdy = (daysAgo: number) => {
  const d = new Date(DEMO_NOW - daysAgo * DAY);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
};

// Expected Transition Dates (future).
const EMILY_DATE = mdy(-75);
const MICHAEL_DATE = mdy(-120);
const ROBERT_FIRST_DATE = mdy(-30);
const ROBERT_DATE = mdy(-90);
const PATRICIA_DATE = mdy(-45);
const GRACE_DATE = mdy(-30);
const MARCUS_DATE = mdy(-60);
const SOFIA_DATE = mdy(-100);
/** Rachel Clark's transition already happened (her External is Finalized). */
const RACHEL_TRANSITION_DATE = mdy(25);

// ─── Transitioning role ─────────────────────────────────────────────────────

const role = (
  youthId: string,
  daysAgo: number,
  source: TransitioningRoleEvent["source"],
  by: string,
): TransitioningRoleEvent => ({
  id: `TR-DEMO-${youthId}`,
  youthId,
  action: "Added",
  at: iso(daysAgo),
  by,
  source,
});

// ─── Transition requests ────────────────────────────────────────────────────

/** Program → name + configured approver (transitionConfig.ts). */
const PROGRAMS = {
  1: { programName: "Self-Awareness", approver: "Maya Bennett" },
  3: { programName: "Bernardin", approver: "Sophia Collins" },
  4: { programName: "Couderc", approver: "Noah Reed" },
  5: { programName: "Seton", approver: "Olivia Brooks" },
  6: { programName: "Bosco", approver: "Lucas Morgan" },
  8: { programName: "Cooke", approver: "Ethan Parker" },
} as const;

function request(r: {
  id: string;
  youthId: string;
  programId: keyof typeof PROGRAMS;
  date: string;
  rationale: string;
  requester: string;
  source: TransitionRequest["source"];
  createdDaysAgo: number;
  dateSetDaysAgo: number;
  decision?: {
    status: "Approved" | "Rejected";
    comment: string;
    daysAgo: number;
  };
}): TransitionRequest {
  const program = PROGRAMS[r.programId];
  return {
    id: r.id,
    youthId: r.youthId,
    expectedTransitionDate: r.date,
    rationale: r.rationale,
    requester: r.requester,
    requestDate: mdy(r.createdDaysAgo),
    status: r.decision?.status ?? "Pending",
    programId: r.programId,
    programName: program.programName,
    approver: program.approver,
    decisionComment: r.decision?.comment ?? "",
    decisionDate: r.decision ? mdy(r.decision.daysAgo) : "",
    decidedBy: r.decision ? program.approver : "",
    source: r.source,
    createdAt: iso(r.createdDaysAgo),
    updatedAt: iso(r.decision?.daysAgo ?? r.dateSetDaysAgo),
    dateSetAt: iso(r.dateSetDaysAgo),
  };
}

// ─── Sample sets (each added once) ─────────────────────────────────────────

export interface TransitioningDemoSeed {
  /** Stored in the role / request stores once this set was added. */
  id: string;
  /** Role entries, oldest first. Skipped for a youth who already has any. */
  roleEvents: TransitioningRoleEvent[];
  /** Requests. Skipped when the id is already saved. */
  requests: TransitionRequest[];
}

export const TRANSITIONING_DEMO_SEEDS: TransitioningDemoSeed[] = [
  {
    // First sample: Self-Awareness, Bernardin and Couderc youth.
    id: "transitioning-demo-v1",
    roleEvents: [
      role("25", 45, "Transition Request", "Linda Moore"), // Rachel Clark (Couderc); her request is in the third set
      role("8", 35, "Transition Request", "Marie Granger"), // Robert Anderson (Self-Awareness)
      role("1", 21, "Care Planning Meeting", "Sohan Jadhavrao"), // Emily Johnson
      role("12", 14, "Care Planning Meeting", "Sohan Jadhavrao"), // Patricia Lee (Bernardin)
      role("2", 9, "Transition Request", "Marie Granger"), // Michael Rodriguez
    ],
    requests: [
      // Emily Johnson — from a Care Planning Meeting, date added, approved.
      request({
        id: "TRQ-DEMO-EMILY",
        youthId: "1",
        programId: 1,
        date: EMILY_DATE,
        rationale: `Initiated from Care Planning Meeting on ${mdy(21)}`,
        requester: "Sohan Jadhavrao",
        source: "Care Planning Meeting",
        createdDaysAgo: 21,
        dateSetDaysAgo: 20,
        decision: {
          status: "Approved",
          comment:
            "Approved. Please schedule the Transition Planning Meeting.",
          daysAgo: 19,
        },
      }),
      // Michael Rodriguez — waiting for the approver.
      request({
        id: "TRQ-DEMO-MICHAEL",
        youthId: "2",
        programId: 1,
        date: MICHAEL_DATE,
        rationale:
          "Michael has met his ITP goals and is ready to plan his move to independent living.",
        requester: "Marie Granger",
        source: "Manual",
        createdDaysAgo: 9,
        dateSetDaysAgo: 9,
      }),
      // Robert Anderson — first request rejected, a newer one pending.
      request({
        id: "TRQ-DEMO-ROBERT-1",
        youthId: "8",
        programId: 1,
        date: ROBERT_FIRST_DATE,
        rationale:
          "Requesting transition planning ahead of Robert's next placement review.",
        requester: "Marie Granger",
        source: "Manual",
        createdDaysAgo: 35,
        dateSetDaysAgo: 35,
        decision: {
          status: "Rejected",
          comment: "Not yet — revisit after the next ITP review.",
          daysAgo: 33,
        },
      }),
      request({
        id: "TRQ-DEMO-ROBERT-2",
        youthId: "8",
        programId: 1,
        date: ROBERT_DATE,
        rationale:
          "Revisited after the ITP review; recommending transition planning.",
        requester: "Marie Granger",
        source: "Manual",
        createdDaysAgo: 3,
        dateSetDaysAgo: 3,
      }),
      // Patricia Lee — from a Care Planning Meeting, approved.
      request({
        id: "TRQ-DEMO-PATRICIA",
        youthId: "12",
        programId: 3,
        date: PATRICIA_DATE,
        rationale: `Initiated from Care Planning Meeting on ${mdy(14)}`,
        requester: "Sohan Jadhavrao",
        source: "Care Planning Meeting",
        createdDaysAgo: 14,
        dateSetDaysAgo: 13,
        decision: { status: "Approved", comment: "Approved.", daysAgo: 12 },
      }),
    ],
  },
  {
    // Second sample: one youth each in Seton, Bosco and Cooke (enrolled in
    // mockYouthProgramData.ts), each with an approved request.
    id: "transitioning-demo-v2",
    roleEvents: [
      role("9410", 33, "Transition Request", "Gloria Nguyen"), // Grace Kim (Cooke)
      role("9403", 26, "Care Planning Meeting", "Sohan Jadhavrao"), // Marcus Bell (Seton)
      role("9404", 15, "Transition Request", "Veronica Miles"), // Sofia Ramirez (Bosco)
    ],
    requests: [
      // Grace Kim — approved; her External summary is already Reviewed.
      request({
        id: "TRQ-DEMO-GRACE",
        youthId: "9410",
        programId: 8,
        date: GRACE_DATE,
        rationale:
          "Grace has completed her ITP goals and is ready to plan her move home.",
        requester: "Gloria Nguyen",
        source: "Manual",
        createdDaysAgo: 33,
        dateSetDaysAgo: 33,
        decision: {
          status: "Approved",
          comment:
            "Approved. Please schedule the Transition Planning Meeting.",
          daysAgo: 31,
        },
      }),
      // Marcus Bell — from a Care Planning Meeting, date added, approved.
      request({
        id: "TRQ-DEMO-MARCUS",
        youthId: "9403",
        programId: 5,
        date: MARCUS_DATE,
        rationale: `Initiated from Care Planning Meeting on ${mdy(26)}`,
        requester: "Sohan Jadhavrao",
        source: "Care Planning Meeting",
        createdDaysAgo: 26,
        dateSetDaysAgo: 25,
        decision: { status: "Approved", comment: "Approved.", daysAgo: 24 },
      }),
      // Sofia Ramirez — approved.
      request({
        id: "TRQ-DEMO-SOFIA",
        youthId: "9404",
        programId: 6,
        date: SOFIA_DATE,
        rationale:
          "Sofia is ready to step down to Community Care support.",
        requester: "Veronica Miles",
        source: "Manual",
        createdDaysAgo: 15,
        dateSetDaysAgo: 15,
        decision: {
          status: "Approved",
          comment: "Approved. Coordinate with Community Care.",
          daysAgo: 13,
        },
      }),
    ],
  },
  {
    // Third sample: Rachel Clark's request — the one that added her role
    // (BA call, 11/18/2026). Its own set, so a browser that already has the
    // first set saved gets it too.
    id: "transitioning-demo-v3",
    roleEvents: [],
    requests: [
      // Rachel Clark — approved; she has since transitioned (her External
      // summary is Finalized).
      request({
        id: "TRQ-DEMO-RACHEL",
        youthId: "25",
        programId: 4,
        date: RACHEL_TRANSITION_DATE,
        rationale:
          "Rachel has met her ITP goals and is ready to plan her transition from Couderc.",
        requester: "Linda Moore",
        source: "Manual",
        createdDaysAgo: 45,
        dateSetDaysAgo: 45,
        decision: {
          status: "Approved",
          comment:
            "Approved. Please schedule the Transition Planning Meeting.",
          daysAgo: 43,
        },
      }),
    ],
  },
];

/** Every sample set's id (test resets mark them all as added). */
export const TRANSITIONING_DEMO_SEED_IDS = TRANSITIONING_DEMO_SEEDS.map(
  (s) => s.id,
);

// ─── Transition Summaries ───────────────────────────────────────────────────
// Added by id as in-memory defaults (transitionSummaryStore.ts), so new
// sample summaries also reach a browser that already has saved data.

const externalContent = (
  youthName: string,
  transitionDate: string,
  finalized?: { by: string; date: string },
) => ({
  youthName,
  dateOfBirth: "",
  admissionDate: "",
  transitionDate,
  lengthOfStay: "",
  generatedDate: "",
  finalizedBy: finalized?.by ?? "",
  finalizedDate: finalized?.date ?? "",
  programHistory: [],
  keyStaffHistory: [],
  narratives: [],
});

/** The report version captured at Ready for Review (US 20103 workflow). */
const capturedReport = (
  summaryId: string,
  youthId: string,
  capturedDaysAgo: number,
  content: ReturnType<typeof externalContent>,
) => ({
  schema: 1,
  summaryId,
  youthId,
  capturedAt: iso(capturedDaysAgo),
  content,
  itp: { state: "ok", plans: [] },
});

const PATRICIA_CONTENT = externalContent("Patricia Lee", PATRICIA_DATE);
const MARCUS_CONTENT = externalContent("Marcus Bell", MARCUS_DATE);
const GRACE_CONTENT = externalContent("Grace Kim", GRACE_DATE);

export const DEMO_TRANSITION_SUMMARIES: TransitionSummaryRecord[] = [
  // Emily Johnson (Self-Awareness) — Internal, Draft (dashboard: Open).
  {
    id: "TS-DEMO-EMILY",
    youthId: "1",
    type: "Internal",
    status: "Draft",
    createdAt: iso(18),
    updatedAt: iso(6),
    content: { details: { transitionDate: EMILY_DATE, programId: 1 } },
  },
  // Michael Rodriguez (Self-Awareness) — External, Draft (Open), no date yet.
  {
    id: "TS-DEMO-MICHAEL",
    youthId: "2",
    type: "External",
    status: "Draft",
    createdAt: iso(5),
    updatedAt: iso(5),
    content: externalContent("Michael Rodriguez", ""),
  },
  // Patricia Lee (Bernardin) — External, Ready for Review (Awaiting Review).
  {
    id: "TS-DEMO-PATRICIA",
    youthId: "12",
    type: "External",
    status: "Ready for Review",
    createdAt: iso(11),
    updatedAt: iso(4),
    revision: 1,
    workflow: {
      snapshot: capturedReport("TS-DEMO-PATRICIA", "12", 4, PATRICIA_CONTENT),
      capturedRevision: 1,
      events: [
        {
          action: "Ready for Review",
          at: iso(4),
          actor: "Sohan Jadhavrao",
          revision: 1,
        },
      ],
    },
    content: PATRICIA_CONTENT,
  },
  // Rachel Clark (Couderc) — External, Finalized: not on the dashboard card.
  {
    id: "TS-DEMO-RACHEL",
    youthId: "25",
    type: "External",
    status: "Finalized",
    createdAt: iso(40),
    updatedAt: iso(30),
    content: externalContent("Rachel Clark", RACHEL_TRANSITION_DATE, {
      by: "Noah Reed",
      date: mdy(30),
    }),
  },
  // Rachel Clark (Couderc) — Internal, Draft (Open): still being written
  // after her transition date, so it stays on the card.
  {
    id: "TS-DEMO-RACHEL-INTERNAL",
    youthId: "25",
    type: "Internal",
    status: "Draft",
    createdAt: iso(28),
    updatedAt: iso(8),
    content: {
      details: { transitionDate: RACHEL_TRANSITION_DATE, programId: 4 },
    },
  },
  // Marcus Bell (Seton) — External, Ready for Review (Awaiting Review).
  {
    id: "TS-DEMO-MARCUS",
    youthId: "9403",
    type: "External",
    status: "Ready for Review",
    createdAt: iso(12),
    updatedAt: iso(3),
    revision: 1,
    workflow: {
      snapshot: capturedReport("TS-DEMO-MARCUS", "9403", 3, MARCUS_CONTENT),
      capturedRevision: 1,
      events: [
        {
          action: "Ready for Review",
          at: iso(3),
          actor: "Dorothy Hayes",
          revision: 1,
        },
      ],
    },
    content: MARCUS_CONTENT,
  },
  // Sofia Ramirez (Bosco) — Internal, Draft (Open).
  {
    id: "TS-DEMO-SOFIA",
    youthId: "9404",
    type: "Internal",
    status: "Draft",
    createdAt: iso(9),
    updatedAt: iso(2),
    content: { details: { transitionDate: SOFIA_DATE, programId: 6 } },
  },
  // Grace Kim (Cooke) — External, Reviewed (Awaiting Review): the version
  // captured at Ready for Review is kept unchanged when Reviewed.
  {
    id: "TS-DEMO-GRACE",
    youthId: "9410",
    type: "External",
    status: "Reviewed",
    createdAt: iso(20),
    updatedAt: iso(2),
    revision: 2,
    workflow: {
      snapshot: capturedReport("TS-DEMO-GRACE", "9410", 6, GRACE_CONTENT),
      capturedRevision: 1,
      events: [
        {
          action: "Ready for Review",
          at: iso(6),
          actor: "Gloria Nguyen",
          revision: 1,
        },
        {
          action: "Reviewed",
          at: iso(2),
          actor: "Ethan Parker",
          revision: 2,
        },
      ],
    },
    content: GRACE_CONTENT,
  },
];

/** The sample's Expected Transition Dates, for tests. */
export const DEMO_EXPECTED_DATES = {
  "1": EMILY_DATE,
  "2": MICHAEL_DATE,
  "8": ROBERT_DATE,
  "12": PATRICIA_DATE,
  "25": RACHEL_TRANSITION_DATE,
  "9403": MARCUS_DATE,
  "9404": SOFIA_DATE,
  "9410": GRACE_DATE,
} as const;

/** The sample's summary Transition Dates, for tests. */
export const DEMO_SUMMARY_DATES = {
  rachel: RACHEL_TRANSITION_DATE,
} as const;

// US 20267: Friends First Mentor emails E1–E4 — exact text, each sent only
// on its trigger and once, never for Cancelled sessions or other types.
import { beforeEach, describe, expect, it } from "vitest";
import {
  FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS,
  __resetFriendsFirstMentorEmailsForTest,
  evaluateMentorTrainingReminders,
  friendsFirstMentorEmailToast,
  getFriendsFirstMentorEmailsSent,
  sendChecklistSaveEmails,
  sendSessionSaveEmails,
} from "./friendsFirstMentorEmails";
import {
  createFriendsFirstSession,
  getFriendsFirstSession,
  resetFriendsFirstSessionStore,
  updateFriendsFirstSession,
  type FFSessionDraft,
} from "../data/friendsFirstSessionStore";
import {
  FRIENDS_FIRST_INFO_SESSION_TYPE,
  FRIENDS_FIRST_MENTOR_ROLE,
  MENTEE_SCHEDULE_INTAKE_TYPE,
  MENTOR_INTERVIEW_TYPE,
  MENTOR_TRAINING_SESSION_TYPE,
  type FriendsFirstSessionType,
} from "./friendsFirstSession";

// Starts 11/03/2026 6:00 PM (local time).
const valid: FFSessionDraft = {
  startDate: "11/03/2026",
  startTime: "6:00 PM",
  endDate: "11/03/2026",
  endTime: "7:30 PM",
  location: "Conference Room - Admissions",
};
const at = (month: number, day: number, hour: number, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute);

type Row = NonNullable<FFSessionDraft["participantList"]>[number];
let rowId = 1000;
/** A staff-added participant row (Non-Constituent, typed name). */
const row = (
  participant: string,
  role = FRIENDS_FIRST_MENTOR_ROLE,
  attended: boolean | null = null,
): Row => ({
  id: rowId++,
  constituentType: "Non-Constituent",
  participant,
  role,
  attended,
  reasonMissed: "",
});

function create(
  type: FriendsFirstSessionType,
  over: FFSessionDraft = {},
) {
  const r = createFriendsFirstSession({ ...valid, ...over, type });
  if (!r.ok) throw new Error(r.error);
  return r.session;
}
/** Create, then the emails the Connection form sends after that save. */
function createAndSend(
  type: FriendsFirstSessionType,
  over: FFSessionDraft = {},
) {
  const session = create(type, over);
  return { session, emails: sendSessionSaveEmails(undefined, session) };
}
/** Edit, then the emails the Connection form sends after that save. */
function edit(id: string, patch: FFSessionDraft) {
  const before = getFriendsFirstSession(id);
  const r = updateFriendsFirstSession(id, patch);
  if (!r.ok) throw new Error(r.error);
  return sendSessionSaveEmails(before, r.session);
}
const kinds = (emails: { kind: string; to: { name: string } }[]) =>
  emails.map((e) => `${e.kind}:${e.to.name}`);

/** Session types that never send E2–E4. */
const OTHER_TYPES: FriendsFirstSessionType[] = [
  FRIENDS_FIRST_INFO_SESSION_TYPE,
  MENTOR_INTERVIEW_TYPE,
  MENTEE_SCHEDULE_INTAKE_TYPE,
];

const ADA = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.org",
};
const SIGN_OFF = ["Sincerely,", "The Friends First Team"];

beforeEach(() => {
  resetFriendsFirstSessionStore();
  __resetFriendsFirstMentorEmailsForTest();
});

describe("subjects", () => {
  it("are exact", () => {
    expect(FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS).toEqual({
      trainingSignUp:
        "FRIENDS FIRST MENTORSHIP – SIGN UP FOR MENTOR TRAINING",
      registrationConfirmation:
        "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING REGISTRATION CONFIRMATION",
      reminder: "REMINDER – FRIENDS FIRST MENTOR TRAINING IS TOMORROW",
      trainingComplete:
        "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING COMPLETE",
    });
  });
});

describe("E1 — Background Check changes into Passed", () => {
  it("sends the sign-up email to the applicant, with the exact text and toast", () => {
    const sent = sendChecklistSaveEmails({
      backgroundCheckBefore: "Pending",
      backgroundCheckAfter: "Passed",
      applicant: ADA,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: "trainingSignUp",
      to: { name: "Ada Lovelace", email: "ada@example.org" },
      subject: "FRIENDS FIRST MENTORSHIP – SIGN UP FOR MENTOR TRAINING",
    });
    expect(sent[0].body).toBe(
      [
        "Dear Applicant,",
        "You are now eligible to attend the Friends First Mentor Training. The Friends First Team will reach out to you to invite you to our next upcoming mentor training.",
        "",
        "Thank you for your interest in the program and we look forward to working with you in the near future.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    expect(friendsFirstMentorEmailToast(sent[0])).toBe(
      'Email "FRIENDS FIRST MENTORSHIP – SIGN UP FOR MENTOR TRAINING" sent to Ada Lovelace.',
    );
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(1);
  });

  it("also sends when Failed changes into Passed", () => {
    expect(
      sendChecklistSaveEmails({
        backgroundCheckBefore: "Failed",
        backgroundCheckAfter: "Passed",
        applicant: ADA,
      }),
    ).toHaveLength(1);
  });

  it("sends nothing when it was already Passed or isn't Passed now", () => {
    const cases: [string | undefined, string | undefined][] = [
      ["Passed", "Passed"],
      ["Pending", "Failed"],
      ["Passed", "Pending"],
      [undefined, undefined],
    ];
    for (const [before, after] of cases)
      expect(
        sendChecklistSaveEmails({
          backgroundCheckBefore: before,
          backgroundCheckAfter: after,
          applicant: ADA,
        }),
      ).toEqual([]);
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(0);
  });
});

describe("E2 / E4 — Mentor Training Session saves", () => {
  it("E2 goes to each NEW Friends First Mentor only, with the session details", () => {
    const { session, emails } = createAndSend(
      MENTOR_TRAINING_SESSION_TYPE,
      {
        participantList: [
          row("Sam Mentor"),
          row("Pat Staff", "Coordinator"),
          row("Lee Mentor"),
        ],
      },
    );
    expect(kinds(emails)).toEqual([
      "registrationConfirmation:Sam Mentor",
      "registrationConfirmation:Lee Mentor",
    ]);
    expect(emails[0]).toMatchObject({
      to: { name: "Sam Mentor", email: "" },
      subject:
        "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING REGISTRATION CONFIRMATION",
      sessionId: session.id,
    });
    expect(emails[0].body).toBe(
      [
        "Thank you for registering for the Friends First Mentor Training. You are now confirmed for the following session.",
        "",
        "Date: 11/03/2026",
        "Time: 6:00 PM – 7:30 PM",
        "Location: Conference Room - Admissions",
        "",
        "If you have signed up for a virtual session, you will receive an email with an Outlook invitation to join a Teams Video Conference Meeting for the scheduled session time above, within 24 hours of the scheduled training session.",
        "",
        "If you need to reschedule, you can click here to log in and change your session.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    // an edit that adds one more mentor confirms only that one
    const cur = getFriendsFirstSession(session.id)!;
    expect(
      kinds(
        edit(session.id, {
          participantList: [...cur.participantList, row("Kim Mentor")],
        }),
      ),
    ).toEqual(["registrationConfirmation:Kim Mentor"]);
    // saving again without new mentors sends nothing
    expect(edit(session.id, { comments: "Room 2" })).toEqual([]);
  });

  it("uses the typed location when Location is Other, and has no Directions line", () => {
    const { emails } = createAndSend(MENTOR_TRAINING_SESSION_TYPE, {
      location: "Other",
      locationOther: "Mercy Home Gym",
      participantList: [row("Sam Mentor")],
    });
    expect(emails[0].body).toContain("Location: Mercy Home Gym");
    expect(emails[0].body).not.toContain("Directions");
  });

  it("E4 goes once, when a mentor's attendance becomes Yes", () => {
    const { session } = createAndSend(MENTOR_TRAINING_SESSION_TYPE, {
      participantList: [row("Sam Mentor"), row("Lee Mentor")],
    });
    const mark = (name: string, attended: boolean | null) => {
      const cur = getFriendsFirstSession(session.id)!;
      return edit(session.id, {
        participantList: cur.participantList.map((p) =>
          p.participant === name ? { ...p, attended } : p,
        ),
      });
    };
    expect(mark("Lee Mentor", false)).toEqual([]);
    const done = mark("Sam Mentor", true);
    expect(kinds(done)).toEqual(["trainingComplete:Sam Mentor"]);
    expect(done[0].subject).toBe(
      "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING COMPLETE",
    );
    expect(done[0].body).toBe(
      [
        "Thank you for attending the Friends First Mentor Training. You are on your way to becoming a trusted mentor to a youth in need of your support. The next step in the application process is to complete the additional Mentor Profile and Matching Preferences sections of the application. After you log in, you will see links to these sections at the top of the page. Click here to go to your online application.",
        "",
        "Thank you for your interest in the program and we look forward to working with you in the near future.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    // already Yes: nothing more
    expect(mark("Sam Mentor", true)).toEqual([]);
  });

  it("a mentor added already marked Yes gets E2 and E4", () => {
    const { emails } = createAndSend(MENTOR_TRAINING_SESSION_TYPE, {
      status: "Completed",
      participantList: [row("Sam Mentor", FRIENDS_FIRST_MENTOR_ROLE, true)],
    });
    expect(kinds(emails)).toEqual([
      "registrationConfirmation:Sam Mentor",
      "trainingComplete:Sam Mentor",
    ]);
  });

  it("sends nothing for Cancelled sessions or other session types", () => {
    const mentors = () => [
      row("Sam Mentor", FRIENDS_FIRST_MENTOR_ROLE, true),
    ];
    expect(
      createAndSend(MENTOR_TRAINING_SESSION_TYPE, {
        status: "Cancelled",
        participantList: mentors(),
      }).emails,
    ).toEqual([]);
    for (const type of OTHER_TYPES)
      expect(
        createAndSend(type, { participantList: mentors() }).emails,
      ).toEqual([]);
    // cancelled in the same save that adds a mentor
    const { session } = createAndSend(MENTOR_TRAINING_SESSION_TYPE);
    expect(
      edit(session.id, {
        status: "Cancelled",
        participantList: mentors(),
      }),
    ).toEqual([]);
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(0);
  });
});

describe("E3 — reminder within 24 hours of the start", () => {
  it("is sent once per Friends First Mentor of a Scheduled session", () => {
    const s = create(MENTOR_TRAINING_SESSION_TYPE, {
      participantList: [
        row("Sam Mentor"),
        row("Pat Staff", "Coordinator"),
        row("Lee Mentor"),
      ],
    });
    // 25 hours before the start: not yet
    expect(evaluateMentorTrainingReminders(at(11, 2, 17))).toEqual([]);
    // 23 hours before
    const sent = evaluateMentorTrainingReminders(at(11, 2, 19));
    expect(kinds(sent)).toEqual([
      "reminder:Sam Mentor",
      "reminder:Lee Mentor",
    ]);
    expect(sent[0]).toMatchObject({
      subject: "REMINDER – FRIENDS FIRST MENTOR TRAINING IS TOMORROW",
      sessionId: s.id,
    });
    expect(sent[0].body).toBe(
      [
        "Reminder – You are signed up to join the Mercy Home for Boys and Girls Friends First team at a Mentor Training Session.",
        "",
        "Date: 11/03/2026",
        "Time: 6:00 PM – 7:30 PM",
        "Location: Conference Room - Admissions",
        "",
        "Thank you for your interest in the program, and we look forward to working with you in the near future.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    // once only
    expect(evaluateMentorTrainingReminders(at(11, 3, 9))).toEqual([]);
    // a mentor added later still gets one
    const cur = getFriendsFirstSession(s.id)!;
    updateFriendsFirstSession(s.id, {
      participantList: [...cur.participantList, row("Kim Mentor")],
    });
    expect(kinds(evaluateMentorTrainingReminders(at(11, 3, 10)))).toEqual(
      ["reminder:Kim Mentor"],
    );
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(3);
  });

  it("is not sent after the start, for Cancelled / Completed sessions, or for other types", () => {
    create(MENTOR_TRAINING_SESSION_TYPE, {
      participantList: [row("Sam Mentor")],
    });
    expect(evaluateMentorTrainingReminders(at(11, 3, 18, 30))).toEqual(
      [],
    );
    resetFriendsFirstSessionStore();
    create(MENTOR_TRAINING_SESSION_TYPE, {
      status: "Cancelled",
      participantList: [row("Sam Mentor")],
    });
    create(MENTOR_TRAINING_SESSION_TYPE, {
      status: "Completed",
      participantList: [row("Lee Mentor")],
    });
    for (const type of OTHER_TYPES)
      create(type, { participantList: [row("Kim Mentor")] });
    expect(evaluateMentorTrainingReminders(at(11, 2, 19))).toEqual([]);
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(0);
  });
});

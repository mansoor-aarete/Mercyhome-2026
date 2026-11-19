// @vitest-environment jsdom
// US 20267: Friends First Mentor emails E1–E4 — exact text, each sent only
// on its trigger and once, never for Cancelled sessions or other types.
// US 20269: E5–E9, one sender for every email, en dash in E1–E4.
import { beforeEach, describe, expect, it } from "vitest";
import {
  FRIENDS_FIRST_MENTOR_EMAIL_FROM,
  FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS,
  __resetFriendsFirstMentorEmailsForTest,
  evaluateMentorTrainingReminders,
  friendsFirstMentorEmailToast,
  getFriendsFirstMentorEmailsSent,
  sendChecklistSaveEmails,
  sendMatchCreatedEmail,
  sendMentorApprovedEmail,
  sendReferenceSubmittedEmail,
  sendSessionSaveEmails,
  sendStageChangeEmails,
} from "./friendsFirstMentorEmails";
import { ffResendBlock } from "./ffReferenceRequests";
import { ffReferenceContactBlock } from "../data/ffMentorApplication";
import {
  __reloadFFMentorApplicationsForTest,
  getFFMentorApplication,
  recordFFMentorApplicationSubmission,
} from "../data/ffMentorApplicationStore";
import { completeApplication } from "../data/ffMentorTestFixtures";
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
  localStorage.clear();
  __reloadFFMentorApplicationsForTest();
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
      referenceRequest: "FRIENDS FIRST MENTOR REFERENCE REQUEST",
      referenceSubmitted: "FRIENDS FIRST MENTOR REFERENCE SUBMITTED",
      applicationStatus: "FRIENDS FIRST MENTORSHIP - STATUS",
      mentorApproved: "Mentor Match",
      matchCreated: "Mentor Match",
      activityLogReminder: "Activity Log",
    });
  });

  it("E1–E4 use the EN DASH (U+2013); E7 keeps the story's plain hyphen", () => {
    const s = FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS;
    for (const k of [
      "trainingSignUp",
      "registrationConfirmation",
      "reminder",
      "trainingComplete",
    ] as const) {
      expect(s[k]).toContain("\u2013");
      expect(s[k]).not.toContain(" - ");
    }
    expect(s.applicationStatus).toContain(" - ");
    expect(s.applicationStatus).not.toContain("\u2013");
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
      from: "friendsfirst@mercyhome.org",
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

// ─── US 20269 ───────────────────────────────────────────────────────────────

const FROM = "friendsfirst@mercyhome.org";

describe("E5 — reference request when a NEW application is saved", () => {
  const application = () => {
    const { app } = completeApplication("T-E5", ["community"]);
    app.references = [
      {
        id: "r1",
        relationship: "business",
        name: " Pat Ref ",
        phone: "",
        email: "pat@example.org",
        permissionGranted: true,
      },
      {
        id: "r2",
        relationship: "personal",
        name: "Declined Ref",
        phone: "",
        email: "dec@example.org",
        permissionGranted: true,
        responseStatus: "declined",
      },
      {
        id: "r3",
        relationship: "personal",
        name: "No Permission",
        phone: "",
        email: "np@example.org",
        permissionGranted: false,
      },
      {
        id: "r4",
        relationship: "personal",
        name: "Bad Email",
        phone: "",
        email: "not-an-email",
        permissionGranted: true,
      },
    ];
    return app;
  };

  it("one per reference that can be contacted, with the exact text", () => {
    expect(recordFFMentorApplicationSubmission(application())).toEqual({
      ok: true,
    });
    const sent = getFriendsFirstMentorEmailsSent();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: "referenceRequest",
      from: FROM,
      to: { name: "Pat Ref", email: "pat@example.org" },
      subject: "FRIENDS FIRST MENTOR REFERENCE REQUEST",
      applicationId: "T-E5",
      referenceId: "r1",
    });
    expect(sent[0].body).toBe(
      [
        "Dear Pat Ref,",
        "",
        "Amara Osei is applying to the Friends First program at Mercy Home for Boys and Girls in Chicago and has listed you as a reference. Please click on the link below and complete the form to the best of your ability.",
        "",
        "If you have any questions about the reference form or the Friends First program, please email us at friendsfirst@mercyhome.org.",
        "",
        "Click here to begin Reference Form",
        "",
        "Thank you for taking the time to complete this reference form.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
  });

  it("saving the same id again, or a seeded application, sends none", () => {
    recordFFMentorApplicationSubmission(application());
    recordFFMentorApplicationSubmission(application());
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(1);
    const seeded = getFFMentorApplication("VMS-5101");
    if (seeded.status !== "found") throw new Error("seed missing");
    recordFFMentorApplicationSubmission(seeded.application);
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(1);
  });

  it("a refused save sends nothing", () => {
    const bad = application();
    bad.subPrograms = [];
    expect(recordFFMentorApplicationSubmission(bad).ok).toBe(false);
    expect(getFriendsFirstMentorEmailsSent()).toEqual([]);
  });

  it("uses the shared contact rule, which resending a request also uses", () => {
    const ok = { permissionGranted: true, email: " pat@example.org " };
    expect(ffReferenceContactBlock(ok)).toBeNull();
    expect(
      ffReferenceContactBlock({ ...ok, responseStatus: "declined" }),
    ).toBe("declined");
    expect(
      ffReferenceContactBlock({ ...ok, permissionGranted: false }),
    ).toBe("no-permission");
    expect(
      ffReferenceContactBlock({ ...ok, email: "not-an-email" }),
    ).toBe("invalid-email");
    expect(ffReferenceContactBlock({})).toBe("no-permission");
    // Resend: the same three checks first, then the delivery service.
    expect(ffResendBlock({ ...ok, responseStatus: "declined" })).toBe(
      "declined",
    );
    expect(ffResendBlock(ok)).toBe("not_configured");
  });
});

describe("E6 — reference submitted (integration point for the Reference Form)", () => {
  it("builder + send helper, with the exact text", () => {
    const e = sendReferenceSubmittedEmail({
      reference: { name: " Pat Ref ", email: "pat@example.org" },
      applicant: ADA,
      applicationId: "APP-1",
      referenceId: "r1",
    });
    expect(e).toMatchObject({
      kind: "referenceSubmitted",
      from: FROM,
      to: { name: "Pat Ref", email: "pat@example.org" },
      subject: "FRIENDS FIRST MENTOR REFERENCE SUBMITTED",
      applicationId: "APP-1",
      referenceId: "r1",
    });
    expect(e.body).toBe(
      [
        "Dear Pat Ref,",
        "",
        "Thank you for submitting the reference form for Ada Lovelace. We appreciate your honest and thoughtful feedback about this applicant.",
        "",
        "If you have any questions about the reference form or the Friends First program, please email us at friendsfirst@mercyhome.org.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    expect(getFriendsFirstMentorEmailsSent()).toEqual([e]);
  });
});

describe("E7 — application status (stage changes to Rejected)", () => {
  const send = (stageBefore: string | null, stageAfter: string) =>
    sendStageChangeEmails({
      stageBefore,
      stageAfter,
      applicant: ADA,
      applicationId: "APP-1",
    });

  it("only when the stage changes INTO Rejected", () => {
    expect(send("Rejected", "Rejected")).toEqual([]);
    expect(send("Determination", "Ready for Match")).toEqual([]);
    expect(send(null, "Interview")).toEqual([]);
    expect(getFriendsFirstMentorEmailsSent()).toEqual([]);
    const sent = send("Determination", "Rejected");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: "applicationStatus",
      from: FROM,
      to: { name: "Ada Lovelace", email: "ada@example.org" },
      subject: "FRIENDS FIRST MENTORSHIP - STATUS",
      applicationId: "APP-1",
    });
    expect(sent[0].body).toBe(
      [
        "Dear Applicant,",
        "",
        "Thank you so much for your interest in being a mentor with the Friends First team. We appreciate you taking the time to complete the application.",
        "",
        "We regret to inform you that our team did not select you for further consideration.",
        "",
        "Thank you again for your interest in the Friends First Mentor Program.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
    expect(send(null, "Rejected")).toHaveLength(1);
  });
});

describe("E8 — approved (Ready for Match created the Constituent)", () => {
  it("goes to the applicant with the exact text", () => {
    const e = sendMentorApprovedEmail({
      applicant: ADA,
      applicationId: "APP-1",
    });
    expect(e).toMatchObject({
      kind: "mentorApproved",
      from: FROM,
      to: { name: "Ada Lovelace", email: "ada@example.org" },
      subject: "Mentor Match",
      applicationId: "APP-1",
    });
    expect(e.body).toBe(
      [
        "Dear Applicant,",
        "",
        "You're now approved to be a Friends First Mentor with Mercy Home for Boys and Girls in Chicago. Congratulations!",
        "Thank you for your patience throughout the approval process.",
        "As next steps, we'll notify you when a match with a suitable mentee has been made.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
  });
});

describe("E9 — a new Mentor Match", () => {
  it("names the mentee, with the exact text", () => {
    const e = sendMatchCreatedEmail({
      to: { name: "Ada Lovelace", email: "ada@example.org" },
      menteeName: "Aiden Torres",
      matchId: "MM-9",
      applicationId: "APP-1",
    });
    expect(e).toMatchObject({
      kind: "matchCreated",
      from: FROM,
      subject: "Mentor Match",
      matchId: "MM-9",
      applicationId: "APP-1",
    });
    expect(e.body).toBe(
      [
        "Dear Applicant,",
        "We're pleased to inform you that we've made a suitable mentee match for you with Aiden Torres. As next steps, you would need to login here and log your activities with the mentee on a monthly basis, we'll be sending out monthly reminder emails for the same.",
        "",
        ...SIGN_OFF,
      ].join("\n"),
    );
  });
});

describe("every email", () => {
  it("is sent from friendsfirst@mercyhome.org", () => {
    expect(FRIENDS_FIRST_MENTOR_EMAIL_FROM).toBe(FROM);
    sendChecklistSaveEmails({
      backgroundCheckBefore: "Pending",
      backgroundCheckAfter: "Passed",
      applicant: ADA,
    });
    createAndSend(MENTOR_TRAINING_SESSION_TYPE, {
      status: "Completed",
      participantList: [row("Sam Mentor", FRIENDS_FIRST_MENTOR_ROLE, true)],
    });
    sendMentorApprovedEmail({ applicant: ADA, applicationId: "A" });
    const all = getFriendsFirstMentorEmailsSent();
    expect(all).toHaveLength(4);
    expect(all.every((e) => e.from === FROM)).toBe(true);
  });
});

// @vitest-environment jsdom
// US 20269 (E10): the monthly Activity Log reminder — only Active matches,
// once per match per calendar month, to the match's mentor applicant.
import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetMentorMatchActivityRemindersForTest,
  evaluateMentorMatchActivityReminders,
  mentorMatchRecipient,
} from "./friendsFirstMatchReminders";
import {
  FRIENDS_FIRST_MENTOR_EMAIL_FROM,
  __resetFriendsFirstMentorEmailsForTest,
  getFriendsFirstMentorEmailsSent,
} from "./friendsFirstMentorEmails";
import {
  getMentorMatches,
  mentorMatchStatus,
} from "../data/mockMentorMatchData";
import { __reloadFFMentorApplicationsForTest } from "../data/ffMentorApplicationStore";

// The demo matches on this day: Active, Ended and Scheduled ones.
const OCT_15 = new Date(2026, 9, 15, 12, 0);
const byStatus = (now: Date, status: string) =>
  getMentorMatches()
    .filter((m) => mentorMatchStatus(m, now) === status)
    .map((m) => m.id)
    .sort();

beforeEach(() => {
  localStorage.clear();
  __reloadFFMentorApplicationsForTest();
  __resetMentorMatchActivityRemindersForTest();
  __resetFriendsFirstMentorEmailsForTest();
});

describe("E10 — Activity Log reminder", () => {
  it("goes to every Active match only — never Ended or Scheduled ones", () => {
    const active = byStatus(OCT_15, "Active");
    expect(active.length).toBeGreaterThan(0);
    expect(byStatus(OCT_15, "Ended").length).toBeGreaterThan(0);
    expect(byStatus(OCT_15, "Scheduled").length).toBeGreaterThan(0);
    const sent = evaluateMentorMatchActivityReminders(OCT_15);
    expect(sent.map((e) => e.matchId).sort()).toEqual(active);
    expect(getFriendsFirstMentorEmailsSent()).toHaveLength(active.length);
  });

  it("is sent once per match per calendar month", () => {
    const first = evaluateMentorMatchActivityReminders(OCT_15);
    expect(first.length).toBeGreaterThan(0);
    // Same month again (later the same day): nothing new.
    expect(
      evaluateMentorMatchActivityReminders(new Date(2026, 9, 15, 18, 0)),
    ).toEqual([]);
    // Next month: every match still Active gets one again.
    const nov = new Date(2026, 10, 15, 12, 0);
    const again = evaluateMentorMatchActivityReminders(nov);
    expect(again.map((e) => e.matchId).sort()).toEqual(
      byStatus(nov, "Active"),
    );
  });

  it("has the exact text, from friendsfirst@mercyhome.org, to the mentor applicant", () => {
    const [e] = evaluateMentorMatchActivityReminders(OCT_15);
    const match = getMentorMatches().find((m) => m.id === e.matchId)!;
    expect(e).toMatchObject({
      kind: "activityLogReminder",
      from: FRIENDS_FIRST_MENTOR_EMAIL_FROM,
      subject: "Activity Log",
      to: mentorMatchRecipient(match).to,
    });
    expect(e.to.name).not.toBe("");
    expect(e.body).toBe(
      [
        "Dear Applicant,",
        "",
        "Reminder - Request you to login here and log your activities with the mentee, kindly ignore if you have already done so.",
        "",
        "Sincerely,",
        "The Friends First Team",
      ].join("\n"),
    );
  });
});

describe("mentorMatchRecipient", () => {
  it("uses the match's application, else the mentor id, else the mentor name", () => {
    const fromApp = getMentorMatches().find((m) => m.applicationId)!;
    expect(mentorMatchRecipient(fromApp)).toMatchObject({
      applicationId: fromApp.applicationId,
    });
    const legacy = getMentorMatches().find((m) => !m.applicationId)!;
    expect(mentorMatchRecipient(legacy).applicationId).toBe(
      legacy.mentorId,
    );
    expect(
      mentorMatchRecipient({ ...legacy, mentorId: "NO-SUCH-MENTOR" }),
    ).toEqual({ to: { name: "NO-SUCH-MENTOR", email: "" } });
  });
});

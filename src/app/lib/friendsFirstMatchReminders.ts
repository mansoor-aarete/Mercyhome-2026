/**
 * Friends First Mentor Match — Activity Log reminder email (E10, US 20269) —
 * integration point.
 *
 * Kept apart from friendsFirstMentorEmails.ts because it reads the match and
 * application stores (the emails file must not import the application
 * store). Same pattern as the Mentor Training reminder (E3): one app-wide
 * check on mount and once a minute, and an in-memory record of what was
 * sent.
 *
 *   - useMentorMatchActivityReminders → a monthly scheduled backend job
 *   - activityRemindersSent           → the job's send history
 *
 * DEFAULT: "monthly" = once per match per calendar month, only while the app
 * is open (the in-memory record starts empty on each load, as for E3).
 */

import { useEffect } from "react";
import { getFFMentorApplication } from "../data/ffMentorApplicationStore";
import {
  getMentorMatches,
  mentorMatchStatus,
  mentorName,
  type MentorMatch,
} from "../data/mockMentorMatchData";
import {
  applicantRecipient,
  buildActivityLogReminderEmail,
  sendFriendsFirstMentorEmail,
  type FriendsFirstMentorEmail,
  type FriendsFirstMentorEmailRecipient,
} from "./friendsFirstMentorEmails";

/** The match's mentor applicant (E9, E10): the application the match was
 *  made from, else the mentor's own id; not found → the mentor's name with
 *  no address. */
export function mentorMatchRecipient(match: MentorMatch): {
  to: FriendsFirstMentorEmailRecipient;
  applicationId?: string;
} {
  const found = getFFMentorApplication(
    match.applicationId ?? match.mentorId,
  );
  return found.status === "found"
    ? {
        to: applicantRecipient(found.application.answers.overview),
        applicationId: found.application.applicationId,
      }
    : { to: { name: mentorName(match.mentorId), email: "" } };
}

/** How often the reminder check runs while the app is open. */
export const MATCH_ACTIVITY_REMINDER_CHECK_INTERVAL_MS = 60 * 1000;
// Prototype record of reminders sent, `${matchId}:${YYYY-MM}`, so each Active
// match gets E10 once per calendar month.
const activityRemindersSent = new Set<string>();

/** E10 — every Active match (mentorMatchStatus), once per match per
 *  calendar month. Ended and Scheduled matches get none. */
export function evaluateMentorMatchActivityReminders(
  now: Date = new Date(),
): FriendsFirstMentorEmail[] {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const out: FriendsFirstMentorEmail[] = [];
  for (const match of getMentorMatches()) {
    if (mentorMatchStatus(match, now) !== "Active") continue;
    const key = `${match.id}:${month}`;
    if (activityRemindersSent.has(key)) continue;
    activityRemindersSent.add(key);
    const { to, applicationId } = mentorMatchRecipient(match);
    const email = buildActivityLogReminderEmail({
      to,
      matchId: match.id,
      applicationId,
    });
    sendFriendsFirstMentorEmail(email);
    out.push(email);
  }
  return out;
}

/** Runs the E10 check on mount and once a minute (one timer for all
 *  matches). `onSent` lets the app surface what was sent. Mount once,
 *  app-wide (same pattern as useMentorTrainingReminders). */
export function useMentorMatchActivityReminders(
  onSent?: (emails: FriendsFirstMentorEmail[]) => void,
): void {
  useEffect(() => {
    const run = () => {
      const emails = evaluateMentorMatchActivityReminders();
      if (emails.length) onSent?.(emails);
    };
    run();
    const timer = setInterval(
      run,
      MATCH_ACTIVITY_REMINDER_CHECK_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Test-only reset. */
export function __resetMentorMatchActivityRemindersForTest(): void {
  activityRemindersSent.clear();
}

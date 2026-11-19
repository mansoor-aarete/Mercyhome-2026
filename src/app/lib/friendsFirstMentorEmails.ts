/**
 * Friends First Mentor emails — integration point (US 20267, Mentor
 * Training Session).
 *
 * Same approach as transitionTasks.ts and academicSnapshotTask.ts: there is
 * no email service, applicant portal or scheduler yet, so each email is
 * built here with its exact subject and body, handed to a stub that returns
 * "not_configured", and recorded in an in-memory log. No real email is
 * sent; callers show a toast naming the recipient.
 *
 *   - sendFriendsFirstMentorEmail      → replace with the email API
 *   - "click here" (E2) / "Click here" (E4) → the applicant portal link
 *                                        (plain text until the portal exists)
 *   - useMentorTrainingReminders (E3)  → a scheduled backend job
 *
 *   E1 Sign up for Mentor Training   Checklist: Background Check → Passed
 *   E2 Registration confirmation     a mentor is added to a session
 *   E3 Reminder                      the session starts within 24 hours
 *   E4 Training complete             a mentor's attendance becomes Yes
 *
 * E2–E4 come only from Mentor Training Sessions that aren't Cancelled —
 * never from Mentor Interview, Mentee Schedule Intake or Info Sessions.
 */

import { useEffect } from "react";
import { parseConnectionStart } from "../components/admissions/connectionStatusRules";
import {
  getFriendsFirstSessions,
  type FFSessionParticipant,
  type FriendsFirstSession,
} from "../data/friendsFirstSessionStore";
import {
  FRIENDS_FIRST_MENTOR_ROLE,
  MENTOR_TRAINING_SESSION_TYPE,
} from "./friendsFirstSession";

export type FriendsFirstMentorEmailKind =
  | "trainingSignUp" // E1
  | "registrationConfirmation" // E2
  | "reminder" // E3
  | "trainingComplete"; // E4

export const FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS: Record<
  FriendsFirstMentorEmailKind,
  string
> = {
  trainingSignUp:
    "FRIENDS FIRST MENTORSHIP – SIGN UP FOR MENTOR TRAINING",
  registrationConfirmation:
    "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING REGISTRATION CONFIRMATION",
  reminder: "REMINDER – FRIENDS FIRST MENTOR TRAINING IS TOMORROW",
  trainingComplete:
    "FRIENDS FIRST MENTORSHIP – MENTOR TRAINING COMPLETE",
};

export interface FriendsFirstMentorEmailRecipient {
  name: string;
  /** "" when there is no address yet (session participants). */
  email: string;
}

export interface FriendsFirstMentorEmail {
  kind: FriendsFirstMentorEmailKind;
  to: FriendsFirstMentorEmailRecipient;
  subject: string;
  /** Plain text, one line per "\n" ("" is a blank line). */
  body: string;
  /** E2–E4: the Mentor Training Session the email is about. */
  sessionId?: string;
}

export interface FriendsFirstMentorEmailResult {
  /** "not_configured" until a real email service is connected. */
  status: "sent" | "not_configured";
}

const SIGN_OFF = ["Sincerely,", "The Friends First Team"];

/** Date = Start Date, Time = "Start Time – End Time", Location = the
 *  location (or the typed location when "Other"). */
function sessionLines(s: FriendsFirstSession): string[] {
  const location =
    s.location === "Other" ? (s.locationOther ?? "") : s.location;
  // BA: no Directions field — the story's "Directions: <Directions>" line
  // is left out (connections don't record directions).
  return [
    `Date: ${s.startDate}`,
    `Time: ${s.startTime} – ${s.endTime}`,
    `Location: ${location}`,
  ];
}

/** E1 goes to the application's applicant. */
function applicantRecipient(o: {
  firstName: string;
  lastName: string;
  email: string;
}): FriendsFirstMentorEmailRecipient {
  return {
    name: `${o.firstName.trim()} ${o.lastName.trim()}`.trim(),
    email: o.email.trim(),
  };
}

/** E2–E4 go to the participant's typed name. Integration point: applicant
 *  email — staff-added participants aren't linked to an application, so
 *  there is no address to send to yet. */
function participantRecipient(
  p: FFSessionParticipant,
): FriendsFirstMentorEmailRecipient {
  return { name: p.participant, email: "" };
}

export function buildMentorTrainingSignUpEmail(
  to: FriendsFirstMentorEmailRecipient,
): FriendsFirstMentorEmail {
  return {
    kind: "trainingSignUp",
    to,
    subject: FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS.trainingSignUp,
    body: [
      "Dear Applicant,",
      "You are now eligible to attend the Friends First Mentor Training. The Friends First Team will reach out to you to invite you to our next upcoming mentor training.",
      "",
      "Thank you for your interest in the program and we look forward to working with you in the near future.",
      "",
      ...SIGN_OFF,
    ].join("\n"),
  };
}

export function buildMentorTrainingRegistrationEmail(
  to: FriendsFirstMentorEmailRecipient,
  session: FriendsFirstSession,
): FriendsFirstMentorEmail {
  return {
    kind: "registrationConfirmation",
    to,
    subject:
      FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS.registrationConfirmation,
    body: [
      "Thank you for registering for the Friends First Mentor Training. You are now confirmed for the following session.",
      "",
      ...sessionLines(session),
      "",
      "If you have signed up for a virtual session, you will receive an email with an Outlook invitation to join a Teams Video Conference Meeting for the scheduled session time above, within 24 hours of the scheduled training session.",
      "",
      // "click here" stays plain text: no applicant portal link yet.
      "If you need to reschedule, you can click here to log in and change your session.",
      "",
      ...SIGN_OFF,
    ].join("\n"),
    sessionId: session.id,
  };
}

export function buildMentorTrainingReminderEmail(
  to: FriendsFirstMentorEmailRecipient,
  session: FriendsFirstSession,
): FriendsFirstMentorEmail {
  return {
    kind: "reminder",
    to,
    subject: FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS.reminder,
    body: [
      "Reminder – You are signed up to join the Mercy Home for Boys and Girls Friends First team at a Mentor Training Session.",
      "",
      ...sessionLines(session),
      "",
      "Thank you for your interest in the program, and we look forward to working with you in the near future.",
      "",
      ...SIGN_OFF,
    ].join("\n"),
    sessionId: session.id,
  };
}

export function buildMentorTrainingCompleteEmail(
  to: FriendsFirstMentorEmailRecipient,
  session: FriendsFirstSession,
): FriendsFirstMentorEmail {
  return {
    kind: "trainingComplete",
    to,
    subject: FRIENDS_FIRST_MENTOR_EMAIL_SUBJECTS.trainingComplete,
    body: [
      // "Click here" stays plain text: no applicant portal link yet (the
      // story's "<here>" marks where the link goes).
      "Thank you for attending the Friends First Mentor Training. You are on your way to becoming a trusted mentor to a youth in need of your support. The next step in the application process is to complete the additional Mentor Profile and Matching Preferences sections of the application. After you log in, you will see links to these sections at the top of the page. Click here to go to your online application.",
      "",
      "Thank you for your interest in the program and we look forward to working with you in the near future.",
      "",
      ...SIGN_OFF,
    ].join("\n"),
    sessionId: session.id,
  };
}

// Prototype record of the emails handed to the stub (replace with the
// email service's history).
const sentEmails: FriendsFirstMentorEmail[] = [];

export function getFriendsFirstMentorEmailsSent(): FriendsFirstMentorEmail[] {
  return [...sentEmails];
}

export function sendFriendsFirstMentorEmail(
  email: FriendsFirstMentorEmail,
): FriendsFirstMentorEmailResult {
  // Integration point: no email service exists yet.
  sentEmails.push(email);
  return { status: "not_configured" };
}

/** Toast text shown for every sent email. */
export function friendsFirstMentorEmailToast(
  email: FriendsFirstMentorEmail,
): string {
  return `Email "${email.subject}" sent to ${email.to.name}.`;
}

const send = (email: FriendsFirstMentorEmail) => {
  sendFriendsFirstMentorEmail(email);
  return email;
};

/** E1 — after a Checklist save: only when Background Check changed INTO
 *  Passed (it wasn't Passed before). Re-saving Passed sends nothing. */
export function sendChecklistSaveEmails(input: {
  backgroundCheckBefore: string | undefined;
  backgroundCheckAfter: string | undefined;
  applicant: { firstName: string; lastName: string; email: string };
}): FriendsFirstMentorEmail[] {
  if (
    input.backgroundCheckAfter !== "Passed" ||
    input.backgroundCheckBefore === "Passed"
  )
    return [];
  return [
    send(
      buildMentorTrainingSignUpEmail(
        applicantRecipient(input.applicant),
      ),
    ),
  ];
}

/** E2 / E4 — after a session is saved (create or edit), comparing it with
 *  the saved session before the write. Each "Friends First Mentor" row gets
 *  E2 when it is new (its uid wasn't in the session) and E4 when its
 *  attendance is now Yes and wasn't before (or it is new). */
export function sendSessionSaveEmails(
  before: FriendsFirstSession | undefined,
  after: FriendsFirstSession,
): FriendsFirstMentorEmail[] {
  if (
    after.type !== MENTOR_TRAINING_SESSION_TYPE ||
    after.status === "Cancelled"
  )
    return [];
  const previous = new Map(
    (before?.participantList ?? []).map((p) => [p.uid, p]),
  );
  const out: FriendsFirstMentorEmail[] = [];
  for (const p of after.participantList) {
    if (p.role !== FRIENDS_FIRST_MENTOR_ROLE) continue;
    const was = previous.get(p.uid);
    // BA: no applicant portal — sent when staff add the applicant.
    if (!was)
      out.push(
        send(
          buildMentorTrainingRegistrationEmail(
            participantRecipient(p),
            after,
          ),
        ),
      );
    if (p.attended === true && was?.attended !== true)
      out.push(
        send(
          buildMentorTrainingCompleteEmail(
            participantRecipient(p),
            after,
          ),
        ),
      );
  }
  return out;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How often the reminder check runs while the app is open. */
export const MENTOR_TRAINING_REMINDER_CHECK_INTERVAL_MS = 60 * 1000;
// Prototype record of reminders sent, `${sessionId}:${uid}` (replace with
// the scheduled job's history), so each participant gets E3 once.
const remindersSent = new Set<string>();

/** E3 — every Scheduled Mentor Training Session that starts within the next
 *  24 hours and hasn't started yet, once per "Friends First Mentor".
 *  BA: 'a day prior' = within 24 h of start, only while the app is open. */
export function evaluateMentorTrainingReminders(
  now: Date = new Date(),
): FriendsFirstMentorEmail[] {
  const out: FriendsFirstMentorEmail[] = [];
  for (const s of getFriendsFirstSessions()) {
    if (
      s.type !== MENTOR_TRAINING_SESSION_TYPE ||
      s.status !== "Scheduled"
    )
      continue;
    const start = parseConnectionStart(s.startDate, s.startTime);
    const untilStart = start ? start.getTime() - now.getTime() : 0;
    if (untilStart <= 0 || untilStart > DAY_MS) continue;
    for (const p of s.participantList) {
      const key = `${s.id}:${p.uid}`;
      if (p.role !== FRIENDS_FIRST_MENTOR_ROLE || remindersSent.has(key))
        continue;
      remindersSent.add(key);
      out.push(
        send(
          buildMentorTrainingReminderEmail(participantRecipient(p), s),
        ),
      );
    }
  }
  return out;
}

/** Runs the E3 check on mount and once a minute (one timer for all
 *  sessions). `onSent` lets the app surface what was sent. Mount once,
 *  app-wide (same pattern as useAdmissionShadowTaskReminders). */
export function useMentorTrainingReminders(
  onSent?: (emails: FriendsFirstMentorEmail[]) => void,
): void {
  useEffect(() => {
    const run = () => {
      const emails = evaluateMentorTrainingReminders();
      if (emails.length) onSent?.(emails);
    };
    run();
    const timer = setInterval(
      run,
      MENTOR_TRAINING_REMINDER_CHECK_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Test-only reset. */
export function __resetFriendsFirstMentorEmailsForTest(): void {
  sentEmails.length = 0;
  remindersSent.clear();
}

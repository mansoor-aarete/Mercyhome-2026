/**
 * Transition Automation email — integration point (US 20274, Phase 4).
 *
 * Same approach as friendsFirstMentorEmails.ts: there is no email service,
 * so the email is built here with its exact subject and body, handed to a
 * stub that returns "not_configured", and recorded in an in-memory log.
 * One email per automation run (never per action), to every contributor.
 *
 *   - sendTransitionAutomationEmail → replace with the email API
 */

export interface TransitionAutomationEmailInput {
  /** Contributors: display names (first name is the first word). */
  recipients: { id: string; name: string }[];
  youthName: string;
  /** e.g. "Internal Transition" / "External Transition". */
  transitionType: string;
  /** MM/DD/YYYY */
  actualDate: string;
  /** MM/DD/YYYY h:mm AM/PM */
  actualDateTime: string;
  rolesEnded: string[];
  rolesActivated: string[];
  programChanges: string[];
  relationshipsEnded: string[];
  medicationsEnded: string[];
  passesCancelled: number;
  /** "<step>: <reason>" for every failed action. */
  manualFollowUp: string[];
  /** Checklist task names still open. */
  openChecklistTasks: string[];
  contributorDue: string;
  reviewerDue: string;
  link: string;
}

export interface TransitionAutomationEmail {
  to: { id: string; name: string }[];
  subject: string;
  /** Plain text, one line per "\n" ("" is a blank line). */
  body: string;
}

const list = (xs: string[]) => (xs.length ? xs.join(", ") : "None");
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export function buildTransitionAutomationEmail(
  input: TransitionAutomationEmailInput,
): TransitionAutomationEmail {
  // DEFAULT: one email to every contributor, greeting each by first name.
  const greeting = input.recipients.map((r) => firstName(r.name)).join(", ");
  return {
    to: input.recipients,
    subject: `Transition automation completed – ${input.youthName} – ${input.actualDate}`,
    body: [
      `Hi ${greeting},`,
      "",
      `The transition for ${input.youthName} (${input.transitionType}) took effect on ${input.actualDateTime}. The system completed these steps:`,
      "",
      `• Roles ended: ${list(input.rolesEnded)}`,
      `• Roles activated: ${list(input.rolesActivated)}`,
      `• Program associations changed: ${list(input.programChanges)}`,
      `• Relationships ended: ${list(input.relationshipsEnded)}`,
      `• Medication / prescription records ended: ${list(input.medicationsEnded)}`,
      `• Pass schedules cancelled: ${input.passesCancelled}`,
      "",
      `Needs manual follow-up: ${list(input.manualFollowUp)}`,
      "",
      `Still to do on the Checklist: ${list(input.openChecklistTasks)}. Contributor work is due ${input.contributorDue}; the reviewer finalizes by ${input.reviewerDue}.`,
      "",
      `Open the Checklist: ${input.link}`,
    ].join("\n"),
  };
}

// Prototype record of the emails handed to the stub.
const sent: TransitionAutomationEmail[] = [];

export function getTransitionAutomationEmailsSent(): TransitionAutomationEmail[] {
  return [...sent];
}

export function sendTransitionAutomationEmail(
  email: TransitionAutomationEmail,
): { status: "sent" | "not_configured" } {
  // Integration point: no email service exists yet.
  sent.push(email);
  return { status: "not_configured" };
}

/** Test-only reset. */
export function __resetTransitionAutomationEmailsForTest(): void {
  sent.length = 0;
}

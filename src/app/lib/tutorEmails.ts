/**
 * Tutor Program emails — integration point (US 20273, VMS Tutor CR).
 *
 * Same approach as friendsFirstMentorEmails.ts: there is no email service,
 * applicant portal or Reference Form yet, so each email is built here with
 * its exact subject and body, handed to a stub that returns
 * "not_configured", and recorded in an in-memory log. No real email is
 * sent; callers show a toast naming the recipient. Every email is sent from
 * TUTOR_EMAIL_FROM. Links are plain text until the pages exist.
 *
 *   - sendTutorEmail                    → replace with the email API
 *   - "Click here to begin Reference Form" → the Reference Form link
 *   - sendTutorReferenceSubmittedEmail (T2) → called by the external
 *                                        Reference Form on submit (no
 *                                        Homebase caller)
 *
 *   T1  Reference Request    stage changes INTO Awaiting Background Check
 *                            (one per reference with a valid email; the
 *                            reference's Sent date is set in the same
 *                            save) — and on Resend
 *   T2  Reference Submitted  the Reference Form is submitted
 *   T3  PGC & DCFS Training  Checklist: Completed Background Check → Passed
 */

import {
  changeStage,
  formatDisplayDate,
  updateTutorRecord,
  type ReferenceRecord,
  type TutorRecordState,
  type TutorStage,
} from "../data/tutorApplicantStore";
import type { CheckResult, TutorApplicant } from "../data/mockTutorApplicantData";

/** One sender for every Tutor Program email. */
export const TUTOR_EMAIL_FROM =
  "Mercy Home Tutor Program <tutorinfo@mercyhome.org>";

/** The stage whose start sends T1 to the references. */
export const TUTOR_REFERENCE_REQUEST_STAGE: TutorStage =
  "Awaiting Background Check";

export type TutorEmailKind =
  | "referenceRequest" // T1
  | "referenceSubmitted" // T2
  | "pgcDcfsTraining"; // T3

export const TUTOR_EMAIL_SUBJECTS: Record<TutorEmailKind, string> = {
  referenceRequest: "Mercy Home Tutor – Reference Request",
  referenceSubmitted: "Mercy Home Tutor – Reference Submitted",
  pgcDcfsTraining: "Complete Your PGC & DCFS Training",
};

export interface TutorEmailRecipient {
  name: string;
  email: string;
}

export interface TutorEmail {
  kind: TutorEmailKind;
  from: string;
  to: TutorEmailRecipient;
  subject: string;
  /** Plain text, one line per "\n" ("" is a blank line). */
  body: string;
  /** The Tutor Application (TA-…) the email is about. */
  applicantId: string;
  /** T1 / T2: the reference it is about. */
  referenceId?: string;
}

export interface TutorEmailResult {
  /** "not_configured" until a real email service is connected. */
  status: "sent" | "not_configured";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** True for an address an email can be sent to. */
export function isValidTutorEmail(email: string | undefined): boolean {
  return EMAIL_PATTERN.test((email ?? "").trim());
}

type ReferenceContact = Pick<ReferenceRecord, "id" | "name" | "email">;

function referenceRecipient(ref: ReferenceContact): TutorEmailRecipient {
  return { name: ref.name.trim(), email: ref.email.trim() };
}

// ─── Builders (bodies exactly as the client wrote them) ─────────────────────

/** T1 — Reference Request. */
export function buildTutorReferenceRequestEmail(input: {
  reference: ReferenceContact;
  applicantName: string;
  applicantId: string;
}): TutorEmail {
  const to = referenceRecipient(input.reference);
  return {
    kind: "referenceRequest",
    from: TUTOR_EMAIL_FROM,
    to,
    subject: TUTOR_EMAIL_SUBJECTS.referenceRequest,
    body: [
      `Dear ${to.name},`,
      "",
      `${input.applicantName} is applying to be a tutor at Mercy Home for Boys & Girls in Chicago and has listed you as a reference. Please click on the link below and complete the form to the best of your ability. If you have any questions about the reference form or tutoring, please feel free contact us at tutorinfo@mercyhome.org.`,
      "",
      "Click here to begin Reference Form",
      "",
      "Thank you taking the time to complete this reference form.",
      "",
      "Sincerely,",
      "",
      "The Education and Career Resources Team at Mercy Home for Boys & Girls",
    ].join("\n"),
    applicantId: input.applicantId,
    referenceId: input.reference.id,
  };
}

/** T2 — Reference Submitted. */
export function buildTutorReferenceSubmittedEmail(input: {
  reference: ReferenceContact;
  applicantName: string;
  applicantId: string;
}): TutorEmail {
  const to = referenceRecipient(input.reference);
  return {
    kind: "referenceSubmitted",
    from: TUTOR_EMAIL_FROM,
    to,
    subject: TUTOR_EMAIL_SUBJECTS.referenceSubmitted,
    body: [
      `Dear ${to.name},`,
      "",
      `Thank you for submitting the reference form for ${input.applicantName}. We appreciate your honest and thoughtful feedback about this applicant.`,
      "",
      "If you have any questions about the reference form or tutoring, please feel free to contact us at tutorinfo@mercyhome.org",
      "",
      "Sincerely,",
      "",
      "The Education and Career Resources Team",
    ].join("\n"),
    applicantId: input.applicantId,
    referenceId: input.reference.id,
  };
}

/** T3 — Complete Your PGC & DCFS Training (to the applicant). */
export function buildTutorTrainingEmail(input: {
  to: TutorEmailRecipient;
  applicantId: string;
}): TutorEmail {
  return {
    kind: "pgcDcfsTraining",
    from: TUTOR_EMAIL_FROM,
    to: { name: input.to.name.trim(), email: input.to.email.trim() },
    subject: TUTOR_EMAIL_SUBJECTS.pgcDcfsTraining,
    body: [
      "Dear Applicant,",
      "",
      "Your background check was successfully completed, and you are ready to move to the next stage of the application process.",
      "",
      "Included in this email are links to the VIRTUS and DCFS websites. You can access these websites to complete your VIRTUS Protecting God’s Children (PGC) training and your DCFS Mandated Reporter training. Both trainings are required to be a tutor for Mercy Home.",
      "",
      "To help expedite your application review process, please confirm with your references that their emailed reference responses have been submitted. If they believe they have not received the email, ask them to check their junk folder for an email from Mercy Home Tutor Program at tutorinfo@mercyhome.org.",
      "",
      "Virtual training sessions for DCFS Mandated Reporter training: https://mr.dcfstraining.org",
      "",
      "Virtual training sessions for VIRTUS Protecting God’s Children (PGC) training: www.virtusonline.org",
      "If you prefer to attend an in-person PGC training session, go to www.virtusonline.org and follow the instructions below to register for a session.",
      "",
      "Once you complete your PGC and DCFS trainings, log into your tutor application and upload a copy of your PGC and DCFS completion certificates.",
      "",
      "If you have already completed the trainings through another agency or church of the archdiocese, you do not need to attend additional training sessions. You only need to log into your tutor application and upload a copy of each completion certificate.",
      "",
      "If you have any questions, feel free to contact us at tutorinfo@mercyhome.org.",
      "",
      "Sincerely,",
      "",
      "The Education and Career Resources Team at Mercy Home for Boys & Girls",
    ].join("\n"),
    applicantId: input.applicantId,
  };
}

// ─── Stub + log ─────────────────────────────────────────────────────────────

// Prototype record of the emails handed to the stub (replace with the
// email service's history).
const sentEmails: TutorEmail[] = [];

export function getTutorEmailsSent(): TutorEmail[] {
  return [...sentEmails];
}

export function sendTutorEmail(email: TutorEmail): TutorEmailResult {
  // Integration point: no email service exists yet.
  sentEmails.push(email);
  return { status: "not_configured" };
}

/** Toast text shown for every sent email. */
export function tutorEmailToast(email: TutorEmail): string {
  return `Email "${email.subject}" sent to ${email.to.name}.`;
}

const send = (email: TutorEmail) => {
  sendTutorEmail(email);
  return email;
};

// ─── Triggers ───────────────────────────────────────────────────────────────

/**
 * T1 on a Stage change (pure): the stage change itself plus, only when the
 * stage moves INTO Awaiting Background Check from another stage, one T1 per
 * reference with a valid email and that reference's Sent date set to today.
 * The returned emails are built, not sent.
 */
export function tutorStageChange(
  rec: TutorRecordState,
  stage: TutorStage,
  applicant: Pick<TutorApplicant, "id" | "name">,
  today: Date = new Date(),
): { rec: TutorRecordState; emails: TutorEmail[] } {
  const next = changeStage(rec, stage);
  if (
    stage !== TUTOR_REFERENCE_REQUEST_STAGE ||
    rec.stage === TUTOR_REFERENCE_REQUEST_STAGE
  )
    return { rec: next, emails: [] };
  const sentDate = formatDisplayDate(today);
  const emails: TutorEmail[] = [];
  const references = next.references.map((ref) => {
    if (!isValidTutorEmail(ref.email)) return ref;
    emails.push(
      buildTutorReferenceRequestEmail({
        reference: ref,
        applicantName: applicant.name,
        applicantId: applicant.id,
      }),
    );
    return { ...ref, sentDate };
  });
  return { rec: { ...next, references }, emails };
}

/** Changes the Stage in one save and sends any T1 emails it produces
 *  (see tutorStageChange). Returns the emails sent. */
export function changeTutorStage(
  applicant: TutorApplicant,
  stage: TutorStage,
): TutorEmail[] {
  let emails: TutorEmail[] = [];
  updateTutorRecord(applicant, (r) => {
    const out = tutorStageChange(r, stage, applicant);
    emails = out.emails;
    return out.rec;
  });
  return emails.map(send);
}

/** T1 on Resend (DEFAULT): the same reference request again. Nothing is
 *  sent when the reference has no valid email. */
export function sendTutorReferenceRequestEmail(input: {
  reference: ReferenceContact;
  applicantName: string;
  applicantId: string;
}): TutorEmail | null {
  if (!isValidTutorEmail(input.reference.email)) return null;
  return send(buildTutorReferenceRequestEmail(input));
}

/** T2 — integration point for the external Reference Form: call it when a
 *  reference submits the form. No Homebase screen calls it. */
export function sendTutorReferenceSubmittedEmail(input: {
  reference: ReferenceContact;
  applicantName: string;
  applicantId: string;
}): TutorEmail {
  return send(buildTutorReferenceSubmittedEmail(input));
}

/** T3 — after a Checklist review: only when Completed Background Check
 *  changed INTO Passed (it wasn't Passed before). Re-saving Passed and
 *  Failed send nothing. */
export function sendTutorChecklistEmails(input: {
  itemId: string;
  before: CheckResult | undefined;
  after: CheckResult;
  to: TutorEmailRecipient;
  applicantId: string;
}): TutorEmail[] {
  if (
    input.itemId !== "background" ||
    input.after !== "passed" ||
    input.before === "passed"
  )
    return [];
  return [
    send(
      buildTutorTrainingEmail({
        to: input.to,
        applicantId: input.applicantId,
      }),
    ),
  ];
}

/** Test-only reset. */
export function __resetTutorEmailsForTest(): void {
  sentEmails.length = 0;
}

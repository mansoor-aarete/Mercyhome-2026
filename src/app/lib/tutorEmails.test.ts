// @vitest-environment jsdom
// US 20273: Tutor Program emails T1–T3 — exact subjects, bodies and sender,
// and when each one is sent.
import { describe, expect, it } from "vitest";
import {
  TUTOR_EMAIL_FROM,
  TUTOR_EMAIL_SUBJECTS,
  __resetTutorEmailsForTest,
  buildTutorReferenceRequestEmail,
  buildTutorReferenceSubmittedEmail,
  buildTutorTrainingEmail,
  changeTutorStage,
  getTutorEmailsSent,
  sendTutorChecklistEmails,
  sendTutorReferenceRequestEmail,
  sendTutorReferenceSubmittedEmail,
  tutorEmailToast,
  tutorStageChange,
} from "./tutorEmails";
import {
  formatDisplayDate,
  getTutorRecord,
  type TutorRecordState,
} from "../data/tutorApplicantStore";
import { getTutorApplicantById } from "../data/mockTutorApplicantData";

const REF = { id: "R1", name: " Pat Lee ", email: "pat@example.org" };
const APPLICANT = { id: "TA-900", name: "Jordan Reyes" };

// The shim runs beforeEach for every test file, so each test resets itself.
function reset() {
  localStorage.clear();
  __resetTutorEmailsForTest();
}

function record(overrides: Partial<TutorRecordState> = {}): TutorRecordState {
  const base = getTutorRecord(getTutorApplicantById("TA-101")!);
  return {
    ...base,
    stage: "In Progress",
    references: [
      { id: "A", name: "Ann Valid", relationship: "Teacher", email: "ann@example.org", phone: "", status: "awaiting", sentDate: "Jan 01, 2026", notes: "" },
      { id: "B", name: "Bo NoEmail", relationship: "Coach", email: "", phone: "", status: "awaiting", sentDate: "Jan 01, 2026", notes: "" },
      { id: "C", name: "Cy Bad", relationship: "Friend", email: "not-an-email", phone: "", status: "awaiting", sentDate: "Jan 01, 2026", notes: "" },
    ],
    ...overrides,
  };
}

describe("tutor email content", () => {
  it("every email uses the Tutor Program sender and exact subjects (en dash)", () => {
    reset();
    expect(TUTOR_EMAIL_FROM).toBe(
      "Mercy Home Tutor Program <tutorinfo@mercyhome.org>",
    );
    expect(TUTOR_EMAIL_SUBJECTS.referenceRequest).toBe(
      "Mercy Home Tutor – Reference Request",
    );
    expect(TUTOR_EMAIL_SUBJECTS.referenceSubmitted).toBe(
      "Mercy Home Tutor – Reference Submitted",
    );
    expect(TUTOR_EMAIL_SUBJECTS.pgcDcfsTraining).toBe(
      "Complete Your PGC & DCFS Training",
    );
    const emails = [
      buildTutorReferenceRequestEmail({ reference: REF, applicantName: APPLICANT.name, applicantId: APPLICANT.id }),
      buildTutorReferenceSubmittedEmail({ reference: REF, applicantName: APPLICANT.name, applicantId: APPLICANT.id }),
      buildTutorTrainingEmail({ to: { name: APPLICANT.name, email: "j@example.org" }, applicantId: APPLICANT.id }),
    ];
    for (const e of emails) expect(e.from).toBe(TUTOR_EMAIL_FROM);
  });

  it("T1 body is exactly the client text (space after the applicant name)", () => {
    reset();
    const e = buildTutorReferenceRequestEmail({ reference: REF, applicantName: APPLICANT.name, applicantId: APPLICANT.id });
    expect(e.to).toEqual({ name: "Pat Lee", email: "pat@example.org" });
    expect(e.referenceId).toBe("R1");
    expect(e.body).toBe(
      [
        "Dear Pat Lee,",
        "",
        "Jordan Reyes is applying to be a tutor at Mercy Home for Boys & Girls in Chicago and has listed you as a reference. Please click on the link below and complete the form to the best of your ability. If you have any questions about the reference form or tutoring, please feel free contact us at tutorinfo@mercyhome.org.",
        "",
        "Click here to begin Reference Form",
        "",
        "Thank you taking the time to complete this reference form.",
        "",
        "Sincerely,",
        "",
        "The Education and Career Resources Team at Mercy Home for Boys & Girls",
      ].join("\n"),
    );
  });

  it("T2 builder and the Reference Form helper (integration point)", () => {
    reset();
    const e = sendTutorReferenceSubmittedEmail({ reference: REF, applicantName: APPLICANT.name, applicantId: APPLICANT.id });
    expect(e.subject).toBe("Mercy Home Tutor – Reference Submitted");
    expect(e.body).toBe(
      [
        "Dear Pat Lee,",
        "",
        "Thank you for submitting the reference form for Jordan Reyes. We appreciate your honest and thoughtful feedback about this applicant.",
        "",
        "If you have any questions about the reference form or tutoring, please feel free to contact us at tutorinfo@mercyhome.org",
        "",
        "Sincerely,",
        "",
        "The Education and Career Resources Team",
      ].join("\n"),
    );
    expect(getTutorEmailsSent().length).toBe(1);
    expect(getTutorEmailsSent()[0].kind).toBe("referenceSubmitted");
  });

  it("T3 body is exactly the client text (God’s with U+2019)", () => {
    reset();
    const e = buildTutorTrainingEmail({ to: { name: "Jordan Reyes", email: "j@example.org" }, applicantId: APPLICANT.id });
    const lines = e.body.split("\n");
    expect(lines[0]).toBe("Dear Applicant,");
    expect(lines.length).toBe(22);
    expect(e.body.includes("VIRTUS Protecting God’s Children (PGC) training and your DCFS")).toBe(true);
    expect(e.body.includes("God's")).toBe(false);
    expect(lines).toContain("Virtual training sessions for DCFS Mandated Reporter training: https://mr.dcfstraining.org");
    expect(lines).toContain("Virtual training sessions for VIRTUS Protecting God’s Children (PGC) training: www.virtusonline.org");
    expect(lines[lines.length - 1]).toBe(
      "The Education and Career Resources Team at Mercy Home for Boys & Girls",
    );
    expect(tutorEmailToast(e)).toBe(
      'Email "Complete Your PGC & DCFS Training" sent to Jordan Reyes.',
    );
  });
});

describe("T1 Reference Request trigger", () => {
  it("sends one per reference with a valid email only on a change INTO Awaiting Background Check, with Sent date set in the same update", () => {
    reset();
    const today = new Date(2026, 10, 19);
    const out = tutorStageChange(record(), "Awaiting Background Check", APPLICANT, today);
    expect(out.rec.stage).toBe("Awaiting Background Check");
    expect(out.emails.map((e) => e.to.name)).toEqual(["Ann Valid"]);
    expect(out.emails[0].subject).toBe("Mercy Home Tutor – Reference Request");
    const sent = Object.fromEntries(out.rec.references.map((r) => [r.id, r.sentDate]));
    expect(sent.A).toBe(formatDisplayDate(today));
    expect(sent.B).toBe("Jan 01, 2026");
    expect(sent.C).toBe("Jan 01, 2026");
    // Built only — sending is the caller's job.
    expect(getTutorEmailsSent().length).toBe(0);
  });

  it("nothing on other stages or when already in Awaiting Background Check", () => {
    reset();
    expect(tutorStageChange(record(), "References Under Review", APPLICANT).emails.length).toBe(0);
    const already = tutorStageChange(record({ stage: "Awaiting Background Check" }), "Awaiting Background Check", APPLICANT);
    expect(already.emails.length).toBe(0);
  });

  it("changeTutorStage saves the stage and Sent dates together and logs each T1", () => {
    reset();
    const renata = getTutorApplicantById("TA-101")!;
    const before = getTutorRecord(renata);
    expect(before.stage === "Awaiting Background Check").toBeFalsy();
    const emails = changeTutorStage(renata, "Awaiting Background Check");
    const valid = before.references.filter((r) => /@/.test(r.email));
    expect(emails.length).toBe(valid.length);
    expect(getTutorEmailsSent().length).toBe(valid.length);
    const after = getTutorRecord(renata);
    expect(after.stage).toBe("Awaiting Background Check");
    const today = formatDisplayDate(new Date());
    for (const r of after.references) expect(r.sentDate).toBe(today);
    const saved = JSON.parse(localStorage.getItem("mh.tutorApplicantRecords.v1")!);
    expect(saved["TA-101"].stage).toBe("Awaiting Background Check");
    // Changing to the same stage again sends nothing.
    expect(changeTutorStage(renata, "Awaiting Background Check").length).toBe(0);
  });

  it("Resend logs the same T1 (none without a valid email)", () => {
    reset();
    const e = sendTutorReferenceRequestEmail({ reference: REF, applicantName: APPLICANT.name, applicantId: APPLICANT.id });
    expect(e?.kind).toBe("referenceRequest");
    expect(getTutorEmailsSent().length).toBe(1);
    expect(
      sendTutorReferenceRequestEmail({ reference: { ...REF, email: "" }, applicantName: APPLICANT.name, applicantId: APPLICANT.id }),
    ).toBe(null);
    expect(getTutorEmailsSent().length).toBe(1);
  });
});

describe("T3 PGC & DCFS Training trigger", () => {
  const to = { name: "Jordan Reyes", email: "j@example.org" };
  it("only when Completed Background Check becomes Passed", () => {
    reset();
    expect(sendTutorChecklistEmails({ itemId: "background", before: "pending", after: "passed", to, applicantId: "TA-900" }).length).toBe(1);
    expect(sendTutorChecklistEmails({ itemId: "background", before: "passed", after: "passed", to, applicantId: "TA-900" }).length).toBe(0);
    expect(sendTutorChecklistEmails({ itemId: "background", before: "pending", after: "failed", to, applicantId: "TA-900" }).length).toBe(0);
    expect(sendTutorChecklistEmails({ itemId: "orientation", before: "pending", after: "passed", to, applicantId: "TA-900" }).length).toBe(0);
    const log = getTutorEmailsSent();
    expect(log.length).toBe(1);
    expect(log[0].kind).toBe("pgcDcfsTraining");
    expect(log[0].to).toEqual(to);
  });
});

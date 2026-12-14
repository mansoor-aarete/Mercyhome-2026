// @vitest-environment jsdom
// US 20531: External Transition Summary → Summary tab — Youth Primary
// Contact, Key Contacts, Key Staff History, Reason for Transition,
// Recommendations, Summary of Care by ITP, Review assignment and the
// Ready for Review rules. Internal summaries are unchanged.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  READY_FOR_REVIEW_REASON_MESSAGE,
  READY_FOR_REVIEW_RECOMMENDATION_MESSAGE,
  READY_FOR_REVIEW_REVIEWER_MESSAGE,
  __resetTransitionSummariesForTest,
  createTransitionSummary,
  getTransitionSummarySnapshot,
  readyForReviewIssues,
  updateTransitionSummaryContent,
  type ExternalTransitionSummaryRecord,
  type TransitionContact,
} from "./transitionSummaryStore";
import { __resetSummaryTasksForTest } from "./transitionSummaryTaskStore";
import { eligibleStaffOptions } from "./programStaffAssignmentForm";
import { CONSTITUENTS } from "./mockConstituents";
import {
  constituentContactInfo,
  saveConstituentContactInfo,
  youthPrimaryContact,
} from "./transitionSummaryDetailsSources";
import {
  captureSnapshot,
  reportAssignment,
  summaryOfCarePrefill,
  withSummaryOfCare,
  type ReportItp,
} from "./externalReportModel";
import { externalReportHtml } from "../lib/printExternalReport";
import { advanceSummaryWorkflow } from "../lib/transitionTasks";
import {
  PHONE_OR_EMAIL_MESSAGE,
  TransitionContactsSection,
  contactsFromConstituents,
  modifyContactForm,
  multipleContactForm,
  newContactForm,
  validateContact,
  type ContactFormState,
  type KeyContactsOptions,
} from "../components/admissions/TransitionContactsSection";
import {
  KeyStaffHistorySection,
  STAFF_ROLE_OPTIONS,
  staffRoleChoice,
  type StaffFormState,
} from "../components/admissions/KeyStaffHistorySection";

const YOUTH = "20"; // Daniel White — Bernardin (Program 3)
const reviewer = () => eligibleStaffOptions()[0].id;
let n = 0;
const newId = () => `TS-20531-${++n}`;
const externalContent = {
  youthName: "",
  dateOfBirth: "",
  admissionDate: "",
  transitionDate: "",
  lengthOfStay: "",
  generatedDate: "",
  finalizedBy: "",
  finalizedDate: "",
  programHistory: [],
  keyStaffHistory: [],
  narratives: [],
};
const rec = (id: string) => getTransitionSummarySnapshot().records[id];

beforeEach(() => {
  window.localStorage.clear();
  __resetTransitionSummariesForTest();
  __resetSummaryTasksForTest();
});

function external(): string {
  const id = newId();
  const r = createTransitionSummary({
    id,
    youthId: YOUTH,
    type: "External",
    content: externalContent,
    transition: { actualDate: "12/01/2026", actualTime: "10:00 AM" },
  });
  if (!r.ok) throw new Error(r.message);
  return id;
}
const save = (id: string, content: object, transition?: object) => {
  const r = updateTransitionSummaryContent({
    id,
    youthId: YOUTH,
    type: "External",
    content,
    ...(transition
      ? { transition: { actualDate: "12/01/2026", actualTime: "10:00 AM", ...transition } }
      : {}),
  } as Parameters<typeof updateTransitionSummaryContent>[0]);
  if (!r.ok) throw new Error(r.message);
  return r.record;
};
const readyForReview = (id: string) =>
  advanceSummaryWorkflow({
    id,
    youthId: YOUTH,
    action: "Ready for Review",
    expectedRevision: rec(id).revision ?? 0,
    actor: "Tester",
    snapshot: { schema: 1 },
  });
const oneRec = [{ id: "TR-1", type: "Education" as const, recommendation: "Enroll in school." }];

describe("Ready for Review rules (H)", () => {
  it("External needs a Reason for Transition, a Recommendation and a Reviewer — one message per field", () => {
    const id = external();
    expect(readyForReviewIssues(rec(id))).toEqual({
      reviewerId: READY_FOR_REVIEW_REVIEWER_MESSAGE,
      reasonForTransition: READY_FOR_REVIEW_REASON_MESSAGE,
      recommendations: READY_FOR_REVIEW_RECOMMENDATION_MESSAGE,
    });
    expect(READY_FOR_REVIEW_REASON_MESSAGE).toBe("Enter the reason for transition.");
    expect(READY_FOR_REVIEW_RECOMMENDATION_MESSAGE).toBe("Add at least one recommendation.");

    save(id, {}, { reviewerId: reviewer() });
    let r = readyForReview(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(READY_FOR_REVIEW_REASON_MESSAGE);

    save(id, { reasonForTransition: "   " });
    expect(readyForReviewIssues(rec(id)).reasonForTransition).toBe(READY_FOR_REVIEW_REASON_MESSAGE);

    save(id, { reasonForTransition: "Completed the program." });
    r = readyForReview(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(READY_FOR_REVIEW_RECOMMENDATION_MESSAGE);

    save(id, { recommendations: oneRec });
    expect(readyForReviewIssues(rec(id))).toEqual({});
    expect(readyForReview(id).ok).toBe(true);
  });

  it("Internal is unchanged: no reason or recommendation needed", () => {
    const id = newId();
    createTransitionSummary({
      id,
      youthId: YOUTH,
      type: "Internal",
      content: { details: { plannedStatus: "Planned Transition" } },
      transition: { actualDate: "12/01/2026", actualTime: "10:00 AM", reviewerId: reviewer() },
    });
    expect(readyForReviewIssues(rec(id))).toEqual({});
    expect(readyForReview(id).ok).toBe(true);
  });

  it("existing External summaries keep their content; the new fields start empty", () => {
    const id = external();
    const r = rec(id) as ExternalTransitionSummaryRecord;
    expect(r.content.keyContacts).toBeUndefined();
    expect(r.content.reasonForTransition).toBeUndefined();
    expect(r.content.recommendations).toBeUndefined();
    // Saved like Internal's shapes; invalid rows are refused.
    expect(() => save(id, { keyContacts: [{ id: "x" }] })).toThrow();
    save(id, {
      keyContacts: contactsFromConstituents([CONSTITUENTS[0].id]),
      reasonForTransition: "Reason",
      recommendations: oneRec,
    });
    expect((rec(id) as ExternalTransitionSummaryRecord).content.keyContacts).toHaveLength(1);
  });
});

describe("Key Contacts (B)", () => {
  it("Constituent: Phone / Email / Address come from their profile", () => {
    const c = CONSTITUENTS.find((x) => x.phone && x.email)!;
    const [row] = contactsFromConstituents([c.id]);
    expect(row).toMatchObject({
      kind: "Constituent",
      constituentId: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: constituentContactInfo(c.id).address,
    });
  });

  it("Multiple adds one row per person", () => {
    const ids = CONSTITUENTS.slice(0, 3).map((c) => c.id);
    const rows = contactsFromConstituents(ids);
    expect(rows.map((r) => r.constituentId)).toEqual(ids);
    expect(new Set(rows.map((r) => r.id)).size).toBe(3);
  });

  it("Non-Constituent needs a phone or email (Key Contacts only)", () => {
    const f = newContactForm();
    const form: ContactFormState = {
      ...f,
      value: { ...f.value, kind: "Non-Constituent", name: "Food pantry" },
    };
    const r = validateContact(form, { requirePhoneOrEmail: true });
    expect("errors" in r && r.errors.phoneOrEmail).toBe(PHONE_OR_EMAIL_MESSAGE);
    expect(PHONE_OR_EMAIL_MESSAGE).toBe("Enter a phone or email.");
    // Internal (no option) is unchanged.
    expect("contact" in validateContact(form)).toBe(true);
    // Either one is enough.
    expect(
      "contact" in
        validateContact(
          { ...form, value: { ...form.value, phone: "(555) 111-2222" } },
          { requirePhoneOrEmail: true },
        ),
    ).toBe(true);
  });

  it("Add Phone / Email / Address saves to the constituent's profile", () => {
    const c = CONSTITUENTS.find((x) => String(x.id) === YOUTH)!;
    const before = { phone: c.phone, email: c.email, address: youthPrimaryContact(YOUTH).address };
    try {
      saveConstituentContactInfo(c.id, { phone: "(555) 000-1111" });
      saveConstituentContactInfo(c.id, { email: "new@example.com" });
      saveConstituentContactInfo(c.id, { address: "1 Main St, Chicago, IL 60601" });
      expect(youthPrimaryContact(YOUTH)).toMatchObject({
        phone: "(555) 000-1111",
        email: "new@example.com",
        address: "1 Main St, Chicago, IL 60601",
      });
      expect(constituentContactInfo(c.id).phone).toBe("(555) 000-1111");
    } finally {
      saveConstituentContactInfo(c.id, {
        phone: before.phone ?? "",
        email: before.email ?? "",
        address: before.address,
      });
    }
  });

  describe("popup", () => {
    let host: HTMLDivElement;
    let root: Root;
    beforeEach(() => {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
      window.matchMedia ??= ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
      host = document.createElement("div");
      document.body.appendChild(host);
      root = createRoot(host);
    });
    afterEach(() => {
      act(() => root.unmount());
      host.remove();
    });
    const calls = {
      many: [] as TransitionContact[][],
      removed: [] as string[],
      addInfo: [] as [number, string][],
      form: [] as (ContactFormState | null)[],
    };
    const kc = (): KeyContactsOptions => ({
      title: "Key Contacts",
      onApplyMany: (cs) => calls.many.push(cs),
      onRemove: (id) => calls.removed.push(id),
      onAddContactInfo: (id, f) => calls.addInfo.push([id, f]),
    });
    const render = (contacts: TransitionContact[], form: ContactFormState | null) =>
      act(() =>
        root.render(
          createElement(TransitionContactsSection, {
            contacts,
            readOnly: false,
            form,
            onFormChange: (f) => calls.form.push(f),
            onApply: () => {},
            keyContacts: kc(),
          }),
        ),
      );
    const button = (text: string, scope: ParentNode = document.body) =>
      [...scope.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);

    it("shows Add, Modify and Multiple and the five columns", () => {
      render([], null);
      expect(host.textContent).toContain("Key Contacts");
      for (const t of ["Add", "Modify", "Multiple"]) expect(button(t, host)).toBeTruthy();
      expect([...host.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
        "Person/Place",
        "Phone",
        "Email",
        "Address",
        "Description",
        "Actions",
      ]);
    });

    it("a constituent's missing value offers Add Phone / Add Email / Add Address", () => {
      const row: TransitionContact = {
        id: "TC-1",
        kind: "Constituent",
        constituentId: CONSTITUENTS[0].id,
        name: CONSTITUENTS[0].name,
        phone: "",
        email: "x@example.com",
        address: "",
        description: "",
      };
      render([row], modifyContactForm(row));
      expect(button("Add Phone")).toBeTruthy();
      expect(button("Add Address")).toBeTruthy();
      expect(button("Add Email")).toBeUndefined();
      expect((document.getElementById("its-contact-phone") as HTMLInputElement).readOnly).toBe(true);
      act(() => button("Add Phone")!.click());
      expect(calls.addInfo.at(-1)).toEqual([CONSTITUENTS[0].id, "phone"]);
    });

    it("Multiple → Apply adds one row per chosen person", () => {
      const ids = CONSTITUENTS.slice(0, 2).map((c) => String(c.id));
      render([], { ...multipleContactForm(), selectedIds: ids });
      act(() => button("Apply")!.click());
      expect(calls.many.at(-1)!.map((c) => String(c.constituentId))).toEqual(ids);
    });

    it("phone: cards with Modify / Remove in the ⋯ menu", () => {
      const [row] = contactsFromConstituents([CONSTITUENTS[0].id]);
      act(() =>
        root.render(
          createElement(TransitionContactsSection, {
            contacts: [row],
            readOnly: false,
            form: null,
            onFormChange: () => {},
            onApply: () => {},
            keyContacts: { ...kc(), phoneCards: true },
          }),
        ),
      );
      const list = host.querySelector('ul[aria-label="Key Contacts"]');
      expect(list).not.toBeNull();
      expect(host.querySelector("table")).toBeNull();
      expect(list!.querySelector("button[aria-haspopup]")).not.toBeNull();
      for (const f of ["Phone", "Email", "Address", "Description"]) expect(list!.textContent).toContain(f);
    });

    it("Remove only when editing, after confirmation", () => {
      const [row] = contactsFromConstituents([CONSTITUENTS[0].id]);
      render([row], newContactForm());
      expect(button("Remove")).toBeUndefined();
      render([row], modifyContactForm(row));
      act(() => button("Remove")!.click());
      const confirm = document.querySelector("[role=alertdialog]")!;
      expect(confirm.textContent).toContain("Remove this contact?");
      expect(calls.removed).not.toContain(row.id);
      act(() => button("Remove", confirm)!.click());
      expect(calls.removed.at(-1)).toBe(row.id);
    });
  });
});

describe("Key Staff History (C)", () => {
  it("roles: the program staff titles plus Other; a legacy role reads as Other", () => {
    expect(STAFF_ROLE_OPTIONS).toEqual([
      "Program Manager",
      "Therapist",
      "Supervisor",
      "ECR Coordinator",
      "Day Coordinator",
      "Youth Care Worker",
      "Transition Coach",
      "Other",
    ]);
    expect(staffRoleChoice("Therapist")).toBe("Therapist");
    expect(staffRoleChoice("Mentor")).toBe("Other");
    expect(staffRoleChoice("", true)).toBe("Other");
    expect(staffRoleChoice("")).toBe("");
  });

  it("Staff Member leads; Other needs Specify role; dates optional; legacy text kept", () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia ??= ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    })) as unknown as typeof window.matchMedia;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const legacy = { role: "Mentor", staffMember: "Pat Doe", startDate: "", endDate: "" };
    const applied: unknown[] = [];
    const forms: (StaffFormState | null)[] = [];
    const render = (form: StaffFormState | null) =>
      act(() =>
        root.render(
          createElement(KeyStaffHistorySection, {
            rows: [{ ...legacy, _key: "legacy-0" }],
            editing: true,
            form,
            onFormChange: (f) => forms.push(f),
            onApply: (_k, r) => applied.push(r),
          }),
        ),
      );
    try {
      render(null);
      expect([...host.querySelectorAll("th")].map((t) => t.textContent).slice(0, 4)).toEqual([
        "Staff Member",
        "Role",
        "Start Date",
        "End Date",
      ]);
      expect(host.querySelector("tbody tr")!.textContent).toContain("Mentor");
      // Modify the legacy row: Other + Specify role with its text.
      act(() => (host.querySelector('button[aria-label^="Modify staff history"]') as HTMLButtonElement).click());
      const opened = forms.at(-1)!;
      expect(opened.roleOther).toBe(true);
      render(opened);
      expect(document.getElementById("ets-staff-role")!.textContent).toContain("Other");
      expect((document.getElementById("ets-staff-role-other") as HTMLInputElement).value).toBe("Mentor");
      const applyBtn = () =>
        [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Apply Changes")!;
      // Other with no text is refused.
      render({ ...opened, value: { ...opened.value, role: "" } });
      act(() => applyBtn().click());
      expect(forms.at(-1)!.errors.role).toBe("Enter a role.");
      // No dates needed; the legacy text is kept as typed.
      render(opened);
      act(() => applyBtn().click());
      expect(applied.at(-1)).toMatchObject({ role: "Mentor", staffMember: "Pat Doe", startDate: "", endDate: "" });
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
});

describe("Summary of Care (F)", () => {
  const itp: ReportItp = {
    state: "ok",
    plans: [
      {
        id: 1,
        status: "Finalized",
        isFinalized: true,
        itpDate: "2026-04-15",
        startedDate: "",
        hasUnlinkedWorkspace: false,
        goals: [
          { id: "g1", goal: "Attend school daily", outcomeDomain: "Education & Vocation", startDate: "", targetEndDate: "", endDate: "", status: "Met", intermediate: false },
          { id: "g2", goal: "Use coping skills", outcomeDomain: "Mental Health", startDate: "", targetEndDate: "", endDate: "", status: "In Progress", intermediate: false },
        ],
      },
      {
        id: 2,
        status: "In Progress",
        isFinalized: false,
        itpDate: "2026-10-15",
        startedDate: "",
        hasUnlinkedWorkspace: false,
        goals: [
          { id: "g3", goal: "Find a part-time job", outcomeDomain: "Education & Vocation", startDate: "", targetEndDate: "", endDate: "", status: "", intermediate: false },
        ],
      },
    ],
  };

  it("each box is grouped by ITP", () => {
    expect(summaryOfCarePrefill("School & Career Commentary", itp)).toBe(
      "ITP 04/15/2026:\n- Attend school daily (Education & Vocation; Met)\n\nITP 10/15/2026:\n- Find a part-time job (Education & Vocation)",
    );
    expect(summaryOfCarePrefill("Mental Health Commentary", itp)).toBe(
      "ITP 04/15/2026:\n- Use coping skills (Mental Health; In Progress)",
    );
    expect(summaryOfCarePrefill("PTP & Goals", itp).split("ITP ").length - 1).toBe(2);
    expect(summaryOfCarePrefill("PTP & Goals", { state: "unreadable" })).toBe("");
  });

  it("fills only empty boxes; saved text is never replaced", () => {
    const out = withSummaryOfCare(
      [
        { title: "Therapy Commentary", content: "Saved by staff." },
        { title: "Mental Health Commentary", content: "" },
      ],
      itp,
    );
    expect(out.find((x) => x.title === "Therapy Commentary")!.content).toBe("Saved by staff.");
    expect(out.find((x) => x.title === "Mental Health Commentary")!.content).toContain("Use coping skills");
    // Offered boxes with ITP text are added; ones with nothing stay out.
    expect(out.map((x) => x.title)).toContain("School & Career Commentary");
    expect(out.map((x) => x.title)).not.toContain("Advocate Commentary");
  });
});

describe("Report, capture and print (A, G, J)", () => {
  it("captures the new sections and the youth's contact values at Ready for Review", () => {
    const id = external();
    save(
      id,
      {
        keyContacts: contactsFromConstituents([CONSTITUENTS[0].id]),
        reasonForTransition: "Completed the program.",
        recommendations: oneRec,
      },
      { reviewerId: reviewer() },
    );
    const cap = captureSnapshot(rec(id) as ExternalTransitionSummaryRecord, { version: 1, goals: {} } as never, new Date());
    expect(cap.ok).toBe(true);
    if (!cap.ok) return;
    expect(cap.snapshot.content.keyContacts).toHaveLength(1);
    expect(cap.snapshot.content.reasonForTransition).toBe("Completed the program.");
    expect(cap.snapshot.content.recommendations).toEqual(oneRec);
    expect(cap.snapshot.content.youthPrimaryContact).toEqual(youthPrimaryContact(YOUTH));
    expect(reportAssignment(rec(id) as ExternalTransitionSummaryRecord).reviewer).toBe(
      eligibleStaffOptions()[0].label,
    );
  });

  it("prints the sections in the screen's order, without the ITP-by-ITP Summary", () => {
    const id = external();
    save(id, { reasonForTransition: "Reason text", recommendations: oneRec }, { reviewerId: reviewer() });
    const r = rec(id) as ExternalTransitionSummaryRecord;
    const html = externalReportHtml({
      source: "live",
      status: r.status,
      content: { ...r.content, youthPrimaryContact: youthPrimaryContact(YOUTH) },
      itp: { state: "ok", plans: [] },
      events: [],
      assignment: reportAssignment(r),
    });
    const order = [
      "Youth Primary Contact Information",
      "Key Contacts",
      "Program History",
      "Key Staff History",
      "Reason for Transition",
      "Recommendations",
      "Summary of Care",
      "Review assignment",
    ].map((h) => html.indexOf(`<h2>${h}</h2>`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toContain("Individual Treatment Plans");
    expect(html).toContain("Reason text");
  });
});

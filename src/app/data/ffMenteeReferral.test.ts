import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  calcAge,
  validateReferral,
  type RefInput,
} from "./ffReferralDefinitions";
import { FF_REFERRAL_PERSONAS } from "./ffReferralPermissions";

const STAFF = FF_REFERRAL_PERSONAS["ff-staff"];
const INTAKE = FF_REFERRAL_PERSONAS["referral-intake"];
const KEY = "mh.ffMenteeRecords.v1";
const NOW = new Date(2026, 9, 21, 10, 0);

// ── Fake browser storage (module state loads from it on import) ──
let store: Record<string, string> = {};
let failWrites = false;
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => (k in store ? store[k] : null),
  setItem: (k: string, v: string) => {
    if (failWrites) throw new Error("QuotaExceeded");
    store[k] = v;
  },
  removeItem: (k: string) => delete store[k],
};

async function freshStore() {
  vi.resetModules();
  return import("./ffMenteeStore");
}

beforeEach(() => {
  store = {};
  failWrites = false;
});

const CB_VALUES: Record<string, string> = {
  staffRecommendation: "Strong fit for CB.",
  referralDate: "10/01/2026",
  callerName: "Maria Lopez",
  referrerRole: "School Counselor",
  callerRelationship: "Counselor",
  language: "English",
  phone: "0312 555 0100",
  extension: "012",
  email: "maria@example.org",
  state: "IL",
  zipcode: "06060",
  referralSource: "School",
  communityReferralOrg: "Rowe",
  candidateName: "Ava Diaz",
  candidateDob: "05/02/2014",
  candidateGender: "Female",
  followUp: "Call next week",
  contactDate: "10/01/2026",
  contactTime: "9:00 AM",
  contactType: "Phone",
  contactResult: "Reached",
  contactOrganization: "Rowe",
  contactDetails: "Spoke with counselor",
  bd_guardianName: "Rosa Diaz",
  bd_guardianPhone: "312 555 0101",
  bd_addressType: "Home",
  bd_address: "1 Main St",
  bd_city: "Chicago",
  bd_state: "IL",
  bd_zip: "60601",
  bd_neighborhood: "Loop",
  bd_ethnicity: "Hispanic",
  bs_runaway: "No",
  bs_selfHarm: "No",
  bs_hospitalized: "No",
  bs_aggressive: "No",
  rr_motivated: "Yes",
  rr_infoReceived: "Report card",
  familySituation: "Lives with mother",
  rr_otherSupport: "None",
  whyMentor: "Needs a role model",
  specialEducation: "No",
  rr_grades: "B average",
  rr_legal: "None",
  med_taking: "No",
  th_receiving: "No",
  ya_strengths: "Kind",
  ya_personality: "Art",
  ya_availability: "Weekends",
  ya_scheduling: "Flexible",
  ya_publicTransport: "Yes",
  so_impressions: "Positive",
  so_recommended: "Yes",
  so_notReferredReason: "Not applicable",
  so_referredOther: "No",
};
const AUTH = {
  authRelease: [
    {
      id: "row-1",
      dateSent: "09/01",
      dateReceived: "09/03",
      consentWith: "Teacher",
    },
  ],
};
const cb = (over: Record<string, string> = {}): RefInput => ({
  program: "Community-Based",
  values: { ...CB_VALUES, ...over },
  grids: AUTH,
});
const ids = (input: RefInput, staff = true) =>
  validateReferral(input, staff, NOW).map((e) => e.id);

describe("candidate age", () => {
  const today = new Date(2026, 9, 21);
  it("counts completed years around the birthday", () => {
    expect(calcAge("10/20/2014", today)).toBe(12);
    expect(calcAge("10/21/2014", today)).toBe(12);
    expect(calcAge("10/22/2014", today)).toBe(11);
  });
  it("rejects incomplete, impossible and future dates", () => {
    expect(calcAge("10/2", today)).toBeNull();
    expect(calcAge("02/30/2014", today)).toBeNull();
    expect(calcAge("10/22/2026", today)).toBeNull();
  });
});

describe("referral validation", () => {
  it("requires an explicit program on submit", () => {
    expect(ids({ program: "", values: {}, grids: {} })).toEqual(
      ["rf-recommendedProgram"],
    );
  });

  it("accepts a complete CB referral", () => {
    expect(ids(cb())).toEqual([]);
  });

  it("requires only the mandatory CB fields", () => {
    expect(
      ids({ program: "Community-Based", values: {}, grids: {} }),
    ).toEqual([
      "rf-referralDate",
      "rf-callerName",
      "rf-candidateName",
      "rf-bd_guardianPhone",
    ]);
  });

  it("treats whitespace as unanswered", () => {
    expect(ids(cb({ callerName: "   " }))).toEqual([
      "rf-callerName",
    ]);
  });

  it("keeps every other question optional, Staff Observations included", () => {
    expect(
      ids(
        cb({
          staffRecommendation: "",
          referralSource: "",
          rr_heardAbout: "",
          med_taking: "",
          th_receiving: "",
          bd_guardianName: "",
          so_impressions: "",
          so_referredOther: "Yes, YMCA",
          so_resourceDetails: "",
        }),
      ),
    ).toEqual([]);
  });

  it("validates contact identifiers, email and birthdate", () => {
    expect(
      ids(
        cb({
          phone: "abc",
          extension: "12a",
          email: "nope",
          candidateDob: "12/01/2030",
        }),
      ),
    ).toEqual([
      "rf-phone",
      "rf-extension",
      "rf-email",
      "rf-candidateDob",
    ]);
  });

  it("does not require or validate the authorization grid", () => {
    expect(ids({ ...cb(), grids: {} })).toEqual([]);
    expect(
      ids({
        ...cb(),
        grids: {
          authRelease: [
            {
              id: "row-2",
              dateSent: "x",
              dateReceived: "",
              consentWith: "",
            },
          ],
        },
      }),
    ).toEqual([]);
  });

  it("requires Grade and Parent/Guardian Name for WB/SB, without CB-only fields", () => {
    const wb: RefInput = {
      program: "Work-Based",
      values: {},
      grids: {},
    };
    expect(ids(wb)).toEqual([
      "rf-referralDate",
      "rf-candidateName",
      "rf-candidateGrade",
      "rf-bd_guardianName",
      "rf-bd_guardianPhone",
    ]);
    const sb: RefInput = {
      program: "School-Based",
      values: {
        referralDate: "10/01/2026",
        candidateName: "Leo Park",
        candidateGrade: "7",
        bd_guardianName: "Ann Park",
        bd_guardianPhone: "312 555 0102",
      },
      grids: {},
    };
    expect(ids(sb)).toEqual([]);
  });
});

describe("referral persistence", () => {
  it("saves an incomplete draft and updates the same id on resave", async () => {
    const s = await freshStore();
    const a = s.saveFFReferralDraft(
      { program: "", values: { callerName: "M" }, grids: {} },
      STAFF,
      NOW,
    );
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = s.saveFFReferralDraft(
      {
        id: a.referral.id,
        program: "Work-Based",
        values: { callerName: "M2" },
        grids: {},
      },
      STAFF,
      NOW,
    );
    expect(b.ok && b.referral.id).toBe(a.referral.id);
    const reloaded = await freshStore();
    const saved = reloaded.getSavedFFReferral(a.referral.id)!;
    expect(saved.status).toBe("draft");
    expect(saved.answers?.callerName).toBe("M2");
    expect(
      Object.keys(JSON.parse(store[KEY]).referrals),
    ).toHaveLength(1);
  });

  it("drafts are not offered as submitted referral choices", async () => {
    const s = await freshStore();
    const r = s.saveFFReferralDraft(cb(), STAFF, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(s.getFFReferral(r.referral.id)).toBeUndefined();
  });

  it("changes nothing when the write fails", async () => {
    const s = await freshStore();
    failWrites = true;
    const r = s.submitFFReferral(cb(), STAFF, NOW);
    expect(r).toEqual({ ok: false, reason: "storage" });
    expect(
      s
        .listFFReferrals()
        .some((x) => x.callerName === "Maria Lopez"),
    ).toBe(false);
  });

  it("submits once, keeps the Referral Date and does not create a mentee", async () => {
    const s = await freshStore();
    const mentees = JSON.stringify(
      Object.keys(
        JSON.parse(store[KEY] ?? '{"mentees":{}}').mentees,
      ),
    );
    const r = s.submitFFReferral(cb(), STAFF, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.referral.status).toBe("submitted");
    expect(r.referral.referralDate).toBe("10/01/2026");
    expect(r.referral.submittedDate).toBe("10/21/2026");
    expect(
      JSON.stringify(
        Object.keys(JSON.parse(store[KEY]).mentees),
      ),
    ).toBe(mentees);
    const again = s.submitFFReferral(
      { ...cb(), id: r.referral.id },
      STAFF,
      NOW,
    );
    expect(again).toEqual({ ok: false, reason: "locked" });
  });

  it("rejects an invalid submission inside the store", async () => {
    const s = await freshStore();
    const r = s.submitFFReferral(
      cb({ candidateName: "" }),
      STAFF,
      NOW,
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe("invalid");
    expect(store[KEY]).toBeUndefined();
  });

  it("ignores staff observations from an unauthorized user", async () => {
    const s = await freshStore();
    const a = s.saveFFReferralDraft(cb(), STAFF, NOW);
    if (!a.ok) throw new Error("save failed");
    const b = s.saveFFReferralDraft(
      {
        ...cb({ so_impressions: "Overwritten" }),
        id: a.referral.id,
      },
      INTAKE,
      NOW,
    );
    expect(b.ok && b.referral.answers?.so_impressions).toBe(
      "Positive",
    );
  });

  it("records Details History only for real, successful changes", async () => {
    const s = await freshStore();
    const a = s.saveFFReferralDraft(cb(), STAFF, NOW);
    if (!a.ok) throw new Error();
    expect(a.referral.detailsHistory).toHaveLength(1);
    const same = s.saveFFReferralDraft(
      { ...cb(), id: a.referral.id },
      STAFF,
      NOW,
    );
    expect(
      same.ok && same.referral.detailsHistory,
    ).toHaveLength(1);
    failWrites = true;
    s.saveFFReferralDraft(
      { ...cb({ followUp: "Later" }), id: a.referral.id },
      STAFF,
      NOW,
    );
    failWrites = false;
    expect(
      s.getSavedFFReferral(a.referral.id)!.detailsHistory,
    ).toHaveLength(1);
    const changed = s.saveFFReferralDraft(
      { ...cb({ followUp: "Later" }), id: a.referral.id },
      STAFF,
      NOW,
    );
    expect(
      changed.ok &&
        changed.referral.detailsHistory?.[1].changes,
    ).toEqual([
      {
        key: "followUp",
        label: "Follow Up",
        from: "Call next week",
        to: "Later",
      },
    ]);
  });

  it("promotes a CB referral once, atomically", async () => {
    const s = await freshStore();
    const sub = s.submitFFReferral(cb(), STAFF, NOW);
    if (!sub.ok) throw new Error();
    failWrites = true;
    expect(s.promoteFFReferral(sub.referral.id, NOW)).toEqual({
      ok: false,
      reason: "storage",
    });
    expect(s.getSavedFFReferral(sub.referral.id)!.status).toBe(
      "submitted",
    );
    failWrites = false;
    const p = s.promoteFFReferral(sub.referral.id, NOW);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.mentee.name).toBe("Ava Diaz");
    expect(p.mentee.programme).toBe("Community-Based");
    expect(p.mentee.referralSource).toBe("School");
    expect(p.mentee.referralId).toBe(sub.referral.id);
    expect(p.mentee.coordinator).toBe("");
    const again = s.promoteFFReferral(sub.referral.id, NOW);
    expect(again.ok && again.existing && again.mentee.id).toBe(
      p.mentee.id,
    );
    const reloaded = await freshStore();
    expect(
      reloaded.getFFReferral(sub.referral.id)?.status,
    ).toBe("promoted");
    expect(reloaded.getFFMentee(p.mentee.id)?.referralId).toBe(
      sub.referral.id,
    );
  });

  it("creates the mentee's Constituent record once, in the same write", async () => {
    const s = await freshStore();
    const { CONSTITUENTS } = await import("./mockConstituents");
    const before = CONSTITUENTS.length;
    const sub = s.submitFFReferral(cb(), STAFF, NOW);
    if (!sub.ok) throw new Error();
    failWrites = true;
    expect(s.promoteFFReferral(sub.referral.id, NOW).ok).toBe(false);
    expect(CONSTITUENTS.length).toBe(before);
    failWrites = false;
    const p = s.promoteFFReferral(sub.referral.id, NOW);
    if (!p.ok) throw new Error();
    const mine = () =>
      CONSTITUENTS.filter((c) => c.ffMenteeId === p.mentee.id);
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({
      name: "Ava Diaz",
      type: "Individual",
      role: "Friends First Mentee",
      status: "Active",
      program: "Friends First",
      lastUpdated: "2026-10-21",
    });
    expect(
      CONSTITUENTS.filter((c) => c.id === mine()[0].id),
    ).toHaveLength(1);
    s.promoteFFReferral(sub.referral.id, NOW);
    expect(mine()).toHaveLength(1);
    await freshStore();
    const { CONSTITUENTS: reloaded } = await import(
      "./mockConstituents"
    );
    expect(
      reloaded.filter((c) => c.ffMenteeId === p.mentee.id),
    ).toHaveLength(1);
  });

  it("promotes a WB referral with its program and no birthdate", async () => {
    const s = await freshStore();
    const sub = s.submitFFReferral(
      {
        program: "Work-Based",
        values: {
          referralDate: "10/01/2026",
          candidateName: "Leo Park",
          candidateGrade: "7",
          bd_guardianName: "Ann Park",
          bd_guardianPhone: "312 555 0102",
        },
        grids: {},
      },
      STAFF,
      NOW,
    );
    if (!sub.ok) throw new Error(JSON.stringify(sub));
    const p = s.promoteFFReferral(sub.referral.id, NOW);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.mentee.programme).toBe("Work-Based");
    expect(p.mentee.dob).toBe("");
    expect(p.mentee.referralSource).toBe("Unknown");
  });

  it("closes without validation, locks until reopened, then returns to Pending", async () => {
    const s = await freshStore();
    const c = s.closeFFReferral(
      { program: "", values: { callerName: "M" }, grids: {} },
      STAFF,
      NOW,
    );
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.referral.status).toBe("closed");
    expect(s.getFFReferral(c.referral.id)).toBeUndefined();
    expect(
      s.saveFFReferralDraft(
        { id: c.referral.id, program: "", values: {}, grids: {} },
        STAFF,
        NOW,
      ),
    ).toEqual({ ok: false, reason: "locked" });
    expect(s.promoteFFReferral(c.referral.id, NOW)).toEqual({
      ok: false,
      reason: "locked",
    });
    const r = s.reopenFFReferral(c.referral.id, NOW);
    expect(r.ok && r.referral.status).toBe("draft");
    expect(r.ok && r.referral.answers?.callerName).toBe("M");
    expect(s.reopenFFReferral(c.referral.id, NOW)).toEqual({
      ok: false,
      reason: "locked",
    });
  });

  it("never overwrites unreadable storage and keeps unrelated data", async () => {
    store[KEY] = "{not json";
    const s = await freshStore();
    expect(s.isFFStoreUnreadable()).toBe(true);
    expect(s.saveFFReferralDraft(cb(), STAFF, NOW)).toEqual({
      ok: false,
      reason: "unreadable",
    });
    expect(store[KEY]).toBe("{not json");

    store[KEY] = JSON.stringify({
      mentees: {},
      referrals: {},
      matchClosures: {
        "MM-1": { endDate: "x", endTime: "y", at: 1 },
      },
    });
    const t = await freshStore();
    t.saveFFReferralDraft(cb(), STAFF, NOW);
    expect(
      JSON.parse(store[KEY]).matchClosures["MM-1"].at,
    ).toBe(1);
  });

  it("normalizes legacy referrals without inventing answers", async () => {
    const s = await freshStore();
    const seeded = s.getFFReferral("RF-101")!;
    expect(seeded.status).toBeDefined();
    expect(seeded.referralDate).toBe("");
    expect(seeded.answers).toEqual({});
    expect(seeded.submittedDate).toBe("08/28/2025");
  });
});
// US 20040 intake question rules: which questions each Sub-Program sees,
// what is mandatory, and that hidden questions are never validated.
import { describe, expect, it } from "vitest";
import {
  GUARDIAN_GROUPS,
  YOUTH_GROUPS,
  applicableFields,
  validateQuestionnaire,
  visibleGroups,
  visibleItems,
} from "./ffMenteeIntake";
import type { FFSubProgramme } from "./mockFriendsFirstData";

const CB: FFSubProgramme = "Community-Based";
const SB: FFSubProgramme = "School-Based";
const WB: FFSubProgramme = "Work-Based";

const keys = (groups: typeof GUARDIAN_GROUPS, p: FFSubProgramme) =>
  applicableFields(groups, p).map((f) => f.key);

describe("Intake – Guardian", () => {
  it("CB sees its own questions only", () => {
    const k = keys(GUARDIAN_GROUPS, CB);
    for (const key of [
      "g_planMove",
      "g_moveWhenWhere",
      "g_homeResp",
      "g_homeRespWell",
      "g_triggers",
      "g_rulesHome",
      "g_rulesSchool",
      "g_employed",
      "g_workType",
      "g_insurance",
      "g_everCounselor",
      "g_likeCounseling",
      "g_counselingFocus",
      "g_counselingBeneficial",
    ])
      expect(k.includes(key)).toBe(true);
    for (const key of [
      "g_transferSchools",
      "g_noHome",
      "g_noSchool",
      "g_pickup",
      "g_currentCounselor",
      "g_homeChallenges",
    ])
      expect(k.includes(key)).toBe(false);
  });

  it("SB and WB see the same SB/WB questions", () => {
    for (const p of [SB, WB]) {
      const k = keys(GUARDIAN_GROUPS, p);
      for (const key of [
        "g_pickup",
        "g_currentCounselor",
        "g_homeChallenges",
        "g_homeChallengesNotes",
        "g_triggers",
        "g_counselingFocus",
        "g_trauma",
      ])
        expect(k.includes(key)).toBe(true);
      for (const key of [
        "g_transferSchools",
        "g_moveWhenWhere",
        "g_homeResp",
        "g_rulesHome",
        "g_employed",
        "g_insurance",
        "g_everCounselor",
        "g_likeCounseling",
        "g_noHome",
      ])
        expect(k.includes(key)).toBe(false);
    }
  });

  it("'If yes, when and where?' is required only after a yes to moving", () => {
    expect(
      validateQuestionnaire(GUARDIAN_GROUPS, {}, {}, CB)
        .g_moveWhenWhere,
    ).toBeUndefined();
    expect(
      validateQuestionnaire(
        GUARDIAN_GROUPS,
        { g_planMove: "Yes" },
        {},
        CB,
      ).g_moveWhenWhere,
    ).toBe("Required");
  });

  it("never validates questions hidden for the Sub-Program", () => {
    const e = validateQuestionnaire(GUARDIAN_GROUPS, {}, {}, SB);
    expect(e.g_homeResp).toBeUndefined();
    expect(e.g_insurance).toBeUndefined();
    expect(e.g_homeChallenges).toBe("Required");
    expect(e.g_triggers).toBe("Required");
  });

  it("keeps the weekly availability grid and the 'Please explain' wrapper is gone", () => {
    const avail = GUARDIAN_GROUPS.find(
      (g) => g.id === "g-availability",
    )!;
    expect(
      avail.items.some((it) => it.kind === "availabilityGrid"),
    ).toBe(true);
    const emp = GUARDIAN_GROUPS.find((g) => g.id === "g-employment")!;
    expect(emp.items.some((it) => it.kind === "prompt")).toBe(false);
  });

  it("orders the CB medical block as in the ticket", () => {
    const med = GUARDIAN_GROUPS.find((g) => g.id === "g-medical")!;
    const order = visibleItems(med, CB).map((it) =>
      it.kind === "field" || it.kind === "grid" ? it.key : it.kind,
    );
    const idx = (k: string) => order.indexOf(k);
    expect(idx("g_mhHospitalized")).toBeGreaterThan(-1);
    expect(idx("guardianHospitalizations")).toBe(
      idx("g_mhHospitalized") + 1,
    );
    expect(idx("g_suicidal")).toBe(idx("g_mhHospitalized") + 2);
    expect(idx("g_selfHarm")).toBe(idx("g_mhHospitalized") + 3);
    expect(idx("g_householdMI")).toBe(idx("g_mhHospitalized") + 4);
  });
});

describe("Intake – Youth", () => {
  it("new and all-program questions show for CB, SB and WB", () => {
    for (const p of [CB, SB, WB]) {
      const k = keys(YOUTH_GROUPS, p);
      for (const key of [
        "y_likeSchool",
        "y_likeSchoolWhy",
        "y_bullying",
        "y_limitsReact",
        "y_workWithAdults",
        "y_diversityConcerns",
        "y_family",
        "y_joyConcerns",
        "y_hopeful",
        "y_hopeMentorLike",
      ])
        expect(k.includes(key)).toBe(true);
      for (const key of [
        "y_bullyingAtSchool",
        "y_bullied",
        "y_bullyOthers",
        "y_teachers",
        "y_followDirections",
        "y_shareFeelings",
        "y_happySad",
        "y_laughWorry",
      ])
        expect(k.includes(key)).toBe(false);
    }
  });

  it("CB-only and SB/WB-only questions follow the Sub-Program", () => {
    const cb = keys(YOUTH_GROUPS, CB);
    const sb = keys(YOUTH_GROUPS, SB);
    for (const key of [
      "y_subjects",
      "y_safeSchool",
      "y_safeSchoolWhy",
      "y_trustedAdult",
      "y_differentBackground",
      "y_chores",
      "y_goodFriendWhy",
    ]) {
      expect(cb.includes(key)).toBe(true);
      expect(sb.includes(key)).toBe(false);
    }
    expect(sb.includes("y_groupActivities")).toBe(true);
    expect(cb.includes("y_groupActivities")).toBe(false);
  });

  it("Community starts with the different-background question for CB", () => {
    const community = visibleGroups(YOUTH_GROUPS, CB).find(
      (g) => g.id === "y-community",
    )!;
    const first = visibleItems(community, CB)[0];
    expect(first.kind === "field" && first.key).toBe(
      "y_differentBackground",
    );
  });
});

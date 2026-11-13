// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFFMentee, setFFMenteeStage } from "./ffMenteeStore";
import {
  FF_MENTEE_STAGES,
  MOCK_FF_MENTEES,
  migrateMenteeStage,
  type FFMentee,
} from "./mockFriendsFirstData";
import { normalizeMentee } from "./ffMenteeIntake";

const KEY = "mh.ffMenteeRecords.v1";
/** Seeded mentees with no Promotion Date, not yet at Referral Accepted. */
const unstamped = () =>
  MOCK_FF_MENTEES.filter(
    (m) => !m.promotionDate && m.stage !== "Referral Accepted",
  );

describe("setFFMenteeStage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("failed save leaves the stage and Promotion Date unchanged", () => {
    const id = unstamped()[0].id;
    const before = { ...getFFMentee(id)! };
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(
      () => {
        throw new Error("quota");
      },
    );
    expect(setFFMenteeStage(id, "Referral Accepted")).toEqual({
      ok: false,
      reason: "storage",
    });
    const after = getFFMentee(id)!;
    expect(after.stage).toBe(before.stage);
    expect(after.promotionDate).toBe(before.promotionDate);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("stamps the Promotion Date at Referral Accepted (US 20040), then keeps it", () => {
    const id = unstamped()[0].id;
    expect(setFFMenteeStage(id, "Referral Accepted")).toEqual({
      ok: true,
      changed: true,
    });
    const promoted = getFFMentee(id)!;
    expect(promoted.promotionDate).toMatch(
      /^\d{2}\/\d{2}\/\d{4}$/,
    );
    const saved = JSON.parse(localStorage.getItem(KEY)!)
      .mentees[id];
    expect(saved.stage).toBe("Referral Accepted");
    expect(saved.promotionDate).toBe(promoted.promotionDate);

    for (const stage of ["Ready for Match", "Matched"] as const) {
      expect(setFFMenteeStage(id, stage)).toEqual({
        ok: true,
        changed: true,
      });
      expect(getFFMentee(id)!.promotionDate).toBe(
        promoted.promotionDate,
      );
    }
    // Back to Referral Accepted: the first stamp wins.
    expect(setFFMenteeStage(id, "Referral Accepted")).toEqual({
      ok: true,
      changed: true,
    });
    expect(getFFMentee(id)!.promotionDate).toBe(
      promoted.promotionDate,
    );
    // Re-selecting the same stage changes nothing.
    expect(setFFMenteeStage(id, "Referral Accepted")).toEqual({
      ok: true,
      changed: false,
    });
  });

  it("Ready for Match no longer stamps a Promotion Date", () => {
    const id = unstamped()[0].id;
    expect(setFFMenteeStage(id, "Ready for Match")).toEqual({
      ok: true,
      changed: true,
    });
    expect(getFFMentee(id)!.promotionDate).toBeNull();
  });

  it("reports a missing record", () => {
    expect(setFFMenteeStage("NOPE", "Matched")).toEqual({
      ok: false,
      reason: "missing",
    });
  });
});

describe("mentee stage migration (US 20040)", () => {
  it("maps every pre-20040 stage and keeps current stages", () => {
    expect(migrateMenteeStage("Referral Received")).toBe(
      "Referral Accepted",
    );
    expect(migrateMenteeStage("Under Review")).toBe(
      "Referral Accepted",
    );
    expect(migrateMenteeStage("Guardian Intake Complete")).toBe(
      "Intake Complete",
    );
    expect(migrateMenteeStage("Youth Intake Complete")).toBe(
      "Intake Complete",
    );
    expect(migrateMenteeStage("Active")).toBe("Matched");
    for (const s of FF_MENTEE_STAGES)
      expect(migrateMenteeStage(s)).toBe(s);
  });

  it("migrates a saved mentee on load without changing anything else", () => {
    const old = {
      ...structuredClone(MOCK_FF_MENTEES[0]),
      stage: "Youth Intake Complete",
      promotionDate: null,
    } as unknown as FFMentee;
    const m = normalizeMentee(old);
    expect(m.stage).toBe("Intake Complete");
    expect(m.promotionDate).toBeNull();
    expect(m.name).toBe(old.name);
    expect(m.notes).toBe(old.notes);
  });

  it("every seeded mentee is at one of the six stages", () => {
    for (const m of MOCK_FF_MENTEES)
      expect(
        (FF_MENTEE_STAGES as readonly string[]).includes(m.stage),
      ).toBe(true);
  });
});

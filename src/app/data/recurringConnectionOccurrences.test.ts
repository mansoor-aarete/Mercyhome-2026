// @vitest-environment jsdom
// US 20507 section 6: recurring occurrences in the compliance and upcoming
// connection readers — each occurrence judged on its own (past + not
// Submitted/Finalized → unfinalized; future + Scheduled → upcoming), the
// series record never counted, no duplicates.
import { afterEach, describe, expect, it } from "vitest";
import {
  getRecurringOccurrences,
  isUnfinalizedOccurrence,
  isUpcomingOccurrence,
  occurrenceStartIso,
  type RecurringOccurrence,
} from "./recurringConnectionOccurrences";
import { DEMO_SERIES, DEMO_SERIES_YOUTH_ID } from "./connectionSeriesDemo";
import { getUnfinalizedConnectionsForProgram } from "./mockYouthProgramData";
import {
  resetYouthConnectionStore,
  updateYouthConnections,
} from "./youthConnectionStore";
import { getUnfinalizedCommunityCareConnections } from "../components/pages/CommunityCareMemberPage";

afterEach(() => resetYouthConnectionStore());

const NOW = new Date(2026, 11, 14, 12, 0); // 12/14/2026 12:00 PM
const occ = (over: Partial<RecurringOccurrence> = {}): RecurringOccurrence => ({
  id: "o-1",
  seriesId: "CS-T",
  type: "Therapy Session",
  startDate: "12/14/2026",
  endDate: "12/14/2026",
  startTime: "10:00 AM",
  endTime: "11:00 AM",
  status: "Scheduled",
  ...over,
});
const later = { startTime: "02:00 PM", endTime: "03:00 PM" };

describe("unfinalized rule: started and not Submitted/Finalized", () => {
  it("includes past Scheduled / Incomplete occurrences", () => {
    expect(isUnfinalizedOccurrence(occ(), NOW)).toBe(true);
    expect(isUnfinalizedOccurrence(occ({ status: "Incomplete" }), NOW)).toBe(true);
    expect(
      isUnfinalizedOccurrence(occ({ startDate: "11/03/2026", endDate: "11/03/2026" }), NOW),
    ).toBe(true);
  });
  it("excludes Submitted/Finalized, Cancelled, finalized and future ones", () => {
    expect(isUnfinalizedOccurrence(occ({ status: "Submitted/Finalized" }), NOW)).toBe(false);
    expect(isUnfinalizedOccurrence(occ({ status: "Cancelled" }), NOW)).toBe(false);
    expect(isUnfinalizedOccurrence(occ({ finalized: true }), NOW)).toBe(false);
    expect(isUnfinalizedOccurrence(occ(later), NOW)).toBe(false);
    expect(
      isUnfinalizedOccurrence(occ({ startDate: "12/15/2026", endDate: "12/15/2026" }), NOW),
    ).toBe(false);
  });
});

describe("upcoming rule: future and Scheduled", () => {
  it("includes future Scheduled occurrences only", () => {
    expect(isUpcomingOccurrence(occ(later), NOW)).toBe(true);
    expect(
      isUpcomingOccurrence(occ({ startDate: "01/05/2027", endDate: "01/05/2027" }), NOW),
    ).toBe(true);
    expect(isUpcomingOccurrence(occ({ ...later, status: "Cancelled" }), NOW)).toBe(false);
    expect(isUpcomingOccurrence(occ({ ...later, status: "Incomplete" }), NOW)).toBe(false);
    expect(isUpcomingOccurrence(occ(), NOW)).toBe(false);
  });
});

describe("which records count", () => {
  it("only occurrences: never the series record or non-recurring connections; no duplicates", () => {
    const seriesRecord = { ...DEMO_SERIES.series }; // seriesId, no id
    const plain = { ...occ({ id: "plain-1" }), seriesId: undefined };
    const a = occ({ id: "a" });
    const list = getRecurringOccurrences({
      "2": [seriesRecord, plain, a, a],
      "3": [a, occ({ id: "b" })],
    });
    const ids = list.map((o) => o.occurrence.id);
    expect(ids.filter((id) => id !== "a" && id !== "b")).toEqual(
      DEMO_SERIES.occurrences.map((o) => o.id),
    );
    expect(ids.filter((id) => id === "a")).toHaveLength(1);
    expect(ids).toContain("b");
    expect(ids).not.toContain("plain-1");
    expect(list.every((o) => o.occurrence.id)).toBe(true);
  });
  it("uses the demo youth's seed only until that youth's list is saved", () => {
    expect(getRecurringOccurrences({}).length).toBe(DEMO_SERIES.occurrences.length);
    expect(getRecurringOccurrences({ [DEMO_SERIES_YOUTH_ID]: [] })).toEqual([]);
  });
  it("gives the start as YYYY-MM-DDTHH:MM:00", () => {
    expect(occurrenceStartIso(occ(later))).toBe("2026-12-14T14:00:00");
  });
});

describe("readers (demo series: Emily Johnson, weekly Therapy, Program 1)", () => {
  const demo = DEMO_SERIES.occurrences;
  const pastIncomplete = demo.find((o) => o.status === "Incomplete")!;
  const nextScheduled = demo.find((o) => isUpcomingOccurrence(o as RecurringOccurrence))!;
  const saveEmily = (list: typeof demo) =>
    updateYouthConnections(DEMO_SERIES_YOUTH_ID, list, demo);
  const cancel = (ids: string[]) =>
    saveEmily(demo.map((o) => (ids.includes(o.id) ? { ...o, status: "Cancelled" } : o)));
  const programIds = () =>
    getUnfinalizedConnectionsForProgram(1).map((c) => c.id);
  const upcomingIds = () =>
    getRecurringOccurrences()
      .filter((o) => isUpcomingOccurrence(o.occurrence))
      .map((o) => o.occurrence.id);

  it("Program Unfinalized Connections lists the past un-finalized occurrence only", () => {
    const ids = programIds();
    expect(ids).toContain(pastIncomplete.id);
    for (const o of demo.filter((o) => o.id !== pastIncomplete.id))
      expect(ids).not.toContain(o.id);
    expect(ids).toEqual(expect.arrayContaining([203, 206]));
    const row = getUnfinalizedConnectionsForProgram(1).find((c) => c.id === pastIncomplete.id)!;
    expect(row).toMatchObject({
      constituentIds: [1],
      status: "Incomplete",
      isFinalized: false,
      connectionType: "Therapy Session",
    });
  });
  it("upcoming lists the next Scheduled occurrence", () => {
    expect(upcomingIds()).toContain(nextScheduled.id);
    expect(upcomingIds()).not.toContain(pastIncomplete.id);
  });
  it("cancelling those occurrences removes them from both", () => {
    cancel([pastIncomplete.id, nextScheduled.id]);
    expect(programIds()).not.toContain(pastIncomplete.id);
    expect(upcomingIds()).not.toContain(nextScheduled.id);
    expect(programIds()).toEqual(expect.arrayContaining([203, 206]));
  });
  it("Community Care Compliance lists Community Care Members' occurrences only", () => {
    const cc = () => getUnfinalizedCommunityCareConnections().map((c) => String(c.id));
    expect(cc()).not.toContain(pastIncomplete.id); // Emily is a youth
    const memberOcc = occ({ id: "cc-occ-1", startDate: "11/03/2026", endDate: "11/03/2026" });
    updateYouthConnections("9411", [memberOcc, { ...memberOcc, id: "cc-occ-2", status: "Submitted/Finalized" }], []);
    expect(cc()).toContain("cc-occ-1");
    expect(cc()).not.toContain("cc-occ-2");
    const row = getUnfinalizedCommunityCareConnections().find((c) => String(c.id) === "cc-occ-1");
    expect((row as { memberName?: string } | undefined)?.memberName).toBe("Maya Patel");
  });
});

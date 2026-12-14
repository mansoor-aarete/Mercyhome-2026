// @vitest-environment jsdom
// US 20359: agency-wide Compliance items — each category's criteria, the
// Program filter, de-duplication and the Program on every item; plus the
// Program record queries keep their results.
import { describe, expect, it } from "vitest";
import { buildComplianceItems } from "./complianceItems";
import {
  getConnections,
  getIncidentReports,
  getItps,
  getUnfinalizedConnectionsForProgram,
  getUnfinalizedItpsForProgram,
  setIncidentReportsData,
  setItpsData,
  type ItpRecord,
} from "./mockYouthProgramData";
import { getProgramById } from "./mockProgramsData";
import {
  getTransitionSummarySnapshot,
  isEditableSummaryStatus,
} from "./transitionSummaryStore";

const iso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const keys = (programIds: number[], category?: string) =>
  buildComplianceItems(programIds)
    .filter((i) => !category || i.category === category)
    .map((i) => i.key);

function withItps(extra: ItpRecord[], fn: () => void) {
  const before = getItps();
  setItpsData([...before, ...extra]);
  try {
    fn();
  } finally {
    setItpsData(before);
  }
}
const itp = (id: number, days: number, over: Partial<ItpRecord> = {}): ItpRecord => ({
  id,
  constituentId: 2, // active in Program 1
  itpDate: iso(days),
  startedDate: "",
  status: "In Progress",
  isFinalized: false,
  itpWorkspaceId: 1,
  ...over,
});

describe("ITPs: not Finalized, due between today − 30 and today + 30", () => {
  it("flags Overdue / Due soon and drops dates outside the window", () => {
    withItps(
      [
        itp(901, -5),
        itp(902, 20),
        itp(903, -31),
        itp(904, 31),
        itp(905, -2, { status: "Finalized", isFinalized: true }),
      ],
      () => {
        const items = buildComplianceItems([1]).filter((i) => i.category === "ITPs");
        const byKey = Object.fromEntries(items.map((i) => [i.key, i.subStatus]));
        expect(byKey["itp:901"]).toBe("Overdue");
        expect(byKey["itp:902"]).toBe("Due soon");
        expect("itp:903" in byKey).toBe(false);
        expect("itp:904" in byKey).toBe(false);
        expect("itp:905" in byKey).toBe(false);
        expect(items.find((i) => i.key === "itp:901")?.sourceLink).toBe("/itp-module/1");
        // The Program record keeps its own (no window) query.
        expect(getUnfinalizedItpsForProgram(1).some((i) => i.id === 903)).toBe(true);
      },
    );
  });
});

describe("Physicals / Dentals: not Finalized, overdue by up to 30 days", () => {
  it("lists the seeded overdue appointments only, under their own categories", () => {
    expect(keys([1, 3], "Physicals")).toEqual(["physical:206"]);
    expect(keys([1, 3], "Dentals")).toEqual(["dental:208"]);
    // Older than 30 days (207) or Finalized (209) never show.
    const all = keys([1, 3]);
    for (const k of ["physical:207", "dental:209", "conn:207", "conn:209"])
      expect(all.includes(k)).toBe(false);
    // Not repeated under Connections.
    expect(all.includes("conn:206")).toBe(false);
    expect(all.includes("conn:208")).toBe(false);
  });
});

describe("Incidents, Connections, Documents", () => {
  it("same records as the Program record queries", () => {
    const conn = keys([3], "Connections");
    expect(conn).toEqual(["conn:201"]);
    expect(keys([3], "Documents")).toEqual(["doc:D-107"]);
    const ir = buildComplianceItems([1]).filter((i) => i.category === "Incidents");
    for (const i of ir) {
      expect(i.status === "Finalized").toBe(false);
      expect(i.sourceLink).toBe(`/youth-ir-details/${i.key.slice(3)}`);
    }
  });
});

describe("Transition Summaries", () => {
  it("Draft / Not Started / In Progress = Pending submission; Ready for Review / Reviewed = Awaiting review", () => {
    const records = getTransitionSummarySnapshot().records;
    const items = buildComplianceItems([1, 3, 4, 5, 6, 7, 8]).filter(
      (i) => i.category === "Transition Summaries",
    );
    for (const i of items) {
      const status = records[i.key.slice(3)]?.status;
      expect(i.subStatus).toBe(
        status && isEditableSummaryStatus(status) ? "Pending submission" : "Awaiting review",
      );
      expect(i.sourceLink).toBe(`/constituents/${i.constituentId}?section=transition-summary`);
    }
  });
});

describe("Program filter, Program on each item, de-duplication", () => {
  it("one Program → only its items, each naming it", () => {
    const items = buildComplianceItems([3]);
    expect(items.length > 0).toBe(true);
    for (const i of items) {
      expect(i.programId).toBe(3);
      expect(i.programName).toBe(getProgramById(3)!.name);
    }
  });

  it("a record listed by two Programs appears once, with the first Program", () => {
    const before = getIncidentReports();
    setIncidentReportsData([
      {
        id: 9901,
        constituentIds: [1, 12], // Program 1 and Program 3 youth
        youthInvolved: "",
        incidentStartDateTime: `${iso(-2)}T10:00:00`,
        program: "",
        staffInvolved: "",
        status: "Draft",
        isFinalized: false,
      },
      ...before,
    ]);
    try {
      const items = buildComplianceItems([1, 3]).filter((i) => i.key === "ir:9901");
      expect(items.length).toBe(1);
      expect(items[0].programId).toBe(1);
      const ks = keys([1, 3, 1]);
      expect(new Set(ks).size).toBe(ks.length);
    } finally {
      setIncidentReportsData(before);
    }
  });
});

describe("Program record cards keep their queries", () => {
  it("Unfinalized Connections is the same query (now also the 2 demo appointments)", () => {
    // Mock rows only; recurring occurrences (string ids, US 20507) are
    // covered in recurringConnectionOccurrences.test.ts.
    const ids = (pid: number) =>
      getUnfinalizedConnectionsForProgram(pid)
        .map((c) => c.id)
        .filter((id) => typeof id === "number");
    expect(ids(1).sort()).toEqual([203, 206]);
    expect(ids(3).sort()).toEqual([201, 208]);
    expect(getConnections().length).toBe(9);
  });
});

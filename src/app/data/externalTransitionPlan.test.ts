// @vitest-environment jsdom
// US 20532: External Transition Summary → Plan. The Internal Plan switched
// by summaryType: two connection types, no Service Coordination, and its
// saved connections listed (once) in the youth's Connections.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import {
  EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES,
  TRANSITION_SUMMARY_CONNECTION_TYPES,
} from "../components/admissions/ConnectionFormDialog";
import {
  TransitionPlanSection,
  planColumns,
  planTypeOptions,
} from "../components/admissions/TransitionPlanSection";
import {
  externalPlanConnectionRows,
  externalPlanSummaryOf,
} from "../components/admissions/ConnectionsSection";
import {
  __resetTransitionSummariesForTest,
  createTransitionSummary,
  externalPlanConnections,
  getTransitionSummarySnapshot,
  updateTransitionSummaryContent,
  type PlanConnection,
} from "./transitionSummaryStore";

const YOUTH = "20"; // Daniel White
const OTHER_YOUTH = "12"; // Patricia Lee

const conn = (id: string, type: string, extra: Partial<PlanConnection> = {}): PlanConnection =>
  ({
    id,
    type: type as PlanConnection["type"],
    startDate: "12/20/2026",
    endDate: "12/20/2026",
    startTime: "10:00 AM",
    endTime: "11:00 AM",
    participants: "Daniel White",
    participantList: [],
    ...extra,
  }) as PlanConnection;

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

function summary(id: string, type: "Internal" | "External", youthId: string, plan: PlanConnection[]) {
  const created = createTransitionSummary(
    type === "External"
      ? { id, youthId, type, content: externalContent }
      : { id, youthId, type, content: {} },
  );
  expect(created.ok).toBe(true);
  const saved = updateTransitionSummaryContent(
    type === "External"
      ? { id, youthId, type, content: { planConnections: plan } }
      : { id, youthId, type, content: { planConnections: plan } },
  );
  expect(saved.ok).toBe(true);
}

beforeEach(() => {
  window.localStorage.clear();
  __resetTransitionSummariesForTest();
});

describe("type list", () => {
  it("External offers only Post-Transition Contact and Transition Meeting (no Transition Shadow)", () => {
    expect(EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES).toEqual([
      "Post-Transition Contact",
      "Transition Meeting",
    ]);
    expect(planTypeOptions("External", null)).toEqual(EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES);
    expect(planTypeOptions("External", null)).not.toContain("Transition Shadow");
    // Existing types only.
    for (const t of EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES)
      expect(TRANSITION_SUMMARY_CONNECTION_TYPES).toContain(t);
  });
  it("an older External connection keeps its own saved type for that record only", () => {
    expect(planTypeOptions("External", { type: "Transition Shadow" })).toEqual([
      "Post-Transition Contact",
      "Transition Meeting",
      "Transition Shadow",
    ]);
    expect(planTypeOptions("External", { type: "Transition Meeting" })).toEqual(
      EXTERNAL_TRANSITION_PLAN_CONNECTION_TYPES,
    );
  });
  it("Internal list is unchanged (no override; the form's five types)", () => {
    expect(planTypeOptions("Internal", null)).toBeUndefined();
    expect(planTypeOptions("Internal", { type: "Transition Shadow" })).toBeUndefined();
    expect(TRANSITION_SUMMARY_CONNECTION_TYPES).toEqual([
      "Post-Transition Contact",
      "Transition Meeting",
      "Transition Shadow",
      "Milieu meeting",
      "Therapy Session",
    ]);
  });
});

describe("Service Coordination: omitted for External only", () => {
  it("grid columns", () => {
    expect(planColumns("Internal")).toEqual([
      "Type",
      "Start Date",
      "End Date",
      "Location",
      "Service Coordination",
      "Participants",
    ]);
    expect(planColumns("External")).not.toContain("Service Coordination");
    expect(planColumns("External")).toHaveLength(5);
  });

  const grid = (summaryType?: "Internal" | "External") =>
    renderToStaticMarkup(
      createElement(TransitionPlanSection, {
        connections: [conn("PC-1", "Transition Meeting", { serviceCoordination: true })],
        readOnly: false,
        dialog: null,
        onDialogChange: () => {},
        onChange: () => {},
        summaryId: "TS-1",
        ...(summaryType ? { summaryType } : {}),
      }),
    );
  it("rendered grid: Internal (default) shows the column, External does not", () => {
    expect(grid()).toContain("Service Coordination");
    expect(grid("Internal")).toContain("Service Coordination");
    expect(grid("External")).not.toContain("Service Coordination");
    expect(grid("External")).toContain("Transition Meeting");
  });

  describe("Connection popup", () => {
    let host: HTMLDivElement;
    let root: Root;
    beforeEach(() => {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
      // jsdom has no matchMedia (useIsMobile): a desktop viewport.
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
    const open = (summaryType?: "Internal" | "External") => {
      const c = conn("PC-9", "Transition Meeting");
      act(() =>
        root.render(
          createElement(TransitionPlanSection, {
            connections: [c],
            readOnly: false,
            dialog: { editing: c },
            onDialogChange: () => {},
            onChange: () => {},
            summaryId: "TS-1",
            ...(summaryType ? { summaryType } : {}),
          }),
        ),
      );
      return document.getElementById("connServiceCoordination");
    };
    it("Internal shows the Service Coordination field; External does not", () => {
      expect(open()).not.toBeNull();
      expect(open("External")).toBeNull();
    });

    it("phone (< 768): the grid as cards with Modify / Delete in the ⋯ menu", () => {
      const width = window.innerWidth;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
      try {
        const cards = (summaryType: "Internal" | "External", readOnly = false) => {
          act(() =>
            root.render(
              createElement(TransitionPlanSection, {
                connections: [conn("PC-1", "Transition Meeting", { location: "Office" })],
                readOnly,
                dialog: null,
                onDialogChange: () => {},
                onChange: () => {},
                summaryType,
              }),
            ),
          );
          return host.querySelector('ul[aria-label="Connections"]');
        };
        const ext = cards("External");
        expect(ext).not.toBeNull();
        expect(host.querySelector("table")).toBeNull();
        expect(ext!.textContent).toContain("Transition Meeting");
        for (const f of ["Start Date", "End Date", "Location", "Office", "Participants"])
          expect(ext!.textContent).toContain(f);
        expect(ext!.textContent).not.toContain("Service Coordination");
        expect(ext!.querySelector("button[aria-haspopup]")).not.toBeNull();
        expect(cards("Internal")!.textContent).toContain("Service Coordination");
        expect(cards("External", true)!.querySelector("button[aria-haspopup]")).toBeNull();
      } finally {
        Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
      }
    });
  });
});

describe("External plan connections in the youth's Connections", () => {
  it("lists each saved External plan connection once, read from the summary", () => {
    summary("TS-EXT-1", "External", YOUTH, [
      conn("PC-A", "Transition Meeting"),
      conn("PC-B", "Post-Transition Contact"),
    ]);
    summary("TS-INT-1", "Internal", YOUTH, [conn("PC-I", "Transition Shadow")]);
    summary("TS-EXT-2", "External", OTHER_YOUTH, [conn("PC-O", "Transition Meeting")]);
    const snap = getTransitionSummarySnapshot();

    const rows = externalPlanConnectionRows(snap, YOUTH, new Set());
    expect(rows.map((r) => r.id).sort()).toEqual(["PC-A", "PC-B"]);
    // Internal plan connections and other youths' are not listed.
    expect(rows.map((r) => r.id)).not.toContain("PC-I");
    expect(rows.map((r) => r.id)).not.toContain("PC-O");
    // Same list columns as other connections; marked as summary-managed.
    expect(rows[0]).toMatchObject({
      type: expect.any(String),
      startDate: "12/20/2026",
      startTime: "10:00 AM",
      participants: "Daniel White",
      programs: "",
      attended: false,
      homeVisit: false,
      status: "Scheduled",
    });
    expect(rows.every((r) => externalPlanSummaryOf(r) === "TS-EXT-1")).toBe(true);

    // Already listed (e.g. the same id elsewhere) → not added again.
    expect(externalPlanConnectionRows(snap, YOUTH, new Set(["PC-A"])).map((r) => r.id)).toEqual(["PC-B"]);
    // Overall Connections: every youth's External plan connections.
    expect(externalPlanConnections(snap).map((r) => r.connection.id).sort()).toEqual(["PC-A", "PC-B", "PC-O"]);
  });

  it("after Save the new connection is listed; only saved content (one copy)", () => {
    summary("TS-EXT-3", "External", YOUTH, []);
    expect(externalPlanConnectionRows(getTransitionSummarySnapshot(), YOUTH, new Set())).toEqual([]);
    const saved = updateTransitionSummaryContent({
      id: "TS-EXT-3",
      youthId: YOUTH,
      type: "External",
      content: { planConnections: [conn("PC-NEW", "Transition Meeting")] },
    });
    expect(saved.ok).toBe(true);
    const rows = externalPlanConnectionRows(getTransitionSummarySnapshot(), YOUTH, new Set());
    expect(rows.map((r) => r.id)).toEqual(["PC-NEW"]);
    // Saving the Plan again (edited) still lists it once.
    updateTransitionSummaryContent({
      id: "TS-EXT-3",
      youthId: YOUTH,
      type: "External",
      content: { planConnections: [conn("PC-NEW", "Transition Meeting", { location: "Office" })] },
    });
    const again = externalPlanConnectionRows(getTransitionSummarySnapshot(), YOUTH, new Set());
    expect(again.map((r) => [r.id, r.location])).toEqual([["PC-NEW", "Office"]]);
  });
});

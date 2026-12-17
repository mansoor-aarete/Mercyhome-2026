// @vitest-environment jsdom
// US 20507 UI (BA screens): the Connection popup's Recurrence section
// (collapsible, Repeat On pills, Ends with the calculated value, Schedule
// Preview chips) and Connections → Recurring Series (the Connections
// columns, parent + occurrence rows, ⋯ series menu, pagination, phone cards).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement, type FunctionComponent } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  ConnectionRecurrenceSection,
  type RecurrenceDraft,
} from "../components/admissions/ConnectionFormDialog";
import { ConnectionsSection } from "../components/admissions/ConnectionsSection";
import { DEMO_SERIES, DEMO_SERIES_YOUTH_ID } from "./connectionSeriesDemo";
import { resetConnectionSeriesStore } from "./connectionSeriesStore";
import { resetYouthConnectionStore } from "./youthConnectionStore";

let host: HTMLDivElement;
let root: Root;
const width = window.innerWidth;
const setWidth = (value: number) =>
  Object.defineProperty(window, "innerWidth", { configurable: true, value });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia (useIsMobile reads innerWidth).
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
  setWidth(1280);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  setWidth(width);
  resetYouthConnectionStore();
  resetConnectionSeriesStore();
});

const click = (el: Element | null) => {
  expect(el).not.toBeNull();
  act(() => (el as HTMLElement).click());
};

describe("Recurrence section (BA screen 1)", () => {
  const weekly: RecurrenceDraft = {
    repeat: "yes",
    frequency: "Weekly",
    every: "1",
    weekdays: ["Tuesday"],
    ends: "afterCount",
    count: "4",
    endsOnDate: "",
  };
  let last: RecurrenceDraft | null = null;
  const render = (draft: RecurrenceDraft, seriesMode = false) => {
    act(() =>
      root.render(
        createElement(ConnectionRecurrenceSection, {
          draft,
          onChange: (next: RecurrenceDraft) => {
            last = next;
          },
          errors: {},
          seriesMode,
          startDate: "12/08/2026",
        }),
      ),
    );
  };
  const input = (id: string) => host.querySelector<HTMLInputElement>(`#${id}`)!;

  it("collapsible header, open by default; toggles closed", () => {
    render(weekly);
    const header = host.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    expect(header.textContent).toBe("Recurrence");
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(host.textContent).toContain("Repeat Connection?");
    click(header);
    expect(header.getAttribute("aria-expanded")).toBe("false");
    expect(host.textContent).not.toContain("Repeat Frequency");
  });

  it("labels, unit suffix and the Repeat On pills (Mon … Sun)", () => {
    render(weekly);
    for (const label of [
      "Repeat Connection?",
      "Repeat Frequency",
      "Repeat Every",
      "Repeat On",
      "Ends",
      "After a Number of Occurrences",
      "On a Specific Date",
      "Number of Occurrences",
      "Recurrence End Date",
      "Schedule Preview",
    ])
      expect(host.textContent).toContain(label);
    expect(host.querySelector("#recurrence-every-unit")!.textContent).toBe("week(s)");
    const pills = [...host.querySelectorAll('[data-slot="toggle-group-item"]')];
    expect(pills.map((p) => p.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(pills.filter((p) => p.getAttribute("data-state") === "on").map((p) => p.textContent)).toEqual(["Tue"]);
    expect(pills[0].className).toContain("rounded-full");
    expect(pills[0].className).toContain("max-md:min-h-11");
    // Clicking a pill adds that day.
    click(pills[3]);
    expect(last!.weekdays).toEqual(["Tuesday", "Thursday"]);
  });

  it("After a Number of Occurrences: count editable, end date calculated (read-only)", () => {
    render(weekly);
    expect(input("recurrence-count").value).toBe("4");
    expect(input("recurrence-count").disabled).toBe(false);
    expect(input("recurrence-ends-on-date").value).toBe("12/29/2026");
    expect(input("recurrence-ends-on-date").disabled).toBe(true);
  });

  it("On a Specific Date: end date editable, count calculated (read-only)", () => {
    render({ ...weekly, ends: "onDate", count: "", endsOnDate: "01/05/2027" });
    expect(input("recurrence-ends-on-date").value).toBe("01/05/2027");
    expect(input("recurrence-ends-on-date").disabled).toBe(false);
    expect(input("recurrence-count").value).toBe("5");
    expect(input("recurrence-count").disabled).toBe(true);
  });

  it("switching Ends starts the new field from its calculated value", () => {
    render(weekly);
    click(host.querySelector("#recurrence-ends-on"));
    expect(last).toMatchObject({ ends: "onDate", endsOnDate: "12/29/2026" });
  });

  it("Schedule Preview: the sentence and one chip per date", () => {
    render(weekly);
    const preview = host.querySelector('section[aria-labelledby="recurrence-preview-label"]')!;
    expect(preview.textContent).toContain(
      "This connection will occur 4 times, every week on Tuesday, starting from 12/08/2026 and ending on 12/29/2026.",
    );
    const chips = [...preview.querySelectorAll("li")].map((li) => li.textContent);
    expect(chips).toEqual(["Dec 08, 2026", "Dec 15, 2026", "Dec 22, 2026", "Dec 29, 2026"]);
    // The old line list is gone.
    expect(host.textContent).not.toContain("Scheduled occurrences");
  });

  it("more than 12 dates: the first 12 chips and “+N more”", () => {
    render({ ...weekly, count: "20" });
    const chips = [...host.querySelectorAll('ul[aria-label="Occurrence dates"] li')].map((li) => li.textContent);
    expect(chips).toHaveLength(13);
    expect(chips[12]).toBe("+8 more");
  });

  it("No: only Repeat Connection?; series mode: no Repeat Connection?", () => {
    render({ ...weekly, repeat: "no" });
    expect(host.textContent).not.toContain("Repeat Frequency");
    render(weekly, true);
    expect(host.textContent).not.toContain("Repeat Connection?");
    expect(host.textContent).toContain("Only future Scheduled occurrences are updated.");
  });
});

// Its props argument is optional (`= {}`), which createElement's overloads
// do not accept; the same component, typed with its own props.
const ConnectionsSectionFC = ConnectionsSection as FunctionComponent<
  NonNullable<Parameters<typeof ConnectionsSection>[0]>
>;

describe("Recurring Series tab (BA screen 2)", () => {
  const renderSeries = () =>
    act(() =>
      root.render(
        createElement(ConnectionsSectionFC, {
          youthId: DEMO_SERIES_YOUTH_ID,
          initialTab: "series",
        }),
      ),
    );
  const count = DEMO_SERIES.occurrences.length;

  it("the Connections columns; parent row with badge and summary", () => {
    renderSeries();
    const table = host.querySelector("table")!;
    const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      "Connection Type",
      "Sub Type",
      "Start Date & Time",
      "End Date & Time",
      "Location",
      "Attended",
      "Participants",
      "Status",
      "Actions",
    ]);
    expect(table.textContent).not.toContain("Recurrence Frequency");
    const parent = table.querySelector("tbody tr")!;
    expect(parent.textContent).toContain("Therapy Session");
    expect(parent.textContent).toContain("Recurring Series");
    expect(parent.textContent).toContain(`Weekly • Every Tuesday • ${count} Occurrences (`);
    expect(parent.textContent).toContain("Active");
    // Participants as a count; the actions menu is there (no delete).
    expect(parent.querySelectorAll("td")[6].textContent).toBe("2");
    expect(parent.querySelector('button[aria-label="Actions for Therapy Session series"]')).not.toBeNull();
    expect(parent.textContent).not.toContain("Delete");
    expect(host.textContent).toContain("records");
    expect(host.textContent).toContain("Page 1 of 1");
  });

  it("expand: occurrence rows with View / Edit / Cancel; collapse hides them", () => {
    renderSeries();
    const rows = () => host.querySelectorAll("tbody tr");
    expect(rows()).toHaveLength(1);
    const toggle = host.querySelector(`tbody button[aria-label="Show occurrences (${count})"]`);
    click(toggle);
    expect(rows()).toHaveLength(1 + count);
    const occ = rows()[1];
    expect(occ.textContent).toContain("Therapy Session");
    expect(occ.textContent).toContain("Individual");
    expect(occ.textContent).toMatch(/\d\d\/\d\d\/\d{4} 04:00 PM/);
    expect(occ.querySelector('button[title="View"]')).not.toBeNull();
    expect(occ.querySelector('button[title="Edit"]')).not.toBeNull();
    expect(occ.querySelector('button[title="Cancel"]')).not.toBeNull();
    expect(rows()[0].className).toContain("background-brand-primary-lighter");
    click(host.querySelector(`tbody button[aria-label="Hide occurrences (${count})"]`));
    expect(rows()).toHaveLength(1);
  });

  it("phone (390): series card with badge, summary, fields and occurrence cards", () => {
    setWidth(390);
    renderSeries();
    expect(host.querySelector("table")).toBeNull();
    const list = host.querySelector('ul[aria-label="Recurring Series"]')!;
    expect(list).not.toBeNull();
    const card = list.querySelector("li")!;
    expect(card.textContent).toContain("Recurring Series");
    expect(card.textContent).toContain(`Weekly • Every Tuesday • ${count} Occurrences (`);
    for (const f of ["Location", "Participants", "Status"]) expect(card.textContent).toContain(f);
    expect(card.querySelector('button[aria-label="Actions for Therapy Session series"]')).not.toBeNull();
    click([...card.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Show occurrences")) ?? null);
    expect(card.querySelectorAll('ul[aria-label="Therapy Session occurrences"] > li')).toHaveLength(count);
  });
});

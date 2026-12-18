// Recurring Connections demo (US 20507 section 7) — one shared seed, so the
// youth's Connections list and every screen that reads connections
// (compliance, upcoming connections) start from the same occurrences.
//
// Emily Johnson (Constituent 1, also the "Demo – US 20093" Admissions lead)
// has a weekly Therapy Session every Tuesday, starting 4 weeks ago, 10
// occurrences. Past occurrences are Submitted/Finalized except the latest
// one, left un-finalized (Incomplete); the rest are Scheduled. Like every
// seed it is used only until this youth's connections are first saved.

import {
  buildOccurrences,
  generateRecurrenceDates,
  isFutureScheduled,
  occurrenceSlots,
  type ConnectionRecurrence,
  type ConnectionSeries,
  type OccurrenceLike,
} from "./connectionRecurrence";
import { formatDayNumber } from "./tutorRecurrence";

export const DEMO_SERIES_YOUTH_ID = "1";

/** A demo occurrence: a normal Connection record (Connections list shape). */
export interface DemoOccurrence extends OccurrenceLike {
  type: string;
  status: string;
  attended: boolean;
  participants: string;
  location: string;
  programs: string;
  homeVisit: boolean;
  department: string;
  sessionType: string;
  therapySessionVariant: string;
}

export function buildDemoSeries(now: Date = new Date()): {
  series: ConnectionSeries;
  occurrences: DemoOccurrence[];
} {
  const today =
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) /
    86_400_000;
  const back = today - 28;
  const weekday = new Date(back * 86_400_000).getUTCDay();
  const startDate = formatDayNumber(back - ((weekday - 2 + 7) % 7));
  const seriesId = "CS-20507";
  const recurrence: ConnectionRecurrence = {
    frequency: "Weekly",
    every: 1,
    weekdays: ["Tuesday"],
    ends: "afterCount",
    count: 10,
  };
  const generated = generateRecurrenceDates(startDate, recurrence);
  const dates = generated.ok ? generated.dates : [];
  const participants = "Emily Johnson, Dr. Sarah Thompson";
  const location = "Conference Room - IS";
  const built: DemoOccurrence[] = buildOccurrences(
    {
      type: "Therapy Session",
      status: "Scheduled",
      attended: false,
      participants,
      location,
      programs: "Residential",
      homeVisit: false,
      department: "Clinical Services",
      sessionType: "Program",
      therapySessionVariant: "Individual",
    },
    occurrenceSlots(dates, "04:00 PM", "05:00 PM", 0),
    seriesId,
    (i) => `20507-${i + 1}`,
  );
  const pastCount = built.filter((o) => !isFutureScheduled(o, now)).length;
  const occurrences = built.map((o, i): DemoOccurrence =>
    i >= pastCount
      ? o
      : i === pastCount - 1
        ? { ...o, status: "Incomplete", attended: true }
        : { ...o, status: "Submitted/Finalized", attended: true },
  );
  return {
    occurrences,
    series: {
      seriesId,
      youthId: DEMO_SERIES_YOUTH_ID,
      type: "Therapy Session",
      sessionType: "Program",
      therapySessionVariant: "Individual",
      recurrence,
      startDate,
      startTime: "04:00 PM",
      endTime: "05:00 PM",
      durationDays: 0,
      location,
      participants,
      status: "Active",
      createdAt: new Date(back * 86_400_000).toISOString(),
    },
  };
}

/** The demo, built once per page load (relative to that day). */
export const DEMO_SERIES = buildDemoSeries();

// US 20507: Recurring Connections — schedule generation (Daily / Weekly /
// Monthly / Yearly), ends rules, the 104-occurrence / 2-year guard, Edit
// Series (only future Scheduled occurrences change), Cancel Series, and the
// All Connections / readers split (occurrences are connections, the series
// record never is).
import { afterEach, describe, expect, it } from "vitest";
import {
  MAX_SERIES_OCCURRENCES,
  RECURRENCE_LIMIT_MESSAGE,
  buildOccurrences,
  calculatedEnds,
  cancelSeriesOccurrences,
  describeConnectionRecurrence,
  describeRepeatInterval,
  describeSchedulePreview,
  formatChipDate,
  formatOccurrenceLine,
  generateRecurrenceDates,
  isFutureScheduled,
  nonRecurring,
  occurrenceSlots,
  occurrencesOf,
  regenerateSeries,
  seriesPeriod,
  seriesStatus,
  seriesSubtitle,
  withSeriesParticipants,
  type ConnectionRecurrence,
  type ConnectionSeries,
  type OccurrenceLike,
} from "./connectionRecurrence";
import {
  resetConnectionSeriesStore,
  updateConnectionSeries,
} from "./connectionSeriesStore";
import {
  resetYouthConnectionStore,
  updateYouthConnections,
} from "./youthConnectionStore";
import { generateSessionDates } from "./tutorRecurrence";

const dates = (startDate: string, r: Partial<ConnectionRecurrence>) => {
  const res = generateRecurrenceDates(startDate, r);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  return res.dates;
};

describe("generateRecurrenceDates", () => {
  it("Daily: every N days, ends after N occurrences", () => {
    expect(
      dates("12/30/2026", { frequency: "Daily", every: 2, ends: "afterCount", count: 4 }),
    ).toEqual(["12/30/2026", "01/01/2027", "01/03/2027", "01/05/2027"]);
  });

  it("Weekly: several days, every 2 weeks (weeks counted from the start week)", () => {
    // 12/01/2026 is a Tuesday.
    expect(
      dates("12/01/2026", {
        frequency: "Weekly",
        every: 2,
        weekdays: ["Tuesday", "Thursday"],
        ends: "afterCount",
        count: 5,
      }),
    ).toEqual(["12/01/2026", "12/03/2026", "12/15/2026", "12/17/2026", "12/29/2026"]);
  });

  it("Weekly: a selected day before the Start Date's weekday starts the next cycle", () => {
    expect(
      dates("12/02/2026", {
        frequency: "Weekly",
        every: 1,
        weekdays: ["Monday", "Wednesday"],
        ends: "onDate",
        endsOnDate: "12/14/2026",
      }),
    ).toEqual(["12/02/2026", "12/07/2026", "12/09/2026", "12/14/2026"]);
  });

  it("Monthly: the same day each month; the 31st falls on the month's last day", () => {
    expect(
      dates("01/31/2027", { frequency: "Monthly", every: 1, ends: "afterCount", count: 5 }),
    ).toEqual(["01/31/2027", "02/28/2027", "03/31/2027", "04/30/2027", "05/31/2027"]);
  });

  it("Monthly: every 2 months, leap-year February", () => {
    expect(
      dates("12/31/2027", { frequency: "Monthly", every: 2, ends: "afterCount", count: 3 }),
    ).toEqual(["12/31/2027", "02/29/2028", "04/30/2028"]);
  });

  it("Yearly: Feb 29 falls on Feb 28 in other years", () => {
    expect(
      dates("02/29/2028", {
        frequency: "Yearly",
        every: 1,
        ends: "onDate",
        endsOnDate: "02/28/2030",
      }),
    ).toEqual(["02/29/2028", "02/28/2029", "02/28/2030"]);
  });

  it("ends on a date: no occurrence starts after it (inclusive)", () => {
    expect(
      dates("12/01/2026", { frequency: "Daily", every: 1, ends: "onDate", endsOnDate: "12/04/2026" }),
    ).toEqual(["12/01/2026", "12/02/2026", "12/03/2026", "12/04/2026"]);
  });

  it("guard: at most 104 occurrences", () => {
    const ok = dates("12/01/2026", {
      frequency: "Daily",
      every: 1,
      ends: "afterCount",
      count: MAX_SERIES_OCCURRENCES,
    });
    expect(ok).toHaveLength(104);
    const over = generateRecurrenceDates("12/01/2026", {
      frequency: "Daily",
      every: 1,
      ends: "afterCount",
      count: 105,
    });
    expect(over).toEqual({ ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } });
    // An end date that would give more than 104 occurrences is refused too.
    const byDate = generateRecurrenceDates("12/01/2026", {
      frequency: "Daily",
      every: 1,
      ends: "onDate",
      endsOnDate: "06/01/2027",
    });
    expect(byDate).toEqual({ ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } });
  });

  it("guard: at most 2 years", () => {
    expect(
      dates("12/01/2026", { frequency: "Monthly", every: 1, ends: "onDate", endsOnDate: "12/01/2028" }),
    ).toHaveLength(25);
    expect(
      generateRecurrenceDates("12/01/2026", {
        frequency: "Monthly",
        every: 1,
        ends: "onDate",
        endsOnDate: "12/02/2028",
      }),
    ).toEqual({ ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } });
    // After N: the Nth occurrence must still fall within 2 years.
    expect(
      generateRecurrenceDates("12/01/2026", { frequency: "Yearly", every: 1, ends: "afterCount", count: 4 }),
    ).toEqual({ ok: false, errors: { limit: RECURRENCE_LIMIT_MESSAGE } });
  });

  it("validations", () => {
    const errors = (start: string, r: Partial<ConnectionRecurrence>) => {
      const res = generateRecurrenceDates(start, r);
      return res.ok ? {} : res.errors;
    };
    expect(errors("12/01/2026", {})).toEqual({
      frequency: "Repeat Frequency is required.",
      every: "Repeat Every must be 1 or more.",
      ends: "Ends is required.",
    });
    expect(errors("12/01/2026", { frequency: "Weekly", every: 0, weekdays: [], ends: "afterCount", count: 1 })).toEqual({
      every: "Repeat Every must be 1 or more.",
      weekdays: "Select at least one day.",
      count: "Enter 2 or more occurrences.",
    });
    expect(errors("12/01/2026", { frequency: "Daily", every: 1, ends: "onDate", endsOnDate: "" }).endsOnDate).toBe(
      "End date is required.",
    );
    expect(errors("12/01/2026", { frequency: "Daily", every: 1, ends: "onDate", endsOnDate: "12/01/2026" }).endsOnDate).toBe(
      "End date must be after Start Date.",
    );
    // Valid end date but only one occurrence fits.
    expect(errors("12/01/2026", { frequency: "Monthly", every: 1, ends: "onDate", endsOnDate: "12/20/2026" }).endsOnDate).toBe(
      "A recurring connection needs at least 2 occurrences.",
    );
  });
});

describe("occurrence slots, preview and descriptions", () => {
  it("each occurrence keeps the first one's times and length", () => {
    const slots = occurrenceSlots(["12/01/2026", "12/08/2026"], "11:00 PM", "01:00 AM", 1);
    expect(slots[1]).toEqual({
      startDate: "12/08/2026",
      endDate: "12/09/2026",
      startTime: "11:00 PM",
      endTime: "01:00 AM",
    });
    expect(formatOccurrenceLine(slots[1])).toBe("12/08/2026 11:00 PM – 12/09/2026 01:00 AM (Tuesday)");
    expect(
      formatOccurrenceLine({ startDate: "12/01/2026", endDate: "12/01/2026", startTime: "04:00 PM", endTime: "05:00 PM" }),
    ).toBe("12/01/2026 04:00 PM – 05:00 PM (Tuesday)");
  });

  it("describes the recurrence for the Recurring Series row (BA screen)", () => {
    const weekly = (every: number, weekdays: string[]): ConnectionRecurrence => ({
      frequency: "Weekly",
      every,
      weekdays,
      ends: "afterCount",
      count: 4,
    });
    expect(describeConnectionRecurrence(weekly(1, ["Tuesday"]), "12/08/2026")).toBe("Weekly • Every Tuesday");
    expect(describeConnectionRecurrence(weekly(1, ["Thursday", "Tuesday"]))).toBe("Weekly • Every Tue, Thu");
    expect(describeConnectionRecurrence(weekly(2, ["Thursday", "Tuesday"]))).toBe("Weekly • Every 2 weeks on Tue, Thu");
    // Sunday comes last, as in the Repeat On pills (Mon … Sun).
    expect(describeConnectionRecurrence(weekly(3, ["Sunday", "Monday"]))).toBe("Weekly • Every 3 weeks on Mon, Sun");
    expect(
      describeConnectionRecurrence({ frequency: "Daily", every: 2, weekdays: [], ends: "afterCount", count: 4 }),
    ).toBe("Daily • Every 2 days");
    expect(
      describeConnectionRecurrence({ frequency: "Daily", every: 1, weekdays: [], ends: "afterCount", count: 4 }),
    ).toBe("Daily • Every day");
    expect(
      describeConnectionRecurrence(
        { frequency: "Monthly", every: 1, weekdays: [], ends: "afterCount", count: 4 },
        "12/10/2026",
      ),
    ).toBe("Monthly • Every month on the 10th");
    expect(
      describeConnectionRecurrence(
        { frequency: "Monthly", every: 2, weekdays: [], ends: "afterCount", count: 4 },
        "01/31/2027",
      ),
    ).toBe("Monthly • Every 2 months on the 31st");
    expect(
      describeConnectionRecurrence(
        { frequency: "Yearly", every: 1, weekdays: [], ends: "afterCount", count: 3 },
        "12/08/2026",
      ),
    ).toBe("Yearly • Every year on December 8");
  });

  it("series subtitle: summary • N Occurrences (first – last)", () => {
    const series = {
      recurrence: { frequency: "Weekly", every: 1, weekdays: ["Tuesday"], ends: "afterCount", count: 4 } as ConnectionRecurrence,
      startDate: "12/08/2026",
    };
    const occ = occurrenceSlots(dates("12/08/2026", series.recurrence), "10:00 AM", "11:00 AM", 0).map((s, i) => ({
      ...s,
      id: `o${i}`,
    }));
    expect(seriesSubtitle(series, occ)).toBe("Weekly • Every Tuesday • 4 Occurrences (Dec 08 – Dec 29, 2026)");
    // Across a year end, both dates carry their year.
    const twoWeekly = {
      recurrence: { frequency: "Weekly", every: 2, weekdays: ["Tuesday", "Thursday"], ends: "afterCount", count: 4 } as ConnectionRecurrence,
      startDate: "12/22/2026",
    };
    const occ2 = occurrenceSlots(dates("12/22/2026", twoWeekly.recurrence), "10:00 AM", "11:00 AM", 0).map((s, i) => ({
      ...s,
      id: `p${i}`,
    }));
    expect(seriesSubtitle(twoWeekly, occ2)).toBe(
      "Weekly • Every 2 weeks on Tue, Thu • 4 Occurrences (Dec 22, 2026 – Jan 07, 2027)",
    );
    // Without the series record: the count part only.
    expect(seriesSubtitle(undefined, occ.slice(0, 2))).toBe("2 Occurrences (Dec 08 – Dec 15, 2026)");
  });

  it("Schedule Preview sentence and date chips", () => {
    const tue: ConnectionRecurrence = { frequency: "Weekly", every: 1, weekdays: ["Tuesday"], ends: "afterCount", count: 4 };
    expect(describeSchedulePreview(tue, dates("12/08/2026", tue))).toBe(
      "This connection will occur 4 times, every week on Tuesday, starting from 12/08/2026 and ending on 12/29/2026.",
    );
    const twoWeeks: ConnectionRecurrence = { frequency: "Weekly", every: 2, weekdays: ["Thursday", "Tuesday"], ends: "afterCount", count: 4 };
    expect(describeSchedulePreview(twoWeeks, dates("12/08/2026", twoWeeks))).toBe(
      "This connection will occur 4 times, every 2 weeks on Tuesday and Thursday, starting from 12/08/2026 and ending on 12/24/2026.",
    );
    const monthly: ConnectionRecurrence = { frequency: "Monthly", every: 1, weekdays: [], ends: "onDate", endsOnDate: "03/10/2027" };
    expect(describeSchedulePreview(monthly, dates("12/10/2026", monthly))).toBe(
      "This connection will occur 4 times, every month on the 10th, starting from 12/10/2026 and ending on 03/10/2027.",
    );
    const yearly: ConnectionRecurrence = { frequency: "Yearly", every: 1, weekdays: [], ends: "afterCount", count: 2 };
    expect(describeSchedulePreview(yearly, dates("12/08/2026", yearly))).toBe(
      "This connection will occur 2 times, every year on December 8, starting from 12/08/2026 and ending on 12/08/2027.",
    );
    const daily: ConnectionRecurrence = { frequency: "Daily", every: 2, weekdays: [], ends: "afterCount", count: 3 };
    expect(describeSchedulePreview(daily, dates("12/08/2026", daily))).toBe(
      "This connection will occur 3 times, every 2 days, starting from 12/08/2026 and ending on 12/12/2026.",
    );
    expect(describeRepeatInterval({ ...daily, every: 1 }, "12/08/2026")).toBe("every day");
    expect(describeSchedulePreview(tue, [])).toBe("");
    expect(formatChipDate("12/08/2026")).toBe("Dec 08, 2026");
    expect(formatChipDate("01/31/2027")).toBe("Jan 31, 2027");
    expect(formatChipDate("13/45/2026")).toBe("");
  });

  it("Ends: Number of Occurrences ↔ Recurrence End Date (the other one calculated)", () => {
    const base = { frequency: "Weekly" as const, every: 1, weekdays: ["Tuesday"] };
    // After a Number of Occurrences → the last date is calculated.
    expect(calculatedEnds("12/08/2026", { ...base, ends: "afterCount", count: 4 })).toEqual({
      count: 4,
      endDate: "12/29/2026",
    });
    // On a Specific Date → the count is calculated (an end date that is not
    // an occurrence day still ends the series on the last one before it).
    expect(calculatedEnds("12/08/2026", { ...base, ends: "onDate", endsOnDate: "01/01/2027" })).toEqual({
      count: 4,
      endDate: "12/29/2026",
    });
    expect(
      calculatedEnds("12/10/2026", { frequency: "Monthly", every: 1, weekdays: [], ends: "onDate", endsOnDate: "06/10/2027" }),
    ).toEqual({ count: 7, endDate: "06/10/2027" });
    // Not a valid schedule yet → nothing calculated.
    expect(calculatedEnds("12/08/2026", { ...base, ends: "afterCount", count: 1 })).toBeNull();
    expect(calculatedEnds("12/08/2026", { ...base, ends: "onDate", endsOnDate: "" })).toBeNull();
  });
});

// ─── Series management ────────────────────────────────────────────────

type Occ = OccurrenceLike & { type: string; location?: string };

const NOW = new Date(2026, 11, 14, 12, 0); // 12/14/2026 12:00 PM

function weeklySeries(): Occ[] {
  const slots = occurrenceSlots(
    dates("11/24/2026", { frequency: "Weekly", every: 1, weekdays: ["Tuesday"], ends: "afterCount", count: 6 }),
    "04:00 PM",
    "05:00 PM",
    0,
  );
  // 11/24, 12/01, 12/08 are past; 12/15, 12/22, 12/29 upcoming.
  return buildOccurrences({ type: "Therapy Session", status: "Scheduled" }, slots, "CS-1", (i) => `1-${i + 1}`).map(
    (o, i) => (i === 0 ? { ...o, status: "Submitted/Finalized" } : i === 1 ? { ...o, status: "Incomplete" } : o),
  ) as Occ[];
}

describe("Edit Series (regenerateSeries)", () => {
  const rebuild = (startDate: string, r: Partial<ConnectionRecurrence>, extra: Partial<Occ> = {}) => {
    const occ = weeklySeries();
    const slots = occurrenceSlots(dates(startDate, r), "05:00 PM", "06:00 PM", 0);
    return {
      occ,
      ...regenerateSeries(
        occ,
        slots,
        (s, first) =>
          buildOccurrences({ type: "Therapy Session", status: "Scheduled", ...extra }, s, "CS-1", (i) => `1-${first + i}`, first) as Occ[],
        NOW,
      ),
    };
  };

  it("regenerates only future Scheduled occurrences; past and finalized stay unchanged", () => {
    const { occ, kept, removed, added } = rebuild(
      "11/24/2026",
      { frequency: "Weekly", every: 1, weekdays: ["Thursday"], ends: "afterCount", count: 6 },
      { location: "Room B" },
    );
    // Kept: the 3 past occurrences, untouched (same objects).
    expect(kept).toEqual(occ.slice(0, 3));
    kept.forEach((k, i) => expect(k).toBe(occ[i]));
    expect(removed.map((o) => o.id)).toEqual(["1-4", "1-5", "1-6"]);
    // New schedule: Thursdays; only those after now are added, with new ids.
    expect(added.map((o) => o.startDate)).toEqual(["12/17/2026", "12/24/2026", "12/31/2026"]);
    expect(added.map((o) => o.id)).toEqual(["1-7", "1-8", "1-9"]);
    expect(added.every((o) => o.startTime === "05:00 PM" && o.location === "Room B")).toBe(true);
  });

  it("a past day that still holds a kept occurrence is not added again", () => {
    const occ = weeklySeries();
    const futureCopy = { ...occ[0], startDate: "12/22/2026", status: "Submitted/Finalized" };
    const list = [...occ.slice(0, 4), futureCopy];
    const slots = occurrenceSlots(["12/15/2026", "12/22/2026"], "04:00 PM", "05:00 PM", 0);
    const { added } = regenerateSeries(
      list,
      slots,
      (s, first) => buildOccurrences({ type: "x" }, s, "CS-1", (i) => `n-${first + i}`, first) as Occ[],
      NOW,
    );
    expect(added.map((o) => o.startDate)).toEqual(["12/15/2026"]);
  });

  it("shortening the end removes the later occurrences", () => {
    const { removed, added } = rebuild("11/24/2026", {
      frequency: "Weekly",
      every: 1,
      weekdays: ["Tuesday"],
      ends: "onDate",
      endsOnDate: "12/16/2026",
    });
    expect(removed).toHaveLength(3);
    expect(added.map((o) => o.startDate)).toEqual(["12/15/2026"]);
  });
});

describe("Location and Participants on the series and every occurrence", () => {
  // The popup's Participants table (Therapy Session saves no names of its own).
  const rows = [
    { participant: "Sohan Jadhavrao", role: "Organizer" },
    { participant: "Emily Johnson", role: "Youth" },
  ];
  const slots = occurrenceSlots(
    dates("12/18/2026", { frequency: "Weekly", every: 1, weekdays: ["Friday"], ends: "afterCount", count: 3 }),
    "11:27 AM",
    "12:11 PM",
    0,
  );

  it("table-only participants: every occurrence gets the names and the Location", () => {
    const base = withSeriesParticipants(
      { type: "Therapy Session", status: "Scheduled", location: "DePalmaGarden", participants: "" },
      rows,
    );
    expect(base.participants).toBe("Sohan Jadhavrao, Emily Johnson");
    const occ = buildOccurrences(base, slots, "CS-9", (i) => `9-${i + 1}`);
    expect(occ).toHaveLength(3);
    for (const o of occ) {
      expect(o.location).toBe("DePalmaGarden");
      expect(o.participants).toBe("Sohan Jadhavrao, Emily Johnson");
    }
  });

  it("a type that saves its own participants keeps them", () => {
    const base = { type: "Tutor Session", location: "Other", participants: "A. Tutor, B. Tutee" };
    expect(withSeriesParticipants(base, rows)).toBe(base);
  });

  it("Edit Series: regenerated occurrences keep Location and Participants", () => {
    const base = withSeriesParticipants({ type: "Therapy Session", status: "Scheduled", location: "Speh Lawn", participants: "" }, rows);
    const { added } = regenerateSeries(
      weeklySeries(),
      occurrenceSlots(dates("12/18/2026", { frequency: "Weekly", every: 1, weekdays: ["Friday"], ends: "afterCount", count: 2 }), "09:00 AM", "10:00 AM", 0),
      (s, first) => buildOccurrences(base, s, "CS-1", (i) => `1-${first + i}`, first) as Occ[],
      NOW,
    );
    expect(added.length).toBeGreaterThan(0);
    for (const o of added) {
      expect(o.location).toBe("Speh Lawn");
      expect((o as Occ & { participants?: string }).participants).toBe("Sohan Jadhavrao, Emily Johnson");
    }
  });
});

describe("Cancel Series", () => {
  it("cancels future Scheduled occurrences only; the rest (and the count) stay", () => {
    const occ = weeklySeries();
    const out = cancelSeriesOccurrences(occ, NOW);
    expect(out).toHaveLength(occ.length); // nothing is deleted
    expect(out.map((o) => o.status)).toEqual([
      "Submitted/Finalized",
      "Incomplete",
      "Scheduled", // 12/08 is past: stays Scheduled
      "Cancelled",
      "Cancelled",
      "Cancelled",
    ]);
    out.slice(0, 3).forEach((o, i) => expect(o).toBe(occ[i]));
  });

  it("series status: Active while something is upcoming, then Ended; Cancelled when cancelled", () => {
    const occ = weeklySeries();
    expect(seriesStatus({ status: "Active" }, occ, NOW)).toBe("Active");
    expect(seriesStatus({ status: "Active" }, cancelSeriesOccurrences(occ, NOW), NOW)).toBe("Ended");
    expect(seriesStatus({ status: "Cancelled" }, occ, NOW)).toBe("Cancelled");
    expect(seriesStatus({ status: "Active" }, occ, new Date(2027, 0, 5))).toBe("Ended");
  });

  it("isFutureScheduled: upcoming and still Scheduled", () => {
    const [a, , , d] = weeklySeries();
    expect(isFutureScheduled(a, NOW)).toBe(false);
    expect(isFutureScheduled(d, NOW)).toBe(true);
    expect(isFutureScheduled({ ...d, status: "Cancelled" }, NOW)).toBe(false);
  });
});

describe("All Connections vs readers of connections", () => {
  afterEach(() => {
    resetYouthConnectionStore();
    resetConnectionSeriesStore();
  });

  const plain: Occ = { id: "157001", type: "Advocate Meeting", startDate: "12/20/2026", startTime: "10:00 AM", endDate: "12/20/2026", endTime: "11:00 AM", status: "Scheduled" };

  it("All Connections lists only connections that belong to no series", () => {
    const list = [plain, ...weeklySeries()];
    expect(nonRecurring(list)).toEqual([plain]);
    expect(occurrencesOf(list, "CS-1").map((o) => o.id)).toEqual(["1-1", "1-2", "1-3", "1-4", "1-5", "1-6"]);
    expect(seriesPeriod(occurrencesOf(list, "CS-1"))).toBe("Nov 24 – Dec 29, 2026");
  });

  it("the youth's connections hold every occurrence and never the series record", () => {
    const occ = weeklySeries();
    const series: ConnectionSeries = {
      seriesId: "CS-1",
      youthId: "77",
      type: "Therapy Session",
      recurrence: { frequency: "Weekly", every: 1, weekdays: ["Tuesday"], ends: "afterCount", count: 6 },
      startDate: "11/24/2026",
      startTime: "04:00 PM",
      endTime: "05:00 PM",
      durationDays: 0,
      status: "Active",
      createdAt: "2026-11-01T00:00:00.000Z",
    };
    updateYouthConnections<OccurrenceLike>("77", (prev) => [...occ, ...prev], [plain]);
    updateConnectionSeries("77", (prev) => [series, ...prev], []);
    let stored: OccurrenceLike[] = [];
    updateYouthConnections<OccurrenceLike>("77", (prev) => ((stored = prev), prev), []);
    expect(stored).toHaveLength(7);
    expect(stored.some((c) => c.id === "CS-1" || "recurrence" in c)).toBe(false);
    // An "upcoming" reader (by each record's own date and status) sees the
    // future occurrences as ordinary connections.
    const upcoming = stored.filter((c) => isFutureScheduled(c, NOW));
    expect(upcoming.map((c) => c.id)).toEqual(["1-4", "1-5", "1-6", "157001"]);
    // A compliance-style reader (un-finalized past records) sees the
    // Incomplete occurrence by its own date and status.
    const unfinalizedPast = stored.filter(
      (c) => !isFutureScheduled(c, NOW) && c.status !== "Submitted/Finalized" && c.status !== "Cancelled",
    );
    expect(unfinalizedPast.map((c) => c.id)).toEqual(["1-2", "1-3"]);
  });
});

describe("Tutor recurrence (shared weekly engine) is unchanged", () => {
  it("weekly sessions every 2 weeks", () => {
    const res = generateSessionDates({
      startDate: "12/01/2026",
      endDate: "12/31/2026",
      startTime: "4:00 PM",
      endTime: "5:00 PM",
      days: ["Tuesday", "Saturday"],
      recursEvery: 2,
    });
    expect(res).toEqual({
      ok: true,
      openEnded: false,
      dates: ["12/01/2026", "12/05/2026", "12/15/2026", "12/19/2026", "12/29/2026"],
    });
  });
});

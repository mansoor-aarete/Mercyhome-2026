// Community Care Self Sufficiency Matrix (SSM) mock records, moved as-is
// from LeadDetailView.tsx (Community care 001) so the Assessments tab and
// Compliance & Auditing (SSM due) read the same data.

// MOCK Self Sufficiency Matrix v2 records for the Community Care page's
// Assessments screen (prototype data, not real records).
export function communityCareSsmMock(memberOptions?: string[]) {
  const ssm = (
    id: number,
    date: string,
    rater: string,
    examiner: string,
    statuses: Record<string, string>,
    comment: string,
  ) => {
    const label: Record<string, string> = {
      housing: "Housing",
      employmentFinances: "Employment/Finances",
      food: "Food",
      transportation: "Transportation",
      adultEducation: "Adult Education",
    };
    return {
      id,
      date,
      test: "Self Sufficiency Matrix v2",
      summary: Object.entries(statuses)
        .map(([k, v]) => `${label[k]}: ${v}`)
        .join(", "),
      raterType: "",
      raterTypeOther: "",
      rater,
      ssmData: {
        examiner,
        examinerOther: "",
        ...Object.fromEntries(
          Object.entries(statuses).flatMap(([k, v]) => [
            [`${k}Status`, v],
            [`${k}Comment`, k === "housing" ? comment : ""],
          ]),
        ),
      },
    };
  };
  const pick = (...i: number[]) =>
    memberOptions ? i.map((n) => memberOptions[n]).filter(Boolean) : undefined;
  const withMembers = (rec: ReturnType<typeof ssm>, members?: string[]) =>
    members ? { ...rec, members } : rec;
  return [
    withMembers(ssm(1, "2026-10-28", "Demo Community Care Member", "Jeremy Karpen",
      { housing: "Building Capacity", employmentFinances: "Safe", food: "Empowered", transportation: "Safe" },
      "Signed a 12-month lease; rent is current."), pick(0, 1)),
    withMembers(ssm(2, "2026-09-15", "Demo Community Care Member", "Joe Wronka",
      { housing: "Safe", employmentFinances: "Vulnerable", food: "Safe", adultEducation: "Building Capacity" },
      "Moved into transitional housing."), pick(2)),
    withMembers(ssm(3, "2026-07-02", "Demo Community Care Member", "Jeremy Karpen",
      { housing: "Vulnerable", employmentFinances: "In Crisis", food: "Vulnerable", transportation: "Vulnerable" },
      "Staying with a relative while searching for an apartment."), pick(3, 4, 5)),
    withMembers(ssm(4, "2026-04-20", "Demo Community Care Member", "Emily Neal",
      { housing: "In Crisis", employmentFinances: "In Crisis", food: "Vulnerable" },
      "Recently left placement; no stable address yet."), pick(6)),
  ];
}

// ── SSM due (Compliance & Auditing, Community care 001) ──────────────────

/** An SSM is due every 6 months after the member's latest SSM. */
export const SSM_INTERVAL_MONTHS = 6;
/** "Due soon" window, in days from today. */
export const SSM_DUE_SOON_DAYS = 30;

export type SsmDueStatus = "Due soon" | "Overdue" | "Never completed";

export interface SsmDueRow {
  /** The member as My Members shows it, "Name (Relationship)". */
  memberLabel: string;
  memberName: string;
  /** MM/DD/YYYY, or "" when no SSM was ever completed. */
  lastSsm: string;
  /** MM/DD/YYYY, or "" when no SSM was ever completed. */
  dueDate: string;
  status: SsmDueStatus;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const toMdy = (d: Date) =>
  `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
/** Same day `months` later; clamps to the month's last day (Aug 31 → Feb 28). */
function addMonths(d: Date, months: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
  ).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return target;
}

/**
 * Members whose next SSM (latest SSM + 6 months) is due within the next 30
 * days or already past (Overdue), plus members with no SSM (Never
 * completed). Reads the same records as the Assessments tab. Overdue first,
 * then Due soon (earliest due first), then Never completed.
 */
export function ssmDueRows(
  members: { label: string; name: string }[],
  today: Date = new Date(),
): SsmDueRow[] {
  const records = communityCareSsmMock(members.map((m) => m.label));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const soonEnd = new Date(start);
  soonEnd.setDate(soonEnd.getDate() + SSM_DUE_SOON_DAYS);
  const rows: (SsmDueRow & { due?: Date })[] = [];
  for (const m of members) {
    const dates = records
      .filter((r) => ((r as { members?: string[] }).members ?? []).includes(m.label))
      .map((r) => r.date)
      .sort();
    const latest = dates[dates.length - 1];
    if (!latest) {
      rows.push({
        memberLabel: m.label,
        memberName: m.name,
        lastSsm: "",
        dueDate: "",
        status: "Never completed",
      });
      continue;
    }
    const due = addMonths(fromIso(latest), SSM_INTERVAL_MONTHS);
    if (due > soonEnd) continue;
    rows.push({
      memberLabel: m.label,
      memberName: m.name,
      lastSsm: toMdy(fromIso(latest)),
      dueDate: toMdy(due),
      status: due < start ? "Overdue" : "Due soon",
      due,
    });
  }
  const rank: Record<SsmDueStatus, number> = {
    Overdue: 0,
    "Due soon": 1,
    "Never completed": 2,
  };
  return rows
    .sort(
      (a, b) =>
        rank[a.status] - rank[b.status] ||
        (a.due && b.due ? a.due.getTime() - b.due.getTime() : 0) ||
        a.memberName.localeCompare(b.memberName),
    )
    .map(({ due: _due, ...r }) => r);
}

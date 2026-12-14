// Community Care Financial Support — Loan schedule, grace period, Payment
// Amount, repayments linked to loans and payment reminder emails (US 20506).
//
// Pure calculations only (no React, no stores): the Record Financial Support
// popup (components/pages/CommunityCareFinancialSupport.tsx) calls these.
// All dates are "MM/DD/YYYY" local calendar dates.
//
// PROTOTYPE: reminders are only scheduled and stored on the loan — no email
// is sent. buildLoanReminderEmail is the message a real sender would use.

/** Payment Schedule options, in display order. */
export const PAYMENT_SCHEDULES = ["Biweekly", "Monthly", "Lump sum"] as const
export type PaymentSchedule = (typeof PAYMENT_SCHEDULES)[number]

/** The grace period is always exactly this many calendar months. */
export const GRACE_PERIOD_MONTHS = 3
/** One reminder this many days before each due date. */
export const REMINDER_DAYS_BEFORE = 3
/** Biweekly = every 14 days. */
export const BIWEEKLY_DAYS = 14

/** Always copied on payment reminder emails (with the loan's creator).
 *  Change it here; no logic depends on the name. */
export const FINANCIAL_SUPPORT_PAYMENTS_CC = "Traci Long"

export const LOAN_PAYMENT_LINK = "http://www.mercyhome.org/rent"

// ── Dates ────────────────────────────────────────────────────────────────

const MDY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/
const pad2 = (n: number) => String(n).padStart(2, "0")

export function isMdy(s: string | undefined | null): s is string {
  const m = MDY_RE.exec(s ?? "")
  if (!m) return false
  const d = new Date(+m[3], +m[1] - 1, +m[2])
  return d.getFullYear() === +m[3] && d.getMonth() === +m[1] - 1 && d.getDate() === +m[2]
}

function toDate(mdy: string): Date {
  const m = MDY_RE.exec(mdy)!
  return new Date(+m[3], +m[1] - 1, +m[2])
}

function toMdy(d: Date): string {
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}`
}

/** Calendar-day number, for comparing two MM/DD/YYYY dates. */
const dayKey = (mdy: string) => {
  const d = toDate(mdy)
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

export function compareMdy(a: string, b: string): number {
  return dayKey(a) - dayKey(b)
}

export function addDaysMdy(mdy: string, days: number): string {
  const d = toDate(mdy)
  return toMdy(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days))
}

/** `months` calendar months later; a day that the target month doesn't have
 *  becomes its last day (01/31 + 1 month → 02/28, or 02/29 in a leap year). */
export function addMonthsMdy(mdy: string, months: number): string {
  const d = toDate(mdy)
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(d.getDate(), lastDay))
  return toMdy(target)
}

// ── Schedule ─────────────────────────────────────────────────────────────

/** Saved schedule values from before US 20506 → the current options:
 *  "Bi-weekly" → Biweekly, "One-time" → Lump sum, anything else → Monthly. */
export function normalizePaymentSchedule(value: string | undefined | null): PaymentSchedule {
  const v = (value ?? "").trim().toLowerCase().replace(/[\s-]/g, "")
  if (v === "biweekly") return "Biweekly"
  if (v === "onetime" || v === "lumpsum") return "Lump sum"
  return "Monthly"
}

/** Expected Repayment Date with the grace period applied. */
export function withGracePeriod(expectedRepaymentDate: string): string {
  return addMonthsMdy(expectedRepaymentDate, GRACE_PERIOD_MONTHS)
}

/**
 * Due dates. Biweekly / Monthly: the first is one interval after the loan
 * date, then every interval while ≤ the Expected Repayment Date (monthly
 * dates are counted from the loan date, so 01/31 gives 02/28, 03/31, 04/30…).
 * Lump sum: the Expected Repayment Date only. When no interval fits before
 * the Expected Repayment Date, that date is the single due date.
 */
export function loanDueDates(
  loanDate: string,
  expectedRepaymentDate: string,
  schedule: PaymentSchedule,
): string[] {
  if (!isMdy(loanDate) || !isMdy(expectedRepaymentDate)) return []
  if (schedule === "Lump sum") return [expectedRepaymentDate]
  const dates: string[] = []
  for (let k = 1; k <= 1000; k++) {
    const due =
      schedule === "Biweekly"
        ? addDaysMdy(loanDate, BIWEEKLY_DAYS * k)
        : addMonthsMdy(loanDate, k)
    if (compareMdy(due, expectedRepaymentDate) > 0) break
    dates.push(due)
  }
  return dates.length ? dates : [expectedRepaymentDate]
}

export const round2 = (n: number) => Math.round(n * 100) / 100

/** Loan Amount ÷ number of due dates (at least 1); Lump sum = the full Loan
 *  Amount; rounded to 2 decimals. Null when the inputs aren't complete. */
export function loanPaymentAmount(
  loanAmount: number,
  loanDate: string,
  expectedRepaymentDate: string,
  schedule: PaymentSchedule | "" | undefined,
): number | null {
  if (!schedule || !(loanAmount > 0)) return null
  if (!isMdy(loanDate) || !isMdy(expectedRepaymentDate)) return null
  if (schedule === "Lump sum") return round2(loanAmount)
  const count = Math.max(1, loanDueDates(loanDate, expectedRepaymentDate, schedule).length)
  return round2(loanAmount / count)
}

/** One reminder REMINDER_DAYS_BEFORE days before each due date. */
export function loanReminderDates(dueDates: string[]): string[] {
  return dueDates.map((d) => addDaysMdy(d, -REMINDER_DAYS_BEFORE))
}

// ── Repayments linked to loans ───────────────────────────────────────────

export type LoanLike = { id: number; amount: number; paymentAmount?: number }
export type RepaymentLike = { id: number; amount: number; loanId?: number }

/** What is still owed: Loan Amount minus the saved repayments linked to it
 *  (never below 0). `excludeRepaymentId` leaves out the repayment being
 *  edited, so its own amount doesn't count against itself. */
export function loanOutstanding(
  loan: LoanLike,
  repayments: RepaymentLike[],
  excludeRepaymentId?: number,
): number {
  const paid = repayments
    .filter((r) => r.loanId === loan.id && r.id !== excludeRepaymentId)
    .reduce((s, r) => s + r.amount, 0)
  return Math.max(0, round2(loan.amount - paid))
}

/** Remaining Amount on a repayment: the loan's Payment Amount, but never
 *  more than what is still owed. A short payment doesn't change the
 *  schedule, so the next one is the Payment Amount again. */
export function loanRemainingAmount(
  loan: LoanLike,
  repayments: RepaymentLike[],
  excludeRepaymentId?: number,
): number {
  const owed = loanOutstanding(loan, repayments, excludeRepaymentId)
  const payment = loan.paymentAmount && loan.paymentAmount > 0 ? loan.paymentAmount : owed
  return round2(Math.min(payment, owed))
}

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" })

/** Loan dropdown option: "11/02/2026 – $600.00 (Monthly)". */
export function loanOptionLabel(loan: { date: string; amount: number; paymentSchedule?: string }): string {
  return `${loan.date} – ${usd(loan.amount)} (${normalizePaymentSchedule(loan.paymentSchedule)})`
}

// ── Reminder email ───────────────────────────────────────────────────────

/** "Maya Patel (Care Manager)" / "Dr. Samuel Brooks" → "Maya" / "Samuel". */
export function memberFirstName(name: string): string {
  const clean = name.replace(/\s*\([^)]*\)\s*$/, "").replace(/^Dr\.?\s+/i, "").trim()
  return clean.split(/\s+/)[0] ?? ""
}

export function ordinal(n: number): string {
  const teen = n % 100
  if (teen >= 11 && teen <= 13) return `${n}th`
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`
}

/** {Schedule Text}: Monthly → "by the 2nd of each month" (the loan date's
 *  day), Biweekly → "every 14 days", Lump sum → "in full by 06/14/2027". */
export function loanScheduleText(
  schedule: PaymentSchedule,
  loanDate: string,
  expectedRepaymentDate: string,
): string {
  if (schedule === "Biweekly") return `every ${BIWEEKLY_DAYS} days`
  if (schedule === "Lump sum") return `in full by ${expectedRepaymentDate}`
  return `by the ${ordinal(toDate(loanDate).getDate())} of each month`
}

/** CC: the loan's creator and FINANCIAL_SUPPORT_PAYMENTS_CC, each once. */
export function loanReminderCc(
  creator: string | undefined,
  paymentsCc: string = FINANCIAL_SUPPORT_PAYMENTS_CC,
): string[] {
  const out: string[] = []
  for (const name of [creator, paymentsCc]) {
    const n = (name ?? "").trim()
    if (n && !out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n)
  }
  return out
}

export type LoanReminderEmail = {
  sendOn: string
  dueDate: string
  to: string
  cc: string[]
  subject: string
  body: string
}

export type LoanReminderInput = {
  memberName: string
  memberEmail: string
  creator?: string
  loanDate: string
  loanAmount: number
  expectedRepaymentDate: string
  paymentAmount: number
  schedule: PaymentSchedule
}

/** The reminder for one due date, worded exactly as US 20506 specifies. */
export function buildLoanReminderEmail(input: LoanReminderInput, dueDate: string): LoanReminderEmail {
  const scheduleText = loanScheduleText(input.schedule, input.loanDate, input.expectedRepaymentDate)
  return {
    sendOn: addDaysMdy(dueDate, -REMINDER_DAYS_BEFORE),
    dueDate,
    to: input.memberEmail,
    cc: loanReminderCc(input.creator),
    subject: `Your upcoming loan payment is due on ${dueDate}`,
    body: [
      `Hi ${memberFirstName(input.memberName)},`,
      `Your repayment schedule is ${usd(input.paymentAmount)} paid ${scheduleText}, from today, ${input.loanDate}, through ${input.expectedRepaymentDate}, for a total of ${usd(input.loanAmount)}.`,
      "If you have a rough month and can't pay in full or at all, please be communicative, and partial payments are a sign of good faith in your commitment to repay the loan.",
      `Use this link to make your payment - ${LOAN_PAYMENT_LINK}`,
    ].join("\n\n"),
  }
}

/** Every reminder for a loan: one per due date, none when not ticked. */
export function loanReminderEmails(input: LoanReminderInput, emailReminders: boolean): LoanReminderEmail[] {
  if (!emailReminders) return []
  return loanDueDates(input.loanDate, input.expectedRepaymentDate, input.schedule).map((due) =>
    buildLoanReminderEmail(input, due),
  )
}

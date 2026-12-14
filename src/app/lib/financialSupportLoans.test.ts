// US 20506: Financial Support loans — due dates, grace period, Payment
// Amount, Remaining Amount on repayments, reminder dates and the reminder
// email.
import { describe, expect, it } from "vitest"
import {
  FINANCIAL_SUPPORT_PAYMENTS_CC,
  PAYMENT_SCHEDULES,
  addMonthsMdy,
  buildLoanReminderEmail,
  loanDueDates,
  loanOptionLabel,
  loanOutstanding,
  loanPaymentAmount,
  loanReminderCc,
  loanReminderDates,
  loanReminderEmails,
  loanRemainingAmount,
  loanScheduleText,
  memberFirstName,
  normalizePaymentSchedule,
  ordinal,
  withGracePeriod,
  type LoanReminderInput,
} from "./financialSupportLoans"

describe("Payment Schedule options", () => {
  it("are exactly Biweekly, Monthly, Lump sum", () => {
    expect([...PAYMENT_SCHEDULES]).toEqual(["Biweekly", "Monthly", "Lump sum"])
  })

  it("maps old saved values so nothing shows an old option", () => {
    expect(normalizePaymentSchedule("Bi-weekly")).toBe("Biweekly")
    expect(normalizePaymentSchedule("Biweekly")).toBe("Biweekly")
    expect(normalizePaymentSchedule("One-time")).toBe("Lump sum")
    expect(normalizePaymentSchedule("Lump sum")).toBe("Lump sum")
    expect(normalizePaymentSchedule("Monthly")).toBe("Monthly")
    expect(normalizePaymentSchedule("Weekly")).toBe("Monthly")
    expect(normalizePaymentSchedule("Quarterly")).toBe("Monthly")
    expect(normalizePaymentSchedule(undefined)).toBe("Monthly")
  })
})

describe("due dates", () => {
  it("Biweekly: every 14 days from the loan date while ≤ Expected Repayment Date", () => {
    expect(loanDueDates("12/14/2026", "02/08/2027", "Biweekly")).toEqual([
      "12/28/2026",
      "01/11/2027",
      "01/25/2027",
      "02/08/2027",
    ])
    // The next one (02/22) is after the Expected Repayment Date.
    expect(loanDueDates("12/14/2026", "02/21/2027", "Biweekly")).toHaveLength(4)
  })

  it("Monthly: one month after the loan date, then monthly", () => {
    expect(loanDueDates("12/14/2026", "06/14/2027", "Monthly")).toEqual([
      "01/14/2027",
      "02/14/2027",
      "03/14/2027",
      "04/14/2027",
      "05/14/2027",
      "06/14/2027",
    ])
  })

  it("Monthly from a month-end date keeps the month end (01/31)", () => {
    expect(loanDueDates("01/31/2027", "05/31/2027", "Monthly")).toEqual([
      "02/28/2027",
      "03/31/2027",
      "04/30/2027",
      "05/31/2027",
    ])
    expect(loanDueDates("01/31/2028", "03/31/2028", "Monthly")).toEqual(["02/29/2028", "03/31/2028"])
  })

  it("Lump sum: one due date = the Expected Repayment Date", () => {
    expect(loanDueDates("12/14/2026", "03/01/2027", "Lump sum")).toEqual(["03/01/2027"])
  })

  it("no interval before the Expected Repayment Date → that date is the one due date", () => {
    expect(loanDueDates("12/14/2026", "12/20/2026", "Monthly")).toEqual(["12/20/2026"])
  })

  it("incomplete dates give no due dates", () => {
    expect(loanDueDates("", "06/14/2027", "Monthly")).toEqual([])
    expect(loanDueDates("12/14/2026", "13/40/2027", "Monthly")).toEqual([])
  })
})

describe("grace period", () => {
  it("is always exactly 3 calendar months", () => {
    expect(withGracePeriod("06/14/2027")).toBe("09/14/2027")
    expect(withGracePeriod("11/30/2026")).toBe("02/28/2027")
    expect(addMonthsMdy("10/15/2026", 3)).toBe("01/15/2027")
  })

  it("due dates and Payment Amount recalculate from the new date", () => {
    expect(loanPaymentAmount(600, "12/14/2026", "06/14/2027", "Monthly")).toBe(100)
    const graced = withGracePeriod("06/14/2027")
    expect(loanDueDates("12/14/2026", graced, "Monthly")).toHaveLength(9)
    expect(loanPaymentAmount(600, "12/14/2026", graced, "Monthly")).toBe(66.67)
  })
})

describe("Payment Amount", () => {
  it("= Loan Amount ÷ number of due dates, rounded to 2 decimals", () => {
    expect(loanPaymentAmount(100, "12/14/2026", "03/14/2027", "Monthly")).toBe(33.33)
    expect(loanPaymentAmount(200, "12/14/2026", "03/14/2027", "Monthly")).toBe(66.67)
    expect(loanPaymentAmount(150, "12/14/2026", "02/08/2027", "Biweekly")).toBe(37.5)
  })

  it("Lump sum = the full Loan Amount", () => {
    expect(loanPaymentAmount(600.456, "12/14/2026", "06/14/2027", "Lump sum")).toBe(600.46)
  })

  it("divides by at least 1", () => {
    expect(loanPaymentAmount(80, "12/14/2026", "12/20/2026", "Biweekly")).toBe(80)
  })

  it("is not calculated until Amount, Schedule and both dates are complete", () => {
    expect(loanPaymentAmount(0, "12/14/2026", "06/14/2027", "Monthly")).toBeNull()
    expect(loanPaymentAmount(600, "12/14/2026", "06/14/2027", "")).toBeNull()
    expect(loanPaymentAmount(600, "12/14/2026", "", "Monthly")).toBeNull()
  })
})

describe("reminder dates", () => {
  it("one reminder 3 days before each due date", () => {
    const due = loanDueDates("12/14/2026", "03/14/2027", "Monthly")
    expect(loanReminderDates(due)).toEqual(["01/11/2027", "02/11/2027", "03/11/2027"])
    expect(loanReminderDates(["03/02/2027"])).toEqual(["02/27/2027"])
  })
})

describe("Remaining Amount on a repayment", () => {
  const loan = { id: 7, amount: 600, paymentAmount: 100 }

  it("is the Payment Amount, and a short payment doesn't change the next one", () => {
    expect(loanRemainingAmount(loan, [])).toBe(100)
    const afterShort = [{ id: 1, amount: 50, loanId: 7 }]
    expect(loanOutstanding(loan, afterShort)).toBe(550)
    expect(loanRemainingAmount(loan, afterShort)).toBe(100)
  })

  it("is never more than what is still owed", () => {
    const paid = [
      { id: 1, amount: 300, loanId: 7 },
      { id: 2, amount: 230, loanId: 7 },
    ]
    expect(loanOutstanding(loan, paid)).toBe(70)
    expect(loanRemainingAmount(loan, paid)).toBe(70)
    expect(loanRemainingAmount(loan, [...paid, { id: 3, amount: 70, loanId: 7 }])).toBe(0)
  })

  it("counts only repayments linked to that loan, and leaves out the one being edited", () => {
    const rs = [
      { id: 1, amount: 50, loanId: 7 },
      { id: 2, amount: 400, loanId: 8 },
      { id: 3, amount: 10 },
    ]
    expect(loanOutstanding(loan, rs)).toBe(550)
    expect(loanOutstanding(loan, rs, 1)).toBe(600)
  })

  it("option text: Loan Date – Loan Amount (Payment Schedule)", () => {
    expect(loanOptionLabel({ date: "11/02/2026", amount: 600, paymentSchedule: "Monthly" })).toBe(
      "11/02/2026 – $600.00 (Monthly)",
    )
    expect(loanOptionLabel({ date: "11/02/2026", amount: 1200, paymentSchedule: "One-time" })).toBe(
      "11/02/2026 – $1,200.00 (Lump sum)",
    )
  })
})

describe("reminder email", () => {
  const base: LoanReminderInput = {
    memberName: "Maya Patel (Housing Coordinator)",
    memberEmail: "maya.patel@example.com",
    creator: "Sohan Jadhavrao",
    loanDate: "11/02/2026",
    loanAmount: 600,
    expectedRepaymentDate: "05/02/2027",
    paymentAmount: 100,
    schedule: "Monthly",
  }

  const body = (paid: string, total = "$600.00") =>
    [
      "Hi Maya,",
      `Your repayment schedule is ${paid}, from today, 11/02/2026, through 05/02/2027, for a total of ${total}.`,
      "If you have a rough month and can't pay in full or at all, please be communicative, and partial payments are a sign of good faith in your commitment to repay the loan.",
      "Use this link to make your payment - http://www.mercyhome.org/rent",
    ].join("\n\n")

  it("Monthly", () => {
    const e = buildLoanReminderEmail(base, "12/02/2026")
    expect(e.subject).toBe("Your upcoming loan payment is due on 12/02/2026")
    expect(e.body).toBe(body("$100.00 paid by the 2nd of each month"))
    expect(e.to).toBe("maya.patel@example.com")
    expect(e.cc).toEqual(["Sohan Jadhavrao", FINANCIAL_SUPPORT_PAYMENTS_CC])
    expect(e.sendOn).toBe("11/29/2026")
    expect(e.dueDate).toBe("12/02/2026")
  })

  it("Biweekly", () => {
    const e = buildLoanReminderEmail({ ...base, schedule: "Biweekly", paymentAmount: 46.15 }, "11/16/2026")
    expect(e.subject).toBe("Your upcoming loan payment is due on 11/16/2026")
    expect(e.body).toBe(body("$46.15 paid every 14 days"))
  })

  it("Lump sum", () => {
    const e = buildLoanReminderEmail({ ...base, schedule: "Lump sum", paymentAmount: 600 }, "05/02/2027")
    expect(e.subject).toBe("Your upcoming loan payment is due on 05/02/2027")
    expect(e.body).toBe(body("$600.00 paid in full by 05/02/2027"))
  })

  it("schedule text uses the loan date's day of the month", () => {
    expect(loanScheduleText("Monthly", "11/01/2026", "05/01/2027")).toBe("by the 1st of each month")
    expect(loanScheduleText("Monthly", "11/23/2026", "05/23/2027")).toBe("by the 23rd of each month")
    expect(loanScheduleText("Monthly", "11/11/2026", "05/11/2027")).toBe("by the 11th of each month")
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "31st",
    ])
  })

  it("first name drops the role and a Dr. prefix", () => {
    expect(memberFirstName("Dr. Samuel Brooks (Therapist)")).toBe("Samuel")
    expect(memberFirstName("Emily Johnson")).toBe("Emily")
  })

  it("CC lists the creator and Traci Long once each", () => {
    expect(FINANCIAL_SUPPORT_PAYMENTS_CC).toBe("Traci Long")
    expect(loanReminderCc("Sohan Jadhavrao")).toEqual(["Sohan Jadhavrao", "Traci Long"])
    expect(loanReminderCc("Traci Long")).toEqual(["Traci Long"])
    expect(loanReminderCc(" traci long ")).toEqual(["traci long"])
    expect(loanReminderCc(undefined)).toEqual(["Traci Long"])
  })

  it("one email per due date when ticked, none when not", () => {
    const emails = loanReminderEmails(base, true)
    expect(emails.map((e) => e.dueDate)).toEqual(loanDueDates("11/02/2026", "05/02/2027", "Monthly"))
    expect(emails).toHaveLength(6)
    expect(emails[0].sendOn).toBe("11/29/2026")
    expect(loanReminderEmails(base, false)).toEqual([])
  })
})

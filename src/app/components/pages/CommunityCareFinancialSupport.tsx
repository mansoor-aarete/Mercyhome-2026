// Record Financial Support (Community Care member page). Built from Mercy Home
// design-system components. PROTOTYPE: records live in page memory and the
// starting rows are mock data, not real payments.

import { useMemo, useState } from "react";
import { OverflowList } from "../ui/overflow-list";
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, Info, Pencil, Plus, Wallet } from "@/app/lib/lucide-icons";
import { toast } from "sonner@2.0.3";
import { Card, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Badge } from "../ui/badge";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { DateInput } from "../ui/date-input";
import { FieldError, FieldLabel } from "../ui/field";
import { EmptyState } from "../ui/empty-state";
import { PaginationInfo, PaginationPageLabel } from "../ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { MultiSelect } from "../ui/multi-select";
import { useCommunityCareTableFilters } from "./useCommunityCareConnectionFilters";
import { useIsMobile } from "../ui/use-mobile";
import { MobileCardList, MobileRecordCard, MobileSortControl } from "./CommunityCareMobileList";
import {
  PAYMENT_SCHEDULES,
  compareMdy,
  isMdy,
  loanDueDates,
  loanOptionLabel,
  loanOutstanding,
  loanPaymentAmount,
  loanReminderDates,
  loanReminderEmails,
  loanRemainingAmount,
  normalizePaymentSchedule,
  round2,
  withGracePeriod,
  type LoanReminderEmail,
} from "@/app/lib/financialSupportLoans";
import { getDemoUserName } from "@/app/lib/demoIdentity";
import { CONSTITUENTS } from "../../data/mockConstituents";
import { MEMBER_ROWS } from "../../data/communityCareMemberRows";

const TRANSACTION_TYPES = ["Gift", "Loan", "Repayment"] as const;
type TransactionType = (typeof TRANSACTION_TYPES)[number];

const RESOURCE_CATEGORIES = [
  "Food",
  "Transportation",
  "Therapy Grant",
  "Cell Phone",
  "Housing Grant",
  "Vocational Support",
  "Clothing/Personal Needs",
  "Other",
] as const;
type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

// Validation messages (US 20506).
const REQUIRED_MSG = "Please complete the required fields.";
const AMOUNT_MSG = "Amount must be greater than 0.";

type SupportRecord = {
  id: number;
  date: string; // MM/DD/YYYY
  member?: string; // "A (Role), B (Role)"
  amount: number;
  transactionType: TransactionType;
  resourceCategory?: ResourceCategory;
  notes?: string;
  expectedRepaymentDate?: string;
  paymentAmount?: number;
  paymentSchedule?: string;
  emailPaymentReminders?: boolean;
  repaymentPlanNotes?: string;
  // Loan (US 20506): the 3 months grace period, the date the user entered
  // before it, the due dates, and the reminders scheduled 3 days before each
  // (PROTOTYPE: stored only, no email is sent).
  gracePeriod?: boolean;
  originalRepaymentDate?: string;
  dueDates?: string[];
  reminderDates?: string[];
  reminderEmails?: LoanReminderEmail[];
  createdBy?: string;
  // Repayment (US 20506): the loan it pays toward.
  loanId?: number;
};

/** "Maya Patel (Housing Coordinator)" → her email: the Constituent record,
 *  else the My Members row. "" when there is none. */
const memberEmailOf = (label: string) => {
  const name = label.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return (
    CONSTITUENTS.find((c) => c.name === name && c.email)?.email ||
    MEMBER_ROWS.find((r) => r.name === name)?.email ||
    ""
  );
};

/** Loans: current Payment Schedule names (old saved values mapped) and their
 *  due / reminder dates. */
const withLoanSchedule = (r: SupportRecord): SupportRecord => {
  if (r.transactionType !== "Loan") return r;
  const paymentSchedule = normalizePaymentSchedule(r.paymentSchedule);
  const dueDates = r.expectedRepaymentDate
    ? loanDueDates(r.date, r.expectedRepaymentDate, paymentSchedule)
    : [];
  return {
    ...r,
    paymentSchedule,
    dueDates,
    reminderDates: r.emailPaymentReminders ? loanReminderDates(dueDates) : [],
  };
};

const PAGE_SIZE = 10;

const usd = (n: number) => {
  const abs = Math.abs(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
  return n < 0 ? `-${abs}` : abs;
};

const toTime = (mdy: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(mdy);
  return m ? new Date(+m[3], +m[1] - 1, +m[2]).getTime() : 0;
};

const giftOf = (r: SupportRecord) => (r.transactionType === "Gift" ? r.amount : 0);
const loanDeltaOf = (r: SupportRecord) =>
  r.transactionType === "Loan"
    ? r.amount
    : r.transactionType === "Repayment"
      ? -r.amount
      : 0;

const categoryLabelOf = (r: SupportRecord) => {
  if (!r.resourceCategory) return "";
  if (r.resourceCategory === "Other" && r.notes?.trim()) {
    return `Other – ${r.notes.trim()}`;
  }
  return r.resourceCategory;
};

// MOCK starting rows (prototype only), dated relative to today.
function mockRecords(): SupportRecord[] {
  const at = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
  };
  return [
    {
      id: 1,
      date: at(3),
      amount: 10,
      transactionType: "Repayment",
      notes: "Monthly repayment installment.",
      loanId: 2,
    },
    {
      id: 2,
      date: at(24),
      amount: 150,
      transactionType: "Loan",
      resourceCategory: "Clothing/Personal Needs",
      expectedRepaymentDate: at(-30),
      paymentAmount: 50,
      paymentSchedule: "Monthly",
      emailPaymentReminders: true,
      repaymentPlanNotes: "3 monthly payments.",
    },
    {
      id: 3,
      date: at(52),
      amount: 50,
      transactionType: "Gift",
      resourceCategory: "Other",
      notes: "medication",
    },
    {
      id: 4,
      date: at(140),
      amount: 120,
      transactionType: "Gift",
      resourceCategory: "Therapy Grant",
    },
  ];
}

type Range = "all" | "30" | "90" | "year";
type PaymentVsLoanFilter = "all" | "payment" | "loan";
type SortBy = "date" | "member" | "category" | "paymentVsLoan" | "gift" | "loanBalance";
type SortDir = "asc" | "desc";

export function CommunityCareFinancialSupport({
  memberName,
  memberRole = "Community Care Member",
  memberOptions,
}: {
  memberName: string;
  memberRole?: string;
  /** Community Care My Members: MEMBER column + Members multi-select. */
  memberOptions?: string[];
}) {
  const [records, setRecords] = useState<SupportRecord[]>(() => {
    const rows = mockRecords().map((r, i) =>
      withLoanSchedule(memberOptions ? { ...r, member: memberOptions[i % memberOptions.length] } : r),
    );
    // A repayment belongs to the same member as the loan it pays toward.
    return rows.map((r) =>
      r.loanId != null ? { ...r, member: rows.find((l) => l.id === r.loanId)?.member ?? r.member } : r,
    );
  });

  const [draftMembers, setDraftMembers] = useState<string[]>([]);
  const [range, setRange] = useState<Range>("all");
  const [paymentVsLoan, setPaymentVsLoan] = useState<PaymentVsLoanFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortBy>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  // Phones (< md): Support history re-stacks as Card rows (same rows, order
  // and page); desktop/tablet keep the table.
  const isMobile = useIsMobile();

  const [dialog, setDialog] = useState<{ mode: "add" | "edit" | "view"; id?: number } | null>(null);
  const [draftDate, setDraftDate] = useState("");
  const [draftAmount, setDraftAmount] = useState("");
  const [draftTransactionType, setDraftTransactionType] = useState<TransactionType | "">("");
  const [draftResourceCategory, setDraftResourceCategory] = useState<ResourceCategory | "">("");
  const [draftNotes, setDraftNotes] = useState("");

  const [draftRepaymentDate, setDraftRepaymentDate] = useState("");
  const [draftPaymentAmount, setDraftPaymentAmount] = useState("");
  const [draftPaymentSchedule, setDraftPaymentSchedule] = useState("");
  const [draftEmailReminders, setDraftEmailReminders] = useState(false);
  const [draftRepaymentNotes, setDraftRepaymentNotes] = useState("");
  const [draftGrace, setDraftGrace] = useState(false);
  // The Expected Repayment Date the user entered before ticking the grace
  // period; unticking restores it.
  const [draftOriginalRepaymentDate, setDraftOriginalRepaymentDate] = useState("");
  const [draftLoanId, setDraftLoanId] = useState<number | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const baseFiltered = useMemo(() => {
    const now = new Date();
    const from =
      range === "all"
        ? 0
        : range === "year"
          ? new Date(now.getFullYear(), 0, 1).getTime()
          : now.getTime() - Number(range) * 24 * 3600e3;

    return records.filter((r) => {
      if (range !== "all" && toTime(r.date) < from) return false;
      if (paymentVsLoan === "loan" && r.transactionType !== "Loan") return false;
      if (paymentVsLoan === "payment" && r.transactionType === "Loan") return false;
      if (
        categoryFilter.length > 0 &&
        (!r.resourceCategory || !categoryFilter.includes(r.resourceCategory))
      ) {
        return false;
      }
      return true;
    });
  }, [records, range, paymentVsLoan, categoryFilter]);

  const fsFilters = useCommunityCareTableFilters(baseFiltered, "cc-financial", [
    ...(memberOptions
      ? [{ kind: "members" as const, key: "member", label: "Members", get: (r: SupportRecord) => r.member ?? "" }]
      : []),
    { kind: "dateRange", key: "date", fromLabel: "Start Date", toLabel: "End Date", get: (r) => r.date },
  ]);

  const filtered = memberOptions ? fsFilters.visible : baseFiltered;

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "date":
          return (toTime(a.date) - toTime(b.date)) * dir;
        case "member":
          return (a.member ?? memberName).localeCompare(b.member ?? memberName) * dir;
        case "category":
          return categoryLabelOf(a).localeCompare(categoryLabelOf(b)) * dir;
        case "paymentVsLoan": {
          const rank = (r: SupportRecord) => (r.transactionType === "Loan" ? 1 : 0);
          return (rank(a) - rank(b)) * dir;
        }
        case "gift":
          return (giftOf(a) - giftOf(b)) * dir;
        case "loanBalance":
          return (loanDeltaOf(a) - loanDeltaOf(b)) * dir;
        default:
          return 0;
      }
    });
  }, [filtered, sortBy, sortDir, memberName]);

  const cycleSort = (field: SortBy) => {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "member" || field === "category" ? "asc" : "desc");
    }
    setPage(1);
  };

  const renderSortIndicator = (field: SortBy) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="inline h-3 w-3 ml-1 opacity-50" aria-hidden="true" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="inline h-3 w-3 ml-1" aria-hidden="true" />
    ) : (
      <ArrowDown className="inline h-3 w-3 ml-1" aria-hidden="true" />
    );
  };

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredGiftTotal = sorted.reduce((s, r) => s + giftOf(r), 0);
  const filteredLoanBalance = sorted.reduce((s, r) => s + loanDeltaOf(r), 0);

  const allGiftTotal = records.reduce((s, r) => s + giftOf(r), 0);
  const allLoanBalance = records.reduce((s, r) => s + loanDeltaOf(r), 0);
  const latest = useMemo(
    () => [...records].sort((a, b) => toTime(b.date) - toTime(a.date))[0],
    [records],
  );

  const todayStr = () => {
    const t = new Date();
    return `${String(t.getMonth() + 1).padStart(2, "0")}/${String(t.getDate()).padStart(2, "0")}/${t.getFullYear()}`;
  };

  const open = (mode: "add" | "edit" | "view", rec?: SupportRecord) => {
    setDraftDate(rec?.date ?? todayStr());
    setDraftAmount(rec && rec.amount > 0 ? rec.amount.toFixed(2) : "");
    setDraftTransactionType(rec?.transactionType ?? "");
    setDraftResourceCategory(rec?.resourceCategory ?? "");
    setDraftNotes(rec?.notes ?? "");
    setDraftMembers(rec?.member ? rec.member.split(", ") : []);

    setDraftRepaymentDate(rec?.expectedRepaymentDate ?? todayStr());
    setDraftPaymentAmount(rec?.paymentAmount && rec.paymentAmount > 0 ? rec.paymentAmount.toFixed(2) : "");
    setDraftPaymentSchedule(rec?.paymentSchedule ? normalizePaymentSchedule(rec.paymentSchedule) : "");
    setDraftEmailReminders(rec?.emailPaymentReminders ?? false);
    setDraftRepaymentNotes(rec?.repaymentPlanNotes ?? "");
    setDraftGrace(rec?.gracePeriod ?? false);
    setDraftOriginalRepaymentDate(rec?.originalRepaymentDate ?? rec?.expectedRepaymentDate ?? todayStr());
    setDraftLoanId(rec?.loanId ?? null);

    setErrors({});
    setDialog({ mode, id: rec?.id });
  };

  const readOnly = dialog?.mode === "view";
  const isLoan = draftTransactionType === "Loan";
  const isRepayment = draftTransactionType === "Repayment";

  // Repayment → Loan: the selected member(s)' open loans (still owed > 0).
  // Balances use saved repayments only, leaving out the one being edited.
  const editingId = dialog?.mode !== "add" ? dialog?.id : undefined;
  const savedRepayments = records.filter((r) => r.transactionType === "Repayment");
  const membersOf = (r: SupportRecord) => (r.member ? r.member.split(", ") : []);
  const loanMembersMissing = !!memberOptions && draftMembers.length === 0;
  const loanChoices = loanMembersMissing
    ? []
    : records.filter(
        (r) =>
          r.transactionType === "Loan" &&
          (!memberOptions || membersOf(r).some((m) => draftMembers.includes(m))) &&
          // The loan this repayment is already linked to stays listed (View/Edit).
          (loanOutstanding(r, savedRepayments, editingId) > 0 || r.id === draftLoanId),
      );
  const selectedLoan = loanChoices.find((l) => l.id === draftLoanId);
  const remainingAmount = selectedLoan
    ? loanRemainingAmount(selectedLoan, savedRepayments, editingId)
    : null;

  // Loan → Payment Amount recalculates when Amount, Date, Payment Schedule,
  // Expected Repayment Date or the grace period changes (US 20506 rule 4).
  // A hand-edited Payment Amount stays until one of those changes again.
  const recalcPaymentAmount = (next: {
    amount?: string;
    date?: string;
    repaymentDate?: string;
    schedule?: string;
  }) => {
    const amt = parseFloat(next.amount ?? draftAmount);
    const schedule = next.schedule ?? draftPaymentSchedule;
    const value = loanPaymentAmount(
      isNaN(amt) ? 0 : amt,
      next.date ?? draftDate,
      next.repaymentDate ?? draftRepaymentDate,
      schedule ? normalizePaymentSchedule(schedule) : "",
    );
    if (value != null) {
      setDraftPaymentAmount(value.toFixed(2));
      setErrors(({ paymentAmount: _pa, ...rest }) => rest);
    }
  };

  const setRepaymentDate = (value: string) => {
    setDraftRepaymentDate(value);
    setErrors(({ expectedRepaymentDate: _rd, ...rest }) => rest);
    recalcPaymentAmount({ repaymentDate: value });
  };

  const toggleGrace = (checked: boolean) => {
    setDraftGrace(checked);
    if (checked) {
      setDraftOriginalRepaymentDate(draftRepaymentDate);
      setRepaymentDate(isMdy(draftRepaymentDate) ? withGracePeriod(draftRepaymentDate) : draftRepaymentDate);
    } else {
      setRepaymentDate(draftOriginalRepaymentDate || draftRepaymentDate);
    }
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (memberOptions && draftMembers.length === 0) e.member = "Select at least one member.";
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(draftDate)) e.date = "Enter a valid date (MM/DD/YYYY).";
    const parsedAmt = parseFloat(draftAmount);
    if (!draftAmount.trim() || isNaN(parsedAmt) || parsedAmt <= 0) {
      e.amount = isLoan || isRepayment ? AMOUNT_MSG : "Enter an amount greater than 0.";
    }
    if (!draftTransactionType) e.transactionType = "Select a transaction type.";
    if (!isRepayment && !draftResourceCategory) {
      e.resourceCategory = isLoan ? REQUIRED_MSG : "Select a resource category.";
    }

    // Loan reminders go to each member's email.
    const reminderMembers = memberOptions ? draftMembers : [memberName];

    if (isLoan) {
      if (!isMdy(draftRepaymentDate)) {
        e.expectedRepaymentDate = REQUIRED_MSG;
      } else if (isMdy(draftDate) && compareMdy(draftRepaymentDate, draftDate) <= 0) {
        e.expectedRepaymentDate = "Expected repayment date must be after the loan date.";
      }
      const parsedPay = parseFloat(draftPaymentAmount);
      if (!draftPaymentAmount.trim()) {
        e.paymentAmount = REQUIRED_MSG;
      } else if (isNaN(parsedPay) || parsedPay <= 0) {
        e.paymentAmount = "Enter a payment amount greater than 0.";
      }
      if (!draftPaymentSchedule) e.paymentSchedule = REQUIRED_MSG;
      if (draftEmailReminders && reminderMembers.some((m) => !memberEmailOf(m))) {
        e.emailReminders = "Member has no email address. Add one or untick reminders.";
      }
    }
    if (isRepayment && !selectedLoan) e.loan = "Please select a loan.";

    setErrors(e);
    if (Object.keys(e).length) return;

    const cleanAmt = Math.round(parsedAmt * 100) / 100;
    const txType = draftTransactionType as TransactionType;
    const resCat = (draftResourceCategory || undefined) as ResourceCategory | undefined;
    const existing = editingId != null ? records.find((r) => r.id === editingId) : undefined;

    let reminderCount = 0;
    const loanFields = (() => {
      if (!isLoan) {
        return {
          expectedRepaymentDate: undefined,
          paymentAmount: undefined,
          paymentSchedule: undefined,
          emailPaymentReminders: undefined,
          repaymentPlanNotes: undefined,
          gracePeriod: undefined,
          originalRepaymentDate: undefined,
          dueDates: undefined,
          reminderDates: undefined,
          reminderEmails: undefined,
          createdBy: undefined,
        };
      }
      const schedule = normalizePaymentSchedule(draftPaymentSchedule);
      const paymentAmount = round2(parseFloat(draftPaymentAmount));
      const createdBy = existing?.createdBy ?? getDemoUserName();
      const dueDates = loanDueDates(draftDate, draftRepaymentDate, schedule);
      // Saving a loan records the loan only (no payment). PROTOTYPE: the
      // reminders are stored, not sent.
      const reminderDates = draftEmailReminders ? loanReminderDates(dueDates) : [];
      reminderCount = reminderDates.length;
      return {
        expectedRepaymentDate: draftRepaymentDate,
        paymentAmount,
        paymentSchedule: schedule,
        emailPaymentReminders: draftEmailReminders,
        repaymentPlanNotes: draftRepaymentNotes.trim() || undefined,
        gracePeriod: draftGrace,
        originalRepaymentDate: draftGrace ? draftOriginalRepaymentDate : undefined,
        dueDates,
        reminderDates,
        reminderEmails: reminderMembers.flatMap((m) =>
          loanReminderEmails(
            {
              memberName: m,
              memberEmail: memberEmailOf(m),
              creator: createdBy,
              loanDate: draftDate,
              loanAmount: cleanAmt,
              expectedRepaymentDate: draftRepaymentDate,
              paymentAmount,
              schedule,
            },
            draftEmailReminders,
          ),
        ),
        createdBy,
      };
    })();
    const repaymentFields = { loanId: isRepayment ? selectedLoan?.id : undefined };
    const reminderToast =
      reminderCount > 0
        ? {
            description: `${reminderCount} payment ${reminderCount === 1 ? "reminder" : "reminders"} scheduled (3 days before each due date).`,
          }
        : undefined;

    if (dialog?.mode === "edit" && dialog.id != null) {
      setRecords((rs) =>
        rs.map((r) =>
          r.id === dialog.id
            ? {
                ...r,
                date: draftDate,
                notes: draftNotes.trim() || undefined,
                member: draftMembers.join(", ") || r.member,
                amount: cleanAmt,
                transactionType: txType,
                resourceCategory: resCat,
                ...loanFields,
                ...repaymentFields,
              }
            : r,
        ),
      );
      toast.success("Financial support updated.", reminderToast);
    } else {
      setRecords((rs) => [
        ...rs,
        {
          id: Date.now(),
          date: draftDate,
          notes: draftNotes.trim() || undefined,
          member: draftMembers.join(", ") || undefined,
          amount: cleanAmt,
          transactionType: txType,
          resourceCategory: resCat,
          ...loanFields,
          ...repaymentFields,
        },
      ]);
      toast.success(`Financial support recorded for ${memberName}.`, reminderToast);
    }
    setDialog(null);
  };

  const stat = (label: string, value: string, sub?: string) => (
    <div className="p-4 min-w-0">
      <div className="text-[12px]" style={{ color: "var(--slds-g-color-text-weak)" }}>{label}</div>
      <div className="text-[22px] font-semibold mt-1" style={{ color: "var(--color-brand-primary)" }}>{value}</div>
      {sub && <div className="text-[12px] mt-0.5" style={{ color: "var(--slds-g-color-text-weak)" }}>{sub}</div>}
    </div>
  );

  return (
    <div className="space-y-4">
      <Card variant="section">
        <CardHeader size="sm" separated className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle size="sm">Financial Support</CardTitle>
            <CardDescription className="text-[12px]">Resources and donations provided to this member.</CardDescription>
          </div>
          <Button size="sm" onClick={() => open("add")}>
            <Plus aria-hidden="true" />
            Record Support
          </Button>
        </CardHeader>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border border-b border-border">
          {stat("Running Gift total", usd(allGiftTotal))}
          {stat("Loan / Repayment balance", usd(allLoanBalance))}
          {stat("Support records", String(records.length), latest?.date)}
        </div>

        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-border">
          <div className="flex items-baseline gap-2">
            <h3 className="text-[13px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>Support history</h3>
            <span className="text-[12px]" style={{ color: "var(--slds-g-color-text-weak)" }}>
              {sorted.length} {sorted.length === 1 ? "record" : "records"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-md:w-full">
            <span className="text-[12px]" style={{ color: "var(--slds-g-color-text-weak)" }}>Amounts in USD</span>
            <div className="w-[190px] max-md:w-full">
              <MultiSelect
                value={categoryFilter}
                onValueChange={(v) => {
                  setCategoryFilter(v);
                  setPage(1);
                }}
                options={[...RESOURCE_CATEGORIES]}
                placeholder="All categories"
              />
            </div>
            <Select
              value={paymentVsLoan}
              onValueChange={(v) => {
                setPaymentVsLoan(v as PaymentVsLoanFilter);
                setPage(1);
              }}
            >
              <SelectTrigger surface="base" size="sm" className="w-[155px] max-md:w-full max-md:h-11" aria-label="Filter by payment or loan">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Payments &amp; Loans</SelectItem>
                <SelectItem value="payment">Payments (Gift/Repay)</SelectItem>
                <SelectItem value="loan">Loans only</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={range}
              onValueChange={(v) => {
                setRange(v as Range);
                setPage(1);
              }}
            >
              <SelectTrigger surface="base" size="sm" className="w-[150px] max-md:w-full max-md:h-11" aria-label="Filter by date">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All dates</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
                <SelectItem value="year">This year</SelectItem>
              </SelectContent>
            </Select>
            {memberOptions && fsFilters.filtersButton}
          </div>
        </div>
        {memberOptions && fsFilters.panel}

        {sorted.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Wallet}
              title={
                records.length === 0
                  ? "No financial support recorded yet"
                  : memberOptions && fsFilters.active && baseFiltered.length > 0
                    ? "No support matches your filters"
                    : "No support in this date range"
              }
              description={
                records.length === 0
                  ? "Use Record Support to add the first entry."
                  : memberOptions && fsFilters.active && baseFiltered.length > 0
                    ? "Change or clear the filters."
                    : "Choose another date range."
              }
              className="py-6"
            />
          </div>
        ) : (
          <>
            {isMobile ? (
            <>
            {/* The table's sortable headers, as one control on phones. */}
            <div className="px-4 pt-4">
              <MobileSortControl
                options={[
                  { value: "date", label: "Date provided" },
                  ...(memberOptions ? [{ value: "member", label: "Member" }] : []),
                  { value: "category", label: "Category" },
                  { value: "gift", label: "Gift amount" },
                  { value: "loanBalance", label: "Loan/repayment amount" },
                ]}
                value={sortBy}
                direction={sortDir}
                onSort={(v) => cycleSort(v as SortBy)}
              />
            </div>
            <MobileCardList label="Support history">
              {pageRows.map((r) => {
                const giftAmt = giftOf(r);
                const loanAmt = loanDeltaOf(r);
                return (
                  <MobileRecordCard
                    key={r.id}
                    title={r.date}
                    fields={[
                      ...(memberOptions
                        ? ([["Member", r.member || "—"]] as [string, string][])
                        : []),
                      ["Category", categoryLabelOf(r)],
                      [
                        "Gift Amount",
                        <span
                          className="tabular-nums"
                          style={{ color: giftAmt ? undefined : "var(--slds-g-color-text-weak)" }}
                        >
                          {usd(giftAmt)}
                        </span>,
                      ],
                      [
                        "Loan/Repayment Amount",
                        <span
                          className="tabular-nums"
                          style={{
                            color:
                              loanAmt > 0
                                ? "#dc2626"
                                : loanAmt < 0
                                  ? "#16a34a"
                                  : "var(--slds-g-color-text-weak)",
                          }}
                        >
                          {usd(loanAmt)}
                        </span>,
                      ],
                    ]}
                    menuLabel={`support from ${r.date}`}
                    menu={[
                      {
                        label: "View",
                        icon: <Eye aria-hidden="true" />,
                        onSelect: () => open("view", r),
                      },
                      {
                        label: "Edit",
                        icon: <Pencil aria-hidden="true" />,
                        onSelect: () => open("edit", r),
                      },
                    ]}
                  />
                );
              })}
            </MobileCardList>
            {/* The table's TOTAL row. */}
            <dl
              className="mx-4 mb-4 p-4 grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-[13px] rounded-[8px] border border-border"
              style={{ backgroundColor: "var(--slds-g-color-background-alt)" }}
            >
              <dt className="font-semibold">TOTAL Gift Amount</dt>
              <dd className="text-right font-semibold tabular-nums">{usd(filteredGiftTotal)}</dd>
              <dt className="font-semibold">TOTAL Loan/Repayment</dt>
              <dd className="text-right font-semibold tabular-nums" style={{ color: "var(--color-brand-primary)" }}>
                {usd(filteredLoanBalance)}
              </dd>
            </dl>
            </>
            ) : (
            <div className="overflow-x-auto">
              <Table style={{ minWidth: memberOptions ? "880px" : "760px" }}>
                <TableHeader>
                  <TableRow>
                    <TableHead
                      variant="slds"
                      size="md"
                      className="cursor-pointer select-none"
                      onClick={() => cycleSort("date")}
                    >
                      DATE PROVIDED{renderSortIndicator("date")}
                    </TableHead>
                    {memberOptions && (
                      <TableHead
                        variant="slds"
                        size="md"
                        className="cursor-pointer select-none"
                        onClick={() => cycleSort("member")}
                      >
                        MEMBER{renderSortIndicator("member")}
                      </TableHead>
                    )}
                    <TableHead
                      variant="slds"
                      size="md"
                      className="cursor-pointer select-none"
                      onClick={() => cycleSort("category")}
                    >
                      CATEGORY{renderSortIndicator("category")}
                    </TableHead>
                    <TableHead
                      variant="slds"
                      size="md"
                      className="text-right cursor-pointer select-none"
                      onClick={() => cycleSort("gift")}
                    >
                      GIFT AMOUNT{renderSortIndicator("gift")}
                    </TableHead>
                    <TableHead
                      variant="slds"
                      size="md"
                      className="text-right cursor-pointer select-none"
                      onClick={() => cycleSort("loanBalance")}
                    >
                      LOAN/REPAYMENT AMOUNT{renderSortIndicator("loanBalance")}
                    </TableHead>
                    <TableHead variant="slds" size="md" className="text-right">ACTIONS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((r) => {
                    const giftAmt = giftOf(r);
                    const loanAmt = loanDeltaOf(r);
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="px-4 whitespace-nowrap">{r.date}</TableCell>
                        {memberOptions && (
                          <TableCell className="px-4 min-w-[200px] max-w-[260px]">
                            <OverflowList maxVisible={1} label="Members" items={(r.member ?? "").split(", ").filter(Boolean)} />
                          </TableCell>
                        )}
                        <TableCell className="px-4">{categoryLabelOf(r)}</TableCell>
                        <TableCell
                          className="px-4 text-right tabular-nums"
                          style={{ color: giftAmt ? undefined : "var(--slds-g-color-text-weak)" }}
                        >
                          {usd(giftAmt)}
                        </TableCell>
                        <TableCell
                          className="px-4 text-right tabular-nums"
                          style={{
                            color:
                              loanAmt > 0
                                ? "#dc2626"
                                : loanAmt < 0
                                  ? "#16a34a"
                                  : "var(--slds-g-color-text-weak)",
                          }}
                        >
                          {usd(loanAmt)}
                        </TableCell>
                        <TableCell className="px-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon-xs" aria-label={`View support from ${r.date}`} title="View" onClick={() => open("view", r)}>
                              <Eye aria-hidden="true" />
                            </Button>
                            <Button variant="ghost" size="icon-xs" aria-label={`Edit support from ${r.date}`} title="Edit" onClick={() => open("edit", r)}>
                              <Pencil aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow style={{ backgroundColor: "var(--slds-g-color-background-alt)" }}>
                    <TableCell className="px-4 font-semibold">TOTAL</TableCell>
                    {memberOptions && <TableCell />}
                    <TableCell />
                    <TableCell className="px-4 text-right font-semibold tabular-nums">{usd(filteredGiftTotal)}</TableCell>
                    <TableCell className="px-4 text-right font-semibold tabular-nums" style={{ color: "var(--color-brand-primary)" }}>
                      {usd(filteredLoanBalance)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-border">
              <PaginationInfo
                start={(safePage - 1) * PAGE_SIZE + 1}
                end={Math.min(safePage * PAGE_SIZE, sorted.length)}
                total={sorted.length}
                label="records"
              />
              {totalPages > 1 && <PaginationPageLabel current={safePage} total={totalPages} />}
            </div>
          </>
        )}
      </Card>

      <p className="flex items-center gap-2 text-[12px]" style={{ color: "var(--slds-g-color-text-weak)" }}>
        <Info className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
        Scholar payments are pending discussion and are not included in totals.
      </p>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {dialog?.mode === "view" ? "Financial Support" : dialog?.mode === "edit" ? "Edit Financial Support" : "Record Financial Support"}
            </DialogTitle>
            <DialogDescription>Track resources and donations provided to this member.</DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-[65vh] overflow-y-auto">
            <fieldset disabled={readOnly} className="space-y-5 min-w-0">
              {memberOptions && (
                <div className="space-y-1.5">
                  <FieldLabel required htmlFor="fs-members" error={!!errors.member}>Members</FieldLabel>
                  <MultiSelect
                    id="fs-members"
                    value={draftMembers}
                    onValueChange={(v) => {
                      setDraftMembers(v);
                      if (v.length) setErrors(({ member: _m, ...rest }) => rest);
                    }}
                    options={memberOptions}
                    placeholder="Please Select"
                    disabled={readOnly}
                  />
                  {errors.member && <FieldError>{errors.member}</FieldError>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:items-end">
                {!memberOptions && (
                  <div className="space-y-1.5 min-w-0">
                    <FieldLabel>Member</FieldLabel>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[18px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>{memberName}</span>
                      <Badge variant="success">{memberRole}</Badge>
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <FieldLabel required htmlFor="fs-date" error={!!errors.date}>Date</FieldLabel>
                  <DateInput
                    id="fs-date"
                    value={draftDate}
                    onChange={(v) => {
                      setDraftDate(v);
                      setErrors(({ date: _d, ...rest }) => rest);
                      if (isLoan) recalcPaymentAmount({ date: v });
                    }}
                    disabled={readOnly}
                    aria-invalid={!!errors.date}
                  />
                  {errors.date && <FieldError>{errors.date}</FieldError>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <FieldLabel required htmlFor="fs-amount" error={!!errors.amount}>Amount</FieldLabel>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] z-10" style={{ color: "var(--slds-g-color-text-weak)" }} aria-hidden="true">$</span>
                    <Input
                      id="fs-amount"
                      surface="base"
                      inputMode="decimal"
                      className="pl-7 tabular-nums"
                      placeholder="0.00"
                      value={draftAmount}
                      onChange={(e) => {
                        setDraftAmount(e.target.value);
                        setErrors(({ amount: _a, ...rest }) => rest);
                        if (isLoan) recalcPaymentAmount({ amount: e.target.value });
                      }}
                      onBlur={() => {
                        const n = parseFloat(draftAmount);
                        if (!isNaN(n) && n >= 0) setDraftAmount(n.toFixed(2));
                      }}
                      aria-invalid={!!errors.amount || undefined}
                    />
                  </div>
                  {errors.amount && <FieldError>{errors.amount}</FieldError>}
                </div>

                <div className="space-y-1.5">
                  <FieldLabel required htmlFor="fs-tx-type" error={!!errors.transactionType}>Transaction Type</FieldLabel>
                  <Select
                    value={draftTransactionType}
                    onValueChange={(v) => {
                      setDraftTransactionType(v as TransactionType);
                      setErrors(({ transactionType: _t, resourceCategory: _c, loan: _l, ...rest }) => rest);
                      if (v === "Loan") recalcPaymentAmount({});
                    }}
                    disabled={readOnly}
                  >
                    <SelectTrigger id="fs-tx-type" surface="base" aria-invalid={!!errors.transactionType || undefined}>
                      <SelectValue placeholder="Please Select" />
                    </SelectTrigger>
                    <SelectContent>
                      {TRANSACTION_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.transactionType && <FieldError>{errors.transactionType}</FieldError>}
                </div>
              </div>

              {isRepayment && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <FieldLabel required htmlFor="fs-loan" error={!!errors.loan}>Loan</FieldLabel>
                    <Select
                      value={selectedLoan ? String(selectedLoan.id) : ""}
                      onValueChange={(v) => {
                        setDraftLoanId(Number(v));
                        setErrors(({ loan: _l, ...rest }) => rest);
                      }}
                      disabled={readOnly || loanChoices.length === 0}
                    >
                      <SelectTrigger
                        id="fs-loan"
                        surface="base"
                        valueOverflow={isMobile ? "wrap" : undefined}
                        aria-invalid={!!errors.loan || undefined}
                      >
                        <SelectValue
                          placeholder={!loanMembersMissing && loanChoices.length === 0 ? "No open loans" : "Please Select"}
                        />
                      </SelectTrigger>
                      <SelectContent wrapOptions={isMobile}>
                        {loanChoices.map((loan) => (
                          <SelectItem key={loan.id} value={String(loan.id)}>{loanOptionLabel(loan)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.loan && <FieldError>{errors.loan}</FieldError>}
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="fs-remaining-amount">Remaining Amount</FieldLabel>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] z-10" style={{ color: "var(--slds-g-color-text-weak)" }} aria-hidden="true">$</span>
                      <Input
                        id="fs-remaining-amount"
                        surface="base"
                        className="pl-7 tabular-nums"
                        placeholder="0.00"
                        value={remainingAmount != null ? remainingAmount.toFixed(2) : ""}
                        readOnly
                        disabled
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <FieldLabel
                  required={!isRepayment}
                  note={isRepayment ? "Optional" : undefined}
                  htmlFor="fs-resource-category"
                  error={!!errors.resourceCategory}
                >
                  Resource Category
                </FieldLabel>
                <Select
                  value={draftResourceCategory}
                  onValueChange={(v) => {
                    setDraftResourceCategory(v as ResourceCategory);
                    setErrors(({ resourceCategory: _c, ...rest }) => rest);
                  }}
                  disabled={readOnly}
                >
                  <SelectTrigger id="fs-resource-category" surface="base" aria-invalid={!!errors.resourceCategory || undefined}>
                    <SelectValue placeholder="Please Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {RESOURCE_CATEGORIES.map((category) => (
                      <SelectItem key={category} value={category}>{category}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.resourceCategory && <FieldError>{errors.resourceCategory}</FieldError>}
              </div>

              <div className="space-y-1.5">
                <FieldLabel htmlFor="fs-notes" note="Optional">Notes</FieldLabel>
                <Textarea
                  id="fs-notes"
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Optional"
                />
              </div>

              {isLoan && (
                <div
                  className="rounded-[var(--slds-c-card-radius-border)] p-4 space-y-4"
                  style={{ backgroundColor: "#e6f4ea" }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <FieldLabel required htmlFor="fs-repayment-date" error={!!errors.expectedRepaymentDate}>
                        Expected Repayment Date
                      </FieldLabel>
                      <DateInput
                        id="fs-repayment-date"
                        value={draftRepaymentDate}
                        onChange={setRepaymentDate}
                        disabled={readOnly}
                        aria-invalid={!!errors.expectedRepaymentDate}
                      />
                      {errors.expectedRepaymentDate && <FieldError>{errors.expectedRepaymentDate}</FieldError>}
                      <label className="flex items-center gap-2 text-[13px] cursor-pointer select-none max-md:min-h-11">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border accent-[var(--color-brand-primary)]"
                          checked={draftGrace}
                          onChange={(e) => toggleGrace(e.target.checked)}
                          disabled={readOnly}
                        />
                        <span style={{ color: "var(--slds-g-color-text-default)" }}>
                          3 months grace period
                        </span>
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <FieldLabel required htmlFor="fs-payment-amount" error={!!errors.paymentAmount}>
                        Payment Amount
                      </FieldLabel>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] z-10" style={{ color: "var(--slds-g-color-text-weak)" }} aria-hidden="true">$</span>
                        <Input
                          id="fs-payment-amount"
                          surface="base"
                          inputMode="decimal"
                          className="pl-7 tabular-nums"
                          placeholder="0.00"
                          value={draftPaymentAmount}
                          onChange={(e) => {
                            setDraftPaymentAmount(e.target.value);
                            setErrors(({ paymentAmount: _pa, ...rest }) => rest);
                          }}
                          onBlur={() => {
                            const n = parseFloat(draftPaymentAmount);
                            if (!isNaN(n) && n >= 0) setDraftPaymentAmount(n.toFixed(2));
                          }}
                          aria-invalid={!!errors.paymentAmount || undefined}
                        />
                      </div>
                      {errors.paymentAmount && <FieldError>{errors.paymentAmount}</FieldError>}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel required htmlFor="fs-payment-schedule" error={!!errors.paymentSchedule}>
                      Payment Schedule
                    </FieldLabel>
                    <Select
                      value={draftPaymentSchedule}
                      onValueChange={(v) => {
                        setDraftPaymentSchedule(v);
                        setErrors(({ paymentSchedule: _ps, ...rest }) => rest);
                        recalcPaymentAmount({ schedule: v });
                      }}
                      disabled={readOnly}
                    >
                      <SelectTrigger id="fs-payment-schedule" surface="base" aria-invalid={!!errors.paymentSchedule || undefined}>
                        <SelectValue placeholder="Please Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAYMENT_SCHEDULES.map((schedule) => (
                          <SelectItem key={schedule} value={schedule}>{schedule}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.paymentSchedule && <FieldError>{errors.paymentSchedule}</FieldError>}
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[13px] cursor-pointer select-none max-md:min-h-11">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-border accent-[var(--color-brand-primary)]"
                        checked={draftEmailReminders}
                        onChange={(e) => {
                          setDraftEmailReminders(e.target.checked);
                          setErrors(({ emailReminders: _er, ...rest }) => rest);
                        }}
                        disabled={readOnly}
                        aria-invalid={!!errors.emailReminders || undefined}
                      />
                      <span style={{ color: "var(--slds-g-color-text-default)" }}>
                        Send email payment reminders
                      </span>
                    </label>
                    {errors.emailReminders && <FieldError>{errors.emailReminders}</FieldError>}
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="fs-repayment-notes" note="Optional">Repayment Plan Notes</FieldLabel>
                    <Textarea
                      id="fs-repayment-notes"
                      rows={3}
                      value={draftRepaymentNotes}
                      onChange={(e) => setDraftRepaymentNotes(e.target.value)}
                      placeholder="Optional"
                      style={{ backgroundColor: "var(--slds-g-color-neutral-base-100, #ffffff)" }}
                    />
                  </div>
                </div>
              )}
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>{readOnly ? "Close" : "Cancel"}</Button>
            {readOnly ? (
              <Button
                onClick={() => {
                  const rec = records.find((r) => r.id === dialog?.id);
                  if (rec) open("edit", rec);
                }}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Button>
            ) : (
              <Button onClick={save}>Save Support</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
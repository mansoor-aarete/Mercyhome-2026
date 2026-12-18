// Report Cards tab (US 20580 Part C, Screens 12 + 13) — READ ONLY. Pick a
// reporting period of the selected school + term; each period is marked
// Available / Not available. A period with a report card shows its date,
// absences and GPA (the existing KPI stat cards) and each course's final
// grade + credit earned; a period without one shows an empty state. Report
// cards are not added or edited in Academics.

import { useState } from "react"
import { FileText } from "@/app/lib/lucide-icons"
import { Badge } from "../../ui/badge"
import { EmptyState } from "../../ui/empty-state"
import { FieldLabel } from "../../ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table"
import { useIsMobile } from "../../ui/use-mobile"
import {
  MobileCardList,
  MobileRecordCard,
} from "../../pages/CommunityCareMobileList"
import {
  STAT_CARD_CLASS,
  StatCardContent,
  card as statCardStyle,
} from "../../pages/CommunityCareMemberPage"
import { termCourseList, type SchoolTerm, type SystemSchool } from "../../../data/academicSchools"
import {
  defaultReportPeriodId,
  formatGpa,
  reportCardCourseRows,
  reportPeriodOptions,
  type ReportCardRecord,
} from "../../../data/academicReportCards"

const NONE = "—"

export function ReportCardsTab({
  school,
  term,
  assigned,
  reportCards,
}: {
  school: SystemSchool
  term: SchoolTerm
  /** The youth's courses for this school + term (names the report card rows). */
  assigned: readonly { id: number; courseName: string }[]
  reportCards: Record<number, ReportCardRecord>
}) {
  const isMobile = useIsMobile()
  const options = reportPeriodOptions(term, reportCards)
  const [periodId, setPeriodId] = useState<number | null>(() => defaultReportPeriodId(options))
  const selected = options.find((o) => o.id === periodId) ?? null
  const record = selected ? reportCards[selected.id] : undefined

  if (options.length === 0)
    return (
      <p className="py-10 text-center slds-text-4 text-[var(--slds-g-color-text-weak)]">
        This term has no reporting periods yet.
      </p>
    )

  const rows = record
    ? reportCardCourseRows(record, term.id, assigned, termCourseList(school, term.id))
    : []
  const tiles: [string, string][] = record
    ? [
        ["REPORT CARD DATE", record.reportCardDate || NONE],
        ["ABSENCES", record.attendanceNotAvailable ? NONE : record.absences || NONE],
        ["GPA", formatGpa(record.gpa) || NONE],
      ]
    : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="w-full min-w-0 md:w-[28rem]">
          <FieldLabel htmlFor="report-card-period">Reporting Period</FieldLabel>
          <Select
            value={periodId !== null ? String(periodId) : ""}
            onValueChange={(v) => setPeriodId(Number(v))}
          >
            <SelectTrigger id="report-card-period" className="w-full max-md:h-11">
              <SelectValue placeholder="Select a period">{selected?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem
                  key={o.id}
                  value={String(o.id)}
                  className="*:[span]:last:w-full *:[span]:last:justify-between"
                >
                  <span className="min-w-0">{o.label}</span>
                  <Badge variant={o.available ? "success" : "neutral"}>
                    {o.available ? "Available" : "Not available"}
                  </Badge>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="pb-2 slds-text-4 text-[var(--slds-g-color-text-weak)]">
          Term: {term.term} · pick a period to view its report card.
        </p>
      </div>

      {record ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {tiles.map(([label, value]) => (
              <div key={label} className={STAT_CARD_CLASS} style={statCardStyle}>
                <StatCardContent label={label} value={value} />
              </div>
            ))}
          </div>
          {isMobile ? (
            <MobileCardList label={`Report card · ${selected!.label}`}>
              {rows.map((r) => (
                <MobileRecordCard
                  key={r.courseId}
                  title={r.course}
                  fields={[
                    ["Final grade", r.grade || NONE],
                    ["Credit earned", r.credit || NONE],
                  ]}
                />
              ))}
            </MobileCardList>
          ) : (
            <div className="overflow-x-auto rounded-[8px] border">
              <Table aria-label={`Report card · ${selected!.label}`}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Final grade</TableHead>
                    <TableHead>Credit earned</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.courseId}>
                      <TableCell className="whitespace-normal break-words">{r.course}</TableCell>
                      <TableCell>{r.grade || NONE}</TableCell>
                      <TableCell>{r.credit || NONE}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-[8px] border px-4 py-10">
          <EmptyState
            icon={FileText}
            title="No report card for this period yet"
            description="It appears here as soon as it is available."
          />
        </div>
      )}
    </div>
  )
}

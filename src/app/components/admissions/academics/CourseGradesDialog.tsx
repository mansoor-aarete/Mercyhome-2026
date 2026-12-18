// View grades (US 20580 Part B, Screen-09): one course's final grade and
// credit per reporting period of the term, read from the report cards. Read
// only — grades are entered on the Report Cards tab. Phones: cards.

import { Alert, AlertDescription } from "../../ui/alert"
import { Button } from "../../ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table"
import { useIsMobile } from "../../ui/use-mobile"
import { MobileCardList, MobileRecordCard } from "../../pages/CommunityCareMobileList"
import { type SchoolTerm } from "../../../data/academicSchools"
import { courseGradeRows, type ReportCardRecord } from "../../../data/academicReportCards"
import { type AssignedCourseRecord } from "../../../data/youthSchoolStore"

const NOT_ENTERED = "Not entered"
const NO_CREDIT = "—"

export function CourseGradesDialog({
  course,
  term,
  reportCards,
  onClose,
}: {
  course: Pick<AssignedCourseRecord, "id" | "courseName" | "subject">
  term: SchoolTerm
  reportCards: Record<number, ReportCardRecord>
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  const rows = courseGradeRows(term, course.id, reportCards)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Grades · {course.courseName}</DialogTitle>
          <DialogDescription>
            {course.subject} · {term.term}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-4 max-md:max-h-none">
          {rows.length === 0 ? (
            <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
              This term has no reporting periods yet.
            </p>
          ) : isMobile ? (
            <MobileCardList label={`Grades for ${course.courseName}`}>
              {rows.map((r) => (
                <MobileRecordCard
                  key={r.periodId}
                  title={r.label}
                  fields={[
                    ["Final grade", r.grade ?? NOT_ENTERED],
                    ["Credit", r.credit ?? NO_CREDIT],
                  ]}
                />
              ))}
            </MobileCardList>
          ) : (
            <div className="overflow-x-auto rounded-[8px] border">
              <Table aria-label={`Grades for ${course.courseName}`}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reporting period</TableHead>
                    <TableHead>Final grade</TableHead>
                    <TableHead>Credit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.periodId}>
                      <TableCell className="whitespace-normal break-words">{r.label}</TableCell>
                      <TableCell>{r.grade ?? NOT_ENTERED}</TableCell>
                      <TableCell>{r.credit ?? NO_CREDIT}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <Alert variant="success">
            <AlertDescription>
              <p>
                Grades come from the <strong>Report Cards</strong> tab and are shown here for
                reading.
              </p>
            </AlertDescription>
          </Alert>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

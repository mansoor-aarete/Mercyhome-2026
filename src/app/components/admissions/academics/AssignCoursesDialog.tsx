// Assign courses (US 20580 Part B, Screen-07). Lists the selected term's
// courses. The first time, the courses suggested for the youth's academic
// level are ticked (with a "Suggested" badge); once courses are assigned,
// reopening shows the current assignment ticked. Assign saves exactly the
// ticked courses for the selected school + term.

import { useState } from "react"
import { toast } from "sonner"
import { Badge } from "../../ui/badge"
import { Button } from "../../ui/button"
import { Checkbox } from "../../ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog"
import { FieldError } from "../../ui/field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table"
import { termCourseList, type SchoolTerm, type SystemSchool } from "../../../data/academicSchools"
import { assignCourses, type AssignedCourseRecord } from "../../../data/youthSchoolStore"

interface Row {
  /** The school's course id (absent for an assigned course no longer offered). */
  courseId?: number
  courseName: string
  subject: string
  suggested: boolean
}

export function AssignCoursesDialog({
  youthId,
  school,
  term,
  level,
  assigned,
  onClose,
}: {
  youthId: string
  school: SystemSchool
  term: SchoolTerm
  /** The youth's academic level at this school + term ("" = not set). */
  level: string
  assigned: readonly AssignedCourseRecord[]
  onClose: () => void
}) {
  const offered = termCourseList(school, term.id)
  const rows: Row[] = [
    ...offered.map((c) => ({
      courseId: c.id,
      courseName: c.courseName,
      subject: c.subject,
      suggested: !!level && !!c.suggestedFor?.includes(level),
    })),
    // An assigned course the term no longer offers stays listed (ticked).
    ...assigned
      .filter((a) => !offered.some((c) => c.courseName === a.courseName))
      .map((a) => ({ courseName: a.courseName, subject: a.subject, suggested: false })),
  ]

  const [ticked, setTicked] = useState<string[]>(() =>
    assigned.length > 0
      ? assigned.map((a) => a.courseName)
      : rows.filter((r) => r.suggested).map((r) => r.courseName),
  )
  const [error, setError] = useState<string | null>(null)

  const toggle = (name: string, on: boolean) => {
    setError(null)
    setTicked((t) => (on ? [...t.filter((x) => x !== name), name] : t.filter((x) => x !== name)))
  }

  const n = ticked.length
  const save = () => {
    if (n === 0) return
    const result = assignCourses({
      youthId,
      schoolId: school.id,
      termId: term.id,
      courses: rows
        .filter((r) => ticked.includes(r.courseName))
        .map((r) => ({ id: r.courseId, courseName: r.courseName, subject: r.subject })),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(`${n} course${n === 1 ? "" : "s"} assigned successfully.`)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Assign courses</DialogTitle>
          <DialogDescription>
            {level ? `${term.term} · ${level} courses are already ticked.` : term.term}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-3 max-md:max-h-none">
          <div className="overflow-x-auto rounded-[8px] border">
            <Table aria-label="Courses">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <span className="sr-only">Select</span>
                  </TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>
                    <span className="sr-only">Suggested</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const on = ticked.includes(r.courseName)
                  return (
                    <TableRow key={r.courseName}>
                      <TableCell>
                        <Checkbox
                          aria-label={`Select ${r.courseName}`}
                          checked={on}
                          onCheckedChange={(v) => toggle(r.courseName, v === true)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-normal break-words">{r.courseName}</TableCell>
                      <TableCell className="whitespace-normal break-words">{r.subject}</TableCell>
                      <TableCell className="text-right">
                        {r.suggested && <Badge variant="success">Suggested</Badge>}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <FieldError role="alert">{error}</FieldError>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={n === 0}>
            {`Assign ${n} course${n === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

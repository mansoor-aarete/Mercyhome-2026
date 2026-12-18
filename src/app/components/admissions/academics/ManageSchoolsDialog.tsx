// "Manage schools" (US 20580 Part A, Screens 02 + 18) — the ONLY place to
// link or end a youth's school relationship. Active schools with their start
// date and an "End relationship" link; PAST SCHOOLS with their period and
// "View history" (closes the dialog and shows that school read-only).

import { Plus } from "@/app/lib/lucide-icons"
import { Badge } from "../../ui/badge"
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
import { FieldError } from "../../ui/field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table"
import { findSchool, formatIsoMdy } from "../../../data/academicSchools"
import {
  useYouthSchools,
  youthSchoolLinks,
  type YouthSchoolLink,
} from "../../../data/youthSchoolStore"

const SECTION = "slds-form-label text-[var(--slds-g-color-text-weak)]"
const schoolName = (l: YouthSchoolLink) => findSchool(l.schoolId)?.name ?? `School ${l.schoolId}`

export function ManageSchoolsDialog({
  youthId,
  youthName,
  onClose,
  onLinkSchool,
  onEnd,
  onViewHistory,
}: {
  youthId: string
  youthName: string
  onClose: () => void
  onLinkSchool: () => void
  onEnd: (link: YouthSchoolLink) => void
  onViewHistory: (link: YouthSchoolLink) => void
}) {
  const read = useYouthSchools()
  const { active, past } = youthSchoolLinks(read.status === "ok" ? read.links : [], youthId)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Manage schools</DialogTitle>
          <DialogDescription>{youthName}</DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-4 max-md:max-h-none">
          {read.status === "error" && <FieldError role="alert">{read.message}</FieldError>}
          {active.length === 0 ? (
            <div className="py-8 text-center">
              <p className="slds-text-5 font-semibold">No schools linked yet</p>
              <p className="mt-1 slds-text-4 text-[var(--slds-g-color-text-weak)]">
                Link one or more schools to start.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[8px] border">
              <Table aria-label="Active schools">
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {active.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-semibold">{schoolName(l)}</TableCell>
                      <TableCell>Since {formatIsoMdy(l.startDate)}</TableCell>
                      <TableCell>
                        <Badge variant="success">Active</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="link"
                          size="inline"
                          className="max-md:min-h-11"
                          aria-label={`End relationship with ${schoolName(l)}`}
                          onClick={() => onEnd(l)}
                        >
                          End relationship
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {past.length > 0 && (
            <section aria-label="Past schools" className="space-y-2">
              <h3 className={SECTION}>Past schools</h3>
              <div className="overflow-x-auto rounded-[8px] border">
                <Table aria-label="Past schools">
                  <TableBody>
                    {past.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-semibold">{schoolName(l)}</TableCell>
                        <TableCell>
                          {formatIsoMdy(l.startDate)} – {formatIsoMdy(l.endDate)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral">Ended</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="link"
                            size="inline"
                            className="max-md:min-h-11"
                            aria-label={`View history for ${schoolName(l)}`}
                            onClick={() => onViewHistory(l)}
                          >
                            View history
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          )}
          {(active.length > 0 || past.length > 0) && (
            <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
              Ending a relationship sets its end date. Courses, grades and report cards stay as
              read-only history.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onLinkSchool} disabled={read.status !== "ok"}>
            <Plus aria-hidden="true" />
            Link school
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

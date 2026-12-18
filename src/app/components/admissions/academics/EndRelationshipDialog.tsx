// "End relationship with {School}?" (US 20580 Part A, Screen 20). End date
// defaults to today; a reason is required. The school then moves to Past
// schools and its records stay as read-only history — nothing is deleted.

import { useState } from "react"
import { Alert, AlertDescription } from "../../ui/alert"
import { Button } from "../../ui/button"
import { DateInput } from "../../ui/date-input"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog"
import { FieldError, FieldLabel } from "../../ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import { findSchool, formatIsoMdy, todayIso } from "../../../data/academicSchools"
import { endSchoolRelationshipRow } from "../../../data/constituentRelationshipStore"
import {
  END_REASONS,
  endSchoolRelationship,
  type YouthSchoolLink,
} from "../../../data/youthSchoolStore"

export function EndRelationshipDialog({
  link,
  onClose,
  onEnded,
}: {
  link: YouthSchoolLink
  onClose: () => void
  onEnded: (link: YouthSchoolLink) => void
}) {
  const school = findSchool(link.schoolId)?.name ?? `School ${link.schoolId}`
  const [endDate, setEndDate] = useState(() => formatIsoMdy(todayIso()))
  const [reason, setReason] = useState("")
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reasonMissing = tried && !reason

  const confirm = () => {
    setTried(true)
    setError(null)
    if (!reason) return
    const result = endSchoolRelationship(link.id, { endDate, reason })
    if (!result.ok) {
      setError(result.error)
      return
    }
    // The youth's "School" relationship row gets the same End Date.
    endSchoolRelationshipRow(link.id, result.value.endDate ?? "")
    onEnded(result.value)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>End relationship with {school}?</DialogTitle>
          <DialogDescription>The relationship ends on the date below.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <FieldLabel htmlFor="end-relationship-date">End date (today)</FieldLabel>
              <DateInput id="end-relationship-date" value={endDate} onChange={setEndDate} />
            </div>
            <div>
              <FieldLabel htmlFor="end-relationship-reason" required error={reasonMissing}>
                Reason
              </FieldLabel>
              <Select value={reason} onValueChange={(v) => setReason(v)}>
                <SelectTrigger
                  id="end-relationship-reason"
                  className="w-full"
                  aria-invalid={reasonMissing || undefined}
                  aria-describedby={reasonMissing ? "end-relationship-reason-error" : undefined}
                >
                  <SelectValue placeholder="Select a reason" />
                </SelectTrigger>
                <SelectContent>
                  {END_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError id="end-relationship-reason-error" role="alert">
                {reasonMissing ? "Select a reason." : null}
              </FieldError>
            </div>
          </div>
          <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
            Courses, grades and report cards stay as read-only history.
          </p>
          <Alert variant="success">
            <AlertDescription>
              <p>
                <strong>Moving to another school?</strong> End this relationship, then link the new
                school in Manage schools.
              </p>
            </AlertDescription>
          </Alert>
          <FieldError role="alert">{error}</FieldError>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={confirm}>End relationship</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

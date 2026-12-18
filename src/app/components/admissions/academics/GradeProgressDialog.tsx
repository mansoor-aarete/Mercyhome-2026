// Edit grade and progress (US 20580 Part B, Screen-11) for the selected
// school + term: academic level (the school's levels; "From Case Details"
// while it is still the Admissions Case Details grade), status, graduated and
// matriculation. A level that isn't active at the school shows a warning and
// the same Notify as a missing term (once per school + level). Today's Post
// Secondary fields stay, shown when Matriculation = Post Secondary.

import { useState } from "react"
import { toast } from "sonner"
import { AlertTriangle } from "@/app/lib/lucide-icons"
import { Alert, AlertDescription } from "../../ui/alert"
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
import { FieldError, FieldLabel } from "../../ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import { Textarea } from "../../ui/textarea"
import {
  isLevelActive,
  type SchoolTerm,
  type SystemSchool,
} from "../../../data/academicSchools"
import {
  GRAM_GRADUATED_VALUES,
  GRAM_MATRICULATION_VALUES,
  GRAM_POST_SECONDARY_VALUES,
  GRAM_STATUS_VALUES,
  levelItem,
  noticeFor,
  saveGradeProgress,
  useYouthSchools,
  type GradeProgress,
} from "../../../data/youthSchoolStore"
import { NotifyPicker } from "./NotifyPicker"

const PLACEHOLDER = "Select an option"

function OptionSelect({
  id,
  value,
  options,
  onChange,
}: {
  id: string
  value: string
  options: readonly string[]
  onChange: (v: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={PLACEHOLDER} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function GradeProgressDialog({
  youthId,
  youthName,
  school,
  term,
  current,
  caseDetailsGrade,
  onClose,
}: {
  youthId: string
  youthName: string
  school: SystemSchool
  term: SchoolTerm
  /** The saved values, or the defaults when nothing is saved yet. */
  current: GradeProgress
  /** Admissions Case Details grade ("" = none). */
  caseDetailsGrade: string
  onClose: () => void
}) {
  const read = useYouthSchools()
  const notices = read.status === "ok" ? read.notices : []
  const [draft, setDraft] = useState<GradeProgress>(current)
  const [error, setError] = useState<string | null>(null)
  const set = (field: keyof GradeProgress) => (value: string) => {
    setError(null)
    setDraft((d) => ({ ...d, [field]: value }))
  }

  const level = draft.academicLevel
  const levelOptions = [
    ...school.levels.map((l) => l.name),
    ...(level && !school.levels.some((l) => l.name === level) ? [level] : []),
  ]
  const fromCaseDetails = !!caseDetailsGrade && level === caseDetailsGrade
  const notActive = !!level && !isLevelActive(school, level)
  const postSecondary = draft.matriculation === "Post Secondary"

  const save = () => {
    const result = saveGradeProgress({ youthId, schoolId: school.id, termId: term.id, value: draft })
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success("Grade and progress saved.")
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Edit grade and progress</DialogTitle>
          <DialogDescription>{term.term}</DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-5 max-md:max-h-none">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <FieldLabel htmlFor="grade-progress-level" className="mb-0">
                Academic level
              </FieldLabel>
              {fromCaseDetails && <Badge variant="success">From Case Details</Badge>}
            </div>
            <OptionSelect
              id="grade-progress-level"
              value={level}
              options={levelOptions}
              onChange={set("academicLevel")}
            />
            {notActive && (
              <>
                <Alert variant="warning" role="status">
                  <AlertTriangle aria-hidden="true" />
                  <AlertDescription>
                    <p>
                      <strong>
                        {level} is not active at {school.name}.
                      </strong>{" "}
                      Pick an active level, or notify someone to activate it.
                    </p>
                  </AlertDescription>
                </Alert>
                <NotifyPicker
                  youthId={youthId}
                  youthName={youthName}
                  schoolId={school.id}
                  missing={levelItem(level)}
                  notice={noticeFor(notices, youthId, school.id, levelItem(level))}
                  ariaLabel={`Choose who to notify about ${level} at ${school.name}`}
                  successMessage={(name) =>
                    `${name} notified. We will let you know when ${level} is activated.`
                  }
                  buttonVariant="outline-primary"
                  className="flex w-full items-center gap-3 max-md:flex-col max-md:items-stretch"
                  triggerClassName="w-full min-w-0 flex-1"
                  notifiedClassName="flex items-center gap-1.5 slds-text-4 font-semibold"
                />
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="min-w-0 space-y-2">
              <FieldLabel htmlFor="grade-progress-status" className="mb-0">
                Status
              </FieldLabel>
              <OptionSelect
                id="grade-progress-status"
                value={draft.status}
                options={GRAM_STATUS_VALUES}
                onChange={set("status")}
              />
            </div>
            <div className="min-w-0 space-y-2">
              <FieldLabel htmlFor="grade-progress-graduated" className="mb-0">
                Graduated
              </FieldLabel>
              <OptionSelect
                id="grade-progress-graduated"
                value={draft.graduated}
                options={GRAM_GRADUATED_VALUES}
                onChange={set("graduated")}
              />
            </div>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="grade-progress-matriculation" className="mb-0">
              Matriculation
            </FieldLabel>
            <OptionSelect
              id="grade-progress-matriculation"
              value={draft.matriculation}
              options={GRAM_MATRICULATION_VALUES}
              onChange={set("matriculation")}
            />
          </div>
          {postSecondary && (
            <>
              <div className="space-y-2">
                <FieldLabel htmlFor="grade-progress-post-secondary" className="mb-0">
                  Post Secondary
                </FieldLabel>
                <OptionSelect
                  id="grade-progress-post-secondary"
                  value={draft.postSecondary}
                  options={GRAM_POST_SECONDARY_VALUES}
                  onChange={set("postSecondary")}
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="grade-progress-post-secondary-comments" className="mb-0">
                  Post Secondary Comments
                </FieldLabel>
                <Textarea
                  id="grade-progress-post-secondary-comments"
                  size="md"
                  rows={3}
                  value={draft.postSecondaryComments}
                  onChange={(e) => set("postSecondaryComments")(e.target.value)}
                  placeholder="Enter post secondary comments"
                />
              </div>
            </>
          )}
          <FieldError role="alert">{error}</FieldError>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

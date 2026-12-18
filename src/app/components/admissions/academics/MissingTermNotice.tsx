// School not ready (US 20580 Part A, Screens 04 + 05): the linked school has
// no term yet. Staff choose one person to notify; after Notify the picker is
// replaced by "Notified {Name} on {MM/DD/YYYY}". The same request (school +
// missing term) can't be sent twice. PROTOTYPE: nothing is sent — the store
// records who/when and the message text.

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { AlertTriangle, Check } from "@/app/lib/lucide-icons"
import { Alert, AlertDescription } from "../../ui/alert"
import { Button } from "../../ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import { notifyPeople } from "../../../data/academicSchools"
import { notifyMissingTerm, type SchoolNotice } from "../../../data/youthSchoolStore"
import { isoToMdy, toLocalIso } from "../../../lib/dateFormat"

export function MissingTermNotice({
  youthId,
  youthName,
  schoolId,
  schoolName,
  notice,
  readOnly = false,
}: {
  youthId: string
  youthName: string
  schoolId: string
  schoolName: string
  notice?: SchoolNotice
  readOnly?: boolean
}) {
  const people = useMemo(() => notifyPeople(), [])
  const [personId, setPersonId] = useState("")
  const firstName = youthName.split(" ")[0] || youthName

  const notify = () => {
    const person = people.find((p) => p.id === personId)
    if (!person) return
    const result = notifyMissingTerm({ youthId, youthName, schoolId, person })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`${person.name} notified. We will let you know when the term is added.`)
  }

  return (
    <Alert variant="warning" role="status">
      <AlertTriangle aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-80">
          <strong>{schoolName} has no term yet.</strong> {firstName} is linked and will be enrolled
          automatically once a term is added. Choose who to notify.
        </p>
        {notice ? (
          <p className="flex items-center gap-1.5 font-semibold">
            <Check className="size-4" aria-hidden="true" />
            Notified {notice.personName} on {isoToMdy(toLocalIso(new Date(notice.at)))}
          </p>
        ) : readOnly ? null : (
          <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
            <Select value={personId} onValueChange={setPersonId}>
              <SelectTrigger
                className="w-full bg-[var(--slds-g-color-background-base)] md:w-64"
                aria-label={`Choose who to notify about ${schoolName}`}
              >
                <SelectValue placeholder="Select a person…" />
              </SelectTrigger>
              <SelectContent>
                {people.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} · {p.role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={notify} disabled={!personId}>
              Notify
            </Button>
          </div>
        )}
      </AlertDescription>
    </Alert>
  )
}

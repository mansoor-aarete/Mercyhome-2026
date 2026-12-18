// The Academics "who to notify" picker (US 20580): a person Select + Notify,
// replaced by "✓ Notified {Name} on MM/DD/YYYY" once sent. Used by the
// missing-term strip (Part A, Screens 04/05) and the level-not-active
// warning in Edit grade and progress (Part B, Screen-11). One request per
// youth + school + missing item. PROTOTYPE: nothing is sent — the store
// records who/when and the message text.

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Check } from "@/app/lib/lucide-icons"
import { Button } from "../../ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select"
import { cn } from "../../ui/utils"
import { notifyPeople } from "../../../data/academicSchools"
import {
  notifyMissing,
  type MissingItem,
  type SchoolNotice,
} from "../../../data/youthSchoolStore"
import { isoToMdy, toLocalIso } from "../../../lib/dateFormat"

export function NotifyPicker({
  youthId,
  youthName,
  schoolId,
  missing,
  notice,
  readOnly = false,
  ariaLabel,
  successMessage,
  buttonVariant = "default",
  className = "flex w-full flex-wrap items-center gap-2 md:w-auto",
  triggerClassName = "w-full bg-[var(--slds-g-color-background-base)] md:w-64",
  notifiedClassName = "flex items-center gap-1.5 font-semibold",
}: {
  youthId: string
  youthName: string
  schoolId: string
  missing: MissingItem
  notice?: SchoolNotice
  readOnly?: boolean
  ariaLabel: string
  /** Toast after notifying; gets the person's name. */
  successMessage: (name: string) => string
  buttonVariant?: "default" | "outline-primary"
  className?: string
  triggerClassName?: string
  notifiedClassName?: string
}) {
  const people = useMemo(() => notifyPeople(), [])
  const [personId, setPersonId] = useState("")

  const notify = () => {
    const person = people.find((p) => p.id === personId)
    if (!person) return
    const result = notifyMissing({ youthId, youthName, schoolId, missing, person })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(successMessage(person.name))
  }

  if (notice)
    return (
      <p className={notifiedClassName}>
        <Check className="size-4" aria-hidden="true" />
        Notified {notice.personName} on {isoToMdy(toLocalIso(new Date(notice.at)))}
      </p>
    )
  if (readOnly) return null
  return (
    <div className={className}>
      <Select value={personId} onValueChange={setPersonId}>
        <SelectTrigger className={triggerClassName} aria-label={ariaLabel}>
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
      <Button
        variant={buttonVariant}
        className={cn(buttonVariant !== "default" && "shrink-0")}
        onClick={notify}
        disabled={!personId}
      >
        Notify
      </Button>
    </div>
  )
}

// "Link schools" / "Link another school" (US 20580 Part A, Screens 03 + 19).
// Opened only from Manage schools. Lists the schools already connected to
// the youth (the Admissions school and previously linked schools) and a
// search over every other school in the system. Schools already ACTIVE for
// the youth are never offered. Each selected school is linked with today as
// its start date; a ready school also enrols the youth in its current term.
// Part D1: each link also adds a "School" relationship to the youth's
// Relationships (Start Date = today).

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "../../ui/alert"
import { addSchoolRelationshipsForLinks } from "../../../data/constituentRelationshipStore"
import { Badge } from "../../ui/badge"
import { Button } from "../../ui/button"
import { Card } from "../../ui/card"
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
import { Input } from "../../ui/input"
import {
  admissionsSchoolForYouth,
  currentTerm,
  findSchool,
  formatIsoMdy,
  isSchoolReady,
  searchSchools,
  todayIso,
  type SystemSchool,
} from "../../../data/academicSchools"
import {
  linkSchools,
  useYouthSchools,
  youthSchoolLinks,
  type YouthSchoolLink,
} from "../../../data/youthSchoolStore"

const SECTION = "slds-form-label text-[var(--slds-g-color-text-weak)]"

interface Option {
  school: SystemSchool
  /** Sub-line under the school name. */
  note: string
}

export function LinkSchoolsDialog({
  youthId,
  youthFirstName,
  onClose,
  onLinked,
}: {
  youthId: string
  youthFirstName: string
  onClose: () => void
  onLinked?: (links: YouthSchoolLink[]) => void
}) {
  const read = useYouthSchools()
  const links = read.status === "ok" ? read.links : []
  const { active, past } = youthSchoolLinks(links, youthId)
  const activeIds = new Set(active.map((l) => l.schoolId))
  const admissions = admissionsSchoolForYouth(youthId)

  const connected = useMemo(() => {
    const out: Option[] = []
    const seen = new Set<string>()
    if (admissions && !activeIds.has(admissions.school.id)) {
      out.push({ school: admissions.school, note: "From Admissions · Intended school" })
      seen.add(admissions.school.id)
    }
    for (const l of past) {
      const school = findSchool(l.schoolId)
      if (!school || seen.has(school.id) || activeIds.has(school.id)) continue
      seen.add(school.id)
      out.push({ school, note: `Linked before · ended ${formatIsoMdy(l.endDate)}` })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, youthId])
  const connectedIds = new Set(connected.map((o) => o.school.id))

  // The Admissions school starts selected (Screen 03).
  const [selected, setSelected] = useState<string[]>(() =>
    admissions && !activeIds.has(admissions.school.id) ? [admissions.school.id] : [],
  )
  const [query, setQuery] = useState("")
  const [error, setError] = useState<string | null>(null)

  const otherNote = (s: SystemSchool) => {
    const term = currentTerm(s)
    return term ? `${term.term} is the current term` : "No term set up yet"
  }
  // Search results, plus anything already picked from an earlier search so
  // a selection never disappears from view.
  const others: Option[] = [
    ...searchSchools(query),
    ...selected.map((id) => findSchool(id)).filter((s): s is SystemSchool => !!s),
  ]
    .filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i)
    .filter((s) => !activeIds.has(s.id) && !connectedIds.has(s.id))
    .map((school) => ({ school, note: otherNote(school) }))

  const toggle = (id: string, on: boolean) => {
    setError(null)
    setSelected((s) => (on ? [...s.filter((x) => x !== id), id] : s.filter((x) => x !== id)))
  }

  const n = selected.length
  const link = () => {
    if (n === 0) return
    const result = linkSchools(youthId, selected)
    if (!result.ok) {
      setError(result.error)
      return
    }
    addSchoolRelationshipsForLinks(youthId, result.value)
    toast.success(
      n === 1 ? `${findSchool(selected[0])?.name ?? "School"} linked.` : `${n} schools linked.`,
    )
    onLinked?.(result.value)
    onClose()
  }

  const card = ({ school, note }: Option) => {
    const id = `link-school-${school.id}`
    const on = selected.includes(school.id)
    const ready = isSchoolReady(school)
    return (
      <li key={school.id}>
        <Card variant="section" interactive selected={on}>
          <label htmlFor={id} className="flex cursor-pointer items-center gap-3 px-4 py-3 max-md:min-h-11">
            <Checkbox id={id} checked={on} onCheckedChange={(v) => toggle(school.id, v === true)} />
            <span className="min-w-0 flex-1">
              <span className="block slds-text-4 font-semibold break-words">
                {school.name} ({school.id})
              </span>
              <span className="block slds-text-3 text-[var(--slds-g-color-text-weak)]">{note}</span>
            </span>
            <Badge variant={ready ? "success" : "warning"}>
              {ready ? "Ready" : "Setup incomplete"}
            </Badge>
          </label>
        </Card>
      </li>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{active.length > 0 ? "Link another school" : "Link schools"}</DialogTitle>
          <DialogDescription>Select one or more schools.</DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-5 max-md:max-h-none">
          {read.status === "error" && <FieldError role="alert">{read.message}</FieldError>}
          {connected.length > 0 && (
            <section aria-label={`Already connected to ${youthFirstName}`} className="space-y-2">
              <h3 className={SECTION}>Already connected to {youthFirstName}</h3>
              <ul className="space-y-2">{connected.map(card)}</ul>
            </section>
          )}
          <section aria-label="Any other school in the system" className="space-y-2">
            <h3 className={SECTION}>Any other school in the system</h3>
            <Input
              size="md"
              aria-label="Search schools by name or ID"
              placeholder="Search by school name or ID"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {others.length > 0 ? (
              <ul className="space-y-2">{others.map(card)}</ul>
            ) : query.trim() ? (
              <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">No schools found.</p>
            ) : null}
          </section>
          <Alert variant="success">
            <AlertDescription>
              <p>
                Each selected school will create a relationship with a{" "}
                <strong>start date of today ({formatIsoMdy(todayIso())})</strong>. You can select more
                than one.
              </p>
            </AlertDescription>
          </Alert>
          <FieldError role="alert">{error}</FieldError>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={link} disabled={n === 0 || read.status !== "ok"}>
            {`Link ${n} school${n === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

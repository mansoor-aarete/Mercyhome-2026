// School not ready (US 20580 Part A, Screens 04 + 05): the linked school has
// no term yet. Staff choose one person to notify; after Notify the picker is
// replaced by "Notified {Name} on {MM/DD/YYYY}". The same request (school +
// missing term) can't be sent twice. PROTOTYPE: nothing is sent — the store
// records who/when and the message text. The picker is shared with Part B's
// level warning (NotifyPicker).

import { AlertTriangle } from "@/app/lib/lucide-icons"
import { Alert, AlertDescription } from "../../ui/alert"
import { type SchoolNotice } from "../../../data/youthSchoolStore"
import { NotifyPicker } from "./NotifyPicker"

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
  const firstName = youthName.split(" ")[0] || youthName

  return (
    <Alert variant="warning" role="status">
      <AlertTriangle aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-80">
          <strong>{schoolName} has no term yet.</strong> {firstName} is linked and will be enrolled
          automatically once a term is added. Choose who to notify.
        </p>
        <NotifyPicker
          youthId={youthId}
          youthName={youthName}
          schoolId={schoolId}
          missing="term"
          notice={notice}
          readOnly={readOnly}
          ariaLabel={`Choose who to notify about ${schoolName}`}
          successMessage={(name) => `${name} notified. We will let you know when the term is added.`}
        />
      </AlertDescription>
    </Alert>
  )
}

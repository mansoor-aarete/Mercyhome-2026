// Community Care → Readmissions (US 20445). Every Former Resident
// Re-Admittance Request of every Community Care Member who has one (Drafts
// only for their author), in the same card + search + table + paging
// layout as Community Care → Transitioning. The "Viewing as" switch sits in
// the page header (CommunityCarePage), like My Members' Viewing select.

import {
  ReadmissionRequestsTable,
  type ReadmissionRole,
} from "../admissions/ReadmissionRequestsTable"

export function CommunityCareReadmissions({
  role,
}: {
  role: ReadmissionRole
}) {
  return <ReadmissionRequestsTable role={role} />
}

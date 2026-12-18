// Send for Attestation (US 20579): who a document goes to.
//
// Auto-filled ("Required Signatories"): the youth + every ACTIVE
// Parent/Guardian from the youth's Relationships (the existing
// getParentGuardianRelationships rule: Mother, Father, Adoptive Mother,
// Adoptive Father, Guardian). Staff can untick any of them, or add another
// person from the youth's other ACTIVE relationships as a Parent/Guardian.
// Nobody is invented: every recipient is the youth or a relationship row.

import type { AttestationRecipient } from "../data/attestationRequestStore"
import {
  getParentGuardianRelationships,
  getYouthRelationships,
  type YouthRelationship,
} from "../data/mockYouthProgramData"
import { resolveYouthConstituent } from "./youthIdentity"

export type AttestationPerson = Pick<
  AttestationRecipient,
  "constituentId" | "name" | "role"
>

const fromRelationship = (r: YouthRelationship): AttestationPerson => ({
  constituentId: r.constituentId,
  name: `${r.firstName} ${r.lastName}`.trim(),
  role: "Parent/Guardian",
})

/** The youth + their active parents/guardians (auto-filled, in that order). */
export function requiredSignatories(
  youthId: string,
  youthName?: string,
): AttestationPerson[] {
  const youth = resolveYouthConstituent(youthId)
  const name = youth?.name ?? youthName ?? ""
  return [
    ...(name ? [{ constituentId: youthId, name, role: "Youth" as const }] : []),
    ...getParentGuardianRelationships(youthId).map(fromRelationship),
  ]
}

/** Other active relationships staff can add as a Parent/Guardian. */
export function additionalSignatoryOptions(youthId: string): AttestationPerson[] {
  const required = new Set(
    getParentGuardianRelationships(youthId).map((r) => r.constituentId),
  )
  return getYouthRelationships()
    .filter((r) => r.youthId === youthId && r.active && !required.has(r.constituentId))
    .map(fromRelationship)
}

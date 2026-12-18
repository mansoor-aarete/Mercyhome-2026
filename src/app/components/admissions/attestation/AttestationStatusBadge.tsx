// Send for Attestation (US 20579): the Attestation Status, shown the same
// way on the Documents Checklist and the youth's Documents tab. Separate
// from the document's own status. Not Sent is plain text; every other
// status is a Badge that opens Attestation Details when `onOpen` is given.

import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import type { AttestationStatus } from "../../../data/attestationRequestStore";

const VARIANT: Record<
  Exclude<AttestationStatus, "Not Sent">,
  "warning" | "info" | "success" | "neutral"
> = {
  "Pending Attestation": "warning",
  "Partially Attested": "info",
  Attested: "success",
  Cancelled: "neutral",
};

export function AttestationStatusBadge({
  status,
  documentName,
  onOpen,
}: {
  status: AttestationStatus;
  /** For the button's accessible name. */
  documentName?: string;
  /** Opens Attestation Details (only offered once a request exists). */
  onOpen?: () => void;
}) {
  if (status === "Not Sent")
    return (
      <span className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
        Not Sent
      </span>
    );
  const badge = (
    <Badge variant={VARIANT[status]} bordered>
      {status}
    </Badge>
  );
  if (!onOpen) return badge;
  return (
    <Button
      type="button"
      variant="link"
      size="inline"
      className="max-md:min-h-11"
      aria-label={`${status}: Attestation Details${documentName ? ` for ${documentName}` : ""}`}
      onClick={onOpen}
    >
      {badge}
    </Button>
  );
}

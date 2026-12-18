// Send for Attestation (US 20579, FR6–FR8): "Attestation Details". One
// shared modal for the Documents Checklist and the youth's Documents tab:
// the document's current request (each signatory's status and date), the
// Attestation History (every request, newest first) and "Resend Attestation
// Request" to the people who have not attested yet. PROTOTYPE: resending
// only records the resend; nobody is contacted.

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../ui/alert-dialog";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { FieldError } from "../../ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { useIsMobile } from "../../ui/use-mobile";
import {
  MobileCardList,
  MobileRecordCard,
} from "../../pages/CommunityCareMobileList";
import {
  completionDate,
  deriveAttestationStatus,
  formatAttestationTime,
  pendingRecipients,
  requestsForDocument,
  resendAttestation,
  resendDates,
  useAttestationRequests,
  type AttestationRequest,
} from "../../../data/attestationRequestStore";
import { AttestationStatusBadge } from "./AttestationStatusBadge";

const LABEL = "slds-form-label text-[var(--slds-g-color-text-weak)]";
const HEADING = "slds-text-4 font-semibold text-[var(--slds-g-color-text-default)]";

const recipientList = (r: AttestationRequest) =>
  r.recipients.map((x) => `${x.name} (${x.role})`).join(", ");

const resendList = (r: AttestationRequest) =>
  resendDates(r).map(formatAttestationTime).join(", ") || "—";

export function AttestationDetailsDialog({
  youthId,
  youthName,
  documentKey,
  documentName,
  onClose,
}: {
  youthId: string;
  youthName: string;
  documentKey: string;
  documentName: string;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const read = useAttestationRequests();
  const history =
    read.status === "ok" ? requestsForDocument(read.requests, youthId, documentKey) : [];
  const current = history[0];
  const status = deriveAttestationStatus(current);
  const pending = current && current.status === "Active" ? pendingRecipients(current) : [];
  const [confirmOpen, setConfirmOpen] = useState(false);

  const resend = () => {
    if (!current) return false;
    const result = resendAttestation(current.id);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    toast.success("Attestation request has been resent successfully.");
    return true;
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>Attestation Details</DialogTitle>
            <DialogDescription>{documentName}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            {read.status === "error" && (
              <FieldError role="alert">{read.message}</FieldError>
            )}
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-2">
              <div>
                <dt className={LABEL}>Document Name</dt>
                <dd className="slds-text-4 font-medium break-words">{documentName}</dd>
              </div>
              <div>
                <dt className={LABEL}>Youth Name</dt>
                <dd className="slds-text-4">{youthName}</dd>
              </div>
              <div>
                <dt className={LABEL}>Date Sent</dt>
                <dd className="slds-text-4">
                  {current ? formatAttestationTime(current.sentAt) : "—"}
                </dd>
              </div>
              <div>
                <dt className={LABEL}>Overall Attestation Status</dt>
                <dd>
                  <AttestationStatusBadge status={status} />
                </dd>
              </div>
            </dl>

            <section aria-labelledby="attestation-signatories" className="space-y-2">
              <h3 id="attestation-signatories" className={HEADING}>
                Required Signatories
              </h3>
              {!current ? (
                <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">—</p>
              ) : isMobile ? (
                <MobileCardList label="Required Signatories">
                  {current.recipients.map((r) => (
                    <MobileRecordCard
                      key={r.constituentId}
                      title={r.name}
                      fields={[
                        ["Role", r.role],
                        [
                          "Status",
                          <Badge variant={r.status === "Attested" ? "success" : "warning"} bordered>
                            {r.status}
                          </Badge>,
                        ],
                        ["Date Attested", formatAttestationTime(r.attestedAt) || "—"],
                      ]}
                    />
                  ))}
                </MobileCardList>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead variant="slds">Name</TableHead>
                      <TableHead variant="slds">Role</TableHead>
                      <TableHead variant="slds">Status</TableHead>
                      <TableHead variant="slds">Date Attested</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {current.recipients.map((r) => (
                      <TableRow key={r.constituentId}>
                        <TableCell wrap>{r.name}</TableCell>
                        <TableCell>{r.role}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === "Attested" ? "success" : "warning"} bordered>
                            {r.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatAttestationTime(r.attestedAt) || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            <section aria-labelledby="attestation-history" className="space-y-2">
              <h3 id="attestation-history" className={HEADING}>
                Attestation History
              </h3>
              {history.length === 0 ? (
                <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">—</p>
              ) : isMobile ? (
                <MobileCardList label="Attestation History">
                  {history.map((r) => (
                    <MobileRecordCard
                      key={r.id}
                      title={formatAttestationTime(r.sentAt)}
                      badges={<AttestationStatusBadge status={deriveAttestationStatus(r)} />}
                      fields={[
                        ["Sent By", r.sentBy],
                        ["Recipients", recipientList(r)],
                      ]}
                      moreFields={[
                        ["Completion Date", formatAttestationTime(completionDate(r)) || "—"],
                        ["Resend Date(s)", resendList(r)],
                      ]}
                    />
                  ))}
                </MobileCardList>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead variant="slds">Date Sent</TableHead>
                      <TableHead variant="slds">Sent By</TableHead>
                      <TableHead variant="slds">Recipients</TableHead>
                      <TableHead variant="slds">Status</TableHead>
                      <TableHead variant="slds">Completion Date</TableHead>
                      <TableHead variant="slds">Resend Date(s)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((r) => (
                      <TableRow key={r.id} data-request-id={r.id}>
                        <TableCell>{formatAttestationTime(r.sentAt)}</TableCell>
                        <TableCell>{r.sentBy}</TableCell>
                        <TableCell wrap>{recipientList(r)}</TableCell>
                        <TableCell>
                          <AttestationStatusBadge status={deriveAttestationStatus(r)} />
                        </TableCell>
                        <TableCell>{formatAttestationTime(completionDate(r)) || "—"}</TableCell>
                        <TableCell wrap>{resendList(r)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {pending.length > 0 && (
              <Button onClick={() => setConfirmOpen(true)}>
                Resend Attestation Request
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resend Attestation Request</AlertDialogTitle>
            <AlertDialogDescription>
              Resend to: {pending.map((r) => `${r.name} (${r.role})`).join(", ")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Not saved: keep the confirmation open to retry.
                if (!resend()) e.preventDefault();
              }}
            >
              Resend Attestation Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

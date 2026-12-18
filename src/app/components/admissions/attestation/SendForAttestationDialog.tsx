// Send for Attestation (US 20579, FR4): "Send Documents for Attestation".
// One shared modal for the Documents Checklist (single and bulk) and the
// youth's Documents tab. One block per document: the predefined document
// (nothing is uploaded), the youth, the auto-filled Required Signatories and
// the editable Recipient Selection. PROTOTYPE: sending only saves the
// request in the attestation store; nobody is contacted.

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Card, CardContent } from "../../ui/card";
import { Checkbox } from "../../ui/checkbox";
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
import { MultiSelect } from "../../ui/multi-select";
import {
  documentAttestationStatus,
  SELECT_RECIPIENT_MESSAGE,
  sendForAttestation,
  useAttestationRequests,
} from "../../../data/attestationRequestStore";
import {
  additionalSignatoryOptions,
  requiredSignatories,
  type AttestationPerson,
} from "../../../lib/attestationRecipients";
import { AttestationStatusBadge } from "./AttestationStatusBadge";

export interface AttestationDocumentRef {
  documentKey: string;
  documentName: string;
  documentType: string;
}

const LABEL = "slds-form-label text-[var(--slds-g-color-text-weak)]";

export function SendForAttestationDialog({
  youthId,
  youthName,
  documents,
  onClose,
  onSent,
}: {
  youthId: string;
  youthName: string;
  documents: AttestationDocumentRef[];
  onClose: () => void;
  onSent?: () => void;
}) {
  const read = useAttestationRequests();
  const requests = read.status === "ok" ? read.requests : [];
  const required = useMemo(
    () => requiredSignatories(youthId, youthName),
    [youthId, youthName],
  );
  const extras = useMemo(() => additionalSignatoryOptions(youthId), [youthId]);
  const people = useMemo(
    () => new Map([...required, ...extras].map((p) => [p.constituentId, p])),
    [required, extras],
  );

  // Per document: who is ticked, and which extra people were added.
  const [selected, setSelected] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      documents.map((d) => [d.documentKey, required.map((p) => p.constituentId)]),
    ),
  );
  const [added, setAdded] = useState<Record<string, string[]>>({});

  const selectedFor = (key: string) => selected[key] ?? [];
  const emptyDocs = documents.filter((d) => selectedFor(d.documentKey).length === 0);
  const blocked = emptyDocs.length > 0 || read.status !== "ok";

  const toggle = (key: string, id: string, on: boolean) =>
    setSelected((s) => {
      const current = s[key] ?? [];
      return {
        ...s,
        [key]: on ? [...current.filter((x) => x !== id), id] : current.filter((x) => x !== id),
      };
    });

  const setExtras = (key: string, next: string[]) => {
    const before = added[key] ?? [];
    setAdded((a) => ({ ...a, [key]: next }));
    setSelected((s) => {
      const current = s[key] ?? [];
      const removed = before.filter((id) => !next.includes(id));
      const fresh = next.filter((id) => !before.includes(id));
      return {
        ...s,
        [key]: [...current.filter((id) => !removed.includes(id)), ...fresh],
      };
    });
  };

  const send = () => {
    if (blocked) return;
    const result = sendForAttestation({
      youthId,
      documents: documents.map((d) => ({
        ...d,
        recipients: selectedFor(d.documentKey)
          .map((id) => people.get(id))
          .filter((p): p is AttestationPerson => !!p),
      })),
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      documents.length === 1
        ? "Document sent for attestation."
        : "Documents sent for attestation.",
    );
    onSent?.();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Send Documents for Attestation</DialogTitle>
          <DialogDescription>{youthName}</DialogDescription>
        </DialogHeader>
        <DialogBody className="max-h-[65vh] overflow-y-auto space-y-3 max-md:max-h-none">
          {read.status === "error" && (
            <FieldError role="alert">{read.message}</FieldError>
          )}
          {documents.map((doc) => {
            const status = documentAttestationStatus(requests, youthId, doc.documentKey);
            const candidates = [
              ...required,
              ...(added[doc.documentKey] ?? [])
                .map((id) => people.get(id))
                .filter((p): p is AttestationPerson => !!p),
            ];
            const errorId = `attestation-recipients-${doc.documentKey}-error`;
            const empty = selectedFor(doc.documentKey).length === 0;
            return (
              <Card
                key={doc.documentKey}
                variant="section"
                aria-label={doc.documentName}
              >
                <CardContent size="sm" className="space-y-3">
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-2">
                    <div>
                      <dt className={LABEL}>Document Name</dt>
                      <dd className="slds-text-4 font-medium break-words">{doc.documentName}</dd>
                    </div>
                    <div>
                      <dt className={LABEL}>Document Type</dt>
                      <dd className="slds-text-4">{doc.documentType}</dd>
                    </div>
                    <div>
                      <dt className={LABEL}>Youth</dt>
                      <dd className="slds-text-4">{youthName}</dd>
                    </div>
                    <div>
                      <dt className={LABEL}>Attestation Status</dt>
                      <dd>
                        <AttestationStatusBadge status={status} />
                      </dd>
                    </div>
                    <div className="md:col-span-2">
                      <dt className={LABEL}>Required Signatories</dt>
                      <dd className="slds-text-4 break-words">
                        {required.map((p) => `${p.name} (${p.role})`).join(", ") || "—"}
                      </dd>
                    </div>
                  </dl>
                  {status !== "Not Sent" && status !== "Cancelled" && (
                    <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
                      A new request will be sent; completed attestations are kept.
                    </p>
                  )}
                  <fieldset
                    aria-describedby={empty ? errorId : undefined}
                    aria-invalid={empty || undefined}
                  >
                    <legend className={LABEL}>Recipient Selection</legend>
                    <ul className="mt-1 space-y-1">
                      {candidates.map((p) => {
                        const id = `attestation-${doc.documentKey}-${p.constituentId}`;
                        return (
                          <li key={p.constituentId} className="flex items-center gap-2 max-md:min-h-11">
                            <Checkbox
                              id={id}
                              checked={selectedFor(doc.documentKey).includes(p.constituentId)}
                              onCheckedChange={(v) => toggle(doc.documentKey, p.constituentId, v === true)}
                            />
                            <label htmlFor={id} className="slds-text-4 cursor-pointer">
                              {p.name}
                            </label>
                            <Badge variant={p.role === "Youth" ? "info" : "neutral"}>
                              {p.role}
                            </Badge>
                          </li>
                        );
                      })}
                    </ul>
                    {extras.length > 0 && (
                      <div className="mt-2">
                        <MultiSelect
                          aria-label={`Recipient Selection: add a parent/guardian for ${doc.documentName}`}
                          value={added[doc.documentKey] ?? []}
                          onValueChange={(next) => setExtras(doc.documentKey, next)}
                          options={extras.map((p) => p.constituentId)}
                          getOptionLabel={(id) => people.get(id)?.name ?? id}
                          showSelected={false}
                        />
                      </div>
                    )}
                    <FieldError id={errorId} role="alert">
                      {empty ? SELECT_RECIPIENT_MESSAGE : null}
                    </FieldError>
                  </fieldset>
                </CardContent>
              </Card>
            );
          })}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} disabled={blocked}>
            Send for Attestation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

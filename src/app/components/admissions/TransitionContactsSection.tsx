import { useState } from "react";
import { Pencil, Plus, Trash2 } from "@/app/lib/lucide-icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { MultiSelect } from "../ui/multi-select";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { SearchableSelect } from "../ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Textarea } from "../ui/textarea";
import { DIALOG_PHONE_FULL_SCREEN } from "../ui/dialog";
import {
  MobileCardList,
  MobileRecordCard,
} from "../pages/CommunityCareMobileList";
import type { TransitionContact } from "../../data/transitionSummaryStore";
import {
  constituentContactInfo,
  contactConstituentOptions,
} from "../../data/transitionSummaryDetailsSources";

// Internal Transition Summary → Details → Contacts (US 20101).
// Fully controlled: the contact list and the open Add/Modify form live in
// the summary editor's draft, so nothing here writes to the store, and an
// unfinished form counts as an unsaved change for navigation protection.
//
// US 20531: the External Summary tab reuses it as "Key Contacts" through
// the optional `keyContacts` prop — Add / Modify / Multiple links, the
// constituent's Phone / Email / Address read-only from the profile (with
// Add Phone / Add Email / Add Address when one is missing), Non-Constituent
// needs a phone or email, Apply / Remove (confirmed) / Cancel, and phone
// cards. Without the prop Internal renders and validates exactly as before.

// Same email-format convention as the Contact and Employment forms.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactFormErrors {
  constituentId?: string;
  name?: string;
  email?: string;
  /** US 20531 (Key Contacts): Non-Constituent needs a phone or email. */
  phoneOrEmail?: string;
}

export const PHONE_OR_EMAIL_MESSAGE = "Enter a phone or email.";

export interface ContactFormState {
  /** "multiple" (US 20531, Key Contacts only): pick several constituents. */
  mode: "add" | "modify" | "multiple";
  /** "multiple": the chosen Constituent IDs (as strings). */
  selectedIds?: string[];
  /** The row as it was when the dialog opened (Modify) or a blank row. */
  initial: TransitionContact;
  value: TransitionContact;
  errors: ContactFormErrors;
}

export function newContactId(): string {
  return `TC-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

const blankContact = (
  id: string,
  kind: TransitionContact["kind"],
): TransitionContact => ({
  id,
  kind,
  name: "",
  phone: "",
  email: "",
  address: "",
  description: "",
});

export function newContactForm(): ContactFormState {
  const initial = blankContact(newContactId(), "Constituent");
  return { mode: "add", initial, value: initial, errors: {} };
}

export function modifyContactForm(
  c: TransitionContact,
): ContactFormState {
  return { mode: "modify", initial: c, value: c, errors: {} };
}

export const contactFormDirty = (f: ContactFormState | null) =>
  !!f &&
  (JSON.stringify(f.value) !== JSON.stringify(f.initial) ||
    !!f.selectedIds?.length);

/** US 20531: the Multiple popup — nothing chosen yet. */
export function multipleContactForm(): ContactFormState {
  const initial = blankContact(newContactId(), "Constituent");
  return { mode: "multiple", initial, value: initial, selectedIds: [], errors: {} };
}

/** US 20531 (Multiple): one Constituent row per person, Phone / Email /
 *  Address filled from their profile. */
export function contactsFromConstituents(
  ids: number[],
): TransitionContact[] {
  return ids.map((id) => {
    const info = constituentContactInfo(id);
    return {
      ...blankContact(newContactId(), "Constituent"),
      constituentId: id,
      name: info.name,
      phone: info.phone,
      email: info.email,
      address: info.address,
    };
  });
}

const isAvailable = (id: number | undefined) =>
  id !== undefined &&
  contactConstituentOptions().some((o) => o.id === id);

/** Trimmed contact, or errors. A linked constituent that is no longer
 *  available may stay linked only if it was already saved on this row. */
export function validateContact(
  f: ContactFormState,
  /** US 20531 (Key Contacts): Non-Constituent needs a phone or email. */
  opts: { requirePhoneOrEmail?: boolean } = {},
):
  | { contact: TransitionContact }
  | { errors: ContactFormErrors } {
  const v = f.value;
  const c: TransitionContact = {
    ...v,
    name: v.name.trim(),
    phone: v.phone.trim(),
    email: v.email.trim(),
    address: v.address.trim(),
    description: v.description.trim(),
  };
  const errors: ContactFormErrors = {};
  if (v.kind === "Constituent") {
    if (v.constituentId === undefined)
      errors.constituentId = "Select a constituent.";
    else if (
      !isAvailable(v.constituentId) &&
      v.constituentId !== f.initial.constituentId
    )
      errors.constituentId = "Select an available constituent.";
  } else if (!c.name) errors.name = "Enter a name.";
  if (
    opts.requirePhoneOrEmail &&
    v.kind === "Non-Constituent" &&
    !c.phone &&
    !c.email
  )
    errors.phoneOrEmail = PHONE_OR_EMAIL_MESSAGE;
  if (c.email && !EMAIL_RE.test(c.email))
    errors.email = "Enter a valid email address.";
  return Object.keys(errors).length
    ? { errors }
    : { contact: c };
}

function personPlace(c: TransitionContact): string {
  if (c.kind === "Constituent" && !isAvailable(c.constituentId))
    return `${c.name || "Constituent"} (no longer available)`;
  return c.name;
}

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p
      id={id}
      role="alert"
      className="slds-text-3 text-destructive"
    >
      {msg}
    </p>
  ) : null;
}

/** US 20531: the External Summary tab's Key Contacts behaviour. */
export interface KeyContactsOptions {
  /** Section title ("Key Contacts"). */
  title: string;
  /** Multiple → Apply: one row per chosen constituent. */
  onApplyMany: (cs: TransitionContact[]) => void;
  /** Remove (after confirmation) a saved-in-draft row. */
  onRemove: (id: string) => void;
  /** Add Phone / Add Email / Add Address for the chosen constituent. */
  onAddContactInfo: (
    constituentId: number,
    field: "phone" | "email" | "address",
  ) => void;
  /** Hides the popup (form kept) while the profile modal is open. */
  suspended?: boolean;
  /** Cards instead of the table (pass useIsMobile()). */
  phoneCards?: boolean;
}

const ADD_INFO_LABEL = {
  phone: "Add Phone",
  email: "Add Email",
  address: "Add Address",
} as const;

export function TransitionContactsSection({
  contacts,
  readOnly,
  form,
  onFormChange,
  onApply,
  keyContacts,
}: {
  contacts: TransitionContact[];
  readOnly: boolean;
  form: ContactFormState | null;
  onFormChange: (f: ContactFormState | null) => void;
  /** Adds or replaces (by id) the validated row in the summary draft. */
  onApply: (c: TransitionContact) => void;
  /** US 20531 (optional): Key Contacts mode for the External summary. */
  keyContacts?: KeyContactsOptions;
}) {
  const kc = keyContacts;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TransitionContact | null>(null);
  const selected = contacts.find((c) => c.id === selectedId) ?? null;
  const headingId = kc ? "ets-key-contacts-heading" : "its-contacts-heading";
  const options = contactConstituentOptions();
  const v = form?.value;
  const set = (patch: Partial<TransitionContact>) =>
    form &&
    onFormChange({
      ...form,
      value: { ...form.value, ...patch },
      errors: {},
    });

  // A different identity never inherits the previous person's details.
  const changeKind = (kind: TransitionContact["kind"]) =>
    form &&
    onFormChange({
      ...form,
      value: blankContact(form.value.id, kind),
      errors: {},
    });
  const selectConstituent = (raw: string) => {
    if (!form) return;
    const id = Number(raw);
    const info = constituentContactInfo(id);
    onFormChange({
      ...form,
      value: {
        ...blankContact(form.value.id, "Constituent"),
        constituentId: id,
        name: info.name,
        phone: info.phone,
        email: info.email,
        address: info.address,
      },
      errors: {},
    });
  };
  const apply = () => {
    if (!form) return;
    if (form.mode === "multiple") {
      const ids = (form.selectedIds ?? []).map(Number);
      if (!ids.length) {
        onFormChange({
          ...form,
          errors: { constituentId: "Select a constituent." },
        });
        return;
      }
      kc?.onApplyMany(contactsFromConstituents(ids));
      onFormChange(null);
      return;
    }
    const r = validateContact(form, {
      requirePhoneOrEmail: !!kc,
    });
    if ("errors" in r)
      onFormChange({ ...form, errors: r.errors });
    else {
      onApply(r.contact);
      onFormChange(null);
    }
  };

  const selectorOptions = [
    ...(v?.constituentId !== undefined &&
    !isAvailable(v.constituentId)
      ? [
          {
            value: String(v.constituentId),
            label: `${v.name || "Constituent"} (no longer available)`,
          },
        ]
      : []),
    ...options.map((o) => ({
      value: String(o.id),
      label: o.label,
    })),
  ];
  const e = form?.errors ?? {};
  // Key Contacts: a constituent's Phone / Email / Address come from their
  // profile (read-only here); a missing one gets Add Phone / Email /
  // Address, which opens the Contact screen's modal for that constituent.
  const profileValues = !!kc && v?.kind === "Constituent";
  const addInfo = (field: "phone" | "email" | "address") =>
    kc &&
    v?.kind === "Constituent" &&
    v.constituentId !== undefined &&
    !v[field] ? (
      <Button
        type="button"
        variant="link"
        size="sm"
        className="px-0 h-auto"
        onClick={() => kc.onAddContactInfo(v.constituentId!, field)}
      >
        <Plus />
        {ADD_INFO_LABEL[field]}
      </Button>
    ) : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 max-md:flex-wrap">
        <h5
          id={headingId}
          className="slds-text-4 font-semibold text-[var(--slds-g-color-text-default)]"
        >
          {kc ? kc.title : "Contacts"}
        </h5>
        {!readOnly && kc && (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost-primary"
              size="sm"
              className={kc.phoneCards ? "h-11" : undefined}
              onClick={() => onFormChange(newContactForm())}
            >
              <Plus />
              Add
            </Button>
            {!kc.phoneCards && (
              <Button
                type="button"
                variant="ghost-primary"
                size="sm"
                disabled={!selected}
                onClick={() =>
                  selected && onFormChange(modifyContactForm(selected))
                }
              >
                <Pencil />
                Modify
              </Button>
            )}
            <Button
              type="button"
              variant="ghost-primary"
              size="sm"
              className={kc.phoneCards ? "h-11" : undefined}
              onClick={() => onFormChange(multipleContactForm())}
            >
              <Plus />
              Multiple
            </Button>
          </div>
        )}
        {!readOnly && !kc && (
          <Button
            type="button"
            variant="outline-primary"
            size="sm"
            onClick={() => onFormChange(newContactForm())}
          >
            <Plus />
            Add Contact
          </Button>
        )}
      </div>
      <Card variant="container">
        {kc?.phoneCards ? (
          contacts.length === 0 ? (
            <p className="p-4 slds-text-4 text-[var(--slds-g-color-text-weak)]">
              No contacts added.
            </p>
          ) : (
            <MobileCardList label={kc.title}>
              {contacts.map((c) => (
                <MobileRecordCard
                  key={c.id}
                  title={personPlace(c) || "—"}
                  fields={[
                    ["Phone", c.phone || "—"],
                    ["Email", c.email || "—"],
                    ["Address", c.address || "—"],
                    [
                      "Description",
                      <span className="whitespace-pre-wrap">
                        {c.description || "—"}
                      </span>,
                    ],
                  ]}
                  menuLabel={`contact ${personPlace(c) || c.id}`}
                  menu={
                    readOnly
                      ? undefined
                      : [
                          {
                            label: "Modify",
                            icon: <Pencil aria-hidden="true" />,
                            onSelect: () =>
                              onFormChange(modifyContactForm(c)),
                          },
                          {
                            label: "Remove",
                            icon: <Trash2 aria-hidden="true" />,
                            onSelect: () => setRemoving(c),
                            destructive: true,
                          },
                        ]
                  }
                />
              ))}
            </MobileCardList>
          )
        ) : (
        <Table aria-labelledby={headingId}>
          <TableHeader>
            <TableRow hoverable={false}>
              {[
                "Person/Place",
                "Phone",
                "Email",
                "Address",
                "Description",
              ].map((h) => (
                <TableHead key={h} variant="slds">
                  {h}
                </TableHead>
              ))}
              {!readOnly && (
                <TableHead variant="slds">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.length === 0 && (
              <TableRow hoverable={false}>
                <TableCell
                  tone="muted"
                  colSpan={readOnly ? 5 : 6}
                >
                  No contacts added.
                </TableCell>
              </TableRow>
            )}
            {contacts.map((c) => (
              <TableRow
                key={c.id}
                {...(kc && !readOnly
                  ? {
                      // Key Contacts: a clicked row is the one Modify opens.
                      "data-state":
                        c.id === selectedId ? "selected" : undefined,
                      "aria-selected": c.id === selectedId,
                      className: "cursor-pointer",
                      onClick: () => setSelectedId(c.id),
                    }
                  : {})}
              >
                <TableCell wrap>
                  {personPlace(c) || "—"}
                </TableCell>
                <TableCell>{c.phone || "—"}</TableCell>
                <TableCell wrap>{c.email || "—"}</TableCell>
                <TableCell wrap>{c.address || "—"}</TableCell>
                <TableCell wrap>
                  <span className="whitespace-pre-wrap">
                    {c.description || "—"}
                  </span>
                </TableCell>
                {!readOnly && (
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost-primary"
                      size="icon-xs"
                      aria-label={`Modify contact ${personPlace(c) || c.id}`}
                      onClick={() =>
                        onFormChange(modifyContactForm(c))
                      }
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        )}
      </Card>

      <Dialog
        open={!!form && !readOnly && !kc?.suspended}
        onOpenChange={(o) => !o && onFormChange(null)}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {form?.mode === "modify"
                ? "Modify Contact"
                : "Add Contact"}
            </DialogTitle>
            <DialogDescription>
              Contact details are saved with this summary when
              you save it. Changes here don't update the
              constituent's record.
            </DialogDescription>
          </DialogHeader>
          {v && form?.mode === "multiple" && (
            <DialogBody className="space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="ets-contact-multiple"
                  className="slds-form-label"
                >
                  Constituent
                </Label>
                <MultiSelect
                  id="ets-contact-multiple"
                  value={form.selectedIds ?? []}
                  onValueChange={(ids) =>
                    onFormChange({ ...form, selectedIds: ids, errors: {} })
                  }
                  options={options.map((o) => String(o.id))}
                  getOptionLabel={(id) =>
                    options.find((o) => String(o.id) === id)?.label ?? id
                  }
                  placeholder="Select a constituent"
                />
                <FieldError
                  id="its-contact-constituent-error"
                  msg={e.constituentId}
                />
              </div>
            </DialogBody>
          )}
          {v && form?.mode !== "multiple" && (
            <DialogBody className="space-y-4">
              <RadioGroup
                aria-label="Contact type"
                value={v.kind}
                onValueChange={(k) =>
                  changeKind(k as TransitionContact["kind"])
                }
              >
                {(
                  ["Constituent", "Non-Constituent"] as const
                ).map((k) => (
                  <div
                    key={k}
                    className="flex items-center gap-2"
                  >
                    <RadioGroupItem
                      value={k}
                      id={`its-contact-kind-${k}`}
                    />
                    <Label htmlFor={`its-contact-kind-${k}`}>
                      {k}
                    </Label>
                  </div>
                ))}
              </RadioGroup>

              {v.kind === "Constituent" && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="its-contact-constituent"
                    className="slds-form-label"
                  >
                    Constituent
                  </Label>
                  <SearchableSelect
                    id="its-contact-constituent"
                    value={
                      v.constituentId === undefined
                        ? ""
                        : String(v.constituentId)
                    }
                    onValueChange={selectConstituent}
                    options={selectorOptions}
                    placeholder="Select a constituent"
                    searchPlaceholder="Search constituents…"
                    aria-invalid={
                      e.constituentId ? true : undefined
                    }
                    aria-describedby={
                      e.constituentId
                        ? "its-contact-constituent-error"
                        : undefined
                    }
                  />
                  <FieldError
                    id="its-contact-constituent-error"
                    msg={e.constituentId}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label
                  htmlFor="its-contact-name"
                  className="slds-form-label"
                >
                  Name
                </Label>
                <Input
                  id="its-contact-name"
                  value={v.name}
                  readOnly={v.kind === "Constituent"}
                  onChange={(ev) =>
                    set({ name: ev.target.value })
                  }
                  placeholder={
                    v.kind === "Constituent"
                      ? "Filled from the selected constituent"
                      : "Enter a name or place"
                  }
                  aria-invalid={e.name ? true : undefined}
                  aria-describedby={
                    e.name
                      ? "its-contact-name-error"
                      : undefined
                  }
                />
                <FieldError
                  id="its-contact-name-error"
                  msg={e.name}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="its-contact-phone"
                    className="slds-form-label"
                  >
                    Phone
                  </Label>
                  <Input
                    id="its-contact-phone"
                    type="tel"
                    value={v.phone}
                    readOnly={profileValues}
                    onChange={(ev) =>
                      set({ phone: ev.target.value })
                    }
                  />
                  {addInfo("phone")}
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="its-contact-email"
                    className="slds-form-label"
                  >
                    Email
                  </Label>
                  <Input
                    id="its-contact-email"
                    type="email"
                    value={v.email}
                    readOnly={profileValues}
                    onChange={(ev) =>
                      set({ email: ev.target.value })
                    }
                    aria-invalid={e.email ? true : undefined}
                    aria-describedby={
                      e.email
                        ? "its-contact-email-error"
                        : undefined
                    }
                  />
                  <FieldError
                    id="its-contact-email-error"
                    msg={e.email}
                  />
                  {addInfo("email")}
                </div>
              </div>
              <FieldError
                id="ets-contact-phone-email-error"
                msg={e.phoneOrEmail}
              />
              <div className="space-y-1.5">
                <Label
                  htmlFor="its-contact-address"
                  className="slds-form-label"
                >
                  Address
                </Label>
                <Input
                  id="its-contact-address"
                  value={v.address}
                  readOnly={profileValues}
                  onChange={(ev) =>
                    set({ address: ev.target.value })
                  }
                />
                {addInfo("address")}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="its-contact-description"
                  className="slds-form-label"
                >
                  Description
                </Label>
                <Textarea
                  id="its-contact-description"
                  value={v.description}
                  onChange={(ev) =>
                    set({ description: ev.target.value })
                  }
                />
              </div>
            </DialogBody>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onFormChange(null)}
            >
              Cancel
            </Button>
            {kc && form?.mode === "modify" && (
              <Button
                type="button"
                variant="outline-destructive"
                onClick={() => setRemoving(form.initial)}
              >
                <Trash2 />
                Remove
              </Button>
            )}
            <Button type="button" onClick={apply}>
              {kc
                ? "Apply"
                : form?.mode === "modify"
                  ? "Apply Changes"
                  : "Add Contact"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {kc && (
        <AlertDialog
          open={!!removing}
          onOpenChange={(o) => !o && setRemoving(null)}
        >
          <AlertDialogContent className={DIALOG_PHONE_FULL_SCREEN}>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this contact?</AlertDialogTitle>
              <AlertDialogDescription>
                {removing
                  ? `${personPlace(removing) || "This contact"} is removed from ${kc.title} when the summary is saved.`
                  : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="max-md:mt-auto">
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (!removing) return;
                  kc.onRemove(removing.id);
                  if (form?.initial.id === removing.id) onFormChange(null);
                  if (selectedId === removing.id) setSelectedId(null);
                  setRemoving(null);
                }}
              >
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
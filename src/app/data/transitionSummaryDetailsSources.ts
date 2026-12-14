// Read-only option and display sources for Internal Transition Summary →
// Details (US 20101). Everything resolves from the existing prototype data
// by stable ID; nothing here writes to those sources.
//
//   Associated Program: Youth → enrollments (current + ended) → program
//   Community Care Contact: CONSTITUENTS, Individual + "Community Care Staff"
//     role + Active (stored status and end-date status)
//   Youth Primary Contact: the youth's own CONSTITUENTS record (name, phone,
//     email) + the youth's own "Home" address from the youth-keyed address
//     data. There is no "primary" flag on addresses, so Home is used.
//
// US 20531: saveConstituentContactInfo is the one write — the Contact
// screen's Add Phone / Add Email / Add Address modals, opened from the
// External summary, save to those same profile values.

import {
  CONSTITUENTS,
  getConstituentStatus,
} from "./mockConstituents";
import { getProgramById } from "./mockProgramsData";
import {
  getYouthAddresses,
  getYouthProgramEnrollments,
  setYouthAddressesFor,
} from "./mockYouthProgramData";

export interface IdOption {
  id: number;
  label: string;
}

/** The youth's current and previous program associations, deduped by ID. */
export function youthProgramOptions(
  youthId: string,
): IdOption[] {
  const seen = new Map<number, IdOption>();
  for (const e of getYouthProgramEnrollments()) {
    if (
      String(e.constituentId) !== youthId ||
      seen.has(e.programId)
    )
      continue;
    const p = getProgramById(e.programId);
    if (p) seen.set(p.id, { id: p.id, label: p.name });
  }
  return [...seen.values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
}

/** Active Individual constituents with the Community Care Staff role. */
export function communityCareContactOptions(): IdOption[] {
  return CONSTITUENTS.filter(
    (c) =>
      c.type === "Individual" &&
      c.role === "Community Care Staff" &&
      c.status === "Active" &&
      getConstituentStatus(c) === "Active",
  )
    .map((c) => ({ id: c.id, label: c.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Display name for a saved program ID, even if no longer associated. */
export function programLabel(id: number): string | undefined {
  return getProgramById(id)?.name;
}

/** Display name for a saved constituent ID, even if no longer eligible. */
export function constituentLabel(
  id: number,
): string | undefined {
  return CONSTITUENTS.find((c) => c.id === id)?.name;
}

/** Constituents offered by the Contacts selector: every constituent record
 *  (no role filter is defined for summary contacts). */
export function contactConstituentOptions(): IdOption[] {
  return CONSTITUENTS.map((c) => ({
    id: c.id,
    label: c.name,
  })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Contact values available for a constituent: name, phone and email from
 *  its record; address only where the youth-keyed address data has a Home
 *  address. Missing values are "". */
export function constituentContactInfo(
  id: number,
): YouthPrimaryContact {
  return youthPrimaryContact(String(id));
}

export interface YouthPrimaryContact {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export function youthPrimaryContact(
  youthId: string,
): YouthPrimaryContact {
  const c = CONSTITUENTS.find((x) => String(x.id) === youthId);
  const home = getYouthAddresses(youthId).find(
    (a) => a.label === "Home",
  );
  return {
    name: c?.name ?? "",
    phone: c?.phone ?? "",
    email: c?.email ?? "",
    address: home?.line ?? "",
  };
}
/** One line, like the seeded Home addresses ("1418 W Elm St, Chicago, IL
 *  60622"), from the Contact screen's Add Address fields. */
export function addressLine(a: {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
}): string {
  const street = [a.line1, a.line2].map((x) => x?.trim()).filter(Boolean).join(" ");
  const stateZip = [a.state, a.zip].map((x) => x.trim()).filter(Boolean).join(" ");
  return [street, a.city.trim(), stateZip].filter(Boolean).join(", ");
}

/**
 * US 20531: saves a phone, email or address added through the Contact
 * screen's modals to the constituent's profile — the same values the
 * Youth Primary Contact grid and the Key Contacts fill-in read. The
 * prototype's constituent and address data live in memory (as on the
 * Contact screen itself), so the value lasts for the session. Returns
 * false for an unknown constituent.
 */
export function saveConstituentContactInfo(
  id: number,
  patch: { phone?: string; email?: string; address?: string },
): boolean {
  const c = CONSTITUENTS.find((x) => x.id === id);
  if (!c) return false;
  if (patch.phone !== undefined) c.phone = patch.phone;
  if (patch.email !== undefined) c.email = patch.email;
  if (patch.address !== undefined) {
    const key = String(id);
    const others = getYouthAddresses(key).filter((a) => a.label !== "Home");
    const home = getYouthAddresses(key).find((a) => a.label === "Home");
    setYouthAddressesFor(key, [
      { id: home?.id ?? `ya-${key}-home`, label: "Home", line: patch.address },
      ...others,
    ]);
  }
  return true;
}

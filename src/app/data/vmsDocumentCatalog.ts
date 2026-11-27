import type { CatalogEntry, DocumentType } from "./youthDocumentTypes";

// US 20372 VMS onboarding document catalog (Tutor, Friends First Mentor and
// Friends First Mentee), from "Tutor and Mentor Document Mapping.xlsx":
// - one row per sheet row, in sheet order (31 rows);
// - "FF Mentoring" in the sheet = "Friends First Mentoring";
// - trailing spaces in names are trimmed, otherwise names are exact;
// - the sheet has no renewal frequency, so every entry's renewal is
//   { kind: "unknown" } (same as the US 19679 rows). No expiration rules.
//
// Type + Name is the catalog key, so rows sharing it (Publicity Release:
// Tutor and Mentee) become ONE entry with merged programs / constituents.

export type VmsProgram = "Tutoring" | "Friends First Mentoring";
export type VmsConstituent = "Tutor" | "Mentor" | "Mentee";

export interface VmsDocumentRow {
  programs: readonly VmsProgram[];
  appliesTo: readonly VmsConstituent[];
  documentType: DocumentType;
  documentName: string;
  folder: string;
  requiresSignature: boolean;
  /** Blank form (template) link; absent when the sheet has none. */
  templateUrl?: string;
}

const TUT: VmsProgram = "Tutoring";
const FF: VmsProgram = "Friends First Mentoring";

const row = (
  programs: readonly VmsProgram[],
  appliesTo: readonly VmsConstituent[],
  documentType: DocumentType,
  documentName: string,
  folder: string,
  requiresSignature: boolean,
  templateUrl?: string,
): VmsDocumentRow => ({
  programs,
  appliesTo,
  documentType,
  documentName: documentName.trim(),
  folder,
  requiresSignature,
  ...(templateUrl ? { templateUrl } : {}),
});

const SP = "https://mercyhome.sharepoint.com/:w:/g/";

export const VMS_DOCUMENT_ROWS: readonly VmsDocumentRow[] = [
  row([FF], ["Mentor"], "Identification", "Driver’s License/State ID", "Compliance", false),
  row([FF], ["Mentor"], "Identification", "Fingerprint Receipt", "Compliance", false),
  row([FF], ["Mentor"], "Legal", "Proof of Auto Insurance", "Compliance", false),
  row([TUT, FF], ["Tutor", "Mentor"], "Training", "Virtual PGC Certificate", "Training", false),
  row([TUT, FF], ["Tutor", "Mentor"], "Training", "DCFS Training Certificate", "Training", false),
  row([FF], ["Mentor"], "Consent/Agreement", "Waiver for Psychological Screening Feedback", "Consent Forms", true, `${SP}IQAT5zsIU4p4RLcYRKHLv9vRAV_M5j6DciYS7QBxi2g9_5o`),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor Public Transit Agreement", "Consent Forms", true, `${SP}IQDLuFeeAvkrQr4XptPHtOaRAX_59tJF2WrQ4YhmYkha5Cg`),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor Consent to Background and Driving Check", "Consent Forms", true, `${SP}IQCxv8941KH_T6SGZ4bLxevhAR-fKP3KnWAKPWqqKp39tUk`),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor's Rights & Grievances", "Consent Forms", true, `${SP}IQAxv_3QkC25T5mC-82VF_4KAYMVvIwD95y1iWRbFV7LlE4`),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor's Agreement to Uphold Client Confidentiality", "Consent Forms", true, `${SP}IQC3Yn56vIkET5SSrkWmOW9vAfyhYs0G1tx8Yfhx7f3dT8c`),
  row([TUT], ["Tutor"], "Consent/Agreement", "Client Confidentiality Agreement", "Consent Forms", true),
  row([TUT], ["Tutor"], "Consent/Agreement", "Code of Ethics", "Consent Forms", true),
  row([TUT], ["Tutor"], "Consent/Agreement", "Publicity Release", "Consent Forms", true),
  row([FF], ["Mentee"], "Release of Information", "Authorization for the Release of Information - (CB)", "Releases of Information", true),
  row([FF], ["Mentee"], "Release of Information", "Authorization for the Release of Information - School (WB)", "Releases of Information", true),
  row([FF], ["Mentee"], "Release of Information", "Authorization for the Release of Information - Mentor (WB)", "Releases of Information", true),
  row([FF], ["Mentee"], "Release of Information", "Authorization for the Release of Information - School (SB)", "Releases of Information", true),
  row([FF], ["Mentee"], "Release of Information", "Authorization for the Release of Information - Mentor (SB)", "Releases of Information", true),
  row([FF], ["Mentee"], "Consent/Agreement", "Activity Release", "Consent Forms", true),
  row([FF], ["Mentee"], "Consent/Agreement", "Client Rights Informed Consent", "Consent Forms", true),
  row([FF], ["Mentee"], "Consent/Agreement", "Emergency Medical Consent", "Consent Forms", true),
  row([FF], ["Mentee"], "Identification", "Guardian Photo ID", "Identification Records", false),
  row([FF], ["Mentee"], "Identification", "Mentee Birth Certificate", "Identification Records", false),
  row([FF], ["Mentee"], "Treatment Planning", "Mentee Profile", "Treatment Planning", false),
  row([FF], ["Mentee"], "Consent/Agreement", "Publicity Release", "Consent Forms", true),
  row([FF], ["Mentee"], "Legal", "Verification of Legal Guardianship", "Legal Records", true),
  row([FF], ["Mentee"], "Consent/Agreement", "Mentee Virtual Contract", "Consent Forms", true),
  row([FF], ["Mentee"], "Consent/Agreement", "Mentee Phone Policy Form", "Consent Forms", true),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor Contract - Community Based", "Consent Forms", true, `${SP}IQCqi5IB7NXtRL-C12ZTtNVTAQypTcq8aB61krVb4uFarSc`),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor Contract - Work Based", "Consent Forms", true),
  row([FF], ["Mentor"], "Consent/Agreement", "Mentor Contract - School Based", "Consent Forms", true),
];

/** Catalog id prefix of every VMS entry. */
export const VMS_CATALOG_ID_PREFIX = "us20372-";

const slug = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const union = <T,>(a: readonly T[], b: readonly T[]): T[] => [
  ...a,
  ...b.filter((x) => !a.includes(x)),
];

/** One catalog entry per Type + Name (rows sharing it merged), in sheet
 *  order. Folder comes from the first row with that Type + Name. */
export function vmsCatalogEntries(): CatalogEntry[] {
  const byKey = new Map<string, CatalogEntry>();
  for (const r of VMS_DOCUMENT_ROWS) {
    const key = `${r.documentType}\u0000${r.documentName}`;
    const prev = byKey.get(key);
    if (prev) {
      byKey.set(key, {
        ...prev,
        programs: union(prev.programs ?? [], r.programs),
        appliesTo: union(prev.appliesTo ?? [], r.appliesTo),
        requiresSignature: !!prev.requiresSignature || r.requiresSignature,
        ...(prev.templateUrl || r.templateUrl
          ? { templateUrl: prev.templateUrl ?? r.templateUrl }
          : {}),
      });
      continue;
    }
    byKey.set(key, {
      id: `${VMS_CATALOG_ID_PREFIX}${slug(r.documentName)}`,
      documentType: r.documentType,
      documentName: r.documentName,
      folder: r.folder,
      renewal: { kind: "unknown" },
      programs: [...r.programs],
      appliesTo: [...r.appliesTo],
      requiresSignature: r.requiresSignature,
      ...(r.templateUrl ? { templateUrl: r.templateUrl } : {}),
    });
  }
  return [...byKey.values()];
}

/** True for a catalog entry that came from the VMS mapping. */
export function isVmsCatalogEntry(
  entry: CatalogEntry | null | undefined,
): entry is CatalogEntry {
  return !!entry && entry.id.startsWith(VMS_CATALOG_ID_PREFIX);
}

import type { YouthDocument } from "./youthDocumentTypes"
import { vmsCatalogEntries } from "./vmsDocumentCatalog"

// Sample Youth Documents for the prototype (US 18533). Used only when no
// document data has ever been saved (the storage key is absent); the first
// save writes them along with the change. They are Consent/Agreement records
// for youth active in Programs 1, 3 and 4, so the Program "Consents" section
// and each youth's Documents page have something to show.
//
// Names, folders and renewal rules come from the demo catalog
// (data/demo/youthDocumentFixtures.ts): "Demo Consent (annual)" expires one
// year after Date Executed; the US 19679 checklist consents have no renewal
// rule, so they have no Expiration Date. Dates are relative to today so the
// Expired / Expiring soon examples stay current.
//
// Sample metadata only: no file bytes are stored, so "View Document" reports
// the file as unavailable for these records.

const CONSENT = "Consent/Agreement"
const ANNUAL = {
  catalogEntryId: "demo-consent-annual",
  documentName: "Demo Consent (annual)",
  folder: "Demo Folder A",
}
const checklist = (id: string, documentName: string) => ({
  catalogEntryId: `us19679-${id}`,
  documentName,
  folder: "Consent Forms",
})

const pad = (n: number) => String(n).padStart(2, "0")
const iso = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysFrom = (base: Date, days: number) => {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d
}

interface SeedRow {
  youthId: string
  entry: { catalogEntryId: string; documentName: string; folder: string }
  /** Annual consents: Expiration Date as days from today. */
  expiresInDays?: number
  /** Checklist consents: Date Executed as days from today. */
  executedDaysAgo?: number
}

const ROWS: SeedRow[] = [
  // Program 1
  { youthId: "1", entry: ANNUAL, expiresInDays: -20 },
  {
    youthId: "1",
    entry: checklist(
      "consent-forms-1-yc-form-100-04-informed-consent-for-physical-and-mental-health-treatme",
      "YC-FORM-100.04 - Informed Consent for Physical and Mental Health Treatment",
    ),
    executedDaysAgo: 210,
  },
  {
    youthId: "1",
    entry: checklist(
      "consent-forms-12-yc-form-100-21-consent-to-text-and-email",
      "YC-FORM-100.21 - Consent to Text and Email",
    ),
    executedDaysAgo: 45,
  },
  { youthId: "2", entry: ANNUAL, expiresInDays: 12 },
  {
    youthId: "2",
    entry: checklist(
      "consent-forms-21-yc-form-100-06-emergency-medical-consent",
      "YC-FORM-100.06 - Emergency Medical Consent",
    ),
    executedDaysAgo: 120,
  },
  { youthId: "8", entry: ANNUAL, expiresInDays: 150 },
  {
    youthId: "8",
    entry: checklist(
      "consent-forms-2-yc-form-100-14-publicity-release",
      "YC-FORM-100.14 - Publicity Release",
    ),
    executedDaysAgo: 30,
  },
  // Program 3
  { youthId: "12", entry: ANNUAL, expiresInDays: 25 },
  {
    youthId: "12",
    entry: checklist(
      "consent-forms-13-yc-form-100-09-activity-release-and-consent",
      "YC-FORM-100.09 -  Activity Release and Consent",
    ),
    executedDaysAgo: 75,
  },
  { youthId: "20", entry: ANNUAL, expiresInDays: -60 },
  // Program 4
  {
    youthId: "25",
    entry: checklist(
      "consent-forms-11-yc-form-100-13-clinical-drug-and-alcohol-screening-consent",
      "YC-FORM-100.13 - Clinical Drug and Alcohol Screening Consent",
    ),
    executedDaysAgo: 15,
  },
]

export function seedYouthDocuments(today: Date = new Date()): {
  documents: YouthDocument[]
  events: Record<string, string>
  nextSeq: number
} {
  const documents = ROWS.map((row, index): YouthDocument => {
    let executed: Date
    let expirationDate: string | null = null
    if (row.expiresInDays !== undefined) {
      const expires = daysFrom(today, row.expiresInDays)
      executed = new Date(expires)
      executed.setFullYear(executed.getFullYear() - 1)
      expirationDate = iso(expires)
    } else {
      executed = daysFrom(today, -(row.executedDaysAgo ?? 0))
    }
    const filed = daysFrom(executed, 3) > today ? today : daysFrom(executed, 3)
    const id = `DOC-${String(index + 1).padStart(6, "0")}`
    const stamp = `${iso(filed)}T15:00:00.000Z`
    return {
      id,
      youthId: row.youthId,
      admissionId: null,
      catalogEntryId: row.entry.catalogEntryId,
      documentType: CONSENT,
      documentName: row.entry.documentName,
      baseFolder: row.entry.folder,
      effectiveFolder: row.entry.folder,
      restricted: false,
      dateFiled: iso(filed),
      dateExecuted: iso(executed),
      expirationDate,
      renewalStatus: expirationDate ? "recurring" : "unknown",
      descriptor: "",
      file: {
        name: `${row.entry.documentName}.pdf`,
        mediaType: "application/pdf",
        sizeBytes: 0,
        storageRef: `sample-${id}`,
      },
      salesforceDocumentRecordId: null,
      salesforceFileVersionId: null,
      laserficheEntryId: null,
      sourceSystem: "prototype",
      syncState: "local-only",
      externalEventKey: null,
      createdBy: "Sample data",
      createdAt: stamp,
      lastModifiedBy: "Sample data",
      lastModifiedAt: stamp,
    }
  })
  return { documents, events: {}, nextSeq: documents.length + 1 }
}

// ─── Sample VMS documents (US 20372) ──────────────────────────────────────
// Tutors, Friends First Mentors and Friends First Mentees own documents by
// their own Constituent ID. Names, types and folders come from the VMS
// catalog (data/vmsDocumentCatalog.ts); the mapping has no renewal rule, so
// none of these has an Expiration Date. Same sample-metadata rules as above
// (no file bytes). Ids use their own prefix so they never collide with
// DOC-nnnnnn ids, and they are added to saved data too (withVmsSamples in
// youthDocumentStore.load), so they show without clearing browser storage.
//
// Owners: Tutors Renata Alvarez (9701) and Marcus Lindqvist (9702); Mentors
// Amanda Brown (15) and Jennifer Moore (21); Mentees Aiden Torres (91101,
// MT-101, Community-Based) and Brianna Wells (91102, MT-102, Work-Based).

const VMS_SAMPLES: ReadonlyArray<
  readonly [ownerId: string, documentName: string, executedDaysAgo: number]
> = [
  // Tutor: Renata Alvarez, onboarding complete
  ["9701", "Virtual PGC Certificate", 70],
  ["9701", "DCFS Training Certificate", 64],
  ["9701", "Client Confidentiality Agreement", 72],
  ["9701", "Code of Ethics", 72],
  ["9701", "Publicity Release", 72],
  // Tutor: Marcus Lindqvist, onboarding in progress
  ["9702", "Code of Ethics", 9],
  ["9702", "Virtual PGC Certificate", 4],
  // Friends First Mentor: Amanda Brown
  ["15", "Driver’s License/State ID", 130],
  ["15", "Fingerprint Receipt", 128],
  ["15", "Proof of Auto Insurance", 126],
  ["15", "Virtual PGC Certificate", 118],
  ["15", "DCFS Training Certificate", 112],
  ["15", "Waiver for Psychological Screening Feedback", 125],
  ["15", "Mentor Consent to Background and Driving Check", 130],
  ["15", "Mentor's Agreement to Uphold Client Confidentiality", 125],
  ["15", "Mentor's Rights & Grievances", 125],
  ["15", "Mentor Contract - Community Based", 100],
  // Friends First Mentor: Jennifer Moore (Pending)
  ["21", "Driver’s License/State ID", 14],
  ["21", "Fingerprint Receipt", 11],
  ["21", "Mentor Public Transit Agreement", 6],
  // Friends First Mentee: Aiden Torres (Community-Based)
  ["91101", "Guardian Photo ID", 90],
  ["91101", "Mentee Birth Certificate", 90],
  ["91101", "Verification of Legal Guardianship", 90],
  ["91101", "Mentee Profile", 85],
  ["91101", "Client Rights Informed Consent", 88],
  ["91101", "Emergency Medical Consent", 88],
  ["91101", "Activity Release", 88],
  ["91101", "Publicity Release", 88],
  ["91101", "Authorization for the Release of Information - (CB)", 88],
  // Friends First Mentee: Brianna Wells (Work-Based)
  ["91102", "Mentee Birth Certificate", 40],
  ["91102", "Emergency Medical Consent", 38],
  ["91102", "Mentee Virtual Contract", 35],
  ["91102", "Mentee Phone Policy Form", 35],
  ["91102", "Authorization for the Release of Information - Mentor (WB)", 30],
]

/** Id prefix of the sample VMS documents. */
export const VMS_SAMPLE_ID_PREFIX = "DOC-VMS-"

export function seedVmsDocuments(today: Date = new Date()): YouthDocument[] {
  const catalog = vmsCatalogEntries()
  return VMS_SAMPLES.flatMap(([ownerId, name, daysAgo], index) => {
    const entry = catalog.find((e) => e.documentName === name)
    if (!entry) return []
    const executed = daysFrom(today, -daysAgo)
    const filed = daysFrom(executed, 2) > today ? today : daysFrom(executed, 2)
    const id = `${VMS_SAMPLE_ID_PREFIX}${String(index + 1).padStart(4, "0")}`
    const stamp = `${iso(filed)}T15:00:00.000Z`
    const doc: YouthDocument = {
      id,
      youthId: ownerId,
      admissionId: null,
      catalogEntryId: entry.id,
      documentType: entry.documentType,
      documentName: entry.documentName,
      baseFolder: entry.folder,
      effectiveFolder: entry.folder,
      restricted: false,
      dateFiled: iso(filed),
      dateExecuted: iso(executed),
      expirationDate: null,
      renewalStatus: "unknown",
      descriptor: "",
      file: {
        name: `${entry.documentName.replace(/[\/:*?"<>|]/g, "-")}.pdf`,
        mediaType: "application/pdf",
        sizeBytes: 0,
        storageRef: `sample-${id}`,
      },
      salesforceDocumentRecordId: null,
      salesforceFileVersionId: null,
      laserficheEntryId: null,
      sourceSystem: "prototype",
      syncState: "local-only",
      externalEventKey: null,
      createdBy: "Sample data",
      createdAt: stamp,
      lastModifiedBy: "Sample data",
      lastModifiedAt: stamp,
    }
    return [doc]
  })
}

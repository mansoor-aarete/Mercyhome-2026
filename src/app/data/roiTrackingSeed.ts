import type { ROIRecord } from "./roiTrackingStore"

// Sample ROI records for the prototype (US 20331). Used only when no ROI
// data has ever been saved (the storage key is absent); the first save
// writes them along with the change. Owners are Admissions records that are
// currently in admissions (not Closed / in closure), so the rows show on the
// ROI Tracking page and in each youth's Documents → ROI section. Document
// Names are the demo catalog's Release of Information names.

const AUTHORIZATION = "Demo Release of Information Authorization (6 months)"
const ONE_TIME = "Demo Release of Information Record (one-time)"
const SEEDED_AT = "2026-11-20T15:00:00.000Z"
const SEEDED_BY = "Sample data"

type SeedRow = Omit<
  ROIRecord,
  "id" | "catalogEntryId" | "createdAt" | "createdBy" | "updatedAt" | "updatedBy" | "linkedDocumentId"
>

const ROWS: SeedRow[] = [
  {
    ownerKey: "admission:L-001",
    organization: "Chicago Public Schools – Lincoln Park HS",
    documentName: AUTHORIZATION,
    recipient: "R. Alvarez, School Counselor",
    receivedDate: "2026-10-02",
    executedDate: "2026-09-28",
    roiPassedDate: "2026-10-05",
    dateSent: "2026-10-06",
    followUpNotes: "Awaiting transcript and IEP records.",
    status: "Sent",
  },
  {
    ownerKey: "admission:L-001",
    organization: "Dr. Priya Shah, Pediatrician",
    documentName: ONE_TIME,
    recipient: "Front desk records",
    receivedDate: "2026-09-15",
    executedDate: "2026-09-10",
    roiPassedDate: null,
    dateSent: "2026-09-16",
    followUpNotes: "",
    status: "Completed",
  },
  {
    ownerKey: "admission:L-003",
    organization: "Cook County Juvenile Probation",
    documentName: AUTHORIZATION,
    recipient: "Probation Officer M. Reyes",
    receivedDate: "2026-11-03",
    executedDate: "2026-11-01",
    roiPassedDate: null,
    dateSent: null,
    followUpNotes: "Send once the probation officer confirms the fax number.",
    status: "Signed",
  },
  {
    ownerKey: "admission:L-005",
    organization: "Lurie Children's Behavioral Health",
    documentName: AUTHORIZATION,
    recipient: "Medical Records Department",
    receivedDate: "2026-08-20",
    executedDate: "2026-08-18",
    roiPassedDate: "2026-08-25",
    dateSent: "2026-08-26",
    followUpNotes:
      "Psych evaluation received; therapy notes still outstanding. Follow up 12/01.",
    status: "Partially Received",
  },
  {
    ownerKey: "admission:L-007",
    organization: "DCFS Caseworker – T. Greene",
    documentName: ONE_TIME,
    recipient: "",
    receivedDate: "2026-10-20",
    executedDate: null,
    roiPassedDate: null,
    dateSent: null,
    followUpNotes: "",
    status: "",
  },
  {
    ownerKey: "admission:L-011",
    organization: "Simeon Career Academy",
    documentName: AUTHORIZATION,
    recipient: "Registrar",
    receivedDate: "2026-05-12",
    executedDate: "2026-05-10",
    roiPassedDate: "2026-05-14",
    dateSent: "2026-05-15",
    followUpNotes: "Authorization expired 11/10 — renew before requesting new records.",
    status: "Completed",
  },
  {
    ownerKey: "admission:L-014",
    organization: "Mercy Medical Clinic",
    documentName: ONE_TIME,
    recipient: "Health Information Management",
    receivedDate: "2026-11-18",
    executedDate: "2026-11-17",
    roiPassedDate: null,
    dateSent: "2026-11-19",
    followUpNotes: "",
    status: "Sent",
  },
]

export function seedROIData(): { records: ROIRecord[]; nextSeq: number } {
  const records = ROWS.map(
    (row, index): ROIRecord => ({
      ...row,
      id: `ROI-${String(index + 1).padStart(6, "0")}`,
      catalogEntryId: null,
      linkedDocumentId: null,
      createdAt: SEEDED_AT,
      createdBy: SEEDED_BY,
      updatedAt: SEEDED_AT,
      updatedBy: SEEDED_BY,
    }),
  )
  return { records, nextSeq: records.length + 1 }
}

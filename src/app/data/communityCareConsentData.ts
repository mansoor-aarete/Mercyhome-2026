// Community Care member consents (Community care 001 — Compliance & Auditing).
// MOCK data (prototype only): Community Care members have no consent records
// yet. Consent types reuse the existing Admissions "Consent Forms" checklist
// names. Expiration dates are relative to today so the panel always shows a
// mix of expired, expiring within 30 days, and later (hidden) consents.
// Same "get…" helper pattern as mockYouthProgramData.

export interface CommunityCareConsent {
  id: string;
  /** My Members name (MEMBER_ROWS). */
  memberName: string;
  consentType: string;
  /** MM/DD/YYYY */
  expirationDate: string;
}

export interface ComplianceConsent extends CommunityCareConsent {
  /** Days from today to expiration; negative once expired. */
  daysUntilExpiration: number;
  expired: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const mdy = (d: Date) =>
  `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}`;
function daysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return mdy(d);
}
const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const parseMdy = (v: string) => {
  const [m, d, y] = v.split("/").map(Number);
  return new Date(y, m - 1, d);
};
const DAY_MS = 24 * 60 * 60 * 1000;

const SEED: [string, string, number][] = [
  // Already expired
  ["Kevin O'Brien", "Release of Information (ROI)", -12],
  ["Rachel Nguyen", "General Consent for Treatment", -5],
  ["Carlos Mendoza", "HIPAA Notice of Privacy Practices", -1],
  // Expiring within 30 days
  ["Maya Patel", "Release of Information (ROI)", 3],
  ["Aisha Robinson", "Consent for Medication Administration", 14],
  ["Jordan Ellis", "General Consent for Treatment", 27],
  // Later than 30 days — never shown in the panel
  ["Dr. Samuel Brooks", "Consent for Psychiatric Treatment", 45],
  ["Dr. Lena Fischer", "Release of Information (ROI)", 90],
];

/** All Community Care member consents (mock). */
export function getCommunityCareConsents(): CommunityCareConsent[] {
  return SEED.map(([memberName, consentType, days], i) => ({
    id: `ccc-${i + 1}`,
    memberName,
    consentType,
    expirationDate: daysFromToday(days),
  }));
}

/** Consents that are expired or expire within 30 days of `today`
 *  (inclusive); expired first, then soonest expiration. */
export function getCommunityCareConsentsForCompliance(
  today: Date = new Date(),
): ComplianceConsent[] {
  const t = startOfDay(today);
  return getCommunityCareConsents()
    .map((c) => {
      const days = Math.round(
        (startOfDay(parseMdy(c.expirationDate)) - t) / DAY_MS,
      );
      return { ...c, daysUntilExpiration: days, expired: days < 0 };
    })
    .filter((c) => c.daysUntilExpiration <= 30)
    .sort((a, b) => a.daysUntilExpiration - b.daysUntilExpiration);
}

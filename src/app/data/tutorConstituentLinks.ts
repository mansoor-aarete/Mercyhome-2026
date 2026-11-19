// Tutor Application ↔ Constituent identity (US 20273).
//
// Tutor Applications use their own ids ("TA-101"…), a different id space
// from numeric Constituent IDs. This explicit map is the only link between
// the two (same approach as instructorConstituentLinks.ts): a tutor's
// Constituent record shows its Tutor Application, and Tutor Search opens the
// Constituent record, only through it. Never match by name.
// Prototype data — a real integration would store the Constituent ID on the
// tutor application itself.

export const TUTOR_CONSTITUENT_LINKS: Readonly<Record<string, number>> = {
  "TA-101": 9701, // Renata Alvarez
  "TA-102": 9702, // Marcus Lindqvist
  "TA-103": 9703, // Devon Okafor
  "TA-104": 9704, // Priya Chandran
  "TA-105": 9705, // Thomas Whitfield
  "TA-106": 9706, // Sofia Marchetti
  "TA-107": 9707, // Elijah Foster
  "TA-108": 9708, // Keisha Bramwell
  "TA-109": 9709, // Nadia Voss
  "TA-110": 9710, // Maya Thompson
  "TA-111": 9711, // Daniel Rodriguez
  "TA-112": 9712, // Priya Shah
  "TA-113": 9713, // Marcus Johnson
  "TA-114": 9714, // Emily Carter
};

/** The tutor's Constituent ID, or undefined when none is linked. */
export function tutorConstituentIdFor(
  applicantId: string,
): number | undefined {
  return TUTOR_CONSTITUENT_LINKS[applicantId];
}

/** The Tutor Application linked to a Constituent ID, or undefined. */
export function tutorApplicantIdFor(
  constituentId: number,
): string | undefined {
  return Object.entries(TUTOR_CONSTITUENT_LINKS).find(
    ([, cid]) => cid === constituentId,
  )?.[0];
}

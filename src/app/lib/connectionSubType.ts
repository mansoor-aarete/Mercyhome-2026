// Community Care connection SUB TYPE (Community care 001): derived from the
// connection type name, e.g. "Community Care Individual Therapy Session" →
// "Individual". Shared by My Members → Connections and Compliance &
// Auditing → Unfinalized Connections so both show the same value.

export const CONNECTION_SUB_TYPES = ["Individual", "Group", "Family"] as const;

export type ConnectionSubType = (typeof CONNECTION_SUB_TYPES)[number];

/** "Individual" / "Group" / "Family" when the type name contains that word
 *  (whole word, any case), else "—". */
export function connectionSubType(type: string | undefined | null): string {
  const name = type ?? "";
  return (
    CONNECTION_SUB_TYPES.find((s) =>
      new RegExp(`\\b${s}\\b`, "i").test(name),
    ) ?? "—"
  );
}

// Print an External Transition Summary report (US 20103). Follows the
// existing printTable.ts pattern (new window, escaped HTML, print dialog),
// built from the same resolved report model the screen shows: the current
// saved report for Draft, the captured version afterwards. Every stored
// value is HTML-escaped. Nothing here reads or writes app storage.

import {
  PROTOTYPE_ACTOR_NOTE,
  type ExternalReportModel,
} from "../data/externalReportModel";

const esc = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const val = (v: unknown) => esc(v === "" || v === undefined || v === null ? "—" : v);

/** MM/DD/YYYY h:mm AM/PM for an ISO timestamp. */
function stamp(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const h = d.getHours() % 12 || 12;
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() >= 12 ? "PM" : "AM"}`;
}

/** `nowrap`: column indexes kept on one line (dates, statuses). */
const table = (columns: string[], rows: string[][], empty: string, nowrap: number[] = []) => `
  <table>
    <thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${
      rows.length
        ? rows
            .map((r) => `<tr>${r.map((c, i) => `<td${nowrap.includes(i) ? ' class="nw"' : ""}>${c}</td>`).join("")}</tr>`)
            .join("")
        : `<tr><td colspan="${columns.length}" class="muted">${esc(empty)}</td></tr>`
    }</tbody>
  </table>`;

/** The full printable document for a report model. */
export function externalReportHtml(model: ExternalReportModel): string {
  const c = model.content;
  const provenance =
    model.source === "live"
      ? "Draft: shows the current saved report and current ITP/goal data."
      : model.source === "captured"
        ? `Report version captured ${stamp(model.capturedAt)} at Ready for Review.`
        : "Finalized before report versions were captured: ITP and goal history at finalization is not available.";
  const meta: [string, string][] = [
    ["Youth Name", c.youthName],
    ["Date of Birth", c.dateOfBirth],
    ["Admission Date", c.admissionDate],
    ["Transition Date", c.transitionDate],
    ["Length of Stay", c.lengthOfStay],
    ["Generated Date", c.generatedDate],
    ...(c.reviewedBy !== undefined
      ? ([
          ["Reviewed By", c.reviewedBy],
          ["Reviewed On", c.reviewedOn ?? ""],
        ] as [string, string][])
      : []),
    ["Finalized By", c.finalizedBy],
    ["Finalized Date", c.finalizedDate],
  ];
  // US 20531: the Summary tab's sections, in the screen's order.
  const yc = c.youthPrimaryContact;
  const text = (label: string, v?: string) =>
    `<div class="narrative"><h3>${esc(label)}</h3><p>${val(v?.trim() ? v : "")}</p></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>External Transition Summary Report</title>
<style>
  @page { margin: 0.6in; }
  body { font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #080707; font-size: 12px; margin: 0; padding: 24px; }
  h1 { font-size: 16px; text-align: center; margin: 0; }
  .sub { text-align: center; text-transform: uppercase; letter-spacing: 0.08em; color: #706e6b; margin: 4px 0 12px; }
  h2 { font-size: 14px; margin: 20px 0 8px; border-bottom: 1px solid #dddbda; padding-bottom: 4px; break-after: avoid; page-break-after: avoid; }
  h3 { font-size: 12.5px; margin: 14px 0 4px; break-after: avoid; page-break-after: avoid; }
  .muted { color: #706e6b; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 16px; }
  .meta div span { display: block; color: #706e6b; font-size: 10.5px; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th, td { text-align: left; vertical-align: top; padding: 5px 7px; border-bottom: 1px solid #dddbda; overflow-wrap: break-word; }
  td.nw { white-space: nowrap; }
  th { background: #f3f2f2; font-size: 10.5px; text-transform: uppercase; color: #706e6b; }
  .narrative { margin: 10px 0; }
  .narrative p, .events li { white-space: pre-wrap; overflow-wrap: break-word; margin: 4px 0; }
  @media print { body { padding: 0; } }
</style></head><body>
<h1>MERCY HOME FOR BOYS &amp; GIRLS</h1>
<p class="sub">External Transition Summary Report</p>
<p><strong>Status:</strong> ${val(model.status)}</p>
<p class="muted">${esc(provenance)}</p>
${
  model.events.length
    ? `<ul class="events">${model.events
        .map((e) => `<li>${esc(e.action)} — ${esc(stamp(e.at))}${e.actor ? ` — ${esc(e.actor)} (${esc(PROTOTYPE_ACTOR_NOTE)})` : ""}</li>`)
        .join("")}</ul>`
    : ""
}
<h2>Youth &amp; Report Details</h2>
<div class="meta">${meta.map(([l, v]) => `<div><span>${esc(l)}</span>${val(v)}</div>`).join("")}</div>
<h2>Youth Primary Contact Information</h2>${table(
    ["Name", "Phone", "Email", "Address"],
    [[val(yc?.name), val(yc?.phone), val(yc?.email), val(yc?.address)]],
    "",
  )}
<h2>Key Contacts</h2>${table(
    ["Person/Place", "Phone", "Email", "Address", "Description"],
    (c.keyContacts ?? []).map((k) => [val(k.name), val(k.phone), val(k.email), val(k.address), val(k.description)]),
    "No contacts added.",
  )}
<h2>Program History</h2>${table(
    ["Program", "Start Date", "End Date"],
    c.programHistory.map((p) => [val(p.program), val(p.startDate), val(p.endDate)]),
    "No entries recorded.",
    [1, 2],
  )}
<h2>Key Staff History</h2>${table(
    ["Staff Member", "Role", "Start Date", "End Date"],
    c.keyStaffHistory.map((s) => [val(s.staffMember), val(s.role), val(s.startDate), val(s.endDate)]),
    "No entries recorded.",
    [2, 3],
  )}
<h2>Reason for Transition</h2><div class="narrative"><p>${val(c.reasonForTransition?.trim() ? c.reasonForTransition : "")}</p></div>
<h2>Recommendations</h2>${table(
    ["Type", "Recommendation"],
    (c.recommendations ?? []).map((r) => [val(r.type), val(r.recommendation)]),
    "No recommendations added.",
  )}
<h2>Summary of Care</h2>${
    c.narratives.length
      ? c.narratives
          .map((n) => `<div class="narrative"><h3>${val(n.title)}</h3><p>${val(n.content)}</p></div>`)
          .join("")
      : `<p class="muted">No narratives recorded.</p>`
  }
<h2>Review assignment</h2>${[
    text("Contributors", model.assignment.contributors),
    text("Reviewer", model.assignment.reviewer),
    text("Finalizing Director", model.assignment.finalizingDirector),
  ].join("")}
</body></html>`;
}

/** Opens the print dialog for the report. Returns false if the browser
 *  blocked the print window. */
export function printExternalReport(model: ExternalReportModel): boolean {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return false;
  w.document.write(externalReportHtml(model));
  w.document.close();
  w.focus();
  w.print();
  return true;
}
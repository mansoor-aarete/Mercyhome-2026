// Transition Summary → Plan → Print (US 20274, Phase 3). Same approach as
// lib/printMentorProfile.ts: a print window with the youth, the summary,
// the calendar period shown and every Plan connection in it.

export interface PrintPlanEvent {
  date: string; // MM/DD/YYYY
  time: string;
  type: string;
  participants: string;
  location: string;
}

/** Opens the print view. False when the browser blocked the window. */
export function printTransitionPlan(input: {
  youthName: string;
  summaryId: string;
  period: string;
  events: PrintPlanEvent[];
}): boolean {
  const printWindow = window.open("", "_blank", "width=900,height=700");
  if (!printWindow) return false;

  const escape = (value: unknown) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const rows = input.events.length
    ? input.events
        .map(
          (e) =>
            `<tr><td>${escape(e.date)}</td><td>${escape(e.time) || "—"}</td><td>${escape(e.type)}</td><td>${escape(e.participants) || "—"}</td><td>${escape(e.location) || "—"}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="5">No connections in this period.</td></tr>`;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Transition Plan — ${escape(input.youthName)}</title>
        <style>
          body { font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; padding: 32px; color: #080707; }
          h1 { font-size: 20px; margin: 0 0 4px; }
          .meta { font-size: 12px; color: #706e6b; margin-bottom: 24px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; color: #706e6b; border-bottom: 1px solid #c9c7c5; padding: 6px 8px; }
          td { border-bottom: 1px solid #e5e5e5; padding: 6px 8px; vertical-align: top; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>Transition Plan — ${escape(input.youthName)}</h1>
        <div class="meta">Transition Summary ${escape(input.summaryId)} · ${escape(input.period)}</div>
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Participants</th><th>Location</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
  return true;
}

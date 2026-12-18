import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Lock,
  RefreshCw,
  Send,
  Upload,
} from "@/app/lib/lucide-icons";
import { toast } from "sonner";
import { useSearchParams } from "react-router";
import { Alert, AlertDescription } from "../../ui/alert";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { ColumnFilter } from "../../ui/column-filter";
import { EmptyState } from "../../ui/empty-state";
import { PaginationInfo } from "../../ui/pagination";
import { Skeleton } from "../../ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { TablePaginationBar } from "../../ui/table-toolbar";
import { useIsMobile } from "../../ui/use-mobile";
import {
  MobileCardList,
  MobileFilterSheet,
  MobilePager,
  MobileRecordCard,
  MobileSortControl,
} from "../../pages/CommunityCareMobileList";
import { isoToMdy } from "../../../lib/dateFormat";
import { uploadAvailability } from "../../../lib/youthDocumentsAvailability";
import {
  scopeKey,
  youthScope,
} from "../../../lib/youthDocumentOwner";
import { gatewaySupportsAdmissionOwner } from "../../../data/youthDocumentGateway";
import type { DocumentOwnerScope } from "../../../data/youthDocumentTypes";
import {
  applyFilters,
  BLANK,
  DOC_COLUMNS,
  filterOptions,
  groupByFolder,
  paginateGroups,
  pruneFilters,
  type DocColumn,
  type DocFilters,
  type SortDir,
} from "../../../lib/youthDocumentsView";
import {
  can,
  useDocumentAccess,
} from "../../../data/youthDocumentAccess";
import {
  getCatalog,
  getCatalogProvider,
} from "../../../data/youthDocumentCatalog";
import { getDocumentGateway } from "../../../data/youthDocumentGateway";
import {
  listYouthDocuments,
  useYouthDocuments,
} from "../../../data/youthDocumentStore";
import { useOwnerDocuments } from "../../../data/constituentDocumentStore";
import { installYouthDocumentsDemo } from "../../../data/demo/youthDocumentFixtures";
import {
  installDemoPersonas,
  seedDemoRestrictedDocument,
} from "../../../data/demo/youthDocumentPersonas";
import {
  PersonaSwitchProvider,
  YouthDocumentsPersonaSwitcher,
} from "./YouthDocumentsPersonaSwitcher";
import { YouthDocumentFormDialog } from "./YouthDocumentFormDialog";
import { YouthDocumentRecordDialog } from "./YouthDocumentRecordDialog";
import {
  attestationDocumentKey,
  documentAttestationStatus,
  isAttestationEligible,
  useAttestationRequests,
} from "../../../data/attestationRequestStore";
import { AttestationStatusBadge } from "../attestation/AttestationStatusBadge";
import { AttestationDetailsDialog } from "../attestation/AttestationDetailsDialog";
import {
  SendForAttestationDialog,
  type AttestationDocumentRef,
} from "../attestation/SendForAttestationDialog";

// Youth Documents (US 20147) — Youth's Profile > Admissions > Overview >
// Documents. Rows are the Youth's AUTHORIZED documents grouped by effective
// folder, with Excel-style filters on each column header.

const PAGE_SIZE = 10;

// This Figma Make project is a browser prototype. Its document catalog and
// file storage must also initialize in a built preview/published demo,
// where Vite sets DEV to false. Set this explicit demo switch to false
// when the approved catalog and real storage integration are supplied.
const ENABLE_DOCUMENTS_DEMO = true;

// Only bootstrap an unconfigured prototype. Never replace an available
// catalog or an installed storage gateway with demo fixtures.
if (
  ENABLE_DOCUMENTS_DEMO &&
  typeof window !== "undefined" &&
  getCatalog().status === "unavailable" &&
  getDocumentGateway() === null
) {
  installYouthDocumentsDemo();
}

// Persona simulation and elevated restricted-document access remain
// development-only; enabling the demo storage does not grant permissions.
if (import.meta.env.DEV) {
  installDemoPersonas();
}

type Load = "loading" | "ready" | "error";

/** The six approved columns as a static header: used wherever the table
 *  structure must stay visible but there is nothing to sort or filter. */
function ShellHeader() {
  return (
    <TableHeader>
      <TableRow>
        {DOC_COLUMNS.map((c) => (
          <TableHead key={c.key} variant="slds" size="md">
            {c.label}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

/** Table structure with one message row (loading, empty, unavailable). */
function TableShell({
  id,
  children,
}: {
  id?: string;
  children: React.ReactNode;
}) {
  const isMobile = useIsMobile();
  // Phones: the same message without the empty six-column table around it.
  if (isMobile) {
    return (
      <div id={id} tabIndex={-1} className="px-4 py-2">
        {children}
      </div>
    );
  }
  return (
    <Table id={id} tabIndex={-1}>
      <ShellHeader />
      <TableBody>
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={DOC_COLUMNS.length}>
            {children}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

function PageTitle({
  youthName,
  action,
}: {
  youthName: string | null;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-0 pb-3 border-b border-border">
      <div>
        <h2 className="slds-text-heading-small font-semibold">
          Documents
        </h2>
        {youthName && (
          <p className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
            {youthName}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/**
 * Documents entry point. The view needs a VERIFIED owner scope: a Youth
 * Constituent (optionally with the Admissions records explicitly linked to
 * them) or an Admissions record that has no Youth link yet. Both get the
 * same area. Anything that cannot be verified gets the same shell with an
 * explicit unavailable state, and no document service is called.
 *
 * Pass `scope` (from lib/youthDocumentOwner) or, for a verified Youth
 * Constituent, `youthId`. Never pass an Admissions id as `youthId`.
 */
export function YouthDocumentsArea({
  youthId,
  scope,
  youthName,
  initialViewDocumentId,
  renewOnPhone = false,
}: {
  /** Optional (US 20513): the phone card's ⋯ menu offers "Click to renew"
   *  on Release of Information and Consent documents. */
  renewOnPhone?: boolean;
  /** Verified Youth Constituent id (never a name or an Admissions id). */
  youthId?: string | null;
  /** Resolved owner scope (preferred). */
  scope?: DocumentOwnerScope | null;
  youthName?: string | null;
  /** US 18533 deep link: open this document's view modal once loaded, if
   *  it is in this owner's authorized list (otherwise ignored). */
  initialViewDocumentId?: string | null;
}) {
  // Subscribed, so removing or restoring upload permission updates the
  // unverified shell immediately.
  const access = useDocumentAccess();
  const resolved =
    scope ?? (youthId ? youthScope(youthId) : null);
  if (!resolved) {
    return (
      <div
        className="w-full"
        data-testid="youth-documents-area"
      >
        <PageTitle
          youthName={youthName ?? null}
          action={
            // Same decision as the verified view: hidden without permission,
            // otherwise disabled (nothing verified to upload for).
            uploadAvailability({
              hasOwner: false,
              canUpload: can(access, "upload"),
              catalogReady: false,
              storageReady: false,
            }).state !== "hidden" && (
              <Button
                disabled
                aria-describedby="youth-documents-unlinked"
              >
                <Upload className="h-4 w-4" aria-hidden />
                Upload Document
              </Button>
            )
          }
        />
        <TableShell>
          <p
            id="youth-documents-unlinked"
            role="status"
            className="py-8 text-center text-[var(--slds-g-color-text-weak)]"
          >
            Documents are unavailable because this record could
            not be verified.
          </p>
        </TableShell>
      </div>
    );
  }
  return (
    <VerifiedYouthDocuments
      scope={resolved}
      youthName={youthName ?? ""}
      initialViewDocumentId={initialViewDocumentId ?? null}
      renewOnPhone={renewOnPhone}
    />
  );
}

/** Read-only legacy records keyed by this verified Youth's Constituent id
 *  (the only authoritative owner). Never reclassified or moved; renders
 *  nothing when there are none. */
function LegacyDocuments({ youthId }: { youthId: string }) {
  const legacy = useOwnerDocuments(youthId);
  if (legacy.length === 0) return null;
  return (
    <section
      aria-label="Legacy documents (read-only)"
      className="mx-4 my-4 rounded border border-border"
    >
      <h3 className="slds-text-3 px-3 py-2 font-semibold uppercase tracking-wide text-[var(--slds-g-color-text-weak)] border-b border-border">
        Legacy documents (read-only)
      </h3>
      <ul className="divide-y divide-border">
        {legacy.map((d) => (
          <li
            key={d.id}
            className="px-3 py-2 text-sm break-words"
          >
            {d.documentName}
            <span className="text-[var(--slds-g-color-text-weak)]">
              {" "}
              · {d.documentType}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// US 20513 (phones, Constituent Profile): "Click to renew" for Release of
// Information and Consent documents. PROTOTYPE: no portal or email — the
// document store has no status / history field, so the "Renewal requested"
// flag is kept in memory for the session only.
// The same documents US 20579 can send for attestation: one shared rule.
const isRenewable = isAttestationEligible;
const renewalRequested = new Set<string>();

function VerifiedYouthDocuments({
  scope,
  youthName,
  initialViewDocumentId,
  renewOnPhone,
}: {
  scope: DocumentOwnerScope;
  youthName: string;
  initialViewDocumentId: string | null;
  renewOnPhone: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const ownerKey = scopeKey(scope);
  const youthId =
    scope.primary.kind === "youth" ? scope.primary.id : null;
  const { documents, incomplete } = useYouthDocuments(scope);
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [sortCol, setSortCol] =
    useState<DocColumn>("dateFiled");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [filters, setFilters] = useState<DocFilters>({});
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const uploadBtnRef = useRef<HTMLButtonElement>(null);
  // Unsaved edits / a write in flight, reported by the form dialogs.
  const [activity, setActivity] = useState({
    dirty: false,
    busy: false,
  });
  const linkRefs = useRef(new Map<string, HTMLButtonElement>());
  // US 20513: documents with a renewal requested this session.
  const [renewed, setRenewed] = useState(
    () => new Set(renewalRequested),
  );
  const requestRenewal = (id: string) => {
    renewalRequested.add(id);
    setRenewed(new Set(renewalRequested));
    toast.success(`Renewal request sent to ${youthName}'s portal`);
  };
  const tableId = `youth-documents-table-${ownerKey.replace(/[^A-Za-z0-9_-]/g, "_")}`;

  // Send for Attestation (US 20579): the same store, dialogs and status as
  // the Documents Checklist, keyed by this youth's Constituent ID.
  const attestationRead = useAttestationRequests();
  const [sendTarget, setSendTarget] =
    useState<AttestationDocumentRef | null>(null);
  const [detailsTarget, setDetailsTarget] =
    useState<AttestationDocumentRef | null>(null);
  const attestationRef = (d: {
    documentType: string;
    documentName: string;
  }): AttestationDocumentRef => ({
    documentKey: attestationDocumentKey(d.documentType, d.documentName),
    documentName: d.documentName,
    documentType: d.documentType,
  });
  const attestationCell = (d: {
    documentType: string;
    documentName: string;
  }) => {
    if (!youthId || !isAttestationEligible(d.documentType))
      return (
        <span className="text-[var(--slds-g-color-text-weak)]">—</span>
      );
    const ref = attestationRef(d);
    const status = documentAttestationStatus(
      attestationRead.status === "ok" ? attestationRead.requests : [],
      youthId,
      ref.documentKey,
    );
    return (
      <AttestationStatusBadge
        status={status}
        documentName={d.documentName}
        onOpen={
          status === "Not Sent" ? undefined : () => setDetailsTarget(ref)
        }
      />
    );
  };
  // Desktop: two more columns after the six approved ones.
  const columnCount = DOC_COLUMNS.length + (youthId ? 2 : 0);

  // Reads go through the service; a failure shows an error with Retry.
  useEffect(() => {
    let live = true;
    setLoad("loading");
    Promise.resolve()
      .then(() => {
        listYouthDocuments(scope);
        if (live) setLoad("ready");
      })
      .catch(() => live && setLoad("error"));
    return () => {
      live = false;
    };
  }, [ownerKey, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Development only: a fictional restricted sample for Youth 1.
  useEffect(() => {
    if (import.meta.env.DEV && youthId === "1")
      void seedDemoRestrictedDocument(youthId);
  }, [youthId]);

  const access = useDocumentAccess();
  const canView = can(access, "view");
  const catalogState = getCatalog();
  const provider = getCatalogProvider();
  const storageReady = getDocumentGateway() !== null;
  const availability = uploadAvailability({
    hasOwner: true,
    canUpload: can(access, "upload"),
    catalogReady: catalogState.status === "available",
    storageReady,
    ownerIsAdmission: scope.primary.kind === "admission",
    admissionFilingReady: gatewaySupportsAdmissionOwner(),
  });
  const canUpload = availability.state !== "hidden";
  const uploadEnabled = availability.state === "enabled";

  // Filter selections that no longer match authorized data are dropped.
  useEffect(() => {
    setFilters((f) => {
      const next = pruneFilters(documents, f);
      return JSON.stringify(next) === JSON.stringify(f)
        ? f
        : next;
    });
  }, [documents]);

  const filtered = useMemo(
    () => applyFilters(documents, filters),
    [documents, filters],
  );
  const groups = useMemo(
    () => groupByFolder(filtered, sortCol, sortDir),
    [filtered, sortCol, sortDir],
  );
  const result = useMemo(
    () => paginateGroups(groups, page, PAGE_SIZE),
    [groups, page],
  );
  // Keep the page valid (e.g. an edit emptied the last page).
  useEffect(() => {
    if (result.page !== page) setPage(result.page);
  }, [result.page, page]);

  const activeFilters = DOC_COLUMNS.some(
    (c) => (filters[c.key]?.length ?? 0) > 0,
  );
  const viewDoc =
    documents.find((d) => d.id === viewId) ?? null;
  const editDoc =
    documents.find((d) => d.id === editId) ?? null;

  // US 18533 deep link: once the list has loaded, open the requested
  // document's existing view modal one time. An id that is not in this
  // owner's authorized list just leaves the Documents section showing.
  const initialViewHandled = useRef(false);
  useEffect(() => {
    if (
      initialViewHandled.current ||
      !initialViewDocumentId ||
      load !== "ready"
    )
      return;
    initialViewHandled.current = true;
    if (documents.some((d) => d.id === initialViewDocumentId))
      setViewId(initialViewDocumentId);
  }, [initialViewDocumentId, load, documents]);

  // A record that is no longer authorized (access changed) must not leave
  // its dialogs, or their state, behind.
  useEffect(() => {
    if (viewId && !viewDoc) setViewId(null);
    if (editId && !editDoc) setEditId(null);
  }, [viewId, viewDoc, editId, editDoc]);
  // The Upload dialog can't stay open if the user may no longer upload.
  useEffect(() => {
    if (uploadOpen && !uploadEnabled) setUploadOpen(false);
  }, [uploadOpen, uploadEnabled]);

  function handleSort(col: DocColumn) {
    if (col === sortCol)
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortCol(col);
      setSortDir("asc");
    }
    setPage(1);
  }

  const optionLabel = (col: DocColumn) => (v: string) =>
    v === BLANK
      ? "Blank"
      : col === "dateFiled" ||
          col === "dateExecuted" ||
          col === "expirationDate"
        ? isoToMdy(v)
        : v;

  const clearFilters = () => {
    setFilters({});
    setPage(1);
  };

  // Called as a function (not a component) so a filter popover keeps its
  // state while selections change and the table re-renders.
  const renderHeader = (col: DocColumn, label: string) => {
    const active = sortCol === col;
    const SortIcon =
      active && sortDir === "asc" ? ChevronUp : ChevronDown;
    return (
      <TableHead
        key={col}
        variant="slds"
        size="md"
        active={active}
        aria-sort={
          active
            ? sortDir === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <div className="inline-flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="inline"
            onClick={() => handleSort(col)}
            aria-label={`Sort by ${label}`}
          >
            {label}
            <SortIcon
              className={active ? "size-3" : "size-3 opacity-40"}
            />
          </Button>
          {/* Separate control: filtering never sorts and vice versa. */}
          <ColumnFilter
            label={label}
            options={filterOptions(documents, col)}
            value={filters[col] ?? []}
            getOptionLabel={optionLabel(col)}
            onValueChange={(v) => {
              setFilters((f) => ({ ...f, [col]: v }));
              setPage(1);
            }}
          />
        </div>
      </TableHead>
    );
  };

  const content = (
    <div className="w-full" data-testid="youth-documents-area">
      <PageTitle
        youthName={youthName}
        action={
          canUpload && (
            <Button
              ref={uploadBtnRef}
              disabled={!uploadEnabled}
              aria-describedby={
                availability.state === "disabled"
                  ? "youth-documents-upload-note"
                  : undefined
              }
              onClick={() => setUploadOpen(true)}
            >
              <Upload className="h-4 w-4" aria-hidden />
              Upload Document
            </Button>
          )
        }
      />


      {canView && availability.state === "disabled" && (
        <Alert
          variant="info"
          role="note"
          id="youth-documents-upload-note"
          className="mx-4 mt-3 w-auto"
        >
          <AlertDescription>
            {availability.reason}
          </AlertDescription>
        </Alert>
      )}
      {incomplete.length > 0 && (
        <Alert
          variant="error"
          role="status"
          className="mx-4 mt-3 w-auto"
        >
          <AlertDescription>
            {incomplete.length} upload
            {incomplete.length === 1 ? "" : "s"} did not finish
            and {incomplete.length === 1 ? "is" : "are"} not
            listed below. Retry from the integration tools once
            storage is available.
          </AlertDescription>
        </Alert>
      )}

      {!canView && (
        <TableShell id={tableId}>
          <p
            role="status"
            className="py-8 text-center text-[var(--slds-g-color-text-weak)]"
          >
            You do not have permission to view documents.
          </p>
        </TableShell>
      )}

      {canView && load === "loading" && (
        <TableShell id={tableId}>
          <div
            className="space-y-2 py-2"
            aria-busy="true"
            aria-label="Loading documents"
          >
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
        </TableShell>
      )}

      {canView && load === "error" && (
        <TableShell id={tableId}>
          <Alert
            variant="error"
            action={{
              label: "Retry",
              onClick: () => setAttempt((n) => n + 1),
            }}
          >
            <AlertDescription>
              Documents could not be loaded.
            </AlertDescription>
          </Alert>
        </TableShell>
      )}

      {/* With no storage connected, an empty list is not an authoritative
          "no documents": say it is unavailable instead. Saved metadata, if
          any, is still listed below. */}
      {canView &&
        load === "ready" &&
        documents.length === 0 &&
        !storageReady && (
          <TableShell id={tableId}>
            <p
              role="status"
              className="py-8 text-center text-[var(--slds-g-color-text-weak)]"
            >
              Documents can’t be shown until Laserfiche storage
              is connected.
            </p>
          </TableShell>
        )}

      {canView &&
        load === "ready" &&
        documents.length === 0 &&
        storageReady && (
          <TableShell id={tableId}>
            <EmptyState
              icon={FileText}
              title="No documents"
              description="No documents have been uploaded for this Youth."
              actionLabel={
                uploadEnabled ? "Upload Document" : undefined
              }
              actionIcon={Upload}
              onAction={
                uploadEnabled
                  ? () => setUploadOpen(true)
                  : undefined
              }
            />
          </TableShell>
        )}

      {canView && load === "ready" && documents.length > 0 && (isMobile ? (
        <div id={tableId} tabIndex={-1}>
          {/* The table's sortable, filterable headers as Sort + Filters. */}
          <div className="flex flex-col gap-2 px-4 pt-4">
            <MobileSortControl
              options={DOC_COLUMNS.map((c) => ({
                value: c.key,
                label: c.label,
              }))}
              value={sortCol}
              direction={sortDir}
              onSort={(v) => handleSort(v as DocColumn)}
            />
            <MobileFilterSheet
              filters={DOC_COLUMNS.map((c) => {
                // Same filter state as the header ColumnFilter; options
                // show the same labels (M/D/YYYY dates, "Blank").
                const raw = filterOptions(documents, c.key);
                const toLabel = optionLabel(c.key);
                return {
                  key: c.key,
                  label: c.label,
                  options: raw.map(toLabel),
                  value: (filters[c.key] ?? []).map(toLabel),
                  onValueChange: (v: string[]) => {
                    setFilters((f) => ({
                      ...f,
                      [c.key]: raw.filter((o) =>
                        v.includes(toLabel(o)),
                      ),
                    }));
                    setPage(1);
                  },
                };
              })}
            />
          </div>
          {result.totalRows === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8">
              <p>
                No documents match the selected
                filters.
              </p>
              {activeFilters && (
                <Button
                  variant="link-info"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <MobileCardList label="Documents">
              {result.groups.map((g) => (
                <Fragment key={g.folder}>
                  <li className="font-semibold [overflow-wrap:anywhere]">
                    {g.folder}{" "}
                    <span className="font-normal text-[var(--slds-g-color-text-weak)]">
                      ({g.total})
                      {g.continued ? " — continued" : ""}
                    </span>
                  </li>
                  {g.rows.map((d) => (
                    <MobileRecordCard
                      key={d.id}
                      title={
                        <button
                          type="button"
                          ref={(el) => {
                            if (el)
                              linkRefs.current.set(d.id, el);
                            else linkRefs.current.delete(d.id);
                          }}
                          onClick={() => setViewId(d.id)}
                          className="min-h-11 text-left font-medium break-words [overflow-wrap:anywhere] text-primary hover:underline focus-visible:underline outline-none"
                          style={{ fontSize: "inherit" }}
                        >
                          {d.documentName}
                        </button>
                      }
                      fields={[
                        ["Document Type", d.documentType],
                        [
                          "Folder",
                          <span className="inline-flex items-center gap-1">
                            {d.restricted && (
                              <Lock
                                className="h-3 w-3"
                                aria-label="Restricted"
                              />
                            )}
                            {d.effectiveFolder}
                          </span>,
                        ],
                        ["Date Filed", isoToMdy(d.dateFiled)],
                        ...(youthId
                          ? ([
                              ["Attestation Status", attestationCell(d)],
                            ] as [string, React.ReactNode][])
                          : []),
                      ]}
                      moreFields={[
                        ["Date Executed", isoToMdy(d.dateExecuted)],
                        [
                          "Expiration Date",
                          isoToMdy(d.expirationDate),
                        ],
                      ]}
                      badges={
                        renewed.has(d.id) && (
                          <Badge variant="info">Renewal requested</Badge>
                        )
                      }
                      menuLabel={d.documentName}
                      menu={(() => {
                        const items = [
                          ...(renewOnPhone &&
                          isRenewable(d.documentType) &&
                          !renewed.has(d.id)
                            ? [
                                {
                                  label: "Click to renew",
                                  icon: <RefreshCw aria-hidden="true" />,
                                  onSelect: () => requestRenewal(d.id),
                                },
                              ]
                            : []),
                          ...(youthId && isAttestationEligible(d.documentType)
                            ? [
                                {
                                  label: "Send for Attestation",
                                  icon: <Send aria-hidden="true" />,
                                  onSelect: () =>
                                    setSendTarget(attestationRef(d)),
                                },
                              ]
                            : []),
                        ];
                        return items.length ? items : undefined;
                      })()}
                    />
                  ))}
                </Fragment>
              ))}
            </MobileCardList>
          )}
          {result.totalPages > 1 ? (
            <MobilePager
              page={result.page}
              totalPages={result.totalPages}
              onPrevious={() => setPage(result.page - 1)}
              onNext={() => setPage(result.page + 1)}
            />
          ) : (
            <div className="px-4 py-2.5 border-t border-border">
              <PaginationInfo
                start={result.start}
                end={result.end}
                total={result.totalRows}
                label="Documents"
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div>
            <Table id={tableId} tabIndex={-1}>
              <TableHeader>
                <TableRow>
                  {DOC_COLUMNS.map((c) =>
                    renderHeader(c.key, c.label),
                  )}
                  {youthId && (
                    <>
                      <TableHead variant="slds" size="md">
                        Attestation Status
                      </TableHead>
                      <TableHead variant="slds" size="md">
                        Actions
                      </TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.totalRows === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columnCount}>
                      <div className="flex flex-col items-center gap-2 py-8">
                        <p>
                          No documents match the selected
                          filters.
                        </p>
                        {activeFilters && (
                          <Button
                            variant="link-info"
                            onClick={clearFilters}
                          >
                            Clear filters
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  result.groups.map((g) => (
                    <Fragment key={g.folder}>
                      <TableRow className="bg-[var(--slds-g-color-background-alt)] hover:bg-[var(--slds-g-color-background-alt)]">
                        <TableCell
                          colSpan={columnCount}
                          className="px-4 font-semibold whitespace-normal [overflow-wrap:anywhere]"
                        >
                          {g.folder}{" "}
                          <span className="font-normal text-[var(--slds-g-color-text-weak)]">
                            ({g.total})
                            {g.continued ? " — continued" : ""}
                          </span>
                        </TableCell>
                      </TableRow>
                      {g.rows.map((d) => (
                        <TableRow key={d.id}>
                          <TableCell className="px-4 max-w-[13rem] whitespace-normal [overflow-wrap:anywhere]">
                            <Button
                              type="button"
                              variant="link"
                              size="inline"
                              ref={(el) => {
                                if (el)
                                  linkRefs.current.set(
                                    d.id,
                                    el,
                                  );
                                else
                                  linkRefs.current.delete(d.id);
                              }}
                              onClick={() => setViewId(d.id)}
                              className="min-w-0 max-w-full justify-start whitespace-normal text-left [overflow-wrap:anywhere]"
                            >
                              {d.documentName}
                            </Button>
                          </TableCell>
                          <TableCell className="px-4 whitespace-normal [overflow-wrap:anywhere]">
                            {d.documentType}
                          </TableCell>
                          <TableCell className="px-4 whitespace-normal [overflow-wrap:anywhere]">
                            <span className="inline-flex items-center gap-1">
                              {d.restricted && (
                                <Lock
                                  className="h-3 w-3"
                                  aria-label="Restricted"
                                />
                              )}
                              {d.effectiveFolder}
                            </span>
                          </TableCell>
                          <TableCell className="px-4 whitespace-nowrap">
                            {isoToMdy(d.dateFiled)}
                          </TableCell>
                          <TableCell className="px-4 whitespace-nowrap">
                            {isoToMdy(d.dateExecuted)}
                          </TableCell>
                          <TableCell className="px-4 whitespace-nowrap">
                            {isoToMdy(d.expirationDate)}
                          </TableCell>
                          {youthId && (
                            <>
                              <TableCell className="px-4">
                                {attestationCell(d)}
                              </TableCell>
                              <TableCell className="px-4">
                                {isAttestationEligible(d.documentType) && (
                                  <Button
                                    size="xs"
                                    variant="outline-primary"
                                    onClick={() =>
                                      setSendTarget(attestationRef(d))
                                    }
                                  >
                                    <Send aria-hidden="true" />
                                    Send for Attestation
                                  </Button>
                                )}
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      ))}
                    </Fragment>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="px-4 py-2.5 border-t border-border">
            {result.totalPages > 1 ? (
              <TablePaginationBar
                className="w-full"
                start={result.start}
                end={result.end}
                total={result.totalRows}
                countLabel="Documents"
                currentPage={result.page}
                totalPages={result.totalPages}
                onPrevious={() => setPage(result.page - 1)}
                onNext={() => setPage(result.page + 1)}
              />
            ) : (
              <PaginationInfo
                start={result.start}
                end={result.end}
                total={result.totalRows}
                label="Documents"
              />
            )}
          </div>
        </>
      ))}

      {canView && youthId && (
        <LegacyDocuments youthId={youthId} />
      )}

      <YouthDocumentRecordDialog
        document={editId ? null : viewDoc}
        scope={scope}
        youthName={youthName}
        onClose={() => {
          const id = viewId;
          setViewId(null);
          // Drop the deep-link param so refresh/back don't reopen it.
          if (searchParams.has("document")) {
            const next = new URLSearchParams(searchParams);
            next.delete("document");
            setSearchParams(next, { replace: true });
          }
          requestAnimationFrame(() =>
            (id ? linkRefs.current.get(id) : null)?.focus(),
          );
        }}
        onEdit={(d) => setEditId(d.id)}
      />

      {sendTarget && youthId && (
        <SendForAttestationDialog
          youthId={youthId}
          youthName={youthName}
          documents={[sendTarget]}
          onClose={() => setSendTarget(null)}
        />
      )}
      {detailsTarget && youthId && (
        <AttestationDetailsDialog
          youthId={youthId}
          youthName={youthName}
          documentKey={detailsTarget.documentKey}
          documentName={detailsTarget.documentName}
          onClose={() => setDetailsTarget(null)}
        />
      )}

      {/* Mounted only while open so every session starts from a fresh
          form. */}
      {uploadOpen && (
        <YouthDocumentFormDialog
          mode="create"
          scope={scope}
          document={null}
          open
          onActivityChange={setActivity}
          onClose={() => setUploadOpen(false)}
          onSaved={() => {
            setUploadOpen(false);
            setPage(1);
          }}
        />
      )}

      {editDoc && (
        <YouthDocumentFormDialog
          key={editDoc.id}
          mode="edit"
          scope={scope}
          document={editDoc}
          open
          onActivityChange={setActivity}
          onClose={() => setEditId(null)}
          onSaved={() => setEditId(null)}
        />
      )}
    </div>
  );

  // Development only: one guarded handler for every demo persona switcher.
  return import.meta.env.DEV ? (
    <PersonaSwitchProvider
      dirty={activity.dirty}
      busy={activity.busy}
      onSwitched={() => {
        // Close every document dialog; their state unmounts with them.
        setViewId(null);
        setEditId(null);
        setUploadOpen(false);
        setSendTarget(null);
        setDetailsTarget(null);
        setActivity({ dirty: false, busy: false });
      }}
    >
      {content}
    </PersonaSwitchProvider>
  ) : (
    content
  );
}
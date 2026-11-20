import { useMemo, useState } from "react";
import {
  Download,
  FileText,
  Plus,
  Search,
  Upload,
} from "@/app/lib/lucide-icons";
import { toast } from "sonner@2.0.3";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  ADMISSIONS_CHECKLIST_SECTIONS,
  type AdmissionsChecklistItemDefinition,
  type AdmissionsChecklistSectionDefinition,
} from "../../data/admissionsDocumentChecklistCatalog";
import {
  addChecklistLine,
  linkChecklistDocument,
  updateChecklistLine,
  useAdmissionsDocumentChecklist,
  type AdmissionsChecklistLine,
} from "../../data/admissionsDocumentChecklistStore";
import { useROIRecords } from "../../data/roiTrackingStore";
import {
  defaultDateFiled,
  useYouthDocuments,
} from "../../data/youthDocumentStore";
import type {
  DocumentOwnerScope,
  YouthDocument,
} from "../../data/youthDocumentTypes";
import { isoToMdy } from "../../lib/dateFormat";
import {
  scopeDisplayName,
  scopeKey,
} from "../../lib/youthDocumentOwner";
import { buildTablePdf } from "../../lib/simplePdf";
import { ROITrackingSection } from "./ROITrackingSection";
import { YouthDocumentFormDialog } from "./youth-documents/YouthDocumentFormDialog";

type StatusFilter = "all" | "received" | "pending" | "not-applicable";

const statusOf = (line: AdmissionsChecklistLine): Exclude<StatusFilter, "all"> =>
  line.notApplicable
    ? "not-applicable"
    : line.received
      ? "received"
      : "pending";

function StatusBadge({ line }: { line: AdmissionsChecklistLine }) {
  const status = statusOf(line);
  if (status === "received")
    return (
      <Badge variant="success" bordered>
        Received
      </Badge>
    );
  if (status === "not-applicable")
    return (
      <Badge variant="neutral" bordered>
        N/A
      </Badge>
    );
  return (
    <Badge variant="warning" bordered>
      Pending
    </Badge>
  );
}

function downloadFolderPdf({
  section,
  lines,
  documents,
  ownerName,
}: {
  section: AdmissionsChecklistSectionDefinition;
  lines: AdmissionsChecklistLine[];
  documents: Map<string, YouthDocument>;
  ownerName: string;
}) {
  const rows = section.items.flatMap((item) =>
    lines
      .filter((line) => line.itemId === item.id)
      .map((line, index) => {
        const document = line.documentId
          ? documents.get(line.documentId)
          : undefined;
        return [
          `${item.name}${index ? ` #${index + 1}` : ""}`,
          item.formCodes ? line.language : "—",
          statusOf(line) === "not-applicable"
            ? "N/A"
            : line.received
              ? "Received"
              : "Pending",
          document?.dateFiled || line.dateFiled
            ? isoToMdy(document?.dateFiled ?? line.dateFiled)
            : "—",
          document?.dateExecuted || line.dateExecuted
            ? isoToMdy(document?.dateExecuted ?? line.dateExecuted)
            : "—",
        ];
      }),
  );
  const blob = buildTablePdf({
    title: section.name,
    subtitle: `${ownerName} · Admissions Documents Checklist`,
    note: "US 19679 prototype checklist data.",
    columns: [
      "Document",
      "Version",
      "Status",
      "Date Filed",
      "Date Executed",
    ],
    rows,
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${section.id}-checklist.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}

function ChecklistRow({
  item,
  line,
  instanceIndex,
  checklistKey,
  document,
  disabled,
  onUpload,
  onAddMore,
}: {
  item: AdmissionsChecklistItemDefinition;
  line: AdmissionsChecklistLine;
  instanceIndex: number;
  checklistKey: string;
  document?: YouthDocument;
  disabled: boolean;
  onUpload: (
    item: AdmissionsChecklistItemDefinition,
    line: AdmissionsChecklistLine,
  ) => void;
  onAddMore: (item: AdmissionsChecklistItemDefinition) => void;
}) {
  const dateFiled = document?.dateFiled ?? line.dateFiled;
  const dateExecuted = document?.dateExecuted ?? line.dateExecuted;
  const bilingual = !!item.formCodes?.Spanish;
  const formCode = item.formCodes?.[line.language];

  const update = (
    patch: Parameters<typeof updateChecklistLine>[2],
    successMessage?: string,
  ) => {
    if (!updateChecklistLine(checklistKey, line.id, patch)) {
      toast.error("The checklist change could not be saved.");
      return;
    }
    if (successMessage) toast.success(successMessage);
  };

  return (
    <TableRow>
      <TableCell wrap className="min-w-64 px-4 py-3">
        <div className="flex items-start gap-2">
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slds-g-color-text-weak)]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="slds-text-4 font-medium text-[var(--slds-g-color-text-default)]">
              {item.name}
              {instanceIndex > 0 ? ` #${instanceIndex + 1}` : ""}
              {item.required && (
                <span className="ml-1 text-destructive" aria-label="Required">
                  *
                </span>
              )}
            </div>
            {formCode && !item.name.startsWith(formCode) && (
              <div className="mt-0.5 slds-text-2 text-[var(--slds-g-color-text-weak)]">
                {formCode}
              </div>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell className="min-w-32 px-4 py-3">
        {bilingual ? (
          <Select
            value={line.language}
            disabled={disabled || line.notApplicable}
            onValueChange={(language) =>
              update({
                language: language as AdmissionsChecklistLine["language"],
              })
            }
          >
            <SelectTrigger
              size="sm"
              aria-label={`Version for ${item.name}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="English">English</SelectItem>
              <SelectItem value="Spanish">Spanish</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <span className="slds-text-3 text-[var(--slds-g-color-text-weak)]">
            —
          </span>
        )}
      </TableCell>
      <TableCell className="px-4 py-3">
        <div className="flex items-center gap-2">
          <Checkbox
            checked={line.received}
            disabled={disabled || line.notApplicable}
            aria-label={`Received ${item.name}${instanceIndex ? ` ${instanceIndex + 1}` : ""}`}
            onCheckedChange={(checked) =>
              update({ received: checked === true })
            }
          />
          <span className="slds-text-3 text-[var(--slds-g-color-text-default)]">
            Received
          </span>
        </div>
      </TableCell>
      <TableCell className="px-4 py-3 slds-text-3 text-[var(--slds-g-color-text-weak)]">
        {dateFiled ? isoToMdy(dateFiled) : "—"}
      </TableCell>
      <TableCell className="px-4 py-3 slds-text-3 text-[var(--slds-g-color-text-weak)]">
        {dateExecuted ? isoToMdy(dateExecuted) : "—"}
      </TableCell>
      <TableCell className="px-4 py-3">
        <StatusBadge line={line} />
      </TableCell>
      <TableCell className="min-w-56 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            disabled={disabled || line.notApplicable}
            onClick={() => onUpload(item, line)}
          >
            <Upload aria-hidden="true" />
            {line.documentId ? "Upload Another" : "Upload"}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            disabled={disabled}
            onClick={() =>
              update(
                { notApplicable: !line.notApplicable },
                line.notApplicable
                  ? "Checklist item restored."
                  : "Checklist item marked N/A.",
              )
            }
          >
            {line.notApplicable ? "Restore" : "N/A"}
          </Button>
          {item.repeatable && instanceIndex === 0 && (
            <Button
              size="xs"
              variant="ghost"
              disabled={disabled}
              onClick={() => onAddMore(item)}
            >
              <Plus aria-hidden="true" />
              Add more
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function FolderAccordion({
  section,
  lines,
  documents,
  checklistKey,
  ownerName,
  disabled,
  onUpload,
  onAddMore,
}: {
  section: AdmissionsChecklistSectionDefinition;
  lines: AdmissionsChecklistLine[];
  documents: Map<string, YouthDocument>;
  checklistKey: string;
  ownerName: string;
  disabled: boolean;
  onUpload: (
    item: AdmissionsChecklistItemDefinition,
    line: AdmissionsChecklistLine,
  ) => void;
  onAddMore: (item: AdmissionsChecklistItemDefinition) => void;
}) {
  const sectionLines = lines.filter((line) =>
    section.items.some((item) => item.id === line.itemId),
  );
  const received = sectionLines.filter((line) => line.received).length;

  return (
    <AccordionItem
      value={section.id}
      className="overflow-hidden rounded-[var(--slds-c-card-radius-border)] border border-border bg-card"
    >
      <div className="flex items-center gap-2 bg-[var(--slds-g-color-background-alt)] pr-3">
        <AccordionTrigger className="min-w-0 flex-1 px-3 py-2.5 hover:no-underline [&>svg]:order-first">
          <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <span className="truncate slds-text-4 font-semibold">
              {section.name}
            </span>
            <span className="shrink-0 slds-text-2 font-normal text-[var(--slds-g-color-text-weak)]">
              {received}/{sectionLines.length} received
            </span>
          </span>
        </AccordionTrigger>
        <Button
          size="xs"
          variant="outline"
          disabled={sectionLines.length === 0}
          onClick={(event) => {
            event.stopPropagation();
            const completeSection =
              ADMISSIONS_CHECKLIST_SECTIONS.find(
                (candidate) => candidate.id === section.id,
              ) ?? section;
            downloadFolderPdf({
              section: completeSection,
              lines,
              documents,
              ownerName,
            });
          }}
        >
          <Download aria-hidden="true" />
          PDF
        </Button>
      </div>
      <AccordionContent className="p-0">
        <Table className="min-w-[1040px]">
          <TableHeader>
            <TableRow hoverable={false}>
              <TableHead variant="slds">Document</TableHead>
              <TableHead variant="slds">Version</TableHead>
              <TableHead variant="slds">Received</TableHead>
              <TableHead variant="slds">Date Filed</TableHead>
              <TableHead variant="slds">
                Date Executed/Completed
              </TableHead>
              <TableHead variant="slds">Status</TableHead>
              <TableHead variant="slds">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {section.items.length === 0 ? (
              <TableRow hoverable={false}>
                <TableCell
                  colSpan={7}
                  className="px-4 py-6 text-center slds-text-3 text-[var(--slds-g-color-text-weak)]"
                >
                  No checklist documents are configured for this folder.
                </TableCell>
              </TableRow>
            ) : (
              section.items.flatMap((item) =>
                lines
                  .filter((line) => line.itemId === item.id)
                  .map((line, index) => (
                    <ChecklistRow
                      key={line.id}
                      item={item}
                      line={line}
                      instanceIndex={index}
                      checklistKey={checklistKey}
                      document={
                        line.documentId
                          ? documents.get(line.documentId)
                          : undefined
                      }
                      disabled={disabled}
                      onUpload={onUpload}
                      onAddMore={onAddMore}
                    />
                  )),
              )
            )}
          </TableBody>
        </Table>
      </AccordionContent>
    </AccordionItem>
  );
}

function ROIAccordion({
  scope,
  recordCount,
}: {
  scope: DocumentOwnerScope | null;
  recordCount: number;
}) {
  return (
    <AccordionItem
      value="releases-of-information"
      className="overflow-hidden rounded-[var(--slds-c-card-radius-border)] border border-border bg-card"
    >
      <AccordionTrigger className="px-3 py-2.5 text-left hover:no-underline [&>svg]:order-first">
        <span className="flex flex-1 items-center justify-between gap-3">
          <span className="slds-text-4 font-semibold">
            Releases of Information
          </span>
          <span className="slds-text-2 font-normal text-[var(--slds-g-color-text-weak)]">
            {recordCount} records
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="border-t border-border p-3">
        <ROITrackingSection scope={scope} />
      </AccordionContent>
    </AccordionItem>
  );
}

export function DocumentsChecklistPanel({
  scope,
}: {
  scope: DocumentOwnerScope | null;
}) {
  const checklist = useAdmissionsDocumentChecklist(scope);
  const youthDocuments = useYouthDocuments(scope);
  const roiRecords = useROIRecords(scope);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [uploadTarget, setUploadTarget] = useState<{
    item: AdmissionsChecklistItemDefinition;
    line: AdmissionsChecklistLine;
  } | null>(null);

  const documentMap = useMemo(
    () =>
      new Map(
        youthDocuments.documents.map((document) => [
          document.id,
          document,
        ]),
      ),
    [youthDocuments.documents],
  );

  const stats = useMemo(() => {
    const received = checklist.lines.filter((line) => line.received).length;
    const notApplicable = checklist.lines.filter(
      (line) => line.notApplicable,
    ).length;
    return {
      total: checklist.lines.length,
      received,
      notApplicable,
      pending: checklist.lines.length - received - notApplicable,
    };
  }, [checklist.lines]);

  const visibleSections = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ADMISSIONS_CHECKLIST_SECTIONS.filter((section) => {
      if (section.roi)
        return (
          filter === "all" &&
          (!query || section.name.toLowerCase().includes(query))
        );
      if (section.items.length === 0)
        return (
          filter === "all" &&
          (!query || section.name.toLowerCase().includes(query))
        );
      return section.items.some((item) => {
        const matchesSearch =
          !query ||
          item.name.toLowerCase().includes(query) ||
          Object.values(item.formCodes ?? {}).some((code) =>
            code.toLowerCase().includes(query),
          );
        const itemLines = checklist.lines.filter(
          (line) => line.itemId === item.id,
        );
        return (
          matchesSearch &&
          (filter === "all" ||
            itemLines.some((line) => statusOf(line) === filter))
        );
      });
    }).map((section) =>
      section.roi || (!search.trim() && filter === "all")
        ? section
        : {
            ...section,
            items: section.items.filter((item) => {
              const query = search.trim().toLowerCase();
              const matchesSearch =
                !query ||
                item.name.toLowerCase().includes(query) ||
                Object.values(item.formCodes ?? {}).some((code) =>
                  code.toLowerCase().includes(query),
                );
              return (
                matchesSearch &&
                (filter === "all" ||
                  checklist.lines
                    .filter((line) => line.itemId === item.id)
                    .some((line) => statusOf(line) === filter))
              );
            }),
          },
    );
  }, [checklist.lines, filter, search]);

  const ownerName = scope
    ? scopeDisplayName(scope)
    : "Unresolved Admissions record";
  const disabled = !scope || checklist.failed || !checklist.key;

  const handleAddMore = (item: AdmissionsChecklistItemDefinition) => {
    if (!addChecklistLine(checklist.key, item.id))
      toast.error("A new checklist line could not be added.");
    else toast.success(`Another ${item.name} line was added.`);
  };

  return (
    <div className="space-y-4 px-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="slds-text-6 font-semibold text-[var(--slds-g-color-text-default)]">
            Documents Checklist
          </h3>
          <p className="mt-0.5 slds-text-3 text-[var(--slds-g-color-text-weak)]">
            Complete documents in any order. Checklist updates do not change
            the Admissions stage.
          </p>
        </div>
      </div>

      <Card variant="section">
        <CardContent size="sm" className="flex flex-wrap items-center gap-5">
          {[
            ["Total", stats.total],
            ["Received", stats.received],
            ["Pending", stats.pending],
            ["N/A", stats.notApplicable],
          ].map(([label, value]) => (
            <div key={label} className="min-w-16">
              <div className="slds-text-6 font-semibold">{value}</div>
              <div className="slds-text-2 text-[var(--slds-g-color-text-weak)]">
                {label}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["received", "Received"],
              ["pending", "Pending"],
              ["not-applicable", "N/A"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? "default" : "outline"}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Input
          size="md"
          className="w-full sm:w-64"
          leadingIcon={
            <Search
              className="h-4 w-4 text-[var(--slds-g-color-text-weak)]"
              aria-hidden="true"
            />
          }
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search documents"
          aria-label="Search checklist documents"
        />
      </div>

      {disabled && (
        <div
          role="status"
          className="rounded-md border border-border bg-[var(--slds-g-color-background-alt)] px-4 py-3 slds-text-3 text-[var(--slds-g-color-text-weak)]"
        >
          {checklist.failed
            ? "Saved checklist data could not be read, so updates are disabled to prevent data loss."
            : "Checklist updates are unavailable until a Youth or Admissions record is resolved."}
        </div>
      )}

      {visibleSections.length ? (
        <Accordion
          type="multiple"
          defaultValue={["consent-forms", "consent-community-care"]}
          className="space-y-2"
        >
          {visibleSections.map((section) =>
            section.roi ? (
              <ROIAccordion
                key={section.id}
                scope={scope}
                recordCount={roiRecords.length}
              />
            ) : (
              <FolderAccordion
                key={section.id}
                section={section}
                lines={checklist.lines}
                documents={documentMap}
                checklistKey={checklist.key}
                ownerName={ownerName}
                disabled={disabled}
                onUpload={(item, line) =>
                  setUploadTarget({ item, line })
                }
                onAddMore={handleAddMore}
              />
            ),
          )}
        </Accordion>
      ) : (
        <div className="rounded-md border border-dashed border-border py-12 text-center">
          <FileText
            className="mx-auto mb-2 h-7 w-7 text-[var(--slds-g-color-text-weak)]"
            aria-hidden="true"
          />
          <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
            No checklist items match the current search and filter.
          </p>
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {uploadTarget && scope && (
        <YouthDocumentFormDialog
          mode="create"
          scope={scope}
          document={null}
          open
          initialValues={{
            documentType: uploadTarget.item.documentType,
            documentName: uploadTarget.item.documentName,
            dateFiled: defaultDateFiled(),
            dateExecuted: "",
          }}
          lockDocumentType
          lockDocumentName
          onClose={() => setUploadTarget(null)}
          onSaved={(document) => {
            const saved = linkChecklistDocument(
              scopeKey(scope),
              uploadTarget.line.id,
              document,
            );
            if (!saved) {
              toast.error(
                "The file was uploaded, but its checklist association could not be saved.",
              );
              return;
            }
            setUploadTarget(null);
          }}
        />
      )}
    </div>
  );
}

import catalogData from "./admissionsDocumentChecklistCatalogData.json";
import type { DocumentType } from "./youthDocumentTypes";

export type ChecklistLanguage = "English" | "Spanish";

export interface AdmissionsChecklistItemDefinition {
  id: string;
  /** Exact English Document Name from Youth File Documents_05.27.2026. */
  name: string;
  documentType: DocumentType;
  documentName: string;
  required: boolean;
  repeatable?: boolean;
  formCodes?: Partial<Record<ChecklistLanguage, string>>;
}

export interface AdmissionsChecklistSectionDefinition {
  id: string;
  /** Folder from the user story and spreadsheet. */
  name: string;
  items: readonly AdmissionsChecklistItemDefinition[];
  roi?: boolean;
}

/**
 * US 19679 approved checklist catalog, generated from
 * Youth File Documents_05.27.2026.csv:
 * - folder order follows the user story;
 * - item order follows Column H numerically within each folder;
 * - rows whose Column H value is n/a or blank are excluded;
 * - matching English/Spanish rows with the same order are one item.
 */
export const ADMISSIONS_CHECKLIST_SECTIONS =
  catalogData as unknown as readonly AdmissionsChecklistSectionDefinition[];

export const CHECKLIST_ITEM_BY_ID = new Map(
  ADMISSIONS_CHECKLIST_SECTIONS.flatMap((section) =>
    section.items.map(
      (checklistItem) => [checklistItem.id, checklistItem] as const,
    ),
  ),
);

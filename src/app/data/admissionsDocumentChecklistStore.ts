import { useSyncExternalStore } from "react";
import { scopeKey } from "../lib/youthDocumentOwner";
import {
  CHECKLIST_ITEM_BY_ID,
  type ChecklistLanguage,
} from "./admissionsDocumentChecklistCatalog";
import type {
  DocumentOwnerScope,
  YouthDocument,
} from "./youthDocumentTypes";

export interface AdmissionsChecklistLine {
  id: string;
  itemId: string;
  received: boolean;
  notApplicable: boolean;
  language: ChecklistLanguage;
  documentId: string | null;
  dateFiled: string;
  dateExecuted: string;
}

interface PersistedState {
  byScope: Record<string, AdmissionsChecklistLine[]>;
}

const STORAGE_KEY = "mh.admissionsDocumentChecklist.us19679.v2";
const EMPTY: AdmissionsChecklistLine[] = [];
const listeners = new Set<() => void>();
let failed = false;

function isLine(value: unknown): value is AdmissionsChecklistLine {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return false;
  const line = value as Record<string, unknown>;
  return (
    typeof line.id === "string" &&
    typeof line.itemId === "string" &&
    CHECKLIST_ITEM_BY_ID.has(line.itemId) &&
    typeof line.received === "boolean" &&
    typeof line.notApplicable === "boolean" &&
    (line.language === "English" || line.language === "Spanish") &&
    (line.documentId === null || typeof line.documentId === "string") &&
    typeof line.dateFiled === "string" &&
    typeof line.dateExecuted === "string"
  );
}

function read(): PersistedState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { byScope: {} };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    const byScope = (parsed as { byScope?: unknown }).byScope;
    if (!byScope || typeof byScope !== "object" || Array.isArray(byScope))
      return null;
    for (const lines of Object.values(byScope))
      if (!Array.isArray(lines) || !lines.every(isLine)) return null;
    return parsed as PersistedState;
  } catch {
    return null;
  }
}

const initial = read();
let state = initial ?? { byScope: {} };
failed = initial === null;

function emit() {
  listeners.forEach((listener) => listener());
}

function refresh() {
  const next = read();
  if (!next) {
    failed = true;
    state = { ...state };
    emit();
    return;
  }
  state = next;
  failed = false;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === STORAGE_KEY) refresh();
  });

function baseLine(itemId: string): AdmissionsChecklistLine {
  return {
    id: `${itemId}:1`,
    itemId,
    received: false,
    notApplicable: false,
    language: "English",
    documentId: null,
    dateFiled: "",
    dateExecuted: "",
  };
}

function materialize(saved: readonly AdmissionsChecklistLine[]) {
  const lines = [...saved];
  for (const itemId of CHECKLIST_ITEM_BY_ID.keys())
    if (!lines.some((line) => line.itemId === itemId))
      lines.push(baseLine(itemId));
  return lines;
}

function writeScope(
  key: string,
  update: (current: AdmissionsChecklistLine[]) => AdmissionsChecklistLine[],
): boolean {
  if (!key || failed) return false;
  const fresh = read();
  if (!fresh) {
    failed = true;
    emit();
    return false;
  }
  const current = materialize(fresh.byScope[key] ?? EMPTY);
  const next: PersistedState = {
    byScope: { ...fresh.byScope, [key]: update(current) },
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  failed = false;
  emit();
  return true;
}

export function useAdmissionsDocumentChecklist(
  scope: DocumentOwnerScope | null,
): { lines: AdmissionsChecklistLine[]; failed: boolean; key: string } {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  const key = scopeKey(scope);
  return {
    key,
    failed,
    lines: materialize(key ? snapshot.byScope[key] ?? EMPTY : EMPTY),
  };
}

export function updateChecklistLine(
  key: string,
  lineId: string,
  patch: Partial<
    Pick<
      AdmissionsChecklistLine,
      "received" | "notApplicable" | "language"
    >
  >,
): boolean {
  return writeScope(key, (lines) =>
    lines.map((line) =>
      line.id === lineId
        ? {
            ...line,
            ...patch,
            received: patch.notApplicable ? false : (patch.received ?? line.received),
          }
        : line,
    ),
  );
}

export function addChecklistLine(key: string, itemId: string): boolean {
  const definition = CHECKLIST_ITEM_BY_ID.get(itemId);
  if (!definition?.repeatable) return false;
  return writeScope(key, (lines) => [
    ...lines,
    {
      ...baseLine(itemId),
      id: `${itemId}:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    },
  ]);
}

export function linkChecklistDocument(
  key: string,
  lineId: string,
  document: YouthDocument,
): boolean {
  return writeScope(key, (lines) =>
    lines.map((line) =>
      line.id === lineId
        ? {
            ...line,
            documentId: document.id,
            dateFiled: document.dateFiled,
            dateExecuted: document.dateExecuted ?? "",
            received: true,
            notApplicable: false,
          }
        : line,
    ),
  );
}

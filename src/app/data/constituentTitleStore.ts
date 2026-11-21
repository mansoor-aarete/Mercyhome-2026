import { useSyncExternalStore } from "react";

export const CONSTITUENT_TITLE_OPTIONS = [
  "Care Manager",
  "Coordinator",
  "Director",
  "Manager",
  "Clinical Director",
  "Therapist",
  "Vice President",
  "Intern",
  "Other",
] as const;

export interface ConstituentTitle {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  notes: string;
}

type TitleMap = Record<string, ConstituentTitle[]>;

const STORAGE_KEY = "mh.constituentTitles.v1";
const EMPTY_MAP: TitleMap = {};
const listeners = new Set<() => void>();

const CURRENT_TITLE_BY_STAFF: Record<string, string> = {
  "9601": "Director",
  "9602": "Manager",
  "9603": "Care Manager",
};

const seededTitles = new Map<string, ConstituentTitle[]>();

function getSeedTitles(constituentId: string): ConstituentTitle[] {
  const cached = seededTitles.get(constituentId);
  if (cached) return cached;

  const titles = [
    {
      id: `${constituentId}-title-1`,
      title: CURRENT_TITLE_BY_STAFF[constituentId] ?? "Care Manager",
      startDate: "01/08/2024",
      endDate: "—",
      notes: "Primary community care responsibilities.",
    },
    {
      id: `${constituentId}-title-2`,
      title: "Coordinator",
      startDate: "06/12/2022",
      endDate: "12/15/2023",
      notes: "Coordinated constituent services and referrals.",
    },
    {
      id: `${constituentId}-title-3`,
      title: "Intern",
      startDate: "08/20/2021",
      endDate: "05/20/2022",
      notes: "Completed a supervised program internship.",
    },
  ];
  seededTitles.set(constituentId, titles);
  return titles;
}

function isTitle(value: unknown): value is ConstituentTitle {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return false;
  const title = value as Record<string, unknown>;
  return (
    typeof title.id === "string" &&
    typeof title.title === "string" &&
    typeof title.startDate === "string" &&
    typeof title.endDate === "string" &&
    typeof title.notes === "string"
  );
}

function readPersisted(): TitleMap | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_MAP;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;

    const map: TitleMap = {};
    for (const [constituentId, titles] of Object.entries(parsed)) {
      if (!Array.isArray(titles) || !titles.every(isTitle)) return null;
      map[constituentId] = titles;
    }
    return map;
  } catch {
    return null;
  }
}

let titleMap = readPersisted() ?? EMPTY_MAP;

function refresh() {
  const persisted = readPersisted();
  if (!persisted) return;
  titleMap = persisted;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === STORAGE_KEY) refresh();
  });
}

export function useConstituentTitles(
  constituentId: string,
): ConstituentTitle[] {
  const map = useSyncExternalStore(
    subscribe,
    () => titleMap,
    () => titleMap,
  );
  return map[constituentId] ?? getSeedTitles(constituentId);
}

export function useAllConstituentTitles(): TitleMap {
  return useSyncExternalStore(
    subscribe,
    () => titleMap,
    () => titleMap,
  );
}

export function titlesForConstituent(
  map: TitleMap,
  constituentId: string,
): ConstituentTitle[] {
  return map[constituentId] ?? getSeedTitles(constituentId);
}

function mdyTime(value: string): number {
  const [month, day, year] = value.split("/").map(Number);
  if (!month || !day || !year) return Number.NEGATIVE_INFINITY;
  return new Date(year, month - 1, day).getTime();
}

export function currentConstituentTitle(
  titles: readonly ConstituentTitle[],
): ConstituentTitle | undefined {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return [...titles]
    .filter(
      (title) =>
        mdyTime(title.startDate) <= today.getTime() &&
        (!title.endDate ||
          title.endDate === "—" ||
          mdyTime(title.endDate) >= today.getTime()),
    )
    .sort((a, b) => mdyTime(b.startDate) - mdyTime(a.startDate))[0];
}

export function addConstituentTitle(
  constituentId: string,
  title: ConstituentTitle,
): boolean {
  if (!isTitle(title)) return false;
  const persisted = readPersisted();
  if (!persisted) return false;
  const current =
    persisted[constituentId] ?? getSeedTitles(constituentId);
  const next = {
    ...persisted,
    [constituentId]: [...current, title],
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  titleMap = next;
  listeners.forEach((listener) => listener());
  return true;
}

export function updateConstituentTitle(
  constituentId: string,
  titleId: string,
  updates: ConstituentTitle,
): boolean {
  if (!isTitle(updates)) return false;
  const persisted = readPersisted();
  if (!persisted) return false;
  const current = persisted[constituentId] ?? getSeedTitles(constituentId);
  const next = {
    ...persisted,
    [constituentId]: current.map((title) =>
      title.id === titleId ? { ...updates, id: titleId } : title,
    ),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  titleMap = next;
  listeners.forEach((listener) => listener());
  return true;
}

export function deleteConstituentTitle(
  constituentId: string,
  titleId: string,
): boolean {
  const persisted = readPersisted();
  if (!persisted) return false;
  const current = persisted[constituentId] ?? getSeedTitles(constituentId);
  const next = {
    ...persisted,
    [constituentId]: current.filter((title) => title.id !== titleId),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  titleMap = next;
  listeners.forEach((listener) => listener());
  return true;
}

import { useSyncExternalStore } from "react";
import type { ConnectionSeries } from "./connectionRecurrence";

// Recurring Connection series (US 20507) — the series records, kept next to
// the youth's connections and stored exactly like youthConnectionStore:
// keyed by the stable Constituent ID, starting from the caller's `seed` the
// first time it is written, in memory only (prototype, no backend).
//
// A series record is NOT a connection: its occurrences are normal
// connections in youthConnectionStore (linked by seriesId), so every screen
// that reads connections sees the occurrences and never the series.

let seriesByYouth: Record<string, ConnectionSeries[]> = {};

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return seriesByYouth;
}

/** The only write path. Applies `update` to exactly one youth's series. */
export function updateConnectionSeries(
  youthId: string,
  update: ConnectionSeries[] | ((prev: ConnectionSeries[]) => ConnectionSeries[]),
  seed: ConnectionSeries[],
): void {
  const prev = seriesByYouth[youthId] ?? seed;
  const next = typeof update === "function" ? update(prev) : update;
  if (next === prev && seriesByYouth[youthId] !== undefined) return;
  seriesByYouth = { ...seriesByYouth, [youthId]: next };
  listeners.forEach((l) => l());
}

/** Reactive series for one youth (`seed` until first written). */
export function useConnectionSeries(youthId: string, seed: ConnectionSeries[]): ConnectionSeries[] {
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return all[youthId] ?? seed;
}

/** Every youth's saved series, by Constituent ID (overall Connections). */
export function useAllConnectionSeries(): Record<string, ConnectionSeries[]> {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Test-only reset. */
export function resetConnectionSeriesStore(): void {
  seriesByYouth = {};
  listeners.forEach((l) => l());
}

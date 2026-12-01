import { csvParse } from "d3";

export type Row = Record<string, unknown>;

const cache = new Map<string, Promise<unknown>>();

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Timestamps without an explicit offset are read as UTC and rendered in UTC, so the chart shows
 * the exact wall-clock times written in the file (market time), whatever the reader's timezone.
 */
export function parseValue(value: string): unknown {
  if (value === "") return null;
  const n = Number(value);
  if (!Number.isNaN(n) && value.trim() !== "") return n;
  if (ISO_DATE.test(value)) {
    const s = value.replace(" ", "T");
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(s);
    return new Date(s.length === 10 ? `${s}T00:00:00Z` : hasZone ? s : `${s}Z`);
  }
  return value;
}

export function loadData<T = Row[]>(src: string): Promise<T> {
  if (!cache.has(src)) {
    const promise = fetch(src).then(async (res) => {
      if (!res.ok) throw new Error(`Could not load ${src} (${res.status})`);
      if (src.endsWith(".json")) return res.json();
      return csvParse(await res.text()).map((row) => {
        const out: Row = {};
        for (const [k, v] of Object.entries(row)) out[k] = parseValue(v ?? "");
        return out;
      });
    });
    // Drop failed loads so "Try again" fetches afresh.
    promise.catch(() => cache.delete(src));
    cache.set(src, promise);
  }
  return cache.get(src) as Promise<T>;
}

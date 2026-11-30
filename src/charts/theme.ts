import { utcFormat } from "d3";

export const COLORS: Record<string, string> = {
  ink: "var(--chart-1)",
  accent: "var(--chart-2)",
  grey: "var(--chart-3)",
  light: "var(--chart-4)",
  blue: "var(--chart-5)",
};

const DEFAULT_ORDER = ["ink", "accent", "blue", "grey", "light"];

export function color(name: string | undefined, index: number): string {
  if (name) return COLORS[name] ?? name;
  return COLORS[DEFAULT_ORDER[index % DEFAULT_ORDER.length]];
}

/** Older groups fade into grey, the most recent group gets the accent colour. */
export function sequentialColors(n: number): string[] {
  const ramp = [COLORS.light, COLORS.grey, COLORS.ink];
  const context = Array.from({ length: Math.max(0, n - 1) }, (_, i) => ramp[Math.max(0, ramp.length - (n - 1) + i)]);
  return [...context, COLORS.accent];
}

export const baseStyle = {
  fontFamily: "var(--font-mono)",
  fontSize: "11px",
  color: "var(--muted)",
  background: "transparent",
  overflow: "visible",
};

export const tipStyle = {
  fill: "var(--surface)",
  stroke: "var(--line-strong)",
  fontFamily: "var(--font-sans)",
  fontSize: 12,
  textPadding: 10,
};

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "–";
  return value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const fmtDateTime = utcFormat("%-d %b %Y, %H:%M");
const fmtDate = utcFormat("%-d %b %Y");

export function formatDate(d: Date): string {
  return d.getUTCHours() || d.getUTCMinutes() ? fmtDateTime(d) : fmtDate(d);
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface LegendItem {
  label: string;
  color: string;
  opacity?: number;
}

export function renderLegend(el: HTMLElement | null, items: LegendItem[]) {
  if (!el) return;
  el.replaceChildren(
    ...items.map(({ label, color, opacity }) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      const swatch = document.createElement("i");
      swatch.style.background = color;
      if (opacity !== undefined) swatch.style.opacity = String(opacity);
      item.append(swatch, label);
      return item;
    }),
  );
}

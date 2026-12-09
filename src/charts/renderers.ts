import * as Plot from "@observablehq/plot";
import { mean, rollups, utcDay, utcFormat, utcHour, utcMonday, utcMonth } from "d3";
import { loadData, parseValue, type Row } from "./data";
import {
  MONTHS,
  baseStyle,
  color,
  formatDate,
  formatNumber,
  renderLegend,
  sequentialColors,
  tipStyle,
  type LegendItem,
} from "./theme";

export interface ChartSlots {
  canvas: HTMLElement;
  legend: HTMLElement | null;
  controls: HTMLElement | null;
  stats: HTMLElement | null;
  width: number;
  height: number;
}

type Config = Record<string, any>;

export type Renderer = (config: Config, slots: ChartSlots) => Promise<void>;

function mount(slots: ChartSlots, node: Element) {
  slots.canvas.replaceChildren(node);
}

function fmtX(value: unknown): string {
  return value instanceof Date ? formatDate(value) : String(value);
}

/* ---------- Time series (one or more columns of a wide CSV) ---------- */

interface Series {
  key: string;
  label?: string;
  color?: string;
}

const intervals = { hour: utcHour, day: utcDay, week: utcMonday, month: utcMonth } as const;

/** Mean of each series per calendar interval (UTC), skipping missing values. */
function resample(rows: Row[], x: string, keys: string[], interval: keyof typeof intervals): Row[] {
  const floor = intervals[interval];
  const groups = rollups(
    rows,
    (g) => Object.fromEntries(keys.map((k) => [k, mean(g, (r) => r[k] as number | null) ?? null])),
    (r) => floor.floor(r[x] as Date).valueOf(),
  );
  return groups.map(([t, values]) => ({ [x]: new Date(t), ...values })).sort((a, b) => +a[x]! - +b[x]!);
}

const line: Renderer = async (config, slots) => {
  const rows = await loadData<Row[]>(config.src);
  const x: string = config.x;
  const series: Series[] = config.series ?? [{ key: config.y }];
  const unit: string = config.unit ?? "";
  const digits: number = config.digits ?? 2;
  const curve = config.curve === "step" ? "step-after" : "linear";
  const colors = series.map((s, i) => color(s.color, i));
  const valid = rows.filter((r) => r[x] != null);
  const data = config.resample
    ? resample(valid, x, series.map((s) => s.key), config.resample)
    : valid;

  const band = config.band as { lower: string; upper: string; label?: string } | undefined;
  const legendItems: LegendItem[] = [];
  if (band) {
    legendItems.push({ label: band.label ?? "Band", color: colors[0], opacity: 0.25 });
  }
  if (series.length > 1 || band) {
    legendItems.push(...series.map((s, i) => ({ label: s.label ?? s.key, color: colors[i] })));
  }
  renderLegend(slots.legend, legendItems);

  const title = (d: Row) =>
    [
      fmtX(d[x]),
      ...series.map((s) => `${s.label ?? s.key}   ${formatNumber(d[s.key] as number, digits)} ${unit}`),
      ...(band
        ? [`${band.label ?? "Band"}   ${formatNumber(d[band.lower] as number, digits)}–${formatNumber(d[band.upper] as number, digits)} ${unit}`]
        : []),
    ].join("\n");

  const plot = Plot.plot({
    width: slots.width,
    height: slots.height,
    marginLeft: 44,
    marginRight: 12,
    marginTop: 26,
    marginBottom: 30,
    style: baseStyle,
    x: { type: data[0]?.[x] instanceof Date ? "utc" : "linear", label: null, tickSize: 0, tickPadding: 10, ticks: Math.round(slots.width / 110) },
    y: {
      label: unit || null,
      labelArrow: "none",
      labelAnchor: "top",
      grid: true,
      nice: true,
      zero: config.zero ?? true,
      tickSize: 0,
      tickPadding: 8,
      ticks: Math.round(slots.height / 60),
    },
    marks: [
      Plot.ruleY([0], { stroke: "var(--chart-axis)" }),
      ...(band
        ? [
            Plot.areaY(data, {
              x,
              y1: band.lower,
              y2: band.upper,
              fill: colors[0],
              fillOpacity: 0.16,
              curve,
            }),
          ]
        : []),
      // Drawn in reverse so the first series sits on top.
      ...series
        .map((s, i) =>
          Plot.line(data, {
            x,
            y: s.key,
            stroke: colors[i],
            strokeWidth: config.strokeWidth ?? (data.length > slots.width ? 1 : 1.5),
            curve,
          }),
        )
        .reverse(),
      Plot.ruleX(data, Plot.pointerX({ x, stroke: "var(--chart-axis)", strokeDasharray: "3,3" })),
      ...series.map((s, i) =>
        Plot.dot(data, Plot.pointerX({ x, y: s.key, r: 3.5, fill: colors[i], stroke: "var(--surface)", strokeWidth: 1.5 })),
      ),
      Plot.tip(data, Plot.pointerX({ x, y: series[0].key, title, ...tipStyle })),
    ],
  });
  mount(slots, plot);
};

/* ---------- Grouped bars (e.g. month on x, one bar per year) ---------- */

const bars: Renderer = async (config, slots) => {
  const rows = await loadData<Row[]>(config.src);
  const { x, group, y } = config as { x: string; group: string; y: string };
  const unit: string = config.unit ?? "";
  const digits: number = config.digits ?? 1;
  const data = rows.filter((r) => Number.isFinite(r[y] as number));
  const groups = [...new Set(data.map((r) => r[group]))].sort() as (string | number)[];
  const palette = config.colors?.map((c: string, i: number) => color(c, i)) ?? sequentialColors(groups.length);
  const tickFormat = config.xFormat === "month" ? (m: number) => MONTHS[m - 1] : undefined;
  const narrow = slots.width < 560;

  renderLegend(
    slots.legend,
    groups.map((g, i) => ({ label: String(g), color: palette[i] })),
  );

  const plot = Plot.plot({
    width: slots.width,
    height: slots.height,
    marginLeft: 44,
    marginRight: 4,
    marginTop: 26,
    marginBottom: 30,
    style: baseStyle,
    // Facets touch (padding 0) so the grid runs continuously; the gap between groups is x padding.
    fx: {
      label: null,
      axis: "bottom",
      padding: 0,
      tickSize: 0,
      tickPadding: 10,
      tickFormat: narrow && tickFormat ? (m: number) => MONTHS[m - 1][0] : tickFormat,
    },
    x: { axis: null, domain: groups, paddingInner: 0.1, paddingOuter: narrow ? 0.2 : 0.45 },
    y: {
      label: unit || null,
      labelArrow: "none",
      labelAnchor: "top",
      grid: true,
      nice: true,
      tickSize: 0,
      tickPadding: 8,
      ticks: Math.round(slots.height / 60),
    },
    color: { domain: groups, range: palette },
    marks: [
      Plot.barY(data, {
        fx: x,
        x: group,
        y,
        fill: group,
        rx: 1.5,
        title: (d: Row) =>
          `${tickFormat ? MONTHS[(d[x] as number) - 1] : d[x]} ${d[group]}\n${formatNumber(d[y] as number, digits)} ${unit}`,
        tip: tipStyle,
      }),
      Plot.ruleY([0], { stroke: "var(--chart-axis)" }),
    ],
  });
  mount(slots, plot);
};

/* ---------- Stacked bars (one bar per row of a wide CSV, one segment per series) ---------- */

const stacked: Renderer = async (config, slots) => {
  const rows = await loadData<Row[]>(config.src);
  const x: string = config.x;
  const series: Series[] = config.series;
  const unit: string = config.unit ?? "";
  const digits: number = config.digits ?? 1;
  const colors = series.map((s, i) => color(s.color, i));
  const labels = series.map((s) => s.label ?? s.key);
  const narrow = slots.width < 560;

  const valid = rows.filter((r) => r[x] != null);
  const keyOf = (d: Row) => (d[x] instanceof Date ? (d[x] as Date).toISOString() : String(d[x]));
  const tickOf = new Map<string, string>();
  valid.forEach((r, i) => {
    const v = r[x];
    if (!(v instanceof Date)) return tickOf.set(keyOf(r), String(v));
    const month = MONTHS[v.getUTCMonth()];
    const year = `’${String(v.getUTCFullYear()).slice(2)}`;
    const withYear = i === 0 || v.getUTCMonth() === 0;
    tickOf.set(keyOf(r), narrow ? (withYear ? `${month[0]} ${year}` : month[0]) : withYear ? `${month} ${year}` : month);
  });

  const long = valid.flatMap((r) =>
    series.map((s, i) => ({ x: keyOf(r), date: r[x], series: labels[i], value: (r[s.key] as number) ?? 0 })),
  );

  renderLegend(
    slots.legend,
    labels.map((label, i) => ({ label, color: colors[i] })),
  );

  const plot = Plot.plot({
    width: slots.width,
    height: slots.height,
    marginLeft: 44,
    marginRight: 4,
    marginTop: 26,
    marginBottom: 30,
    style: baseStyle,
    x: {
      label: null,
      domain: valid.map(keyOf),
      padding: narrow ? 0.2 : 0.3,
      tickSize: 0,
      tickPadding: 10,
      tickFormat: (k: string) => tickOf.get(k) ?? k,
    },
    y: {
      label: unit || null,
      labelArrow: "none",
      labelAnchor: "top",
      grid: true,
      nice: true,
      domain: config.max ? [0, config.max] : undefined,
      tickSize: 0,
      tickPadding: 8,
      ticks: Math.round(slots.height / 60),
    },
    color: { domain: labels, range: colors },
    marks: [
      Plot.barY(long, {
        x: "x",
        y: "value",
        fill: "series",
        order: labels,
        insetTop: 0.5,
        insetBottom: 0.5,
        title: (d: any) => `${fmtX(d.date)} · ${d.series}\n${formatNumber(d.value, digits)} ${unit}`,
        tip: tipStyle,
      }),
      Plot.ruleY([0], { stroke: "var(--chart-axis)" }),
    ],
  });
  mount(slots, plot);
};

/* ---------- Merit order (pay-as-bid offer stack with an optional extra bid) ---------- */

interface MeritData {
  block: string;
  product: string;
  unit: string;
  demand: number;
  /** [volume MW, price] pairs */
  bids: [number, number][];
}

interface Segment {
  x0: number;
  x1: number;
  price: number;
  kind: "accepted" | "rejected" | "mine" | "mine-rejected";
}

export function clearMeritOrder(bids: [number, number][], demand: number, mine?: { price: number; volume: number }) {
  const stack = [...bids]
    .map(([volume, price]) => ({ volume, price, mine: false }))
    .sort((a, b) => a.price - b.price);
  if (mine && mine.volume > 0) {
    const at = stack.findIndex((b) => b.price > mine.price);
    stack.splice(at === -1 ? stack.length : at, 0, { ...mine, mine: true });
  }

  const segments: Segment[] = [];
  let cum = 0;
  let marginal = 0;
  let awardedMine = 0;
  for (const b of stack) {
    const awarded = Math.max(0, Math.min(b.volume, demand - cum));
    if (awarded > 0) {
      segments.push({ x0: cum, x1: cum + awarded, price: b.price, kind: b.mine ? "mine" : "accepted" });
      marginal = b.price;
      if (b.mine) awardedMine = awarded;
    }
    if (awarded < b.volume) {
      segments.push({ x0: cum + awarded, x1: cum + b.volume, price: b.price, kind: b.mine ? "mine-rejected" : "rejected" });
    }
    cum += b.volume;
  }
  return { segments, marginal, awardedMine, offered: cum };
}

const meritFill: Record<Segment["kind"], string> = {
  accepted: "var(--chart-1)",
  rejected: "var(--chart-4)",
  mine: "var(--chart-2)",
  "mine-rejected": "var(--chart-2)",
};

const merit: Renderer = async (config, slots) => {
  const data = await loadData<MeritData>(config.src);
  const unit = config.unit ?? data.unit.replace("EUR", "€");
  const blockHours: number = config.blockHours ?? 4;
  const maxPrice = Math.max(...data.bids.map((b) => b[1]));

  const state = {
    price: config.bid?.price as number | undefined,
    volume: config.bid?.volume as number | undefined,
  };

  if (config.interactive && slots.controls && !slots.controls.dataset.ready) {
    slots.controls.dataset.ready = "1";
    state.price ??= 30;
    state.volume ??= 10;
    slots.controls.innerHTML = `
      <label class="slider"><span>Bid price <output data-out="price"></output></span>
        <input type="range" min="0" max="${Math.ceil(maxPrice)}" step="0.5" value="${state.price}" data-in="price" /></label>
      <label class="slider"><span>Bid volume <output data-out="volume"></output></span>
        <input type="range" min="1" max="40" step="1" value="${state.volume}" data-in="volume" /></label>`;
  }

  const inputs = slots.controls?.querySelectorAll<HTMLInputElement>("input[data-in]") ?? [];
  inputs.forEach((input) => {
    (state as any)[input.dataset.in!] = Number(input.value);
  });
  const outPrice = slots.controls?.querySelector<HTMLOutputElement>('[data-out="price"]');
  const outVolume = slots.controls?.querySelector<HTMLOutputElement>('[data-out="volume"]');
  if (outPrice) outPrice.value = `${formatNumber(state.price!, 1)} ${unit}`;
  if (outVolume) outVolume.value = `${state.volume} MW`;

  const mine = state.price !== undefined && state.volume ? { price: state.price, volume: state.volume } : undefined;
  const { segments, marginal, awardedMine, offered } = clearMeritOrder(data.bids, data.demand, mine);

  const legend: LegendItem[] = [
    { label: "Accepted", color: meritFill.accepted },
    { label: "Not accepted", color: meritFill.rejected },
  ];
  if (mine) legend.push({ label: "Our bid", color: meritFill.mine });
  renderLegend(slots.legend, legend);

  const mineSegment = segments.find((s) => s.kind === "mine" || s.kind === "mine-rejected");
  const plot = Plot.plot({
    width: slots.width,
    height: slots.height,
    marginLeft: 44,
    marginRight: 12,
    marginTop: 26,
    marginBottom: 40,
    style: baseStyle,
    x: { label: "Cumulative offered volume (MW)", labelArrow: "none", labelAnchor: "right", domain: [0, Math.ceil(offered / 10) * 10], tickSize: 0, tickPadding: 10 },
    y: {
      label: unit,
      labelArrow: "none",
      labelAnchor: "top",
      grid: true,
      nice: true,
      tickSize: 0,
      tickPadding: 8,
      domain: [0, maxPrice * 1.08],
    },
    marks: [
      Plot.rectY(segments, {
        x1: "x0",
        x2: "x1",
        y1: 0,
        y2: "price",
        fill: (d: Segment) => meritFill[d.kind],
        fillOpacity: (d: Segment) => (d.kind === "mine-rejected" ? 0.4 : 1),
        insetLeft: 0.4,
        insetRight: 0.4,
      }),
      Plot.ruleY([0], { stroke: "var(--chart-axis)" }),
      Plot.ruleX([data.demand], { stroke: "var(--ink)", strokeDasharray: "4,4", strokeWidth: 1.2 }),
      Plot.text([data.demand], {
        x: (d: number) => d,
        y: maxPrice * 1.06,
        text: () => `Procured volume · ${data.demand} MW`,
        textAnchor: "start",
        dx: 6,
        fill: "var(--ink)",
        stroke: "var(--surface)",
        strokeWidth: 5,
        paintOrder: "stroke",
      }),
      mineSegment
        ? Plot.text([mineSegment], {
            x: (d: Segment) => (d.x0 + d.x1) / 2,
            y: (d: Segment) => d.price,
            text: () => `Our bid · ${mine!.volume} MW @ ${formatNumber(mine!.price, 1)}`,
            dy: -10,
            fill: "var(--accent)",
            stroke: "var(--surface)",
            strokeWidth: 5,
            paintOrder: "stroke",
            fontWeight: 600,
          })
        : null,
      Plot.tip(
        segments,
        Plot.pointerX({
          x: (d: Segment) => (d.x0 + d.x1) / 2,
          y: "price",
          title: (d: Segment) =>
            `${d.kind.startsWith("mine") ? "Our bid" : "Bid"} · ${formatNumber(d.x1 - d.x0, 1)} MW\n${formatNumber(d.price, 2)} ${unit}\n${d.kind === "accepted" || d.kind === "mine" ? "Accepted" : "Not accepted"}`,
          ...tipStyle,
        }),
      ),
    ],
  });
  mount(slots, plot);

  if (slots.stats) {
    const stats: [string, string][] = [
      ["Procured", `${data.demand} MW`],
      ["Last accepted price", `${formatNumber(marginal, 2)} ${unit}`],
    ];
    if (mine) {
      stats.push(["Our award", `${formatNumber(awardedMine, 0)} / ${mine.volume} MW`]);
      stats.push(["Revenue (pay-as-bid)", `€${formatNumber(awardedMine * mine.price * blockHours, 0)} per ${blockHours}h block`]);
    }
    slots.stats.innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }
};

/* ---------- One hour of 4-second prices, with the quarter-hour view on top ----------
 * JSON: { bid, cycles: [{ time, cbmp }], qhs: [{ start, end, qh_mean, in_money_share, shortcut, model }] }.
 * Gaps in the thin line are cycles without a price. Each quarter-hour is labelled with what the
 * quarter-hour shortcut and the 4-second model make of the example bid. */

interface CycleData {
  bid: number;
  cycles: { time: string; cbmp: number | null }[];
  qhs: { start: string; end: string; qh_mean: number; in_money_share: number; shortcut: number; model: number }[];
}

const cycles: Renderer = async (config, slots) => {
  const raw = await loadData<CycleData>(config.src);
  const unit: string = config.unit ?? "€/MWh";
  const narrow = slots.width < 560;
  const points = raw.cycles.map((c) => ({ time: parseValue(c.time) as Date, cbmp: c.cbmp }));
  const qhs = raw.qhs.map((q) => ({ ...q, t0: parseValue(q.start) as Date, t1: parseValue(q.end) as Date }));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const label = (q: (typeof qhs)[number]) =>
    narrow
      ? `Mean ${Math.round(q.qh_mean)}
QH ${pct(q.shortcut)}
4 s ${pct(q.model)}`
      : `Quarter-hour mean ${Math.round(q.qh_mean)}
QH shortcut: ${pct(q.shortcut)}
4 s model: ${pct(q.model)}`;

  renderLegend(slots.legend, [
    { label: "4-second CBMP", color: color("accent", 0) },
    { label: "Quarter-hour mean", color: color("ink", 0) },
    { label: `Example bid: ${raw.bid} ${unit}`, color: color("grey", 0) },
  ]);

  const values = points.map((p) => p.cbmp).filter((v): v is number => v != null);
  const top = Math.max(...values, raw.bid) * 1.05;
  const tip = (d: { time: Date; cbmp: number | null }) =>
    `${utcFormatTime(d.time)}
${d.cbmp == null ? "No price" : `${formatNumber(d.cbmp, 1)} ${unit}`}`;

  const plot = Plot.plot({
    width: slots.width,
    height: slots.height,
    marginLeft: 44,
    marginRight: 12,
    marginTop: narrow ? 54 : 58,
    marginBottom: 30,
    style: baseStyle,
    x: { type: "utc", label: null, tickSize: 0, tickPadding: 10, ticks: qhs.map((q) => q.t0).concat([qhs[qhs.length - 1].t1]), tickFormat: utcFormatTime },
    y: { label: unit, labelArrow: "none", labelAnchor: "top", grid: true, domain: [0, top], nice: true, tickSize: 0, tickPadding: 8, ticks: Math.round(slots.height / 60) },
    marks: [
      Plot.ruleY([0], { stroke: "var(--chart-axis)" }),
      Plot.ruleX(qhs.slice(1), { x: "t0", stroke: "var(--line-strong)" }),
      Plot.ruleY([raw.bid], { stroke: color("grey", 0), strokeDasharray: "5,4", strokeWidth: 1.5 }),
      Plot.line(points, { x: "time", y: "cbmp", stroke: color("accent", 0), strokeWidth: 1.2 }),
      Plot.ruleY(qhs, { x1: "t0", x2: "t1", y: "qh_mean", stroke: color("ink", 0), strokeWidth: 3.5, insetLeft: 4, insetRight: 4 }),
      Plot.text(qhs, {
        x: (q: (typeof qhs)[number]) => new Date((+q.t0 + +q.t1) / 2),
        frameAnchor: "top",
        dy: narrow ? -50 : -54,
        lineAnchor: "top",
        text: label,
        fill: "var(--ink)",
        fontFamily: "var(--font-sans)",
        fontSize: narrow ? 10 : 11.5,
        lineHeight: 1.25,
      }),
      Plot.ruleX(points, Plot.pointerX({ x: "time", stroke: "var(--chart-axis)", strokeDasharray: "3,3" })),
      Plot.tip(points, Plot.pointerX({ x: "time", y: "cbmp", title: tip, ...tipStyle })),
    ],
  });
  mount(slots, plot);
};

const utcFormatTime = utcFormat("%H:%M");

export const renderers: Record<string, Renderer> = { line, bars, stacked, merit, cycles };

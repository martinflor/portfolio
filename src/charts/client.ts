import { renderers } from "./renderers";

type Config = Record<string, any> & { type: string; views?: (Record<string, any> & { label: string })[] };
const still = matchMedia("(prefers-reduced-motion: reduce)");
// Quart ease-out: lands softly while the leading edge still visibly travels the axis.
const SWEEP = "cubic-bezier(0.25, 1, 0.5, 1)";
/** Plot marks that carry the data; everything else (axes, grid, tips) stays put. */
const DATA_MARKS = new Set(["line", "area", "bar", "rect", "dot", "cell", "link"]);
/** Annotations drawn on top of the data: they arrive once the data is in place. */
const NOTE_MARKS = new Set(["rule", "text"]);
// view-box: every mark group clips against the same frame, so mixed marks sweep in step.
const HIDDEN = "inset(0 100% 0 0) view-box";
const SHOWN = "inset(0 0% 0 0) view-box";

function markGroups(canvas: HTMLElement) {
  const svg = canvas.querySelector("svg");
  const groups = svg ? [...svg.children].filter((g): g is SVGGElement => g instanceof SVGGElement) : [];
  const label = (g: SVGGElement) => g.getAttribute("aria-label") ?? "";
  return {
    marks: groups.filter((g) => DATA_MARKS.has(label(g))),
    notes: groups.filter((g) => NOTE_MARKS.has(label(g))),
  };
}

/** Before the reveal, every fresh render is held in its pre-sweep state. */
function holdHidden(canvas: HTMLElement) {
  const { marks, notes } = markGroups(canvas);
  for (const g of marks) g.style.clipPath = HIDDEN;
  for (const g of notes) g.style.opacity = "0";
}

/**
 * The one authored moment: the first time a chart is on screen, its data sweeps in along the
 * x-axis (time, or cumulative volume for merit orders), the direction it is meant to be read.
 * Annotations land as the sweep settles. Later redraws (view switch, resize, sliders) are instant.
 */
function sweepIn(canvas: HTMLElement) {
  const { marks, notes } = markGroups(canvas);
  for (const g of marks) {
    g.animate([{ clipPath: HIDDEN }, { clipPath: SHOWN }], { duration: 800, easing: SWEEP });
    g.style.clipPath = "";
  }
  for (const g of notes) {
    g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 560, easing: "ease-out", fill: "backwards" });
    g.style.opacity = "";
  }
}

function showStatus(canvas: HTMLElement, message: string, retry?: () => void) {
  const box = document.createElement("div");
  box.className = "chart-status";
  box.setAttribute("role", "status");
  const text = document.createElement("p");
  text.textContent = message;
  box.append(text);
  if (retry) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn--ghost";
    button.textContent = "Try again";
    button.addEventListener("click", retry);
    box.append(button);
  }
  canvas.replaceChildren(box);
}

function setup(root: HTMLElement) {
  const config = JSON.parse(root.dataset.chart!) as Config;
  const canvas = root.querySelector<HTMLElement>("[data-canvas]")!;
  const legend = root.querySelector<HTMLElement>("[data-legend]");
  const controls = root.querySelector<HTMLElement>("[data-controls]");
  const stats = root.querySelector<HTMLElement>("[data-stats]");
  const views = config.views ?? [];
  let active = 0;
  let width = 0;
  let pending = false;
  // Reduced motion: charts simply appear, with nothing held back.
  let revealed = still.matches;
  let watching = false;

  const watchForReveal = () => {
    if (watching) return;
    watching = true;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watcher.disconnect();
        revealed = true;
        sweepIn(canvas);
      },
      { threshold: 0.35 },
    );
    watcher.observe(root);
  };

  const render = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(async () => {
      pending = false;
      const { views: _views, ...base } = config;
      const merged = { ...base, ...(views[active] ?? {}) };
      const renderer = renderers[merged.type];
      if (!renderer) return;
      root.setAttribute("aria-busy", "true");
      try {
        await renderer(merged, { canvas, legend, controls, stats, width: canvas.clientWidth, height: canvas.clientHeight });
        root.dataset.state = "ready";
        if (!revealed) {
          holdHidden(canvas);
          watchForReveal();
        }
      } catch (error) {
        root.dataset.state = "error";
        showStatus(canvas, "The data for this chart didn't load. Check your connection, then try again.", () => {
          showStatus(canvas, "Loading data…");
          render();
        });
        console.error(error);
      } finally {
        root.removeAttribute("aria-busy");
      }
    });
  };

  if (views.length > 1 && controls) {
    const group = document.createElement("div");
    group.className = "segmented";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Chart view");
    views.forEach((view, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = view.label;
      button.setAttribute("aria-pressed", String(i === active));
      button.addEventListener("click", () => {
        if (i === active) return;
        active = i;
        group.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
        render();
      });
      group.append(button);
    });
    controls.prepend(group);
  }

  controls?.addEventListener("input", render);

  new ResizeObserver(() => {
    if (canvas.clientWidth !== width) {
      width = canvas.clientWidth;
      render();
    }
  }).observe(canvas);
}

const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      setup(entry.target as HTMLElement);
    }
  },
  { rootMargin: "300px 0px" },
);

document.querySelectorAll<HTMLElement>("[data-chart]").forEach((el) => observer.observe(el));

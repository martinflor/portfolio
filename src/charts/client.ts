import { renderers } from "./renderers";

type Config = Record<string, any> & { type: string; views?: (Record<string, any> & { label: string })[] };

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

  const render = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(async () => {
      pending = false;
      const { views: _views, ...base } = config;
      const merged = { ...base, ...(views[active] ?? {}) };
      const renderer = renderers[merged.type];
      if (!renderer) return;
      try {
        await renderer(merged, { canvas, legend, controls, stats, width: canvas.clientWidth, height: canvas.clientHeight });
        root.dataset.state = "ready";
      } catch (error) {
        root.dataset.state = "error";
        canvas.textContent = "This chart could not be loaded.";
        console.error(error);
      }
    });
  };

  if (views.length > 1 && controls) {
    const group = document.createElement("div");
    group.className = "segmented";
    group.setAttribute("role", "group");
    views.forEach((view, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = view.label;
      button.setAttribute("aria-pressed", String(i === active));
      button.addEventListener("click", () => {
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

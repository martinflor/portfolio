export const SITE = {
  name: "Florian Martin",
  title: "Florian Martin — Energy markets, optimisation & data",
  description:
    "Florian Martin writes data-first insights on energy markets: balancing, flexibility and power prices.",
  role: "Business Analyst & Product Owner",
  company: "Irex Consulting",
  email: "martinflor.eng@gmail.com",
  linkedin: "https://www.linkedin.com/in/florian-martin-554350239/",
  github: "https://github.com/martinflor",
};

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Prefix an internal path with the deployment base (e.g. /portfolio). */
export function url(path = "/"): string {
  return `${base}/${path.replace(/^\//, "")}`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function readingTime(body = ""): number {
  const text = body
    .replace(/^import .*$/gm, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

import rss from "@astrojs/rss";
import { getInsights } from "../lib/posts";
import { SITE, url } from "../lib/site";

export async function GET(context) {
  const posts = await getInsights();
  return rss({
    title: `${SITE.name} — NRGY DIARY`,
    description: SITE.description,
    site: new URL(url("/"), context.site),
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      categories: [post.data.category, ...post.data.tags],
      link: url(`/nrgy-diary/${post.id}/`),
    })),
  });
}

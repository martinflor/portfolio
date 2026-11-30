import { getCollection, type CollectionEntry } from "astro:content";

export type Insight = CollectionEntry<"insights">;

export async function getInsights(): Promise<Insight[]> {
  const posts = await getCollection("insights", ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

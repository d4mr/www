import { getCollection, type CollectionEntry } from "astro:content";

export type Project = CollectionEntry<"project">;

export async function getAllProjects(): Promise<Project[]> {
  const projects = await getCollection("project", ({ data }) => {
    return import.meta.env.PROD ? !data.draft : true;
  });

  return projects.sort((a, b) => a.data.order - b.data.order);
}

export async function getFeaturedProjects(): Promise<Project[]> {
  return (await getAllProjects()).filter((project) => project.data.featured);
}

export async function getProjectsByTag(tag: string): Promise<Project[]> {
  const projects = await getAllProjects();
  return projects.filter((project) =>
    project.data.tags.includes(tag.toLowerCase())
  );
}

const linkLabels = { report: "Read the full report", site: "Visit site", demo: "Try it", github: "GitHub", docs: "Docs", npm: "npm" } as const;

export function projectLinks(links: Project["data"]["links"]) {
  return (Object.keys(linkLabels) as (keyof typeof linkLabels)[]).flatMap((key) => {
    const href = links[key];
    return href ? [{ href, label: linkLabels[key] }] : [];
  });
}

export async function getRelatedPosts(project: Project) {
  const { getPostsByTag } = await import("./posts");

  // Get posts that share tags with this project
  const projectTags = project.data.tags;
  const relatedPostsSet = new Set<string>();
  const relatedPosts = [];

  for (const tag of projectTags) {
    const postsWithTag = await getPostsByTag(tag);
    for (const post of postsWithTag) {
      if (!relatedPostsSet.has(post.id)) {
        relatedPostsSet.add(post.id);
        relatedPosts.push(post);
      }
    }
  }

  return relatedPosts.slice(0, 3); // Limit to 3 related posts
}

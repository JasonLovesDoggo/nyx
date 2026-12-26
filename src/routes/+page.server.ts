import type { PageServerLoad } from './$types';
import { getFeaturedProjects, type ProjectEntry } from '#lib/content/projects.js';
import { fetchLatestCommits } from '#lib/api/commits.js';
import { getLatestPosts } from '#lib/content/posts.js';
import { measurePerformance } from '#lib/utils/performance.js';

export const prerender = true;

const thumbs = import.meta.glob<string>('/static/projects/*.webp', {
	query: '?thumb=800',
	import: 'default'
});
const FEATURED_COUNT = 2;

/** Inline small card images so the homepage needs no image requests. */
async function withThumb(project: ProjectEntry): Promise<ProjectEntry> {
	const { image } = project.metadata;
	const thumb = image && (await thumbs[`/static${image.url}`]?.());
	if (!thumb) return project;
	return { ...project, metadata: { ...project.metadata, image: { ...image, url: thumb } } };
}

export const load: PageServerLoad = async () => {
	return await measurePerformance('homepage-load-total', async () => {
		const [featuredProjects, commitData, latestPosts] = await Promise.all([
			measurePerformance('get-featured-projects', async () =>
				Promise.all((await getFeaturedProjects()).slice(0, FEATURED_COUNT).map(withThumb))
			),
			fetchLatestCommits(),
			measurePerformance('get-latest-posts', async () => {
				const posts = await getLatestPosts();
				return posts.filter((post) => post.metadata?.published_at);
			})
		]);

		return {
			featuredProjects,
			commitData,
			latestPosts
		};
	});
};

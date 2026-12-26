import { dev } from '$app/env';
import { getAllPosts, getPostBySlug } from '#lib/content/posts.js';
import { createContentPage } from '#lib/utils/pagemeta.js';

const { prerender, entries, load } = createContentPage({
	getAll: getAllPosts,
	getBySlug: getPostBySlug
});

export { prerender, entries, load };

// Plain content: no JS ships here (site chrome is handled by src/lib/client/site.js).
// Hydrate in dev so hot reload still works while writing.
export const csr = dev;

import { dev } from '$app/env';
import { getAllProjects, getProjectBySlug } from '#lib/content/projects.js';
import { createContentPage } from '#lib/utils/pagemeta.js';

const { prerender, entries, load } = createContentPage({
	getAll: getAllProjects,
	getBySlug: getProjectBySlug
});

export { prerender, entries, load };

// Plain content: no JS ships here (site chrome is handled by src/lib/client/site.js).
// Hydrate in dev so hot reload still works while writing.
export const csr = dev;

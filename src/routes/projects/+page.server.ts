import { dev } from '$app/env';
import { getAllProjects } from '#lib/content/projects.js';
import { createListingPage } from '#lib/utils/pagemeta.js';

export const { load } = createListingPage(getAllProjects, 'projects');

// Plain content: no JS ships here (site chrome is handled by src/lib/client/site.js).
// Hydrate in dev so hot reload still works while writing.
export const csr = dev;

// Built from bundled content only, so serve it as a static file.
export const prerender = true;

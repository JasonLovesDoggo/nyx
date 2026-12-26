/*
 * Copyright (c) 2025. Jason Cameron
 * All Rights Reserved
 */

import { dev } from '$app/env';
import { getAllTutorials, getTutorialBySlug } from '#lib/content/tutorials.js';
import { createContentPage } from '#lib/utils/pagemeta.js';

const { prerender, entries, load } = createContentPage({
	getAll: getAllTutorials,
	getBySlug: getTutorialBySlug
});

export { prerender, entries, load };

// Plain content: no JS ships here (site chrome is handled by src/lib/client/site.js).
// Hydrate in dev so hot reload still works while writing.
export const csr = dev;

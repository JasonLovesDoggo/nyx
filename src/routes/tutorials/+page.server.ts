/*
 * Copyright (c) 2025. Jason Cameron
 * All Rights Reserved
 */

import { dev } from '$app/env';
import { getAllTutorials } from '#lib/content/tutorials.js';
import { createListingPage } from '#lib/utils/pagemeta.js';

export const { load } = createListingPage(getAllTutorials, 'tutorials');

// Plain content: no JS ships here (site chrome is handled by src/lib/client/site.js).
// Hydrate in dev so hot reload still works while writing.
export const csr = dev;

// Built from bundled content only, so serve it as a static file.
export const prerender = true;

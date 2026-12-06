import { env } from 'cloudflare:workers';
import type { PageServerLoad } from './$types';
import manifest from '../../content/images/manifest';
import { readPublishedPhotos } from '#lib/pics/published-set.js';

export const load: PageServerLoad = async () => {
	// The bucket's published set; until it exists, the photos bundled with the site.
	const published = await readPublishedPhotos(env.PICS_BUCKET);
	const images = [...(published ?? manifest.images)];

	// Newest first by date taken, fall back to reverse ID order
	images.sort((a, b) => {
		const dateA = a.exif.dateTaken ?? '';
		const dateB = b.exif.dateTaken ?? '';
		if (dateA && dateB) return dateB.localeCompare(dateA);
		if (dateA) return -1;
		if (dateB) return 1;
		return b.id.localeCompare(a.id);
	});

	return { images, r2BaseUrl: manifest.r2BaseUrl };
};

/**
 * Photos for /pics from the bucket's "published photo set", which Winnow writes:
 *
 *   photos/index.json  { format: 'published-photo-set', version: 1, updated, photos: [record, …] }
 *   record             { id, sha256, published, width, height, title, caption, alt, artist, copyright,
 *                        captured, camera: { make, model, lens }, exposure: { aperture, shutter, iso, focalLength },
 *                        files: [{ key, type, width, height, bytes, original? }] }
 *
 * `captured` is the clock face where it was taken ("2024-03-02T23:30:51+09:00", or just a date).
 * Files never change once written; only index.json is rewritten, so a photo appears whole or not at all.
 * Readers ignore fields they don't know and refuse a version they don't.
 */

import type { ImageVariant, PhotoData } from '#lib/types/photos.js';

const SET_KEY = 'photos/index.json';

interface PublishedPhoto {
	id: string;
	sha256: string;
	width: number;
	height: number;
	alt: string;
	captured?: string | null;
	camera?: { make?: string | null; model?: string | null } | null;
	exposure?: {
		aperture?: number | null;
		shutter?: string | null;
		iso?: number | null;
		focalLength?: number | null;
	} | null;
	files: { key: string; type: string; width: number; bytes: number; original?: boolean }[];
}

const FORMATS: Record<string, ImageVariant['format'] | undefined> = {
	'image/avif': 'avif',
	'image/webp': 'webp',
	'image/jpeg': 'jpeg'
};

let held: { etag: string; photos: PhotoData[] } | null = null;

/** The set's photos, or null when there is no set yet (or R2 fails before one was read). */
export async function readPublishedPhotos(bucket?: R2Bucket): Promise<PhotoData[] | null> {
	if (!bucket) return null;
	const last = held;
	try {
		const object = await bucket.get(
			SET_KEY,
			last ? { onlyIf: { etagDoesNotMatch: last.etag } } : {}
		);
		if (!object) return (held = null);
		// Unchanged since this isolate read it: R2 sends no body
		if (!('body' in object)) return last?.photos ?? null;
		const photos = parsePublishedSet(await object.text());
		held = { etag: object.etag, photos };
		return photos;
	} catch (err) {
		console.warn('Reading the published set failed:', err);
		return last?.photos ?? null;
	}
}

export function parsePublishedSet(text: string): PhotoData[] {
	const set = JSON.parse(text);
	if (set?.format !== 'published-photo-set' || set.version !== 1 || !Array.isArray(set.photos)) {
		throw new Error(`${SET_KEY} is not a version 1 published photo set`);
	}
	return set.photos.filter(isPhoto).map(toPhotoData);
}

// A relative key inside the bucket, with no `.` or `..` parts
const isKey = (key: unknown) =>
	typeof key === 'string' && /^[\w.~-]+(\/[\w.~-]+)*$/.test(key) && !/(^|\/)\.\.?(\/|$)/.test(key);

function isPhoto(photo: PublishedPhoto): boolean {
	return (
		typeof photo?.id === 'string' &&
		photo.width > 0 &&
		photo.height > 0 &&
		typeof photo.alt === 'string' &&
		Array.isArray(photo.files) &&
		photo.files.some((file) => FORMATS[file?.type]) &&
		photo.files.every((file) => isKey(file?.key) && file.width > 0)
	);
}

const text = (value: unknown) => (typeof value === 'string' && value.trim()) || null;
const number = (value: unknown) => (typeof value === 'number' ? value : null);

function toPhotoData(photo: PublishedPhoto): PhotoData {
	const make = text(photo.camera?.make);
	const model = text(photo.camera?.model);
	return {
		id: photo.id,
		alt: photo.alt,
		originalWidth: photo.width,
		originalHeight: photo.height,
		hash: `sha256:${photo.sha256}`,
		exif: {
			camera:
				make && model && !model.toLowerCase().startsWith(make.toLowerCase())
					? `${make} ${model}`
					: model || make,
			aperture: number(photo.exposure?.aperture),
			shutterSpeed: text(photo.exposure?.shutter),
			iso: number(photo.exposure?.iso),
			focalLength: number(photo.exposure?.focalLength),
			// The day on the clock where it was taken, as written
			dateTaken: text(photo.captured)?.slice(0, 10) ?? null
		},
		variants: photo.files.flatMap((file) => {
			const format = FORMATS[file.type];
			if (!format) return [];
			return [
				{
					width: file.width,
					format,
					url: `/${file.key}`,
					...(file.original ? { original: true, size: file.bytes } : {})
				}
			];
		})
	};
}

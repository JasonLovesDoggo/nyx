/**
 * published-set.ts
 *
 * Reads the photos on /pics from the bucket: a "published photo set", one
 * `photos/index.json` that Winnow (or anything that writes the format) keeps
 * in PICS_BUCKET. Its files are written once and never change; only the index
 * is rewritten, so a photo is on the site whole or not at all.
 *
 * Format: https://github.com/JasonLovesDoggo/Winnow/blob/main/docs/design/publish.md
 *
 * Each request costs one conditional R2 read: the parsed set is held in the
 * isolate with its etag, and R2 sends a body only when the set has changed.
 */

import type { ExifData, ImageVariant, PhotoData } from '#lib/types/photos.js';

export const SET_KEY = 'photos/index.json';
const FORMAT = 'published-photo-set';
const VERSION = 1;
/** About 3,000 photos; far past what the page could show. */
const MAX_INDEX_BYTES = 4 * 1024 * 1024;

export interface PublishedFile {
	key: string;
	type: string;
	width: number;
	height: number;
	bytes: number;
	original?: boolean;
}

export interface PublishedPhoto {
	id: string;
	sha256: string;
	published: string;
	width: number;
	height: number;
	title: string;
	caption: string;
	alt: string;
	artist: string;
	copyright: string;
	/** The clock face where it was taken, as written: "2024-03-02T17:00:29+09:00", or a date. */
	captured?: string | null;
	camera?: { make?: string | null; model?: string | null; lens?: string | null } | null;
	exposure?: {
		aperture?: number | null;
		shutter?: string | null;
		iso?: number | null;
		focalLength?: number | null;
		focalLength35?: number | null;
	} | null;
	files: PublishedFile[];
}

export interface PublishedSet {
	format: typeof FORMAT;
	version: typeof VERSION;
	updated: string;
	photos: PublishedPhoto[];
}

let held: { etag: string; photos: PhotoData[] } | null = null;

/**
 * The photos in the bucket's set, or null while there is no set (the page then
 * shows the bundled manifest). A failed read serves the set this isolate already
 * holds; with none held, it throws rather than show an old page as if current.
 */
export async function readPublishedPhotos(
	bucket: R2Bucket | undefined
): Promise<PhotoData[] | null> {
	if (!bucket) return null;
	// What this request asked R2 about; another request may replace `held` meanwhile.
	const asked = held;
	try {
		const object = await bucket.get(
			SET_KEY,
			asked ? { onlyIf: { etagDoesNotMatch: asked.etag } } : undefined
		);
		if (object === null) {
			held = null;
			return null;
		}
		// The etag matched: R2 sent the object's metadata without its body.
		if (!('body' in object)) return asked?.photos ?? null;
		if (object.size > MAX_INDEX_BYTES) {
			await object.body.cancel();
			throw new Error(`${SET_KEY} is ${object.size} bytes`);
		}
		const set = parsePublishedSet(await object.text());
		held = { etag: object.etag, photos: set.photos.map(toPhotoData) };
		return held.photos;
	} catch (err) {
		const fallback = held ?? asked;
		if (fallback) {
			console.warn('Reading the published set failed; serving the one held:', err);
			return fallback.photos;
		}
		throw err;
	}
}

/**
 * Checks the index before anything renders it: the right format and version,
 * and every photo well formed. A malformed photo is left out, not the page.
 */
export function parsePublishedSet(text: string): PublishedSet {
	const value: unknown = JSON.parse(text);
	if (!isObject(value) || value.format !== FORMAT) throw new Error(`${SET_KEY} is not a ${FORMAT}`);
	if (value.version !== VERSION) throw new Error(`${SET_KEY} is version ${String(value.version)}`);
	if (!Array.isArray(value.photos)) throw new Error(`${SET_KEY} has no photos list`);
	const photos: unknown[] = value.photos;
	return {
		format: FORMAT,
		version: VERSION,
		updated: typeof value.updated === 'string' ? value.updated : '',
		photos: photos.filter((photo): photo is PublishedPhoto => {
			const ok = isPhoto(photo);
			if (!ok) console.warn('Leaving out a malformed photo in the published set');
			return ok;
		})
	};
}

/** The page's own shape, so the grid, Lightbox and filters read either source. */
export function toPhotoData(photo: PublishedPhoto): PhotoData {
	const exif: ExifData = {
		camera: formatCamera(photo.camera?.make, photo.camera?.model),
		aperture: photo.exposure?.aperture ?? null,
		shutterSpeed: photo.exposure?.shutter ?? null,
		iso: photo.exposure?.iso ?? null,
		focalLength: photo.exposure?.focalLength ?? null,
		// The date on the clock where it was taken, never converted to the server's zone.
		dateTaken: photo.captured?.slice(0, 10) ?? null
	};
	const variants: ImageVariant[] = photo.files.flatMap((file) => {
		const format = FORMATS[file.type];
		if (!format) return [];
		const variant: ImageVariant = { width: file.width, format, url: `/${file.key}` };
		if (file.original) {
			variant.original = true;
			variant.size = file.bytes;
		}
		return [variant];
	});
	return {
		id: photo.id,
		alt: photo.alt,
		originalWidth: photo.width,
		originalHeight: photo.height,
		exif,
		hash: `sha256:${photo.sha256}`,
		variants
	};
}

const FORMATS: Record<string, ImageVariant['format']> = {
	'image/avif': 'avif',
	'image/webp': 'webp',
	'image/jpeg': 'jpeg'
};

/** Make and model as one name, without the make twice ("FUJIFILM X100VI", "Google Pixel 6"). */
function formatCamera(make?: string | null, model?: string | null): string | null {
	const m = make?.trim() ?? '';
	const n = model?.trim() ?? '';
	if (!m && !n) return null;
	if (!m) return n;
	if (!n) return m;
	return n.toLowerCase().startsWith(m.toLowerCase()) ? n : `${m} ${n}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A key inside the bucket: relative, no scheme, no empty or dot segments. */
function isBucketKey(key: unknown): key is string {
	if (typeof key !== 'string' || key.length === 0 || key.length > 1024) return false;
	if (!/^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(key)) return false;
	return key.split('/').every((part) => part !== '.' && part !== '..');
}

const isText = (value: unknown) =>
	value === undefined || value === null || typeof value === 'string';
const isNumber = (value: unknown) =>
	value === undefined || value === null || (typeof value === 'number' && Number.isFinite(value));
const isSize = (value: unknown) => Number.isInteger(value) && (value as number) > 0;

function isPhoto(value: unknown): value is PublishedPhoto {
	if (!isObject(value)) return false;
	const { id, sha256, width, height, files, captured, camera, exposure } = value;
	if (typeof id !== 'string' || !/^[A-Za-z0-9._~-]+$/.test(id) || id === '.' || id === '..')
		return false;
	if (!isText(captured)) return false;
	if (
		camera != null &&
		(!isObject(camera) || ![camera.make, camera.model, camera.lens].every(isText))
	)
		return false;
	if (
		exposure != null &&
		(!isObject(exposure) ||
			!isText(exposure.shutter) ||
			![exposure.aperture, exposure.iso, exposure.focalLength, exposure.focalLength35].every(
				isNumber
			))
	)
		return false;
	if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return false;
	if (!isSize(width) || !isSize(height)) return false;
	for (const field of ['title', 'caption', 'alt', 'artist', 'copyright'] as const) {
		if (typeof value[field] !== 'string') return false;
	}
	if (!Array.isArray(files) || files.length === 0) return false;
	// At least one image the page can show.
	if (
		!files.some((file) => isObject(file) && typeof file.type === 'string' && file.type in FORMATS)
	)
		return false;
	return files.every(
		(file) =>
			isObject(file) &&
			isBucketKey(file.key) &&
			typeof file.type === 'string' &&
			isSize(file.width) &&
			isSize(file.height) &&
			Number.isInteger(file.bytes) &&
			(file.bytes as number) >= 0
	);
}

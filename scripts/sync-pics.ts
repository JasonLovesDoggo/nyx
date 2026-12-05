#!/usr/bin/env bun
/**
 * sync-pics.ts
 *
 * Processes images from src/content/images/, generates responsive variants
 * (webp + jpeg at 800/1200/2000px + original-res jpeg, rotated upright per
 * EXIF Orientation), extracts EXIF metadata (never GPS) and the alt text,
 * title and caption written into the file (XMP / IFD0), uploads to R2 via
 * wrangler, and writes a manifest .ts file that the /pics page imports
 * directly.
 *
 * Idempotent: skips images whose SHA-256 hash matches the manifest.
 * Pass --force to re-upload everything (useful if R2 bucket was cleared).
 *
 * Usage:
 *   bun run scripts/sync-pics.ts
 *   bun run scripts/sync-pics.ts --force
 *
 * Requires: wrangler authenticated (wrangler login)
 * Config: R2_BUCKET env var (default: nyx-pics), R2_PUBLIC_URL env var
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as exifr from 'exifr';
import prettier from 'prettier';

// ── Config ──────────────────────────────────────────────────────────

const IMAGES_DIR = join(import.meta.dir, '..', 'src', 'content', 'images');
const MANIFEST_PATH = join(IMAGES_DIR, 'manifest.ts');
const SUPPORTED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.tiff', '.webp', '.heif', '.avif']);
const WIDTHS = [2000, 1200, 800] as const;
const QUALITY: Record<number, number> = { 2000: 95, 1200: 85, 800: 80 };
const FORMATS = ['webp', 'jpeg'] as const;
const R2_BUCKET = process.env.R2_BUCKET ?? 'nyx-pics';
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL ?? 'https://assets.jsn.cam';
const FORCE = process.argv.includes('--force');
const CONCURRENCY = 4;

// ── Types ───────────────────────────────────────────────────────────

interface ExifData {
	camera: string | null;
	aperture: number | null;
	shutterSpeed: string | null;
	iso: number | null;
	focalLength: number | null;
	dateTaken: string | null;
}

interface ImageVariant {
	width: number;
	format: 'webp' | 'jpeg';
	url: string;
	original?: boolean;
	size?: number;
}

interface ManifestEntry {
	id: string;
	hash: string;
	originalWidth: number;
	originalHeight: number;
	alt: string;
	title?: string;
	caption?: string;
	exif: ExifData;
	variants: ImageVariant[];
}

interface Manifest {
	version: 1;
	r2BaseUrl: string;
	images: ManifestEntry[];
}

// ── Helpers ─────────────────────────────────────────────────────────

function sha256(buffer: Buffer): string {
	return 'sha256:' + createHash('sha256').update(buffer).digest('hex');
}

function hashHex(hash: string): string {
	return hash.startsWith('sha256:') ? hash.slice(7) : hash;
}

/** Convert ExposureTime (e.g. 0.004) to a fraction string (e.g. "1/250") */
function formatShutterSpeed(exposure: number | undefined): string | null {
	if (exposure === undefined || exposure === null) return null;
	if (exposure >= 1) return `${exposure}`;
	const denominator = Math.round(1 / exposure);
	return `1/${denominator}`;
}

/** Combine Make + Model, dedup when Model already includes Make */
function formatCamera(make: string | undefined, model: string | undefined): string | null {
	if (!make && !model) return null;
	if (!make) return model!.trim();
	if (!model) return make.trim();
	const trimmedMake = make.trim();
	const trimmedModel = model.trim();
	if (trimmedModel.toLowerCase().startsWith(trimmedMake.toLowerCase())) {
		return trimmedModel;
	}
	return `${trimmedMake} ${trimmedModel}`;
}

/**
 * Read an XMP lang-alt value (or a plain string) as trimmed text, preferring
 * x-default. exifr returns a string, `{ lang, value }`, an array of those, or
 * an object keyed by language, depending on the file and version.
 */
export function readLangAlt(value: unknown): string | null {
	const text = (v: unknown): string | null =>
		typeof v === 'string' || typeof v === 'number' ? String(v).trim() || null : null;
	if (value === null || value === undefined) return null;
	const direct = text(value);
	if (direct !== null || typeof value !== 'object') return direct;

	const entries: { lang: string | null; value: unknown }[] = [];
	const collect = (v: unknown) => {
		if (v && typeof v === 'object' && 'value' in v) {
			const lang = 'lang' in v && typeof v.lang === 'string' ? v.lang : null;
			entries.push({ lang, value: v.value });
		} else {
			entries.push({ lang: null, value: v });
		}
	};
	if (Array.isArray(value)) {
		value.forEach(collect);
	} else if ('value' in value) {
		collect(value);
	} else {
		for (const [lang, v] of Object.entries(value)) entries.push({ lang, value: v });
	}

	const preferred = entries.find((e) => e.lang?.toLowerCase() === 'x-default');
	for (const entry of preferred ? [preferred, ...entries] : entries) {
		const found = text(entry.value);
		if (found !== null) return found;
	}
	return null;
}

/**
 * The date on the camera's clock face as YYYY-MM-DD, without converting
 * between zones. Takes EXIF's raw "YYYY:MM:DD HH:MM:SS" (or an ISO-style
 * string); a Date is read in local time, which is how exifr revives one.
 */
export function clockFaceDate(value: unknown): string | null {
	if (value instanceof Date) {
		if (Number.isNaN(value.getTime())) return null;
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
	}
	if (typeof value !== 'string') return null;
	const match = /^\s*(\d{4})[:-](\d{2})[:-](\d{2})/.exec(value);
	if (!match || match[1] === '0000' || match[2] === '00' || match[3] === '00') return null;
	return `${match[1]}-${match[2]}-${match[3]}`;
}

interface PhotoText {
	alt: string | null;
	title: string | null;
	caption: string | null;
}

/** Alt text, title and caption written into the file by an editor. */
async function extractText(buffer: Buffer): Promise<PhotoText> {
	try {
		const parsed = await exifr.parse(buffer, {
			ifd0: { pick: ['ImageDescription'] },
			exif: false,
			gps: false,
			interop: false,
			xmp: true
		});
		return {
			alt: readLangAlt(parsed?.AltTextAccessibility),
			title: readLangAlt(parsed?.title),
			caption: readLangAlt(parsed?.description) ?? readLangAlt(parsed?.ImageDescription)
		};
	} catch {
		return { alt: null, title: null, caption: null };
	}
}

async function extractExif(buffer: Buffer): Promise<ExifData> {
	try {
		// reviveValues: false keeps DateTimeOriginal as the raw clock-face string
		const parsed = await exifr.parse(buffer, {
			pick: ['Make', 'Model', 'FNumber', 'ExposureTime', 'ISO', 'FocalLength', 'DateTimeOriginal'],
			gps: false,
			reviveValues: false
		});

		if (!parsed) {
			return {
				camera: null,
				aperture: null,
				shutterSpeed: null,
				iso: null,
				focalLength: null,
				dateTaken: null
			};
		}

		return {
			camera: formatCamera(parsed.Make, parsed.Model),
			aperture: parsed.FNumber ?? null,
			shutterSpeed: formatShutterSpeed(parsed.ExposureTime),
			iso: parsed.ISO ?? null,
			focalLength: parsed.FocalLength ?? null,
			dateTaken: clockFaceDate(parsed.DateTimeOriginal)
		};
	} catch {
		return {
			camera: null,
			aperture: null,
			shutterSpeed: null,
			iso: null,
			focalLength: null,
			dateTaken: null
		};
	}
}

/** Upload a buffer to R2 via wrangler CLI (uses existing OAuth auth) */
async function uploadToR2(
	buffer: Buffer,
	r2Path: string,
	contentType: string,
	retries = 3
): Promise<void> {
	for (let attempt = 1; attempt <= retries; attempt++) {
		const proc = Bun.spawn(
			[
				'wrangler',
				'r2',
				'object',
				'put',
				`${R2_BUCKET}/${r2Path}`,
				'--pipe',
				'--content-type',
				contentType,
				'--remote'
			],
			{ stdin: buffer, stdout: 'ignore', stderr: 'pipe' }
		);

		const exitCode = await proc.exited;
		if (exitCode === 0) return;

		const stderr = await new Response(proc.stderr).text();
		if (attempt < retries) {
			console.warn(`  Retry ${attempt}/${retries} for ${r2Path}: ${stderr.trim()}`);
			await Bun.sleep(1000 * attempt);
		} else {
			throw new Error(`wrangler upload failed for ${r2Path} after ${retries} attempts: ${stderr}`);
		}
	}
}

/** Delete an object from R2 via wrangler CLI */
async function deleteFromR2(r2Path: string, retries = 3): Promise<void> {
	for (let attempt = 1; attempt <= retries; attempt++) {
		const proc = Bun.spawn(
			['wrangler', 'r2', 'object', 'delete', `${R2_BUCKET}/${r2Path}`, '--remote'],
			{ stdin: 'inherit', stdout: 'ignore', stderr: 'pipe' }
		);

		const exitCode = await proc.exited;
		if (exitCode === 0) return;

		const stderr = await new Response(proc.stderr).text();
		if (attempt < retries) {
			console.warn(`  Retry ${attempt}/${retries} deleting ${r2Path}: ${stderr.trim()}`);
			await Bun.sleep(1000 * attempt);
		} else {
			throw new Error(`wrangler delete failed for ${r2Path} after ${retries} attempts: ${stderr}`);
		}
	}
}

async function saveManifest(manifest: Manifest): Promise<void> {
	const json = JSON.stringify(manifest, null, 2);
	const ts = `// Generated by sync-pics.ts — do not edit manually

interface ExifData {
	camera: string | null;
	aperture: number | null;
	shutterSpeed: string | null;
	iso: number | null;
	focalLength: number | null;
	dateTaken: string | null;
}

interface ImageVariant {
	width: number;
	format: 'webp' | 'jpeg';
	url: string;
	original?: boolean;
	size?: number;
}

interface ManifestEntry {
	id: string;
	hash: string;
	originalWidth: number;
	originalHeight: number;
	alt: string;
	title?: string;
	caption?: string;
	exif: ExifData;
	variants: ImageVariant[];
}

interface Manifest {
	version: number;
	r2BaseUrl: string;
	images: ManifestEntry[];
}

const manifest: Manifest = ${json};

export default manifest;
`;
	const formatted = await prettier.format(ts, {
		filepath: MANIFEST_PATH,
		parser: 'typescript'
	});
	await writeFile(MANIFEST_PATH, formatted);
}

/** Process a single image: resize, extract EXIF, upload variants */
async function processImage(
	filename: string,
	existingById: Map<string, ManifestEntry>
): Promise<ManifestEntry | null> {
	const filepath = join(IMAGES_DIR, filename);
	const id = basename(filename, extname(filename));
	const buffer = Buffer.from(await readFile(filepath));
	const hash = sha256(buffer);

	const existing = existingById.get(id);
	if (!FORCE && existing && existing.hash === hash) {
		return null; // signal: skipped
	}

	console.log(`Processing: ${filename}`);

	// Every output is rotated upright per EXIF Orientation, so sizes are upright too
	const open = () => sharp(buffer, { autoOrient: true });
	const metadata = await sharp(buffer).metadata();
	const originalWidth = metadata.autoOrient?.width ?? metadata.width ?? 0;
	const originalHeight = metadata.autoOrient?.height ?? metadata.height ?? 0;
	const exifData = await extractExif(buffer);

	if (!exifData.camera) {
		console.warn(`  Skipping ${filename}: no camera model in EXIF data`);
		return null;
	}

	// Alt text: the file's own, else a manually edited one from the previous entry
	const text = await extractText(buffer);
	const previousEntry = existingById.get(id);
	const alt = text.alt ?? (previousEntry && previousEntry.alt !== '' ? previousEntry.alt : '');

	const hex = hashHex(hash);
	const hashPrefix = hex.slice(0, 8);
	const variants: ImageVariant[] = [];
	const uploadPromises: Promise<void>[] = [];

	for (const width of WIDTHS) {
		if (width > originalWidth) continue;

		const resized = open().resize(width);

		for (const format of FORMATS) {
			const ext = format === 'jpeg' ? 'jpg' : format;
			const r2Path = `pics/${hashPrefix}/${width}.${ext}`;
			const contentType = format === 'webp' ? 'image/webp' : 'image/jpeg';

			const quality = QUALITY[width];
			let outputBuffer: Buffer;
			if (format === 'webp') {
				outputBuffer = await resized.clone().webp({ quality }).toBuffer();
			} else {
				outputBuffer = await resized.clone().jpeg({ quality }).toBuffer();
			}

			uploadPromises.push(uploadToR2(outputBuffer, r2Path, contentType));
			variants.push({ width, format, url: `/${r2Path}` });
		}
	}

	// Original-resolution JPEG variant with file size
	const originalJpeg = await open().jpeg({ quality: 100 }).toBuffer();
	const originalR2Path = `pics/${hashPrefix}/${originalWidth}.jpg`;
	uploadPromises.push(uploadToR2(originalJpeg, originalR2Path, 'image/jpeg'));
	variants.push({
		width: originalWidth,
		format: 'jpeg',
		url: `/${originalR2Path}`,
		original: true,
		size: originalJpeg.length
	});

	await Promise.all(uploadPromises);

	console.log(`  Uploaded ${variants.length} variants (${exifData.camera ?? 'unknown camera'})`);

	return {
		id,
		hash,
		originalWidth,
		originalHeight,
		alt,
		...(text.title ? { title: text.title } : {}),
		...(text.caption ? { caption: text.caption } : {}),
		exif: exifData,
		variants
	};
}

/** Run async tasks with bounded concurrency */
async function parallelMap<T, R>(
	items: T[],
	concurrency: number,
	fn: (item: T) => Promise<R>
): Promise<R[]> {
	const results: R[] = new Array(items.length);
	let next = 0;

	async function worker() {
		while (next < items.length) {
			const idx = next++;
			results[idx] = await fn(items[idx]);
		}
	}

	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
	return results;
}

// ── Main ────────────────────────────────────────────────────────────

async function main() {
	if (FORCE) console.log('--force: re-uploading all images regardless of manifest state\n');

	let manifest: Manifest;
	try {
		const mod = await import(MANIFEST_PATH);
		manifest = { ...mod.default };
		manifest.images = [...manifest.images];
	} catch {
		manifest = { version: 1, r2BaseUrl: R2_PUBLIC_URL, images: [] };
	}

	manifest.r2BaseUrl = R2_PUBLIC_URL;

	const existingById = new Map<string, ManifestEntry>();
	for (const entry of manifest.images) {
		existingById.set(entry.id, entry);
	}

	const files = await readdir(IMAGES_DIR);
	const imageFiles = files.filter((f) => SUPPORTED_EXTENSIONS.has(extname(f).toLowerCase()));

	console.log(`Found ${imageFiles.length} images in ${IMAGES_DIR}`);
	console.log(`Processing with concurrency ${CONCURRENCY}\n`);

	const results = await parallelMap(imageFiles, CONCURRENCY, (filename) =>
		processImage(filename, existingById)
	);

	// Build updated entries preserving disk order
	const updatedEntries: ManifestEntry[] = [];
	let uploaded = 0;
	let skipped = 0;

	for (let i = 0; i < imageFiles.length; i++) {
		const result = results[i];
		if (result === null) {
			// Skipped, keep existing
			const id = basename(imageFiles[i], extname(imageFiles[i]));
			updatedEntries.push(existingById.get(id)!);
			skipped++;
		} else {
			updatedEntries.push(result);
			uploaded++;
		}
	}

	// Delete R2 objects for images no longer on disk
	const currentIds = new Set(imageFiles.map((f) => basename(f, extname(f))));
	const removed = manifest.images.filter((entry) => !currentIds.has(entry.id));
	if (removed.length > 0) {
		console.log(`\nRemoving ${removed.length} images no longer on disk:`);
		const deletions: Promise<void>[] = [];
		for (const entry of removed) {
			console.log(`  - ${entry.id} (${entry.variants.length} variants)`);
			for (const variant of entry.variants) {
				const r2Path = variant.url.startsWith('/') ? variant.url.slice(1) : variant.url;
				deletions.push(deleteFromR2(r2Path));
			}
		}
		await Promise.all(deletions);
		console.log(`  Deleted ${deletions.length} objects from R2`);
	}

	manifest.images = updatedEntries;
	await saveManifest(manifest);

	console.log(`\nDone. ${uploaded} uploaded, ${skipped} skipped, ${removed.length} removed.`);
	console.log(`Manifest written to ${MANIFEST_PATH}`);
}

if (import.meta.main) {
	main().catch((err) => {
		console.error('Fatal error:', err);
		process.exit(1);
	});
}

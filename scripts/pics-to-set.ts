#!/usr/bin/env bun
/**
 * pics-to-set.ts
 *
 * Moves the photos in src/content/images/manifest.ts into the bucket's
 * published set (photos/index.json), which /pics reads at request time. Run it
 * once. It writes only photos/index.json: every photo keeps the objects
 * sync-pics uploaded (pics/<hash>/<width>.<ext>), which its record points at.
 *
 * Safe to run again, and safe after Winnow has published: photos already in the
 * set are left as they are, and the index is written only if nobody changed it
 * since it was read (If-Match), else it reads again.
 *
 * Usage:
 *   R2_ENDPOINT=https://<account>.r2.cloudflarestorage.com \
 *   R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… \
 *   bun run scripts/pics-to-set.ts [--dry-run]
 *
 * --dry-run prints the index it would write and writes nothing.
 * Config: R2_BUCKET (default nyx-pics). Needs a token with Object Read & Write
 * on that bucket: the same one Winnow uses.
 */

import { AwsClient } from 'aws4fetch';
import manifest from '../src/content/images/manifest';
import {
	SET_KEY,
	parsePublishedSet,
	type PublishedPhoto,
	type PublishedSet
} from '../src/lib/pics/published-set';

const ENDPOINT = process.env.R2_ENDPOINT?.replace(/\/+$/, '');
const BUCKET = process.env.R2_BUCKET ?? 'nyx-pics';
const DRY_RUN = process.argv.includes('--dry-run');

const TYPES = { avif: 'image/avif', webp: 'image/webp', jpeg: 'image/jpeg' } as const;

type Entry = (typeof manifest.images)[number];

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

if (!ENDPOINT || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
	fail('Set R2_ENDPOINT, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (see the top of this file).');
}

const r2 = new AwsClient({
	accessKeyId: process.env.R2_ACCESS_KEY_ID,
	secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
	service: 's3',
	region: process.env.R2_REGION ?? 'auto'
});

function url(key: string): string {
	return `${ENDPOINT}/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** The size of an object sync-pics uploaded; its record says how big each file is. */
async function size(key: string): Promise<number> {
	const response = await r2.fetch(url(key), { method: 'HEAD' });
	if (!response.ok)
		fail(`${key} isn't in ${BUCKET} (HEAD ${response.status}); nothing was written.`);
	return Number(response.headers.get('content-length') ?? 0);
}

/** Runs `tasks` a few at a time, keeping their order: two hundred HEADs at once help nobody. */
async function inTurn<T>(tasks: (() => Promise<T>)[], concurrency = 8): Promise<T[]> {
	const results: T[] = new Array(tasks.length);
	let next = 0;
	async function worker() {
		while (next < tasks.length) {
			const index = next++;
			results[index] = await tasks[index]();
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
	return results;
}

/** One manifest entry as a record whose files are the objects already in the bucket. */
async function record(entry: Entry, published: string): Promise<PublishedPhoto> {
	const files = await inTurn(
		entry.variants.map((variant) => async () => ({
			key: variant.url.replace(/^\/+/, ''),
			type: TYPES[variant.format as keyof typeof TYPES],
			width: variant.width,
			height: Math.round((entry.originalHeight * variant.width) / entry.originalWidth),
			bytes: await size(variant.url.replace(/^\/+/, '')),
			...(variant.original ? { original: true } : {})
		}))
	);
	return {
		id: entry.id,
		sha256: entry.hash.replace(/^sha256:/, '').toLowerCase(),
		published,
		width: entry.originalWidth,
		height: entry.originalHeight,
		title: '',
		caption: '',
		alt: entry.alt,
		artist: '',
		copyright: '',
		captured: entry.exif.dateTaken,
		camera: entry.exif.camera ? { make: null, model: entry.exif.camera, lens: null } : null,
		exposure: {
			aperture: entry.exif.aperture,
			shutter: entry.exif.shutterSpeed,
			iso: entry.exif.iso,
			focalLength: entry.exif.focalLength
		},
		files
	};
}

async function main() {
	const published = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
	console.log(`Reading the sizes of ${manifest.images.length} photos' objects in ${BUCKET}…`);
	const records = await inTurn(manifest.images.map((entry) => () => record(entry, published)));

	for (let attempt = 1; attempt <= 5; attempt++) {
		const current = await r2.fetch(url(SET_KEY));
		if (!current.ok && current.status !== 404)
			fail(`Reading ${SET_KEY} failed: ${current.status} ${await current.text()}`);
		const text = current.ok ? await current.text() : null;
		const existing: PublishedSet | null = text === null ? null : parsePublishedSet(text);
		// Writing back a set this reader trimmed would delete what it couldn't read.
		if (
			text !== null &&
			existing &&
			existing.photos.length !== (JSON.parse(text).photos?.length ?? 0)
		)
			fail(`${SET_KEY} holds photos this script can't read; nothing was written.`);
		const taken = new Set(existing?.photos.flatMap((p) => [p.id, p.sha256]) ?? []);
		const adding = records.filter((r) => !taken.has(r.id) && !taken.has(r.sha256));
		const next: PublishedSet = {
			format: 'published-photo-set',
			version: 1,
			// Never before the set's own last change, whatever this machine's clock says.
			updated:
				existing && existing.updated >= published
					? new Date(Date.parse(existing.updated) + 1000).toISOString().replace(/\.\d+Z$/, 'Z')
					: published,
			// After anything Winnow already published, so its photos stay first.
			photos: [...(existing?.photos ?? []), ...adding]
		};
		console.log(`${adding.length} to add, ${records.length - adding.length} already in the set.`);
		if (DRY_RUN) {
			console.log(JSON.stringify(next, null, 2));
			return;
		}
		if (adding.length === 0) return;
		const etag = current.headers.get('etag');
		if (existing && !etag)
			fail(
				`${SET_KEY} came back without an ETag, so it can't be updated safely; nothing was written.`
			);
		const response = await r2.fetch(url(SET_KEY), {
			method: 'PUT',
			body: JSON.stringify(next),
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-cache',
				...(existing && etag ? { 'If-Match': etag } : { 'If-None-Match': '*' })
			}
		});
		if (response.ok) {
			console.log(`Wrote ${SET_KEY}: ${next.photos.length} photos.`);
			return;
		}
		// 412: someone wrote in between; 409: a write raced this one. Either way, read again.
		if (response.status !== 412 && response.status !== 409)
			fail(`Writing ${SET_KEY} failed: ${response.status} ${await response.text()}`);
		console.log(`The set changed while this ran; reading it again (${attempt}/5).`);
	}
	fail(`${SET_KEY} kept changing; nothing was written. Run it again.`);
}

main().catch((err) => fail(`Fatal error: ${err}`));

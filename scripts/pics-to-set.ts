#!/usr/bin/env bun
/**
 * pics-to-set.ts
 *
 * Run once: adds the photos in src/content/images/manifest.ts to the bucket's
 * published set (photos/index.json), pointing at the objects sync-pics already
 * uploaded. Writes only photos/index.json, and only if nobody changed it since
 * it was read; safe to run again.
 *
 * Usage:
 *   R2_ENDPOINT=https://<account>.r2.cloudflarestorage.com R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… \
 *     bun run scripts/pics-to-set.ts [--dry-run]
 */

import { S3Client } from 'bun';
import manifest from '../src/content/images/manifest';

const SET_KEY = 'photos/index.json';
const bucket = process.env.R2_BUCKET ?? 'nyx-pics';
const r2 = new S3Client({
	accessKeyId: process.env.R2_ACCESS_KEY_ID,
	secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
	// Cloudflare's "S3 API" address ends in the bucket; the client adds it itself
	endpoint: process.env.R2_ENDPOINT?.replace(new RegExp(`/(${bucket}/?)?$`), ''),
	region: process.env.R2_REGION ?? 'auto',
	bucket
});

async function toRecord(entry: (typeof manifest.images)[number]) {
	const files = await Promise.all(
		entry.variants.map(async (variant) => {
			const key = variant.url.replace(/^\/+/, '');
			return {
				key,
				type: `image/${variant.format}`,
				width: variant.width,
				height: Math.round((entry.originalHeight * variant.width) / entry.originalWidth),
				bytes: (await r2.stat(key)).size,
				...(variant.original ? { original: true } : {})
			};
		})
	);
	return {
		id: entry.id,
		sha256: entry.hash.replace(/^sha256:/, ''),
		published: new Date().toISOString(),
		width: entry.originalWidth,
		height: entry.originalHeight,
		title: '',
		caption: '',
		alt: entry.alt,
		artist: '',
		copyright: '',
		captured: entry.exif.dateTaken,
		camera: { model: entry.exif.camera },
		exposure: {
			aperture: entry.exif.aperture,
			shutter: entry.exif.shutterSpeed,
			iso: entry.exif.iso,
			focalLength: entry.exif.focalLength
		},
		files
	};
}

const records = [];
for (const entry of manifest.images) records.push(await toRecord(entry));

const exists = await r2.exists(SET_KEY);
const etag = exists ? (await r2.stat(SET_KEY)).etag : null;
const set = exists
	? await r2.file(SET_KEY).json()
	: { format: 'published-photo-set', version: 1, photos: [] };
if (set.format !== 'published-photo-set' || set.version !== 1)
	throw new Error(`${SET_KEY} is not a version 1 set`);

const taken = new Set(set.photos.flatMap((p: { id: string; sha256: string }) => [p.id, p.sha256]));
const adding = records.filter((r) => !taken.has(r.id) && !taken.has(r.sha256));
console.log(`${adding.length} to add, ${records.length - adding.length} already in the set.`);
if (adding.length === 0) process.exit(0);

// Never earlier than the set's last change, whatever this machine's clock says
const updated = new Date(Math.max(Date.now(), (Date.parse(set.updated) || 0) + 1000)).toISOString();
const next = JSON.stringify({ ...set, updated, photos: [...set.photos, ...adding] });
if (process.argv.includes('--dry-run')) {
	console.log(next);
	process.exit(0);
}

// Bun's client can't send If-Match itself, so the write goes through a presigned URL
const response = await fetch(r2.presign(SET_KEY, { method: 'PUT', type: 'application/json' }), {
	method: 'PUT',
	body: next,
	headers: {
		'Content-Type': 'application/json',
		...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' })
	}
});
if (response.status === 412) throw new Error(`${SET_KEY} changed while this ran; run it again`);
if (!response.ok)
	throw new Error(`writing ${SET_KEY} failed: ${response.status} ${await response.text()}`);
console.log(`Wrote ${SET_KEY}: ${set.photos.length + adding.length} photos.`);

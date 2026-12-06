/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
	parsePublishedSet,
	readPublishedPhotos,
	SET_KEY,
	toPhotoData,
	type PublishedPhoto
} from './published-set';

const photo: PublishedPhoto = {
	id: '2024-03-02_DSCF0003',
	sha256: 'd3ae4907ce85a628'.padEnd(64, '0'),
	published: '2026-12-06T03:50:06Z',
	width: 2944,
	height: 4416,
	title: 'Second light',
	caption: '',
	alt: 'Stone and glass',
	artist: 'Ada Lens',
	copyright: '© 2024 Ada Lens',
	captured: '2024-03-02T23:30:51+09:00',
	camera: { make: 'FUJIFILM', model: 'X100VI' },
	exposure: { aperture: 2.8, shutter: '1/110', iso: 125, focalLength: 23 },
	files: [
		{
			key: 'photos/2024-03-02_DSCF0003/d3ae4907ce85a628/800.avif',
			type: 'image/avif',
			width: 800,
			height: 1200,
			bytes: 261892
		},
		{
			key: 'photos/2024-03-02_DSCF0003/d3ae4907ce85a628/800.jpg',
			type: 'image/jpeg',
			width: 800,
			height: 1200,
			bytes: 437247
		},
		{
			key: 'photos/2024-03-02_DSCF0003/d3ae4907ce85a628/original.jpg',
			type: 'image/jpeg',
			width: 2944,
			height: 4416,
			bytes: 4912345,
			original: true
		}
	]
};

function set(photos: unknown[], extra: Record<string, unknown> = {}) {
	return JSON.stringify({
		format: 'published-photo-set',
		version: 1,
		updated: '2026-12-06T03:52:35Z',
		photos,
		...extra
	});
}

describe('parsePublishedSet', () => {
	test('refuses another format or a version it does not know', () => {
		expect(() => parsePublishedSet(JSON.stringify({ images: [] }))).toThrow();
		expect(() => parsePublishedSet(set([], { version: 2 }))).toThrow();
	});

	test('leaves out photos whose keys could point outside the bucket, and keeps the rest', () => {
		const outside = (key: string) => ({ ...photo, id: 'bad', files: [{ ...photo.files[0], key }] });
		const parsed = parsePublishedSet(
			set([
				photo,
				outside('https://evil.example/x.jpg'),
				outside('//evil.example/x.jpg'),
				outside('photos/../pics/x.jpg'),
				outside('/photos/x.jpg'),
				{ ...photo, id: 'no-words', alt: undefined },
				{ ...photo, id: '<script>' },
				{ ...photo, id: 'unknown-types', files: [{ ...photo.files[0], type: 'image/x-raw' }] },
				{ ...photo, id: 'bad-date', captured: 20240302 },
				{ ...photo, id: 'bad-camera', camera: { make: 123 } },
				{ ...photo, id: '..' }
			])
		);
		expect(parsed.photos.map((p) => p.id)).toEqual([photo.id]);
	});
});

describe('toPhotoData', () => {
	test('gives the page its own shape: camera name, clock-face date, AVIF and the original', () => {
		const data = toPhotoData(photo);
		expect(data.exif.camera).toBe('FUJIFILM X100VI');
		// 23:30 in Tokyo is the 2nd there, whatever zone the server is in.
		expect(data.exif.dateTaken).toBe('2024-03-02');
		expect(data.exif.shutterSpeed).toBe('1/110');
		expect(data.hash).toBe(`sha256:${photo.sha256}`);
		expect(data.variants.map((v) => `${v.format} ${v.width}`)).toEqual([
			'avif 800',
			'jpeg 800',
			'jpeg 2944'
		]);
		expect(data.variants[2]).toMatchObject({
			original: true,
			size: 4912345,
			url: `/${photo.files[2].key}`
		});
	});

	test('does not repeat the make when the model already has it', () => {
		expect(
			toPhotoData({ ...photo, camera: { make: 'Google', model: 'Google Pixel 6' } }).exif.camera
		).toBe('Google Pixel 6');
		expect(toPhotoData({ ...photo, camera: null }).exif.camera).toBeNull();
	});
});

/** Just enough of R2's binding: get with onlyIf etagDoesNotMatch, as R2 answers it. */
function bucket(objects: Map<string, { text: string; etag: string }>, reads: string[] = []) {
	return {
		async get(key: string, options?: { onlyIf?: { etagDoesNotMatch?: string } }) {
			const object = objects.get(key);
			reads.push(
				object && options?.onlyIf?.etagDoesNotMatch === object.etag ? 'unchanged' : 'body'
			);
			if (!object) return null;
			if (options?.onlyIf?.etagDoesNotMatch === object.etag)
				return { etag: object.etag, size: object.text.length };
			return {
				etag: object.etag,
				size: object.text.length,
				body: true,
				text: async () => object.text
			};
		}
	} as unknown as R2Bucket;
}

describe('readPublishedPhotos', () => {
	test('is null without a set, so the page shows the bundled manifest', async () => {
		expect(await readPublishedPhotos(bucket(new Map()))).toBeNull();
		expect(await readPublishedPhotos(undefined)).toBeNull();
	});

	test('reads the body only when the set changed, and serves the held set if R2 fails', async () => {
		const objects = new Map([[SET_KEY, { text: set([photo]), etag: 'a' }]]);
		const reads: string[] = [];
		const r2 = bucket(objects, reads);
		expect((await readPublishedPhotos(r2))?.map((p) => p.id)).toEqual([photo.id]);
		expect((await readPublishedPhotos(r2))?.map((p) => p.id)).toEqual([photo.id]);
		objects.set(SET_KEY, { text: set([photo, { ...photo, id: 'second' }]), etag: 'b' });
		expect((await readPublishedPhotos(r2))?.map((p) => p.id)).toEqual([photo.id, 'second']);
		expect(reads).toEqual(['body', 'unchanged', 'body']);

		const failing = {
			get: async () => {
				throw new Error('R2 is down');
			}
		} as unknown as R2Bucket;
		expect((await readPublishedPhotos(failing))?.length).toBe(2);
	});
});

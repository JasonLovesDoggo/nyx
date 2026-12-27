/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { parsePublishedSet, readPublishedPhotos } from './published-set';

const photo = {
	id: '2024-03-02_DSCF0003',
	sha256: 'd3ae4907',
	width: 2944,
	height: 4416,
	alt: 'Stone and glass',
	captured: '2024-03-02T23:30:51+09:00',
	camera: { make: 'FUJIFILM', model: 'X100VI' },
	files: [
		{
			key: 'photos/2024-03-02_DSCF0003/d3ae4907/original.jpg',
			type: 'image/jpeg',
			width: 2944,
			bytes: 4912345,
			original: true
		}
	]
};
const index = (photos: unknown[]) =>
	JSON.stringify({ format: 'published-photo-set', version: 1, photos });

test('leaves out photos whose files could point outside the bucket', () => {
	const at = (key: string) => ({ ...photo, files: [{ ...photo.files[0], key }] });
	const photos = parsePublishedSet(
		index([photo, at('https://evil.example/x.jpg'), at('//x.jpg'), at('photos/../x.jpg')])
	);
	expect(photos.map((p) => p.id)).toEqual([photo.id]);
});

test('shows the camera once and the date on the clock where it was taken', () => {
	const [data] = parsePublishedSet(
		index([photo, { ...photo, camera: { make: 'Google', model: 'Google Pixel 6' } }])
	);
	expect(data.exif.camera).toBe('FUJIFILM X100VI');
	expect(data.exif.dateTaken).toBe('2024-03-02');
	expect(
		parsePublishedSet(index([{ ...photo, camera: { make: 'Google', model: 'Google Pixel 6' } }]))[0]
			.exif.camera
	).toBe('Google Pixel 6');
});

test('reads the body only when the set changed, and is null while there is no set', async () => {
	let bodies = 0;
	const r2 = (etag: string | null) =>
		({
			get: async (_: string, options: { onlyIf?: { etagDoesNotMatch?: string } }) => {
				if (!etag) return null;
				if (options.onlyIf?.etagDoesNotMatch === etag) return { etag };
				return { etag, body: true, text: async () => (bodies++, index([photo])) };
			}
		}) as unknown as R2Bucket;
	expect(await readPublishedPhotos(r2('a'))).toHaveLength(1);
	expect(await readPublishedPhotos(r2('a'))).toHaveLength(1);
	expect(bodies).toBe(1);
	expect(await readPublishedPhotos(r2(null))).toBeNull();
});

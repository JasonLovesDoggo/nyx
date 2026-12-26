import sharp from 'sharp';

/** `import url from './image.webp?thumb'` gives a small AVIF as a data URI. */
export function inlineThumbs({ width = 960, quality = 45 } = {}) {
	return {
		name: 'inline-thumbs',
		enforce: 'pre',
		async load(id) {
			if (!id.endsWith('?thumb')) return;
			const file = id.slice(0, -'?thumb'.length);
			this.addWatchFile(file);
			const image = await sharp(file).resize({ width }).avif({ quality, effort: 9 }).toBuffer();
			return `export default ${JSON.stringify(`data:image/avif;base64,${image.toString('base64')}`)};`;
		}
	};
}

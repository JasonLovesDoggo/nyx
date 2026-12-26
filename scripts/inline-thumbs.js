import sharp from 'sharp';

/** `import url from './image.webp?thumb=800'` gives an AVIF that wide as a data URI. */
export function inlineThumbs({ quality = 40 } = {}) {
	return {
		name: 'inline-thumbs',
		enforce: 'pre',
		async load(id) {
			const [, file, width] = id.match(/^(.+)\?thumb=(\d+)$/) ?? [];
			if (!file) return;
			this.addWatchFile(file);
			const image = await sharp(file, { density: 300 })
				.resize({ width: Number(width) })
				.avif({ quality, effort: 9 })
				.toBuffer();
			return `export default ${JSON.stringify(`data:image/avif;base64,${image.toString('base64')}`)};`;
		}
	};
}

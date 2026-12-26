import { readFile } from 'node:fs/promises';
import { minify } from 'vite';

const QUERY = '?minified';

/**
 * `import code from './file.js?minified'` gives the file's source, minified, as a string.
 * Used for scripts the layout inlines into every page's <head>.
 * @returns {import('vite').Plugin}
 */
export function minifiedImport() {
	return {
		name: 'nyx:minified-import',
		enforce: 'pre',
		async resolveId(source, importer) {
			if (!source.endsWith(QUERY)) return null;
			const resolved = await this.resolve(source.slice(0, -QUERY.length), importer, {
				skipSelf: true
			});
			return resolved && `\0${resolved.id}${QUERY}`;
		},
		async load(id) {
			if (!id.startsWith('\0') || !id.endsWith(QUERY)) return null;
			const file = id.slice(1, -QUERY.length);
			this.addWatchFile(file);
			const { code, errors } = await minify(file, await readFile(file, 'utf8'));
			if (errors.length) this.error(errors.map((e) => e.message).join('\n'));
			// Inlined into a <script> element, so a `</script` in the source must not end it early.
			const inlineSafe = code.replace(/<\/(script)/gi, '<\\/$1');
			return `export default ${JSON.stringify(inlineSafe)};`;
		}
	};
}

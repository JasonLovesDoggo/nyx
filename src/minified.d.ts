// `?minified` imports (see scripts/minified-import.js). No imports or exports here,
// so this stays an ambient declaration file.
declare module '*?minified' {
	/** The file's source, minified. */
	const code: string;
	export default code;
}

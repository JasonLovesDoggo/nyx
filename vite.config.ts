import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import adapter from '@sveltejs/adapter-cloudflare';
import { escapeSvelte, mdsvex } from 'mdsvex';
import remarkToc from 'remark-toc';
import rehypeSlug from 'rehype-slug';
import { bundledLanguages, createHighlighter, isSpecialLang } from 'shiki';
import { transformerColorizedBrackets } from '@shikijs/colorized-brackets';
import { transformerStyleToClass } from '@shikijs/transformers';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex-svelte';
import remarkGfm from 'remark-gfm';
import remarkAbbr from 'remark-abbr';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeUnwrapImages from 'rehype-unwrap-images';
import { parse } from 'smol-toml';
import rehypeExternalLinks from 'rehype-external-links';
import devtoolsJson from 'vite-plugin-devtools-json';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { enhancedImages } from '@sveltejs/enhanced-img';
import { inlineThumbs } from './scripts/inline-thumbs.js';
import { escapeTemplateLiteral, rehypeShikiStyles } from './scripts/shiki-styles.js';

// The footer links the deployed commit. Workers Builds provides it as WORKERS_CI_COMMIT_SHA.
// Set it here, not via `.env`: the Cloudflare adapter copies Wrangler's view of `.env` into
// process.env, and Wrangler expands `$WORKERS_CI_COMMIT_SHA` to an empty string.
process.env.PUBLIC_COMMIT_SHA ||= process.env.WORKERS_CI_COMMIT_SHA ?? '';

const catppuccinThemes = {
	mocha: 'catppuccin-mocha',
	macchiato: 'catppuccin-macchiato',
	frappe: 'catppuccin-frappe',
	latte: 'catppuccin-latte'
};

// Grammars load on first use (see resolveLang) rather than all ~250 up front.
const highlighter = await createHighlighter({
	langs: [],
	themes: Object.values(catppuccinThemes)
});

/** Languages whose grammar, and every grammar it embeds, is loaded. */
const readyLangs = new Set();

/** Load the grammar for `lang` if Shiki ships one; otherwise fall back to plain text.
 * Shiki handles ansi and the plain-text names (text, txt, plain, plaintext) itself. */
async function resolveLang(lang) {
	if (isSpecialLang(lang) || readyLangs.has(lang)) return lang;
	try {
		if (!(lang in bundledLanguages)) throw new Error('no bundled grammar');
		// Markdown, MDX, Vue and friends highlight nested code with grammars they only
		// list as lazy, which loadLanguage skips. Load them too, so a nested fence is
		// highlighted no matter which blocks happened to load its language first.
		const { default: grammars } = await bundledLanguages[lang]();
		const lazy = grammars
			.flatMap((grammar) => grammar.embeddedLangsLazy ?? [])
			.filter((name) => name in bundledLanguages);
		await highlighter.loadLanguage(lang, ...new Set(lazy));
		readyLangs.add(lang);
		return lang;
	} catch (error) {
		console.warn(`Failed to load language "${lang}". Falling back to text.`, error);
		return 'text';
	}
}

const htmlEscapes = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
	'`': '&#96;'
};

function escapeHtml(value = '') {
	return value.replace(/[&<>"'`]/g, (char) => htmlEscapes[char]);
}

function getCodeMeta(rawInfo = 'text') {
	const info = String(rawInfo ?? 'text').trim();

	if (!info) {
		return { lang: 'text', file: undefined };
	}

	const [langToken, ...rest] = info.split(/\s+/);
	const normalizedLang = langToken?.toLowerCase() || 'text';
	const remainder = rest.join(' ');
	const metaRegex = /\bfile=(?:"([^"]+)"|'([^']+)'|([^\s]+))/;
	const [, dQuoted, sQuoted, bare] = metaRegex.exec(remainder) ?? [];
	const file = dQuoted ?? sQuoted ?? bare;

	return { lang: normalizedLang, file };
}

/** @type {import('mdsvex').MdsvexOptions} */ const mdsvexOptions = {
	extensions: ['.svx'],
	// layout: {
	// 	_: 'src/mdsvex.svelte'
	// },
	frontmatter: {
		type: 'toml',
		marker: '~',
		parse: (frontmatter, messages) => {
			if (!frontmatter?.trim()) {
				return {};
			}

			try {
				return parse(frontmatter);
			} catch (e) {
				messages.push(
					'Parsing error on line ' + e.line + ', column ' + e.column + ': ' + e.message
				);

				return {};
			}
		}
	},
	highlight: {
		highlighter: async (code, lang = 'text', meta) => {
			const infoString = [lang, meta].filter(Boolean).join(' ');
			const { lang: parsedLang, file } = getCodeMeta(infoString);
			// The label keeps the author's language even if we fall back to plain text.
			const displayLang = parsedLang || 'text';
			// Share each token's four-theme color set through a content-hashed class.
			const styleToClass = transformerStyleToClass({ classPrefix: 'tk-' });
			const highlighted = highlighter.codeToHtml(code, {
				lang: await resolveLang(displayLang),
				themes: catppuccinThemes,
				defaultColor: false,
				transformers: [transformerColorizedBrackets(), styleToClass]
			});

			const safeLang = escapeHtml(displayLang);
			const safeFile = file ? escapeHtml(file) : '';
			const showLang = displayLang !== 'text';

			const copyButton = (
				floating = false
			) => `<button type="button" class="code-block__copy${floating ? ' code-block__copy--floating' : ''}" aria-label="Copy code">
				<svg class="icon-copy" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<rect x="9" y="9" width="13" height="13" rx="2"></rect>
					<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
				</svg>
				<svg class="icon-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="20 6 9 17 4 12"></polyline>
				</svg>
				<span class="sr-only">Copy code</span>
			</button>`;

			const block = `<figure class="code-block" data-codeblock data-lang="${safeLang}"${file ? ` data-file="${safeFile}"` : ''}>
		${
			file
				? `<figcaption class="code-block__caption" title="${safeFile}">${safeFile}</figcaption>`
				: ''
		}
		<div class="code-block__body${showLang ? '' : ' code-block__body--nolabel'}">
			${copyButton(true)}
			${
				showLang
					? `<div class="code-block__meta-row"><span class="code-block__lang">${safeLang}</span></div>`
					: ''
			}
			${highlighted}
		</div>
	</figure>`;

			const escaped = escapeSvelte(block);

			// <style> is raw text: preserve CSS braces rather than HTML-encoding them.
			// The rehype pass deduplicates and minifies these rules per document.
			const css = escapeTemplateLiteral(styleToClass.getCSS());
			return `{@html \`<style data-shiki>${css}</style>${escaped}\` }`;
		}
	},
	remarkPlugins: [remarkToc, remarkMath, remarkAbbr, remarkGfm],
	rehypePlugins: [
		rehypeSlug,
		[rehypeAutolinkHeadings, { behavior: 'wrap', properties: { className: ['sec-anchor'] } }],

		[
			rehypeExternalLinks,
			{
				target: '_blank',
				rel: ['noopener', 'noreferrer'],
				protocols: ['http', 'https'] /* 👈 only these count as external */
			}
		],
		rehypeKatex,
		rehypeUnwrapImages,
		rehypeShikiStyles
	]
};

// import { visualizer } from 'rollup-plugin-visualizer';
export default defineConfig(({ command }) => {
	const isBuild = command === 'build';

	return {
		plugins: [
			inlineThumbs(), // before enhancedImages, which would claim the query
			isBuild && enhancedImages() /* only enable when building for production */,
			tailwindcss(),
			sveltekit({
				preprocess: [vitePreprocess(), mdsvex(mdsvexOptions)],
				extensions: ['.svelte', '.svx'],
				adapter: adapter(),
				inlineStyleThreshold: 100_000 // no extra round trip for CSS
			}),

			// visualizer({ emitFile: true, filename: 'stats.html' }),
			!isBuild && devtoolsJson()
		].filter(Boolean),

		build: {
			target: 'esnext', // modern browsers only: no legacy syntax, no polyfills
			cssMinify: 'lightningcss',
			modulePreload: { polyfill: false } // modern browsers support modulepreload natively
			// NOTE: deliberately no rollupOptions.output.manualChunks. SvelteKit already
			// route-splits the client and isolates lazy deps (leaflet is its own chunk via
			// dynamic import). A React-style per-package manualChunks is ignored for the
			// client build here and only reshapes the server worker bundle, so it's omitted.
		},

		server: { fs: { allow: ['.'] } }
	};
});

import type { Handle } from '@sveltejs/kit/hooks';
import redirects from '#lib/config/redirects.js';
// Framework-free site chrome (theme, menu, footer), inlined into every page's
// <head> so it also runs on pages that ship no JS. Injected here rather than by
// the layout so the script text isn't also bundled into client JS.
import siteScript from '#lib/client/site.js?minified';

const siteScriptTag = `<script>${siteScript}</script>`;

// This hook handles redirects for specific paths to their corresponding URLs.
// I.E. A redirect from '/github' to Site.out.github or so.
export const handle: Handle = async ({ event, resolve }) => {
	const url = event.url.pathname.replace(/\/$/, '');
	const redirectTo = redirects[url];
	if (redirectTo) {
		console.log('[REDIRECTS] Handling redirect for:', url);
		return new Response(null, {
			status: 302,
			headers: { Location: redirectTo }
		});
	}

	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%nyx.site-script%', siteScriptTag)
	});
};

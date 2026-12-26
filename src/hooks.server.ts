import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { deferHydration } from '#lib/server/defer-hydration.js';
import redirects from '#lib/config/redirects.js';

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

	if (building && event.route.id === '/') {
		let html = '';
		return resolve(event, {
			transformPageChunk: ({ html: chunk, done }) => {
				html += chunk;
				return done ? deferHydration(html) : '';
			}
		});
	}

	return resolve(event);
};

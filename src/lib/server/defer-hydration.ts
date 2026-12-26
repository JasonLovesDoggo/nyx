/**
 * Runs before anything else on the page. Resolves `__interacted` on the first sign of a
 * visitor, and replays a button press that lands before the app is ready to handle it.
 */
const bootstrap = `(() => {
	const events = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'focusin', 'scroll'];
	const options = { capture: true, passive: true };
	let pressed;

	window.__interacted = new Promise((resolve) => {
		const activate = (event) => {
			// Chrome sends motionless moves when a page renders under a resting cursor.
			if (event.type === 'pointermove' && !event.movementX && !event.movementY) return;
			for (const name of events) removeEventListener(name, activate, options);
			for (const link of document.querySelectorAll('link[data-deferred]')) link.rel = 'modulepreload';
			resolve();
		};
		for (const name of events) addEventListener(name, activate, options);
	});

	const hold = (event) => {
		const control = event.target.closest('button, input');
		// Popover buttons already work without JS.
		if (!control || control.hasAttribute('popovertarget')) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		pressed = control;
	};
	addEventListener('click', hold, true);
	addEventListener(
		'app:hydrated',
		() => {
			removeEventListener('click', hold, true);
			pressed?.click();
		},
		{ once: true }
	);
})();`;

const START = /import\((".\/_app\/immutable\/entry\/start\.[^"]+")\)\.then\(/;

/**
 * Make a prerendered page load its JS on the first interaction instead of immediately, so
 * the initial load is a single response. Throws if SvelteKit's output changes shape, which
 * fails the build rather than silently shipping eager JS.
 */
export function deferHydration(html: string): string {
	if (!START.test(html)) throw new Error('deferHydration: SvelteKit start script not found');
	return html
		.replace(START, 'window.__interacted.then(() => import($1)).then(')
		.replaceAll(' rel="modulepreload"', ' data-deferred')
		.replace('<head>', () => `<head>\n\t\t<script>${bootstrap}</script>`);
}

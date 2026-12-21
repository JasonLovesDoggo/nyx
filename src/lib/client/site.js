// Site chrome that has to work on every page, including pages that ship no
// framework JS (csr = false): theme, accent and background preferences, the
// menu, the footer's time on site and view count, and code-block copy buttons.
//
// hooks.server.ts inlines this file into <head>, so it runs once per full page
// load, before first paint, and keeps running across SvelteKit client-side
// navigations. Everything is event delegation or a write to <html>, so markup
// Svelte renders later (after a client-side navigation) picks it up for free.
//
// State lives on <html>: the palette as a class, the accent as data-accent and
// --accent-index, the background effect as data-background. Components style
// their "selected" states from those, so they need no JS of their own.
//
// Anything this script writes into the page (timer, view count, checkbox state)
// is static markup in the Svelte components, with no {expression}, so hydration
// on the pages that still hydrate never writes over it.
(() => {
	const root = document.documentElement;
	const PALETTES = ['latte', 'frappe', 'macchiato', 'mocha'];
	// `/hit` counts this view and returns the new total.
	const VIEWS_URL = 'https://abacus.jasoncameron.dev/hit/jasoncameron/portfolio';
	const ACCENTS = [
		'rosewater',
		'flamingo',
		'pink',
		'mauve',
		'red',
		'maroon',
		'peach',
		'yellow',
		'green',
		'teal',
		'sky',
		'sapphire',
		'blue',
		'lavender'
	];

	// Values are JSON in localStorage, as the old Svelte stores wrote them. Older
	// visits may have stored a bare string (`mocha`), which the old theme script
	// accepted, so fall back to the raw value.
	const read = (key) => {
		let raw = null;
		try {
			raw = localStorage.getItem(key);
			return raw === null ? null : JSON.parse(raw);
		} catch {
			return raw;
		}
	};
	const write = (key, value) => {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {
			// private mode or storage disabled: the choice lasts for this page only
		}
	};

	// --- Preferences (applied synchronously, before first paint) ---

	const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
	const systemPalette = () => (systemDark.matches ? 'mocha' : 'latte');

	function applyPalette(name) {
		root.classList.remove(...PALETTES);
		root.classList.add(PALETTES.includes(name) ? name : systemPalette());
	}

	function applyAccent(name) {
		const accent = ACCENTS.includes(name) ? name : 'peach';
		root.dataset.accent = accent;
		root.style.setProperty('--current-accent-color', `var(--color-${accent})`);
		root.style.setProperty('--accent-index', String(ACCENTS.indexOf(accent)));
	}

	function applyBackground(enabled) {
		root.toggleAttribute('data-background', enabled === true);
		syncBackgroundToggles();
		if (enabled === true) startBackground();
		else stopBackground();
	}

	applyPalette(read('palette'));
	applyAccent(read('accent'));
	root.toggleAttribute('data-background', read('background-enabled') === true);

	// Follow the system scheme until the visitor picks a palette.
	systemDark.addEventListener('change', () => {
		if (!PALETTES.includes(read('palette'))) applyPalette(null);
	});

	// Other tabs.
	window.addEventListener('storage', (event) => {
		if (event.key === 'palette') applyPalette(read('palette'));
		if (event.key === 'accent') applyAccent(read('accent'));
		if (event.key === 'background-enabled') applyBackground(read('background-enabled'));
	});

	function syncBackgroundToggles() {
		const on = root.hasAttribute('data-background');
		for (const input of document.querySelectorAll('input[data-toggle-background]')) {
			input.checked = on;
		}
	}

	document.addEventListener('click', (event) => {
		const target = event.target instanceof Element ? event.target : null;

		const palette = target?.closest('[data-set-palette]')?.getAttribute('data-set-palette');
		if (palette) {
			write('palette', palette);
			applyPalette(palette);
		}

		const accent = target?.closest('[data-set-accent]')?.getAttribute('data-set-accent');
		if (accent) {
			write('accent', accent);
			applyAccent(accent);
		}

		const copyButton = target?.closest('.code-block__copy');
		if (copyButton) void copyCode(copyButton);

		// The address is assembled here so it never appears in the markup.
		if (target?.closest('[data-email]')) {
			location.href = `mailto:${atob('Y29udGFjdEA=')}${location.hostname}`;
		}

		// Modified clicks keep their usual meaning (new tab, new window, download).
		const anchor = target?.closest('a[data-copy-anchor]');
		const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
		if (anchor instanceof HTMLAnchorElement && !modified) {
			event.preventDefault();
			history.pushState(null, '', anchor.hash);
			void writeClipboard(location.href);
		}

		// Any link in the menu closes it: the browser won't for new-tab links,
		// modified clicks, the current page, or SvelteKit client-side navigations.
		if (target?.closest('#sidebar-nav a[href]')) {
			document.getElementById('sidebar-nav')?.hidePopover?.();
		}
	});

	document.addEventListener('change', (event) => {
		const input = event.target;
		if (input instanceof HTMLInputElement && input.hasAttribute('data-toggle-background')) {
			write('background-enabled', input.checked);
			applyBackground(input.checked);
		}
	});

	// --- Code blocks ---

	async function copyCode(button) {
		// Shiki renders the full source as text; read only <code>, not the caption or controls.
		const code = button.closest('.code-block')?.querySelector('pre code')?.textContent;
		if (!code) return;
		if (!(await writeClipboard(code))) return;
		button.dataset.copied = 'true';
		setTimeout(() => button.removeAttribute('data-copied'), 2000);
	}

	async function writeClipboard(text) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// No Clipboard API (plain-HTTP origins, older browsers) or permission denied.
		}
		const textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		textarea.style.position = 'fixed';
		textarea.style.opacity = '0';
		document.body.append(textarea);
		textarea.select();
		try {
			return document.execCommand('copy');
		} catch {
			return false;
		} finally {
			textarea.remove();
		}
	}

	// --- Background effect: a blurred 5x5 grid that lights up under the cursor ---

	const GRID = 5;
	const INTERACTIVE =
		'a, button, input, textarea, select, label, summary, [role="button"], [contenteditable]';
	let grid = null;
	let stopListening = null;

	function startBackground() {
		if (grid || !document.body) return;
		grid = document.createElement('div');
		grid.id = 'bg-grid';
		grid.setAttribute('aria-hidden', 'true');
		for (let i = 0; i < GRID * GRID; i++) grid.append(document.createElement('div'));
		document.body.prepend(grid);

		let lastHovered = -1;
		let mouseDown = false;
		let nextAccent = 0;
		const pressed = new Set();

		const render = ({ clientX, clientY }) => {
			const rect = grid.getBoundingClientRect();
			const row = Math.floor(((clientY - rect.top) * GRID) / rect.height);
			const column = Math.floor(((clientX - rect.left) * GRID) / rect.width);
			const cell =
				row >= 0 && row < GRID && column >= 0 && column < GRID ? row * GRID + column : -1;
			const hovered = grid.children[cell];

			if (hovered) {
				if (mouseDown && !pressed.has(cell)) {
					hovered.style.background = `var(--color-${ACCENTS[nextAccent]})`;
					nextAccent = (nextAccent + 1) % ACCENTS.length;
				}
				if (mouseDown) hovered.classList.add('clicked');
			}
			grid.children[lastHovered]?.classList.remove('clicked');
			pressed.delete(lastHovered);
			lastHovered = cell;
			if (cell >= 0 && mouseDown) pressed.add(cell);
		};

		// Did the press land on rendered text? Then leave text selection alone.
		const startedOnText = (x, y) => {
			const position = document.caretPositionFromPoint?.(x, y);
			const node = position
				? position.offsetNode
				: document.caretRangeFromPoint?.(x, y)?.startContainer;
			if (!node || node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false;
			const range = document.createRange();
			range.selectNodeContents(node);
			return [...range.getClientRects()].some(
				(r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
			);
		};

		const controller = new AbortController();
		const passive = { capture: true, passive: true, signal: controller.signal };
		document.addEventListener('mousemove', render, passive);
		document.addEventListener('mouseleave', () => render({ clientX: -1, clientY: -1 }), {
			passive: true,
			signal: controller.signal
		});
		document.addEventListener(
			'mousedown',
			(event) => {
				mouseDown = true;
				const keepSelection =
					(event.target instanceof Element && event.target.closest(INTERACTIVE)) ||
					startedOnText(event.clientX, event.clientY);
				// Drags that don't start on text paint the grid instead of selecting.
				if (event.button === 0 && !keepSelection) event.preventDefault();
				render(event);
			},
			{ capture: true, signal: controller.signal }
		);
		const release = (event) => {
			mouseDown = false;
			render(event);
		};
		document.addEventListener('mouseup', release, passive);
		document.addEventListener('dragend', release, passive);
		stopListening = () => controller.abort();
	}

	function stopBackground() {
		stopListening?.();
		stopListening = null;
		grid?.remove();
		grid = null;
	}

	// --- Footer: time on site and the view count ---

	function pad(n) {
		return String(n).padStart(2, '0');
	}

	function formatTime(seconds) {
		const h = Math.floor(seconds / 3600);
		const m = Math.floor((seconds % 3600) / 60);
		const s = seconds % 60;
		return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
	}

	function startTimeOnSite() {
		const previous = Number(read('total-time-on-site')) || 0;
		const start = Date.now();
		const elapsed = () => previous + Math.floor((Date.now() - start) / 1000);
		const tick = () => {
			// Query each tick: a client-side navigation may have re-rendered the footer.
			for (const el of document.querySelectorAll('[data-time-on-site]')) {
				el.textContent = formatTime(elapsed());
			}
		};
		tick();
		setInterval(tick, 1000);
		const save = () => write('total-time-on-site', elapsed());
		window.addEventListener('pagehide', save);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') save();
		});
	}

	// The browser counts the view: it's the only place that knows a person opened
	// the page. Prerendered pages, bots that don't run JS and hover prerenders
	// (until activated) don't count. The last total paints first so the footer
	// doesn't flash "infinite" while the request is in flight.
	async function countView() {
		const show = (text) => {
			for (const el of document.querySelectorAll('[data-views-count]')) el.textContent = text;
		};
		const cached = read('view-count');
		if (typeof cached === 'string') show(cached);
		try {
			const response = await fetch(VIEWS_URL, { signal: AbortSignal.timeout(5000) });
			if (!response.ok) return;
			const { value } = await response.json();
			if (typeof value !== 'number') return;
			const text = value.toLocaleString();
			write('view-count', text);
			show(text);
		} catch {
			// slow or down: keep the last total, or "infinite"
		}
	}

	// A page prerendered by speculation rules runs this script before anyone sees
	// it; count the view and start the timer only once it's shown.
	function whenShown(callback) {
		if (document.prerendering) {
			document.addEventListener('prerenderingchange', callback, { once: true });
		} else {
			callback();
		}
	}

	function onReady() {
		syncBackgroundToggles();
		if (root.hasAttribute('data-background')) startBackground();
		whenShown(() => {
			startTimeOnSite();
			void countView();
		});
	}

	// --- Page transitions ---

	// Navigations are full page loads animated by cross-document view transitions
	// (@view-transition in app.css). If the visitor starts scrolling, show the live
	// page at once rather than a snapshot lagging behind it.
	window.addEventListener('pagereveal', (event) => {
		const transition = event.viewTransition;
		if (!transition) return;
		const controller = new AbortController();
		const skip = () => transition.skipTransition();
		const options = { passive: true, signal: controller.signal };
		window.addEventListener('wheel', skip, options);
		window.addEventListener('touchmove', skip, options);
		window.addEventListener(
			'keydown',
			(key) => {
				if (key.defaultPrevented || key.ctrlKey || key.metaKey || key.altKey) return;
				if (
					key.target instanceof Element &&
					key.target.closest('input, textarea, select, button, [contenteditable]')
				)
					return;
				if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(key.key))
					skip();
			},
			{ signal: controller.signal }
		);
		const cleanup = () => controller.abort();
		transition.finished.then(cleanup, cleanup);
	});

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', onReady, { once: true });
	} else {
		onReady();
	}
})();

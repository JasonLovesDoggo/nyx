<script lang="ts">
	import '../app.css';
	import Header from '../components/layout/Header.svelte';
	import Footer from '../components/layout/Footer.svelte';
	import Sidebar from '../components/layout/Sidebar.svelte';
	import { page } from '$app/state';
	import { onNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import Site from '#lib/config/common.js';
	import BackgroundEffect from '#components/BackgroundEffect.svelte';
	import { BackgroundEnabled } from '#lib/stores/theme.js';
	import { initCodeBlocks } from '#lib/client/codeblocks.js';
	import { baseJsonLd, jsonLdScript } from '#lib/utils/jsonld.js';

	const { children } = $props();

	let title = $derived(
		[Site.name, ...page.url.pathname.split('/').slice(1)].filter(Boolean).join(' - ')
	);

	let isSidebarOpen = $state(false);
	function toggleSidebar() {
		isSidebarOpen = !isSidebarOpen;
	}
	function closeSidebar() {
		isSidebarOpen = false;
	}

	// Enable View Transitions API for SvelteKit navigation
	onNavigate((navigation) => {
		if (navigation.shallow) return;
		if (!document.startViewTransition) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		return new Promise((resolve) => {
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});

			// Let user scrolling reveal the live page immediately, rather than a
			// transition image lagging behind it. Don't cancel on navigation's own
			// programmatic scroll restoration.
			const controller = new AbortController();
			const skip = () => transition.skipTransition();
			const options = { passive: true, signal: controller.signal };
			window.addEventListener('wheel', skip, options);
			window.addEventListener('touchmove', skip, options);
			window.addEventListener(
				'keydown',
				(event) => {
					if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
					if (
						event.target instanceof HTMLElement &&
						event.target.closest('input, textarea, select, button, [contenteditable]')
					)
						return;
					if (
						['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
					) {
						skip();
					}
				},
				{ signal: controller.signal }
			);
			const cleanup = () => controller.abort();
			void transition.finished.then(cleanup, cleanup);
		});
	});

	onMount(() => {
		initCodeBlocks();
		window.dispatchEvent(new Event('app:hydrated'));
	});
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={Site.description} />

	<!-- Open Graph (OG) Tags -->
	<meta property="og:title" content={title} />
	<meta property="og:description" content={Site.description} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={Site.url} />
	<meta property="og:image" content={`${Site.url}/og-image.png`} />
	<meta property="og:site_name" content={Site.name} />

	<!-- Twitter Card -->
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={Site.description} />
	<meta name="twitter:image" content={`${Site.url}/og-image.png`} />

	<!-- Additional Meta Tags -->
	<meta name="author" content={Site.seo.author} />
	<meta name="keywords" content={Site.tags.join(', ')} />
	<meta name="robots" content="index, follow" />
	<meta name="geo.region" content="US-CA" />
	<meta name="geo.placename" content={Site.seo.location.city} />
	<link rel="canonical" href={Site.url + page.url.pathname} />

	<!-- eslint-disable-next-line svelte/no-at-html-tags -- JSON-LD, escaped in jsonLd() -->
	{@html jsonLdScript(baseJsonLd(page.url.pathname))}
</svelte:head>

<div class="text-text mx-auto flex min-h-screen max-w-[90%] flex-col md:max-w-[80%]">
	{#if $BackgroundEnabled}
		<BackgroundEffect />
	{/if}

	<Header {toggleSidebar} />
	<Sidebar isOpen={isSidebarOpen} {closeSidebar} />
	<main class="flex-1 px-0 py-8 md:px-5">{@render children?.()}</main>
	<Footer />
</div>

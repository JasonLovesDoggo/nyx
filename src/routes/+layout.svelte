<script lang="ts">
	import '../app.css';
	import Header from '../components/layout/Header.svelte';
	import Footer from '../components/layout/Footer.svelte';
	import Sidebar from '../components/layout/Sidebar.svelte';
	import { page } from '$app/state';
	import Site from '#lib/config/common.js';
	import { baseJsonLd, jsonLdScript } from '#lib/utils/jsonld.js';

	const { children } = $props();

	let title = $derived(
		[Site.name, ...page.url.pathname.split('/').slice(1)].filter(Boolean).join(' - ')
	);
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
	<Header />
	<Sidebar />
	<main class="flex-1 px-0 py-8 md:px-5">{@render children?.()}</main>
	<Footer />
</div>

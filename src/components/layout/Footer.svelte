<script lang="ts">
	import { PUBLIC_COMMIT_SHA } from '$app/env/public';
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import Site, { Socials } from '#lib/config/common.js';
	import type { AbacusResponse } from '#lib/types/abacus.js';
	import { IconClock, IconGitCommit } from '@tabler/icons-svelte';
	import { persistentWritable } from '#lib/stores/persistance.js';

	const { value }: { value: string } = $props();

	// The server gives up on abacus after 150 ms and renders "infinite". When that
	// happens, read the count from the browser instead (`/get` doesn't count the
	// visit again; the server's `/hit` may already have).
	let clientViews = $state<string | null>(null);
	const views = $derived(value === 'infinite' && clientViews ? clientViews : value);

	$effect(() => {
		if (value !== 'infinite') return;
		const { instance, namespace, key } = Site.abacus;
		const controller = new AbortController();
		(async () => {
			try {
				const response = await fetch(`${instance}/get/${namespace}/${key}`, {
					signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])
				});
				if (!response.ok) return;
				const { value: count } = (await response.json()) as AbacusResponse;
				clientViews = count.toLocaleString();
			} catch {
				// still slow or down: keep "infinite"
			}
		})();
		return () => controller.abort();
	});

	const year = new Date().getFullYear();
	const shortSha = PUBLIC_COMMIT_SHA ? PUBLIC_COMMIT_SHA.substring(0, 7) : 'dev';
	const commitLinkUrl = PUBLIC_COMMIT_SHA ? `${Site.repo.commitBaseUrl}${PUBLIC_COMMIT_SHA}` : '#';

	let timeOnSite = $state('00:00');

	const totalTimeOnSite = persistentWritable<number>('total-time-on-site', {
		defaultValue: 0
	});

	function formatTime(seconds: number): string {
		const hours = Math.floor(seconds / 3600);
		const minutes = Math.floor((seconds % 3600) / 60);
		const secs = seconds % 60;

		if (hours > 0) {
			return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
		}
		return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
	}

	onMount(() => {
		if (browser) {
			const sessionStart = Date.now();
			const initialTime = $totalTimeOnSite;

			const interval = setInterval(() => {
				const sessionElapsed = Math.floor((Date.now() - sessionStart) / 1000);
				timeOnSite = formatTime(initialTime + sessionElapsed);
			}, 1000);

			const saveTime = () => {
				const sessionElapsed = Math.floor((Date.now() - sessionStart) / 1000);
				$totalTimeOnSite = initialTime + sessionElapsed;
			};

			window.addEventListener('beforeunload', saveTime);

			return () => {
				clearInterval(interval);
				window.removeEventListener('beforeunload', saveTime);
				saveTime();
			};
		}
	});
</script>

<div class="relative m-auto mx-5 mb-5">
	<!-- Raised webring section that morphs into the footer -->
	<div class="relative">
		<!-- The raised section for the webring -->
		<div
			class="bg-mantle border-surface0/20 absolute -top-10 right-5 z-10 flex items-center rounded-t-lg border-t border-r border-l px-4 py-2 shadow-sm md:right-8"
		>
			<div class="text-subtext1 flex items-center gap-x-1 text-xs whitespace-nowrap md:text-sm">
				<span class="text-overlay1">Webrings:</span>
				<a
					href="https://ctp-webr.ing/"
					target="_blank"
					rel="noopener noreferrer"
					class="saturate-[0.5] transition-colors duration-200"
					title="CTP Webring"
				>
					<span class="text-rosewater">c</span><span class="text-green">p</span><span
						class="text-blue"
					>
						t
					</span>
				</a>
				<span class="text-xs leading-none opacity-75">
					<span class="opacity-40">{'{'}</span>
					<a
						href="https://ctp-webr.ing/json/previous"
						target="_blank"
						rel="noopener noreferrer"
						class="text-accent hover:text-accent/80 px-0.5 align-top transition-colors duration-200"
						title="Previous site in webring"
					>
						&lt;
					</a>

					<span class="text-accent opacity-40">|</span>

					<a
						href="https://ctp-webr.ing/json/next"
						target="_blank"
						rel="noopener noreferrer"
						class="text-accent hover:text-accent/80 px-0.5 align-top transition-colors duration-200"
						title="Next site in webring"
					>
						&gt;
					</a>

					<span class="opacity-40">}</span>
				</span>
			</div>
		</div>
	</div>

	<!-- Main footer with smooth connection to the raised section -->
	<footer
		class="bg-crust text-subtext0 border-surface0/20 flex h-auto flex-col items-center justify-center gap-y-3 rounded-lg border p-5 text-sm md:flex-row md:justify-between md:gap-y-0"
	>
		<div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 md:justify-start">
			<span class="whitespace-nowrap">© {year} Jason Cameron</span>

			<span class="text-surface0 hidden md:inline">-</span>

			<div class="flex items-center gap-1 whitespace-nowrap" title="Service Status">
				<span class="relative mr-1.5 flex h-3 w-3">
					<span
						class="animate-duration-[2000ms] bg-green/75 absolute inline-flex h-full w-full animate-ping rounded-full"
					></span>
					<span class="bg-green relative inline-flex h-3 w-3 rounded-full"></span>
				</span>
				<span class="text-subtext1 text-sm font-medium">All Services Nominal</span>
			</div>
		</div>

		<div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 md:justify-end">
			<div class="flex items-center gap-1.5" title="How long you have been surfing my site">
				<IconClock size={14} class="text-subtext1" />
				<span class="text-accent font-mono text-xs">{timeOnSite}</span>
			</div>

			<span class="text-surface0 hidden sm:inline">-</span>

			<a
				href="https://abacus.jasoncameron.dev"
				target="_blank"
				rel="noopener noreferrer"
				class="text-subtext1 hover:text-accent transition-colors duration-200"
				title="View Site Analytics"
			>
				{views} views
			</a>

			<span class="text-surface0 hidden sm:inline">-</span>

			{#if PUBLIC_COMMIT_SHA && PUBLIC_COMMIT_SHA !== 'dev'}
				<a
					href={commitLinkUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="text-subtext1 hover:text-accent flex items-center gap-x-1 transition-colors duration-200"
					title="View deployment commit ({PUBLIC_COMMIT_SHA})"
				>
					<IconGitCommit size={18} stroke={1.5} class="shrink-0" />
					<span>{shortSha}</span>
				</a>
			{:else}
				<span class="text-overlay1 flex items-center gap-x-1" title="Development Build">
					<IconGitCommit size={18} stroke={1.5} class="shrink-0" />
					<span>{shortSha}</span>
				</span>
			{/if}

			<span class="text-surface0 hidden sm:inline">-</span>

			<div class="flex items-center gap-x-3">
				{#each Socials.filter((item) => item.footer) as item (item.url)}
					{const Icon = $derived(item.icon)}
					<a
						href={item.url}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={item.label}
						class="text-subtext1 hover:text-accent transition-colors duration-200"
					>
						<Icon stroke={1.5} />
					</a>
				{/each}
			</div>
		</div>
	</footer>
</div>

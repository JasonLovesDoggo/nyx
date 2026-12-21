<script lang="ts">
	import { onMount } from 'svelte';
	import { IconMapPin, IconSun, IconMoon } from '@tabler/icons-svelte';
	import { browser } from '$app/env';

	let mapContainer = $state<HTMLDivElement>();
	let leafletLoaded = $state(false);
	let mapInstance: L.Map | null = null;
	let currentTime = $state('');
	let isDaytime = $state(true);
	// Center the city label in the current zoom-11 basemap.
	const mapCenter: [number, number] = [37.7873, -122.408];
	// Rec. 709 luminance into the alpha channel, for the tile filters below.
	const luminanceToAlpha = '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.2126 0.7152 0.0722 0 0';
	// Luminance (0, 0.05, 0.1, ..., 1) to coverage. Carto dark tiles: land ~0.05, minor roads
	// ~0.13, water ~0.2, major roads 0.25+; label halos <0.25, label text 0.43+.
	const ramp = (...stops: number[]) =>
		[...stops, ...Array(21 - stops.length).fill(stops.at(-1))].join(' ');
	const waterMask = ramp(0, 0, 0, 0, 1, 1, 0);
	const roadMask = ramp(0, 0, 0.35, 0.6, 0, 0.8, 1);
	const textMask = ramp(0, 0, 0, 0, 0, 0, 0.3, 0.7, 1);

	function updateTime() {
		const now = new Date();
		const localTime = new Intl.DateTimeFormat('en-US', {
			timeZone: 'America/Los_Angeles',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		}).format(now);
		currentTime = localTime;

		// Check if daytime (6 AM - 9 PM)
		const hour = parseInt(localTime.split(':')[0]);
		isDaytime = hour >= 6 && hour < 21;
	}

	onMount(() => {
		// Start clock
		updateTime();
		const interval = setInterval(updateTime, 1000);
		let destroyed = false;
		let visibility: IntersectionObserver | undefined;

		// Leaflet is ~43 KB gzipped: fetch it only when the map is about to scroll into view.
		const loadMap = async () => {
			const L = (await import('leaflet')).default;
			await import('leaflet/dist/leaflet.css');

			if (destroyed || !mapContainer) {
				return;
			}

			mapInstance = L.map(mapContainer, {
				zoomControl: false,
				attributionControl: false,
				dragging: true,
				scrollWheelZoom: true,
				doubleClickZoom: true,
				boxZoom: true,
				keyboard: true,
				touchZoom: true
			}).setView(mapCenter, 11);

			const carto = (style: string) =>
				`https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=cb1_31yr_1_c550289dfdcca99ae44a32c2`;
			const tileOptions = {
				maxZoom: 19,
				attribution: '',
				keepBuffer: 4,
				updateWhenIdle: false,
				updateWhenZooming: false
			};
			// Base and labels are separate layers so each gets its own theme filter.
			L.tileLayer(carto('dark_nolabels'), { ...tileOptions, className: 'map-base' }).addTo(
				mapInstance
			);
			const labels = L.tileLayer(carto('dark_only_labels'), {
				...tileOptions,
				className: 'map-labels'
			});
			keepLabelsUntilLoaded(labels);
			labels.addTo(mapInstance);

			leafletLoaded = true;
		};

		if (browser && mapContainer) {
			visibility = new IntersectionObserver(
				(entries) => {
					if (!entries.some((entry) => entry.isIntersecting)) return;
					visibility?.disconnect();
					void loadMap();
				},
				{ rootMargin: '200px' }
			);
			visibility.observe(mapContainer);
		}

		return () => {
			destroyed = true;
			visibility?.disconnect();
			clearInterval(interval);
		};
	});

	// Leaflet fades each tile of a new zoom level in over the stretched old level. Opaque base
	// tiles hide that, but on the transparent labels layer both levels would show at once (or
	// neither, if the old one is dropped early). Keep the new level hidden and the old one on
	// screen until every new tile has loaded, then swap them in the same frame.
	function keepLabelsUntilLoaded(layer: L.TileLayer) {
		type Grid = {
			_level?: { el: HTMLElement; zoom: number };
			_tiles: Record<string, { current: boolean; loaded?: number; active?: boolean }>;
			_pruneTiles(): void;
			_setView(...args: unknown[]): void;
		};
		const grid = layer as unknown as Grid;
		const prune = grid._pruneTiles.bind(layer);
		const setView = grid._setView.bind(layer);
		let shownZoom: number | undefined;

		const sync = () => {
			const level = grid._level;
			if (!level || level.zoom === shownZoom) return;
			const tiles = Object.values(grid._tiles).filter((tile) => tile.current);
			const ready = tiles.length > 0 && tiles.every((tile) => tile.loaded);
			level.el.style.visibility = ready ? '' : 'hidden';
			if (!ready) return;
			for (const tile of tiles) tile.active = true;
			shownZoom = level.zoom;
			prune();
		};

		grid._pruneTiles = () => {
			if (grid._level?.zoom === shownZoom) prune();
		};
		grid._setView = (...args) => {
			setView(...args);
			sync();
		};
		layer.on('load', sync);
	}

	function recenterMap() {
		if (mapInstance) {
			mapInstance.setView(mapCenter, 11);
		}
	}
</script>

<div
	class="border-surface0 bg-base flex flex-col rounded-xl border p-4 shadow-lg lg:col-span-1 xl:col-span-2"
>
	<button
		onclick={recenterMap}
		class="text-text hover:text-accent mb-3 flex w-full cursor-pointer items-center gap-2 text-left text-sm font-semibold transition-colors"
	>
		<IconMapPin size={16} class="text-accent" />
		Currently Based In
	</button>
	<!--
		Repaint the stock Carto dark tiles in the active palette. Each filter reads the tile's
		luminance, picks out features by brightness (land < minor roads < water < major roads,
		label halo < label text) and stacks theme-colored floods masked by them.
		The SVG must stay rendered (not display: none) for the filters to apply.
	-->
	<svg class="absolute h-0 w-0" aria-hidden="true">
		<filter id="map-base-filter" color-interpolation-filters="sRGB">
			<feColorMatrix values={luminanceToAlpha} result="lum" />
			<feComponentTransfer in="lum" result="waterMask">
				<feFuncA type="table" tableValues={waterMask} />
			</feComponentTransfer>
			<feComponentTransfer in="lum" result="roadMask">
				<feFuncA type="table" tableValues={roadMask} />
			</feComponentTransfer>
			<feFlood style="flood-color: var(--color-base)" result="land" />
			<feFlood style="flood-color: var(--color-mantle)" />
			<feComposite in2="waterMask" operator="in" result="water" />
			<feFlood style="flood-color: var(--color-surface1)" />
			<feComposite in2="roadMask" operator="in" result="roads" />
			<feMerge>
				<feMergeNode in="land" />
				<feMergeNode in="water" />
				<feMergeNode in="roads" />
			</feMerge>
		</filter>
		<filter id="map-labels-filter" color-interpolation-filters="sRGB">
			<feColorMatrix values={luminanceToAlpha} result="lum" />
			<feComponentTransfer in="lum" result="textMask">
				<feFuncA type="table" tableValues={textMask} />
			</feComponentTransfer>
			<feFlood style="flood-color: var(--color-base)" />
			<feComposite in2="SourceAlpha" operator="in" result="halo" />
			<feFlood style="flood-color: var(--color-accent)" />
			<feComposite in2="textMask" operator="in" />
			<feComposite in2="SourceAlpha" operator="in" result="text" />
			<feMerge>
				<feMergeNode in="halo" />
				<feMergeNode in="text" />
			</feMerge>
		</filter>
	</svg>
	<div class="bg-base relative min-h-48 w-full flex-1 overflow-hidden rounded-lg lg:min-h-0">
		{#if browser}
			<div bind:this={mapContainer} class="bg-surface0 absolute inset-0"></div>
			{#if !leafletLoaded}
				<div class="bg-surface0 absolute inset-0 flex items-center justify-center">
					<span class="text-subtext1 text-xs">Loading map...</span>
				</div>
			{/if}
		{:else}
			<div class="absolute inset-0 flex items-center justify-center">
				<span class="text-subtext1 text-xs">Loading map...</span>
			</div>
		{/if}
	</div>
	<div class="mt-3 flex items-center justify-between gap-2">
		<button
			onclick={recenterMap}
			class="text-subtext0 hover:text-accent cursor-pointer text-xs whitespace-nowrap transition-colors"
		>
			San Francisco, CA
		</button>
		{#if currentTime}
			<div class="flex items-center gap-1">
				{#if isDaytime}
					<IconSun size={12} class="text-yellow" />
				{:else}
					<IconMoon size={12} class="text-blue" />
				{/if}
				<span class="text-accent font-mono text-xs whitespace-nowrap">
					{currentTime}
				</span>
			</div>
		{/if}
	</div>
</div>

<style>
	:global(.leaflet-container) {
		background: var(--color-base) !important;
	}

	:global(.leaflet-tile-container) {
		background: var(--color-base) !important;
	}

	:global(.leaflet-pane) {
		background: var(--color-base) !important;
	}

	:global(.map-base) {
		filter: url(#map-base-filter);
	}

	:global(.map-labels) {
		filter: url(#map-labels-filter);
	}

	/* Labels swap a whole zoom level at once (keepLabelsUntilLoaded), so skip the tile fade. */
	:global(.map-labels .leaflet-tile) {
		opacity: 1 !important;
	}
</style>

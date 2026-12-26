<script lang="ts">
	import { IconPalette } from '@tabler/icons-svelte';
	import { paletteNames } from '#lib/stores/theme.js';
</script>

<!-- Clicks are handled by site.js; the selected style follows the palette class on <html>. -->
<h3 class="text-text mb-4 flex items-center gap-2 text-sm font-semibold">
	<IconPalette size={16} class="text-accent" />
	Theme
</h3>
<div
	class="ring-surface0 relative mb-4 flex flex-wrap items-center justify-center gap-1 rounded-md p-1 ring-1 md:justify-start"
>
	{#each paletteNames as name (name)}
		<button
			data-set-palette={name}
			class="text-subtext1 hover:text-subtext0 flex-1 cursor-pointer rounded-[5px] px-2 py-1 text-center text-xs font-medium transition-all duration-300"
		>
			{name.charAt(0).toUpperCase() + name.slice(1)}
		</button>
	{/each}
</div>

<style>
	:global(:root.latte) button[data-set-palette='latte'],
	:global(:root.frappe) button[data-set-palette='frappe'],
	:global(:root.macchiato) button[data-set-palette='macchiato'],
	:global(:root.mocha) button[data-set-palette='mocha'] {
		background-color: var(--color-base);
		color: var(--color-text);
		box-shadow:
			inset 0 0 0 1px color-mix(in oklab, var(--color-accent) 70%, transparent),
			0 1px 2px 0 rgb(0 0 0 / 0.05);
	}
</style>

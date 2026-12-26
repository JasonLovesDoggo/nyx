<script lang="ts">
	import { accentColorNames } from '#lib/stores/theme.js';
</script>

<!-- Clicks and the checkbox are handled by site.js. The selected swatch and the ring
     follow data-accent and --accent-index on <html>, so they need no JS here. -->
<div
	class="relative grid grid-cols-7 gap-[var(--swatch-gap)] [--swatch-gap:0.625rem] md:[--swatch-gap:0.375rem]"
>
	{#each accentColorNames as colorName (colorName)}
		<button
			data-set-accent={colorName}
			aria-label={`Select ${colorName} accent color`}
			title={colorName.charAt(0).toUpperCase() + colorName.slice(1)}
			style:background-color={`var(--color-${colorName})`}
			class="swatch aspect-square min-h-5 w-full min-w-5 cursor-pointer rounded-md shadow-sm transition-all duration-150"
		>
			<span class="sr-only">{colorName}</span>
		</button>
	{/each}

	<!-- animated ring -->
	<div
		class="accent-ring ring-offset-base pointer-events-none absolute top-0 left-0 aspect-square min-h-5 min-w-5 rounded-md ring-2 ring-offset-2 transition-all duration-300 ease-out"
	></div>
</div>

<div class="mt-4 flex items-center">
	<label class="flex cursor-pointer items-center">
		<input
			type="checkbox"
			data-toggle-background
			class="form-checkbox h-4 w-4 rounded text-current"
			aria-label="Toggle the colorful background on/off"
		/>
		<span class="text-subtext0 ml-2 text-sm">
			Background effect: <span class="background-state text-accent"></span>
		</span>
	</label>
</div>

<style>
	.swatch {
		opacity: 0.8;
	}

	.swatch:hover {
		opacity: 1;
		scale: 1.1;
	}

	:global(:root[data-accent='rosewater']) .swatch[data-set-accent='rosewater'],
	:global(:root[data-accent='flamingo']) .swatch[data-set-accent='flamingo'],
	:global(:root[data-accent='pink']) .swatch[data-set-accent='pink'],
	:global(:root[data-accent='mauve']) .swatch[data-set-accent='mauve'],
	:global(:root[data-accent='red']) .swatch[data-set-accent='red'],
	:global(:root[data-accent='maroon']) .swatch[data-set-accent='maroon'],
	:global(:root[data-accent='peach']) .swatch[data-set-accent='peach'],
	:global(:root[data-accent='yellow']) .swatch[data-set-accent='yellow'],
	:global(:root[data-accent='green']) .swatch[data-set-accent='green'],
	:global(:root[data-accent='teal']) .swatch[data-set-accent='teal'],
	:global(:root[data-accent='sky']) .swatch[data-set-accent='sky'],
	:global(:root[data-accent='sapphire']) .swatch[data-set-accent='sapphire'],
	:global(:root[data-accent='blue']) .swatch[data-set-accent='blue'],
	:global(:root[data-accent='lavender']) .swatch[data-set-accent='lavender'] {
		opacity: 1;
		scale: 1.05;
	}

	.accent-ring {
		--index: var(--accent-index, 6);
		width: calc((100% - 6 * var(--swatch-gap)) / 7);
		transform: translate(
			calc(mod(var(--index), 7) * (100% + var(--swatch-gap))),
			calc(round(down, var(--index) / 7, 1) * (100% + var(--swatch-gap)))
		);
		color: var(--current-accent-color);
		--tw-ring-color: currentColor;
	}

	.background-state::after {
		content: 'off';
	}

	:global(:root[data-background]) .background-state::after {
		content: 'on';
	}
</style>

<script lang="ts">
	import { experienceTimeline, type ExperienceTimelineItem } from '#lib/config/pages.js';
	import { IconX, IconExternalLink, IconCalendarEvent } from '@tabler/icons-svelte';
	import { formatDate } from '#lib/utils/date.js';

	function isPast(item: ExperienceTimelineItem): boolean {
		return item.status === 'past' || !!item.endDate;
	}
</script>

<!-- Native popovers: open/close, Escape and light dismiss come from the browser, and
     CSS anchor positioning places them above their trigger, so this ships no JS. -->
<section class="px-4 md:px-0">
	<div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 md:justify-start">
		{#each experienceTimeline as item, i (item.company)}
			{const past = $derived(isPast(item))}
			{const popoverId = $derived(`experience-${i}`)}

			<button
				popovertarget={popoverId}
				style:anchor-name={`--${popoverId}`}
				class={[
					'focus-visible:ring-accent group focus-visible:ring-offset-base flex cursor-pointer items-center gap-2 rounded text-sm transition-opacity duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
					past
						? 'opacity-60 hover:opacity-80 focus-visible:opacity-100'
						: 'hover:opacity-80 focus-visible:opacity-100'
				]}
				aria-label={`View details for ${item.role} at ${item.company}`}
			>
				<img
					src={item.logoUrl}
					alt={item.logoAlt}
					class={[
						'flex max-h-8 min-h-7 w-auto min-w-6 grow-9 object-contain',
						{ 'monochrome-logo': item.logoMonochrome }
					]}
					style={item.logoScale ? `transform: scale(${item.logoScale})` : ''}
				/>
				<span class="text-subtext1 group-hover:text-text group-focus-visible:text-text">
					<span class="whitespace-nowrap">
						<span class={past ? '' : 'text-text font-medium'}>{item.company}</span>
						{#if past}
							<span class="text-overlay0 text-xs"> (Past)</span>
						{/if}
					</span>
				</span>
			</button>

			<div
				id={popoverId}
				popover
				role="dialog"
				aria-label={`${item.role} at ${item.company}`}
				style:position-anchor={`--${popoverId}`}
				class="experience-popover border-surface0 bg-mantle text-text max-w-xs rounded-xl border p-4 shadow-lg"
			>
				<div class="mb-3 flex items-start justify-between">
					<div class="flex items-center gap-3">
						<img
							src={item.logoUrl}
							alt={item.logoAlt}
							class={[
								'h-10 w-auto max-w-16 shrink-0 rounded-md object-contain p-1',
								{ 'monochrome-logo': item.logoMonochrome }
							]}
							style={item.logoScale ? `transform: scale(${item.logoScale})` : ''}
						/>
						<div>
							<h4 class="text-text font-semibold">{item.company}</h4>
							<p class="text-subtext0 text-sm">{item.role}</p>
						</div>
					</div>
					<button
						popovertarget={popoverId}
						popovertargetaction="hide"
						class="text-subtext1 hover:text-accent -m-1 cursor-pointer rounded p-1 transition-colors"
						aria-label="Close details"
					>
						<IconX size={18} />
					</button>
				</div>

				{#if item.details}
					<p class="text-subtext1 mb-3 text-sm">{item.details}</p>
				{/if}

				<div class="text-overlay0 mb-3 flex items-center gap-1.5 text-xs">
					<IconCalendarEvent size={14} class="flex-shrink-0" />

					<span>{formatDate(item.startDate, { yearMonthOnly: true })}</span>
					<span>{past && !item.endDate ? '·' : '-'}</span>
					{#if item.endDate}
						<span>{formatDate(item.endDate, { yearMonthOnly: true })}</span>
					{:else if past}
						<span>Past</span>
					{:else if new Date(item.startDate) > new Date()}
						<span class="text-accent">Incoming</span>
					{:else}
						<span>Present</span>
					{/if}
				</div>

				<a
					href={item.url}
					target="_blank"
					rel="noopener noreferrer"
					class="text-accent hover:text-accent/80 inline-flex items-center gap-1 text-sm transition-colors"
				>
					<span>Visit Website</span>
					<IconExternalLink size={16} stroke={1.5} />
				</a>
			</div>

			{#if i < experienceTimeline.length - 1}
				<span class="text-accent hidden md:inline">/</span>
			{/if}
		{/each}
	</div>
</section>

<style>
	.monochrome-logo {
		filter: brightness(0) invert(1);
	}

	:global(.latte) .monochrome-logo {
		filter: brightness(0);
	}

	/* Above the trigger, flipping below when there is no room. Browsers without anchor
	   positioning fall back to the default centered popover. */
	.experience-popover {
		position-area: top;
		position-try-fallbacks: flip-block;
		margin: 0.5rem;
		opacity: 0;
		scale: 0.95;
		transition:
			opacity 150ms ease-out,
			scale 150ms ease-out,
			overlay 150ms allow-discrete,
			display 150ms allow-discrete;
	}

	.experience-popover:popover-open {
		opacity: 1;
		scale: 1;

		@starting-style {
			opacity: 0;
			scale: 0.95;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.experience-popover {
			transition: none;
		}
	}
</style>

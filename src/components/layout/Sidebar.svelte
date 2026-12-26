<script lang="ts">
	import { mainNavItems, moreNavItems } from '#lib/config/navItems.js';
	import { IconX } from '@tabler/icons-svelte';
	import { page } from '$app/state';
	import ThemeSelector from '#components/themes/ThemeSelector.svelte';
	import ColorSelector from '#components/themes/ColorSelector.svelte';

	let currentPath = $derived(page.url.pathname);
</script>

<!-- A native popover: the browser handles open/close, Escape, clicks outside and focus,
     so the menu also works on pages that ship no JS. -->
<aside
	id="sidebar-nav"
	popover
	aria-label="Navigation"
	class="sidebar bg-mantle text-text border-surface0 fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-64 flex-col border-0 border-l p-0 shadow-xl open:flex"
>
	<div class="border-surface0 flex h-16 shrink-0 items-center justify-between border-b p-4">
		<span class="text-accent font-mono text-lg font-semibold">Navigation</span>
		<button
			popovertarget="sidebar-nav"
			popovertargetaction="hide"
			class="text-subtext1 hover:text-red rounded"
			aria-label="Close navigation menu"
		>
			<IconX size={24} />
		</button>
	</div>

	<div class="border-surface0 shrink-0 border-b p-4">
		<div class="pb-1">
			<ThemeSelector />
		</div>
		<ColorSelector />
	</div>

	<nav class="flex-1 overflow-y-auto p-4">
		<ul class="space-y-2" role="list">
			{#each mainNavItems as item (item.title)}
				{const isActive = $derived(!item.external && currentPath === item.href)}
				<li>
					<a
						href={item.href}
						target={item.external ? '_blank' : undefined}
						rel={item.external ? 'noopener noreferrer' : undefined}
						class="hover:bg-surface0 focus:bg-surface1 block rounded p-2 transition-colors duration-150 focus:outline-none"
						aria-current={isActive ? 'page' : undefined}
					>
						{item.title}
					</a>
				</li>
			{/each}

			<li><hr class="border-surface1 my-2 border-t" /></li>

			<li class="text-subtext0 px-2 py-1 text-xs font-semibold tracking-wider uppercase">More</li>

			{#each moreNavItems as item (item.title)}
				{const isActive = $derived(!item.external && currentPath === item.href)}
				<li>
					<a
						href={item.href}
						target={item.external ? '_blank' : undefined}
						rel={item.external ? 'noopener noreferrer' : undefined}
						class="hover:bg-surface0 focus:bg-surface1 block rounded p-2 transition-colors duration-150 focus:outline-none"
						aria-current={isActive ? 'page' : undefined}
					>
						{item.title}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</aside>

<style>
	/* Slide in from the right; display/overlay transitions keep it visible while it leaves. */
	.sidebar {
		translate: 100% 0;
		transition:
			translate 300ms ease-in-out,
			overlay 300ms allow-discrete,
			display 300ms allow-discrete;
	}

	.sidebar:popover-open {
		translate: 0 0;

		@starting-style {
			translate: 100% 0;
		}
	}

	.sidebar::backdrop {
		backdrop-filter: blur(4px);
	}

	@media (prefers-reduced-motion: reduce) {
		.sidebar {
			transition: none;
		}
	}
</style>

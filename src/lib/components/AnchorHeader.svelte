<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLHeadingElement> {
		level?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		id: string;
		children: Snippet;
		class?: string;
	}

	let { level = 'h2', id, children, class: className = '', ...rest }: Props = $props();
</script>

<!-- A plain link, so it works on pages without JS; site.js also copies it on click. -->
<svelte:element this={level} {id} class="group relative {className}" {...rest}>
	<a
		href="#{id}"
		data-copy-anchor
		class="text-accent absolute -ml-6 cursor-pointer opacity-0 transition-opacity group-hover:opacity-50 hover:opacity-100 focus-visible:opacity-100"
		style="left: -0.5rem;"
		aria-label="Copy link to section"
	>
		#
	</a>
	{@render children()}
</svelte:element>

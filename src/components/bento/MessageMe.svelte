<script lang="ts">
	import OpenAI from '#lib/icons/OpenAI.svelte';
	import Claude from '#lib/icons/Claude.svelte';
	import { MCP } from '#lib/config/mcp.js';

	const q = encodeURIComponent(MCP.prompt);

	const assistants = [
		{ name: 'ChatGPT', icon: OpenAI, href: `https://chatgpt.com/?q=${q}` },
		{ name: 'Claude', icon: Claude, href: `https://claude.ai/new?q=${q}` }
	];
</script>

<div class="border-surface0 bg-base rounded-xl border p-4 shadow-lg">
	<h3 class="text-text mb-3 text-sm font-semibold">Message Me</h3>
	<p class="text-subtext0 mb-4 text-sm">Have your AI send me a message. I reply by email.</p>

	<div class="flex items-center gap-5">
		{#each assistants as assistant (assistant.name)}
			<a
				href={assistant.href}
				target="_blank"
				rel="noopener noreferrer"
				title={assistant.name}
				aria-label={`Message me with ${assistant.name}`}
				class="text-subtext1 hover:text-accent focus-visible:ring-accent rounded transition-colors focus:outline-none focus-visible:ring-2"
			>
				<assistant.icon size={28} />
			</a>
		{/each}
	</div>
</div>

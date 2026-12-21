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

<div class="border-surface0 bg-base flex flex-col rounded-xl border p-4 shadow-lg">
	<h3 class="text-text text-sm font-semibold">Shoot me a ping via:</h3>

	<div class="flex flex-1 items-center justify-center gap-12 py-6">
		{#each assistants as assistant (assistant.name)}
			<a
				href={assistant.href}
				target="_blank"
				rel="noopener noreferrer"
				title={assistant.name}
				aria-label={`Message me with ${assistant.name}`}
				class="text-subtext1 hover:text-accent focus-visible:ring-accent rounded transition-colors focus:outline-none focus-visible:ring-2"
			>
				<assistant.icon size={56} />
			</a>
		{/each}
	</div>
</div>

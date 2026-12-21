<script lang="ts">
	import OpenAI from '#lib/icons/OpenAI.svelte';
	import Claude from '#lib/icons/Claude.svelte';
	import { MCP } from '#lib/config/mcp.js';

	let { label = 'Ping me via' }: { label?: string } = $props();

	// Prefilled prompts that have the assistant message me through /mcp.
	const assistants = [
		{ name: 'ChatGPT', Icon: OpenAI, href: MCP.chatgpt },
		{ name: 'Claude', Icon: Claude, href: MCP.claude }
	];
</script>

<span class="inline-flex items-center gap-1.5 whitespace-nowrap">
	{label}
	{#each assistants as { name, Icon, href } (name)}
		<a
			{href}
			target="_blank"
			rel="noopener noreferrer"
			title={name}
			aria-label={`Message me with ${name}`}
			class="text-accent transition-opacity hover:opacity-75"
		>
			<Icon size={16} />
		</a>
	{/each}
</span>

<script lang="ts">
	interface Props {
		title: string;
		slug: string;
		href?: string;
		config?: string;
		hash?: string;
	}

	let { title, slug, href, config, hash }: Props = $props();

	const words = $derived(title.split(' '));
	const safePath = $derived(slug.split('/').pop() || slug);
	const colorHash = $derived(hash || slug);

	// Parse config string like "4c 3i 5ci 2.5"
	// Format: <size in rem><c?><i?>
	// c = colored (accent), i = italic
	interface WordConfig {
		size: number;
		colored: boolean;
		italic: boolean;
		color?: string;
		colorClass?: string;
	}

	const wordConfigs: WordConfig[] = $derived(
		config
			? config
					.split(/\s+/)
					.filter(Boolean)
					.map((cfg) => {
						const colorMatch = cfg.match(/\[([^\]]+)\]/);
						const cleanedCfg = colorMatch ? cfg.replace(colorMatch[0], '') : cfg;
						const sizeMatch = cleanedCfg.match(/^([\d.]+)/);
						const size = sizeMatch ? parseFloat(sizeMatch[1]) : 3;
						const colored = cleanedCfg.includes('c') || Boolean(colorMatch);
						const italic = cleanedCfg.includes('i');
						const colorToken = colorMatch?.[1];
						const inlineColor = colorToken?.startsWith('#') ? colorToken : undefined;
						const classColor = inlineColor ? undefined : colorToken;
						return {
							size,
							colored,
							italic,
							color: inlineColor,
							colorClass: classColor
						};
					})
			: words.map(() => ({
					size: 3,
					colored: false,
					italic: false
				}))
	);

	// Simple hash function
	function hashCode(str: string): number {
		let hash = 0;
		for (let i = 0; i < str.length; i++) {
			hash = (hash << 5) - hash + str.charCodeAt(i);
			hash |= 0;
		}
		return Math.abs(hash);
	}

	function getViewTransitionName(word: string, wordIndex: number, allWords: string[]): string {
		const normalized = word.toLowerCase().replace(/[^a-z0-9\s-_]/g, '');
		const previousOccurrences = allWords
			.slice(0, wordIndex)
			.filter((w) => w.toLowerCase().replace(/[^a-z0-9\s-_]/g, '') === normalized).length;
		return `_${safePath}__${normalized}${previousOccurrences > 0 ? '___' + previousOccurrences : ''}`;
	}

	// Accent colors (Catppuccin)
	const accentColors = [
		'text-rosewater',
		'text-flamingo',
		'text-pink',
		'text-mauve',
		'text-red',
		'text-maroon',
		'text-peach',
		'text-yellow',
		'text-green',
		'text-teal',
		'text-sky',
		'text-sapphire',
		'text-blue',
		'text-lavender'
	];

	// Grayscale colors (light grays)
	const grayscaleColors = ['text-text', 'text-subtext1', 'text-subtext0', 'text-overlay2'];

	function getColorClass(index: number, colored: boolean): string {
		const h = hashCode(colorHash + index);
		if (colored) {
			return accentColors[h % accentColors.length];
		} else {
			return grayscaleColors[h % grayscaleColors.length];
		}
	}
</script>

{#snippet slabWords()}
	{#each words as word, i (i)}
		{const vtName = $derived(getViewTransitionName(word, i, words))}
		{const wordConfig = $derived(
			wordConfigs[i] ?? {
				size: 3,
				colored: false,
				italic: false,
				color: undefined
			}
		)}
		{const h = $derived(hashCode(colorHash + i))}
		{const fontWeight = $derived(wordConfig.italic ? [300, 400, 500][h % 3] : 900)}
		{const colorClass = $derived(
			wordConfig.color ? '' : (wordConfig.colorClass ?? getColorClass(i, wordConfig.colored))
		)}
		{const inlineStyle = $derived(
			`view-transition-name: ${vtName}; font-size: ${wordConfig.size}rem; font-weight: ${fontWeight};${
				wordConfig.color ? ` color: ${wordConfig.color};` : ''
			}`
		)}
		<span
			class={[
				'leading-none uppercase',
				colorClass,
				wordConfig.italic ? 'font-serif italic' : 'font-jetbrains-mono'
			]}
			style={inlineStyle}
		>
			{word}
		</span>
	{/each}
{/snippet}

{#if href}
	<a {href} class="mx-auto mb-6 block w-full max-w-4xl px-4 outline-none">
		<h2 class="mx-auto flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2">
			{@render slabWords()}
		</h2>
	</a>
{:else}
	<h1
		class="mx-auto mb-6 flex w-full max-w-4xl flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4"
	>
		{@render slabWords()}
	</h1>
{/if}

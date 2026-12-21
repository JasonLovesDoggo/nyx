<script lang="ts">
	import { formatDate } from '#lib/utils/date.js';
	import type { PostEntry } from '#lib/content/posts.js';
	import PostTags from '#components/posts/PostTags.svelte';

	let { data }: { data: { posts: PostEntry[] } } = $props();

	const words = (title: string) => title.split(' ');
	const safePath = (slug: string) => slug.split('/').pop() || slug;

	function getViewTransitionName(
		slug: string,
		word: string,
		wordIndex: number,
		allWords: string[]
	): string {
		const normalized = word.toLowerCase().replace(/[^a-z0-9\s-_]/g, '');
		// Count how many times this word appeared before this index
		const previousOccurrences = allWords
			.slice(0, wordIndex)
			.filter((w) => w.toLowerCase().replace(/[^a-z0-9\s-_]/g, '') === normalized).length;
		return `_${safePath(slug)}__${normalized}${previousOccurrences > 0 ? '___' + previousOccurrences : ''}`;
	}
</script>

<div class="mx-auto max-w-prose px-4 py-8 sm:px-6 lg:px-8">
	<h1 class="text-text mb-8 text-3xl font-bold tracking-tight">Posts</h1>

	{#if data.posts.length}
		<div class="space-y-6">
			{#each data.posts as post (post.slug)}
				{const titleWords = $derived(words(post.metadata.title.text))}
				<a href={`/posts/${post.slug}`} class="block">
					<article class="space-y-2">
						<h2 class="text-text hover:text-accent text-xl font-semibold">
							{#each titleWords as word, i (i)}
								<span
									style="view-transition-name: {getViewTransitionName(
										post.slug,
										word,
										i,
										titleWords
									)};"
								>
									{word}{i < titleWords.length - 1 ? ' ' : ''}
								</span>
							{/each}
						</h2>
						{#if post.metadata.published_at}
							<p class="text-subtext0 text-xs">
								{formatDate(post.metadata.published_at)}
							</p>
						{:else}
							<p class="text-subtext0 text-xs italic">Draft</p>
						{/if}
						<p class="text-subtext1 text-sm">
							{post.metadata.description}
						</p>
						<PostTags {post} showIcon={false} colored={false} />
					</article>
				</a>
			{/each}
		</div>
	{:else}
		<p class="text-subtext0">No posts yet.</p>
	{/if}
</div>

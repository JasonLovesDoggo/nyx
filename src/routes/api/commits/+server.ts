import { env, waitUntil } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fetchLatestCommits } from '#lib/api/commits.js';

export const GET: RequestHandler = async () => {
	const commits = await fetchLatestCommits(env.NYXCACHE, waitUntil);
	return json(commits, { headers: { 'cache-control': 'public, max-age=300' } });
};

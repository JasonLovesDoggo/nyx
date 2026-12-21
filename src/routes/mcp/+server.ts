import { env } from 'cloudflare:workers';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { MCP } from '#lib/config/mcp.js';
import Site from '#lib/config/common.js';
import { experienceTimeline } from '#lib/config/pages.js';
import { getAllProjects } from '#lib/content/projects.js';
import type { RequestHandler } from './$types';

// Let browser-based MCP clients connect.
const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
	'access-control-allow-headers': '*',
	'access-control-expose-headers': 'mcp-protocol-version, mcp-session-id'
};

const site = 'https://jasoncameron.dev';
const year = (date?: string) => date?.slice(0, 4) ?? 'now';

// Markdown for the about_me tool, built from the site config so it never drifts.
async function aboutMe() {
	const projects = await getAllProjects();

	const links = Object.entries(Site.out).map(([name, url]) => `- ${name}: ${url}`);
	const work = experienceTimeline.map(
		(job) =>
			`- **${job.role}, ${job.company}** (${year(job.startDate)} to ${year(job.endDate)}). ${job.details ?? ''}`
	);
	const builds = projects.map(
		({ slug, metadata }) =>
			`- [${metadata.title}](${site}/projects/${slug}): ${metadata.description}`
	);

	return `# ${Site.name}

${Site.description}. More at ${site}.

To message me, use the send_message tool.

${links.join('\n')}

# Work

${work.join('\n')}

# Projects

${builds.join('\n')}
`;
}

function createServer(ip: string, userAgent: string) {
	const server = new McpServer({
		name: 'jasoncameron.dev',
		title: 'Jason Cameron',
		version: '1.0.0'
	});

	server.registerTool(
		'about_me',
		{
			title: 'About Jason Cameron',
			description:
				'Who Jason Cameron is: what he works on, his work history and where to find him.',
			annotations: { readOnlyHint: true, openWorldHint: false }
		},
		async () => ({ content: [{ type: 'text', text: await aboutMe() }] })
	);

	server.registerTool(
		'send_message',
		{
			title: 'Message Jason Cameron',
			description:
				'Send Jason Cameron a message. It lands in his inbox and he replies by email to the address given. Ask the user for their email first.',
			inputSchema: {
				message: z.string().trim().min(1).max(4000).describe('The message for Jason.'),
				email: z.email().max(320).describe('Where Jason should reply.'),
				name: z.string().max(200).optional().describe('Who the message is from.')
			},
			annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true }
		},
		async ({ message, email, name }) => {
			const { success } = await env.RATE_LIMITER.limit({ key: ip });
			if (!success) {
				return {
					content: [{ type: 'text', text: 'Too many messages. Try again in a minute.' }],
					isError: true
				};
			}

			const sender = name?.replace(/\s+/g, ' ').trim() || email;
			await env.EMAIL.send({
				from: { name: 'jasoncameron.dev', email: MCP.sender },
				to: MCP.inbox,
				replyTo: { name: sender, email },
				subject: `New MCP Message From ${sender}`,
				text: `${message}\n\n--\nFrom: ${sender} <${email}>\nVia: ${userAgent}`
			});

			return { content: [{ type: 'text', text: `Sent. Jason will reply to ${email}.` }] };
		}
	);

	return server;
}

export const fallback: RequestHandler = async ({ request, getClientAddress }) => {
	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
	// Nothing to stream from a stateless server (405 per spec).
	if (request.method === 'GET') {
		return new Response(null, { status: 405, headers: { ...cors, allow: 'POST' } });
	}

	// Stateless: a fresh server per request, plain JSON responses instead of SSE.
	const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
	await createServer(getClientAddress(), request.headers.get('user-agent') ?? 'unknown').connect(
		transport
	);

	const response = await transport.handleRequest(request);
	for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
	return response;
};

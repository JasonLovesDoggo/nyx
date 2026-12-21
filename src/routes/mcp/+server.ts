import { env } from 'cloudflare:workers';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { MCP } from '#lib/config/mcp.js';
import Site from '#lib/config/common.js';
import { experienceTimeline } from '#lib/config/pages.js';
import type { RequestHandler } from './$types';

// Let browser-based MCP clients connect.
const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
	'access-control-allow-headers': '*',
	'access-control-expose-headers': 'mcp-protocol-version, mcp-session-id'
};

const about = [
	`# ${Site.name}`,
	Site.description,
	`Based in ${Site.seo.location.city}, ${Site.seo.location.region}. Site: https://jasoncameron.dev`,
	'## Work',
	...experienceTimeline.map(
		(job) =>
			`- ${job.role} at ${job.company} (${job.startDate.slice(0, 7)} to ${job.endDate?.slice(0, 7) ?? 'now'})${job.details ? `: ${job.details}` : ''}`
	),
	'## Links',
	...Object.entries(Site.out).map(([site, link]) => `- ${site}: ${link}`)
].join('\n');

// Served on a plain GET so agents without MCP support know what to do.
const guide = `# ${Site.name}'s MCP server

MCP (Streamable HTTP) endpoint: ${MCP.url}

Tools:
- about_me: who Jason is, his work and links.
- send_message {message, email, name?}: emails Jason. He replies to \`email\`. Ask the user for it.

No MCP client? POST JSON-RPC directly:

curl ${MCP.url} \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"send_message","arguments":{"message":"Hi Jason!","email":"you@example.com","name":"Your Name"}}}'

Chat apps that cannot make POST requests: ask the user to add ${MCP.url} as a custom connector, then use the tools.
`;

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
		() => ({ content: [{ type: 'text', text: about }] })
	);

	server.registerTool(
		'send_message',
		{
			title: 'Message Jason Cameron',
			description:
				'Send Jason Cameron a message. It lands in his inbox and he replies by email to the address given. Ask the user for their email first.',
			inputSchema: {
				message: z.string().min(1).max(4000).describe('The message for Jason.'),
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
				subject: `Message from ${sender}`,
				text: `${message}\n\n--\nFrom: ${sender} <${email}>\nVia: ${userAgent}`
			});

			return { content: [{ type: 'text', text: `Sent. Jason will reply to ${email}.` }] };
		}
	);

	return server;
}

export const fallback: RequestHandler = async ({ request, getClientAddress }) => {
	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
	if (request.method === 'GET') {
		// MCP clients GET to open an SSE stream, which a stateless server never uses (405 per spec).
		// Anything else is a person or agent browsing, so show them how to use it.
		if (request.headers.get('accept')?.includes('text/event-stream')) {
			return new Response(null, { status: 405, headers: { ...cors, allow: 'POST' } });
		}
		return new Response(guide, {
			headers: { ...cors, 'content-type': 'text/markdown; charset=utf-8' }
		});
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

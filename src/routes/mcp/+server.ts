import { env } from 'cloudflare:workers';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { MCP } from '#lib/config/mcp.js';
import type { RequestHandler } from './$types';

// Let browser-based MCP clients connect.
const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
	'access-control-allow-headers': '*',
	'access-control-expose-headers': 'mcp-protocol-version, mcp-session-id'
};

function createServer(ip: string, userAgent: string) {
	const server = new McpServer({
		name: 'jasoncameron.dev',
		title: 'Jason Cameron',
		version: '1.0.0'
	});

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

	// Stateless: a fresh server per request, plain JSON responses instead of SSE.
	const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
	await createServer(getClientAddress(), request.headers.get('user-agent') ?? 'unknown').connect(
		transport
	);

	const response = await transport.handleRequest(request);
	for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
	return response;
};

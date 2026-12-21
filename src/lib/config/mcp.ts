// Used by the homepage "Message Me" card and the /mcp route.
const url = 'https://jasoncameron.dev/mcp';
const prompt = encodeURIComponent(
	`Use the MCP server at ${url} to send Jason Cameron a message. The message is whatever I say next.`
);

export const MCP = {
	url,
	chatgpt: `https://chatgpt.com/?q=${prompt}`,
	claude: `https://claude.ai/new?q=${prompt}`,
	inbox: 'website-mcp@jasoncameron.dev',
	sender: 'mcp@jasoncameron.dev'
};

# MCP Tools Configuration

This guide demonstrates how to integrate Model Context Protocol (MCP) servers to expose external tools to your agent.

## Configuration

You can connect to local stdio servers, HTTP servers, or remote Server-Sent Events (SSE) streams by specifying them in the `mcpServers` list when configuring `LocalAgentConfig`:

### Stdio-based MCP Servers

Useful for running local servers managed by the agent:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  mcpServers: [
    {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-postgres', 'postgresql://localhost/mydb'],
    },
  ],
});

const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('Query the database for all users who registered today.');
  console.log(await response.text());
} finally {
  await agent.close();
}
```

### SSE / HTTP-based MCP Servers

Useful for remote servers running as web services:

```typescript
const config = new LocalAgentConfig({
  mcpServers: [
    {
      type: 'sse',
      url: 'https://mcp.my-api.com/sse',
      headers: {
        Authorization: 'Bearer token_here',
      },
    },
  ],
});
```

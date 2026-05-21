# Google Antigravity SDK MCP Integration

The `mcp` package provides integration with the Model Context Protocol (MCP), allowing the agent to use tools exposed by external MCP servers.

## Core Concepts

### [McpBridge](file:///home/boda/work/antigravity-sdk-ts/src/mcp/bridge.ts#L21)

`McpBridge` simplifies the lifecycle of MCP client sessions and tool registration. It allows connecting to MCP servers and automatically exposing their tools as TS/JS functions for the SDK's [ToolRunner](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts#L93).

Supported connection types:
- **stdio**: For connecting to local MCP servers running as subprocesses.
- **SSE (Server-Sent Events)**: For connecting to remote MCP servers over HTTP/HTTPS.
- **Streamable HTTP**: For connecting to remote MCP servers with HTTP client configurations.

## Usage Example

```typescript
import { McpBridge } from './bridge.js';
import { ToolRunner } from '../tools/toolRunner.js';

const toolRunner = new ToolRunner();
const bridge = new McpBridge();

// Connect to a local MCP server running under Node stdio
await bridge.connectStdio(
    "npx",
    ["-y", "@modelcontextprotocol/server-everything"]
);

// Register the bridge tools into the tool runner
for (const tool of bridge.tools) {
  toolRunner.register(tool);
}

// Tools from the MCP server are now registered in toolRunner
// and available to the agent.

// Cleanup when done
await bridge.stop();
```

Or connect dynamically using configuration:

```typescript
import { McpBridge } from './bridge.js';

const bridge = new McpBridge();

await bridge.connect({
  type: 'stdio',
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-everything']
});

// Cleanup when done
await bridge.stop();
```

## Files

- [bridge.ts](file:///home/boda/work/antigravity-sdk-ts/src/mcp/bridge.ts): Defines the [McpBridge](file:///home/boda/work/antigravity-sdk-ts/src/mcp/bridge.ts#L21) class.
- [bridge.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/mcp/bridge.test.ts): Tests for MCP connection and integration.

## Tests

```bash
npm run test src/mcp/bridge.test.ts
```

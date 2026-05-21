# Advanced Agent Configuration Guide

This guide provides instructions on how to perform advanced configuration for Google Antigravity SDK agents in TypeScript.

## Model Selection

### Default Model

Google Antigravity SDK's default model is `gemini-3.5-flash`.

### Finding Valid Models

To find the most up-to-date list of valid Gemini model identifiers, refer to the official documentation:
- [Google AI Studio Documentation](https://ai.google.dev/gemini-api/docs/models/gemini)

## CRITICAL RULE: Never Assume Valid Model Identifiers

> [!IMPORTANT]
> **Do not assume valid model identifiers.** Avoid guessing model names or assuming they follow a specific pattern. Always verify the valid identifiers from official documentation or user context before using them.

> [!IMPORTANT]
> **Avoid setting the model explicitly unless requested.** It is generally better to leave the model unset to use the default behavior, unless the user has explicitly requested a specific model.

## Advanced Configuration Examples

Here are small code snippets demonstrating advanced configurations using `LocalAgentConfig` in TypeScript.

### Basic Configuration with Model Selection

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  geminiConfig: {
    models: {
      default: 'gemini-3.5-flash'
    }
  }
});

const agent = new Agent(config);
await agent.start();
try {
  // Use the agent
} finally {
  await agent.close();
}
```

### Application Data Directory Override (Artifact & Scratch Storage)

By default, the agent stores generated artifacts (like `task.md`), scratch files, and uploaded media under `~/.gemini/antigravity/brain/`. You can override this location by specifying an absolute path in `appDataDir`:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  appDataDir: '/absolute/path/to/custom/storage',
});

const agent = new Agent(config);
await agent.start();
try {
  // Generated files and artifacts will be written inside the custom directory
} finally {
  await agent.close();
}
```

> [!IMPORTANT]
> **The path must be an absolute path.** Passing relative paths or tilde shortcuts (e.g., `~/`) that are not canonical will trigger a validation error.

### System Instructions and Personas

You can configure system instructions directly in the `LocalAgentConfig`:

```typescript
const config = new LocalAgentConfig({
  systemInstructions: 'You are an expert software architect.',
});
```

For a more detailed guide and complex persona examples, see [persona_config.md](../examples/getting_started/persona_config.md).

### Custom Tools

You can add custom tools to your agent:

```typescript
const config = new LocalAgentConfig({
  tools: [myCustomTool],
});
```

For a full guide on creating and using custom tools, see [custom_tool.md](../examples/getting_started/custom_tool.md).

### MCP Integration

To configure Model Context Protocol (MCP) servers:

```typescript
const config = new LocalAgentConfig({
  mcpServers: [
    {
      type: 'stdio',
      command: 'npx',
      args: ['@modelcontextprotocol/server-everything']
    }
  ],
});
```

For more details, see [mcp_integration.md](mcp_integration.md).

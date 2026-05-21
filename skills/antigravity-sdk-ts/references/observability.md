# Observability

This guide covers how to monitor costs and execution behavior of agents built with the Google Antigravity TS SDK.

## Token Usage Tracking

You can track token usage across a session using `agent.conversation.totalUsage`. This property returns a `UsageMetadata` object containing cumulative counts for the session.

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('Hello');
  const text = await response.text();
  
  const usage = agent.conversation.totalUsage;
  console.log(`Prompt tokens: ${usage.promptTokenCount}`);
  console.log(`Candidates tokens: ${usage.candidatesTokenCount}`);
  console.log(`Thoughts tokens: ${usage.thoughtsTokenCount}`);
  console.log(`Total tokens: ${usage.totalTokenCount}`);
} finally {
  await agent.close();
}
```

The `UsageMetadata` object contains:
- `promptTokenCount`: Number of tokens in the prompt.
- `cachedContentTokenCount`: Number of tokens from cached content.
- `candidatesTokenCount`: Number of tokens in the generated candidates (excluding thinking).
- `thoughtsTokenCount`: Number of tokens used for thinking/reasoning.
- `totalTokenCount`: Sum of prompt + candidates + thinking tokens.

> [!IMPORTANT]
> **Thinking tokens** can significantly increase the total count unexpectedly, especially with models that support extended thinking. Always monitor `thoughtsTokenCount` if you are using thinking models.

> [!CAUTION]
> If the agent execution fails, token usage counts may be reported as 0 or undefined.

## Custom Tracing with Hooks

For advanced monitoring, you can use lifecycle hooks to build custom audit logs or execution traces. For example, you can use a post-tool-call hook to inspect the results of every tool call.

```typescript
import { PostToolCallHook, HookContext, ToolResult } from 'antigravity-sdk-ts';

class AuditLogToolCallHook implements PostToolCallHook {
  async run(context: HookContext, data: ToolResult): Promise<void> {
    console.log(`[AUDIT] Tool execution completed: ${data.name}. Result/Error present.`);
  }
}

// Register the hook in your AgentConfig
const config = new LocalAgentConfig({
  hooks: [new AuditLogToolCallHook()],
});
```

You can also use pre-tool-decide hooks to log or block tool calls before they are executed. For a complete list of available hooks, see [hooks.md](../examples/getting_started/hooks.md).

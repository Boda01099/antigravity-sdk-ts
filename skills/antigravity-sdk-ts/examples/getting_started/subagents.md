# Multi-Agent Delegation (Subagents)

This guide shows how to configure the agent to spawn subagents to delegate complex subtasks.

## Enable Subagents

By default, subagents are enabled. You can control this feature using `CapabilitiesConfig`:

```typescript
import { Agent, LocalAgentConfig, CapabilitiesConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  capabilities: new CapabilitiesConfig({
    enableSubagents: true, // This is true by default
  }),
});

const agent = new Agent(config);
await agent.start();

try {
  // The agent can call the `start_subagent` tool internally
  const response = await agent.chat('Search for files matching *.ts, and for each file run a subagent to check for memory leaks.');
  console.log(await response.text());
} finally {
  await agent.close();
}
```

When subagents are enabled, the agent can call `start_subagent` to spawn new, child conversations with their own prompts. This pattern helps isolate tasks and keeps the main context from getting cluttered.

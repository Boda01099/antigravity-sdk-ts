# Loading Agent Skills

This guide describes how to configure skills (pre-defined instructions, examples, and tool resources) on your agent configuration.

## Agent Skills Configuration

Skills act as reusable bundles that can be registered to guide your agent's behavior for specific domains:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  // You can load external tools and register domain-specific instruction sets
  systemInstructions: 'You are equipped with specialized codebase analysis capabilities.',
});

const agent = new Agent(config);
await agent.start();
try {
  // Use the agent with its loaded capabilities
} finally {
  await agent.close();
}
```

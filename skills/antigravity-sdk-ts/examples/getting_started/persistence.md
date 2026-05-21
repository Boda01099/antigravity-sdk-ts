# Conversation Persistence

This guide shows how to resume conversations across process restarts using the Google Antigravity TS SDK.

## Session Resumption

By specifying a persistent storage directory (`saveDir`) and a `conversationId`, the agent will load all prior conversation history and resume the exact state of the agentic loop:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

// 1. First session: establish context and save ID
const config1 = new LocalAgentConfig({
  saveDir: './my-saved-sessions',
});
const agent1 = new Agent(config1);
await agent1.start();

let conversationId: string | null = null;
try {
  const response = await agent1.chat('Remember this: my secret code is 9876.');
  console.log(await response.text());
  conversationId = agent1.conversationId;
} finally {
  await agent1.close();
}

// 2. Second session: resume using the saved ID
if (conversationId) {
  const config2 = new LocalAgentConfig({
    conversationId: conversationId,
    saveDir: './my-saved-sessions',
  });
  const agent2 = new Agent(config2);
  await agent2.start();

  try {
    const response = await agent2.chat('What is my secret code?');
    console.log(await response.text()); // The agent will recall the secret code!
  } finally {
    await agent2.close();
  }
}
```

Resuming a session loads all accumulated messages, tool runs, and context history, allowing for long-running stateful workflows.

# Periodic Triggers Guide

This guide shows how to run background tasks that react to time intervals or file system events, pushing instructions into the agent.

## Periodic Intervals

To run a task at regular intervals, use the `every` trigger helper:

```typescript
import { Agent, LocalAgentConfig, every, runInteractiveLoop } from 'antigravity-sdk-ts';

// Callback function executed on interval.
// Receives the TriggerContext which can be used to send prompts to the agent.
async function checkDeploymentStatus(ctx: any): Promise<void> {
  await ctx.send('Check the current Kubernetes deployment status.');
}

const config = new LocalAgentConfig({
  triggers: [
    every(60, checkDeploymentStatus), // Runs every 60 seconds
  ],
});

const agent = new Agent(config);
await agent.start();

try {
  // Start interactive session, periodic triggers will print and run in background.
  await runInteractiveLoop(agent);
} finally {
  await agent.close();
}
```

## File Change Triggers

To trigger tasks whenever a file is modified, use the `onFileChange` trigger helper:

```typescript
import { Agent, LocalAgentConfig, onFileChange, runInteractiveLoop } from 'antigravity-sdk-ts';

async function handleFileChange(ctx: any, change: any): Promise<void> {
  console.log(`File change detected: ${change.path} (${change.kind})`);
  await ctx.send(`Review changes to file: ${change.path}`);
}

const config = new LocalAgentConfig({
  triggers: [
    onFileChange('src/index.ts', handleFileChange),
  ],
});

const agent = new Agent(config);
await agent.start();

try {
  await runInteractiveLoop(agent);
} finally {
  await agent.close();
}
```

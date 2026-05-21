# App Data Directory Override Guide

This guide describes how to override the default storage directory for agent files, artifacts, and scratch spaces.

## Specifying a Custom Application Data Directory

By default, the SDK stores all active brains, tasks, scratch spaces, and log outputs under the global system location: `~/.gemini/antigravity/brain/`.

To redirect the agent to store these files in a different, project-specific, or sandboxed directory, set the `appDataDir` property (must be an absolute path):

```typescript
import * as path from 'path';
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const customPath = path.resolve('./custom-agent-storage');

const config = new LocalAgentConfig({
  appDataDir: customPath, // Must be an absolute path
});

const agent = new Agent(config);
await agent.start();
try {
  const response = await agent.chat('Check the workspace for any source files.');
  console.log(await response.text());
} finally {
  await agent.close();
}
```

> [!IMPORTANT]
> The path provided to `appDataDir` must be a fully resolved absolute path. Relative paths will cause configuration validation failures.

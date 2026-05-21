# Google Antigravity SDK Triggers

Triggers are long-lived async functions that run alongside an agent session.
They react to external events (cron schedules, file changes, webhooks) and
push messages back into the agent.

## Overview

Triggers complement **hooks** — they handle different concerns:

| Concept | Hooks | Triggers |
|---------|-------|----------|
| Lifetime | Single dispatch point | Entire session |
| Execution | Inline, blocking | Background, async |
| Purpose | React to agent lifecycle | React to external events |
| Control flow | Can block/modify execution | Can only send messages |

Use **hooks** for agent lifecycle events (`pre_turn`, `post_tool_call`, etc.).
Use **triggers** for external events (timers, file changes, webhooks).

## Quick Start

```typescript
import { Connection } from '../connections/connection.js';
import { every, onFileChange, TriggerContext, TriggerRunner } from './triggers.js';
import { FileChange } from '../types.js';

// 1. Define a trigger using an async function.
const healthCheck = async (ctx: TriggerContext) => {
  // Pings the agent every 5 minutes
  while (!ctx.isCancelled) {
    await ctx.sleep(300000); // 5 minutes in milliseconds
    if (ctx.isCancelled) break;
    await ctx.send("Health check");
  }
};

// 2. Or use a helper factory.
const onConfigChange = async (ctx: TriggerContext, changes: FileChange[]) => {
  for (const change of changes) {
    await ctx.send(`${change.kind}: ${change.path}`);
  }
};

const configWatcher = onFileChange("/etc/app/config.yaml", onConfigChange);

// 3. Wire them into the session using TriggerRunner.
// You can use standard start/stop:
const runner = new TriggerRunner([healthCheck, configWatcher], connection);
await runner.start();

// ... agent session ...

await runner.stop();

// Or use Explicit Resource Management (Symbol.asyncDispose) if supported:
await using runnerWithUsing = new TriggerRunner([healthCheck, configWatcher], connection);
await runnerWithUsing.start();
// runnerWithUsing.stop() called automatically on exit of the scope.
```

## Core Concepts

### [TriggerContext](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts#L20)

The handle provided to every trigger at startup. Provides:

- **`send(content)`**: Push a message to the agent.
- **`isCancelled`**: Boolean getter showing if the trigger context was cancelled.
- **`sleep(ms)`**: Safe cancellation-aware sleep utility.
- **`onCancel(listener)`**: Register a callback when the trigger is cancelled.
- **`waitCancel()`**: Returns a promise that resolves when the trigger is cancelled.

### [Trigger](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts#L83)

A `Trigger` is any async function of type `(ctx: TriggerContext) => Promise<void>`.

## Helper Factories

### [every(intervalSeconds, callback)](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts#L85)

Creates a trigger that runs a callback on a fixed interval (in seconds).

```typescript
const checkStatus = async (ctx: TriggerContext) => {
  const status = await checkService();
  if (!status.ok) {
    await ctx.send(`Unhealthy: ${status}`);
  }
};

const myTrigger = every(300, checkStatus); // Every 5 minutes.
```

### [onFileChange(path, callback)](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts#L105)

Creates a trigger that reacts to filesystem changes. Uses Node's native `fs.watch` for recursive watching.

The callback receives a `FileChange[]` where each `FileChange` has:

- **`kind`**: A `FileChangeKind` enum (`ADDED`, `MODIFIED`, `DELETED`).
- **`path`**: Absolute path to the changed file.

```typescript
import { FileChange, FileChangeKind } from '../types.js';

const handleChange = async (ctx: TriggerContext, changes: FileChange[]) => {
  for (const change of changes) {
    if (change.kind === FileChangeKind.MODIFIED) {
      await ctx.send(`Updated: ${change.path}`);
    }
  }
};

const myTrigger = onFileChange("/path/to/watched/dir", handleChange);
```

## [TriggerRunner](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts#L152)

Manages the lifecycle of registered triggers:

- **`start()`**: Launches each trigger task. Called at session start.
- **`stop()`**: Cancels all trigger contexts and waits for cleanup. Called at session end.
- **`Symbol.asyncDispose` / `__aenter__` & `__aexit__`**: Supports use as an async disposable (e.g. `await using`) or Python-like contexts.
- **Isolation**: Unhandled exceptions in a trigger are logged but don't crash the session or affect other triggers. No auto-restart.
- **No ordering**: Triggers run as independent asynchronous tasks with no ordering guarantees.

Developers are responsible for everything between start and stop — their own async loops, cleanup, and side effects.

> **Note**: The TriggerRunner assumes a 1:1 relationship between the connection and the agent session. Sharing a single connection across multiple agents is not supported.

## Architecture

```
+-------------------------------------------+
|                Session                     |
|                                           |
|  +----------+                             |
|  |HookRunner|  (agent lifecycle hooks)    |
|  +----------+                             |
|       |                                   |
|  dispatch_*()                             |
|       |                                   |
|       v                  +----------+     |
|  [Agent Loop]            | Triggers |     |
|       ^                  +----+-----+     |
|       |                      |            |
|       |                 ctx.send()        |
|       |                      |            |
|  +----+------+          +----v-----+      |
|  |Connection |<---------|  Runner  |      |
|  +-----------+          +----------+      |
+-------------------------------------------+
```

Hooks and triggers are independent — hooks handle agent lifecycle, triggers handle external events. Both communicate with the agent through the Connection.

## Files

| File | Role |
|------|------|
| [triggers.ts](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.ts) | Implementation of `TriggerContext`, `TriggerRunner`, `every`, `onFileChange` |
| [triggers.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/triggers/triggers.test.ts) | Tests for triggers and trigger runner |

## Tests

```bash
npm run test src/triggers/triggers.test.ts
```

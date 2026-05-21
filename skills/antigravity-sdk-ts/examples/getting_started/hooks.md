# Lifecycle Hooks Guide

This guide demonstrates how to intercept and handle agent lifecycle events in the Google Antigravity TS SDK.

## Intercepting Tool Errors

To intercept tool failures and provide custom fallback messages, implement the `OnToolErrorHook` class interface:

```typescript
import { Agent, LocalAgentConfig, OnToolErrorHook, HookContext } from 'antigravity-sdk-ts';

class SimpleFallbackHook implements OnToolErrorHook {
  async run(context: HookContext, error: Error): Promise<string | null> {
    console.log(`Tool threw an error: ${error.message}`);
    // Return a custom string that will be returned to the model as tool output instead of the raw traceback
    return '[Operation failed. Proceed with alternative tools.]';
  }
}

const config = new LocalAgentConfig({
  hooks: [new SimpleFallbackHook()],
});
const agent = new Agent(config);
// Use agent
```

## Available Hooks

The SDK supports several hook class interfaces:

-   **`PreTurnHook`**: Executed before each conversational turn starts.
-   **`PostTurnHook`**: Executed after a turn ends, yielding the final `Step`.
-   **`PreToolCallDecideHook`**: Executed before a tool call is decided (allowing authorization/safety policies to intercept).
-   **`OnToolErrorHook`**: Intercepts tool errors.
-   **`OnCompactionHook`**: Executed when context history is compacted due to capacity limits.

## Custom Class Implementation Example

```typescript
import { PostTurnHook, HookContext, Step } from 'antigravity-sdk-ts';

class TurnLoggerHook implements PostTurnHook {
  async run(context: HookContext, step: Step): Promise<void> {
    console.log(`[Turn ended] Total tokens used: ${step.usageMetadata?.totalTokenCount || 0}`);
  }
}

const config = new LocalAgentConfig({
  hooks: [new TurnLoggerHook()],
});
```

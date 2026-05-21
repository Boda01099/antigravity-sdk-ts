# Error Handling and Debugging in Google Antigravity SDK

This guide is intended for agents assisting users in troubleshooting their Google Antigravity agents in TypeScript/JavaScript.

## Part 1: Debugging & Troubleshooting

When an agent fails or behaves unexpectedly, follow these steps to help the user debug.

### Finding Why It Failed

1.  **Inspect Agent Thoughts**: If the interface or logs expose the agent's internal monologue or "thoughts", examine them to understand what it was trying to do before the failure. See [hello_world.md](../examples/getting_started/hello_world.md) for how to stream thoughts.
2.  **Stream Logs**: Check the execution logs. For custom observability, users can use lifecycle hooks (like `postToolCall` or `onInteraction`) to create their own structured audit logs or execution traces. See [hooks.md](../examples/getting_started/hooks.md) for how to implement these.

---

## Part 2: Error Management

To make agents robust, they should handle errors gracefully and potentially recover from them.

### Catching Exceptions

The SDK provides specific Error classes that you can catch in your application code:

*   **`AntigravityValidationError`**: Raised when input validation fails (e.g., invalid parameters passed to a tool or configuration).
*   **`AntigravityConnectionError`**: Raised when connection issues occur (e.g., WebSocket drops, timeout).

Example:

```typescript
import { AntigravityValidationError, AntigravityConnectionError } from 'antigravity-sdk-ts';

try {
  // Agent operations
} catch (e) {
  if (e instanceof AntigravityValidationError) {
    console.error(`Validation failed: ${e.message}`, e.errors);
  } else if (e instanceof AntigravityConnectionError) {
    console.error(`Connection failed: ${e.message}`);
  } else {
    console.error(`Unknown error: ${e}`);
  }
}
```

### Using Hooks for Error Recovery

You can use the `OnToolErrorHook` to intercept failures in tool execution. This is powerful because it allows the agent to see a fallback value instead of a raw error, potentially allowing it to self-correct and continue the conversation.

Here is a minimal example of implementing a fallback hook:

```typescript
import { OnToolErrorHook, HookContext } from 'antigravity-sdk-ts';

class FallbackHook implements OnToolErrorHook {
  async run(context: HookContext, data: Error): Promise<string | null> {
    if (data instanceof TypeError) {
      // Guide the model toward resolution or provide a safe default
      return '[Could not complete operation. Please try with alternative parameters.]';
    }
    // Let the harness handle other errors with default formatting
    return null;
  }
}
```

To use this hook, add it to the `hooks` list in your `LocalAgentConfig`:

```typescript
import { LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  hooks: [new FallbackHook()],
});
```

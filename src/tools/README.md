# Google Antigravity SDK Tools

The `tools` package provides utilities for managing and executing tools within the Google Antigravity SDK. Tools are JavaScript/TypeScript functions that the agent can invoke to perform actions or fetch information.

## Core Concepts

### [ToolRunner](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts#L93)

`ToolRunner` is a registry and executor for in-process JS/TS tools. It maintains a mapping of tool names to callables and handles their execution.

Key features:
- **Registration**: Register tools with `register(tool, name)`.
- **Execution**: Execute a tool by name with `execute(toolName, args)`.
- **Batch Processing**: Process a list of `ToolCall` objects and return `ToolResult` objects with `processToolCalls(toolCalls)`.
- **Support for Sync, Async, and Generators**: Automatically detects if a tool is async, sync, or returns a generator (which it consumes to completion) and handles it appropriately.

### [ToolWithSchema](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts#L52)

A wrapper class for callables that have an explicit JSON Schema defined. This is useful for tools that come from external sources like MCP servers.

### [ToolContext](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolContext.ts#L23)

`ToolContext` is a conversation-aware context injected into tools that request it. It provides access to the connection and a per-conversation state store.

This is useful when a tool needs to:
- Maintain state across multiple invocations within the same conversation (e.g., a cursor for pagination or a scratchpad).
- Access conversation metadata or the underlying connection to perform advanced operations (like `send` to push an automated notification).
- Share data with other tools used in the same conversation.

**Note on State Sharing**: The state store in `ToolContext` (accessed via `getState` and `setState`) is independent of the `HookContext` used by hooks. State set by a tool is not visible to hooks. Similarly, state set by hooks is not visible to tools. See `hooks/README.md` for details on this separation.

## Usage Example

```typescript
import { ToolRunner } from './toolRunner.js';
import { ToolCall } from '../types.js';

// Define a custom tool function
function myCustomTool(args: { param: string }): string {
  return `Processed: ${args.param}`;
}

const toolRunner = new ToolRunner([myCustomTool]);

// Execute directly
const result = await toolRunner.execute("myCustomTool", { param: "input value" });
console.log(result); // "Processed: input value"

// Process structured tool calls
const calls = [new ToolCall("myCustomTool", { param: "another input" })];
const results = await toolRunner.processToolCalls(calls);
console.log(results[0].result); // "Processed: another input"
```

## Tool Access Control: Disabling vs. Denying

The SDK provides two distinct mechanisms for restricting which tools an agent can use. They operate at different levels and have different trade-offs:

### Disabling tools (config-level)

Use `CapabilitiesConfig.enabledTools` or `CapabilitiesConfig.disabledTools` to control which builtin tools the harness exposes to the model. A disabled tool is **removed from the model's context entirely** — the model never sees its definition, never considers calling it, and never wastes tokens on it.

```typescript
import { LocalAgentConfig } from '../connections/local/connection.js';
import { CapabilitiesConfig, BuiltinTools } from '../types.js';

// Only expose read-only tools — the model can't even see write tools.
const config = new LocalAgentConfig({
  capabilities: new CapabilitiesConfig({
    enabledTools: BuiltinTools.readOnly(),
  }),
});
```

### Denying tools (policy-level)

Use `policy.deny()` to reject specific tool calls at runtime via the hooks system. The tool **remains visible** in the model's context, but calls are rejected with a denial message. This allows the model to understand why access was refused, but each rejected call costs tokens.

```typescript
import { deny, allow } from '../hooks/policy.js';

// The model sees run_command but can't use it for destructive operations.
const policies = [
  deny("run_command", {
    when: (args) => (args.CommandLine || "").includes("rm")
  }),
  allow("*"),
];
```

### When to use which

| Approach | Model sees the tool? | Token cost | Best for |
|---|---|---|---|
| `disabledTools` / `enabledTools` | No | None | Tools irrelevant to the agent's purpose |
| `policy.deny()` | Yes | Wasted on failed calls | Conditional or argument-dependent restrictions |

**Guideline**: Prefer `CapabilitiesConfig` to remove tools the agent should never need. Use policies for runtime guardrails where the decision depends on context, arguments, or user approval.

## Files

- [toolRunner.ts](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts): Defines [ToolRunner](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts#L93) and [ToolWithSchema](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.ts#L52).
- [toolContext.ts](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolContext.ts): Defines [ToolContext](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolContext.ts#L23).
- [toolRunner.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/tools/toolRunner.test.ts): Tests for registering and executing synchronous, asynchronous, generator, and context-dependent tools.

# Antigravity Hook Architecture: Design and Implementation

This document describes the design decisions and current implementation of the hook system in the Google Antigravity SDK, designed to support a granular, secure, and symmetrical lifecycle.

## Overview

Hooks in the Google Antigravity SDK allow users and system components to intercept, observe, and modify the behavior of the agent at various stages of its execution lifecycle. They are essential for observability, policy enforcement, data sanitization, and interactive decision-making.

## Hook Taxonomy

To ensure clear semantics and predictable behavior, hooks are classified into three strict categories:

### 1. Inspect Hooks (Read-Only, Non-Blocking)

- **Purpose**: Observability, logging, and monitoring.
- **Behavior**: They receive data but cannot modify it. They cannot block execution. They are executed asynchronously or concurrently without delaying the main flow.
- **Examples**: `PostToolCallHook`.

### 2. Decide Hooks (Read-Only, Blocking)

- **Purpose**: Policy enforcement, permission checks, and guardrails.
- **Behavior**: They receive data and return a `HookResult` indicating whether execution should proceed (`allow = true`) or be aborted (`allow = false`). They cannot modify the data.
- **Examples**: `PreToolCallDecideHook`.

### 3. Transform Hooks (Modifying, Blocking)

- **Purpose**: Data sanitization, prompt optimization, error recovery, and interactive responses.
- **Behavior**: They receive data, can modify it, and must return the (potentially modified) data. They can also fail, triggering a fail-closed behavior.
- **Examples**: `OnToolErrorHook`, `OnInteractionHook`.

## Execution Order and Security (TOCTOU)

For events that support multiple hook types (e.g., `PreToolCall`), the `HookRunner` enforces a strict execution order to prevent **Time-of-Check to Time-of-Use (TOCTOU)** vulnerabilities:

1. **Decisions**: Executed first to validate the data. If any Decide hook denies, execution is aborted immediately.
2. **Inspections**: Executed after the operation completes to log or observe the actual execution context.

Example for `PreToolCall`: `PreToolCallDecideHook` $\rightarrow$ (Tool Execution) $\rightarrow$ `PostToolCallHook`.

## Context Management

Hooks operate within a hierarchical context system that allows state sharing and correlation across different lifecycle events:

1. **[SessionContext](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts#L49)**: Scoped to the entire agent session.
2. **[TurnContext](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts#L55)**: Scoped to a single turn (prompt/response cycle). Inherits from `SessionContext`.
3. **[OperationContext](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts#L61)**: Scoped to a specific operation (e.g., a model call or tool call). Inherits from `TurnContext`.

This hierarchy ensures that state set in a broader scope is visible to narrower scopes, but not from narrower to broader scopes, preventing cross-talk and ensuring proper cleanup.

### Two Complementary Context Systems

The Antigravity SDK has two independent context/state systems:

- **[HookContext](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts#L26)** (and its subclasses): Hierarchical key-value store for hooks.
- **ToolContext**: Separate key-value store for tools.

These systems do **not** share state. A hook cannot read what a tool wrote to `ToolContext.set_state()`. Similarly, a tool cannot read what a hook wrote to `HookContext`.

This separation is intentional due to:

- **Different Lifecycles**: `HookContext` instances are often short-lived (per operation or turn), while `ToolContext` is session-scoped.
- **Purpose**: Hooks use a hierarchical context to share state across lifecycle events in a single turn or session. Tools use a flat, session-scoped context focused on data needed for execution.

## Connection Compatibility

Hook behavior depends on the connection type.

### `LocalConnection`

- **Built-in tool hooks** (`view_file`, `run_command`, `edit_file`, etc.): `PreToolCallDecideHook` runs and can **approve or deny** built-in tools. `PostToolCallHook` fires when the harness reports the tool as complete. `OnToolErrorHook` fires when the tool fails.
- **Built-in tool results**: When `PostToolCallHook` fires for a built-in tool, the `ToolResult.result` field contains the tool's output as a string. The following table shows what each tool surfaces:

  | Tool | Result Content |
  |---|---|
  | `run_command` | Combined stdout and stderr |
  | `list_dir` | Formatted listing with names, types, and sizes |
  | `find_by_name` | Newline-separated list of matching filenames |
  | `grep_search` | Number of results found |
  | `view_file` | File content (falls back to step text) |
  | `edit_file` | Diff summary (falls back to step text) |
  | `generate_image` | Generated image name |
  | Other tools | The step's `text` field |

  Large outputs may be truncated before delivery.

- **Host-side (custom JS/TS and MCP) tools**: The full hook pipeline runs (Decide → Execute → PostToolCall / OnToolError).
- **Subagent hooks**: Subagent invocations appear as `START_SUBAGENT` tool calls. `PreToolCallDecideHook` fires before the subagent starts, and `PostToolCallHook` fires when the subagent trajectory goes idle, with the subagent's final response as the result. Additionally, hooks fire for **every tool call within a subagent trajectory**. When a subagent calls `run_command` or `view_file`, the parent's `PreToolCallDecideHook` and `PostToolCallHook` fire for those calls. This means a policy that denies `run_command` will deny it whether the parent or any subagent calls it.

## Observing Model Responses

To observe model-generated text:

- Use **`PostTurnHook`**, which receives the complete model response after each agent turn completes.
- Inspect **`conversation.history`** for the full step-by-step trajectory, including intermediate model steps.

## Fail-Safe Strategy

For security-critical operations, the system adopts a **fail-closed** strategy: if a **Decision Hook** denies execution, the operation is aborted.

## Policies

The `policy` module provides a declarative API for expressing tool call policies. Rather than writing raw `PreToolCallDecideHook` implementations, developers define policies using builder functions and let the system handle evaluation:

```typescript
import { deny, allow, askUser, enforce } from './policy.js';
import { ToolCall } from '../types.js';

const myApprovalFn = async (tc: ToolCall): Promise<boolean> => {
  // Ask user for permission or perform custom validation
  return true;
};

const policies = [
  deny("*"),                             // Block everything by default
  allow("view_file"),                    // Except reading files
  deny("run_command", {                  // Block dangerous commands
    when: (args) => (args.CommandLine || "").includes("rm")
  }),
  askUser("run_command", {               // Ask for safe commands
    handler: myApprovalFn
  }),
];

const hook = enforce(policies);
// Register on the Agent / HookRunner
```

### Priority Model

Policies are evaluated using a priority model where specificity and safety determine precedence. Within each level, **first match wins** (short-circuit):

| Level | Specificity | Decision | Example |
|---|---|---|---|
| 1 | Specific | `DENY` | `deny("run_command")` |
| 2 | Specific | `ASK_USER` | `askUser("run_command", ...)` |
| 3 | Specific | `APPROVE` | `allow("run_command")` |
| 4 | Wildcard | `DENY` | `deny("*")` |
| 5 | Wildcard | `ASK_USER` | `askUser("*", ...)` |
| 6 | Wildcard | `APPROVE` | `allow("*")` |

A policy is "specific" when its tool name is an exact tool name, and "wildcard" when the tool name is `*`.

### Predicates

Policies support optional `when` predicates that inspect the tool call arguments:

```typescript
deny("run_command", {
  when: (args) => (args.CommandLine || "").includes("rm")
})
```

Predicates can be sync or async. If a predicate raises an exception, the policy **matches** (fail-closed), ensuring safety.

### ASK_USER

`ASK_USER` policies require a handler function that receives the full `ToolCall` and returns `true` (approve) or `false` (deny):

```typescript
const confirmWithUser = async (tc: ToolCall): Promise<boolean> => {
  // Logic to prompt the developer in CLI or UI
  return true;
};

askUser("run_command", { handler: confirmWithUser });
```

`enforce()` validates at construction time that all `ASK_USER` policies have handlers, failing fast if any are missing.

### Disabling vs. Denying Tools

There are two distinct mechanisms for restricting tool access, and they operate at different levels:

| Mechanism | Where it acts | Model sees the tool? | Token cost | Best for |
|---|---|---|---|---|
| `CapabilitiesConfig.disabled_tools` / `enabled_tools` | Harness config (before model context is built) | **No** — tool is stripped entirely | None | Tools irrelevant to the agent's purpose |
| `policy.deny()` | Hook layer (runtime, per-call) | **Yes** — tool remains in context | Wasted tokens on failed calls | Conditional or argument-dependent restrictions |

**Disabling** a tool via `CapabilitiesConfig` removes it from the model's context entirely. The model never sees the tool definition, never considers calling it, and never wastes tokens on it.

**Denying** a tool via `policy.deny()` leaves the tool visible in the model's context. If the model attempts to call it, the SDK rejects the call and returns a denial message. The model may then retry or choose a different approach. This costs tokens for each failed attempt, but allows for conditional restrictions and lets the model understand *why* access was refused.

## Current Implementation

The implementation is split across the following core files:

- [hooks.ts](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts): Defines base classes and hooks types like `PreToolCallDecideHook` and the [HookRunner](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.ts#L231) class.
- [policy.ts](file:///home/boda/work/antigravity-sdk-ts/src/hooks/policy.ts): Implements declarative policies and the [enforce](file:///home/boda/work/antigravity-sdk-ts/src/hooks/policy.ts#L283) logic.

## Tests

Comprehensive unit tests are provided in:

- [hooks.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/hooks/hooks.test.ts): Verifies hook runners, contexts, and callback handlers.
- [policy.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/hooks/policy.test.ts): Verifies priority-based policies, predicates, and custom handlers.

## Tests Execution

```bash
npm run test src/hooks/hooks.test.ts
npm run test src/hooks/policy.test.ts
```

## See Also

- **[Triggers](../triggers/README.md)**: For long-lived background tasks that react to external events (cron, file changes, webhooks) and push messages into the agent. Hooks handle agent lifecycle; triggers handle external events.

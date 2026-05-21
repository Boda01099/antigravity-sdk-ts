# Safety Policies in Google Antigravity SDK

Reference guide for configuring access control and safety policies in the Google Antigravity SDK.

## Overview

The Google Antigravity SDK provides a declarative policy system to control which tools an agent can execute. Policies are evaluated using a priority-based model to ensure safety and prevent unauthorized actions.

## Default Behavior

By default, `LocalAgentConfig` uses `policy.confirmRunCommand()` which:

-   **Denies** `run_command` (shell execution is blocked)
-   **Allows** all other tools (view, edit, create files, etc.)

This means new agents are **conservative by default** — they cannot execute shell commands unless you explicitly opt in.

If `workspaces` is set on the config, `policy.workspaceOnly()` is also automatically prepended, restricting file tools (`view_file`, `create_file`, `edit_file`) to the configured workspace directories.

### Interactive Sessions

When using `runInteractiveLoop()`, the default deny on `run_command` is automatically upgraded to `askUser` — the user gets a y/n confirmation prompt in the terminal instead of a hard denial.

### Restoring Permissive Behavior

To allow all tools (including `run_command`), pass `policy.allowAll()`:

```typescript
import { LocalAgentConfig, policy } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  systemInstructions: 'You are a helpful assistant.',
  policies: [policy.allowAll()],
});
```

## Policy Resolution Order

Policies are evaluated in the following order of precedence (highest to lowest):

1. **Specific Deny**: `policy.deny('tool_name', ...)`
2. **Specific Ask**: `policy.askUser('tool_name', ...)`
3. **Specific Allow**: `policy.allow('tool_name', ...)`
4. **Wildcard Deny**: `policy.deny('*', ...)`
5. **Wildcard Ask**: `policy.askUser('*', ...)`
6. **Wildcard Allow**: `policy.allow('*', ...)`

Within each priority group, the **first match wins** (short-circuit evaluation).

## Configuration

Use the `policy` module to define policies.

### Allow

Approves tool calls without confirmation.

```typescript
import { policy } from 'antigravity-sdk-ts';

// Allow all calls to view_file
policy.allow('view_file');
```

### Deny

Blocks tool calls immediately.

```typescript
import { policy } from 'antigravity-sdk-ts';

// Deny all calls to run_command
policy.deny('run_command');
```

### Ask User

Requires user confirmation before execution. Must provide a handler.

```typescript
import { policy } from 'antigravity-sdk-ts';

async function myApprovalHandler(toolCall: any): Promise<boolean> {
  // Custom logic to ask user or auto-approve
  // Return true to allow, false to deny
  return true;
}

policy.askUser('run_command', myApprovalHandler);
```

### Wildcards

-   `policy.allowAll()`: Approves all tool calls. Equivalent to `allow('*')`.
-   `policy.denyAll()`: Denies all tool calls. Equivalent to `deny('*')`.

### Convenience Presets

-   `policy.confirmRunCommand()`: Denies `run_command`, allows everything else. This is the **default** policy. Optionally accepts a `handler` to use `askUser` instead of `deny`.
-   `policy.workspaceOnly(workspaces)`: Restricts `view_file`, `create_file`, and `edit_file` to paths within the given workspace directories. Automatically applied when `LocalAgentConfig.workspaces` is set.

## Predicates (Argument Checking)

You can use the `when` parameter to restrict policies based on tool arguments. The predicate receives the tool arguments as an object.

```typescript
import { policy } from 'antigravity-sdk-ts';

// Deny run_command if it contains 'rm'
policy.deny(
  'run_command',
  (args) => (args.CommandLine || '').includes('rm'),
  'deny_rm'
);
```

> [!CAUTION]
> If a predicate throws an error during evaluation, the policy **fails closed** and treats it as a match (i.e., the decision for that policy applies).

## Minimal Safe Templates

### Deny by Default (Recommended for Production)

Start by denying everything and selectively allow safe tools.

```typescript
import { Agent, LocalAgentConfig, CapabilitiesConfig, policy } from 'antigravity-sdk-ts';

const policies = [
  policy.denyAll(),
  policy.allow('view_file'),
  policy.allow('code_search'),
  policy.askUser('run_command', myApprovalHandler),
];

const config = new LocalAgentConfig({
  systemInstructions: 'You are a helpful assistant.',
  capabilities: new CapabilitiesConfig(), // Enables write tools
  policies: policies,
});
```

### Safe Default (No Configuration Needed)

The default `confirmRunCommand()` policy is suitable for most use cases. Simply create a config without specifying policies:

```typescript
const config = new LocalAgentConfig({
  systemInstructions: 'You are a helpful assistant.',
});
```

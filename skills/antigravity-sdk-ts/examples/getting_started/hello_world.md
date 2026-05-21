# Hello World Example

This example demonstrates the most basic chat interaction with an agent using the Google Antigravity TS SDK.

## Basic Chat

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('Hello, World!');
  console.log(await response.text());
} finally {
  await agent.close();
}
```

## Streaming Response

You can stream the response tokens as they arrive using an `for await...of` loop:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('Tell me a short joke.');
  for await (const token of response) {
    process.stdout.write(token);
  }
} finally {
  await agent.close();
}
```

## Streaming Thoughts

You can also stream the model's reasoning process (thoughts) before the final answer:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('What is the capital of France?');
  for await (const thought of response.thoughts()) {
    process.stdout.write(thought);
  }
} finally {
  await agent.close();
}
```

## Interactive Chat Loop

> [!NOTE]
> `runInteractiveLoop()` is a helper method intended to make things extra simple for users who want a quick way to trial their agent in the terminal. For production use cases or custom interaction flows, you should implement your own loop using `agent.chat()` or by interacting directly with the `Conversation` object.

> [!WARNING]
> **This method is not intended for automated agents.**
> `runInteractiveLoop()` requires interactive input from a human user in the terminal. If an automated process attempts to run this, it will block indefinitely waiting for input. This method should only be used by a human user when testing or interacting with the agent directly.

### Mechanics of the Interactive Loop

When you call `await runInteractiveLoop(agent)`, the following mechanics apply:

-   **Prompts**:
    -   It displays a `User:` prompt for standard chat input.
    -   If the agent asks a structured question, it will display the options and collect responses.
-   **Screen Output**:
    -   It prints "Starting interactive loop. Type 'exit' or 'quit' to end." when starting.
    -   It prints the agent's final response prefixed with `Agent:`.
-   **How to Quit**:
    -   Type `exit` or `quit` at the `User:` prompt.
    -   Use `Ctrl+C` or `Ctrl+D` to interrupt.

```typescript
import { Agent, LocalAgentConfig, runInteractiveLoop } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  await runInteractiveLoop(agent);
} finally {
  await agent.close();
}
```

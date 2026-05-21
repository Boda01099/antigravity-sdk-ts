# Google Antigravity SDK Conversation

The `conversation` package provides the [Conversation](file:///home/boda/work/antigravity-sdk-ts/src/conversation/conversation.ts#L33) class, which is the Layer 2 session API in the Google Antigravity SDK. It wraps a `Connection` and adds stateful session management features.

## Core Concepts

### [Conversation](file:///home/boda/work/antigravity-sdk-ts/src/conversation/conversation.ts#L33)

`Conversation` is the primary interface for power users who need more control than the high-level `Agent` class provides, but don't want to deal with the low-level details of `Connection`.

## Mental Model: Agent vs Conversation

The SDK has three layers. Understanding which layer owns which concern prevents confusion:

```
┌──────────────────────────────────────────────┐
│  Agent  (Layer 1 — Lifecycle & Config)       │
│  Owns: config, hooks, triggers, policies,    │
│        MCP bridges, tool runner, chat()      │
│                                              │
│  ┌──────────────────────────────────────────┐│
│  │  Conversation  (Layer 2 — Session)       ││
│  │  Owns: history, turn tracking,           ││
│  │        compaction indices, usage,        ││
│  │        send(), receiveSteps(), chat()    ││
│  │                                          ││
│  │  ┌──────────────────────────────────────┐││
│  │  │  Connection  (Layer 3 — Transport)   │││
│  │  │  Owns: wire protocol, binary,        │││
│  │  │        idle/wakeup, disconnect       │││
│  │  └──────────────────────────────────────┘││
│  └──────────────────────────────────────────┘│
└──────────────────────────────────────────────┘
```

**What lives where:**

| Concern | Owner | Why |
|:--------|:------|:----|
| Config, hooks, policies, tools | **Agent** | These are *declarative setup* — they define what the agent can do, not what it has done. |
| History, turns, usage, compaction | **Conversation** | These are *session state* — they accumulate as the agent interacts. |
| Wire protocol, process lifecycle | **Connection** | This is *transport plumbing* — how bytes move. |

**Can an Agent have multiple Conversations?**

Today, each `Agent` session (`await agent.start()`) creates exactly one `Conversation`. To run multiple independent conversations, create multiple `Agent` instances or use `Conversation` directly with a `Connection` strategy.

**When should I use `agent.conversation`?**

Most users only need `agent.chat()`. Use `agent.conversation` when you need:

- **History inspection** — `agent.conversation.history`
- **Token usage tracking** — `agent.conversation.totalUsage`
- **Step-level streaming** — `agent.conversation.send()` + `agent.conversation.receiveSteps()`
- **Transport access** — `agent.conversation.connection`

Key features:
- **Step History Accumulation**: It automatically records all `Step` objects received from the connection.
- **History Limits**: It supports a maximum history size to prevent memory issues in long sessions, discarding oldest steps when the limit is exceeded.
- **Turn Tracking**: It tracks where each turn (user prompt) starts in the history.
- **Compaction Tracking**: It tracks where the model's context was compacted.
- **Convenience Methods**:
    - `chat(prompt)`: Sends a prompt and waits for the complete response, returning a `ChatResponse`. Natively supports both standard strings and rich `types.Content` multimodal payloads (lists of text strings and semantic content files like `Image` and `Document`).
    - `send(prompt)`: Sends a prompt turn (non-blocking). Accepts strings or complex multimodal payloads.
    - `receiveSteps()`: Async iterator for receiving steps for the current turn.
    - `receiveChunks()`: Async iterator for delta stream tokens and tool events.

## Usage Example

### Using `chat()` (High-level)

```typescript
import { Conversation } from './conversation.js';
import { LocalConnection } from '../connections/local/connection.js';

const connection = new LocalConnection({
  port: 8080,
  conversationId: 'session-123'
});

const conversation = new Conversation(connection);
const response = await conversation.chat("What files are in the current directory?");
console.log(await response.text());

console.log(`Total steps: ${conversation.history.length}`);
```

### Using `send()` and `receiveSteps()` (Low-level steps)

```typescript
import { StepSource, StepType } from '../types.js';

await conversation.send("Tell me a story.");
for await (const step of conversation.receiveSteps()) {
  if (step.source === StepSource.MODEL && step.type === StepType.TEXT_RESPONSE) {
    process.stdout.write(step.content);
  }
}
```

### Real-Time Streaming (High-level Delta Chunks)

For fluid UI applications, you can stream tokens, thoughts, or tool calls in real-time using highly-sugared properties on `ChatResponse`:

```typescript
const response = await conversation.chat("Tell me a story.");

// 1. Stream text answer tokens directly as raw strings
for await (const token of response) {
  process.stdout.write(token);
}

// 2. Stream model reasoning thoughts directly as raw strings
for await (const thought of response.thoughts) {
  showThinkingBubble(thought);
}
```

## Files

- [conversation.ts](file:///home/boda/work/antigravity-sdk-ts/src/conversation/conversation.ts): Defines the [Conversation](file:///home/boda/work/antigravity-sdk-ts/src/conversation/conversation.ts#L33) class.
- [compactor.ts](file:///home/boda/work/antigravity-sdk-ts/src/conversation/compactor.ts): Defines history compaction utilities like [compactHistory](file:///home/boda/work/antigravity-sdk-ts/src/conversation/compactor.ts#L28).
- [conversation.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/conversation/conversation.test.ts): Tests for conversation history tracking, token usage, and streaming.

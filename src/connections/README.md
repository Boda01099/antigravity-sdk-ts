# Google Antigravity SDK Connections

The `connections` package provides the abstraction layer for interacting with agent backends. It decouples the higher-level SDK components (like `Conversation` and `Agent`) from the specific transport and process management details of where the agent is running.

## Core Abstractions

### [AgentConfig](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L25)

`AgentConfig` is the base configuration class. Each connection strategy defines a concrete subclass with the config fields it needs (e.g., [LocalAgentConfig](file:///home/boda/work/antigravity-sdk-ts/src/connections/local/connection.ts#L521) for [LocalConnectionStrategy](file:///home/boda/work/antigravity-sdk-ts/src/connections/local/connection.ts#L542)).

Key methods:
- `createStrategy(toolRunner, hookRunner)`: Abstract method that creates the `ConnectionStrategy` for this config.

### [Connection](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L71)

`Connection` is an abstract base class that represents a live session with an agent backend. Layer 2 APIs depend ONLY on this interface.

Key methods and properties:
- `send(prompt, ...args)`: Sends a prompt to the agent.
- `receiveSteps()`: An async iterable that yields `Step` objects as they are completed by the agent.
- `close()` / `disconnect()`: Disconnects the session and releases resources.
- `cancel()`: Cancels the current turn.
- `isIdle`: Property indicating if the connection is idle.
- `conversationId`: Property returning the conversation identifier.

### [ConnectionStrategy](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L93)

`ConnectionStrategy` is an abstract base class for establishing a `Connection`. It handles process management, transport setup, authentication, and health checking specific to a backend type.

Key methods:
- `connect()`: Returns the established `Connection`.
- `__aenter__()` and `__aexit__()`: Support for use as an async context manager to manage the backend lifecycle.

## Package-per-Strategy Convention

Each connection strategy lives in its own sub-package under `connections/`. A strategy's sub-package co-locates its implementation, config, and tests:

```
connections/
├── connection.ts              # ABCs: Connection, ConnectionStrategy, AgentConfig
├── README.md
└── local/                     # LocalConnection strategy
    ├── connection.ts          # LocalConnection, LocalConnectionStrategy, LocalAgentConfig
    └── connection.test.ts     # Tests for the local connection strategy
```

When adding a new connection strategy, create a new sub-package following this pattern. For example, a remote connection strategy would go in `connections/remote/`.

## Implementations

### `LocalConnection` (`local/`)

`LocalConnection` (and its corresponding `LocalConnectionStrategy`) connects to a Go-based local harness.

- **Transport**: It uses WebSockets via the `ws` library to communicate with the Go harness.
- **Protocol**: It communicates using protobuf messages serialized to JSON.
- **Config**: [LocalAgentConfig](file:///home/boda/work/antigravity-sdk-ts/src/connections/local/connection.ts#L521).
- **Features**:
    - Handles tool calls by executing them via `ToolRunner` and sending results back.
    - Handles question requests from the harness and dispatches them via `HookRunner` (interaction hooks).
    - Dispatches session start/end and turn hooks.
    - Supports loading skills from specified paths via `skillsPaths`.
    - Supports overriding the application data directory for generated artifacts and media via `appDataDir`.

## Usage Example

```typescript
import { LocalConnectionStrategy, LocalAgentConfig } from './local/connection.js';
import { GeminiConfig } from '../types.js';

const config = new LocalAgentConfig({
  wsUrl: "ws://localhost:9000",
  apiKey: "YOUR_API_KEY",
  skillsPaths: ["/path/to/skills"]
});

// Create strategy
const toolRunner = {}; // populated tool runner
const hookRunner = {}; // populated hook runner
const strategy = config.createStrategy(toolRunner, hookRunner);

await strategy.__aenter__();
try {
  const connection = strategy.connect();
  await connection.send("Hello");
  for await (const step of connection.receiveSteps()) {
    console.log(step);
  }
} finally {
  await strategy.__aexit__();
}
```

## Files

- [connection.ts](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts): Defines base abstract interfaces for [Connection](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L71), [ConnectionStrategy](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L93), and [AgentConfig](file:///home/boda/work/antigravity-sdk-ts/src/connections/connection.ts#L25).
- [local/connection.ts](file:///home/boda/work/antigravity-sdk-ts/src/connections/local/connection.ts): Local harness connection strategy.
- [local/connection.test.ts](file:///home/boda/work/antigravity-sdk-ts/src/connections/local/connection.test.ts): Tests for the local WebSocket adapter.

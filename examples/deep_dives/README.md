# Deep Dives

Multi-feature examples that combine several SDK concepts into realistic mini-applications. Each example is self-contained and runnable.

> **Prerequisite:** Make sure you can run the basics first. See the
> [Getting Started](../getting_started/) examples and their
> [README](../getting_started/README.md).

---

## Available Deep Dives

### 🔌 Interactive CLI
* **[interactive_cli.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/interactive_cli.ts)**: A full interactive CLI loop with custom tools, stdio MCP server connection, and interactive approval.
  * **Concepts:** `McpStdioServer`, `policy.askUser`, `AskQuestionHook`, `runInteractiveLoop`.
  * **Run:** `npx ts-node examples/deep_dives/interactive_cli.ts`

### 🛡️ Agent Middleware
* **[agent_middleware.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/agent_middleware.ts)**: Intercepting and controlling agent behavior transparently using stacked hooks.
  * **Concepts:** Stacked hooks, rate limiting (`PreToolCallDecideHook`), audit logs (`PostToolCallHook`), error recovery (`OnToolErrorHook`).
  * **Run:** `npx ts-node examples/deep_dives/agent_middleware.ts`

### 🔄 Async Chat Execution
* **[async_chat.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/async_chat.ts)**: Coordinating concurrent agent sessions and processing streams asynchronously.
  * **Concepts:** Concurrent sessions, custom async promise coordination (`AsyncCondition`), reactive chat loops.
  * **Run:** `npx ts-node examples/deep_dives/async_chat.ts`

### 🔁 Round-Based Chat Turn Controls
* **[round_based_chat.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/round_based_chat.ts)**: Controlling conversational turn dynamics and stopping criteria.
  * **Concepts:** Max turn execution constraints, multi-turn loop control, token-saving mechanisms.
  * **Run:** `npx ts-node examples/deep_dives/round_based_chat.ts`

### 📝 Documentation Maintenance Agent
* **[doc_maintenance_agent.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/doc_maintenance_agent.ts)**: A specialised technical writer agent restricted to modifying documentation.
  * **Concepts:** Custom target directory policies, allowed file predicates, structured writer instructions.
  * **Run:** `npx ts-node examples/deep_dives/doc_maintenance_agent.ts [directory] [--prompt "custom prompt"]`

### 📜 Docstring Maintenance Agent
* **[docstring_maintenance_agent.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/docstring_maintenance_agent.ts)**: Restricting agent tool access to audit and insert docstrings safely.
  * **Concepts:** Tool disabling, file-path constraints, code style auditing.
  * **Run:** `npx ts-node examples/deep_dives/docstring_maintenance_agent.ts [directory] [--prompt "custom prompt"]`

### 🔗 Complete Hook Lifecycle
* **[host_tool_hooks.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/host_tool_hooks.ts)**: A exhaustive dashboard demonstrating every single lifecycle hook.
  * **Concepts:** `onSessionStart`, `onSessionEnd`, `preTurn`, `postTurn`, `preToolCallDecide`, `postToolCall`, `onToolError`, `onInteraction`, `onCompaction`, subagent invocation interception.
  * **Run:** `npx ts-node examples/deep_dives/host_tool_hooks.ts`

### 🖼️ Multimodal Pipeline
* **[multimodal_pipeline.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/multimodal_pipeline.ts)**: A pipeline linking a generation agent and a visual discriminator agent.
  * **Concepts:** Image generation, binary image buffer parsing, multi-agent pipelines, raw byte-based visual inspection.
  * **Run:** `npx ts-node examples/deep_dives/multimodal_pipeline.ts`


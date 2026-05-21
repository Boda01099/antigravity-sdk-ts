# Getting Started with Google Antigravity SDK

This directory contains minimal, single-file examples demonstrating the core features of the Google Antigravity TypeScript SDK.

## 🚀 Quickstart

To get started immediately, install the dependencies, set your API key, and run the basic chat snippet.

### 1. Install & Authenticate

```bash
npm install
npm run build
export GEMINI_API_KEY="your_api_key_here"
```

### 2. Execute Your First Turn

Create a file named `quickstart.ts` and run it:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

async function main() {
  // Initialize the agent configuration. It automatically picks up GEMINI_API_KEY from the environment.
  const config = new LocalAgentConfig();
  const agent = new Agent(config);
  await agent.start();
  
  try {
    const response = await agent.chat("Explain quantum computing in one sentence.");
    console.log(await response.text());
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
```

To run this file using `npx ts-node`:
```bash
npx ts-node quickstart.ts
```

---

## 🗂️ Examples Index

Once you have the quickstart running, explore the modular examples below to understand the SDK's capabilities. Run any example directly from your terminal (e.g., `npx ts-node examples/getting_started/hello_world.ts`).

### 🧱 Core Foundations
The essential building blocks for initializing, configuring, and prompting agents.
* [hello_world.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/hello_world.ts): Initializing an agent, manual startup/shutdown, and simple chat turn.
* [streaming.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/streaming.ts): Real-time token streaming and inspecting model reasoning via `response.thoughts()`.
* [persona_config.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/persona_config.ts): Customizing agent behavior through instructions, name, and persona settings.
* [app_data_dir_override.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/app_data_dir_override.ts): Overriding the default SDK data directories for custom file and workspace storage.

### 🛡️ Safety & Governance
Securing agent actions and keeping humans in control before executing external tools.
* [policies.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/policies.ts): Implementing robust safety policies ("Deny by Default", allowlisting, and `askUser`).
* [error_handler.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/error_handler.ts): Intercepting and handling tool execution errors using lifecycle hooks.
* [human_in_the_loop.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/human_in_the_loop.ts): Demonstrating human intervention workflows where agents request feedback via `AskQuestionHook`.

### 🧩 Structured & Multimodal Interactivity
Handling complex inputs and enforcing strict data outputs.
* [structured_output.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/structured_output.ts): Enforcing strictly typed JSON responses matching a JSON schema.
* [multimodal.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/multimodal.ts): Working with multiple media types (images, files) and calling image generation capabilities.

### 🛠️ Tools, Skills, & Delegation
Extending agent capabilities and orchestrating multi-agent workflows.
* [custom_tools.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/custom_tools.ts): Defining stateful TypeScript functions as tools using `ToolContext`.
* [mcp_tools.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/mcp_tools.ts): Connecting to standard Model Context Protocol (MCP) servers to acquire external tools.
* [agent_skills.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/agent_skills.ts): Registering reusable high-level script files as skills inside the agent's workspace.
* [subagents.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/subagents.ts): Spawning independent subagents to delegate research and sub-tasks.

### ⚙️ Lifecycle, Proactivity, & Observability
Controlling execution flow, reacting to background events, auditing performance, and maintaining session state.
* [hooks.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/hooks.ts): Intercepting session and turn lifecycle events (`preTurn`, `postTurn`).
* [triggers.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/triggers.ts): Running background checks and periodic tasks during active conversations.
* [persistence.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/persistence.ts): Saving and resuming stateful conversation sessions across restarts.
* [observability.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/observability.ts): Inspecting session metadata, token usage stats, and tracking execution steps.
* [autonomous_shell.ts](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/autonomous_shell.ts): Running an agent in a background task loop to autonomously interact with the shell environment.


---
name: antigravity-sdk-ts
description: "Design, implement, and debug autonomous AI agents and multi-agent systems using the Google Antigravity (AGY) SDK (TypeScript). ACTIVATE this skill when the user wants to create, configure, or orchestrate Google Antigravity agents in TypeScript."
---

# Google Antigravity TypeScript SDK

## Installation & Setup

Before proceeding with any Google Antigravity tasks in TypeScript, ensure the environment is ready:

-   **Verify Applicability**: If operating in an existing codebase, verify that using this TypeScript/JavaScript SDK is possible and appropriate for the project.
-   **Check Dependencies**: Check if `antigravity-sdk-ts` (or the local link) is listed in `package.json`.
-   **Install Package**: Ensure the package dependencies are installed (`npm install`).
-   **Authentication Setup**: Check for a valid `GEMINI_API_KEY` environment variable (required to access Gemini models).
    -   If credentials are missing, you MUST actively help the user get set up with an API key by providing the following link:
        -   Default to Google AI Studio: `https://aistudio.google.com/app/api-keys`
    -   Explain that the API key can be passed explicitly in code as shorthand (e.g., `new LocalAgentConfig({ apiKey: "..." })`) or automatically read from the environment.

## Routing Table

Use the following information to dig deeper into specific topics based on the user request. Read the referenced files or explore the directories to find relevant information.

### References

-   If the user needs to understand the high-level overview and core concepts of the Google Antigravity SDK (Agent, Conversation, Connection), read [architecture.md](references/architecture.md).
-   If the user needs to perform advanced agent configuration, select appropriate models, or understand the critical rules for model identifiers to avoid assumptions, read [agent_configuration.md](references/agent_configuration.md).
-   If the user needs to extend an agent's capabilities by integrating Model Context Protocol (MCP) servers, or configure tool permissions for the agent, read [mcp_integration.md](references/mcp_integration.md).
-   If the user needs to define safety policies, resolve execution order, or restrict agent actions using predicates, read [safety_policies.md](references/safety_policies.md).
-   If the user needs to debug failed agents, stream logs, or implement error recovery using hooks to make agents robust, read [error_handling.md](references/error_handling.md).
-   If the user needs to monitor costs, track token usage (including thinking tokens), or build custom audit logs for advanced monitoring, read [observability.md](references/observability.md).
-   If the user needs to see a list of built-in tools and understand their default state, read [built_in_tools.md](references/built_in_tools.md).

### Examples

-   If the user needs to implement basic agent behavior, streaming responses, or expose internal thoughts, read [hello_world.md](examples/getting_started/hello_world.md).
-   If the user needs to equip an agent with custom capabilities (tools) derived from TypeScript functions, or maintain agent state across tool execution, read [custom_tool.md](examples/getting_started/custom_tool.md).
-   If the user needs to shape an agent's persona, define its system instructions, or dynamically adapt its behavior, read [persona_config.md](examples/getting_started/persona_config.md).
-   If the user needs to build multimodal agents capable of processing images and PDFs, or generating visual content, read [multimodal.md](examples/getting_started/multimodal.md).
-   If the user needs to implement multi-agent delegation, allowing a main agent to spawn and orchestrate subagents for complex tasks, read [subagents.md](examples/getting_started/subagents.md).
-   If the user needs to connect an agent to external services via MCP (Stdio, SSE, or HTTP), read [mcp_tools.md](examples/getting_started/mcp_tools.md).
-   If the user needs to create proactive agents that respond to time-based events or file system triggers in the background, read [periodic_trigger.md](examples/getting_started/periodic_trigger.md).
-   If the user needs to intercept agent lifecycle events (e.g., pre/post turn, tool execution, errors) to customize execution flow, read [hooks.md](examples/getting_started/hooks.md).
-   If the user needs to implement persistent agents that remember past interactions across sessions, read [persistence.md](examples/getting_started/persistence.md).
-   If the user needs to override the default application data directory for agent artifacts, scratch files, and media storage, read [app_data_dir_override.md](examples/getting_started/app_data_dir_override.md).
-   If the user needs an agent to output structured data (e.g., JSON matching a schema) for reliable integration, read [structured_output.md](examples/getting_started/structured_output.md).
-   If the user needs to add, configure, or load agent skills into the Google Antigravity SDK agent, read [agent_skills.md](examples/getting_started/agent_skills.md).

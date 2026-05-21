# Google Antigravity SDK — Examples

Runnable examples that demonstrate the Google Antigravity TypeScript SDK, organized from introductory snippets to more advanced patterns.

## Prerequisites

Ensure you have installed the dependencies and built the SDK:

```bash
npm install
npm run build
export GEMINI_API_KEY="your_api_key_here"
```

## Directory Layout

### [getting_started/](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/)

**Start here.** Bite-sized, single-file examples — one feature per file. Each runs standalone and covers a core SDK concept: agents, streaming, tools, policies, hooks, structured output, and more.

→ See the [Getting Started README](file:///home/boda/work/antigravity-sdk-ts/examples/getting_started/README.md) for the full index and a quickstart snippet.

### [deep_dives/](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/)

Multi-feature examples that combine several SDK concepts into realistic mini-applications:

| Example | What it demonstrates |
|---|---|
| [interactive_cli.ts](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/interactive_cli.ts) | Full interactive CLI with custom tools, MCP servers, and hook-based tool approval. |

→ See the [Deep Dives README](file:///home/boda/work/antigravity-sdk-ts/examples/deep_dives/README.md) for more details.

### [resources/](file:///home/boda/work/antigravity-sdk-ts/examples/resources/)

Shared assets used by the examples (images, MCP server, sample files).

// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating every supported lifecycle hook.
 *
 * This example registers one hook for each supported lifecycle event and logs
 * what was received. The hooks themselves are trivial — the goal is to show how
 * to wire every hook type and what data each one receives.
 *
 * Supported hooks:
 *   - OnSessionStartHook — session begins
 *   - OnSessionEndHook — session ends
 *   - PreTurnHook — before each turn (can deny)
 *   - PostTurnHook — after each turn (observes response)
 *   - PreToolCallDecideHook — before tool call (can deny)
 *   - PostToolCallHook — after tool call (observes result)
 *   - OnToolErrorHook — on tool failure (can provide recovery value)
 *   - OnCompactionHook — when context is compacted
 *   - OnInteractionHook — when agent asks the user a question
 *
 * Subagent hooks:
 *   Subagent invocations are treated as tool calls with the name
 *   START_SUBAGENT. This example includes tool hooks that filter on
 *   the subagent tool name to demonstrate per-subagent lifecycle
 *   observability.
 *
 * To run:
 *   npx ts-node examples/deep_dives/host_tool_hooks.ts
 */

import {
  Agent,
  LocalAgentConfig,
  ToolWithSchema,
  BuiltinTools,
  HookResult,
  QuestionResponse,
  QuestionHookResult,
  CapabilitiesConfig,
} from '../../src/index.js';
import {
  onSessionStart,
  onSessionEnd,
  preTurn,
  postTurn,
  preToolCallDecide,
  postToolCall,
  onToolError,
  onInteraction,
  onCompaction,
} from '../../src/index.js';

// =============================================================================
// Hook implementations — each one simply logs what it received.
// =============================================================================

const logSessionStart = onSessionStart(() => {
  console.log('[Hook] Session started.');
});

const logSessionEnd = onSessionEnd(() => {
  console.log('[Hook] Session ended.');
});

const logPreTurn = preTurn((data) => {
  console.log(`[Hook] Pre-turn — user prompt: ${JSON.stringify(data)}`);
  return new HookResult(true);
});

const logPostTurn = postTurn((data) => {
  console.log(`[Hook] Post-turn — response: ${JSON.stringify(data)}`);
});

const logPreToolCallDecide = preToolCallDecide((data) => {
  console.log(`[Hook] Pre-tool-call (decide) — tool: ${data.name}`);
  return new HookResult(true);
});

const logPostToolCall = postToolCall((data) => {
  console.log(`[Hook] Post-tool-call — result:`, data);
});

const logToolError = onToolError((data) => {
  console.log(`[Hook] Tool error — ${data.message}`);
  return null; // No recovery; let the error propagate.
});

// Track whether a subagent is currently active to format step messages
let subagentActive = false;

const logPreSubagentCall = preToolCallDecide((data) => {
  if (data.name === BuiltinTools.START_SUBAGENT) {
    subagentActive = true;
    console.log(`[Hook] Pre-subagent-call — tool_call:`, data);
  }
  return new HookResult(true);
});

const logPostSubagentCall = postToolCall((data) => {
  if (data.name === BuiltinTools.START_SUBAGENT) {
    subagentActive = false;
    console.log(`[Hook] Post-subagent-call — result:`, data);
  }
});

const logCompaction = onCompaction((data) => {
  console.log(`[Hook] Compaction — step: ${data}`);
});

const logInteraction = onInteraction((data) => {
  console.log(`[Hook] Interaction — spec:`, data.questions);
  const responses = (data.questions || []).map((q) => {
    if (q.options && q.options.length > 0) {
      return new QuestionResponse({ selectedOptionIds: [q.options[0].id] });
    }
    return new QuestionResponse({ freeformResponse: 'auto-response' });
  });
  return new QuestionHookResult(responses);
});

// =============================================================================
// Custom tools to trigger tool hooks
// =============================================================================

function greetFn(args: { name: string }): string {
  return `Hello, ${args.name}!`;
}

const greet = new ToolWithSchema(
  greetFn,
  {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'The name to greet.' },
    },
    required: ['name'],
  },
  'greet',
  'Returns a greeting for the given name.',
);

function brokenToolFn(): string {
  throw new Error('This tool is intentionally broken!');
}

const brokenTool = new ToolWithSchema(
  brokenToolFn,
  {
    type: 'object',
    properties: {},
  },
  'broken_tool',
  'A tool that always fails. Useful for testing error handling.',
);

// =============================================================================
// Helper to run a single prompt and print the response
// =============================================================================

async function runPrompt(agent: Agent, prompt: string): Promise<void> {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`--- Sending: ${JSON.stringify(prompt)} ---`);
  console.log('='.repeat(60));

  await agent.conversation.send(prompt);
  for await (const step of agent.conversation.receiveSteps()) {
    if (step.isCompleteResponse) {
      const label = subagentActive ? 'Subagent response' : 'Final response';
      console.log(`\n--- ${label} ---\n${step.content}\n`);
    }
  }
}

// =============================================================================
// Main
// =============================================================================

async function main(): Promise<void> {
  const config = new LocalAgentConfig({
    hooks: [
      logSessionStart,
      logSessionEnd,
      logPreTurn,
      logPostTurn,
      logPreToolCallDecide,
      logPreSubagentCall,
      logPostToolCall,
      logPostSubagentCall,
      logToolError,
      logCompaction,
      logInteraction,
    ],
    tools: [greet, brokenTool],
    capabilities: new CapabilitiesConfig({
      enableSubagents: true,
    }),
  });

  console.log('Starting agent...');
  const agent = new Agent(config);
  await agent.start();

  try {
    // 1. Tool hooks: greet triggers pre/post tool call.
    await runPrompt(agent, 'Please greet Alice using the greet tool.');

    // 2. Tool error hook: broken_tool always raises.
    await runPrompt(agent, 'Please call the broken_tool tool.');

    // 3. Interaction hook: ask_question triggers OnInteraction.
    await runPrompt(agent, 'Ask me a multiple-choice trivia question.');

    // 4. Subagent hooks: invoke_subagent triggers pre/post subagent.
    await runPrompt(agent, 'Invoke a subagent to write a short poem about nature.');

    console.log('\n--- All prompts complete ---');
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

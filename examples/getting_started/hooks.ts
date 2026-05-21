// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating all supported lifecycle hooks in Google Antigravity SDK.
 */

import {
  Agent,
  LocalAgentConfig,
  ToolWithSchema,
  BuiltinTools,
  HookResult,
  QuestionResponse,
  QuestionHookResult,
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

// -----------------------------------------------------------------------------
// Session Hooks
// -----------------------------------------------------------------------------

const startHook = onSessionStart((context) => {
  console.log('\n  [Hook] Session started');
});

const endHook = onSessionEnd((context) => {
  console.log('\n  [Hook] Session ended');
});

// -----------------------------------------------------------------------------
// Turn Hooks
// -----------------------------------------------------------------------------

const preTurnHook = preTurn((data, context) => {
  console.log(`\n  [Hook] Pre-turn: Intercepted prompt -> ${JSON.stringify(data)}`);
  return new HookResult(true);
});

const postTurnHook = postTurn((data, context) => {
  console.log(`\n  [Hook] Post-turn: Final response -> ${JSON.stringify(data)}`);
});

// -----------------------------------------------------------------------------
// Tool Hooks
// -----------------------------------------------------------------------------

const preToolHook = preToolCallDecide((data, context) => {
  console.log(`\n  [Hook] Pre-tool-call: Approving tool -> ${data.name}`);
  return new HookResult(true);
});

const postToolHook = postToolCall((data, context) => {
  console.log(`\n  [Hook] Post-tool-call: Result -> ${JSON.stringify(data)}`);
});

const onErrorHook = onToolError((data, context) => {
  console.log(`\n  [Hook] Tool error: ${data.message}`);
  return null; // Let the error propagate
});

// -----------------------------------------------------------------------------
// Interaction & Compaction Hooks
// -----------------------------------------------------------------------------

const onInteractionHook = onInteraction((data, context) => {
  console.log(`\n  [Hook] Interaction requested:`, data.questions);
  const responses = (data.questions || []).map((q) => {
    if (q.options && q.options.length > 0) {
      return new QuestionResponse([q.options[0]]);
    }
    return new QuestionResponse(undefined, 'Auto-response');
  });
  return new QuestionHookResult(responses);
});

const onCompactionHook = onCompaction((data, context) => {
  console.log(`\n  [Hook] Context compaction occurred at step: ${data}`);
});

// -----------------------------------------------------------------------------
// Helper Tools
// -----------------------------------------------------------------------------

function greetFn(args: { name: string }): string {
  return `Hello, ${args.name}!`;
}

const greet = new ToolWithSchema(
  greetFn,
  {
    type: 'object',
    properties: {
      name: { type: 'string' },
    },
    required: ['name'],
  },
  'greet',
  'Greets a person by name.',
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
  'Fails always with an error.',
);

// -----------------------------------------------------------------------------
// Main Execution
// -----------------------------------------------------------------------------

async function main(): Promise<void> {
  const config = new LocalAgentConfig({
    hooks: [
      startHook,
      endHook,
      preTurnHook,
      postTurnHook,
      preToolHook,
      postToolHook,
      onErrorHook,
      onInteractionHook,
      onCompactionHook,
    ],
    tools: [greet, brokenTool],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    console.log('  --- Starting Interaction ---');

    // 1. Trigger Turn Hooks
    console.log('\n  --- Prompt 1: Simple Chat ---');
    const response1 = await agent.chat("Say 'Hello World!'");
    console.log('  Agent Response:');
    for await (const chunk of response1) {
      process.stdout.write(chunk);
    }
    console.log();

    // 2. Trigger Tool Hooks
    console.log('\n  --- Prompt 2: Tool Usage ---');
    const response2 = await agent.chat('Please greet Alice using the greet tool.');
    console.log('  Agent Response:');
    for await (const chunk of response2) {
      process.stdout.write(chunk);
    }
    console.log();

    // 3. Trigger Tool Error Hook
    console.log('\n  --- Prompt 3: Tool Error ---');
    const response3 = await agent.chat('Please call the broken_tool tool.');
    console.log('  Agent Response:');
    for await (const chunk of response3) {
      process.stdout.write(chunk);
    }
    console.log();

    // 4. Trigger Interaction Hook (Simulated by asking a question)
    console.log('\n  --- Prompt 4: Interaction ---');
    const response4 = await agent.chat('Ask me a multiple-choice trivia question.');
    console.log('  Agent Response:');
    for await (const chunk of response4) {
      process.stdout.write(chunk);
    }
    console.log();

    console.log('\n  --- Finished Interaction ---');
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

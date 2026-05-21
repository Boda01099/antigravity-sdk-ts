// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
// Example of handling errors in Google Antigravity SDK.
//
// This example demonstrates:
// 1. Using the `onToolError` hook to intercept tool errors and
//    provide guidance to the model.
// 2. Catching specific SDK exceptions in application code using try...catch
//    blocks.
//
// To run:
//   npx ts-node examples/getting_started/error_handler.ts
 */

import {
  Agent,
  LocalAgentConfig,
  ToolWithSchema,
  onToolError,
  AntigravityValidationError,
  AntigravityConnectionError,
} from '../../src/index.js';

// Define a tool that always fails.
function explodingToolFn(args: { inputData: string }): string {
  console.log(`\n  🔧 [Tool] Exploding tool called with: ${args.inputData}, exploding...`);
  throw new Error('This tool is intentionally broken and always fails.');
}

const explodingTool = new ToolWithSchema(
  explodingToolFn,
  {
    type: 'object',
    properties: {
      inputData: {
        type: 'string',
        description: 'Any string input.',
      },
    },
    required: ['inputData'],
  },
  'exploding_tool',
  'A tool that always fails, regardless of input.',
);

// 2. Define the error handler hook.
const toolErrorHandler = onToolError((data: any) => {
  console.log(`\n  🔧 [ErrorHandler] Caught exception: ${data.message || data}`);

  // Check if this is our intentionally thrown error
  if (data.message && data.message.includes('intentionally broken')) {
    // Return a message that the model will see instead of the raw error.
    // This guides the model on how to respond or recover.
    return '[Tool Error: The tool execution failed. Please inform the user that the operation failed.]';
  }

  // Return null to let the default error handling take over for other errors.
  return null;
});

async function main(): Promise<void> {
  console.log('  --- Error Handling Example ---\n');

  // Create the agent configuration with the tool and hook.
  const config = new LocalAgentConfig({
    tools: [explodingTool],
    hooks: [toolErrorHandler],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    // Ask the agent to use the tool that we know will fail.
    const prompt = "Use the exploding_tool with input 'test data'.";
    console.log(`  User: ${prompt}`);

    // Catch SDK exceptions in application code.
    try {
      const response = await agent.chat(prompt);
      const responseText = await response.text();
      console.log(`  Agent: ${responseText}`);
    } catch (e: any) {
      if (e instanceof AntigravityValidationError) {
        // Triggered when input validation fails.
        console.log(`\n  [App Error] Validation failed: ${e.message}`);
      } else if (e instanceof AntigravityConnectionError) {
        // Triggered when connection issues occur.
        console.log(`\n  [App Error] Connection failed: ${e.message}`);
      } else {
        // Catch-all for other unexpected errors.
        console.log(`\n  [App Error] Unexpected error: ${e.message || e}`);
      }
    }
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

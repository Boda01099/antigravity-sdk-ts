// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating Human-in-the-Loop interaction in Google Antigravity SDK.
 *
 * This example demonstrates how an agent can pause execution to ask the user
 * for input or clarification using the `AskQuestionHook`.
 *
 * To run:
 *   npx ts-node examples/getting_started/human_in_the_loop.ts
 */

import { Agent, LocalAgentConfig, AskQuestionHook } from '../../src/index.js';

async function main(): Promise<void> {
  // Default config enables all tools, including ASK_QUESTION.
  const config = new LocalAgentConfig({
    systemInstructions:
      'When you need clarification or more information from the user to ' +
      'fulfill a request, you should use the `ask_question` tool to ' +
      'prompt them.',
  });

  const agent = new Agent(config);
  await agent.start();

  // Register the hook to handle questions from the agent.
  agent.registerHook(new AskQuestionHook());

  try {
    // We give the agent an ambiguous prompt to encourage it to ask for
    // clarification.
    const prompt = 'I want to search for a file.';
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);

    // Stream the response to stdout.
    // The AskQuestionHook will handle the interaction if the agent calls ask_question.
    for await (const chunk of response) {
      process.stdout.write(chunk);
    }
    console.log();
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

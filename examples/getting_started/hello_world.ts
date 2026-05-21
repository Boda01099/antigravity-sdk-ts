// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Simple hello world example for Google Antigravity SDK.
 *
 * This example demonstrates the simplest way to interact with an agent:
 * - Creating a configuration.
 * - Using the Agent with `using` or starting/closing manually.
 * - Sending a simple prompt and awaiting the full text response.
 */

import { Agent, LocalAgentConfig } from '../../src/index.js';

async function main(): Promise<void> {
  // Create configuration
  const config = new LocalAgentConfig();

  // Initialize the agent
  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt = "Say 'Hello World!'";
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);

    // Await the full aggregated text response.
    const responseText = await response.text();
    console.log(`  Agent: ${responseText}`);
  } finally {
    // Make sure to clean up the agent connection and resources
    await agent.close();
  }
}

main().catch(console.error);

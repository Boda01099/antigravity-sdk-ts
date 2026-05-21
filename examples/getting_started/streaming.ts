// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating streaming responses and thoughts in Google Antigravity SDK.
 */

import { Agent, LocalAgentConfig } from '../../src/index.js';

async function main(): Promise<void> {
  const config = new LocalAgentConfig();
  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt =
      'Solve this riddle: I speak without a mouth and hear without ears. I' +
      ' have no body, but I come alive with wind. What am I? Explain your' +
      ' reasoning.';
    console.log(`  User: ${prompt}\n`);

    const response = await agent.chat(prompt);

    console.log('  Agent (Streaming thoughts):');
    console.log('  -------------------------------------------------------');
    for await (const thought of response.thoughts()) {
      process.stdout.write(thought);
    }
    console.log('\n  -------------------------------------------------------\n');

    console.log('  Agent (Streaming final answer):');
    console.log('  -------------------------------------------------------');
    for await (const token of response) {
      process.stdout.write(token);
    }
    console.log('\n  -------------------------------------------------------\n');
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

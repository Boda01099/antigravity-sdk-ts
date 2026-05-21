// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating skill loading for Google Antigravity SDK.
 *
 * This example demonstrates how to use `skillsPaths` in `LocalAgentConfig`
 * to point to a directory containing skills and how the agent can recognize them.
 */

import * as path from 'path';
import { fileURLToPath } from 'url';
import { Agent, LocalAgentConfig } from '../../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main(): Promise<void> {
  const skillPath = path.resolve(__dirname, '../../skills/antigravity-sdk-ts');

  console.log(`  Loading skills from: ${skillPath}`);

  // Configure the agent with the skills path.
  const config = new LocalAgentConfig({
    skillsPaths: [skillPath],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    // Ask the agent what skills it has.
    const prompt = 'What available skills do you have?';
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);

    // Await the full aggregated text response.
    const responseText = await response.text();
    console.log(`  Agent: ${responseText}`);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

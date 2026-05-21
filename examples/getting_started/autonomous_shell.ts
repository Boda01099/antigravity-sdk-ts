// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating how to enable autonomous shell access.
 *
 * By default, `LocalAgentConfig` denies `run_command`. For agents that need
 * shell access — such as coding assistants or system automation tools — you can
 * opt in by passing `policies: [policy.allowAll()]`.
 *
 * WARNING: `allowAll()` grants the agent unrestricted tool access, including
 * arbitrary shell command execution. Only use this in trusted environments.
 */

import { Agent, LocalAgentConfig, allowAll } from '../../src/index.js';

async function main(): Promise<void> {
  // allowAll() grants the agent full access to all tools, including
  // run_command (shell execution).
  const config = new LocalAgentConfig({
    policies: [allowAll()],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt = "Run 'echo Hello from the shell!' and show me the output.";
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);
    const responseText = await response.text();
    console.log(`  Agent: ${responseText}`);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

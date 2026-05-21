// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating subagents in Google Antigravity SDK.
 *
 * This example shows how an agent can spawn a subagent to delegate a specific
 * task, in this case, researching the examples directory to generate a lesson
 * plan.
 *
 * To run:
 *   npx ts-node examples/getting_started/subagents.ts
 */

import {
  Agent,
  LocalAgentConfig,
  CapabilitiesConfig,
  BuiltinTools,
  preToolCallDecide,
  postToolCall,
  HookResult,
} from '../../src/index.js';

let subagentActive = false;

const logPreTool = preToolCallDecide((data) => {
  if (data.name === BuiltinTools.START_SUBAGENT) {
    subagentActive = true;
    console.log('\n  --- 🤖 [Hook] Spawning Subagent ---');
    console.log(`  Arguments: ${JSON.stringify(data.args)}\n`);
  } else {
    const indent = subagentActive ? '    ' : '  ';
    console.log(`${indent}- [Start]: ${data.name} (ID: ${data.id})`);
  }
  return new HookResult(true);
});

const logPostTool = postToolCall((data) => {
  if (data.name === BuiltinTools.START_SUBAGENT) {
    subagentActive = false;
    console.log('\n  --- 🤖 [Hook] Subagent Finished ---');
    console.log(`  Result: ${JSON.stringify(data.result)}\n`);
  } else {
    const indent = subagentActive ? '    ' : '  ';
    console.log(`${indent}- [Done]: ${data.name} (ID: ${data.id}) ✅`);
  }
});

async function main(): Promise<void> {
  console.log('  --- Subagents Example ---\n');

  const config = new LocalAgentConfig({
    capabilities: new CapabilitiesConfig({
      enableSubagents: true,
    }),
    hooks: [logPreTool, logPostTool],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt =
      'Use a subagent to research the Google Antigravity SDK examples in the parent ' +
      'directory. Delegate the task of listing and reading the files to the ' +
      'subagent, and then generate a lesson plan for me to learn more based ' +
      "on its findings.";
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);

    // Await the full aggregated text response.
    const responseText = await response.text();
    console.log(`\n  Agent:\n${responseText}`);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

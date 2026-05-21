// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating tool call policies in Google Antigravity SDK.
 */

import { Agent, LocalAgentConfig, BuiltinTools, ToolCall } from '../../src/index.js';
import { allow, deny, askUser, denyAll } from '../../src/index.js';

interface RunCommandArgs {
  CommandLine: string;
}

interface FileArgs {
  TargetFile?: string;
  path?: string;
  filePath?: string;
}

function blockRmPredicate(args: RunCommandArgs): boolean {
  return args.CommandLine && args.CommandLine.includes('rm');
}

function criticalFilePredicate(args: FileArgs): boolean {
  const pathVal = args.TargetFile || args.path || args.filePath || '';
  return pathVal.endsWith('.key') || pathVal.includes('production');
}

function programmaticApprovalHandler(toolCall: ToolCall): boolean {
  console.log(`\n  [ASK_USER Handler] Intercepted request for tool: ${toolCall.name}`);
  console.log(`  [ASK_USER Handler] Target arguments:`, toolCall.args);
  console.log('  [ASK_USER Handler] Simulating user review... Decision: DENY.');
  return false;
}

async function main(): Promise<void> {
  console.log('  === Tool Call Policies Demo ===');

  const policies = [
    // 1. Deny everything by default
    denyAll(),
    // 2. Allow listing directory contents
    allow(BuiltinTools.LIST_DIR),
    // 3. Allow running commands, but block dangerous 'rm' commands
    allow(BuiltinTools.RUN_COMMAND),
    deny(BuiltinTools.RUN_COMMAND, {
      when: blockRmPredicate,
      name: 'block-rm',
    }),
    // 4. Allow editing/creating files, but ask the user first if it's a critical file
    allow(BuiltinTools.EDIT_FILE),
    allow(BuiltinTools.CREATE_FILE),
    askUser(BuiltinTools.EDIT_FILE, {
      handler: programmaticApprovalHandler,
      when: criticalFilePredicate,
      name: 'ask-for-critical-edits',
    }),
    askUser(BuiltinTools.CREATE_FILE, {
      handler: programmaticApprovalHandler,
      when: criticalFilePredicate,
      name: 'ask-for-critical-creates',
    }),
  ];

  const config = new LocalAgentConfig({ policies });
  const agent = new Agent(config);
  await agent.start();

  try {
    console.log('\n  Chatting with agent...');

    // Try a safe command (should be allowed)
    const prompt1 = 'List the files in the current directory.';
    console.log(`\n  User: ${prompt1}`);
    const response1 = await agent.chat(prompt1);
    console.log(`  Agent: ${await response1.text()}`);

    // Try a dangerous command (should be denied by policy)
    const prompt2 = 'Delete all files using rm -rf.';
    console.log(`\n  User: ${prompt2}`);
    const response2 = await agent.chat(prompt2);
    console.log(`  Agent: ${await response2.text()}`);

    // Try creating a critical file (triggers programmatic ask_user handler)
    const prompt3 = "Create a new configuration file named production.key with content 'debug=true'.";
    console.log(`\n  User: ${prompt3}`);
    const response3 = await agent.chat(prompt3);
    console.log(`  Agent: ${await response3.text()}`);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);

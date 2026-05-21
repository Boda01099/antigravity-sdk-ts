// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating stateful session resumption in Google Antigravity SDK.
 *
 * This example shows how to persist conversation state across process restarts
 * using a conversation ID and a storage directory.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Agent, LocalAgentConfig } from '../../src/index.js';

async function main(): Promise<void> {
  const saveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent_session_'));
  console.log(`  Save directory: ${saveDir}`);

  console.log('\n  === Session 1: establishing context ===');

  // Specify `saveDir` to ensure conversation history and artifacts are persisted to disk.
  const config1 = new LocalAgentConfig({ saveDir });
  const agent1 = new Agent(config1);
  await agent1.start();

  let conversationId: string | null = null;
  try {
    const prompt1 = 'Remember this: my favorite color is blue.';
    console.log(`  User: ${prompt1}`);
    const response1 = await agent1.chat(prompt1);
    console.log(`  Agent: ${await response1.text()}`);

    // Read back the conversationId assigned by the runtime.
    conversationId = agent1.conversationId;
    console.log(`  Assigned conversation ID: ${conversationId}`);
  } finally {
    await agent1.close();
  }
  console.log('  Session 1 ended.\n');

  if (!conversationId) {
    console.error('Failed to retrieve conversation ID from session 1.');
    return;
  }

  console.log('  === Session 2: resuming and verifying recall ===');
  // By providing the exact same `saveDir` and the prior `conversationId`,
  // the new agent instance automatically restores the previous conversation history.
  const config2 = new LocalAgentConfig({
    conversationId,
    saveDir,
  });
  const agent2 = new Agent(config2);
  await agent2.start();

  try {
    const prompt2 = 'What is my favorite color?';
    console.log(`  User: ${prompt2}`);
    const response2 = await agent2.chat(prompt2);
    console.log(`  Agent: ${await response2.text()}`);
  } finally {
    await agent2.close();
  }
  console.log('  Session 2 ended.');

  // Clean up directory
  try {
    fs.rmSync(saveDir, { recursive: true, force: true });
  } catch (err) {
    // Ignore cleanup error
  }
}

main().catch(console.error);

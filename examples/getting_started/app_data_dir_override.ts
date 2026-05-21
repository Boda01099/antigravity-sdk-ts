// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating appDataDir override in Google Antigravity SDK.
 *
 * This example shows how to configure an agent with a custom application data
 * directory (`appDataDir`) to control where the agent stores artifacts, scratch
 * files, and uploaded media.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Agent, LocalAgentConfig } from '../../src/index.js';

async function main(): Promise<void> {
  // Create a temporary directory for the custom application data storage
  const customAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'agent_appdata_'));
  console.log(`  Custom App Data Dir: ${customAppData}\n`);

  // Initialize the agent config with our custom appDataDir override
  const config = new LocalAgentConfig({
    appDataDir: customAppData,
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    console.log(`  Agent Session Started. Conversation ID: ${agent.conversationId}\n`);

    const prompt =
      "Please create an artifact file named 'ts_best_practices.md' summarizing TypeScript best practices.";
    console.log(`  User:  ${prompt}`);
    const response = await agent.chat(prompt);
    console.log(`  Agent: ${await response.text()}\n`);

    // Verify that the artifact was successfully stored in our custom appDataDir
    const conversationId = agent.conversationId;
    if (!conversationId) {
      throw new Error('Conversation ID is missing!');
    }

    const expectedArtifactPath = path.join(
      customAppData,
      'brain',
      conversationId,
      'ts_best_practices.md',
    );

    console.log(`  Checking artifact location: ${expectedArtifactPath}`);
    if (fs.existsSync(expectedArtifactPath)) {
      console.log('\n  SUCCESS: Verified artifact successfully stored in custom appDataDir!');
    } else {
      console.log('\n  WARNING: Artifact was not found in custom appDataDir.');
    }
  } finally {
    await agent.close();
    // Clean up custom temp dir after run
    try {
      fs.rmSync(customAppData, { recursive: true, force: true });
    } catch (e) {
      // Ignore cleanup error
    }
  }
}

main().catch(console.error);
